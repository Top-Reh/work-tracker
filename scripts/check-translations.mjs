import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { translations } from '../src/i18n/translations.js';
import { reminderTranslations } from '../src/i18n/reminderTranslations.js';
const allTranslations = { ...translations, ...reminderTranslations };

const root = resolve(fileURLToPath(new URL('..', import.meta.url)), 'src');
const sourceFiles = [];

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (/\.(jsx?|tsx?)$/.test(entry.name)) sourceFiles.push(path);
  }
}

await collect(root);
const missing = new Set();
for (const path of sourceFiles) {
  const source = await readFile(path, 'utf8');
  for (const match of source.matchAll(/\bt\(\s*(['"])(.*?)\1\s*\)/gs)) {
    if (!Object.hasOwn(allTranslations, match[2])) missing.add(match[2]);
  }
}

const suspicious = Object.entries(allTranslations)
  .filter(([, value]) => /(?:Ã.|Â.|â€|á€|�|\?{3,})/u.test(value))
  .map(([key]) => key);

if (missing.size || suspicious.length) {
  if (missing.size) console.error(`Missing Burmese translations (${missing.size}):\n- ${[...missing].join('\n- ')}`);
  if (suspicious.length) console.error(`Possibly corrupted translation values (${suspicious.length}):\n- ${suspicious.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log('All literal translation keys are present and no common mojibake patterns were found.');
}
