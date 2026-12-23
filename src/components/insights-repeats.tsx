import { InsightsCard, InsightsRow } from './insights-card';
import { money, repeatDetail } from './insights-copy';

import { speakMinor } from '@/domain/money';
import type { InsightsMore } from '@/features/insights/hooks';

const SHOWN = 5;

/** Bills that have come round before, soonest first. */
export function InsightsRepeats({ repeats }: { repeats: InsightsMore['repeats'] }) {
  if (repeats.length === 0) return null;

  return (
    <InsightsCard title="Likely to repeat">
      {repeats.slice(0, SHOWN).map((repeat, index) => {
        const detail = repeatDetail(repeat.cadence, repeat.nextPeriod);
        return (
          <InsightsRow
            key={repeat.item}
            name={repeat.item}
            detail={detail}
            value={money(repeat.typicalMinor)}
            ruled={index > 0}
            label={`${repeat.item}, about ${speakMinor(repeat.typicalMinor)}. ${detail}`}
          />
        );
      })}
    </InsightsCard>
  );
}
