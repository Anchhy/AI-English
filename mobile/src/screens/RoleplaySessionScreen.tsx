import React, { useEffect, useState } from 'react';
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
import {
  appendMessage,
  createSession,
  listSessionMessages,
  recordMistakeAndFlashcard,
  submitWrongCorrectionReport,
} from '../db/repository';
import { getErrorExplanation } from '../services/bundledContent';
import { inferenceEngine } from '../services/inferenceAdapter';
import { filterCorrectionResult } from '../utils/correctionGuard';
import type { ErrorTypeId, MessageRecord, Scenario } from '../types/domain';

interface ActiveCardFeedback {
  mistakeId: number;
  errorType: ErrorTypeId;
  original: string;
  corrected: string;
}

interface Props {
  scenario: Scenario;
  onExit: () => void;
}

export function RoleplaySessionScreen({ scenario, onExit }: Props) {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [showPhrases, setShowPhrases] = useState(true);
  const [latestFeedback, setLatestFeedback] = useState<ActiveCardFeedback | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { session, openingMessage } = await createSession(
        scenario.id,
        scenario.level,
        scenario.opening_line
      );
      if (mounted) {
        setSessionId(session.id);
        setMessages([openingMessage]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [scenario]);

  async function handleSend() {
    const text = draft.trim();
    if (!text || sessionId === null || busy) {
      return;
    }
    setBusy(true);
    setDraft('');
    try {
      const userMsg = await appendMessage(sessionId, 'user', text);
      const updatedHistory = [...messages, userMsg];
      setMessages(updatedHistory);

      // 1) Roleplay partner reply
      const replyText = await inferenceEngine.generateRoleplayReply(scenario, updatedHistory);
      await appendMessage(sessionId, 'assistant', replyText);
      setMessages(await listSessionMessages(sessionId));

      // 2) Separate grammar correction check + whitespace/punctuation guard
      const rawCorr = await inferenceEngine.checkSentenceGrammar(text);
      const filtered = filterCorrectionResult(text, rawCorr);
      if (filtered.shouldShow && filtered.errorType) {
        const exp = getErrorExplanation(filtered.errorType);
        const mistake = await recordMistakeAndFlashcard({
          messageId: userMsg.id,
          errorType: filtered.errorType,
          original: filtered.original,
          corrected: filtered.corrected,
          explanationEn: exp?.explanation_en ?? '',
          explanationKmDraft: exp?.explanation_km_draft ?? '',
        });
        setLatestFeedback({
          mistakeId: mistake.id,
          errorType: filtered.errorType,
          original: filtered.original,
          corrected: filtered.corrected,
        });
      }
    } finally {
      setBusy(false);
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
      'Your report was saved on-device. Nothing is uploaded unless you opt in to export reports.'
    );
  }

  const activeExplanation = latestFeedback
    ? getErrorExplanation(latestFeedback.errorType)
    : undefined;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onExit} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </Pressable>
        <View style={styles.headerTitles}>
          <Text style={styles.title} numberOfLines={1}>
            {scenario.title} ({scenario.level})
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            Goal: {scenario.learner_goal}
          </Text>
        </View>
        <Pressable onPress={() => setShowPhrases((v) => !v)} style={styles.phraseToggle}>
          <Text style={styles.phraseToggleText}>{showPhrases ? 'Hide Tips' : 'Phrases'}</Text>
        </Pressable>
      </View>

      {showPhrases && (
        <View style={styles.phrasesBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {scenario.key_phrases.map((phrase) => (
              <Pressable
                key={phrase}
                style={styles.phraseChip}
                onPress={() => setDraft(phrase)}
              >
                <Text style={styles.phraseChipText}>{phrase}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={messages}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={styles.chatList}
        renderItem={({ item }) => {
          const isUser = item.role === 'user';
          return (
            <View
              style={[
                styles.bubble,
                isUser ? styles.userBubble : styles.assistantBubble,
              ]}
            >
              <Text style={[styles.bubbleText, isUser && styles.userBubbleText]}>
                {item.text}
              </Text>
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
            <Text style={styles.savedFlashcardTag}>Saved to SM-2 Flashcards</Text>
            <Pressable onPress={handleReportWrongCorrection}>
              <Text style={styles.reportLink}>Report wrong correction</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.composerRow}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Type your reply (try 'Please open the light' to preview correction)..."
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
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: { paddingRight: 10, paddingVertical: 4 },
  backBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 14 },
  headerTitles: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  subtitle: { fontSize: 12, color: '#475569' },
  phraseToggle: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  phraseToggleText: { color: '#1D4ED8', fontSize: 12, fontWeight: '600' },
  phrasesBar: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  phraseChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  phraseChipText: { fontSize: 12, color: '#1E293B' },
  chatList: { padding: 12, gap: 10 },
  bubble: { maxWidth: '84%', padding: 12, borderRadius: 12 },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#1D4ED8' },
  bubbleText: { fontSize: 14, color: '#0F172A', lineHeight: 20 },
  userBubbleText: { color: '#FFFFFF' },
  correctionCard: {
    marginHorizontal: 12,
    marginBottom: 8,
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
  savedFlashcardTag: { fontSize: 11, fontWeight: '600', color: '#0369A1' },
  reportLink: { fontSize: 11, color: '#B91C1C', textDecorationLine: 'underline' },
  composerRow: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    alignItems: 'flex-end',
    gap: 8,
  },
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
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  sendBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
