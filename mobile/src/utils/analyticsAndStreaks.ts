import type { PracticeDayRow } from '../types/domain.ts';

/**
 * Formats a Date into local YYYY-MM-DD calendar day key.
 */
export function toLocalDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetDayKey(baseDate: Date, deltaDays: number): string {
  const copy = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + deltaDays
  );
  return toLocalDayKey(copy);
}

/**
 * Computes consecutive active streak days up to `today` (or `yesterday` if the user
 * hasn't practiced yet today, matching standard language-app streak behavior).
 */
export function computeStreakDays(
  activeDayKeys: Iterable<string>,
  now: Date = new Date()
): number {
  const set = new Set(activeDayKeys);
  const todayKey = toLocalDayKey(now);
  const yesterdayKey = offsetDayKey(now, -1);

  let cursorOffset = 0;
  if (set.has(todayKey)) {
    cursorOffset = 0;
  } else if (set.has(yesterdayKey)) {
    cursorOffset = -1;
  } else {
    return 0;
  }

  let streak = 0;
  while (set.has(offsetDayKey(now, cursorOffset))) {
    streak += 1;
    cursorOffset -= 1;
  }
  return streak;
}

export function aggregateLast7Days(
  rows: PracticeDayRow[],
  now: Date = new Date()
): {
  activeDaysLast7: number;
  turnsLast7Days: number;
  reviewsLast7Days: number;
  voiceMinutesLast7Days: number;
} {
  const validWindow = new Set<string>();
  for (let i = 0; i < 7; i++) {
    validWindow.add(offsetDayKey(now, -i));
  }

  let activeDaysLast7 = 0;
  let turnsLast7Days = 0;
  let reviewsLast7Days = 0;
  let voiceSeconds = 0;

  for (const r of rows) {
    if (!validWindow.has(r.day_key)) {
      continue;
    }
    const active = r.turns_count > 0 || r.reviews_count > 0 || r.voice_seconds > 0;
    if (active) {
      activeDaysLast7 += 1;
    }
    turnsLast7Days += r.turns_count;
    reviewsLast7Days += r.reviews_count;
    voiceSeconds += r.voice_seconds;
  }

  return {
    activeDaysLast7,
    turnsLast7Days,
    reviewsLast7Days,
    voiceMinutesLast7Days: Number((voiceSeconds / 60).toFixed(1)),
  };
}
