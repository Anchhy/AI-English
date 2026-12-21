import type { DevicePackTier } from '../types/domain.ts';

export const STANDARD_TIER_MIN_RAM_GB = 5.5;
const BYTES_PER_GIB = 1024 * 1024 * 1024;

export interface NetworkGateDecision {
  allowed: boolean;
  isWifi: boolean;
  isConnected: boolean;
  reason: string | null;
}

/**
 * Pure RAM-to-tier classification:
 * - < 5.5 GiB physical RAM -> 'lite' (4 GB budget Android phones)
 * - >= 5.5 GiB physical RAM -> 'standard' (6 GB / 8 GB+ phones)
 */
export function classifyRamBytesToTier(
  totalRamBytes: number | null | undefined
): {
  ramGb: number;
  isEstimated: boolean;
  tier: DevicePackTier;
} {
  if (
    typeof totalRamBytes !== 'number' ||
    !Number.isFinite(totalRamBytes) ||
    totalRamBytes <= 0
  ) {
    return {
      ramGb: 4.0,
      isEstimated: true,
      tier: 'lite',
    };
  }
  const ramGb = Number((totalRamBytes / BYTES_PER_GIB).toFixed(2));
  return {
    ramGb,
    isEstimated: false,
    tier: ramGb >= STANDARD_TIER_MIN_RAM_GB ? 'standard' : 'lite',
  };
}

/**
 * Pure Wi-Fi download gate protecting prepaid mobile data users.
 */
export function evaluateWifiDownloadGate(params: {
  isConnected: boolean;
  isWifi: boolean;
  wifiOnlyRequired: boolean;
}): NetworkGateDecision {
  if (!params.isConnected) {
    return {
      allowed: false,
      isWifi: params.isWifi,
      isConnected: false,
      reason:
        'No internet connection detected. Connect to Wi-Fi to download the offline model.',
    };
  }
  if (params.wifiOnlyRequired && !params.isWifi) {
    return {
      allowed: false,
      isWifi: false,
      isConnected: true,
      reason:
        'Wi-Fi-only protection is active to protect your mobile data cap. Connect to Wi-Fi or explicitly allow cellular download.',
    };
  }
  return {
    allowed: true,
    isWifi: params.isWifi,
    isConnected: true,
    reason: null,
  };
}
