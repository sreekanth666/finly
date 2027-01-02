'use no memo';
/*
 * The widget renderer calls these components as plain functions to flatten them
 * into a native view tree. The React Compiler would add a cache hook to each,
 * and a hook outside a React render throws — hence the opt-out above.
 */

import {
  FlexWidget,
  SvgWidget,
  TextWidget,
  type ColorProp,
} from 'react-native-android-widget';

import type { WidgetPalette, WidgetPalettes } from './palette';
import type { WidgetState } from './read';

import { lineWeights, type GlanceTone } from '@/domain/glance';
import { deepLink } from '@/domain/deep-link';
import { absMinor, formatMinor, speakMinor, type Minor } from '@/domain/money';
import { formatPeriodMonth } from '@/domain/period';
import { appScheme } from '@/features/navigation/app-scheme';

/** Must match the `name` in the react-native-android-widget entry in app.json. */
export const WIDGET_NAME = 'MonthGlance';

/* Built from the running build's scheme: the development app has its own, and
   a hard-coded `finly://` would open the production app from its widget. */
const homeUri = () => deepLink(appScheme(), '/');
const addExpenseUri = () => deepLink(appScheme(), 'expense/new');

/* Font families the config plugin copies into the Android assets, by file name.
   The figure face holds only Latin and currency symbols: money, never names. */
const FONT_FIGURE = 'AnekLatinFigure-Bold';
const FONT_LABEL = 'AnekLatin-Medium';

const RADIUS = 28;
/* The smallest size is 110dp tall. This, one line of figure and the two label
   lines come to about 95dp, which leaves room for larger system text. */
const PADDING_VERTICAL = 12;
const LINE_HEIGHT = 8;
const BUTTON_SIZE = 48;
/* Below this there is no room for the carry-over line as well as the bar. */
const ROOM_FOR_BOTH = 140;

type Props = {
  state: WidgetState;
  palette: WidgetPalette | null;
  /** In dp. */
  height: number;
};

/** Below the top-level null check, where there is always a palette to paint with. */
type Painted = {
  state: WidgetState;
  palette: WidgetPalette;
};

/**
 * What the renderer is handed: one tree per theme, for Android to choose from.
 * Plain calls rather than a component, because the pair is not an element.
 */
export function renderMonthGlance(
  state: WidgetState,
  palettes: WidgetPalettes | null,
  height: number,
) {
  return {
    light: <MonthGlanceWidget state={state} palette={palettes?.light ?? null} height={height} />,
    dark: <MonthGlanceWidget state={state} palette={palettes?.dark ?? null} height={height} />,
  };
}

export function MonthGlanceWidget({ state, palette, height }: Props) {
  /* Only before the app has ever run — the palette is cached on first launch.
     Nothing to paint with, so the plainest thing that still opens the app. */
  if (palette === null) {
    return (
      <FlexWidget
        clickAction="OPEN_APP"
        style={{ width: 'match_parent', height: 'match_parent', justifyContent: 'center', alignItems: 'center' }}
      >
        <TextWidget text="Open Finly" style={{ fontSize: 14 }} />
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: homeUri() }}
      accessibilityLabel={describe(state)}
      style={{
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        backgroundColor: palette.hero,
        borderRadius: RADIUS,
        paddingHorizontal: 20,
        paddingVertical: PADDING_VERTICAL,
      }}
    >
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'flex-start' }}>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
          <Eyebrow state={state} palette={palette} />
          <Headline state={state} palette={palette} />
        </FlexWidget>
        <AddButton palette={palette} />
      </FlexWidget>

      {/* Takes the slack, so the line sits on the bottom edge at any height. */}
      <FlexWidget style={{ flex: 1 }} />

      {state.kind === 'glance' && state.glance.carried !== null && (
        <TextWidget
          text={carriedText(state.glance.carried.remaining, (value) =>
            formatMinor(value, { currency: state.currency, showFraction: false }),
          )}
          maxLines={1}
          truncate="END"
          style={{
            marginBottom: 4,
            fontFamily: FONT_LABEL,
            fontSize: 14,
            color: state.glance.carried.isLow ? palette.heroAmberText : palette.heroForeground,
          }}
        />
      )}

      {/* On a small widget the carry-over line stands in for the bar: a bar with
          room in it would mislead when little is left. */}
      {state.kind === 'glance' && (state.glance.carried === null || height >= ROOM_FOR_BOTH) && (
        <UsageLine
          fill={state.glance.fill}
          caption={
            state.glance.percent === null
              ? 'Over budget'
              : `${state.glance.percent}% of ${formatMinor(state.glance.budget, { currency: state.currency, showFraction: false })}`
          }
          tone={state.glance.tone}
          palette={palette}
        />
      )}
    </FlexWidget>
  );
}

/**
 * The figure does not wrap or shrink by itself, and the narrowest widget leaves
 * it about 160dp beside the button, so a longer amount starts smaller.
 */
