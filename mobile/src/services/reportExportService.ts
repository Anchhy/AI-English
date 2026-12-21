import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  buildOptInReportExportPayload,
  getWeeklySummaryStats,
  markReportsAsExported,
} from '../db/repository';
import { detectDeviceCapabilities } from './deviceTier';

/**
 * Week 11 & Phase 2 Pilot (Weeks 12-13):
 * Opt-in local export via the native OS Share Sheet (`expo-sharing`).
 * Nothing ever leaves the phone unless the user explicitly taps Share.
 */
export async function exportOptInPilotFeedbackBundle(): Promise<{
  shared: boolean;
  reportCount: number;
  fileUri: string | null;
}> {
  const [reports, weekly] = await Promise.all([
    buildOptInReportExportPayload(),
    getWeeklySummaryStats(),
  ]);
  const device = detectDeviceCapabilities();

  const bundle = {
    schema_version: '1.0',
    exported_at_utc: new Date().toISOString(),
    privacy_notice:
      'User-initiated opt-in feedback export. Contains zero chat transcripts or personal identifiers.',
    device_tier_profile: {
      model: device.deviceName,
      os: device.osSummary,
      ram_gb: device.detectedRamGb,
      tier: device.recommendedTier,
    },
    pilot_usage_summary: {
      distinct_scenarios_completed: weekly.distinctScenariosCompleted,
      active_days_last_7: weekly.activeDaysLast7,
      turns_last_7_days: weekly.turnsLast7Days,
      top_3_recurring_error_types: weekly.top3RecurringErrors,
    },
    wrong_correction_reports: reports.map((r) => ({
      id: r.id,
      error_type: r.error_type,
      original: r.original,
      corrected: r.corrected,
      user_note: r.user_note,
      created_at: r.created_at,
    })),
  };

  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
  const stamp = new Date().toISOString().slice(0, 10);
  const fileUri = `${baseDir}pocket-tutor-pilot-feedback-${stamp}.json`;

  await FileSystem.writeAsStringAsync(
    fileUri,
    JSON.stringify(bundle, null, 2) + '\n',
    { encoding: FileSystem.EncodingType.UTF8 }
  );

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    return { shared: false, reportCount: reports.length, fileUri };
  }

  await Sharing.shareAsync(fileUri, {
    mimeType: 'application/json',
    dialogTitle: 'Share Opt-In Feedback Bundle with Pocket English Tutor Developer',
  });

  if (reports.length > 0) {
    await markReportsAsExported(reports.map((r) => r.id));
  }
  return { shared: true, reportCount: reports.length, fileUri };
}
