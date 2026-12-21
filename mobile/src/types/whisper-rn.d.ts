declare module 'whisper.rn' {
  export interface TranscribeOptions {
    language?: string;
    translate?: boolean;
    temperature?: number;
    maxLen?: number;
    prompt?: string;
  }

  export interface TranscribeResult {
    result: string;
    segments?: Array<{ text: string; t0: number; t1: number }>;
  }

  export interface WhisperContext {
    id: number;
    transcribe(
      filePathOrWaveData: string,
      options?: TranscribeOptions
    ): {
      stop: () => Promise<void>;
      promise: Promise<TranscribeResult>;
    };
    release(): Promise<void>;
  }

  export function initWhisper(options: {
    filePath: string;
    isBundleAsset?: boolean;
    useGpu?: boolean;
  }): Promise<WhisperContext>;
}
