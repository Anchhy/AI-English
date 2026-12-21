import * as SQLite from 'expo-sqlite';
import { CREATE_TABLES_V1_SQL, MIGRATE_V2_SQL, SCHEMA_VERSION } from './schema';
import { computeNextSm2, INITIAL_SM2_STATE, type Sm2Grade } from '../utils/sm2';
import type {
  CefrLevel,
  CefrWordEntry,
  ErrorTypeId,
  FlashcardRecord,
  MessageRecord,
  MistakeRecord,
  ModelDownloadRecord,
  SessionRecord,
  SessionSummaryRecord,
  WrongCorrectionReport,
} from '../types/domain';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  const db = await SQLite.openDatabaseAsync('pocket_english_tutor.db');
  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion < 1) {
    await db.execAsync(CREATE_TABLES_V1_SQL);
  }
  if (currentVersion < 2) {
    await db.execAsync(MIGRATE_V2_SQL);
  }
  if (currentVersion < SCHEMA_VERSION) {
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  } else {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }

  dbInstance = db;
  return db;
}

export async function createSession(
  scenarioId: string,
  level: CefrLevel,
  openingLine: string
): Promise<{ session: SessionRecord; openingMessage: MessageRecord }> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const res = await db.runAsync(
    'INSERT INTO sessions (scenario_id, level, started_at) VALUES (?, ?, ?)',
    scenarioId,
    level,
    now
  );
  const sessionId = Number(res.lastInsertRowId);
  const msgRes = await db.runAsync(
    'INSERT INTO messages (session_id, role, text, created_at) VALUES (?, ?, ?, ?)',
    sessionId,
    'assistant',
    openingLine,
    now
  );
  return {
    session: {
      id: sessionId,
      scenario_id: scenarioId,
      level,
      started_at: now,
      ended_at: null,
    },
    openingMessage: {
      id: Number(msgRes.lastInsertRowId),
      session_id: sessionId,
      role: 'assistant',
      text: openingLine,
      created_at: now,
    },
  };
}

export async function endSession(sessionId: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE sessions SET ended_at = ? WHERE id = ? AND ended_at IS NULL',
    new Date().toISOString(),
    sessionId
  );
}

export async function listRecentSessions(limit: number = 10): Promise<SessionSummaryRecord[]> {
  const db = await getDatabase();
  return db.getAllAsync<SessionSummaryRecord>(
    `SELECT
       s.id,
       s.scenario_id,
       s.level,
       s.started_at,
       s.ended_at,
       COUNT(m.id) AS message_count,
       (SELECT text FROM messages WHERE session_id = s.id ORDER BY id DESC LIMIT 1) AS last_message_text
     FROM sessions s
     LEFT JOIN messages m ON m.session_id = s.id
     GROUP BY s.id
     ORDER BY s.id DESC
     LIMIT ?`,
    limit
  );
}

export async function appendMessage(
  sessionId: number,
  role: 'user' | 'assistant',
  text: string
): Promise<MessageRecord> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const res = await db.runAsync(
    'INSERT INTO messages (session_id, role, text, created_at) VALUES (?, ?, ?, ?)',
    sessionId,
    role,
    text,
    now
  );
  return {
    id: Number(res.lastInsertRowId),
    session_id: sessionId,
    role,
    text,
    created_at: now,
  };
}

export async function listSessionMessages(sessionId: number): Promise<MessageRecord[]> {
  const db = await getDatabase();
  return db.getAllAsync<MessageRecord>(
    'SELECT * FROM messages WHERE session_id = ? ORDER BY id ASC',
    sessionId
  );
}

