import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  getDefaultPackForTier,
  getProductionModelPacks,
} from '../src/config/modelManifest.ts';
import { CREATE_TABLES_SQL, SCHEMA_VERSION } from '../src/db/schema.ts';
import {
  aggregateLast7Days,
  computeStreakDays,
  offsetDayKey,
  toLocalDayKey,
} from '../src/utils/analyticsAndStreaks.ts';
import {
  canAccessScenario,
  CORE_12_SCENARIO_IDS,
} from '../src/utils/entitlementPolicy.ts';
import {
  evaluateVoiceTurnLatency,
  selectDefaultVoiceMemoryStrategy,
  VOICE_LATENCY_TARGET_MS,
} from '../src/utils/voiceMemoryPolicy.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..', '..');

test('Week 21 streak calculator counts consecutive days including yesterday grace and resets after gap', () => {
  const ref = new Date(2026, 11, 21, 10, 0, 0); // Dec 21, 2026 local
  const d0 = toLocalDayKey(ref);
  const d1 = offsetDayKey(ref, -1);
  const d2 = offsetDayKey(ref, -2);
  const d4 = offsetDayKey(ref, -4);

  assert.equal(computeStreakDays([d0, d1, d2, d4], ref), 3);
  // Not practiced yet today, but practiced yesterday + 2 days ago -> streak 2 preserved
  assert.equal(computeStreakDays([d1, d2], ref), 2);
  // Only practiced 2 days ago -> streak broken -> 0
  assert.equal(computeStreakDays([d2], ref), 0);

  const weekly = aggregateLast7Days(
    [
      { day_key: d0, turns_count: 6, reviews_count: 10, voice_seconds: 90, updated_at: '' },
      { day_key: d1, turns_count: 4, reviews_count: 5, voice_seconds: 30, updated_at: '' },
      {
        day_key: offsetDayKey(ref, -10),
        turns_count: 99,
        reviews_count: 99,
        voice_seconds: 600,
        updated_at: '',
      },
    ],
    ref
  );
  assert.equal(weekly.activeDaysLast7, 2);
  assert.equal(weekly.turnsLast7Days, 10);
  assert.equal(weekly.reviewsLast7Days, 15);
  assert.equal(weekly.voiceMinutesLast7Days, 2.0);
});

test('Weeks 19-20 voice memory policy selects sequential unload for 4 GB Lite and evaluates 3.5s target', () => {
  assert.equal(selectDefaultVoiceMemoryStrategy('lite'), 'sequential_unload_all');
  assert.equal(selectDefaultVoiceMemoryStrategy('standard'), 'resident_llm_swap_audio');

  const fastTurn = evaluateVoiceTurnLatency({
    strategy: 'resident_llm_swap_audio',
    sttMs: 750,
    llmReplyMs: 1400,
    ttsStartMs: 220,
  });
  assert.equal(fastTurn.totalTurnMs, 2370);
  assert.equal(fastTurn.targetMs, VOICE_LATENCY_TARGET_MS);
  assert.equal(fastTurn.metTarget, true);

  const slowTurn = evaluateVoiceTurnLatency({
    strategy: 'sequential_unload_all',
    sttMs: 1500,
    llmReplyMs: 2100,
    ttsStartMs: 300,
  });
  assert.equal(slowTurn.metTarget, false);
});

test('Week 23 paywall policy keeps Core 12 scenarios free forever and unlocks all 20 on Pro plans', () => {
  assert.equal(CORE_12_SCENARIO_IDS.size, 12);
  assert.equal(canAccessScenario('a1-cafe-order', 'free'), true);
  assert.equal(canAccessScenario('c1-executive-pitch-qa', 'free'), false);
  assert.equal(canAccessScenario('c1-executive-pitch-qa', 'pro_lifetime'), true);
  assert.equal(canAccessScenario('c1-executive-pitch-qa', 'pro_monthly'), true);
});

test('Week 23-24 remote model update manifest matches mobile pack SHA-256 digests & SQLite v3 tables exist', () => {
  assert.equal(SCHEMA_VERSION, 3);
  assert.ok(CREATE_TABLES_SQL.includes('CREATE TABLE IF NOT EXISTS practice_days'));
  assert.ok(CREATE_TABLES_SQL.includes('CREATE TABLE IF NOT EXISTS local_events'));

  assert.equal(getDefaultPackForTier('lite', 'stt').id, 'stt-whisper-base-en-q5_1');
  assert.equal(getDefaultPackForTier('standard', 'stt').id, 'stt-whisper-small-en-q5_1');

  const remoteManifest = JSON.parse(
    readFileSync(resolve(repoRoot, 'store/model-update-manifest.json'), 'utf8')
  );
  const mobilePacks = getProductionModelPacks();
  assert.equal(remoteManifest.packs.length, mobilePacks.length);

  for (const remotePack of remoteManifest.packs) {
    const localMatch = mobilePacks.find((p) => p.id === remotePack.id);
    assert.ok(localMatch, `Missing mobile pack for ${remotePack.id}`);
    assert.equal(remotePack.expected_sha256, localMatch.expectedSha256);
    assert.equal(remotePack.expected_bytes, localMatch.expectedBytes);
  }
});
