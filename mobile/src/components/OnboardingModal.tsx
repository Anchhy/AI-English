import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatBytes, getDefaultPackForTier } from '../config/modelManifest';
import type { DeviceCapabilityProfile } from '../services/deviceTier';

interface Props {
  visible: boolean;
  deviceProfile: DeviceCapabilityProfile;
  onStartBundledNow: () => void;
  onGoToModelDownloads: () => void;
}

/**
 * Week 22 Onboarding Modal:
 * Upfront Wi-Fi download sizes, clear offline-privacy guarantee, and immediate
 * access to bundled content before models finish downloading.
 */
export function OnboardingModal({
  visible,
  deviceProfile,
  onStartBundledNow,
  onGoToModelDownloads,
}: Props) {
  const llmPack = getDefaultPackForTier(deviceProfile.recommendedTier, 'llm');
  const sttPack = getDefaultPackForTier(deviceProfile.recommendedTier, 'stt');

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.kicker}>WELCOME • ស្វាគមន៍</Text>
          <Text style={styles.title}>Pocket English Tutor</Text>
          <Text style={styles.lead}>
            Built for Khmer speakers to practice real-world English conversations with
            zero embarrassment and zero mobile data bills.
          </Text>

          <View style={styles.infoCard}>
            <Text style={styles.cardHeading}>1. 100% Offline & Private</Text>
            <Text style={styles.cardBody}>
              No account, no cloud AI servers, and nobody listening in. Your chats,
              mistakes, and flashcards stay strictly on your phone in SQLite.
            </Text>
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.cardHeading}>
              2. Upfront One-Time Wi-Fi Download ({deviceProfile.recommendedTier.toUpperCase()} Pack)
            </Text>
            <Text style={styles.cardBody}>
              Detected {deviceProfile.detectedRamGb} GB RAM on {deviceProfile.deviceName}:
              {'\n'}• AI Tutor ({llmPack.modelFamily}): {formatBytes(llmPack.expectedBytes)}
              {'\n'}• Optional Offline Voice ({sttPack.modelFamily}):{' '}
              {formatBytes(sttPack.expectedBytes)}
            </Text>
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.cardHeading}>3. Useful Immediately Before Download</Text>
            <Text style={styles.cardBody}>
              20 roleplay guides, 100 CEFR words, 15 Khmer grammar cheat sheets, and
              offline flashcards work right now with zero download wait.
            </Text>
          </View>

          <Pressable style={styles.primaryBtn} onPress={onStartBundledNow}>
            <Text style={styles.primaryBtnText}>Start Practicing Bundled Content Now</Text>
          </Pressable>
          <Pressable style={styles.secondaryBtn} onPress={onGoToModelDownloads}>
            <Text style={styles.secondaryBtnText}>Open Wi-Fi Model Downloader First</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
  kicker: { fontSize: 11, fontWeight: '800', color: '#1D4ED8', letterSpacing: 0.6 },
  title: { fontSize: 22, fontWeight: '800', color: '#0F172A' },
  lead: { fontSize: 13, color: '#475569', lineHeight: 19 },
  infoCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeading: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginBottom: 3 },
  cardBody: { fontSize: 12, color: '#334155', lineHeight: 18 },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
});
