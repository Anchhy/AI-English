import type {
  CorrectionResult,
  DevicePackTier,
  MessageRecord,
  Scenario,
} from '../types/domain';

export interface PackRecommendation {
  tier: DevicePackTier;
  modelName: string;
  ggufFilename: string;
  estimatedDownloadGb: number;
  voiceSupportSummary: string;
}

/**
 * Device RAM tier policy from `docs/architecture.md` & `docs/model-candidates.md`:
 * - < 5.5 GB RAM -> Lite Pack (Qwen3 1.7B Q4_K_M ~1.28 GB)
 * - >= 5.5 GB RAM -> Standard Pack (3B-4B Q4_K_M ~2.0-2.5 GB)
 */
export function recommendPackForRamGb(ramGb: number): PackRecommendation {
  if (ramGb < 5.5) {
    return {
      tier: 'lite',
      modelName: 'Qwen3 1.7B (Q4_K_M)',
      ggufFilename: 'Qwen3-1.7B-Q4_K_M.gguf',
      estimatedDownloadGb: 1.28,
      voiceSupportSummary: 'Text-first, or optional Whisper Base + Piper TTS',
    };
  }
  return {
    tier: 'standard',
    modelName: 'Qwen3 4B / Phi-4-mini (Q4_K_M)',
    ggufFilename: 'Qwen3-4B-Q4_K_M.gguf',
    estimatedDownloadGb: 2.4,
    voiceSupportSummary: 'Whisper Small + Piper or Kokoro offline TTS',
  };
}

export interface LocalInferenceEngine {
  readonly isModelLoaded: boolean;
  generateRoleplayReply(scenario: Scenario, history: MessageRecord[]): Promise<string>;
  checkSentenceGrammar(sentence: string): Promise<CorrectionResult>;
  releaseMemoryOnBackground(): Promise<void>;
}

/**
 * Week 4 App Shell Stub Engine.
 * Lets the entire SQLite session/message/mistake/flashcard UI run end-to-end
 * before `llama.rn` GGUF downloading & native bindings land in Weeks 6-8.
 */
export class OfflineShellPreviewEngine implements LocalInferenceEngine {
  public readonly isModelLoaded = false;

  async generateRoleplayReply(scenario: Scenario, history: MessageRecord[]): Promise<string> {
    const userTurns = history.filter((m) => m.role === 'user').length;
    const nextPhrase = scenario.key_phrases[userTurns % scenario.key_phrases.length];
    return `[Offline Shell Preview — On-device LLM connects in Weeks 6–8] Great practice turn! Try weaving in a phrase like: "${nextPhrase}"`;
  }

  async checkSentenceGrammar(sentence: string): Promise<CorrectionResult> {
    const trimmed = sentence.trim();
    // Lightweight deterministic preview rules so Week 4 correction cards & SQLite flow can be tested on-device.
    if (/\bopen the (light|fan|air conditioner|tv)\b/i.test(trimmed)) {
      return {
        original: trimmed,
        corrected: trimmed.replace(/\bopen the\b/i, 'turn on the'),
        error_type: 'word_choice',
      };
    }
    if (/\bmust to\s+/i.test(trimmed)) {
      return {
        original: trimmed,
        corrected: trimmed.replace(/\bmust to\s+/i, 'must '),
        error_type: 'modal_verb',
      };
    }
    return {
      original: trimmed,
      corrected: trimmed,
      error_type: 'none',
    };
  }

  async releaseMemoryOnBackground(): Promise<void> {
    // No-op until llama.rn context is resident in Weeks 6-8.
  }
}

export const inferenceEngine: LocalInferenceEngine = new OfflineShellPreviewEngine();
