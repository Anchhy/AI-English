import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getWeeklySummaryStats, listRecentSessions } from '../db/repository';
import {
  CEFR_LEVELS,
  getScenarioById,
  getScenariosByLevel,
} from '../services/bundledContent';
import { canAccessScenario } from '../utils/entitlementPolicy';
import type {
  CefrLevel,
  EntitlementPlan,
  Scenario,
  SessionSummaryRecord,
} from '../types/domain';

interface Props {
  entitlementPlan: EntitlementPlan;
  onSelectScenario: (scenario: Scenario, resumeSessionId?: number) => void;
  onOpenPaywall: () => void;
}

export function ScenariosScreen({
  entitlementPlan,
  onSelectScenario,
  onOpenPaywall,
}: Props) {
  const [selectedLevel, setSelectedLevel] = useState<CefrLevel | 'ALL'>('ALL');
  const [coreMvpOnly, setCoreMvpOnly] = useState<boolean>(false);
  const [recentSessions, setRecentSessions] = useState<SessionSummaryRecord[]>([]);
  const [completedScenarios, setCompletedScenarios] = useState<number>(0);
  const [streakDays, setStreakDays] = useState<number>(0);

  const loadHistory = useCallback(async () => {
    const [rows, weekly] = await Promise.all([
      listRecentSessions(5),
      getWeeklySummaryStats(),
    ]);
    setRecentSessions(rows);
    setCompletedScenarios(weekly.distinctScenariosCompleted);
    setStreakDays(weekly.currentStreakDays);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const scenarios = getScenariosByLevel(selectedLevel, coreMvpOnly);

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        <View style={styles.bannerTop}>
          <Text style={styles.bannerTitle}>
            🔥 {streakDays}d Streak • 7-Day Pilot: {Math.min(7, completedScenarios)}/7 Scenarios
          </Text>
          <View style={styles.scopeToggle}>
            <Pressable
              onPress={() => setCoreMvpOnly(true)}
              style={[styles.scopeBtn, coreMvpOnly && styles.scopeBtnActive]}
            >
              <Text style={[styles.scopeText, coreMvpOnly && styles.scopeTextActive]}>
                Free 12
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setCoreMvpOnly(false)}
              style={[styles.scopeBtn, !coreMvpOnly && styles.scopeBtnActive]}
            >
              <Text style={[styles.scopeText, !coreMvpOnly && styles.scopeTextActive]}>
                All 20
              </Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.bannerSub}>
          Plan: {entitlementPlan === 'free' ? 'Free Core 12' : 'Pro All 20 Unlocked ✓'} •
          Text & offline voice ready
        </Text>
      </View>

      {recentSessions.length > 0 && (
        <View style={styles.recentStrip}>
          <Text style={styles.recentHeader}>Resume Recent Practice:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {recentSessions.map((sess) => {
              const sc = getScenarioById(sess.scenario_id);
              if (!sc) return null;
              return (
                <Pressable
                  key={sess.id}
                  style={styles.recentChip}
                  onPress={() => onSelectScenario(sc, sess.id)}
                >
                  <Text style={styles.recentChipTitle} numberOfLines={1}>
                    {sc.title} ({sess.level})
                  </Text>
                  <Text style={styles.recentChipMeta}>
                    {sess.message_count} msgs • Tap to resume
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={styles.filterRow}>
        {(['ALL', ...CEFR_LEVELS] as const).map((lvl) => {
          const active = selectedLevel === lvl;
          return (
            <Pressable
              key={lvl}
              onPress={() => setSelectedLevel(lvl)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>{lvl}</Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={scenarios}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const unlocked = canAccessScenario(item.id, entitlementPlan);
          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <View style={styles.badgesWrap}>
                  {!unlocked && <Text style={styles.proBadge}>PRO</Text>}
                  <View style={styles.levelBadge}>
                    <Text style={styles.levelBadgeText}>{item.level}</Text>
                  </View>
                </View>
              </View>
              <Text style={styles.roleText}>Partner: {item.ai_role}</Text>
              <Text style={styles.goalText}>Goal: {item.learner_goal}</Text>
              <Text style={styles.phrasePreview}>
                Key phrase: &ldquo;{item.key_phrases[0]}&rdquo;
              </Text>
              <Pressable
                style={[styles.startButton, !unlocked && styles.lockedButton]}
                onPress={() =>
                  unlocked ? onSelectScenario(item) : onOpenPaywall()
                }
              >
                <Text style={styles.startButtonText}>
                  {unlocked ? 'Start Roleplay' : '🔒 Unlock Pro Scenario Pack'}
                </Text>
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F8FA' },
  banner: {
    backgroundColor: '#E8F4FD',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#CFE6F8',
  },
  bannerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bannerTitle: { fontSize: 12, fontWeight: '800', color: '#0B4F71' },
  bannerSub: { fontSize: 11, color: '#245E7D', marginTop: 4 },
  scopeToggle: {
    flexDirection: 'row',
    backgroundColor: '#CFE6F8',
    borderRadius: 8,
    padding: 2,
  },
  scopeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  scopeBtnActive: { backgroundColor: '#0B4F71' },
  scopeText: { fontSize: 11, fontWeight: '700', color: '#0B4F71' },
  scopeTextActive: { color: '#FFFFFF' },
  recentStrip: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  recentHeader: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 6 },
  recentChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    maxWidth: 190,
  },
  recentChipTitle: { fontSize: 12, fontWeight: '700', color: '#1E3A8A' },
  recentChipMeta: { fontSize: 11, color: '#64748B', marginTop: 1 },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  pillActive: { backgroundColor: '#1D4ED8' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  pillTextActive: { color: '#FFFFFF' },
  listContent: { padding: 12, gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', flex: 1, paddingRight: 8 },
  badgesWrap: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  proBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
  },
  levelBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  levelBadgeText: { fontSize: 12, fontWeight: '700', color: '#1E40AF' },
  roleText: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 4 },
  goalText: { fontSize: 13, color: '#334155', lineHeight: 18, marginBottom: 6 },
  phrasePreview: { fontSize: 12, fontStyle: 'italic', color: '#64748B', marginBottom: 10 },
  startButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  lockedButton: { backgroundColor: '#334155' },
  startButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
