/**
 * Fails when the production build grows past its size budget. Run after
 * `npm run build`. Sizes are gzipped, which is roughly what users download.
 *
 * Each chunk is matched to the first budget whose pattern fits its file name.
 * "First load" adds up everything index.html loads before the app can start.
 * Budgets sit about 10% above the current sizes: growth is fine, but it
 * should be a decision, not an accident.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist';
const ASSETS = join(DIST, 'assets');

const CHUNK_BUDGETS = [
  { label: 'App entry', pattern: /^index-.*\.js$/, maxKb: 165 },
  { label: 'React', pattern: /^react-.*\.js$/, maxKb: 75 },
  { label: 'Mock API (demo only)', pattern: /^browser-.*\.js$/, maxKb: 185 },
  { label: 'Styles', pattern: /\.css$/, maxKb: 12 },
  { label: 'Other chunk', pattern: /\.js$/, maxKb: 20 },
];
const FIRST_LOAD_BUDGET_KB = 255;

const gzipKb = (path) => gzipSync(readFileSync(path), { level: 9 }).length / 1024;
const format = (kb) => `${kb.toFixed(1)} kB`;

const files = readdirSync(ASSETS).filter((file) => /\.(js|css)$/.test(file));
const rows = files.map((file) => {
  const budget = CHUNK_BUDGETS.find(({ pattern }) => pattern.test(file));
  const size = gzipKb(join(ASSETS, file));
  return { file, label: budget?.label ?? 'Unbudgeted', size, max: budget?.maxKb ?? 0 };
});

// Scripts, preloaded modules and stylesheets referenced by index.html.
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const initial = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.(?:js|css))"/g)].map((match) => match[1]);
const firstLoad = initial.reduce((total, file) => total + gzipKb(join(ASSETS, file)), 0);

const over = rows.filter((row) => row.size > row.max);
const width = Math.max(...rows.map((row) => row.file.length));

console.log(`${'File'.padEnd(width)}  ${'Gzipped'.padStart(9)}  ${'Budget'.padStart(9)}  Kind`);
for (const row of rows.toSorted((a, b) => b.size - a.size)) {
  const flag = row.size > row.max ? '  OVER' : '';
  console.log(`${row.file.padEnd(width)}  ${format(row.size).padStart(9)}  ${format(row.max).padStart(9)}  ${row.label}${flag}`);
}
console.log(`\nFirst load (${initial.length} files from index.html): ${format(firstLoad)} of ${format(FIRST_LOAD_BUDGET_KB)}`);

if (over.length || firstLoad > FIRST_LOAD_BUDGET_KB) {
  console.error('\nThe build is over its size budget. Shrink it, or raise the budget in scripts/check-bundle-size.mjs on purpose.');
  process.exit(1);
}
console.log('\nEvery chunk is within its budget.');
