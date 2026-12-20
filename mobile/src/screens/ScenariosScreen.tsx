import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CEFR_LEVELS, getScenariosByLevel } from '../services/bundledContent';
import type { CefrLevel, Scenario } from '../types/domain';

interface Props {
  onSelectScenario: (scenario: Scenario) => void;
}

export function ScenariosScreen({ onSelectScenario }: Props) {
  const [selectedLevel, setSelectedLevel] = useState<CefrLevel | 'ALL'>('ALL');
  const scenarios = getScenariosByLevel(selectedLevel);

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>100% Offline Bundled Content Ready</Text>
        <Text style={styles.bannerSub}>
          20 roleplay scenarios work immediately offline while on-device GGUF models are set up.
        </Text>
      </View>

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
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <View style={styles.levelBadge}>
                <Text style={styles.levelBadgeText}>{item.level}</Text>
              </View>
            </View>
            <Text style={styles.roleText}>Partner: {item.ai_role}</Text>
            <Text style={styles.goalText}>Goal: {item.learner_goal}</Text>
            <Text style={styles.phrasePreview}>
              Key phrase: &ldquo;{item.key_phrases[0]}&rdquo;
            </Text>
            <Pressable style={styles.startButton} onPress={() => onSelectScenario(item)}>
              <Text style={styles.startButtonText}>Start Roleplay</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F8FA' },
  banner: {
    backgroundColor: '#E8F4FD',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#CFE6F8',
  },
  bannerTitle: { fontSize: 13, fontWeight: '700', color: '#0B4F71' },
  bannerSub: { fontSize: 12, color: '#245E7D', marginTop: 2 },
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
  startButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
