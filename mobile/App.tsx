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
import { OnboardingModal } from './src/components/OnboardingModal';
import { PaywallModal } from './src/components/PaywallModal';
import { getModelPackById } from './src/config/modelManifest';
import {
  getAppSetting,
  getDatabase,
  getModelDownloadRecord,
  logLocalEvent,
  setAppSetting,
} from './src/db/repository';
import { detectDeviceCapabilities } from './src/services/deviceTier';
import {
  inferenceEngine,
  isNativeLlamaRnAvailable,
} from './src/services/inferenceAdapter';
import { voiceMemoryCoordinator } from './src/services/memoryCoordinator';
import { ScenariosScreen } from './src/screens/ScenariosScreen';
import { RoleplaySessionScreen } from './src/screens/RoleplaySessionScreen';
import { WordListScreen } from './src/screens/WordListScreen';
import { GrammarCheatSheetsScreen } from './src/screens/GrammarCheatSheetsScreen';
import { ReviewAndTierScreen } from './src/screens/ReviewAndTierScreen';
import { ModelsScreen } from './src/screens/ModelsScreen';
import { ENTITLEMENT_SETTING_KEY } from './src/utils/entitlementPolicy';
import type { EntitlementPlan, Scenario } from './src/types/domain';

type TabKey = 'scenarios' | 'words' | 'grammar' | 'review' | 'models';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'scenarios', label: 'Roleplays' },
  { key: 'words', label: 'Words' },
  { key: 'grammar', label: 'Grammar' },
  { key: 'review', label: 'Review' },
  { key: 'models', label: 'Models' },
];

const ONBOARDING_KEY = 'onboarding_completed_v1';

export default function App() {
  const [dbReady, setDbReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('scenarios');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const [entitlementPlan, setEntitlementPlan] = useState<EntitlementPlan>('free');
  const [activeSessionState, setActiveSessionState] = useState<{
    scenario: Scenario;
    resumeSessionId?: number;
  } | null>(null);

  const deviceProfile = detectDeviceCapabilities();

  useEffect(() => {
    let mounted = true;
    (async () => {
      await getDatabase();

      const [lanOn, lanUrl, lanModel, savedPackId, onboarded, savedPlan] =
        await Promise.all([
          getAppSetting('lan_ollama_enabled'),
          getAppSetting('lan_ollama_url'),
          getAppSetting('lan_ollama_model'),
          getAppSetting('active_pack_id'),
          getAppSetting(ONBOARDING_KEY),
          getAppSetting(ENTITLEMENT_SETTING_KEY),
        ]);

      if (lanOn === 'true' && lanUrl) {
        inferenceEngine.configureLanBridge({
          enabled: true,
          hostUrl: lanUrl,
          modelTag: lanModel ?? 'qwen3:1.7b',
        });
      }

      if (
        savedPlan === 'free' ||
        savedPlan === 'pro_lifetime' ||
        savedPlan === 'pro_monthly'
      ) {
        setEntitlementPlan(savedPlan);
      }

      if (onboarded !== 'true') {
        setShowOnboarding(true);
      }

      if (savedPackId && isNativeLlamaRnAvailable()) {
        const pack = getModelPackById(savedPackId);
        const rec = await getModelDownloadRecord(savedPackId);
        if (pack && rec?.status === 'ready' && rec.local_uri) {
          try {
            await inferenceEngine.loadVerifiedModel(pack, rec.local_uri);
          } catch {
            // Leave unloaded if low memory on cold boot
          }
        }
      }

      if (mounted) {
        setDbReady(true);
      }
    })();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        voiceMemoryCoordinator.releaseAllOnBackground();
      }
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  async function completeOnboarding(openModels: boolean) {
    await setAppSetting(ONBOARDING_KEY, 'true');
    await logLocalEvent('onboarding_completed', {
      recommended_tier: deviceProfile.recommendedTier,
      opened_models_first: openModels,
    });
    setShowOnboarding(false);
    if (openModels) {
      setActiveTab('models');
    }
  }

  async function handleSelectPlan(plan: EntitlementPlan) {
    setEntitlementPlan(plan);
    await setAppSetting(ENTITLEMENT_SETTING_KEY, plan);
    await logLocalEvent('entitlement_changed', { plan });
    setShowPaywall(false);
  }

  if (!dbReady) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.loadingText}>Initializing offline SQLite v3 database...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <OnboardingModal
        visible={showOnboarding}
        deviceProfile={deviceProfile}
        onStartBundledNow={() => completeOnboarding(false)}
        onGoToModelDownloads={() => completeOnboarding(true)}
      />
      <PaywallModal
        visible={showPaywall}
        currentPlan={entitlementPlan}
        onSelectPlan={handleSelectPlan}
        onClose={() => setShowPaywall(false)}
      />

      {activeSessionState ? (
        <RoleplaySessionScreen
          scenario={activeSessionState.scenario}
          resumeSessionId={activeSessionState.resumeSessionId}
          onExit={() => setActiveSessionState(null)}
        />
      ) : (
        <>
          <View style={styles.topBar}>
            <Text style={styles.appTitle}>Pocket English Tutor</Text>
            <Pressable onPress={() => setShowPaywall(true)}>
              <Text style={styles.offlineBadge}>
                {entitlementPlan === 'free' ? 'OFFLINE • FREE' : 'OFFLINE • PRO'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.body}>
            {activeTab === 'scenarios' && (
              <ScenariosScreen
                entitlementPlan={entitlementPlan}
                onSelectScenario={(scenario, resumeSessionId) =>
                  setActiveSessionState({ scenario, resumeSessionId })
                }
                onOpenPaywall={() => setShowPaywall(true)}
              />
            )}
            {activeTab === 'words' && <WordListScreen />}
            {activeTab === 'grammar' && <GrammarCheatSheetsScreen />}
            {activeTab === 'review' && (
              <ReviewAndTierScreen
                entitlementPlan={entitlementPlan}
                onOpenModelsTab={() => setActiveTab('models')}
                onOpenGrammarTab={() => setActiveTab('grammar')}
                onOpenPaywall={() => setShowPaywall(true)}
              />
            )}
            {activeTab === 'models' && <ModelsScreen />}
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
  tabLabel: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  tabLabelActive: { color: '#1D4ED8', fontWeight: '800' },
});
