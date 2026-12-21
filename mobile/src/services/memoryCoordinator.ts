import { getModelPackById } from '../config/modelManifest';
import {
  getAppSetting,
  getModelDownloadRecord,
  setAppSetting,
} from '../db/repository';
import { detectDeviceCapabilities } from './deviceTier';
import { inferenceEngine, isNativeLlamaRnAvailable } from './inferenceAdapter';
import { isNativeWhisperRnAvailable, voiceSttService } from './voiceSttService';
import { voiceTtsService } from './voiceTtsService';
import {
  evaluateVoiceTurnLatency,
  selectDefaultVoiceMemoryStrategy,
} from '../utils/voiceMemoryPolicy';
import type { VoiceMemoryStrategy, VoiceTurnTimings } from '../types/domain';

const STRATEGY_KEY = 'voice_memory_strategy';

class VoiceMemoryCoordinator {
  private lastTimings: VoiceTurnTimings | null = null;
  private history: VoiceTurnTimings[] = [];

  get latestTimings(): VoiceTurnTimings | null {
    return this.lastTimings;
  }

  get recentHistory(): VoiceTurnTimings[] {
    return [...this.history];
  }

  async getActiveStrategy(): Promise<VoiceMemoryStrategy> {
    const saved = await getAppSetting(STRATEGY_KEY);
    if (
      saved === 'resident_llm_swap_audio' ||
      saved === 'sequential_unload_all'
    ) {
      return saved;
    }
    const dev = detectDeviceCapabilities();
    return selectDefaultVoiceMemoryStrategy(dev.recommendedTier);
  }

  async setActiveStrategy(strategy: VoiceMemoryStrategy): Promise<void> {
    await setAppSetting(STRATEGY_KEY, strategy);
  }

  /**
   * Prepares memory before starting microphone + Whisper STT according to the active strategy.
   */
  async prepareForSttStage(): Promise<VoiceMemoryStrategy> {
    const strategy = await this.getActiveStrategy();
    await voiceTtsService.stop();

    if (strategy === 'sequential_unload_all' && inferenceEngine.isModelLoaded) {
      await inferenceEngine.releaseMemoryOnBackground();
    }

    // Load verified Whisper pack if native whisper.rn is available and not yet loaded
    if (isNativeWhisperRnAvailable() && !voiceSttService.isWhisperLoaded) {
      const savedSttPackId = await getAppSetting('active_stt_pack_id');
      if (savedSttPackId) {
        const pack = getModelPackById(savedSttPackId);
        const rec = await getModelDownloadRecord(savedSttPackId);
        if (pack && rec?.status === 'ready' && rec.local_uri) {
          await voiceSttService.loadWhisperModel(pack, rec.local_uri);
        }
      }
    }

    return strategy;
  }

  /**
   * Prepares memory after STT finishes and before LLM Chat + Correction run.
   * Both strategies unload Whisper before LLM/TTS so STT + LLM + TTS never collide in RAM!
   */
  async prepareForLlmStage(strategy: VoiceMemoryStrategy): Promise<void> {
    if (voiceSttService.isWhisperLoaded) {
      await voiceSttService.releaseWhisper();
    }

    if (
      strategy === 'sequential_unload_all' &&
      !inferenceEngine.isModelLoaded &&
      isNativeLlamaRnAvailable()
    ) {
      const savedLlmPackId = await getAppSetting('active_pack_id');
      if (savedLlmPackId) {
        const pack = getModelPackById(savedLlmPackId);
        const rec = await getModelDownloadRecord(savedLlmPackId);
        if (pack && rec?.status === 'ready' && rec.local_uri) {
          await inferenceEngine.loadVerifiedModel(pack, rec.local_uri);
        }
      }
    }
  }

  recordVoiceTurnMetrics(params: {
    strategy: VoiceMemoryStrategy;
    sttMs: number;
    llmReplyMs: number;
    ttsStartMs: number;
  }): VoiceTurnTimings {
    const timings = evaluateVoiceTurnLatency(params);
    this.lastTimings = timings;
    this.history = [timings, ...this.history].slice(0, 10);
    return timings;
  }

  async releaseAllOnBackground(): Promise<void> {
    await Promise.all([
      voiceTtsService.stop(),
      voiceSttService.releaseWhisper(),
      inferenceEngine.releaseMemoryOnBackground(),
    ]);
  }
}

export const voiceMemoryCoordinator = new VoiceMemoryCoordinator();
