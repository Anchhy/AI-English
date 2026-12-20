import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getAllCheatSheets } from '../services/bundledContent';
import type { GrammarCheatSheet } from '../types/domain';

export function GrammarCheatSheetsScreen() {
  const sheets = getAllCheatSheets();
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});

  function renderCard({ item }: { item: GrammarCheatSheet }) {
    const picked = selectedAnswers[item.id];
    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.badge}>{item.level}</Text>
        </View>
        <Text style={styles.ruleText}>{item.pattern_rule_en}</Text>
        <Text style={styles.khmerTipEn}>Khmer L1 Note: {item.khmer_l1_tip_en}</Text>
        <Text style={styles.khmerTipKm}>{item.tip_km_draft}</Text>

        <View style={styles.examplesBox}>
          {item.dont_examples.map((bad, i) => (
            <View key={bad} style={styles.pairBlock}>
              <Text style={styles.badText}>✗ {bad}</Text>
              <Text style={styles.goodText}>✓ {item.do_examples[i]}</Text>
            </View>
          ))}
        </View>

        <View style={styles.quizBox}>
          <Text style={styles.quizPrompt}>Quick Check: {item.quick_check.prompt}</Text>
          <View style={styles.optionsRow}>
            {item.quick_check.options.map((opt, idx) => {
              const isPicked = picked === idx;
              const isRight = idx === item.quick_check.correct_index;
              return (
                <Pressable
                  key={opt}
                  onPress={() =>
                    setSelectedAnswers((prev) => ({ ...prev, [item.id]: idx }))
                  }
                  style={[
                    styles.optBtn,
                    isPicked && (isRight ? styles.optCorrect : styles.optWrong),
                  ]}
                >
                  <Text style={styles.optText}>{opt}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={sheets}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.listContent}
        renderItem={renderCard}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F8FA' },
  listContent: { padding: 12, gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { fontSize: 15, fontWeight: '700', color: '#0F172A', flex: 1, paddingRight: 8 },
  badge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ruleText: { fontSize: 13, color: '#1E293B', marginTop: 8, lineHeight: 19 },
  khmerTipEn: { fontSize: 12, color: '#475569', marginTop: 6, fontWeight: '600' },
  khmerTipKm: { fontSize: 12, color: '#0369A1', marginTop: 4 },
  examplesBox: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    gap: 6,
  },
  pairBlock: { gap: 2 },
  badText: { fontSize: 12, color: '#B91C1C' },
  goodText: { fontSize: 12, color: '#15803D', fontWeight: '600' },
  quizBox: { marginTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10 },
  quizPrompt: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 8 },
  optionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  optCorrect: { backgroundColor: '#DCFCE7', borderColor: '#16A34A' },
  optWrong: { backgroundColor: '#FEE2E2', borderColor: '#DC2626' },
  optText: { fontSize: 12, color: '#0F172A', fontWeight: '600' },
});
