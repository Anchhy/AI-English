import type { DevicePackTier, VoiceMemoryStrategy, VoiceTurnTimings } from '../types/domain.ts';

export const VOICE_LATENCY_TARGET_MS = 3500;

/**
 * Pure policy functions for Weeks 19-20 Voice Memory & Latency comparison.
 *
 * Strategy A (`resident_llm_swap_audio`):
 *   Keep LLM resident in RAM while swapping STT/TTS. Faster turn latency, requires >= 5.5 GiB RAM.
 * Strategy B (`sequential_unload_all`):
 *   Unload LLM before Whisper STT and unload Whisper before reloading LLM. Prevents OOM on 4 GB Lite phones.
 */
export function selectDefaultVoiceMemoryStrategy(
  tier: DevicePackTier
): VoiceMemoryStrategy {
  return tier === 'lite' ? 'sequential_unload_all' : 'resident_llm_swap_audio';
}

export function evaluateVoiceTurnLatency(params: {
  strategy: VoiceMemoryStrategy;
  sttMs: number;
  llmReplyMs: number;
  ttsStartMs: number;
  targetMs?: number;
}): VoiceTurnTimings {
  const targetMs = params.targetMs ?? VOICE_LATENCY_TARGET_MS;
  const totalTurnMs = Math.max(
    0,
    Math.round(params.sttMs + params.llmReplyMs + params.ttsStartMs)
  );
  return {
    strategy: params.strategy,
    sttMs: Math.round(params.sttMs),
    llmReplyMs: Math.round(params.llmReplyMs),
    ttsStartMs: Math.round(params.ttsStartMs),
    totalTurnMs,
    targetMs,
    metTarget: totalTurnMs <= targetMs,
  };
}
