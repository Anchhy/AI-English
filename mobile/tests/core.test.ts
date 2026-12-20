import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { computeNextSm2, INITIAL_SM2_STATE } from '../src/utils/sm2.ts';
import { filterCorrectionResult, normalizeWsPunct } from '../src/utils/correctionGuard.ts';
import { CREATE_TABLES_SQL } from '../src/db/schema.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const bundledDir = resolve(__dirname, '..', 'src', 'bundled');

test('SM-2 scheduler advances 1 -> 6 -> round(6 * EF) and resets on failure', () => {
  const t0 = new Date('2026-12-20T00:00:00.000Z');
  const step1 = computeNextSm2(INITIAL_SM2_STATE, 4, t0);
  assert.equal(step1.intervalDays, 1);
  assert.equal(step1.repetitions, 1);

  const step2 = computeNextSm2(step1, 4, t0);
  assert.equal(step2.intervalDays, 6);
  assert.equal(step2.repetitions, 2);

  const step3 = computeNextSm2(step2, 5, t0);
  assert.equal(step3.intervalDays, 15);
  assert.equal(step3.repetitions, 3);

  const reset = computeNextSm2(step3, 1, t0);
  assert.equal(reset.intervalDays, 1);
  assert.equal(reset.repetitions, 0);
  assert.ok(reset.easeFactor >= 1.3);
});

test('Correction guard ignores whitespace- and punctuation-only edits', () => {
  assert.equal(
    normalizeWsPunct('Can I have an iced latte, please?'),
    normalizeWsPunct('Can I have an iced latte please ')
  );

  const suppressed = filterCorrectionResult('Can I have an iced latte please', {
    original: 'Can I have an iced latte please',
    corrected: 'Can I have an iced latte, please?',
    error_type: 'capitalization_punctuation',
  });
  assert.equal(suppressed.shouldShow, false);
  assert.equal(suppressed.errorType, null);

  const realFix = filterCorrectionResult('Please open the light.', {
    original: 'Please open the light.',
    corrected: 'Please turn on the light.',
    error_type: 'word_choice',
  });
  assert.equal(realFix.shouldShow, true);
  assert.equal(realFix.errorType, 'word_choice');
});

test('SQLite schema defines all 5 required offline tables', () => {
  for (const table of ['sessions', 'messages', 'mistakes', 'flashcards', 'reports']) {
    assert.ok(
      CREATE_TABLES_SQL.includes(`CREATE TABLE IF NOT EXISTS ${table}`),
      `Missing table ${table}`
    );
  }
});

test('Bundled offline assets sync cleanly with expected counts', () => {
  const scenarios = JSON.parse(readFileSync(resolve(bundledDir, 'scenarios.json'), 'utf8'));
  const errors = JSON.parse(readFileSync(resolve(bundledDir, 'error_types.json'), 'utf8'));
  const words = JSON.parse(readFileSync(resolve(bundledDir, 'cefr_wordlist.json'), 'utf8'));
  const sheets = JSON.parse(readFileSync(resolve(bundledDir, 'grammar_cheatsheets.json'), 'utf8'));

  assert.equal(scenarios.scenarios.length, 20);
  assert.equal(errors.error_types.length, 15);
  assert.equal(words.words.length, 100);
  assert.equal(sheets.cheatsheets.length, 15);
});
