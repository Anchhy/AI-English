import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { TapWordText } from '../components/TapWordText';
import {
  appendMessage,
  createSession,
  endSession,
  listSessionMessages,
  listSessionMistakesByMessage,
  recordMistakeAndFlashcard,
  submitWrongCorrectionReport,
} from '../db/repository';
import { getErrorExplanation } from '../services/bundledContent';
import { inferenceEngine } from '../services/inferenceAdapter';
import { voiceMemoryCoordinator } from '../services/memoryCoordinator';
import { voiceSttService } from '../services/voiceSttService';
import { voiceTtsService } from '../services/voiceTtsService';
import { filterCorrectionResult } from '../utils/correctionGuard';
import type {
  ErrorTypeId,
  MessageRecord,
  MistakeRecord,
  Scenario,
  VoiceMemoryStrategy,
  VoiceTurnTimings,
} from '../types/domain';

interface ActiveCardFeedback {
  mistakeId: number;
  errorType: ErrorTypeId;
  original: string;
  corrected: string;
}

interface PendingVoiceContext {
  strategy: VoiceMemoryStrategy;
  sttMs: number;
}

interface Props {
  scenario: Scenario;
  resumeSessionId?: number;
  onExit: () => void;
}

export function RoleplaySessionScreen({ scenario, resumeSessionId, onExit }: Props) {
  const [sessionId, setSessionId] = useState<number | null>(resumeSessionId ?? null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [mistakesByMsg, setMistakesByMsg] = useState<Record<number, MistakeRecord>>({});
  const [checkingMsgIds, setCheckingMsgIds] = useState<Record<number, boolean>>({});
  const [streamingReply, setStreamingReply] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [showPhrases, setShowPhrases] = useState(true);
  const [latestFeedback, setLatestFeedback] = useState<ActiveCardFeedback | null>(null);
  const [busy, setBusy] = useState(false);

  // Phase 3 Voice state
  const [isRecording, setIsRecording] = useState(false);
  const [autoSpeakReplies, setAutoSpeakReplies] = useState(false);
  const [voiceReviewBanner, setVoiceReviewBanner] = useState<string | null>(null);
  const [lastVoiceTimings, setLastVoiceTimings] = useState<VoiceTurnTimings | null>(null);
  const pendingVoiceRef = useRef<PendingVoiceContext | null>(null);
  const activeStrategyRef = useRef<VoiceMemoryStrategy>('sequential_unload_all');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    (async () => {
      if (resumeSessionId) {
        const [existingMsgs, existingMistakes] = await Promise.all([
          listSessionMessages(resumeSessionId),
          listSessionMistakesByMessage(resumeSessionId),
        ]);
        if (mountedRef.current) {
          setSessionId(resumeSessionId);
          setMessages(existingMsgs);
          setMistakesByMsg(existingMistakes);
        }
        return;
      }
      const { session, openingMessage } = await createSession(
        scenario.id,
        scenario.level,
        scenario.opening_line
      );
      if (mountedRef.current) {
        setSessionId(session.id);
        setMessages([openingMessage]);
      }
    })();
    return () => {
      mountedRef.current = false;
      voiceTtsService.stop();
    };
  }, [scenario, resumeSessionId]);

  async function handleBack() {
    await voiceTtsService.stop();
    if (sessionId !== null) {
      await endSession(sessionId);
    }
    onExit();
  }

  /**
   * Week 9: Runs constrained GBNF grammar correction asynchronously in the background
   * AFTER the chat reply finishes streaming so the learner isn't blocked from typing.
   */
  function runBackgroundCorrection(userMsgId: number, text: string) {
    setCheckingMsgIds((prev) => ({ ...prev, [userMsgId]: true }));
    inferenceEngine
      .checkSentenceGrammar(text)
      .then(async (rawCorr) => {
        const filtered = filterCorrectionResult(text, rawCorr);
        if (!filtered.shouldShow || !filtered.errorType) {
          return;
        }
        const exp = getErrorExplanation(filtered.errorType);
        const mistake = await recordMistakeAndFlashcard({
          messageId: userMsgId,
          errorType: filtered.errorType,
          original: filtered.original,
          corrected: filtered.corrected,
          explanationEn: exp?.explanation_en ?? '',
          explanationKmDraft: exp?.explanation_km_draft ?? '',
        });
        if (!mountedRef.current) {
          return;
        }
        setMistakesByMsg((prev) => ({ ...prev, [userMsgId]: mistake }));
        setLatestFeedback({
          mistakeId: mistake.id,
          errorType: filtered.errorType,
          original: filtered.original,
          corrected: filtered.corrected,
        });
      })
      .catch(() => {
        // Silent background degradation: never interrupt ongoing roleplay
      })
      .finally(() => {
        if (mountedRef.current) {
          setCheckingMsgIds((prev) => {
            const copy = { ...prev };
            delete copy[userMsgId];
            return copy;
          });
        }
      });
  }

  async function handleSend() {
    const text = draft.trim();
    if (!text || sessionId === null || busy) {
      return;
    }
    setBusy(true);
    setDraft('');
    setVoiceReviewBanner(null);
    const voiceCtx = pendingVoiceRef.current;
    pendingVoiceRef.current = null;

    try {
      const userMsg = await appendMessage(sessionId, 'user', text);
      const updatedHistory = [...messages, userMsg];
      setMessages(updatedHistory);

      // 1) Streamed roleplay partner reply first
      const llmStart = Date.now();
      setStreamingReply('...');
      const replyText = await inferenceEngine.generateRoleplayReply(
        scenario,
        updatedHistory,
        (partial) => setStreamingReply(partial)
      );
      const llmReplyMs = Math.max(1, Date.now() - llmStart);
      setStreamingReply(null);
      await appendMessage(sessionId, 'assistant', replyText);
      setMessages(await listSessionMessages(sessionId));

      // Optional auto-TTS + Weeks 19-20 voice latency measurement
      if (autoSpeakReplies || voiceCtx) {
        voiceTtsService.speakUtterance(replyText, 1.0, (ttsStartMs) => {
          if (voiceCtx && mountedRef.current) {
            const timings = voiceMemoryCoordinator.recordVoiceTurnMetrics({
              strategy: voiceCtx.strategy,
              sttMs: voiceCtx.sttMs,
              llmReplyMs,
              ttsStartMs,
            });
            setLastVoiceTimings(timings);
          }
        });
      }

      // 2) Fire-and-forget background correction (unblocks composer right away!)
      runBackgroundCorrection(userMsg.id, text);
    } catch (err) {
      setStreamingReply(null);
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Inference Error', msg);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Weeks 15-16: Push-to-talk / Toggle voice recording with editable transcript bar.
   */
  async function handleMicToggle() {
    try {
      if (!isRecording) {
        const strategy = await voiceMemoryCoordinator.prepareForSttStage();
        activeStrategyRef.current = strategy;
        await voiceSttService.startRecording();
        setIsRecording(true);
        setVoiceReviewBanner('Listening... Tap Stop when finished speaking.');
      } else {
        setIsRecording(false);
        setVoiceReviewBanner('Transcribing offline audio...');
        const sttRes = await voiceSttService.stopAndTranscribe();
        await voiceMemoryCoordinator.prepareForLlmStage(activeStrategyRef.current);

        pendingVoiceRef.current = {
          strategy: activeStrategyRef.current,
          sttMs: sttRes.sttLatencyMs,
        };

        if (sttRes.usedNativeWhisper && sttRes.rawTranscript) {
          setDraft(sttRes.rawTranscript);
          setVoiceReviewBanner(
            `Editable Transcript (${sttRes.sttLatencyMs} ms) — fix any misheard words before tapping Send so STT slips aren't counted as grammar mistakes.`
          );
        } else {
          setVoiceReviewBanner(
            `Recorded ${sttRes.durationSeconds}s audio. Type/confirm your spoken words below (or load Whisper Base/Small in a native Dev Client build for automatic offline STT).`
          );
        }
      }
    } catch (err) {
      setIsRecording(false);
      setVoiceReviewBanner(null);
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Voice Mode Notice', msg);
    }
  }

  async function handleReportWrongCorrection() {
    if (!latestFeedback) {
      return;
    }
    await submitWrongCorrectionReport({
      mistakeId: latestFeedback.mistakeId,
      original: latestFeedback.original,
      corrected: latestFeedback.corrected,
      errorType: latestFeedback.errorType,
      userNote: 'Flagged by learner in roleplay card',
    });
    setLatestFeedback(null);
    Alert.alert(
      'Saved Locally',
      'Report saved on-device. Share whenever you want from the Review tab.'
    );
  }

  const activeExplanation = latestFeedback
    ? getErrorExplanation(latestFeedback.errorType)
    : undefined;
  const metrics = inferenceEngine.getMetrics();
  const displayMessages: MessageRecord[] =
    streamingReply !== null
      ? [
          ...messages,
          {
            id: -1,
            session_id: sessionId ?? 0,
            role: 'assistant',
            text: streamingReply,
            created_at: '',
          },
        ]
      : messages;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </Pressable>
        <View style={styles.headerTitles}>
          <Text style={styles.title} numberOfLines={1}>
            {scenario.title} ({scenario.level})
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {metrics.backend}
            {lastVoiceTimings
              ? ` • Voice ${lastVoiceTimings.totalTurnMs}ms (${
                  lastVoiceTimings.metTarget ? '≤3.5s ✓' : '>3.5s'
                })`
              : metrics.lastChatLatencyMs
                ? ` • ${metrics.lastChatLatencyMs}ms`
                : ' • Tap any AI word to hear it'}
          </Text>
        </View>
        <Pressable
          onPress={() => setAutoSpeakReplies((v) => !v)}
          style={[styles.ttsToggle, autoSpeakReplies && styles.ttsToggleOn]}
        >
          <Text
            style={[
              styles.ttsToggleText,
              autoSpeakReplies && styles.ttsToggleTextOn,
            ]}
          >
            {autoSpeakReplies ? '🔊 Auto' : '🔇 TTS'}
          </Text>
        </Pressable>
        <Pressable onPress={() => setShowPhrases((v) => !v)} style={styles.phraseToggle}>
          <Text style={styles.phraseToggleText}>{showPhrases ? 'Hide' : 'Tips'}</Text>
        </Pressable>
      </View>

      {showPhrases && (
        <View style={styles.phrasesBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {scenario.key_phrases.map((phrase) => (
              <View key={phrase} style={styles.phraseChipWrap}>
                <Pressable onPress={() => setDraft(phrase)}>
                  <Text style={styles.phraseChipText}>{phrase}</Text>
                </Pressable>
                <Pressable
                  onPress={() => voiceTtsService.speakUtterance(phrase, 0.75)}
                  style={styles.phrasePlayBtn}
                >
                  <Text style={styles.phrasePlayIcon}>🐢</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={displayMessages}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={styles.chatList}
        renderItem={({ item }) => {
          const isUser = item.role === 'user';
          const linkedMistake = isUser ? mistakesByMsg[item.id] : undefined;
          const isChecking = isUser && Boolean(checkingMsgIds[item.id]);

          return (
            <View
              style={[
                styles.bubbleWrap,
                isUser ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' },
              ]}
            >
              <View
                style={[
                  styles.bubble,
                  isUser ? styles.userBubble : styles.assistantBubble,
                ]}
              >
                {isUser ? (
                  <Text style={[styles.bubbleText, styles.userBubbleText]}>
                    {item.text}
                  </Text>
                ) : (
                  <>
                    <TapWordText text={item.text} />
                    {item.id !== -1 && (
                      <View style={styles.audioControlsRow}>
                        <Pressable
                          style={styles.audioPill}
                          onPress={() => voiceTtsService.speakUtterance(item.text, 1.0)}
                        >
                          <Text style={styles.audioPillText}>🔊 1.0×</Text>
                        </Pressable>
                        <Pressable
                          style={styles.audioPill}
                          onPress={() => voiceTtsService.speakUtterance(item.text, 0.75)}
                        >
                          <Text style={styles.audioPillText}>🐢 0.75× Slow</Text>
                        </Pressable>
                      </View>
                    )}
                  </>
                )}
              </View>

              {isChecking && (
                <Text style={styles.checkingTag}>Checking grammar in background…</Text>
              )}

              {linkedMistake && (
                <Pressable
                  style={styles.inlineMistakeBadge}
                  onPress={() =>
                    setLatestFeedback({
                      mistakeId: linkedMistake.id,
                      errorType: linkedMistake.error_type,
                      original: linkedMistake.original,
                      corrected: linkedMistake.corrected,
                    })
                  }
                >
                  <Text style={styles.inlineMistakeText}>
                    💡 Grammar tip ({linkedMistake.error_type}) — Tap to view
                  </Text>
                </Pressable>
              )}
            </View>
          );
        }}
      />

      {latestFeedback && activeExplanation && (
        <View style={styles.correctionCard}>
          <View style={styles.corrHeader}>
            <Text style={styles.corrTitle}>
              Native speakers usually say ({activeExplanation.name_en}):
            </Text>
            <Pressable onPress={() => setLatestFeedback(null)}>
              <Text style={styles.dismissText}>Dismiss</Text>
            </Pressable>
          </View>
          <Text style={styles.corrOriginal}>You wrote: &ldquo;{latestFeedback.original}&rdquo;</Text>
          <Text style={styles.corrFixed}>Suggested: &ldquo;{latestFeedback.corrected}&rdquo;</Text>
          <Text style={styles.corrExpEn}>{activeExplanation.explanation_en}</Text>
          <Text style={styles.corrExpKm}>{activeExplanation.explanation_km_draft}</Text>
          <View style={styles.corrFooter}>
            <Pressable
              onPress={() =>
                voiceTtsService.speakUtterance(latestFeedback.corrected, 0.75)
              }
            >
              <Text style={styles.savedFlashcardTag}>🐢 Hear Fix (0.75×)</Text>
            </Pressable>
            <Pressable onPress={handleReportWrongCorrection}>
              <Text style={styles.reportLink}>Report wrong correction</Text>
            </Pressable>
          </View>
        </View>
      )}

      {voiceReviewBanner && (
        <View style={styles.voiceBanner}>
          <Text style={styles.voiceBannerText}>{voiceReviewBanner}</Text>
        </View>
      )}

      <View style={styles.composerRow}>
        <Pressable
          style={[styles.micBtn, isRecording && styles.micBtnRecording]}
          onPress={handleMicToggle}
        >
          <Text style={styles.micBtnText}>{isRecording ? '⏹ Stop' : '🎤'}</Text>
        </Pressable>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Speak or type (edit voice transcript before sending)..."
          multiline
        />
        <Pressable style={styles.sendBtn} onPress={handleSend} disabled={busy}>
          <Text style={styles.sendBtnText}>{busy ? '...' : 'Send'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 6,
  },
  backBtn: { paddingRight: 4, paddingVertical: 4 },
  backBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 14 },
  headerTitles: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  subtitle: { fontSize: 11, color: '#0369A1', fontWeight: '600' },
  ttsToggle: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ttsToggleOn: { backgroundColor: '#DCFCE7' },
  ttsToggleText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  ttsToggleTextOn: { color: '#166534' },
  phraseToggle: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
  },
  phraseToggleText: { color: '#1D4ED8', fontSize: 11, fontWeight: '700' },
  phrasesBar: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  phraseChipWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 5,
    marginRight: 8,
    gap: 6,
  },
  phraseChipText: { fontSize: 12, color: '#1E293B' },
  phrasePlayBtn: { paddingHorizontal: 4 },
  phrasePlayIcon: { fontSize: 12 },
  chatList: { padding: 12, gap: 10 },
  bubbleWrap: { maxWidth: '86%' },
  bubble: { padding: 12, borderRadius: 12 },
  assistantBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  userBubble: { backgroundColor: '#1D4ED8' },
  bubbleText: { fontSize: 14, color: '#0F172A', lineHeight: 20 },
  userBubbleText: { color: '#FFFFFF' },
  audioControlsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  audioPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  audioPillText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  checkingTag: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 3,
    alignSelf: 'flex-end',
  },
  inlineMistakeBadge: {
    marginTop: 4,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-end',
  },
  inlineMistakeText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  correctionCard: {
    marginHorizontal: 12,
    marginBottom: 6,
    padding: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
  },
  corrHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  corrTitle: { fontSize: 13, fontWeight: '700', color: '#92400E' },
  dismissText: { fontSize: 12, color: '#78350F', fontWeight: '600' },
  corrOriginal: { fontSize: 12, color: '#78350F' },
  corrFixed: { fontSize: 13, fontWeight: '700', color: '#166534', marginVertical: 2 },
  corrExpEn: { fontSize: 12, color: '#334155', marginTop: 4 },
  corrExpKm: { fontSize: 12, color: '#475569', marginTop: 2 },
  corrFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    alignItems: 'center',
  },
  savedFlashcardTag: { fontSize: 12, fontWeight: '700', color: '#0369A1' },
  reportLink: { fontSize: 11, color: '#B91C1C', textDecorationLine: 'underline' },
  voiceBanner: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#BAE6FD',
  },
  voiceBannerText: { fontSize: 11, color: '#075985', fontWeight: '600' },
  composerRow: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'flex-end',
    gap: 8,
  },
  micBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 10,
  },
  micBtnRecording: {
    backgroundColor: '#FEE2E2',
    borderColor: '#DC2626',
  },
  micBtnText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 96,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
  sendBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 10,
  },
  sendBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
