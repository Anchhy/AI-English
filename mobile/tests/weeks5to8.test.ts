import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import {
  getDefaultPackForTier,
  getProductionModelPacks,
  MODEL_PACKS,
} from '../src/config/modelManifest.ts';
import { CREATE_TABLES_SQL, SCHEMA_VERSION } from '../src/db/schema.ts';
import {
  buildChatMessages,
  buildCorrectionRequest,
  cleanChatReply,
  parseCorrectionJson,
} from '../src/services/contextBuilder.ts';
import { AsyncMutex } from '../src/utils/asyncMutex.ts';
import {
  classifyRamBytesToTier,
  evaluateWifiDownloadGate,
} from '../src/utils/deviceAndNetworkPolicy.ts';
import {
  decodeBase64ToBytes,
  IncrementalSha256,
  sha256HexFromBytes,
} from '../src/utils/sha256.ts';

test('IncrementalSha256 matches Node crypto SHA-256 across empty, NIST, and multi-chunk Base64 inputs', () => {
  // Empty string vector
  assert.equal(
    sha256HexFromBytes(new Uint8Array(0)),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );

  // NIST 'abc' vector
  assert.equal(
    sha256HexFromBytes(new TextEncoder().encode('abc')),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );

  // Multi-block 150 KB stream split across uneven Base64 chunks (simulating GGUF chunk verification)
  const payload = Buffer.alloc(150 * 1024);
  for (let i = 0; i < payload.length; i++) {
    payload[i] = (i * 31 + 17) & 0xff;
  }
  const expected = createHash('sha256').update(payload).digest('hex');

  const inc = new IncrementalSha256();
  const step = 3 * 4096; // multiple of 3 bytes for Base64 chunking
  for (let offset = 0; offset < payload.length; offset += step) {
    const slice = payload.subarray(offset, Math.min(payload.length, offset + step));
    const b64 = slice.toString('base64');
    inc.update(decodeBase64ToBytes(b64));
  }
  assert.equal(inc.digestHex(), expected);
});

test('Device RAM tier classification assigns <5.5 GiB to Lite and >=5.5 GiB to Standard', () => {
  const GiB = 1024 * 1024 * 1024;
  assert.equal(classifyRamBytesToTier(4 * GiB).tier, 'lite');
  assert.equal(classifyRamBytesToTier(5.2 * GiB).tier, 'lite');
  assert.equal(classifyRamBytesToTier(6 * GiB).tier, 'standard');
  assert.equal(classifyRamBytesToTier(8 * GiB).tier, 'standard');

  const fallback = classifyRamBytesToTier(null);
  assert.equal(fallback.tier, 'lite');
  assert.equal(fallback.isEstimated, true);
});

test('Wi-Fi download gate blocks cellular when Wi-Fi-only is active and allows Wi-Fi', () => {
  assert.equal(
    evaluateWifiDownloadGate({ isConnected: false, isWifi: false, wifiOnlyRequired: true })
      .allowed,
    false
  );
  assert.equal(
    evaluateWifiDownloadGate({ isConnected: true, isWifi: false, wifiOnlyRequired: true })
      .allowed,
    false
  );
  assert.equal(
    evaluateWifiDownloadGate({ isConnected: true, isWifi: false, wifiOnlyRequired: false })
      .allowed,
    true
  );
  assert.equal(
    evaluateWifiDownloadGate({ isConnected: true, isWifi: true, wifiOnlyRequired: true })
      .allowed,
    true
  );
});

test('Model pack manifest contains verified 64-hex SHA-256 digests and permissive LLM/STT packs', () => {
  assert.equal(getProductionModelPacks('llm').length, 2);
  assert.equal(getProductionModelPacks('stt').length, 2);
  assert.equal(getProductionModelPacks().length, 4);
  for (const pack of MODEL_PACKS) {
    assert.match(pack.expectedSha256, /^[0-9a-f]{64}$/);
    assert.ok(pack.expectedBytes > 0);
    assert.ok(pack.license === 'Apache-2.0' || pack.license === 'MIT');
  }
  assert.equal(getDefaultPackForTier('lite', 'llm').id, 'lite-qwen3-1.7b-q4km');
  assert.equal(getDefaultPackForTier('standard', 'llm').id, 'standard-qwen3-4b-q4km');
});

test('Context builder limits chat history to last 8 turns and enforces GBNF correction schema', () => {
  const dummyScenario = {
    id: 'a1-cafe-order',
    title: 'Ordering at a Cafe',
    level: 'A1' as const,
    learner_goal: 'Order an iced latte',
    ai_role: 'Friendly barista',
    opening_line: 'Hi! What can I get you?',
    key_phrases: ['Can I have an iced latte?'],
    system_prompt: 'Keep replies to 1-2 short sentences.',
  };
  const twelveMessages = Array.from({ length: 12 }, (_, idx) => ({
    role: (idx % 2 === 0 ? 'assistant' : 'user') as 'assistant' | 'user',
    text: `Turn ${idx + 1}`,
  }));

  const chatMsgs = buildChatMessages(dummyScenario, twelveMessages);
  // 1 system prompt + last 8 messages = 9 total
  assert.equal(chatMsgs.length, 9);
  assert.equal(chatMsgs[0].role, 'system');
  assert.ok(chatMsgs[0].content.includes('Friendly barista'));
  assert.equal(chatMsgs[1].content, 'Turn 5');
  assert.equal(chatMsgs[8].content, 'Turn 12');

  const corrReq = buildCorrectionRequest('Yesterday I go to market.');
  assert.equal(corrReq.messages.length, 2);
  assert.ok(corrReq.grammar.includes('error-type ::='));
  assert.ok(corrReq.grammar.includes('\\"verb_tense\\"'));

  assert.equal(
    cleanChatReply('<think>internal reasoning</think>Here is your iced latte!'),
    'Here is your iced latte!'
  );

  const parsed = parseCorrectionJson(
    'Yesterday I go to market.',
    '<think></think>{"original":"Yesterday I go to market.","corrected":"Yesterday I went to the market.","error_type":"verb_tense"}'
  );
  assert.equal(parsed.error_type, 'verb_tense');
  assert.equal(parsed.corrected, 'Yesterday I went to the market.');

  // Malformed fallback never corrupts learner text
  const safeFallback = parseCorrectionJson('Hello there!', 'not-json');
  assert.equal(safeFallback.error_type, 'none');
  assert.equal(safeFallback.corrected, 'Hello there!');
});

test('SQLite v2+ schema defines model_downloads and app_settings tables and AsyncMutex serializes tasks', async () => {
  assert.ok(SCHEMA_VERSION >= 2);
  assert.ok(CREATE_TABLES_SQL.includes('CREATE TABLE IF NOT EXISTS model_downloads'));
  assert.ok(CREATE_TABLES_SQL.includes('CREATE TABLE IF NOT EXISTS app_settings'));

  const mutex = new AsyncMutex();
  const order: number[] = [];
  await Promise.all([
    mutex.runExclusive(async () => {
      await new Promise((r) => setTimeout(r, 25));
      order.push(1);
    }),
    mutex.runExclusive(async () => {
      order.push(2);
    }),
  ]);
  assert.deepEqual(order, [1, 2]);
});
