export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export type ErrorTypeId =
  | 'missing_article'
  | 'wrong_article'
  | 'verb_tense'
  | 'subject_verb_agreement'
  | 'preposition'
  | 'word_order'
  | 'plural_noun'
  | 'missing_verb_be'
  | 'missing_auxiliary'
  | 'modal_verb'
  | 'pronoun_form'
  | 'word_choice'
  | 'spelling'
  | 'capitalization_punctuation'
  | 'other';

export type CorrectionErrorType = ErrorTypeId | 'none';

export interface Scenario {
  id: string;
  title: string;
  level: CefrLevel;
  learner_goal: string;
  ai_role: string;
  opening_line: string;
  key_phrases: string[];
  system_prompt: string;
}

export interface ErrorExplanation {
  id: ErrorTypeId;
  name_en: string;
  explanation_en: string;
  example: {
    bad: string;
    good: string;
  };
  explanation_km_draft: string;
  review_status: 'needs_native_review' | 'approved';
}

export interface CefrWordEntry {
  id: string;
  term: string;
  pos: string;
  level: CefrLevel;
  category: string;
  definition_en: string;
  example_en: string;
  gloss_km_draft: string;
  review_status: 'needs_native_review' | 'approved';
}

export interface GrammarCheatSheet {
  id: string;
  error_type_id: ErrorTypeId;
  title: string;
  level: CefrLevel;
  pattern_rule_en: string;
  khmer_l1_tip_en: string;
  tip_km_draft: string;
  review_status: 'needs_native_review' | 'approved';
  dont_examples: string[];
  do_examples: string[];
  quick_check: {
    prompt: string;
    options: string[];
    correct_index: number;
  };
}

export interface CorrectionResult {
  original: string;
  corrected: string;
  error_type: CorrectionErrorType;
}

export interface SessionRecord {
  id: number;
  scenario_id: string;
  level: CefrLevel;
  started_at: string;
  ended_at: string | null;
}

export interface SessionSummaryRecord extends SessionRecord {
  message_count: number;
  last_message_text: string | null;
}

export interface MessageRecord {
  id: number;
  session_id: number;
  role: 'user' | 'assistant';
  text: string;
  created_at: string;
}

export interface MistakeRecord {
  id: number;
  message_id: number | null;
  error_type: ErrorTypeId;
  original: string;
  corrected: string;
  count: number;
  created_at: string;
  updated_at: string;
}

export type FlashcardDeckFilter = 'all' | 'mistake' | 'word';

export interface FlashcardRecord {
  id: number;
  source_type: 'mistake' | 'word';
  source_id: string;
  front: string;
  back: string;
  hint_km: string;
  error_type: string | null;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_at: string;
  created_at: string;
}

export interface WrongCorrectionReport {
  id: number;
  mistake_id: number | null;
  original: string;
  corrected: string;
  error_type: string;
  user_note: string;
  exported: number;
  created_at: string;
}

export type DevicePackTier = 'lite' | 'standard';

export type ModelArtifactKind = 'llm' | 'stt' | 'diagnostic';

export type ModelDownloadStatus =
  | 'not_downloaded'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'ready'
  | 'corrupt'
  | 'error';

export interface ModelPackSpec {
  id: string;
  kind: ModelArtifactKind;
  tier: DevicePackTier;
  displayName: string;
  modelFamily: string;
  quantization: string;
  filename: string;
  downloadUrl: string;
  expectedBytes: number;
  expectedSha256: string;
  minRamGb: number;
  recommendedCtx: number;
  license: string;
  isDiagnosticProbe?: boolean;
}

export interface ModelDownloadRecord {
  pack_id: string;
  tier: DevicePackTier;
  filename: string;
  url: string;
  expected_bytes: number;
  expected_sha256: string;
  downloaded_bytes: number;
  status: ModelDownloadStatus;
  resume_data_json: string | null;
  local_uri: string | null;
  verified_sha256: string | null;
  last_error: string | null;
  updated_at: string;
}

export interface ChatTurnMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface InferenceMetrics {
  backend: 'llama.rn' | 'ollama-lan-dev' | 'offline-preview';
  activeModelId: string | null;
  lastChatLatencyMs: number | null;
  lastCorrectionLatencyMs: number | null;
  lastTokensPerSec: number | null;
}

/**
 * Phase 3 (Weeks 19-20): Two switchable voice memory management designs:
 * - 'resident_llm_swap_audio': Keep LLM loaded while loading/unloading STT & TTS (Standard 6+ GB phones)
 * - 'sequential_unload_all': Unload LLM during Whisper STT and reload for chat/correction (Lite 4 GB phones)
 */
export type VoiceMemoryStrategy =
  | 'resident_llm_swap_audio'
  | 'sequential_unload_all';

export interface VoiceTurnTimings {
  strategy: VoiceMemoryStrategy;
  sttMs: number;
  llmReplyMs: number;
  ttsStartMs: number;
  totalTurnMs: number;
  targetMs: number;
  metTarget: boolean;
}

export interface PracticeDayRow {
  day_key: string;
  turns_count: number;
  reviews_count: number;
  voice_seconds: number;
  updated_at: string;
}

export interface RecurringErrorSummary {
  error_type: ErrorTypeId;
  total_count: number;
}

export interface WeeklySummaryStats {
  currentStreakDays: number;
  activeDaysLast7: number;
  turnsLast7Days: number;
  reviewsLast7Days: number;
  voiceMinutesLast7Days: number;
  distinctScenariosCompleted: number;
  top3RecurringErrors: RecurringErrorSummary[];
}

export type EntitlementPlan = 'free' | 'pro_lifetime' | 'pro_monthly';
