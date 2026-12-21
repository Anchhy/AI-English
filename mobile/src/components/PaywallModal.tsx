import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { PRICING_DISPLAY } from '../utils/entitlementPolicy';
import type { EntitlementPlan } from '../types/domain';

interface Props {
  visible: boolean;
  currentPlan: EntitlementPlan;
  onSelectPlan: (plan: EntitlementPlan) => void;
  onClose: () => void;
}

/**
 * Week 23 Ethical Offline Paywall:
 * Core 12 MVP scenarios + Words + Grammar + Flashcards stay free forever;
 * Pro ($4.99 one-time or $1.49/mo) unlocks all 20 extended B2/C1 career & executive scenarios.
 */
export function PaywallModal({ visible, currentPlan, onSelectPlan, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.badge}>PRO SCENARIO PACK</Text>
          <Text style={styles.title}>Unlock All 20 Roleplay Scenarios</Text>
          <Text style={styles.desc}>
            Because all AI runs offline on your phone, we have zero monthly cloud
            server markups—so you can unlock the full career, negotiation, and
            executive Q&A library at student-friendly pricing.
          </Text>

          <View style={styles.perksBox}>
            <Text style={styles.perk}>✓ All 20 A1–C1 scenarios (including 8 advanced B2/C1 workplace & travel scenarios)</Text>
            <Text style={styles.perk}>✓ Unlimited offline voice roleplays, 0.75× slow audio & tap-a-word replay</Text>
            <Text style={styles.perk}>✓ Unlimited SM-2 flashcards & weekly recurring-error insights</Text>
          </View>

          <Pressable
            style={styles.lifetimeBtn}
            onPress={() => onSelectPlan('pro_lifetime')}
          >
            <Text style={styles.lifetimeTitle}>
              One-Time Lifetime Unlock — {PRICING_DISPLAY.pro_lifetime}
            </Text>
            <Text style={styles.lifetimeSub}>Pay once, keep offline forever (Recommended)</Text>
          </Pressable>

          <Pressable
            style={styles.monthlyBtn}
            onPress={() => onSelectPlan('pro_monthly')}
          >
            <Text style={styles.monthlyTitle}>
              Low Monthly Pass — {PRICING_DISPLAY.pro_monthly}
            </Text>
          </Pressable>

          {currentPlan !== 'free' && (
            <Pressable
              style={styles.resetBtn}
              onPress={() => onSelectPlan('free')}
            >
              <Text style={styles.resetText}>Switch back to Free Tier (Dev Test)</Text>
            </Pressable>
          )}

          <Pressable style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeText}>Continue with Free Core 12 Scenarios</Text>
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
  badge: {
    alignSelf: 'flex-start',
    fontSize: 10,
    fontWeight: '800',
    color: '#1E40AF',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  desc: { fontSize: 13, color: '#475569', lineHeight: 19 },
  perksBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  perk: { fontSize: 12, color: '#1E293B', lineHeight: 17 },
  lifetimeBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  lifetimeTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  lifetimeSub: { color: '#DBEAFE', fontSize: 11, marginTop: 2 },
  monthlyBtn: {
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  monthlyTitle: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  resetBtn: { alignItems: 'center', paddingVertical: 4 },
  resetText: { fontSize: 12, color: '#B45309' },
  closeBtn: { alignItems: 'center', paddingVertical: 6 },
  closeText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
});
