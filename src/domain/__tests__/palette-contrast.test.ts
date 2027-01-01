import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { contrastRatio } from '@/domain/color';

/*
 * Reads the real token file, so a palette edit that makes a pair illegible
 * fails here rather than on a device. The file is the only place a colour
 * literal may live; this test only parses it, and holds none of its own.
 */
const CSS = readFileSync(join(process.cwd(), 'src', 'theme', 'tokens.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

/** The body of `@variant x { … }`, found by balancing its braces. */
const variantBody = (name: string): string => {
  const start = CSS.indexOf(`@variant ${name}`);
  const open = CSS.indexOf('{', start);
  let depth = 0;
  for (let index = open; index < CSS.length; index++) {
    if (CSS[index] === '{') depth++;
    if (CSS[index] === '}' && --depth === 0) return CSS.slice(open + 1, index);
  }
  throw new Error(`@variant ${name} is not closed`);
};

const declarations = (name: string) =>
  new Map<string, string>(
    [...variantBody(name).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  );

const THEMES = { light: declarations('light'), dark: declarations('dark') };

type Theme = keyof typeof THEMES;

const resolve = (theme: Theme, token: string): string => {
  const value = THEMES[theme].get(token);
  if (value === undefined || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`"${token}" is not a colour in the ${theme} variant of tokens.css`);
  }
  return value;
};

const ratioOf = (theme: Theme, ink: string, ground: string) =>
  contrastRatio(resolve(theme, ink), resolve(theme, ground));

/** WCAG AA: body text, then large text, icons and control boundaries. */
const TEXT = 4.5;
const LARGE = 3;

type Pair = readonly [ink: string, ground: string, minimum: number];

const on = (grounds: string[], inks: string[], minimum: number): Pair[] =>
  grounds.flatMap((ground) => inks.map((ink): Pair => [ink, ground, minimum]));

const PAIRS: Pair[] = [
  ...on(['background', 'surface', 'overlay'], ['foreground', 'muted', 'link', 'danger'], TEXT),
  ...on(['surface-secondary'], ['foreground', 'soft-foreground', 'danger'], TEXT),
  /* Status colours used as text. */
  ...on(['background', 'surface'], ['success', 'warning'], TEXT),
  ['accent-foreground', 'accent', TEXT],
  ['success-foreground', 'success', TEXT],
  ['warning-foreground', 'warning', TEXT],
  ['danger-foreground', 'danger', TEXT],
  ['field-foreground', 'field-background', TEXT],
  ['field-placeholder', 'field-background', TEXT],
  /* The amber card and its button. */
  ['amber-foreground', 'amber', TEXT],
  ['amber-button-foreground', 'amber-foreground', TEXT],
  ['on-amber', 'hero-amber', TEXT],
  /* The hero card. */
  ...on(['hero'], ['hero-foreground', 'hero-muted', 'hero-amber-text'], TEXT),
  ...on(['hero'], ['hero-foreground', 'hero-amber', 'hero-today'], LARGE),
  ['hero-amber', 'hero-track', LARGE],
  ['hero-foreground', 'hero-track', LARGE],
  /* Control boundaries. */
  ...on(['background', 'surface', 'overlay'], ['field-border', 'control-off', 'accent'], LARGE),
  /* Stored colour names, drawn as icons and text (`accent` resolves to link). */
  ...on(
    ['surface'],
    ['link', 'iris', 'income', 'expense', 'warning', 'danger', 'foreground', 'muted'],
    TEXT,
  ),
  /* The tick on a picked swatch, and the swatch against the screen it sits on. */
  ...on(
    ['swatch-accent', 'swatch-warning', 'swatch-iris', 'swatch-income', 'swatch-danger'],
    ['accent-foreground'],
    LARGE,
  ),
  ...on(
    ['background'],
    ['swatch-accent', 'swatch-warning', 'swatch-iris', 'swatch-income', 'swatch-danger'],
    LARGE,
  ),
  /* Past-month bars on a card. */
  ['bar-past', 'surface', LARGE],
  ...on(['surface'], ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'], LARGE),
];

/*
 * The field border is soft on purpose: at 3:1 it was the loudest line on a form.
 * A field is still told apart by its fill, its placeholder and, while focused,
 * a border in the link colour.
 *
 * The rest are pairs the design itself draws under AA. The colours are the design's, so they
 * are recorded here at their measured ratio rather than changed: a later edit
 * to either colour moves the number and has to be looked at.
 */
const EXCEPTIONS: Record<Theme, Record<string, number>> = {
  light: {
    'accent-foreground on swatch-warning': 2.91,
    'swatch-warning on background': 2.6,
    'bar-past on surface': 2.21,
    'field-border on background': 1.41,
    'field-border on surface': 1.59,
    'field-border on overlay': 1.41,
  },
  dark: {
    'field-border on background': 2.07,
    'field-border on surface': 1.79,
    'field-border on overlay': 1.91,
    'accent-foreground on swatch-warning': 2.91,
  },
};

describe.each(['light', 'dark'] as const)('the %s palette', (theme) => {
  const exceptions = EXCEPTIONS[theme];

  it('declares the same tokens as the other theme', () => {
    const other = theme === 'light' ? 'dark' : 'light';
    expect([...THEMES[theme].keys()].sort()).toEqual([...THEMES[other].keys()].sort());
  });

  it('reads as text, icons and control boundaries', () => {
    const failures = PAIRS.filter(
      ([ink, ground, minimum]) =>
        exceptions[`${ink} on ${ground}`] === undefined && ratioOf(theme, ink, ground) < minimum,
    ).map(([ink, ground, minimum]) => {
      const ratio = ratioOf(theme, ink, ground).toFixed(2);
      return `${ink} on ${ground} is ${ratio}:1, under ${minimum}:1`;
    });

    expect([...new Set(failures)]).toEqual([]);
  });

  it('keeps each documented exception at its measured ratio', () => {
    for (const [pair, measured] of Object.entries(exceptions)) {
      const [ink, ground] = pair.split(' on ');
      expect(`${pair} ${ratioOf(theme, ink!, ground!).toFixed(2)}`).toBe(
        `${pair} ${measured.toFixed(2)}`,
      );
    }
  });
});
