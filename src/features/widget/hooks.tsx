/**
 * Keeps the home-screen widget in step with the database while the app is open.
 * The headless task covers the time it is closed; see task-handler.tsx.
 */

import { useEffect, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { ScopedTheme } from 'uniwind';

import { renderMonthGlance, WIDGET_NAME } from './month-glance-widget';
import { saveWidgetPalettes, useWidgetPalette, type WidgetPalette } from './palette';
import { readWidgetState } from './read';

import { useDbQuery } from '@/db/live';

function ReadPalette({
  children,
}: {
  children: (palette: WidgetPalette | null) => ReactNode;
}) {
  return children(useWidgetPalette());
}

/**
 * Renders nothing. A component rather than a hook because tokens resolve for
 * the theme they are read under, and the widget needs both of them.
 */
export function WidgetSync() {
  return (
    <ScopedTheme theme="light">
      <ReadPalette>
        {(light) => (
          <ScopedTheme theme="dark">
            <ReadPalette>{(dark) => <WidgetRedraw light={light} dark={dark} />}</ReadPalette>
          </ScopedTheme>
        )}
      </ReadPalette>
    </ScopedTheme>
  );
}

function WidgetRedraw({
  light,
  dark,
}: {
  light: WidgetPalette | null;
  dark: WidgetPalette | null;
}) {
  /* Settings is watched for the currency and the app-lock flag; the rest are
     everything that moves this month's spend or its budget. */
  const { data: state, refetch } = useDbQuery(
    'widget:state',
    ['expenses', 'settlements', 'budgets', 'settings'],
    readWidgetState,
  );

  useEffect(() => {
    /* Nothing in the database changes when a month ends, so a live query alone
       would keep showing last month to anyone who left the app open over it. */
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') refetch();
    });
    return () => subscription.remove();
  }, [refetch]);

  useEffect(() => {
    if (Platform.OS !== 'android' || state === undefined) return;
    if (light === null || dark === null) return;

    const palettes = { light, dark };
    saveWidgetPalettes(palettes);
    requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: ({ height }) => renderMonthGlance(state, palettes, height),
    }).catch(() => {
      // No widget placed, or the launcher refused; the next change tries again.
    });
  }, [state, light, dark]);

  return null;
}
