import { NativeModules, TurboModuleRegistry } from 'react-native';
import type { LlamaContext } from 'llama.rn';
import { getDefaultPackForTier } from '../config/modelManifest';
import {
  buildChatMessages,
  buildCorrectionRequest,
  cleanChatReply,
  parseCorrectionJson,
} from './contextBuilder';
import { AsyncMutex } from '../utils/asyncMutex';
import type {
  CorrectionResult,
  DevicePackTier,
  InferenceMetrics,
  MessageRecord,
  ModelPackSpec,
  Scenario,
} from '../types/domain';

export interface PackRecommendation {
  tier: DevicePackTier;
  modelName: string;
  ggufFilename: string;
  estimatedDownloadGb: number;
  voiceSupportSummary: string;
}

export function recommendPackForRamGb(ramGb: number): PackRecommendation {
  const tier: DevicePackTier = ramGb < 5.5 ? 'lite' : 'standard';
  const pack = getDefaultPackForTier(tier);
  return {
    tier,
    modelName: pack.displayName,
    ggufFilename: pack.filename,
    estimatedDownloadGb: Number((pack.expectedBytes / (1024 * 1024 * 1024)).toFixed(2)),
    voiceSupportSummary:
      tier === 'lite'
        ? 'Text-first, or optional Whisper Base + Piper TTS'
        : 'Whisper Small + Piper or Kokoro offline TTS',
  };
}

/**
 * Safely checks whether native C++ `RNLlama` TurboModule is linked in the running binary.
 * Returns `true` in Custom Expo Dev Client / Release APK (`npx expo run:android`),
 * and `false` inside generic Play Store Expo Go (preventing TurboModule startup crashes).
 */
export function isNativeLlamaRnAvailable(): boolean {
  try {
    const turbo = TurboModuleRegistry.get('RNLlama');
    if (turbo) {
      return true;
    }
    const legacy = (NativeModules as Record<string, unknown>)?.RNLlama;
    return Boolean(legacy);
  } catch {
    return false;
  }
}

const CHAT_STOP_WORDS = [
  '</s>',
  '<|im_end|>',
  '<|endoftext|>',
  '<|eot_id|>',
  '<end_of_turn>',
];

export interface LanOllamaBridgeConfig {
  enabled: boolean;
  hostUrl: string;
  modelTag: string;
}

export class UnifiedInferenceEngine {
  private llamaContext: LlamaContext | null = null;
  private loadedPack: ModelPackSpec | null = null;
  private loadedFileUri: string | null = null;
  private readonly mutex = new AsyncMutex();

  private lanBridge: LanOllamaBridgeConfig = {
    enabled: false,
    hostUrl: 'http://192.168.1.10:11434',
    modelTag: 'qwen3:1.7b',
  };

  private lastChatLatencyMs: number | null = null;
  private lastCorrectionLatencyMs: number | null = null;
  private lastTokensPerSec: number | null = null;

  get isModelLoaded(): boolean {
    return this.llamaContext !== null;
  }

  get activePack(): ModelPackSpec | null {
    return this.loadedPack;
  }

  get lanBridgeConfig(): LanOllamaBridgeConfig {
    return { ...this.lanBridge };
  }

  configureLanBridge(config: LanOllamaBridgeConfig): void {
    this.lanBridge = {
      enabled: config.enabled,
      hostUrl: config.hostUrl.trim().replace(/\/+$/, ''),
      modelTag: config.modelTag.trim() || 'qwen3:1.7b',
    };
  }

  getMetrics(): InferenceMetrics {
    const backend: InferenceMetrics['backend'] = this.llamaContext
      ? 'llama.rn'
      : this.lanBridge.enabled
        ? 'ollama-lan-dev'
        : 'offline-preview';
    const activeModelId = this.llamaContext
      ? this.loadedPack?.id ?? 'gguf'
      : this.lanBridge.enabled
        ? this.lanBridge.modelTag
        : null;
    return {
      backend,
      activeModelId,
      lastChatLatencyMs: this.lastChatLatencyMs,
      lastCorrectionLatencyMs: this.lastCorrectionLatencyMs,
      lastTokensPerSec: this.lastTokensPerSec,
    };
  }

