/**
 * The widget's colours, taken from the same tokens as every screen.
 *
 * Tokens resolve through `useAppColor`, which is a hook, and the headless task
 * Android wakes to redraw the widget has no React tree to call it from. So the
 * running app resolves them and leaves a copy on disk for the task to read. The
 * values are whatever tokens.css compiles to — nothing here is a colour literal.
 *
 * Both themes are kept: the widget renderer takes a light and a dark tree and
 * Android picks one by the system's night mode, app running or not.
 */

import { File, Paths } from 'expo-file-system';
import { useMemo } from 'react';
import type { HexColor } from 'react-native-android-widget';

import { useAppColor } from '@/theme';

const PALETTE_ROLES = [
  'hero',
  'heroForeground',
  'heroMuted',
  'heroTrack',
  'heroAmber',
  'heroAmberText',
] as const;

type PaletteRole = (typeof PALETTE_ROLES)[number];

export type WidgetPalette = Record<PaletteRole, HexColor>;

export type WidgetPalettes = { light: WidgetPalette; dark: WidgetPalette };

/* Uniwind compiles every colour to `#rrggbb` or `#rrggbbaa`, which is also
   exactly what the widget renderer accepts. Anything else means the token layer
   changed shape, and a stale-but-valid copy on disk beats a widget painted wrong. */
const isHexColor = (value: unknown): value is HexColor =>
  typeof value === 'string' && value.startsWith('#');

function toPalette(values: unknown): WidgetPalette | null {
  if (typeof values !== 'object' || values === null) return null;
  const record = values as Record<string, unknown>;
  return PALETTE_ROLES.every((role) => isHexColor(record[role])) ? (record as WidgetPalette) : null;
}

/* Versions up to 1.5.0 cached one flat, dark palette. Until the app is next
   opened it is all there is, so it is painted rather than showing no figures. */
function fromLegacy(values: Record<string, unknown>): WidgetPalettes | null {
  const palette = toPalette({
    hero: values.surface,
    heroForeground: values.foreground,
    heroMuted: values.muted,
    heroTrack: values.track,
    heroAmber: values.warning,
    heroAmberText: values.warning,
  });
  return palette === null ? null : { light: palette, dark: palette };
}

function toPalettes(values: unknown): WidgetPalettes | null {
  if (typeof values !== 'object' || values === null) return null;
  const record = values as Record<string, unknown>;
  const light = toPalette(record.light);
  const dark = toPalette(record.dark);
  return light !== null && dark !== null ? { light, dark } : fromLegacy(record);
}

/** The palette of whichever theme the caller is rendered under. */
export function useWidgetPalette(): WidgetPalette | null {
  const [hero, heroForeground, heroMuted, heroTrack, heroAmber, heroAmberText] = useAppColor([
    'hero',
    'hero-foreground',
    'hero-muted',
    'hero-track',
    'hero-amber',
    'hero-amber-text',
  ]);

  return useMemo(
    () => toPalette({ hero, heroForeground, heroMuted, heroTrack, heroAmber, heroAmberText }),
    [hero, heroForeground, heroMuted, heroTrack, heroAmber, heroAmberText],
  );
}

const paletteFile = () => new File(Paths.document, 'widget-palette.json');

export function loadWidgetPalettes(): WidgetPalettes | null {
  try {
    const file = paletteFile();
    if (!file.exists) return null;
    return toPalettes(JSON.parse(file.textSync()));
  } catch {
    return null;
  }
}

/** Writes only when something changed, which in practice is once per install. */
export function saveWidgetPalettes(palettes: WidgetPalettes): void {
  const contents = JSON.stringify(palettes);
  try {
    const file = paletteFile();
    if (file.exists && file.textSync() === contents) return;
    if (!file.exists) file.create();
    file.write(contents);
  } catch {
    // Tried again on the next render; the widget keeps its last good colours.
  }
}
