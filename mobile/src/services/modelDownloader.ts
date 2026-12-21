import * as FileSystem from 'expo-file-system';
import * as Network from 'expo-network';
import {
  getModelDownloadRecord,
  upsertModelDownloadRecord,
} from '../db/repository';
import {
  evaluateWifiDownloadGate,
  type NetworkGateDecision,
} from '../utils/deviceAndNetworkPolicy';
import { decodeBase64ToBytes, IncrementalSha256 } from '../utils/sha256';
import type { ModelDownloadRecord, ModelPackSpec } from '../types/domain';

export { evaluateWifiDownloadGate, type NetworkGateDecision };

// 3 MiB chunk (divisible by 3 for clean Base64 boundaries; keeps JS heap < 4 MB).
const HASH_CHUNK_BYTES = 3 * 1024 * 1024;
// Require at least 256 MiB headroom above expected GGUF size.
const SAFETY_HEADROOM_BYTES = 256 * 1024 * 1024;

export async function checkCurrentNetworkGate(
  wifiOnlyRequired: boolean
): Promise<NetworkGateDecision> {
  const net = await Network.getNetworkStateAsync();
  const isConnected = Boolean(net.isConnected && net.isInternetReachable !== false);
  const isWifi =
    net.type === Network.NetworkStateType.WIFI ||
    net.type === Network.NetworkStateType.ETHERNET;
  return evaluateWifiDownloadGate({
    isConnected,
    isWifi,
    wifiOnlyRequired,
  });
}

export function getModelsDirectoryUri(): string {
  const base = FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? '';
  return `${base}models/`;
}

export function getTargetModelUri(pack: ModelPackSpec): string {
  return `${getModelsDirectoryUri()}${pack.filename}`;
}

export async function getFreeStorageBytes(): Promise<number | null> {
  try {
    return await FileSystem.getFreeDiskStorageAsync();
  } catch {
    return null;
  }
}

/**
 * Streams a local file in 3 MiB slices through `IncrementalSha256` to verify
 * both exact byte size and SHA-256 checksum without OOM on 4 GB phones.
 */
export async function verifyFileSha256Chunked(
  fileUri: string,
  expectedBytes: number,
  expectedSha256: string,
  onProgress?: (hashedBytes: number, totalBytes: number) => void
): Promise<{ valid: boolean; actualBytes: number; actualSha256: string; reason?: string }> {
  const info = await FileSystem.getInfoAsync(fileUri);
  if (!info.exists) {
    return {
      valid: false,
      actualBytes: 0,
      actualSha256: '',
      reason: 'Downloaded file does not exist on disk.',
    };
  }

  const actualBytes = typeof info.size === 'number' ? info.size : 0;
  if (expectedBytes > 0 && actualBytes !== expectedBytes) {
    return {
      valid: false,
      actualBytes,
      actualSha256: '',
      reason: `File size mismatch: expected ${expectedBytes} bytes, got ${actualBytes} bytes.`,
    };
  }

  const hasher = new IncrementalSha256();
  let offset = 0;
  while (offset < actualBytes) {
    const length = Math.min(HASH_CHUNK_BYTES, actualBytes - offset);
    const b64Chunk = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
      position: offset,
      length,
    });
    hasher.update(decodeBase64ToBytes(b64Chunk));
    offset += length;
    onProgress?.(offset, actualBytes);
  }

  const actualSha256 = hasher.digestHex().toLowerCase();
  const normExpected = expectedSha256.trim().toLowerCase();
  if (actualSha256 !== normExpected) {
    return {
      valid: false,
      actualBytes,
      actualSha256,
      reason: `SHA-256 mismatch: expected ${normExpected.slice(0, 12)}..., got ${actualSha256.slice(0, 12)}...`,
    };
  }

  return { valid: true, actualBytes, actualSha256 };
}

export interface DownloadProgressCallbacks {
  onProgress?: (record: ModelDownloadRecord) => void;
  onVerifyProgress?: (hashedBytes: number, totalBytes: number) => void;
}

class ResumableModelDownloader {
  private activeResumables = new Map<string, FileSystem.DownloadResumable>();