export async function recordMistakeAndFlashcard(params: {
  messageId: number | null;
  errorType: ErrorTypeId;
  original: string;
  corrected: string;
  explanationEn: string;
  explanationKmDraft: string;
}): Promise<MistakeRecord> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const existing = await db.getFirstAsync<MistakeRecord>(
    'SELECT * FROM mistakes WHERE error_type = ? AND LOWER(original) = LOWER(?)',
    params.errorType,
    params.original
  );

  let mistake: MistakeRecord;
  if (existing) {
    const newCount = existing.count + 1;
    await db.runAsync(
      'UPDATE mistakes SET count = ?, corrected = ?, updated_at = ? WHERE id = ?',
      newCount,
      params.corrected,
      now,
      existing.id
    );
    mistake = { ...existing, count: newCount, corrected: params.corrected, updated_at: now };
  } else {
    const res = await db.runAsync(
      `INSERT INTO mistakes (message_id, error_type, original, corrected, count, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
      params.messageId,
      params.errorType,
      params.original,
      params.corrected,
      now,
      now
    );
    mistake = {
      id: Number(res.lastInsertRowId),
      message_id: params.messageId,
      error_type: params.errorType,
      original: params.original,
      corrected: params.corrected,
      count: 1,
      created_at: now,
      updated_at: now,
    };
  }

  const sourceId = `mistake:${mistake.id}`;
  await db.runAsync(
    `INSERT OR IGNORE INTO flashcards
      (source_type, source_id, front, back, hint_km, error_type, ease_factor, interval_days, repetitions, next_review_at, created_at)
     VALUES ('mistake', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    sourceId,
    params.original,
    `${params.corrected}\n\nTip: ${params.explanationEn}`,
    params.explanationKmDraft,
    params.errorType,
    INITIAL_SM2_STATE.easeFactor,
    INITIAL_SM2_STATE.intervalDays,
    INITIAL_SM2_STATE.repetitions,
    now,
    now
  );

  return mistake;
}

export async function saveWordToFlashcards(word: CefrWordEntry): Promise<boolean> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const sourceId = `word:${word.id}`;
  const res = await db.runAsync(
    `INSERT OR IGNORE INTO flashcards
      (source_type, source_id, front, back, hint_km, error_type, ease_factor, interval_days, repetitions, next_review_at, created_at)
     VALUES ('word', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    sourceId,
    `${word.term} (${word.pos}, ${word.level})`,
    `${word.definition_en}\n\nExample: "${word.example_en}"`,
    word.gloss_km_draft,
    INITIAL_SM2_STATE.easeFactor,
    INITIAL_SM2_STATE.intervalDays,
    INITIAL_SM2_STATE.repetitions,
    now,
    now
  );
  return res.changes > 0;
}

export async function listDueFlashcards(): Promise<FlashcardRecord[]> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  return db.getAllAsync<FlashcardRecord>(
    'SELECT * FROM flashcards WHERE next_review_at <= ? ORDER BY next_review_at ASC LIMIT 50',
    now
  );
}

export async function reviewFlashcard(card: FlashcardRecord, grade: Sm2Grade): Promise<void> {
  const db = await getDatabase();
  const next = computeNextSm2(
    {
      easeFactor: card.ease_factor,
      intervalDays: card.interval_days,
      repetitions: card.repetitions,
    },
    grade
  );
  await db.runAsync(
    `UPDATE flashcards
     SET ease_factor = ?, interval_days = ?, repetitions = ?, next_review_at = ?
     WHERE id = ?`,
    next.easeFactor,
    next.intervalDays,
    next.repetitions,
    next.nextReviewAt,
    card.id
  );
}

export async function listTopMistakes(limit: number = 10): Promise<MistakeRecord[]> {
  const db = await getDatabase();
  return db.getAllAsync<MistakeRecord>(
    'SELECT * FROM mistakes ORDER BY count DESC, updated_at DESC LIMIT ?',
    limit
  );
}

export async function submitWrongCorrectionReport(params: {
  mistakeId: number | null;
  original: string;
  corrected: string;
  errorType: string;
  userNote?: string;
}): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO reports (mistake_id, original, corrected, error_type, user_note, exported, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    params.mistakeId,
    params.original,
    params.corrected,
    params.errorType,
    params.userNote ?? '',
    now
  );
}

export async function getLocalStats(): Promise<{
  totalSessions: number;
  totalMistakes: number;
  totalFlashcards: number;
  dueFlashcards: number;
  pendingReports: number;
}> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const sessions = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM sessions');
  const mistakes = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM mistakes');
  const cards = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM flashcards');
  const due = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) as c FROM flashcards WHERE next_review_at <= ?',
    now
  );
  const reports = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) as c FROM reports WHERE exported = 0'
  );
  return {
    totalSessions: sessions?.c ?? 0,
    totalMistakes: mistakes?.c ?? 0,
    totalFlashcards: cards?.c ?? 0,
    dueFlashcards: due?.c ?? 0,
    pendingReports: reports?.c ?? 0,
  };
}

export async function buildOptInReportExportPayload(): Promise<WrongCorrectionReport[]> {
  const db = await getDatabase();
  return db.getAllAsync<WrongCorrectionReport>(
    'SELECT * FROM reports WHERE exported = 0 ORDER BY id ASC'
  );
}

// ============================================================================
// Weeks 6-8: Model Downloads & App Settings Persistence
// ============================================================================

export async function getModelDownloadRecord(
  packId: string
): Promise<ModelDownloadRecord | null> {
  const db = await getDatabase();
  return db.getFirstAsync<ModelDownloadRecord>(
    'SELECT * FROM model_downloads WHERE pack_id = ?',
    packId
  );
}

export async function listModelDownloadRecords(): Promise<ModelDownloadRecord[]> {
  const db = await getDatabase();
  return db.getAllAsync<ModelDownloadRecord>(
    'SELECT * FROM model_downloads ORDER BY pack_id ASC'
  );
}

export async function upsertModelDownloadRecord(
  record: Omit<ModelDownloadRecord, 'updated_at'>
): Promise<ModelDownloadRecord> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO model_downloads (
       pack_id, tier, filename, url, expected_bytes, expected_sha256,
       downloaded_bytes, status, resume_data_json, local_uri,
       verified_sha256, last_error, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(pack_id) DO UPDATE SET
       downloaded_bytes = excluded.downloaded_bytes,
       status = excluded.status,
       resume_data_json = excluded.resume_data_json,
       local_uri = excluded.local_uri,
       verified_sha256 = excluded.verified_sha256,
       last_error = excluded.last_error,
       updated_at = excluded.updated_at`,
    record.pack_id,
    record.tier,
    record.filename,
    record.url,
    record.expected_bytes,
    record.expected_sha256,
    record.downloaded_bytes,
    record.status,
    record.resume_data_json,
    record.local_uri,
    record.verified_sha256,
    record.last_error,
    now
  );
  return { ...record, updated_at: now };
}

export async function getAppSetting(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    key
  );
  return row?.value ?? null;
}

export async function setAppSetting(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    value,
    now
  );
}
