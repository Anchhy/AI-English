import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  getLocalStats,
  listDueFlashcards,
  listTopMistakes,
  reviewFlashcard,
} from '../db/repository';
import { recommendPackForRamGb } from '../services/inferenceAdapter';
import type { FlashcardRecord, MistakeRecord } from '../types/domain';
import type { Sm2Grade } from '../utils/sm2';

export function ReviewAndTierScreen() {
  const [dueCards, setDueCards] = useState<FlashcardRecord[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [topMistakes, setTopMistakes] = useState<MistakeRecord[]>([]);
  const [stats, setStats] = useState({
    totalSessions: 0,
    totalMistakes: 0,
    totalFlashcards: 0,
    dueFlashcards: 0,
    pendingReports: 0,
  });
  const [simulatedRamGb, setSimulatedRamGb] = useState<4 | 6>(4);

  const reload = useCallback(async () => {
    const [due, mistakes, s] = await Promise.all([
      listDueFlashcards(),
      listTopMistakes(5),
      getLocalStats(),
    ]);
    setDueCards(due);
    setTopMistakes(mistakes);
    setStats(s);
    setRevealed(false);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const currentCard = dueCards[0];
  const recommendedPack = recommendPackForRamGb(simulatedRamGb);

  async function handleGrade(grade: Sm2Grade) {
    if (!currentCard) {
      return;
    }
    await reviewFlashcard(currentCard, grade);
    await reload();
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{stats.dueFlashcards}</Text>
          <Text style={styles.statLabel}>Due Cards</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{stats.totalMistakes}</Text>
          <Text style={styles.statLabel}>Mistakes</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{stats.totalSessions}</Text>
          <Text style={styles.statLabel}>Sessions</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>SM-2 Spaced Repetition Review</Text>
        {currentCard ? (
          <View style={styles.flashcard}>
            <Text style={styles.cardTag}>
              {currentCard.source_type === 'mistake' ? 'Grammar Mistake' : 'CEFR Vocabulary'}
            </Text>
            <Text style={styles.cardFront}>{currentCard.front}</Text>
            {revealed ? (
              <>
                <Text style={styles.cardBack}>{currentCard.back}</Text>
                {currentCard.hint_km ? (
                  <Text style={styles.cardHintKm}>{currentCard.hint_km}</Text>
                ) : null}
                <View style={styles.gradeRow}>
                  <Pressable
                    style={[styles.gradeBtn, styles.gradeAgain]}
                    onPress={() => handleGrade(1)}
                  >
                    <Text style={styles.gradeBtnText}>Again (1d)</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.gradeBtn, styles.gradeGood]}
                    onPress={() => handleGrade(4)}
                  >
                    <Text style={styles.gradeBtnText}>Good</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.gradeBtn, styles.gradeEasy]}
                    onPress={() => handleGrade(5)}
                  >
                    <Text style={styles.gradeBtnText}>Easy</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Pressable style={styles.revealBtn} onPress={() => setRevealed(true)}>
                <Text style={styles.revealBtnText}>Show Answer</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Text style={styles.emptyText}>
            No flashcards due right now. Save words from the Word List tab or practice a Roleplay!
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recurring Mistakes (SQLite)</Text>
        {topMistakes.length === 0 ? (
          <Text style={styles.emptyText}>No recorded mistakes yet.</Text>
        ) : (
          topMistakes.map((m) => (
            <View key={m.id} style={styles.mistakeRow}>
              <Text style={styles.mistakeType}>
                {m.error_type} (×{m.count})
              </Text>
              <Text style={styles.mistakeFix}>
                &ldquo;{m.original}&rdquo; → &ldquo;{m.corrected}&rdquo;
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Offline Model Pack Tier (Weeks 6–8 Preview)</Text>
        <View style={styles.tierToggleRow}>
          {([4, 6] as const).map((ram) => (
            <Pressable
              key={ram}
              onPress={() => setSimulatedRamGb(ram)}
              style={[
                styles.ramPill,
                simulatedRamGb === ram && styles.ramPillActive,
              ]}
            >
              <Text
                style={[
                  styles.ramPillText,
                  simulatedRamGb === ram && styles.ramPillTextActive,
                ]}
              >
                Simulate {ram} GB Phone
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.packText}>
          Recommended Tier: <Text style={styles.bold}>{recommendedPack.tier.toUpperCase()}</Text>
        </Text>
        <Text style={styles.packText}>Model: {recommendedPack.modelName}</Text>
        <Text style={styles.packText}>
          One-time Wi-Fi Download: ~{recommendedPack.estimatedDownloadGb} GB
        </Text>
        <Text style={styles.packText}>Voice Plan: {recommendedPack.voiceSupportSummary}</Text>
        <Text style={styles.privacyNote}>
          Privacy: All chats, flashcards, and {stats.pendingReports} pending correction report(s)
          stay strictly on-device in SQLite.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F8FA' },
  content: { padding: 12, gap: 12 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statNum: { fontSize: 20, fontWeight: '800', color: '#1D4ED8' },
  statLabel: { fontSize: 12, color: '#475569', marginTop: 2 },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 10 },
  flashcard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cardTag: { fontSize: 11, fontWeight: '700', color: '#0369A1', marginBottom: 6 },
  cardFront: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 10 },
  cardBack: { fontSize: 14, color: '#15803D', marginBottom: 6 },
  cardHintKm: { fontSize: 13, color: '#475569', marginBottom: 12 },
  revealBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  revealBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  gradeRow: { flexDirection: 'row', gap: 8 },
  gradeBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  gradeAgain: { backgroundColor: '#DC2626' },
  gradeGood: { backgroundColor: '#16A34A' },
  gradeEasy: { backgroundColor: '#2563EB' },
  gradeBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  emptyText: { fontSize: 13, color: '#64748B' },
  mistakeRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  mistakeType: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  mistakeFix: { fontSize: 13, color: '#1E293B', marginTop: 2 },
  tierToggleRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  ramPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  ramPillActive: { backgroundColor: '#1D4ED8' },
  ramPillText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  ramPillTextActive: { color: '#FFFFFF' },
  packText: { fontSize: 13, color: '#1E293B', marginBottom: 3 },
  bold: { fontWeight: '700', color: '#1D4ED8' },
  privacyNote: { fontSize: 12, color: '#475569', marginTop: 8, fontStyle: 'italic' },
});
