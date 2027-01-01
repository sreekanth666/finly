import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AccountSheet } from './account-sheet';
import { AmountInput } from './amount-input';
import { Button } from './button';
import { DateSheet } from './date-sheet';
import { Segmented } from './segmented';
import { PickerRow } from './settings-row';
import { Sheet } from './sheet';
import { TextField } from './text-field';

import type { AccountRow } from '@/db/schema';
import { EMPTY_ENTRY } from '@/domain/amount-entry';
import { entryToMinor, formatMinor, minorToEntry, type Minor } from '@/domain/money';
import { formatDayLabel, formatPeriodMonth, periodOf, startOfLocalDay } from '@/domain/period';
import { accountDetail } from '@/features/accounts/presentation';

type DayChoice = 'today' | 'yesterday' | 'other';

const DAY_OPTIONS = [
  { id: 'today' as const, label: 'Today' },
  { id: 'yesterday' as const, label: 'Yesterday' },
  { id: 'other' as const, label: 'Pick a date' },
];

const MS_PER_DAY = 86_400_000;

/** Midday, so the stored instant cannot drift across a day by a DST hour. */
const middayOf = (ms: number): number => startOfLocalDay(ms) + MS_PER_DAY / 2;

/*
 * Today is the moment itself, not midday: a card anchored this afternoon counts
 * from that instant (D20), and a payment made after it but stamped at noon would
 * fall before the anchor and never be subtracted. An earlier day is midday, as
 * elsewhere, since only its date is known.
 */
const instantFor = (choice: DayChoice, now: number): number =>
  choice === 'today' ? now : middayOf(now - MS_PER_DAY);

/* The clock is a defaulted parameter, so rendering stays free of it. */
const calendarValue = (choice: DayChoice, paidAt: number, now: number = Date.now()): number =>
  choice === 'today' ? now : paidAt;

/** The row that leaves "paid from" unanswered; no account has an empty id. */
const NOT_SET = { id: '', name: 'Not set' };

export type CardPaymentDraft = {
  amountMinor: Minor;
  /** Epoch ms. */
  paidAt: number;
  fromAccountId: string | null;
  note: string;
};

export type RecordCardPaymentSheetProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  cardId: string;
  cardName: string;
  /** What the card owes, when it is tracked — offered as a one-tap amount. */
  owedMinor: Minor | null;
  accounts: readonly AccountRow[];
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onRecord: (draft: CardPaymentDraft) => void;
};

type FormProps = {
  cardName: string;
  owedMinor: Minor | null;
  entry: string;
  onEntry: (entry: string) => void;
  day: DayChoice;
  paidAt: number;
  onDay: (day: DayChoice) => void;
  fromName: string | null;
  onPickAccount: () => void;
  hasAccounts: boolean;
  note: string;
  onNote: (note: string) => void;
  errorMessage: string | null;
};

function PaymentFields({
  cardName,
  owedMinor,
  entry,
  onEntry,
  day,
  paidAt,
  onDay,
  fromName,
  onPickAccount,
  hasAccounts,
  note,
  onNote,
  errorMessage,
}: FormProps) {
  return (
    <>
      <Typography className="type-body-sm text-muted">
        {`Money paid toward ${cardName}. It lowers what the card owes and is not counted as spending — the purchases already were.`}
      </Typography>

      <View className="items-center gap-1">
        <Typography className="type-caption text-muted">Paid</Typography>
        <AmountInput value={entry} onChangeValue={onEntry} accessibilityLabel="Amount paid" />
        {owedMinor !== null && owedMinor > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => onEntry(minorToEntry(owedMinor))}
            className="min-h-12 justify-center active:opacity-60">
            <Typography className="type-button text-link">
              {`Pay the full ${formatMinor(owedMinor)} owed`}
            </Typography>
          </Pressable>
        )}
      </View>

      <Segmented
        options={DAY_OPTIONS}
        selectedId={day}
        onSelect={onDay}
        accessibilityLabel="Date"
      />
      {day === 'other' && (
        <Typography className="type-caption px-1 text-muted">{formatDayLabel(paidAt)}</Typography>
      )}

      {hasAccounts && (
        <PickerRow label="Paid from" value={fromName ?? NOT_SET.name} onPress={onPickAccount} />
      )}

      <TextField
        label="Note"
        placeholder={`${formatPeriodMonth(periodOf(paidAt))} statement`}
        value={note}
        onChangeText={onNote}
      />

      {errorMessage !== null && (
        <Typography accessibilityRole="alert" className="type-caption text-danger">
          {errorMessage}
        </Typography>
      )}
    </>
  );
}

