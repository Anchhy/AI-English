export interface Sm2State {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export interface Sm2ScheduleResult extends Sm2State {
  nextReviewAt: string;
}

export type Sm2Grade = 0 | 1 | 2 | 3 | 4 | 5;

export const INITIAL_SM2_STATE: Sm2State = {
  easeFactor: 2.5,
  intervalDays: 0,
  repetitions: 0,
};

/**
 * Standard SuperMemo SM-2 scheduler used offline for mistake & vocabulary flashcards.
 * Grades < 3 reset repetitions to 0 and schedule review in 1 day.
 * Grades >= 3 advance interval (1 -> 6 -> round(interval * EF)) with EF >= 1.3.
 */
export function computeNextSm2(
  current: Sm2State,
  grade: Sm2Grade,
  now: Date = new Date()
): Sm2ScheduleResult {
  let { easeFactor, intervalDays, repetitions } = current;

  if (grade < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    }
    repetitions += 1;
  }

  const delta = 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02);
  easeFactor = Math.max(1.3, Number((easeFactor + delta).toFixed(4)));

  const nextDate = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return {
    easeFactor,
    intervalDays,
    repetitions,
    nextReviewAt: nextDate.toISOString(),
  };
}
