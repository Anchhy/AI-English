import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import type { WhisperContext } from 'whisper.rn';
import { recordPracticeActivity } from '../db/repository';
import type { ModelPackSpec } from '../types/domain';

/**
 * Safely checks whether native `RNWhisper` (`whisper.rn`) TurboModule is linked.
 * Returns `true` in Custom Dev Client / Release APK, `false` in Play Store Expo Go.
 */
export function isNativeWhisperRnAvailable(): boolean {
  try {
    const turbo = TurboModuleRegistry.get('RNWhisper');
    if (turbo) {
      return true;
    }
    const legacy = (NativeModules as Record<string, unknown>)?.RNWhisper;
    return Boolean(legacy);
  } catch {
    return false;
  }
}

/**
 * 16 kHz mono 16-bit PCM WAV recording preset required by `whisper.cpp` / `whisper.rn`.
 */
const WHISPER_WAV_RECORDING_OPTIONS: Audio.RecordingOptions = {
  isMeteringEnabled: false,
  android: {
    extension: '.wav',
    outputFormat: Audio.AndroidOutputFormat.DEFAULT,
    audioEncoder: Audio.AndroidAudioEncoder.DEFAULT,
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 256000,
  },
  ios: {
    extension: '.wav',
    outputFormat: Audio.IOSOutputFormat.LINEARPCM,
    audioQuality: Audio.IOSAudioQuality.HIGH,
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 256000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: 'audio/webm',
    bitsPerSecond: 128000,
  },
};

export interface SttTranscriptionResult {
  rawTranscript: string;
  durationSeconds: number;
  sttLatencyMs: number;
  usedNativeWhisper: boolean;
}

class OfflineVoiceSttService {
  private whisperCtx: WhisperContext | null = null;
  private loadedUri: string | null = null;
  private activePack: ModelPackSpec | null = null;
  private activeRecording: Audio.Recording | null = null;
  private recordingStartedAt = 0;

  get isWhisperLoaded(): boolean {
    return this.whisperCtx !== null;
  }

  get loadedWhisperPack(): ModelPackSpec | null {
    return this.activePack;
  }

  get isRecording(): boolean {
    return this.activeRecording !== null;
  }

  async loadWhisperModel(pack: ModelPackSpec, localFileUri: string): Promise<void> {
    if (!isNativeWhisperRnAvailable()) {
      throw new Error(
        'Native whisper.rn C++ module is not bundled inside Expo Go. Build the Android/iOS Dev Client (`npx expo run:android`) for offline Whisper transcription.'
      );
    }
    if (this.whisperCtx && this.loadedUri === localFileUri) {
      return;
    }
    await this.releaseWhisper();

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const whisperMod = require('whisper.rn') as typeof import('whisper.rn');
    const normalizedPath = localFileUri.startsWith('file://')
      ? localFileUri
      : `file://${localFileUri}`;
    this.whisperCtx = await whisperMod.initWhisper({
      filePath: normalizedPath,
    });
    this.loadedUri = localFileUri;
    this.activePack = pack;
  }

  async releaseWhisper(): Promise<void> {
    if (this.whisperCtx) {
      try {
        await this.whisperCtx.release();
      } finally {
        this.whisperCtx = null;
        this.loadedUri = null;
        this.activePack = null;
      }
    }
  }

  async startRecording(): Promise<void> {
    if (this.activeRecording) {
      return;
    }
    const perm = await Audio.requestPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Microphone permission is required for voice practice.');
    }
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });

    const recording = new Audio.Recording();
    await recording.prepareToRecordAsync(
      Platform.OS === 'ios'
        ? WHISPER_WAV_RECORDING_OPTIONS
        : Audio.RecordingOptionsPresets.HIGH_QUALITY
    );
    await recording.startAsync();
    this.activeRecording = recording;
    this.recordingStartedAt = Date.now();
  }

  async stopAndTranscribe(): Promise<SttTranscriptionResult> {
    if (!this.activeRecording) {
      throw new Error('No active voice recording.');
    }
    const recording = this.activeRecording;
    this.activeRecording = null;
    const durationSeconds = Math.max(0.5, (Date.now() - this.recordingStartedAt) / 1000);

    await recording.stopAndUnloadAsync();
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    });

    const audioUri = recording.getURI();
    await recordPracticeActivity({ voiceSecondsDelta: durationSeconds });

    const t0 = Date.now();
    try {
      if (this.whisperCtx && audioUri) {
        // Anti-smoothing verbatim prompt discourages Whisper from silently fixing learner grammar
        const { promise } = this.whisperCtx.transcribe(audioUri, {
          language: 'en',
          translate: false,
          temperature: 0.0,
          prompt: 'Um, uh, verbatim English learner utterance without grammar auto-correction.',
        });
        const res = await promise;
        const sttLatencyMs = Math.max(1, Date.now() - t0);
        return {
          rawTranscript: (res.result ?? '').trim(),
          durationSeconds: Number(durationSeconds.toFixed(1)),
          sttLatencyMs,
          usedNativeWhisper: true,
        };
      }

      // Expo Go / unloaded Whisper fallback: never fake grammar mistakes; let learner edit/confirm
      return {
        rawTranscript: '',
        durationSeconds: Number(durationSeconds.toFixed(1)),
        sttLatencyMs: Math.max(1, Date.now() - t0),
        usedNativeWhisper: false,
      };
    } finally {
      if (audioUri) {
        FileSystem.deleteAsync(audioUri, { idempotent: true }).catch(() => undefined);
      }
    }
  }
}

export const voiceSttService = new OfflineVoiceSttService();