  /**
   * Loads a SHA-256-verified GGUF model file into native `llama.rn`.
   */
  async loadVerifiedModel(pack: ModelPackSpec, localFileUri: string): Promise<void> {
    if (!isNativeLlamaRnAvailable()) {
      throw new Error(
        'Native llama.rn C++ module is not present in Expo Go. Build the Android/iOS Dev Client (`npx expo run:android`) to run GGUF models directly on-device, or enable the LAN Ollama Dev Bridge below.'
      );
    }

    await this.mutex.runExclusive(async () => {
      if (this.llamaContext && this.loadedFileUri === localFileUri) {
        return;
      }
      if (this.llamaContext) {
        await this.llamaContext.release();
        this.llamaContext = null;
        this.loadedPack = null;
        this.loadedFileUri = null;
      }

      // Lazy require after confirming RNLlama TurboModule is linked
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const llamaModule = require('llama.rn') as typeof import('llama.rn');
      const normalizedPath = localFileUri.startsWith('file://')
        ? localFileUri
        : `file://${localFileUri}`;

      const ctx = await llamaModule.initLlama({
        model: normalizedPath,
        n_ctx: pack.recommendedCtx,
        n_threads: 4,
        // Disable mlock on Lite 4 GB phones so Android LMK doesn't kill the app
        use_mlock: pack.tier === 'standard',
        use_mmap: true,
        n_gpu_layers: 0,
      });

      this.llamaContext = ctx;
      this.loadedPack = pack;
      this.loadedFileUri = localFileUri;
    });
  }

  /**
   * Releases native GGUF memory when app goes to background (`docs/architecture.md` Section 5).
   */
  async releaseMemoryOnBackground(): Promise<void> {
    await this.mutex.runExclusive(async () => {
      if (this.llamaContext) {
        try {
          await this.llamaContext.release();
        } finally {
          this.llamaContext = null;
          this.loadedPack = null;
          this.loadedFileUri = null;
        }
      }
    });
  }

  /**
   * Call 1: Streamed roleplay partner reply (never corrects grammar).
   */
  async generateRoleplayReply(
    scenario: Scenario,
    history: MessageRecord[],
    onPartialToken?: (accumulatedText: string) => void
  ): Promise<string> {
    const messages = buildChatMessages(scenario, history);
    const t0 = Date.now();

    if (this.llamaContext) {
      return this.mutex.runExclusive(async () => {
        if (!this.llamaContext) {
          return this.generateFallbackPreviewReply(scenario, history);
        }
        let streamed = '';
        const res = await this.llamaContext.completion(
          {
            messages,
            temperature: 0.65,
            top_p: 0.9,
            n_predict: 120,
            stop: CHAT_STOP_WORDS,
          },
          (tokenData) => {
            streamed += tokenData.token;
            const visible = cleanChatReply(streamed);
            if (visible && onPartialToken) {
              onPartialToken(visible);
            }
          }
        );
        const elapsed = Math.max(1, Date.now() - t0);
        this.lastChatLatencyMs = elapsed;
        if (typeof res.timings?.predicted_per_second === 'number') {
          this.lastTokensPerSec = Number(res.timings.predicted_per_second.toFixed(1));
        }
        return cleanChatReply(res.text) || scenario.opening_line;
      });
    }

    if (this.lanBridge.enabled) {
      const reply = await this.callLanOllamaChat(messages, false);
      this.lastChatLatencyMs = Math.max(1, Date.now() - t0);
      return cleanChatReply(reply);
    }

    this.lastChatLatencyMs = Math.max(1, Date.now() - t0);
    return this.generateFallbackPreviewReply(scenario, history);
  }

