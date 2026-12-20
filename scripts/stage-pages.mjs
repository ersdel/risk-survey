import { copyFile, mkdir, writeFile } from 'node:fs/promises';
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

if (process.env.RISK_ASSISTANT_API_URL) {
  const url = new URL(process.env.RISK_ASSISTANT_API_URL);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('RISK_ASSISTANT_API_URL must be a public HTTPS backend URL');
  }
  await writeFile(resolve(folder, 'src/assistant-config.js'),
    'window.RISK_SURVEY_ASSISTANT_URL = ' + JSON.stringify(url.href.replace(/\/+$/, '')) + ';\n', 'utf8');
}