const figureSize = (text: string): number =>
  text.length <= 9 ? 34 : text.length <= 11 ? 28 : 22;

/** Names carry-over, or what is left would not square with the percentage. */
const carriedText = (remaining: Minor, format: (value: Minor) => string): string =>
  remaining === 0
    ? 'Nothing left after carry-over'
    : `${format(absMinor(remaining))} ${remaining > 0 ? 'left' : 'over'} after carry-over`;

function Eyebrow({ state, palette }: Painted) {
  return (
    <TextWidget
      text={state.kind === 'unavailable'
          ? 'Finly'
          : state.kind === 'glance'
            ? `Spent in ${formatPeriodMonth(state.period)}`
            : formatPeriodMonth(state.period)}
      style={{ fontFamily: FONT_LABEL, fontSize: 15, color: palette.heroMuted }}
    />
  );
}

function Headline({ state, palette }: Painted) {
  if (state.kind !== 'glance') {
    return (
      <TextWidget
        text={state.kind === 'locked' ? 'Locked' : 'Open Finly to see this month'}
        maxLines={1}
        truncate="END"
        style={{ marginTop: 8, fontFamily: FONT_LABEL, fontSize: 16, color: palette.heroForeground }}
      />
    );
  }

  const figure = formatMinor(state.glance.spent, { currency: state.currency, showFraction: false });
  return (
    <TextWidget
      text={figure}
      maxLines={1}
      /* Already the largest thing here; scaled up it would push the line out. */
      allowFontScaling={false}
      style={{
        marginTop: 2,
        fontFamily: FONT_FIGURE,
        fontSize: figureSize(figure),
        letterSpacing: -0.6,
        color: palette.heroForeground,
      }}
    />
  );
}

function AddButton({ palette }: { palette: WidgetPalette }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: addExpenseUri() }}
      accessibilityLabel="Add expense"
      style={{
        width: BUTTON_SIZE,
        height: BUTTON_SIZE,
        borderRadius: BUTTON_SIZE / 2,
        backgroundColor: palette.heroForeground,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <SvgWidget svg={plusIcon(palette.hero)} style={{ width: 22, height: 22 }} />
    </FlexWidget>
  );
}

/**
 * A thin line filled by flex weight rather than measured width, so it tracks
 * the widget through a resize without knowing how wide it is. Weights must be
 * whole numbers: the renderer drops any fraction. A zero weight means "no
 * weight" to it, so an empty or full line drops that half.
 */
function UsageLine({
  fill,
  caption,
  tone,
  palette,
}: {
  fill: number;
  /** '52% of ₹15,000', beside the line. */
  caption: string;
  tone: GlanceTone;
  palette: WidgetPalette;
}) {
  /* White while there is room, amber once the budget is running out or over:
     red does not read on the green card. */
  const healthy = tone === 'healthy';
  const { used, rest } = lineWeights(fill);
  const color: ColorProp = healthy ? palette.heroForeground : palette.heroAmber;
  const textColor: ColorProp = healthy ? palette.heroForeground : palette.heroAmberText;

  return (
    <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center' }}>
      <FlexWidget
        style={{
          flex: 1,
          height: LINE_HEIGHT,
          flexDirection: 'row',
          backgroundColor: palette.heroTrack,
          borderRadius: LINE_HEIGHT / 2,
        }}
      >
        {used > 0 && (
          <FlexWidget
            style={{
              flex: used,
              height: LINE_HEIGHT,
              backgroundColor: color,
              borderRadius: LINE_HEIGHT / 2,
            }}
          />
        )}
        {rest > 0 && <FlexWidget style={{ flex: rest, height: LINE_HEIGHT }} />}
      </FlexWidget>
      <TextWidget
        text={caption}
        maxLines={1}
        style={{ marginLeft: 12, fontFamily: FONT_FIGURE, fontSize: 14, color: textColor }}
      />
    </FlexWidget>
  );
}

/** Lucide's plus, stroked in the token the button's foreground uses. */
const plusIcon = (stroke: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`;

/** One utterance for the whole widget, instead of a screen reader stepping through fragments. */
function describe(state: WidgetState): string {
  switch (state.kind) {
    case 'unavailable':
      return 'Finly. Open the app to see this month.';
    case 'locked':
      return `Finly, ${formatPeriodMonth(state.period)}. Locked.`;
    case 'glance': {
      const { glance, currency } = state;
      const spent = speakMinor(glance.spent, currency);
      const used =
        glance.percent === null
          ? 'Over budget'
          : `${glance.percent} percent of ${speakMinor(glance.budget, currency)} used`;
      const carried =
        glance.carried === null
          ? ''
          : ` ${carriedText(glance.carried.remaining, (value) => speakMinor(value, currency))}.`;
      return `Finly, ${formatPeriodMonth(state.period)}. Spent ${spent}. ${used}.${carried}`;
    }
  }
}
