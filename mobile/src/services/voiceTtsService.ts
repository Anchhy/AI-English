import * as Speech from 'expo-speech';

export type PlaybackSpeed = 1.0 | 0.75;

/**
 * Phase 3 (Weeks 17-18): Offline Text-to-Speech Service.
 * Uses the phone's built-in offline OS speech synthesizer (`expo-speech`, works
 * 100% offline in both Expo Go and native builds) with:
 * - 1.0x Normal and 0.75x Slow playback
 * - Tap-a-word isolated word pronunciation replay (0.8x clear rate)
 * - Latency measurement (`ttsStartMs`)
 */
class OfflineVoiceTtsService {
  async stop(): Promise<void> {
    try {
      await Speech.stop();
    } catch {
      // ignore if speech engine idle
    }
  }

  speakUtterance(
    text: string,
    speed: PlaybackSpeed = 1.0,
    onStarted?: (ttsStartLatencyMs: number) => void
  ): void {
    const clean = text
      .replace(/^\[Offline Preview[^\]]*\]\s*/i, '')
      .trim();
    if (!clean) {
      return;
    }
    const t0 = Date.now();
    Speech.stop();
    Speech.speak(clean, {
      language: 'en-US',
      rate: speed,
      pitch: 1.0,
      onStart: () => {
        onStarted?.(Math.max(1, Date.now() - t0));
      },
    });
  }

  speakSingleWord(rawWord: string): void {
    const word = rawWord.replace(/[^\p{L}\p{N}'’-]+/gu, '').trim();
    if (!word) {
      return;
    }
    Speech.stop();
    Speech.speak(word, {
      language: 'en-US',
      rate: 0.8,
      pitch: 1.0,
    });
  }
}

export const voiceTtsService = new OfflineVoiceTtsService();