/**
 * Records paying a card's bill (D20). Not an expense: the purchases it pays for
 * were counted when they happened, so this only lowers what the card owes.
 */
export function RecordCardPaymentSheet({
  isOpen,
  onOpenChange,
  cardId,
  cardName,
  owedMinor,
  accounts,
  isSubmitting = false,
  errorMessage = null,
  onRecord,
}: RecordCardPaymentSheetProps) {
  const [entry, setEntry] = useState(EMPTY_ENTRY);
  const [day, setDay] = useState<DayChoice>('today');
  const [paidAt, setPaidAt] = useState(() => Date.now());
  const [isDateOpen, setIsDateOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [fromAccountId, setFromAccountId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const amountMinor = entryToMinor(entry);
  const canRecord = amountMinor > 0 && !isSubmitting;

  /* The card cannot pay itself; every other live account might have. */
  const fromOptions = accounts
    .filter((account) => !account.isArchived && account.id !== cardId)
    .map((account) => ({ id: account.id, name: account.name, detail: accountDetail(account) }));

  const reset = () => {
    setEntry(EMPTY_ENTRY);
    /* No clock here: this runs while rendering, and "Today" is resolved when
       the payment is saved, so the stored instant has nothing to go stale. */
    setDay('today');
    setIsDateOpen(false);
    setIsAccountOpen(false);
    setFromAccountId(null);
    setNote('');
  };

  const chooseDay = (choice: DayChoice) => {
    if (choice === 'other') {
      /* The date stays as it is until one is picked. */
      setIsDateOpen(true);
      return;
    }
    setDay(choice);
    setPaidAt(instantFor(choice, Date.now()));
  };

  /*
   * Fresh on every open. A successful save closes the sheet from the screen,
   * so resetting on dismissal alone would leave the last amount sitting there,
   * one tap from a duplicate. Not on close, so nothing blanks while it slides away.
   */
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) reset();
  }

  return (
    <>
      <Sheet
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        title="Record payment"
        size="88%"
        keyboardBehavior="extend"
        footer={
          <Button
            label={isSubmitting ? 'Saving…' : 'Record payment'}
            isDisabled={!canRecord}
            /* "Today" is the moment of saving, not of opening: the card may
               have been anchored in between, and a payment stamped before
               its anchor is never subtracted (D20). */
            onPress={() =>
              onRecord({
                amountMinor,
                paidAt: day === 'today' ? Date.now() : paidAt,
                fromAccountId,
                note,
              })
            }
          />
        }>
        <PaymentFields
          cardName={cardName}
          owedMinor={owedMinor}
          entry={entry}
          onEntry={setEntry}
          day={day}
          paidAt={calendarValue(day, paidAt)}
          onDay={chooseDay}
          fromName={fromOptions.find((option) => option.id === fromAccountId)?.name ?? null}
          onPickAccount={() => setIsAccountOpen(true)}
          hasAccounts={fromOptions.length > 0}
          note={note}
          onNote={setNote}
          errorMessage={errorMessage}
        />
      </Sheet>

      {/* After the sheet they sit over, which is what puts them on top. */}
      <DateSheet
        isOpen={isDateOpen}
        onOpenChange={setIsDateOpen}
        /* "Today" may follow a reset that left an earlier pick in `paidAt`. */
        value={calendarValue(day, paidAt)}
        onSelect={(picked) => {
          const now = Date.now();
          const isToday = startOfLocalDay(picked) === startOfLocalDay(now);
          setDay(isToday ? 'today' : 'other');
          setPaidAt(isToday ? now : middayOf(picked));
        }}
      />
      <AccountSheet
        isOpen={isAccountOpen}
        onOpenChange={setIsAccountOpen}
        accounts={[NOT_SET, ...fromOptions]}
        selectedId={fromAccountId ?? NOT_SET.id}
        onSelect={(id) => setFromAccountId(id === NOT_SET.id ? null : id)}
      />
    </>
  );
}
