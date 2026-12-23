import { InsightsBar, InsightsCard } from './insights-card';
import { money } from './insights-copy';

import { ratio, speakMinor, sumMinor } from '@/domain/money';
import type { AccountSpend } from '@/features/insights/hooks';

/** How the month's spending, in and outside the budget, was paid. */
export function InsightsPaidFrom({ accounts }: { accounts: readonly AccountSpend[] }) {
  /* "No account" on its own answers nothing. */
  if (accounts.every((account) => account.id === null)) return null;
  const total = sumMinor(accounts.map((account) => account.amountMinor));

  return (
    <InsightsCard title="Paid from">
      {accounts.map((account) => {
        const name = account.name ?? 'No account';
        const share = ratio(account.amountMinor, total);
        return (
          <InsightsBar
            key={account.id ?? 'none'}
            name={name}
            value={money(account.amountMinor)}
            share={share}
            label={`${name}, ${speakMinor(account.amountMinor)}, ${Math.round(share * 100)} percent of spending`}
          />
        );
      })}
    </InsightsCard>
  );
}
