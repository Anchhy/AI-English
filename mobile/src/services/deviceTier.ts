import * as Device from 'expo-device';
import { getDefaultPackForTier } from '../config/modelManifest';
import {
  classifyRamBytesToTier,
  STANDARD_TIER_MIN_RAM_GB,
} from '../utils/deviceAndNetworkPolicy';
import type { DevicePackTier, ModelPackSpec } from '../types/domain';

export { classifyRamBytesToTier, STANDARD_TIER_MIN_RAM_GB };

export interface DeviceCapabilityProfile {
  deviceName: string;
  osSummary: string;
  totalRamBytes: number | null;
  detectedRamGb: number;
  isRamEstimated: boolean;
  recommendedTier: DevicePackTier;
  recommendedPack: ModelPackSpec;
}

export function detectDeviceCapabilities(): DeviceCapabilityProfile {
  const rawMemory = typeof Device.totalMemory === 'number' ? Device.totalMemory : null;
  const { ramGb, isEstimated, tier } = classifyRamBytesToTier(rawMemory);
  const modelName = Device.modelName ?? 'Unknown Device';
  const osName = Device.osName ?? 'Mobile OS';
  const osVersion = Device.osVersion ?? '';

  return {
    deviceName: modelName,
    osSummary: `${osName} ${osVersion}`.trim(),
    totalRamBytes: rawMemory,
    detectedRamGb: ramGb,
    isRamEstimated: isEstimated,
    recommendedTier: tier,
    recommendedPack: getDefaultPackForTier(tier),
  };
}
