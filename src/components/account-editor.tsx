import { Typography } from 'heroui-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './button';
import { ChipWrap } from './chip';
import { FormScreen } from './form-screen';
import { Icon } from './icon';
import { TextField } from './text-field';
import { Check } from '@/components/icons';

import type { AccountType } from '@/db/schema';
import {
  ACCOUNT_COLOR_TOKENS,
  ACCOUNT_SWATCHES,
  ACCOUNT_TYPE_OPTIONS,
  type AccountColorToken,
} from '@/features/accounts/presentation';
import { formatMinor, rupees } from '@/domain/money';

export type AccountDraft = {
  name: string;
  type: AccountType;
  issuer: string;
  last4: string;
  creditLimit: string;
  statementDay: string;
  paymentDueDay: string;
  colorToken: AccountColorToken;
};

const EMPTY_DRAFT: AccountDraft = {
  name: '',
  type: 'credit_card',
  issuer: '',
  last4: '',
  creditLimit: '',
  statementDay: '',
  paymentDueDay: '',
  colorToken: 'accent',
};

/** Spelled out per token so the CSS compiler sees each one. */
const SWATCH_FILL: Record<AccountColorToken, string> = {
  accent: 'bg-swatch-accent',
  warning: 'bg-swatch-warning',
  iris: 'bg-swatch-iris',
  income: 'bg-swatch-income',
  danger: 'bg-swatch-danger',
};

const isValidDay = (value: string) => {
  if (value.length === 0) return true;
  const day = Number(value);

  return Number.isInteger(day) && day >= 1 && day <= 31;
};

export type AccountEditorProps = {
  title: string;
  initial?: Partial<AccountDraft>;
  submitLabel: string;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onSubmit: (draft: AccountDraft) => void;
  onClose: () => void;
};

/**
 * One editor, two routes — the same split as ExpenseForm serving add and edit.
 *
 * Credit limit and statement day appear only for a credit card, mirroring the
 * CHECK constraints in §5: the table requires a limit for cards and has no use
 * for one anywhere else.
 */
export function AccountEditor({
  title,
  initial,
  submitLabel,
  isSubmitting = false,
  errorMessage = null,
  onSubmit,
  onClose,
}: AccountEditorProps) {
  const [draft, setDraft] = useState<AccountDraft>({ ...EMPTY_DRAFT, ...initial });

  const set = <K extends keyof AccountDraft>(key: K, value: AccountDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const setDay = (key: 'statementDay' | 'paymentDueDay', value: string) =>
    set(key, value.replace(/\D/g, '').slice(0, 2));

  const isCard = draft.type === 'credit_card';
  /* Also shown when already filled in, so what an account holds stays editable
     and an error is never on a field that is out of sight. */
  const showBank =
    isCard || draft.type === 'bank' || draft.issuer.length > 0 || draft.last4.length > 0;
  const last4Valid = draft.last4.length === 0 || draft.last4.length === 4;
  /* Days are only saved for a card, so only a card's can block saving. */
  const statementDayValid = !isCard || isValidDay(draft.statementDay);
  const dueDayValid = !isCard || isValidDay(draft.paymentDueDay);
  /* A card must carry a limit — §5 has a CHECK for it, and refusing here beats
     surfacing SQLITE_CONSTRAINT after the user hits Save. */
  const limitValid = !isCard || Number(draft.creditLimit.replace(/[^\d.]/g, '')) > 0;
  const canSave =
    draft.name.trim().length > 0 &&
    last4Valid &&
    statementDayValid &&
    dueDayValid &&
    limitValid &&
    !isSubmitting;

  return (
    <FormScreen
      title={title}
      onClose={onClose}
      contentContainerClassName="gap-4 px-5 pt-2 pb-6"
      footer={
        <>
          {errorMessage !== null && (
            <Typography accessibilityRole="alert" className="type-body-sm text-danger">
              {errorMessage}
            </Typography>
          )}
          <Button
            label={isSubmitting ? 'Saving…' : submitLabel}
            isDisabled={!canSave}
            onPress={() => onSubmit(draft)}
          />
        </>
      }>
      <ChipWrap
        accessibilityLabel="Type"
        options={ACCOUNT_TYPE_OPTIONS}
        selectedId={draft.type}
        onSelect={(type) => set('type', type)}
        size="lg"
        columns={2}
      />

      <TextField
        label="Name"
        placeholder="HDFC Millennia"
        value={draft.name}
        onChangeText={(value) => set('name', value)}
      />

      {showBank && (
        <View className="gap-1.5">
          {/* Bottom-aligned so the inputs stay level if one label wraps. */}
          <View className="flex-row items-end gap-2.5">
            <TextField
              containerClassName="flex-[3]"
              label="Bank"
              placeholder="HDFC Bank"
              value={draft.issuer}
              onChangeText={(value) => set('issuer', value)}
            />
            <TextField
              containerClassName="flex-[2]"
              label="Last 4 digits"
              placeholder="4821"
              value={draft.last4}
              onChangeText={(value) => set('last4', value.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>
          {!last4Valid && (
            <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
              Enter all four digits, or leave it blank.
            </Typography>
          )}
        </View>
      )}

      {isCard && (
        <>
          <TextField
            label="Credit limit"
            placeholder={formatMinor(rupees(40000), { showFraction: false })}
            value={draft.creditLimit}
            onChangeText={(value) => set('creditLimit', value.replace(/[^\d.]/g, ''))}
            keyboardType="decimal-pad"
          />

          <View className="gap-2">
            <View className="flex-row items-end gap-2.5">
              <TextField
                containerClassName="flex-1"
                label="Statement day"
                placeholder="18"
                value={draft.statementDay}
                onChangeText={(value) => setDay('statementDay', value)}
                keyboardType="number-pad"
                maxLength={2}
              />
              <TextField
                containerClassName="flex-1"
                label="Payment due day"
                placeholder="5"
                value={draft.paymentDueDay}
                onChangeText={(value) => setDay('paymentDueDay', value)}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
            {statementDayValid && dueDayValid ? (
              <Typography className="type-caption px-1 text-muted">
                Both are printed on your card statement.
              </Typography>
            ) : (
              <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
                {statementDayValid
                  ? 'A payment due day is between 1 and 31.'
                  : 'A statement day is between 1 and 31.'}
              </Typography>
            )}
          </View>
        </>
      )}

      <View className="gap-1.5">
        <Typography type="body" weight="semibold" className="pl-1">
          Colour
        </Typography>
        {/* Shrinks to fit five across a 320 screen. */}
        <View className="flex-row gap-2.5">
          {ACCOUNT_COLOR_TOKENS.map((token) => {
            const isSelected = draft.colorToken === token;

            return (
              <Pressable
                key={token}
                accessibilityRole="button"
                accessibilityLabel={ACCOUNT_SWATCHES[token].label}
                accessibilityState={{ selected: isSelected }}
                onPress={() => set('colorToken', token)}
                className={`aspect-square max-w-[52px] flex-1 items-center justify-center rounded-full active:opacity-60 ${SWATCH_FILL[token]}`}>
                {isSelected && (
                  <Icon icon={Check} color="accent-foreground" size={24} strokeWidth={2.8} />
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
    </FormScreen>
  );
}
