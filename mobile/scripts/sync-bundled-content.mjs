import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..', '..');
const targetDir = resolve(__dirname, '..', 'src', 'bundled');

mkdirSync(targetDir, { recursive: true });

const jsonMappings = [
  ['scenarios/scenarios.json', 'scenarios.json'],
  ['explanations/error_types.json', 'error_types.json'],
  ['content/cefr_wordlist.json', 'cefr_wordlist.json'],
  ['content/grammar_cheatsheets.json', 'grammar_cheatsheets.json'],
];

for (const [srcRel, destName] of jsonMappings) {
  copyFileSync(resolve(repoRoot, srcRel), resolve(targetDir, destName));
}

// Bundle prompts/chat.md, prompts/correction.md, and prompts/correction.gbnf as JSON
// so Metro bundles them identically on Android, iOS, and Node unit tests without custom asset plugins.
function extractBetween(text, startMarker, endMarker) {
  const s = text.indexOf(startMarker);
  const e = text.indexOf(endMarker);
  if (s === -1 || e === -1 || e <= s) {
    throw new Error(`Missing prompt markers ${startMarker} .. ${endMarker}`);
  }
  return text.slice(s + startMarker.length, e).trim();
}

const chatMd = readFileSync(resolve(repoRoot, 'prompts/chat.md'), 'utf8');
const corrMd = readFileSync(resolve(repoRoot, 'prompts/correction.md'), 'utf8');
const corrGbnf = readFileSync(resolve(repoRoot, 'prompts/correction.gbnf'), 'utf8')
  .split(/\r?\n/)
  .filter((line) => !line.trim().startsWith('#'))
  .join('\n')
  .trim();

const promptsBundle = {
  version: '0.2.0',
  chat_system_template: extractBetween(
    chatMd,
    '<!-- SYSTEM_PROMPT_START -->',
    '<!-- SYSTEM_PROMPT_END -->'
  ),
  correction_system_prompt: extractBetween(
    corrMd,
    '<!-- SYSTEM_PROMPT_START -->',
    '<!-- SYSTEM_PROMPT_END -->'
  ),
  correction_user_template: extractBetween(
    corrMd,
    '<!-- USER_TEMPLATE_START -->',
    '<!-- USER_TEMPLATE_END -->'
  ),
  correction_gbnf: corrGbnf,
};

writeFileSync(
  resolve(targetDir, 'prompts.json'),
  JSON.stringify(promptsBundle, null, 2) + '\n',
  'utf8'
);

console.log(
  `Synced ${jsonMappings.length} JSON assets + prompts.json (chat, correction, GBNF) -> mobile/src/bundled/`
);
