// Copies the app's salary math into functions/shared/ so Cloud Functions compute pay
// exactly like the app. Run by `npm run sync:functions` and before every functions deploy.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const SHARED_HEADER =
  '// GENERATED COPY of src/utils/salaryCalculations.js so Cloud Functions can use the same salary math.\n' +
  '// Do not edit here: edit the original and run `npm run sync:functions`. `npm test` fails if they differ.\n\n';

const root = new URL('..', import.meta.url);
export const sourceUrl = new URL('src/utils/salaryCalculations.js', root);
export const targetUrl = new URL('functions/shared/salaryCalculations.js', root);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = await readFile(sourceUrl, 'utf8');
  await mkdir(new URL('.', targetUrl), { recursive: true });
  await writeFile(targetUrl, SHARED_HEADER + source);
  console.log('Synced functions/shared/salaryCalculations.js');
}
