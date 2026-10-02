/**
 * Checks the WCAG contrast of the color pairs the UI uses, in both themes.
 *
 * axe can't compute contrast in jsdom, so this resolves colors itself:
 * design tokens come from the :root and .dark blocks in src/styles/index.css,
 * palette colors from Tailwind's own theme (OKLCH), and translucent
 * backgrounds such as `red-500/10` are blended over the theme background the
 * way the browser does. Each pair is checked against WCAG 2.2 AA: 4.5:1 for
 * text, 3:1 for icons, focus rings and form field borders.
 *
 * Run with: npm run check:contrast (exits with 1 if any pair fails)
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const TEXT = 4.5;
const NON_TEXT = 3;

/** [foreground, background, minimum, where it's used]; `--name` is a token, anything else a palette color. */
const COMMON = [
  ['--foreground', '--background', TEXT, 'body text'],
  ['--muted-foreground', '--background', TEXT, 'secondary text, timestamps, placeholders'],
  ['--muted-foreground', '--muted', TEXT, 'secondary text in the open row and table header'],
  ['--foreground', '--popover', TEXT, 'menus and popovers'],
  ['--muted-foreground', '--popover', TEXT, 'secondary text in popovers'],
  ['--primary-foreground', '--primary', TEXT, 'primary buttons, Open marker, selected chips'],
  ['--destructive-foreground', '--destructive', TEXT, 'danger buttons'],
  ['--error', '--background', TEXT, 'field errors'],
  ['--input', '--background', NON_TEXT, 'form field borders'],
  ['--ring', '--background', NON_TEXT, 'focus ring'],
];

/** Severity and status badges, plus tinted notices: [label, light pair, dark pair]. */
const TINTED = [
  ['Critical badge', ['red-700', 'red-50'], ['red-300', 'red-500/15']],
  ['High badge', ['orange-700', 'orange-50'], ['orange-300', 'orange-500/15']],
  ['Medium badge', ['amber-700', 'amber-50'], ['amber-300', 'amber-500/15']],
  ['Low badge', ['neutral-700', 'neutral-100'], ['neutral-300', 'neutral-500/20']],
  ['Triggered badge', ['rose-700', 'rose-50'], ['rose-300', 'rose-500/15']],
  ['Acknowledged badge', ['amber-700', 'amber-50'], ['amber-300', 'amber-500/15']],
  ['Investigating badge', ['sky-700', 'sky-50'], ['sky-300', 'sky-500/15']],
  ['Resolved badge', ['emerald-700', 'emerald-50'], ['emerald-300', 'emerald-500/15']],
  ['warning notice', ['amber-900', 'amber-50'], ['amber-200', 'amber-500/10']],
  ['error notice', ['red-900', 'red-50'], ['red-200', 'red-500/10']],
];

// ---------------------------------------------------------------------------
// Color math
// ---------------------------------------------------------------------------

const clamp = (value) => Math.min(1, Math.max(0, value));
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** OKLCH to linear sRGB (https://bottosson.github.io/posts/oklab/). */
function oklchToLinear(lightness, chroma, hueDegrees) {
  const hue = (hueDegrees * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

function hexToLinear(hex) {
  const full = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  return [0, 2, 4].map((i) => toLinear(parseInt(full.slice(i, i + 2), 16) / 255));
}

/** Alpha-composites `top` over `bottom` in gamma space, as browsers do. */
function blend(top, alpha, bottom) {
  return top.map((channel, i) => toLinear(alpha * toGamma(channel) + (1 - alpha) * toGamma(bottom[i])));
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function ratio(a, b) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

// ---------------------------------------------------------------------------
// Palette and tokens
// ---------------------------------------------------------------------------

const require = createRequire(import.meta.url);
const tailwindTheme = readFileSync(require.resolve('tailwindcss/theme.css'), 'utf8');
const palette = new Map();
// Grays have no hue, which Tailwind writes as 'none'.
for (const [, name, l, c, h] of tailwindTheme.matchAll(/--color-([a-z]+-\d+):\s*oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+|none)\)/g)) {
  palette.set(name, oklchToLinear(Number(l) / 100, Number(c), h === 'none' ? 0 : Number(h)));
}
for (const [, name, hex] of tailwindTheme.matchAll(/--color-(white|black):\s*(#[0-9a-f]{3,6})/gi)) {
  palette.set(name, hexToLinear(hex));
}

const styles = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8');
function tokensFor(selector) {
  const block = styles.match(new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')} \\{([^}]*)\\}`))?.[1];
  if (!block) throw new Error(`No ${selector} block in index.css`);
  const tokens = new Map();
  for (const [, name, color] of block.matchAll(/--([a-z-]+):\s*var\(--color-([a-z]+(?:-\d+)?)\);/g)) {
    tokens.set(name, color);
  }
  return tokens;
}
const themes = { light: tokensFor(':root'), dark: tokensFor('.dark') };

function resolve(name, theme) {
  if (name.startsWith('--')) {
    const paletteName = themes[theme].get(name.slice(2));
    if (!paletteName) throw new Error(`Token ${name} isn't a palette color in the ${theme} theme`);
    return resolve(paletteName, theme);
  }
  const [base, alpha] = name.split('/');
  const color = palette.get(base);
  if (!color) throw new Error(`Unknown palette color: ${base}`);
  return alpha ? blend(color, Number(alpha) / 100, resolve('--background', theme)) : color;
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const checks = [
  ...['light', 'dark'].flatMap((theme) => COMMON.map(([fg, bg, min, usage]) => ({ theme, fg, bg, min, usage }))),
  ...TINTED.flatMap(([usage, light, dark]) => [
    { theme: 'light', fg: light[0], bg: light[1], min: TEXT, usage },
    { theme: 'dark', fg: dark[0], bg: dark[1], min: TEXT, usage },
  ]),
];

let failures = 0;
for (const { theme, fg, bg, min, usage } of checks) {
  const value = ratio(resolve(fg, theme), resolve(bg, theme));
  const passes = value >= min;
  if (!passes) failures += 1;
  console.log(
    `${passes ? 'pass' : 'FAIL'}  ${theme.padEnd(5)} ${value.toFixed(2).padStart(5)}:1 (needs ${min}:1)  ${fg} on ${bg}, ${usage}`,
  );
}

if (failures) {
  console.error(`\n${failures} color pair(s) below WCAG AA.`);
  process.exit(1);
}
console.log(`\nAll ${checks.length} color pairs meet WCAG AA in both themes.`);
