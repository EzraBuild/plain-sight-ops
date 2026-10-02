/**
 * Checks the WCAG contrast of the color pairs the UI uses.
 *
 * axe can't compute contrast in jsdom, so this reads Tailwind's own palette
 * (OKLCH values in tailwindcss/theme.css), converts it to sRGB and checks
 * each pair against WCAG 2.2 AA: 4.5:1 for text, 3:1 for icons and the
 * borders that identify form fields. Exits with 1 if any pair fails.
 *
 * Run with: npm run check:contrast
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const TEXT = 4.5;
const NON_TEXT = 3;

// [foreground, background, minimum ratio, where it's used]
const PAIRS = [
  ['slate-900', 'white', TEXT, 'body text'],
  ['slate-700', 'white', TEXT, 'secondary text'],
  ['slate-600', 'white', TEXT, 'meta text'],
  ['slate-600', 'slate-50', TEXT, 'table headers'],
  ['slate-500', 'white', TEXT, 'hints, timestamps, placeholders, "Unassigned"'],
  ['slate-500', 'slate-50', TEXT, 'timestamps on the page background'],
  ['slate-500', 'white', NON_TEXT, 'form field borders, search icon'],
  ['slate-500', 'slate-50', NON_TEXT, 'inactive sort icon'],
  ['red-700', 'white', TEXT, 'field errors'],
  ['white', 'indigo-600', TEXT, 'primary buttons, "Open" marker'],
  ['white', 'red-600', TEXT, 'danger buttons'],
  ['red-800', 'red-50', TEXT, 'Critical badge'],
  ['orange-800', 'orange-50', TEXT, 'High badge'],
  ['amber-800', 'amber-50', TEXT, 'Medium and Acknowledged badges'],
  ['slate-700', 'slate-100', TEXT, 'Low badge'],
  ['rose-800', 'rose-50', TEXT, 'Triggered badge'],
  ['sky-800', 'sky-50', TEXT, 'Investigating badge'],
  ['emerald-800', 'emerald-50', TEXT, 'Resolved badge'],
  ['indigo-800', 'indigo-50', TEXT, 'filter chips'],
  ['indigo-700', 'indigo-100', TEXT, 'filter count'],
  ['indigo-800', 'indigo-100', TEXT, 'avatar initials'],
  ['sky-900', 'sky-50', TEXT, 'updates banner'],
  ['amber-900', 'amber-50', TEXT, 'stale data banner'],
  ['red-900', 'red-50', TEXT, 'error summary'],
  ['slate-800', 'slate-50', TEXT, 'note text'],
];

/** OKLCH to linear sRGB (https://bottosson.github.io/posts/oklab/). */
function oklchToLinearSrgb(lightness, chroma, hueDegrees) {
  const hue = (hueDegrees * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (value) => Math.min(1, Math.max(0, value));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const require = createRequire(import.meta.url);
const theme = readFileSync(require.resolve('tailwindcss/theme.css'), 'utf8');
const palette = new Map([['white', [1, 1, 1]]]);
for (const [, name, lightness, chroma, hue] of theme.matchAll(
  /--color-([a-z]+-\d+):\s*oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)/g,
)) {
  palette.set(name, oklchToLinearSrgb(Number(lightness) / 100, Number(chroma), Number(hue)));
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function contrast(foreground, background) {
  const [lighter, darker] = [foreground, background]
    .map((name) => {
      const color = palette.get(name);
      if (!color) throw new Error(`Unknown Tailwind color: ${name}`);
      return luminance(color);
    })
    .sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

let failures = 0;
for (const [foreground, background, minimum, usage] of PAIRS) {
  const ratio = contrast(foreground, background);
  const passes = ratio >= minimum;
  if (!passes) failures += 1;
  console.log(
    `${passes ? 'pass' : 'FAIL'}  ${ratio.toFixed(2).padStart(5)}:1 (needs ${minimum}:1)  ${foreground} on ${background}, ${usage}`,
  );
}

if (failures) {
  console.error(`\n${failures} color pair(s) below WCAG AA.`);
  process.exit(1);
}
console.log('\nAll color pairs meet WCAG AA.');
