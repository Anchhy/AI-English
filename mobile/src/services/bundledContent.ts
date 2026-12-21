import scenariosBundle from '../bundled/scenarios.json';
import errorTypesBundle from '../bundled/error_types.json';
import wordlistBundle from '../bundled/cefr_wordlist.json';
import cheatsheetsBundle from '../bundled/grammar_cheatsheets.json';

import type {
  CefrLevel,
  CefrWordEntry,
  ErrorExplanation,
  ErrorTypeId,
  GrammarCheatSheet,
  Scenario,
} from '../types/domain';

export const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

/**
 * Core 12 MVP scenarios selected across A1-C1 per the 24-Week Solo Plan:
 * "Start with 12 strong scenarios and grow toward 20 after the pilot."
 */
export const CORE_12_SCENARIO_IDS = new Set<string>([
  'a1-cafe-order',
  'a1-asking-directions',
  'a1-self-intro-small-talk',
  'a2-hotel-checkin',
  'a2-doctor-visit',
  'a2-restaurant-wrong-order',
  'b1-office-small-talk',
  'b1-daily-standup-update',
  'b1-rescheduling-meeting',
  'b2-job-interview',
  'b2-disagreeing-politely-work',
  'c1-salary-scope-negotiation',
]);

export function getAllScenarios(): Scenario[] {
  return scenariosBundle.scenarios as Scenario[];
}

const scenarioById = new Map<string, Scenario>(
  getAllScenarios().map((s) => [s.id, s])
);

export function getScenarioById(id: string): Scenario | undefined {
  return scenarioById.get(id);
}

export function getScenariosByLevel(
  level: CefrLevel | 'ALL',
  coreMvpOnly: boolean = false
): Scenario[] {
  return getAllScenarios().filter((s) => {
    if (coreMvpOnly && !CORE_12_SCENARIO_IDS.has(s.id)) {
      return false;
    }
    return level === 'ALL' || s.level === level;
  });
}

export function getAllErrorExplanations(): ErrorExplanation[] {
  return errorTypesBundle.error_types as ErrorExplanation[];
}

const explanationMap = new Map<ErrorTypeId, ErrorExplanation>(
  getAllErrorExplanations().map((e) => [e.id, e])
);

export function getErrorExplanation(id: ErrorTypeId): ErrorExplanation | undefined {
  return explanationMap.get(id);
}

export function getAllWords(): CefrWordEntry[] {
  return wordlistBundle.words as CefrWordEntry[];
}

export function filterWords(level: CefrLevel | 'ALL', query: string): CefrWordEntry[] {
  const trimmed = query.trim().toLowerCase();
  return getAllWords().filter((w) => {
    if (level !== 'ALL' && w.level !== level) {
      return false;
    }
    if (!trimmed) {
      return true;
    }
    return (
      w.term.toLowerCase().includes(trimmed) ||
      w.definition_en.toLowerCase().includes(trimmed) ||
      w.category.toLowerCase().includes(trimmed)
    );
  });
}

export function getAllCheatSheets(): GrammarCheatSheet[] {
  return cheatsheetsBundle.cheatsheets as GrammarCheatSheet[];
}
