import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  buildOptInReportExportPayload,
  getFlashcardMasteryCounts,
  getLocalStats,
  getWeeklySummaryStats,
  listDueFlashcards,
  listTopMistakes,
  reviewFlashcard,
} from '../db/repository';
import { getErrorExplanation } from '../services/bundledContent';
import { detectDeviceCapabilities } from '../services/deviceTier';
import {
  isDailyReminderEnabled,
  setDailyReviewReminder,
} from '../services/notificationsService';
import { exportOptInPilotFeedbackBundle } from '../services/reportExportService';
import { voiceTtsService } from '../services/voiceTtsService';
import type {
  EntitlementPlan,
  FlashcardDeckFilter,
  FlashcardRecord,
  MistakeRecord,
  WeeklySummaryStats,
} from '../types/domain';
import type { Sm2Grade } from '../utils/sm2';

interface Props {
  entitlementPlan: EntitlementPlan;
  onOpenModelsTab?: () => void;
  onOpenGrammarTab?: () => void;
  onOpenPaywall?: () => void;
}

export function ReviewAndTierScreen({
  entitlementPlan,
  onOpenModelsTab,
  onOpenGrammarTab,
  onOpenPaywall,
}: Props) {
  const [deckFilter, setDeckFilter] = useState<FlashcardDeckFilter>('all');
  const [dueCards, setDueCards] = useState<FlashcardRecord[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [topMistakes, setTopMistakes] = useState<MistakeRecord[]>([]);
  const [mastery, setMastery] = useState({
    newCards: 0,
    learningCards: 0,
    matureCards: 0,
  });
  const [weekly, setWeekly] = useState<WeeklySummaryStats>({
    currentStreakDays: 0,
    activeDaysLast7: 0,
    turnsLast7Days: 0,
    reviewsLast7Days: 0,
    voiceMinutesLast7Days: 0,
    distinctScenariosCompleted: 0,
    top3RecurringErrors: [],
  });
  const [stats, setStats] = useState({
    totalSessions: 0,
    totalMistakes: 0,
    totalFlashcards: 0,
    dueFlashcards: 0,
    pendingReports: 0,
  });
  const [reminderOn, setReminderOn] = useState(false);

  const deviceProfile = detectDeviceCapabilities();

  const reload = useCallback(async () => {
    const [due, mistakes, s, w, m, rem] = await Promise.all([
      listDueFlashcards(deckFilter),
      listTopMistakes(5),
      getLocalStats(),
      getWeeklySummaryStats(),
      getFlashcardMasteryCounts(),
      isDailyReminderEnabled(),
    ]);
    setDueCards(due);
    setTopMistakes(mistakes);
    setStats(s);
    setWeekly(w);
    setMastery(m);
    setReminderOn(rem);
    setRevealed(false);
  }, [deckFilter]);

  useEffect(() => {
    reload();
  }, [reload]);

  const currentCard = dueCards[0];

  async function handleGrade(grade: Sm2Grade) {
    if (!currentCard) {
      return;
    }
    await reviewFlashcard(currentCard, grade);
    await reload();
  }

  async function handleToggleReminder(next: boolean) {
    const res = await setDailyReviewReminder(next, 19, 30);
    setReminderOn(res.enabled);
    Alert.alert('Offline Review Reminder', res.message);
  }

  async function handleShareOptInBundle() {
    try {
      const res = await exportOptInPilotFeedbackBundle();
      if (!res.shared) {
        const payload = await buildOptInReportExportPayload();
        Alert.alert(
          'Local Bundle Written',
          `Saved ${payload.length} report(s) to ${res.fileUri}`
        );
      }
      await reload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Export Error', msg);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Week 21 Weekly Summary & Streaks */}
      <View style={styles.weeklyCard}>
        <View style={styles.weeklyHeader}>
          <Text style={styles.weeklyTitle}>Weekly Summary & Streak</Text>
          <Text style={styles.streakPill}>🔥 {weekly.currentStreakDays} Day Streak</Text>
        </View>
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{weekly.activeDaysLast7}/7</Text>
            <Text style={styles.statLabel}>Active Days</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{weekly.turnsLast7Days}</Text>
            <Text style={styles.statLabel}>Chat Turns</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{weekly.reviewsLast7Days}</Text>
            <Text style={styles.statLabel}>Reviews</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{weekly.voiceMinutesLast7Days}</Text>
            <Text style={styles.statLabel}>Voice Min</Text>
          </View>
        </View>

        <Text style={styles.subHeading}>Top 3 Recurring Errors This Week:</Text>
        {weekly.top3RecurringErrors.length === 0 ? (
          <Text style={styles.emptyText}>
            Practice a few roleplay turns to see your top 3 grammar focus areas!
          </Text>
        ) : (
          weekly.top3RecurringErrors.map((err, idx) => {
            const exp = getErrorExplanation(err.error_type);
            return (
              <Pressable
                key={err.error_type}
                style={styles.topErrRow}
                onPress={onOpenGrammarTab}
              >
                <Text style={styles.topErrText}>
                  #{idx + 1} {exp?.name_en ?? err.error_type} ({err.total_count}×)
                </Text>
                <Text style={styles.jumpLink}>Open Cheat Sheet →</Text>
              </Pressable>
            );
          })
        )}
      </View>

      {/* Week 10 SM-2 Spaced Repetition Deck + Daily Reminder */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          SM-2 Flashcards ({dueCards.length} Due)
        </Text>
        <Text style={styles.masteryLine}>
          New: {mastery.newCards} • Learning: {mastery.learningCards} • Mature (21d+):{' '}
          {mastery.matureCards}
        </Text>

        <View style={styles.deckFilterRow}>
          {(
            [
              ['all', 'All Due'],
              ['mistake', 'Mistakes'],
              ['word', 'Vocabulary'],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setDeckFilter(key)}
              style={[styles.filterPill, deckFilter === key && styles.filterPillActive]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  deckFilter === key && styles.filterPillTextActive,
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>

        {currentCard ? (
          <View style={styles.flashcard}>
            <View style={styles.cardTopRow}>
              <Text style={styles.cardTag}>
                {currentCard.source_type === 'mistake'
                  ? 'Grammar Mistake'
                  : 'CEFR Vocabulary'}
              </Text>
              <Pressable
                onPress={() => voiceTtsService.speakUtterance(currentCard.front, 0.75)}
              >
                <Text style={styles.speakCardLink}>🐢 Pronounce</Text>
              </Pressable>
            </View>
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
                    style={[styles.gradeBtn, styles.gradeHard]}
                    onPress={() => handleGrade(3)}
                  >
                    <Text style={styles.gradeBtnText}>Hard</Text>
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
            All caught up in this deck! Save words or complete roleplay turns to add cards.
          </Text>
        )}

        <View style={styles.reminderRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.remTitle}>Daily 7:30 PM Offline Reminder</Text>
            <Text style={styles.remSub}>Local device notification — zero servers</Text>
          </View>
          <Switch value={reminderOn} onValueChange={handleToggleReminder} />
        </View>
      </View>

      {/* Recent Mistake Log */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recent Saved Mistakes</Text>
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

      {/* Week 11, 12 & 23 Opt-In Pilot Share, Hardware & Plan */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Privacy, Pilot Export & Plan</Text>
        <Text style={styles.packText}>
          Hardware: {deviceProfile.deviceName} ({deviceProfile.detectedRamGb} GB RAM →{' '}
          <Text style={styles.bold}>{deviceProfile.recommendedTier.toUpperCase()}</Text>)
        </Text>
        <Text style={styles.packText}>
          Current Plan:{' '}
          <Text style={styles.bold}>
            {entitlementPlan === 'free'
              ? 'Free Core 12 Scenarios'
              : entitlementPlan === 'pro_lifetime'
                ? 'Pro Lifetime Unlocked'
                : 'Pro Monthly Pass'}
          </Text>
        </Text>
        <Text style={styles.privacyNote}>
          Analytics stay 100% local in SQLite unless you explicitly share a feedback
          bundle below ({stats.pendingReports} unexported correction report(s)).
        </Text>
        <View style={styles.actionRow}>
          <Pressable style={styles.revealBtn} onPress={handleShareOptInBundle}>
            <Text style={styles.revealBtnText}>
              Share Opt-In Feedback Bundle ({stats.pendingReports})
            </Text>
          </Pressable>
          {onOpenModelsTab && (
            <Pressable style={styles.secondaryBtn} onPress={onOpenModelsTab}>
              <Text style={styles.secondaryBtnText}>Manage LLM & Whisper Models</Text>
            </Pressable>
          )}
          {onOpenPaywall && (
            <Pressable style={styles.secondaryBtn} onPress={onOpenPaywall}>
              <Text style={styles.secondaryBtnText}>
                {entitlementPlan === 'free'
                  ? 'Unlock All 20 Pro Scenarios ($4.99)'
                  : 'Manage Pro Plan'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F8FA' },
  content: { padding: 12, gap: 12 },
  weeklyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  weeklyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  weeklyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  streakPill: {
    fontSize: 12,
    fontWeight: '800',
    color: '#9A3412',
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statNum: { fontSize: 16, fontWeight: '800', color: '#1D4ED8' },
  statLabel: { fontSize: 10, color: '#475569', marginTop: 2 },
  subHeading: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  topErrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  topErrText: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  jumpLink: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 4 },
  masteryLine: { fontSize: 12, color: '#64748B', marginBottom: 10 },
  deckFilterRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
  },
  filterPillActive: { backgroundColor: '#1D4ED8' },
  filterPillText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  filterPillTextActive: { color: '#FFFFFF' },
  flashcard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cardTag: { fontSize: 11, fontWeight: '700', color: '#0369A1' },
  speakCardLink: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  cardFront: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 10 },
  cardBack: { fontSize: 14, color: '#15803D', marginBottom: 6 },
  cardHintKm: { fontSize: 13, color: '#475569', marginBottom: 12 },
  revealBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  revealBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  actionRow: { gap: 8, marginTop: 10 },
  gradeRow: { flexDirection: 'row', gap: 6 },
  gradeBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  gradeAgain: { backgroundColor: '#DC2626' },
  gradeHard: { backgroundColor: '#D97706' },
  gradeGood: { backgroundColor: '#16A34A' },
  gradeEasy: { backgroundColor: '#2563EB' },
  gradeBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 11 },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  remTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  remSub: { fontSize: 11, color: '#64748B' },
  emptyText: { fontSize: 13, color: '#64748B' },
  mistakeRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  mistakeType: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  mistakeFix: { fontSize: 13, color: '#1E293B', marginTop: 2 },
  packText: { fontSize: 13, color: '#1E293B', marginBottom: 3 },
  bold: { fontWeight: '700', color: '#1D4ED8' },
  privacyNote: { fontSize: 12, color: '#475569', marginTop: 6, fontStyle: 'italic' },
});
