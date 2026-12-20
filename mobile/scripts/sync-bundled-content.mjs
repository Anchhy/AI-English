import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..', '..');
const targetDir = resolve(__dirname, '..', 'src', 'bundled');

mkdirSync(targetDir, { recursive: true });

const mappings = [
  ['scenarios/scenarios.json', 'scenarios.json'],
  ['explanations/error_types.json', 'error_types.json'],
  ['content/cefr_wordlist.json', 'cefr_wordlist.json'],
  ['content/grammar_cheatsheets.json', 'grammar_cheatsheets.json'],
];

for (const [srcRel, destName] of mappings) {
  copyFileSync(resolve(repoRoot, srcRel), resolve(targetDir, destName));
}

console.log(`Synced ${mappings.length} bundled offline JSON assets -> mobile/src/bundled/`);
