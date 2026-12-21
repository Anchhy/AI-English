import * as Notifications from 'expo-notifications';
import { getAppSetting, setAppSetting } from '../db/repository';

const REMINDER_SETTING_KEY = 'daily_sm2_reminder_enabled';

/**
 * Week 10 & Week 21: Offline-only local daily flashcard review reminders.
 * Zero remote push servers or user accounts required.
 */
export async function isDailyReminderEnabled(): Promise<boolean> {
  return (await getAppSetting(REMINDER_SETTING_KEY)) === 'true';
}

export async function setDailyReviewReminder(
  enabled: boolean,
  hour: number = 19,
  minute: number = 30
): Promise<{ enabled: boolean; message: string }> {
  try {
    if (!enabled) {
      await Notifications.cancelAllScheduledNotificationsAsync();
      await setAppSetting(REMINDER_SETTING_KEY, 'false');
      return { enabled: false, message: 'Daily review reminders turned off.' };
    }

    const perm = await Notifications.getPermissionsAsync();
    let granted = perm.granted;
    if (!granted) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.granted;
    }
    if (!granted) {
      await setAppSetting(REMINDER_SETTING_KEY, 'false');
      return {
        enabled: false,
        message: 'Notification permission was not granted in system settings.',
      };
    }

    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Pocket English Tutor — 3-Minute Review',
        body: 'Review today’s saved English mistakes and vocabulary flashcards offline!',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });

    await setAppSetting(REMINDER_SETTING_KEY, 'true');
    return {
      enabled: true,
      message: `Daily offline review reminder scheduled for ${String(hour).padStart(2, '0')}:${String(
        minute
      ).padStart(2, '0')}.`,
    };
  } catch (err) {
    // Graceful fallback inside restricted simulators/Expo Go notification sandboxes
    const msg = err instanceof Error ? err.message : String(err);
    await setAppSetting(REMINDER_SETTING_KEY, 'false');
    return {
      enabled: false,
      message: `Could not schedule system notification in this runtime (${msg}).`,
    };
  }
}