  /**
   * Call 2: Grammar-constrained single-sentence correction call using `prompts/correction.gbnf`.
   */
  async checkSentenceGrammar(sentence: string): Promise<CorrectionResult> {
    const trimmed = sentence.trim();
    if (!trimmed) {
      return { original: sentence, corrected: sentence, error_type: 'none' };
    }

    const { messages, grammar } = buildCorrectionRequest(trimmed);
    const t0 = Date.now();

    if (this.llamaContext) {
      return this.mutex.runExclusive(async () => {
        if (!this.llamaContext) {
          return this.checkFallbackPreviewGrammar(trimmed);
        }
        const res = await this.llamaContext.completion({
          messages,
          grammar,
          temperature: 0,
          n_predict: 160,
          stop: CHAT_STOP_WORDS,
        });
        this.lastCorrectionLatencyMs = Math.max(1, Date.now() - t0);
        return parseCorrectionJson(trimmed, res.text);
      });
    }

    if (this.lanBridge.enabled) {
      const rawJson = await this.callLanOllamaChat(messages, true);
      this.lastCorrectionLatencyMs = Math.max(1, Date.now() - t0);
      return parseCorrectionJson(trimmed, rawJson);
    }

    this.lastCorrectionLatencyMs = Math.max(1, Date.now() - t0);
    return this.checkFallbackPreviewGrammar(trimmed);
  }

  private async callLanOllamaChat(
    messages: { role: string; content: string }[],
    jsonMode: boolean
  ): Promise<string> {
    const resp = await fetch(`${this.lanBridge.hostUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.lanBridge.modelTag,
        stream: false,
        think: false,
        ...(jsonMode ? { format: 'json' } : {}),
        options: {
          temperature: jsonMode ? 0 : 0.6,
          num_predict: jsonMode ? 160 : 120,
        },
        messages,
      }),
    });
    if (!resp.ok) {
      throw new Error(`LAN Ollama HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as { message?: { content?: string } };
    return data.message?.content ?? '';
  }

  private generateFallbackPreviewReply(
    scenario: Scenario,
    history: MessageRecord[]
  ): string {
    const userTurns = history.filter((m) => m.role === 'user').length;
    const nextPhrase = scenario.key_phrases[userTurns % scenario.key_phrases.length];
    return `[Offline Preview — Load a GGUF model in the Models tab for full AI roleplay] Nice turn! Try using: "${nextPhrase}"`;
  }

  private checkFallbackPreviewGrammar(trimmed: string): CorrectionResult {
    if (/\bopen the (light|fan|air conditioner|ac|tv)\b/i.test(trimmed)) {
      return {
        original: trimmed,
        corrected: trimmed.replace(/\bopen the\b/i, 'turn on the'),
        error_type: 'word_choice',
      };
    }
    if (/\bclose the (light|fan|air conditioner|ac|tv|phone)\b/i.test(trimmed)) {
      return {
        original: trimmed,
        corrected: trimmed.replace(/\bclose the\b/i, 'turn off the'),
        error_type: 'word_choice',
      };
    }
    if (/\beat (my |your |the )?medicine\b/i.test(trimmed)) {
      return {
        original: trimmed,
        corrected: trimmed.replace(/\beat\b/i, 'take'),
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
    if (/\bdiscussed about\b/i.test(trimmed)) {
      return {
        original: trimmed,
        corrected: trimmed.replace(/\bdiscussed about\b/i, 'discussed'),
        error_type: 'preposition',
      };
    }
    if (/\byesterday i go\b/i.test(trimmed)) {
      return {
        original: trimmed,
        corrected: trimmed.replace(/\byesterday i go\b/i, 'Yesterday I went'),
        error_type: 'verb_tense',
      };
    }
    return {
      original: trimmed,
      corrected: trimmed,
      error_type: 'none',
    };
  }
}

export const inferenceEngine = new UnifiedInferenceEngine();
