import { copyFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { siteFiles } from './site-files.mjs';

const [destination] = process.argv.slice(2);
if (!destination) throw new Error('Usage: node scripts/stage-pages.mjs <new-output-directory>');

const folder = resolve(destination);
await mkdir(folder);
for (const name of siteFiles) {
  const file = resolve(folder, name);
  await mkdir(dirname(file), { recursive: true });
  await copyFile(new URL('../' + name, import.meta.url), file);
}
