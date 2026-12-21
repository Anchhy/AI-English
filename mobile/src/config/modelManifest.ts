import type {
  DevicePackTier,
  ModelArtifactKind,
  ModelPackSpec,
} from '../types/domain.ts';

/**
 * Verified GGUF (LLM) and GGML (Whisper STT) model packs with exact byte sizes
 * and cryptographic SHA-256 digests fetched from Hugging Face LFS metadata.
 */
export const MODEL_PACKS: ModelPackSpec[] = [
  {
    id: 'lite-qwen3-1.7b-q4km',
    kind: 'llm',
    tier: 'lite',
    displayName: 'Lite LLM — Qwen3 1.7B (Q4_K_M)',
    modelFamily: 'Qwen3-1.7B',
    quantization: 'Q4_K_M',
    filename: 'Qwen3-1.7B-Q4_K_M.gguf',
    downloadUrl:
      'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
    expectedBytes: 1107409472,
    expectedSha256:
      'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897',
    minRamGb: 3.5,
    recommendedCtx: 2048,
    license: 'Apache-2.0',
  },
  {
    id: 'standard-qwen3-4b-q4km',
    kind: 'llm',
    tier: 'standard',
    displayName: 'Standard LLM — Qwen3 4B (Q4_K_M)',
    modelFamily: 'Qwen3-4B',
    quantization: 'Q4_K_M',
    filename: 'Qwen3-4B-Q4_K_M.gguf',
    downloadUrl:
      'https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf',
    expectedBytes: 2497280256,
    expectedSha256:
      '7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5',
    minRamGb: 5.5,
    recommendedCtx: 2048,
    license: 'Apache-2.0',
  },
  {
    id: 'stt-whisper-base-en-q5_1',
    kind: 'stt',
    tier: 'lite',
    displayName: 'Lite Voice STT — Whisper Base.en (Q5_1)',
    modelFamily: 'Whisper-Base.en',
    quantization: 'Q5_1',
    filename: 'ggml-base.en-q5_1.bin',
    downloadUrl:
      'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en-q5_1.bin',
    expectedBytes: 59721011,
    expectedSha256:
      '4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f',
    minRamGb: 3.5,
    recommendedCtx: 0,
    license: 'MIT',
  },
  {
    id: 'stt-whisper-small-en-q5_1',
    kind: 'stt',
    tier: 'standard',
    displayName: 'Standard Voice STT — Whisper Small.en (Q5_1)',
    modelFamily: 'Whisper-Small.en',
    quantization: 'Q5_1',
    filename: 'ggml-small.en-q5_1.bin',
    downloadUrl:
      'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en-q5_1.bin',
    expectedBytes: 190098681,
    expectedSha256:
      'bfdff4894dcb76bbf647d56263ea2a96645423f1669176f4844a1bf8e478ad30',
    minRamGb: 5.5,
    recommendedCtx: 0,
    license: 'MIT',
  },
  {
    id: 'probe-hf-integrity',
    kind: 'diagnostic',
    tier: 'lite',
    displayName: 'Diagnostic Self-Test Probe (7.5 KB)',
    modelFamily: 'Integrity-Check',
    quantization: 'Pinned-Commit',
    filename: 'Qwen3-4B-README-probe.md',
    downloadUrl:
      'https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/bc640142c66e1fdd12af0bd68f40445458f3869b/README.md',
    expectedBytes: 7576,
    expectedSha256:
      'f7b7cbdbeab2a25b55e92cf160c035287374253b13af7ea2d5178847f6f8537e',
    minRamGb: 1.0,
    recommendedCtx: 512,
    license: 'Apache-2.0',
    isDiagnosticProbe: true,
  },
];

export function getProductionModelPacks(kind?: ModelArtifactKind): ModelPackSpec[] {
  return MODEL_PACKS.filter(
    (p) => !p.isDiagnosticProbe && (kind === undefined || p.kind === kind)
  );
}

export function getModelPackById(id: string): ModelPackSpec | undefined {
  return MODEL_PACKS.find((p) => p.id === id);
}

export function getDefaultPackForTier(
  tier: DevicePackTier,
  kind: 'llm' | 'stt' = 'llm'
): ModelPackSpec {
  const found = MODEL_PACKS.find(
    (p) => p.tier === tier && p.kind === kind && !p.isDiagnosticProbe
  );
  return found ?? MODEL_PACKS[0];
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
