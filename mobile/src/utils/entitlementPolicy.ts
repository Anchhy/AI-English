import type { EntitlementPlan } from '../types/domain.ts';

export const ENTITLEMENT_SETTING_KEY = 'entitlement_plan';

export const PRICING_DISPLAY = {
  pro_lifetime: '$4.99 one-time unlock',
  pro_monthly: '$1.49 / month',
};

/**
 * Core 12 MVP scenarios selected across A1-C1 per the 24-Week Solo Plan:
 * "Start with 12 strong scenarios and grow toward 20 after the pilot."
 */
export const CORE_12_SCENARIO_IDS = new Set<string>([
  'a1-cafe-order',
  'a1-asking-directions',
  'a1-self-intro-small-talk',
  'a2-hotel-checkin',
  'a2-doctor-visit',
  'a2-restaurant-wrong-order',
  'b1-office-small-talk',
  'b1-daily-standup-update',
  'b1-rescheduling-meeting',
  'b2-job-interview',
  'b2-disagreeing-politely-work',
  'c1-salary-scope-negotiation',
]);

/**
 * Pure entitlement check (Week 23 Paywall):
 * - Core 12 MVP scenarios + 100 CEFR words + 15 grammar cheat sheets + SM-2 review are 100% free forever.
 * - Extended 8 B2/C1 professional & travel scenarios require Pro (`pro_lifetime` or `pro_monthly`).
 */
export function canAccessScenario(scenarioId: string, plan: EntitlementPlan): boolean {
  if (CORE_12_SCENARIO_IDS.has(scenarioId)) {
    return true;
  }
  return plan === 'pro_lifetime' || plan === 'pro_monthly';
}
