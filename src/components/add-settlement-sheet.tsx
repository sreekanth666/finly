import { Typography } from 'heroui-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AccountSheet } from './account-sheet';
import { AmountInput } from './amount-input';
import { Button } from './button';
import { DateSheet } from './date-sheet';
import { Segmented } from './segmented';
import { PickerRow } from './settings-row';
import { Sheet, SheetBody } from './sheet';
import { TextField } from './text-field';

import type { AccountRow } from '@/db/schema';
import { EMPTY_ENTRY } from '@/domain/amount-entry';
import { entryToMinor, formatMinor, type Minor } from '@/domain/money';
import { formatDayLabel, startOfLocalDay } from '@/domain/period';
import { accountDetail } from '@/features/accounts/presentation';

type DayChoice = 'today' | 'yesterday' | 'other';

const MS_PER_DAY = 86_400_000;

/** The sheet's row for "no account", which keeps the choice optional. */
const NOT_RECORDED = { id: '', name: 'Not recorded' };

/** Midday, so the stored instant cannot drift across a day by a DST hour. */
const middayOf = (ms: number): number => startOfLocalDay(ms) + MS_PER_DAY / 2;

/** A date from the calendar may be one the first two segments already name. */
const dayChoiceOf = (ms: number, now: number = Date.now()): DayChoice => {
  const day = startOfLocalDay(ms);
  if (day === startOfLocalDay(now)) return 'today';
  if (day === startOfLocalDay(now - MS_PER_DAY)) return 'yesterday';
  return 'other';
};

/* The clock is a defaulted parameter, so rendering stays free of it. */
const instantFor = (
  choice: DayChoice,
  picked: number | null,
  now: number = Date.now(),
): number => {
  if (choice === 'other' && picked !== null) return picked;
  return middayOf(choice === 'yesterday' ? now - MS_PER_DAY : now);
};

/** An expense dated ahead can still be repaid today. */
const earliestDay = (spentAt: number, now: number = Date.now()): number =>
  startOfLocalDay(Math.min(spentAt, now));

const isOnOrAfter = (choice: DayChoice, minDay: number): boolean =>
  startOfLocalDay(instantFor(choice, null)) >= minDay;

export type SettlementDraft = {
  amountMinor: Minor;
  /** Epoch ms. */
  settledAt: number;
  accountId: string | null;
  note: string;
};

export type AddSettlementSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** What the expense was for, so the sheet can say what it is settling. */
  expenseTitle: string;
  /** When the expense happened. Money cannot come back before that day. */
  spentAt: number;
  /** What is still outstanding — a settlement may not exceed it (§5). */
  outstanding: Minor;
  accounts: readonly AccountRow[];
  isSubmitting?: boolean;
  /** Why the last write was refused. */
  errorMessage?: string | null;
  onAdd: (draft: SettlementDraft) => void;
};

type SettlementFormProps = Pick<
  AddSettlementSheetProps,
  'spentAt' | 'outstanding' | 'accounts' | 'isSubmitting' | 'errorMessage' | 'onAdd'
>;

/* The sheet's content, mounted at each open, so every field starts fresh —
   also after a save, which closes the sheet from the screen. */
function SettlementForm({
  spentAt,
  outstanding,
  accounts,
  isSubmitting = false,
  errorMessage = null,
  onAdd,
}: SettlementFormProps) {
  const [entry, setEntry] = useState(EMPTY_ENTRY);
  /*
   * §4.3's own worked example is a February recharge repaid in March, and
   * Today/Yesterday could not express it — the case the whole settlement
   * design exists for was the one case that could not be entered.
   */
  const [day, setDay] = useState<DayChoice>('today');
  const [picked, setPicked] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [isDateOpen, setIsDateOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const minDay = earliestDay(spentAt);

  const amountMinor = entryToMinor(entry);
  const exceeds = amountMinor > outstanding;
  const canAdd = amountMinor > 0 && !exceeds && !isSubmitting;

  const liveAccounts = accounts.filter((account) => !account.isArchived);
  const accountName =
    liveAccounts.find((account) => account.id === accountId)?.name ?? NOT_RECORDED.name;

  return (
    <>
      <SheetBody
        footer={
          <Button
            label={isSubmitting ? 'Saving…' : 'Add settlement'}
            isBusy={isSubmitting}
            isDisabled={!canAdd}
            /* The sheet does not close itself: the cap is enforced inside the
               write, so it is the write that decides whether this was accepted. */
            onPress={() =>
              onAdd({ amountMinor, settledAt: instantFor(day, picked), accountId, note })
            }
          />
        }>
        <View className="items-center gap-1">
          <Typography className="type-caption text-muted">Returned</Typography>
          <AmountInput value={entry} onChangeValue={setEntry} accessibilityLabel="Amount returned" />
          <Typography className="type-caption text-muted">
            {`of ${formatMinor(outstanding, { showFraction: outstanding % 100 !== 0 })} outstanding`}
          </Typography>
          {exceeds && (
            <Typography accessibilityRole="alert" className="type-caption text-center text-danger">
              More than is outstanding — a settlement can’t exceed the expense.
            </Typography>
          )}
        </View>

        <Segmented<DayChoice>
          accessibilityLabel="Date returned"
          options={[
            { id: 'today', label: 'Today' },
            ...(isOnOrAfter('yesterday', minDay)
              ? [{ id: 'yesterday' as const, label: 'Yesterday' }]
              : []),
            { id: 'other', label: picked === null ? 'Pick a date' : formatDayLabel(picked) },
          ]}
          selectedId={day}
          onSelect={(choice) => {
            /* "Pick a date" is only chosen once a date actually is. */
            if (choice === 'other') setIsDateOpen(true);
            else setDay(choice);
          }}
        />

        <PickerRow
          label="Where it landed"
          value={accountName}
          onPress={() => setIsAccountOpen(true)}
        />

        <TextField label="Note" placeholder="Flatmate’s half" value={note} onChangeText={setNote} />

        {errorMessage !== null && (
          <Typography accessibilityRole="alert" className="type-caption text-danger">
            {errorMessage}
          </Typography>
        )}
      </SheetBody>

      {/* Declared inside the content so they mount after this sheet, and are
          therefore drawn over it. */}
      <DateSheet
        isOpen={isDateOpen}
        onOpenChange={setIsDateOpen}
        value={instantFor(day, picked)}
        minDate={minDay}
        onSelect={(ms) => {
          const choice = dayChoiceOf(ms);
          setPicked(choice === 'other' ? ms : null);
          setDay(choice);
        }}
      />
      <AccountSheet
        isOpen={isAccountOpen}
        onOpenChange={setIsAccountOpen}
        title="Where it landed"
        accounts={[
          NOT_RECORDED,
          ...liveAccounts.map((account) => ({
            id: account.id,
            name: account.name,
            detail: accountDetail(account),
          })),
        ]}
        selectedId={accountId ?? NOT_RECORDED.id}
        onSelect={(id) => setAccountId(id === NOT_RECORDED.id ? null : id)}
      />
    </>
  );
}

/**
 * Records money coming back against an expense. A settlement is a linked record
 * rather than an edit (D1), so this never touches the original amount — it only
 * says how much of it came back.
 */
export function AddSettlementSheet({
  isOpen,
  onOpenChange,
  expenseTitle,
  ...form
}: AddSettlementSheetProps) {
  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Add settlement"
      subtitle={`Money coming back against ${expenseTitle}. The original expense stays as it is.`}
      size="88%"
      keyboardBehavior="extend"
      hasOwnBody>
      <SettlementForm {...form} />
    </Sheet>
  );
}
