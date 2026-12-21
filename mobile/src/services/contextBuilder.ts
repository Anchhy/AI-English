import promptsBundle from '../bundled/prompts.json' with { type: 'json' };
import type {
  ChatTurnMessage,
  CorrectionErrorType,
  CorrectionResult,
  MessageRecord,
  Scenario,
} from '../types/domain.ts';

export const MAX_HISTORY_MESSAGES = 8;

const ALLOWED_CORRECTION_TYPES = new Set<CorrectionErrorType>([
  'none',
  'missing_article',
  'wrong_article',
  'verb_tense',
  'subject_verb_agreement',
  'preposition',
  'word_order',
  'plural_noun',
  'missing_verb_be',
  'missing_auxiliary',
  'modal_verb',
  'pronoun_form',
  'word_choice',
  'spelling',
  'capitalization_punctuation',
  'other',
]);

/**
 * Context Builder (`docs/architecture.md` Section 1):
 * Injects CEFR level + scenario metadata into `prompts/chat.md` and appends
 * the last 6-8 messages from SQLite so context stays compact on 4 GB phones.
 */
export function buildChatMessages(
  scenario: Scenario,
  history: Pick<MessageRecord, 'role' | 'text'>[],
  maxHistory: number = MAX_HISTORY_MESSAGES
): ChatTurnMessage[] {
  const systemContent =
    promptsBundle.chat_system_template
      .replaceAll('{{ai_role}}', scenario.ai_role)
      .replaceAll('{{scenario_title}}', scenario.title)
      .replaceAll('{{cefr_level}}', scenario.level)
      .replaceAll('{{learner_goal}}', scenario.learner_goal)
      .replaceAll('{{scenario_system_prompt}}', scenario.system_prompt) +
    '\n/no_think';

  const windowSlice = history.slice(-Math.max(1, maxHistory));
  const turns: ChatTurnMessage[] = [{ role: 'system', content: systemContent }];
  for (const msg of windowSlice) {
    turns.push({
      role: msg.role,
      content: msg.text,
    });
  }
  return turns;
}

/**
 * Builds the single-sentence Correction prompt messages + GBNF grammar
 * from `prompts/correction.md` and `prompts/correction.gbnf`.
 */
export function buildCorrectionRequest(sentence: string): {
  messages: ChatTurnMessage[];
  grammar: string;
} {
  const trimmed = sentence.trim();
  const userContent = promptsBundle.correction_user_template.replace(
    '{{sentence}}',
    trimmed
  );
  return {
    messages: [
      {
        role: 'system',
        content: `${promptsBundle.correction_system_prompt}\n/no_think`,
      },
      {
        role: 'user',
        content: userContent,
      },
    ],
    grammar: promptsBundle.correction_gbnf,
  };
}

/**
 * Strips any `<think>...</think>` blocks and clean-trims chat responses.
 */
export function cleanChatReply(rawText: string): string {
  return rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
}

/**
 * Parses GBNF-constrained JSON output safely into a `CorrectionResult`.
 * Falls back conservatively to `error_type: 'none'` on malformed output so
 * the learner is never shown a broken or hallucinated correction card.
 */
export function parseCorrectionJson(
  learnerSentence: string,
  rawText: string
): CorrectionResult {
  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const startIdx = cleaned.indexOf('{');
  const endIdx = cleaned.lastIndexOf('}');
  if (startIdx === -1 || endIdx <= startIdx) {
    return {
      original: learnerSentence,
      corrected: learnerSentence,
      error_type: 'none',
    };
  }

  try {
    const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as Partial<CorrectionResult>;
    const rawType = String(parsed.error_type ?? 'none') as CorrectionErrorType;
    const errorType: CorrectionErrorType = ALLOWED_CORRECTION_TYPES.has(rawType)
      ? rawType
      : 'none';
    const corrected =
      typeof parsed.corrected === 'string' && parsed.corrected.trim().length > 0
        ? parsed.corrected.trim()
        : learnerSentence;

    return {
      original: learnerSentence,
      corrected: errorType === 'none' ? learnerSentence : corrected,
      error_type: errorType,
    };
  } catch {
    return {
      original: learnerSentence,
      corrected: learnerSentence,
      error_type: 'none',
    };
  }
}
