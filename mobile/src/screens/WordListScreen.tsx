import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { saveWordToFlashcards } from '../db/repository';
import { CEFR_LEVELS, filterWords } from '../services/bundledContent';
import type { CefrLevel, CefrWordEntry } from '../types/domain';

export function WordListScreen() {
  const [selectedLevel, setSelectedLevel] = useState<CefrLevel | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const words = filterWords(selectedLevel, query);

  async function handleAddCard(word: CefrWordEntry) {
    await saveWordToFlashcards(word);
    setSavedIds((prev) => ({ ...prev, [word.id]: true }));
  }

  return (
    <View style={styles.container}>
      <View style={styles.searchBar}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search 100 offline CEFR A1–C1 words..."
          value={query}
          onChangeText={setQuery}
        />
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
        data={words}
        keyExtractor={(w) => w.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const saved = Boolean(savedIds[item.id]);
          return (
            <View style={styles.card}>
              <View style={styles.headerRow}>
                <Text style={styles.term}>
                  {item.term} <Text style={styles.pos}>({item.pos})</Text>
                </Text>
                <Text style={styles.levelBadge}>{item.level}</Text>
              </View>
              <Text style={styles.defn}>{item.definition_en}</Text>
              <Text style={styles.glossKm}>{item.gloss_km_draft}</Text>
              <Text style={styles.example}>Example: &ldquo;{item.example_en}&rdquo;</Text>
              <Pressable
                style={[styles.saveBtn, saved && styles.saveBtnDone]}
                onPress={() => handleAddCard(item)}
              >
                <Text style={[styles.saveBtnText, saved && styles.saveBtnTextDone]}>
                  {saved ? 'Added to SM-2 Flashcards ✓' : '+ Save to Flashcards'}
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
  searchBar: { padding: 12, backgroundColor: '#FFFFFF' },
  searchInput: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingBottom: 10,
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
  listContent: { padding: 12, gap: 10 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  term: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  pos: { fontSize: 13, fontWeight: '400', color: '#64748B' },
  levelBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  defn: { fontSize: 13, color: '#1E293B', marginTop: 6 },
  glossKm: { fontSize: 13, color: '#0369A1', marginTop: 4 },
  example: { fontSize: 12, fontStyle: 'italic', color: '#475569', marginTop: 6 },
  saveBtn: {
    marginTop: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
  },
  saveBtnDone: { backgroundColor: '#DCFCE7' },
  saveBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  saveBtnTextDone: { color: '#166534' },
});
