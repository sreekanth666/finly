import { router, useFocusEffect } from 'expo-router';
import { Typography } from 'heroui-native';
import { ArrowRight, FileSpreadsheet, Wallet } from '@/components/icons';
import { useCallback, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { AmountInput } from '@/components/amount-input';
import { Button } from '@/components/button';
import { FormScreen } from '@/components/form-screen';
import { CurrencyPicker } from '@/components/currency-picker';
import { Icon } from '@/components/icon';
import { StepIndicator } from '@/components/step-indicator';
import { TextField } from '@/components/text-field';
import { createAccount } from '@/db/repositories/accounts';
import { setDefaultMonthlyBudget } from '@/db/repositories/budgets';
import {
  getCurrency,
  setCurrency,
  setFlag,
  setProfileName,
} from '@/db/repositories/settings';
import { useAction, useSubmitOnce } from '@/db/use-action';
import { useDbQuery } from '@/db/live';
import { useNavigateOnce } from '@/features/navigation/hooks';
import {
  entryToMinor,
  minorToEntry,
  rupees,
  setActiveCurrency,
  type Currency,
} from '@/domain/money';

const STEPS = ['You', 'Currency', 'Budget', 'Account'];

/**
 * First run.
 *
 * §5 seeds categories and a default budget but deliberately no accounts — "the
 * user adds their own, prompted once". This is that prompt, and without it card
 * utilisation, one of the four reasons §1 gives for the app existing, was
 * unreachable unless the user went looking for it in Settings.
 *
 * Every step is skippable. Nothing here is information the app cannot work
 * without, and a wall between someone and their first expense is a worse
 * outcome than an unset budget.
 *
 * The name goes first because it is the only step that changes how the app
 * speaks rather than what it calculates, and asking it after the money
 * questions would read as an afterthought.
 */
export default function OnboardingScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const [step, setStep] = useState(0);

  const stored = useDbQuery('onboarding:currency', ['settings'], (database) =>
    getCurrency(database),
  );
  const [currency, setCurrencyChoice] = useState<Currency | null>(null);
  const active = currency ?? stored.data ?? null;

  const [name, setName] = useState('');
  const [entry, setEntry] = useState(minorToEntry(rupees(5000)));
  const [accountName, setAccountName] = useState('');

  const finish = useAction(
    (profileName: string, chosen: Currency | null, budgetEntry: string, cardName: string) => {
      /* Skipped is a real answer, and the repository turns an empty string into
         a deleted key rather than a name that is blank. */
      setProfileName(profileName);

      if (chosen !== null) {
        setCurrency(chosen);
        setActiveCurrency(chosen);
      }

      const budget = entryToMinor(budgetEntry);
      if (budget > 0) setDefaultMonthlyBudget(budget);

      /* Named `account` rather than `name`, which now belongs to the profile
         step and would be shadowed here. */
      const account = cardName.trim();
      if (account.length > 0) {
        /* A bank account, not a card: a card needs a credit limit, and asking
           for one here would turn a two-tap step into a form. */
        createAccount({ name: account, type: 'bank', colorToken: 'accent' }, undefined);
      }

      setFlag('onboarding_done', true);
    },
  );

  /* Both buttons below end the flow, and one latch covers the pair: Skip
     immediately followed by Finish is the same accidental double press as two
     taps on either. Skip used to have no guard at all. */
  const { submit: complete } = useSubmitOnce(async () => {
    const outcome = await finish.run(name, currency, entry, accountName);
    if (!outcome.ok) return false;
    /* Replaced rather than pushed: onboarding is the root of the stack, and
       nobody should be able to swipe back into a flow they have finished. */
    router.replace('/');
    return true;
  });

  /* The importer budgets every month it fills with whatever budget is saved at
     the time, and this flow saves nothing until Finish. A detour taken now
     would budget each imported month at the ₹5,000 seed rather than the figure
     chosen a step ago, so that figure is saved first. Finish writes it again. */
  const saveBudget = useAction(setDefaultMonthlyBudget);

  const openImporter = async () => {
    const budget = entryToMinor(entry);
    if (budget > 0) {
      const outcome = await saveBudget.run(budget);
      if (!outcome.ok) return;
    }
    navigate('/settings/import');
  };

  /* Back goes back a step, not out of the flow and everything typed in it. Only
     while focused, so the importer pushed on top keeps its own back. */
  useFocusEffect(
    useCallback(() => {
      if (step === 0) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setStep((current) => current - 1);
        return true;
      });
      return () => subscription.remove();
    }, [step]),
  );

  const isLastStep = step === STEPS.length - 1;

  return (
    <FormScreen
      /* No back arrow and no title: this flow has headings and a step
         indicator of its own, and nowhere to go back to. */
      header={
        <View className="px-5 pt-4">
          <StepIndicator steps={STEPS} current={step} />
        </View>
      }
      contentContainerClassName="gap-4 px-5 pb-6 pt-5"
      footer={
        <>
          {finish.errorMessage !== null && (
            <Typography accessibilityRole="alert" className="type-caption text-danger">
              {finish.errorMessage}
            </Typography>
          )}

          {saveBudget.errorMessage !== null && (
            <Typography accessibilityRole="alert" className="type-caption text-danger">
              {saveBudget.errorMessage}
            </Typography>
          )}

          {/* Side by side so both stay clear of the keyboard on a short phone;
              the row stretches them to one height. */}
          <View className="flex-row gap-3">
            <Button
              className="flex-1"
              tone="secondary"
              label={isLastStep ? 'Skip' : 'Skip for now'}
              isDisabled={finish.isPending}
              onPress={() => void complete()}
            />
            <Button
              className="flex-1"
              label={isLastStep ? 'Finish' : 'Next'}
              icon={isLastStep ? undefined : ArrowRight}
              iconPosition="end"
              isDisabled={finish.isPending}
              onPress={() => {
                if (!isLastStep) setStep((current) => current + 1);
                else void complete();
              }}
            />
          </View>
        </>
      }>
      {step === 0 && (
        <>
          <View className="gap-2 rounded-[28px] bg-hero px-[22px] py-6">
            <Typography accessibilityRole="header" className="type-title-tab text-hero-foreground">
              Welcome to Finly
            </Typography>
            <Typography className="type-field text-hero-muted">
              Four quick things. You can change all of them later.
            </Typography>
          </View>
          <Question
            title="What should we call you?"
            hint="Only ever stored on this phone, and only used to say hello. Leave it blank if you would rather not."
          />
          <NameField value={name} onChangeText={setName} />
        </>
      )}

      {step === 1 && (
        <>
          <Question title="Which currency do you spend in?" />
          {active !== null && (
            <CurrencyPicker
              selected={active.code}
              onSelect={(next) => {
                setCurrencyChoice(next);
                /* Applied straight away so the budget step, which is the very
                   next screen, is already written in the right symbol. */
                setActiveCurrency(next);
              }}
            />
          )}
        </>
      )}

      {step === 2 && (
        <>
          <Question title="How much do you want to spend a month?" />
          <View className="items-center rounded-[28px] bg-surface px-5 py-7">
            <AmountInput
              value={entry}
              onChangeValue={setEntry}
              accessibilityLabel="Monthly budget"
              autoFocus
            />
          </View>
          <Typography className="type-body px-1 text-muted">
            If you go over, the extra comes off the next month’s budget. Money left over does not
            carry. You can change both the budget and this in Settings.
          </Typography>
        </>
      )}

      {step === 3 && (
        <>
          <Question
            title="What do you usually pay from?"
            hint="Add your credit cards under Accounts afterwards — with a limit and a statement day, Finly can show what each one is carrying this cycle."
          />
          <View className="min-h-[60px] flex-row items-center gap-3 rounded-[20px] bg-surface px-[18px] py-2">
            <Icon icon={Wallet} color="link" size={20} />
            <View className="flex-1">
              <Typography className="type-caption text-muted">Paid from</Typography>
              <Typography type="body" weight="semibold" numberOfLines={2}>
                {accountName.trim().length > 0 ? accountName : 'No account yet'}
              </Typography>
            </View>
          </View>
          <AccountNameField value={accountName} onChangeText={setAccountName} />

          {/* A detour, not an exit. Pushed with onboarding left underneath, so
              closing the importer comes back to this step with the currency,
              budget and name already entered still filled in — and the flow
              is still finished by Skip or Finish, once, below. The importer
              creates any account named in the file itself, so it does not
              need this step to have been completed first. */}
          <Button
            tone="text"
            size="sm"
            className="self-start"
            icon={FileSpreadsheet}
            label="I have a spreadsheet to import"
            onPress={() => void openImporter()}
          />
        </>
      )}
    </FormScreen>
  );
}

/** A step's question, and what is worth knowing before answering it. */
function Question({ title, hint }: { title: string; hint?: string }) {
  return (
    <View className="gap-1.5 px-1">
      <Typography accessibilityRole="header" className="type-headline">
        {title}
      </Typography>
      {hint !== undefined && <Typography className="type-body text-muted">{hint}</Typography>}
    </View>
  );
}

/** Split out so the keyboard-aware input doesn't re-render the whole flow. */
function NameField({
  value,
  onChangeText,
}: {
  value: string;
  onChangeText: (next: string) => void;
}) {
  return (
    <TextField
      placeholder="Your name"
      value={value}
      onChangeText={onChangeText}
      autoCapitalize="words"
      autoComplete="name"
      accessibilityLabel="Your name"
    />
  );
}

/** Split out so the keyboard-aware input doesn't re-render the whole flow. */
function AccountNameField({
  value,
  onChangeText,
}: {
  value: string;
  onChangeText: (next: string) => void;
}) {
  return (
    <TextField
      placeholder="HDFC Millennia, Cash, …"
      value={value}
      onChangeText={onChangeText}
      autoCapitalize="words"
      accessibilityLabel="Account name"
    />
  );
}