  async startOrResume(
    pack: ModelPackSpec,
    options: { wifiOnly: boolean } & DownloadProgressCallbacks
  ): Promise<ModelDownloadRecord> {
    // 1. Check Wi-Fi-only policy
    const gate = await checkCurrentNetworkGate(options.wifiOnly);
    if (!gate.allowed) {
      throw new Error(gate.reason ?? 'Wi-Fi required for model download.');
    }

    const dirUri = getModelsDirectoryUri();
    await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
    const targetUri = getTargetModelUri(pack);

    const existing = await getModelDownloadRecord(pack.id);

    // 2. Check free disk storage (accounting for already-downloaded partial bytes)
    const freeBytes = await getFreeStorageBytes();
    const remainingBytes = Math.max(
      0,
      pack.expectedBytes - (existing?.downloaded_bytes ?? 0)
    );
    if (freeBytes !== null && freeBytes < remainingBytes + SAFETY_HEADROOM_BYTES) {
      throw new Error(
        `Not enough free storage: need ${(
          (remainingBytes + SAFETY_HEADROOM_BYTES) /
          (1024 * 1024 * 1024)
        ).toFixed(2)} GB free, found ${(freeBytes / (1024 * 1024 * 1024)).toFixed(2)} GB.`
      );
    }

    let lastSavedPct = -1;
    const progressHandler = async (prog: FileSystem.DownloadProgressData) => {
      const written = prog.totalBytesWritten;
      const pct = pack.expectedBytes > 0 ? Math.floor((written * 100) / pack.expectedBytes) : 0;

      // Auto-pause if Wi-Fi drops while Wi-Fi-only mode is enabled
      if (options.wifiOnly && pct > lastSavedPct && pct % 5 === 0) {
        const liveGate = await checkCurrentNetworkGate(true);
        if (!liveGate.allowed) {
          await this.pause(pack.id);
          return;
        }
      }

      if (pct !== lastSavedPct) {
        lastSavedPct = pct;
        const active = this.activeResumables.get(pack.id);
        const savableJson = active ? JSON.stringify(active.savable()) : null;
        const updated = await upsertModelDownloadRecord({
          pack_id: pack.id,
          tier: pack.tier,
          filename: pack.filename,
          url: pack.downloadUrl,
          expected_bytes: pack.expectedBytes,
          expected_sha256: pack.expectedSha256,
          downloaded_bytes: written,
          status: 'downloading',
          resume_data_json: savableJson,
          local_uri: targetUri,
          verified_sha256: null,
          last_error: null,
        });
        options.onProgress?.(updated);
      }
    };

    let resumable: FileSystem.DownloadResumable;
    let canResume = false;
    if (existing?.status === 'paused' && existing.resume_data_json) {
      try {
        const saved = JSON.parse(existing.resume_data_json) as FileSystem.DownloadPauseState;
        resumable = new FileSystem.DownloadResumable(
          saved.url,
          saved.fileUri,
          saved.options,
          progressHandler,
          saved.resumeData
        );
        canResume = Boolean(saved.resumeData);
      } catch {
        resumable = FileSystem.createDownloadResumable(
          pack.downloadUrl,
          targetUri,
          {},
          progressHandler
        );
      }
    } else {
      resumable = FileSystem.createDownloadResumable(
        pack.downloadUrl,
        targetUri,
        {},
        progressHandler
      );
    }

    this.activeResumables.set(pack.id, resumable);

    const initialRec = await upsertModelDownloadRecord({
      pack_id: pack.id,
      tier: pack.tier,
      filename: pack.filename,
      url: pack.downloadUrl,
      expected_bytes: pack.expectedBytes,
      expected_sha256: pack.expectedSha256,
      downloaded_bytes: canResume ? existing?.downloaded_bytes ?? 0 : 0,
      status: 'downloading',
      resume_data_json: existing?.resume_data_json ?? null,
      local_uri: targetUri,
      verified_sha256: null,
      last_error: null,
    });
    options.onProgress?.(initialRec);

    try {
      const result = canResume
        ? await resumable.resumeAsync()
        : await resumable.downloadAsync();

      this.activeResumables.delete(pack.id);

      // If paused mid-flight, return current paused DB state
      const afterRecord = await getModelDownloadRecord(pack.id);
      if (!result || afterRecord?.status === 'paused') {
        return (
          afterRecord ?? {
            ...initialRec,
            status: 'paused',
            updated_at: new Date().toISOString(),
          }
        );
      }

      // 3. Verify SHA-256 checksum & byte size before marking 'ready'
      const verifyingRec = await upsertModelDownloadRecord({
        pack_id: pack.id,
        tier: pack.tier,
        filename: pack.filename,
        url: pack.downloadUrl,
        expected_bytes: pack.expectedBytes,
        expected_sha256: pack.expectedSha256,
        downloaded_bytes: pack.expectedBytes,
        status: 'verifying',
        resume_data_json: null,
        local_uri: result.uri,
        verified_sha256: null,
        last_error: null,
      });
      options.onProgress?.(verifyingRec);

      const check = await verifyFileSha256Chunked(
        result.uri,
        pack.expectedBytes,
        pack.expectedSha256,
        options.onVerifyProgress
      );

      if (!check.valid) {
        await FileSystem.deleteAsync(result.uri, { idempotent: true });
        const corruptRec = await upsertModelDownloadRecord({
          pack_id: pack.id,
          tier: pack.tier,
          filename: pack.filename,
          url: pack.downloadUrl,
          expected_bytes: pack.expectedBytes,
          expected_sha256: pack.expectedSha256,
          downloaded_bytes: 0,
          status: 'corrupt',
          resume_data_json: null,
          local_uri: null,
          verified_sha256: check.actualSha256 || null,
          last_error: check.reason ?? 'Checksum verification failed.',
        });
        options.onProgress?.(corruptRec);
        return corruptRec;
      }

      const readyRec = await upsertModelDownloadRecord({
        pack_id: pack.id,
        tier: pack.tier,
        filename: pack.filename,
        url: pack.downloadUrl,
        expected_bytes: pack.expectedBytes,
        expected_sha256: pack.expectedSha256,
        downloaded_bytes: check.actualBytes,
        status: 'ready',
        resume_data_json: null,
        local_uri: result.uri,
        verified_sha256: check.actualSha256,
        last_error: null,
      });
      options.onProgress?.(readyRec);
      return readyRec;
    } catch (err) {
      this.activeResumables.delete(pack.id);
      const current = await getModelDownloadRecord(pack.id);
      if (current?.status === 'paused') {
        return current;
      }
      const message = err instanceof Error ? err.message : String(err);
      const failedRec = await upsertModelDownloadRecord({
        pack_id: pack.id,
        tier: pack.tier,
        filename: pack.filename,
        url: pack.downloadUrl,
        expected_bytes: pack.expectedBytes,
        expected_sha256: pack.expectedSha256,
        downloaded_bytes: current?.downloaded_bytes ?? 0,
        status: 'error',
        resume_data_json: current?.resume_data_json ?? null,
        local_uri: targetUri,
        verified_sha256: null,
        last_error: message,
      });
      options.onProgress?.(failedRec);
      throw err;
    }
  }

