import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { getDatabase } from './src/db/repository';
import { inferenceEngine } from './src/services/inferenceAdapter';
import { ScenariosScreen } from './src/screens/ScenariosScreen';
import { RoleplaySessionScreen } from './src/screens/RoleplaySessionScreen';
import { WordListScreen } from './src/screens/WordListScreen';
import { GrammarCheatSheetsScreen } from './src/screens/GrammarCheatSheetsScreen';
import { ReviewAndTierScreen } from './src/screens/ReviewAndTierScreen';
import type { Scenario } from './src/types/domain';

type TabKey = 'scenarios' | 'words' | 'grammar' | 'review';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'scenarios', label: 'Roleplays' },
  { key: 'words', label: 'Words' },
  { key: 'grammar', label: 'Grammar' },
  { key: 'review', label: 'Review' },
];

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('scenarios');
  const [activeScenario, setActiveScenario] = useState<Scenario | null>(null);

  useEffect(() => {
    let mounted = true;
    getDatabase().then(() => {
      if (mounted) {
        setDbReady(true);
      }
    });
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        inferenceEngine.releaseMemoryOnBackground();
      }
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  if (!dbReady) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.loadingText}>Initializing offline SQLite database...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      {activeScenario ? (
        <RoleplaySessionScreen
          scenario={activeScenario}
          onExit={() => setActiveScenario(null)}
        />
      ) : (
        <>
          <View style={styles.topBar}>
            <Text style={styles.appTitle}>Pocket English Tutor</Text>
            <Text style={styles.offlineBadge}>OFFLINE • KHMER EDITION</Text>
          </View>

          <View style={styles.body}>
            {activeTab === 'scenarios' && (
              <ScenariosScreen onSelectScenario={setActiveScenario} />
            )}
            {activeTab === 'words' && <WordListScreen />}
            {activeTab === 'grammar' && <GrammarCheatSheetsScreen />}
            {activeTab === 'review' && <ReviewAndTierScreen />}
          </View>

          <View style={styles.tabBar}>
            {TABS.map((t) => {
              const selected = activeTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  style={styles.tabItem}
                  onPress={() => setActiveTab(t.key)}
                >
                  <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  loadingText: { fontSize: 14, color: '#475569' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  appTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  offlineBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  tabLabel: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  tabLabelActive: { color: '#1D4ED8', fontWeight: '800' },
});
