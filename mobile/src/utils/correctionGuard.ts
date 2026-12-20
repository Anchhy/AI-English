import type { CorrectionResult, ErrorTypeId } from '../types/domain.ts';

/**
 * Normalize whitespace and strip Unicode punctuation while preserving letter case.
 * Mirrors `normalize_ws_punct` in `benchmark/run_benchmark.py` so the mobile app
 * never badgers learners over whitespace- or punctuation-only diffs.
 */
export function normalizeWsPunct(text: string): string {
  return text
    .replace(/\p{P}+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export interface ValidatedCorrection {
  shouldShow: boolean;
  errorType: ErrorTypeId | null;
  original: string;
  corrected: string;
}

export function filterCorrectionResult(
  learnerText: string,
  result: CorrectionResult
): ValidatedCorrection {
  const normInput = normalizeWsPunct(learnerText);
  const normCorrected = normalizeWsPunct(result.corrected);
  const hasSubstantiveEdit = normInput !== normCorrected;

  if (!hasSubstantiveEdit || result.error_type === 'none') {
    return {
      shouldShow: false,
      errorType: null,
      original: learnerText,
      corrected: learnerText,
    };
  }

  return {
    shouldShow: true,
    errorType: result.error_type,
    original: learnerText,
    corrected: result.corrected.trim(),
  };
}