  async pause(packId: string): Promise<ModelDownloadRecord | null> {
    const active = this.activeResumables.get(packId);
    const current = await getModelDownloadRecord(packId);
    if (!active || !current) {
      return current;
    }
    const pauseState = await active.pauseAsync();
    this.activeResumables.delete(packId);
    return upsertModelDownloadRecord({
      ...current,
      status: 'paused',
      resume_data_json: JSON.stringify(pauseState),
      last_error: null,
    });
  }

  async deleteDownloadedPack(pack: ModelPackSpec): Promise<ModelDownloadRecord> {
    const active = this.activeResumables.get(pack.id);
    if (active) {
      try {
        await active.cancelAsync();
      } catch {
        // ignore cancel race
      }
      this.activeResumables.delete(pack.id);
    }
    const targetUri = getTargetModelUri(pack);
    await FileSystem.deleteAsync(targetUri, { idempotent: true });
    return upsertModelDownloadRecord({
      pack_id: pack.id,
      tier: pack.tier,
      filename: pack.filename,
      url: pack.downloadUrl,
      expected_bytes: pack.expectedBytes,
      expected_sha256: pack.expectedSha256,
      downloaded_bytes: 0,
      status: 'not_downloaded',
      resume_data_json: null,
      local_uri: null,
      verified_sha256: null,
      last_error: null,
    });
  }
}

export const modelDownloader = new ResumableModelDownloader();
