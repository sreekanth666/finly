import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { Check, ChevronRight, CircleCheck, FileSpreadsheet, TriangleAlert, X } from '@/components/icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Amount } from '@/components/amount';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { StateMessage } from '@/components/empty-state';
import { GroupCard } from '@/components/group-card';
import { Icon } from '@/components/icon';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { SettingsHeading } from '@/components/settings-screen';
import { ToggleRow } from '@/components/toggle';
import { StepIndicator } from '@/components/step-indicator';
import { formatDateLong } from '@/domain/period';
import { plural } from '@/domain/plural';
import { useAction } from '@/db/use-action';
import { pickCsvFile, type PickedFile } from '@/features/data-transfer/files';
import { planImport, runImport } from '@/features/data-transfer/import';
import {
  buildRows,
  DATE_ORDER_LABELS,
  inferDateOrder,
  type DateOrder,
  guessMapping,
  IMPORT_FIELD_LABELS,
  IMPORT_FIELDS,
  isMappingComplete,
  parseCsv,
  REQUIRED_FIELDS,
  summarise,
  type ColumnMapping,
  type ImportField,
  type ImportRow,
} from '@/domain/csv';

const STEPS = ['Choose a file', 'Map columns', 'Preview', 'Done'];

const PREVIEW_LIMIT = 6;

function PreviewRow({ row }: { row: ImportRow }) {
  const hasIssues = row.issues.length > 0;

  return (
    <View className="min-h-16 justify-center gap-0.5 py-2">
      <View className="flex-row items-center gap-2">
        <Icon
          icon={hasIssues ? TriangleAlert : CircleCheck}
          color={hasIssues ? 'danger' : 'link'}
          size={18}
        />
        <Typography type="body" className="flex-1" numberOfLines={1}>
          {row.item.length > 0 ? row.item : '—'}
        </Typography>
        {row.amount === null ? (
          <Typography type="body" className="shrink text-danger" numberOfLines={1}>
            {row.rawAmount.length > 0 ? row.rawAmount : '—'}
          </Typography>
        ) : (
          <Amount value={row.amount} />
        )}
      </View>

      <Typography className="type-caption text-muted" numberOfLines={1}>
        {[row.date, row.account, row.category, row.note].filter(Boolean).join(' · ') || '—'}
      </Typography>

      {row.issues.map((issue) => (
        <Typography key={issue} className="type-caption text-danger">
          {issue}
        </Typography>
      ))}
    </View>
  );
}

export default function ImportScreen() {
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [dateOrder, setDateOrder] = useState<DateOrder>('dmy');
  const [orderConfident, setOrderConfident] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [pickError, setPickError] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof runImport>> | null>(null);

  const importAction = useAction(runImport);

  const table = useMemo(() => (file ? parseCsv(file.content) : null), [file]);
  const rows = useMemo(
    () => (table && mapping ? buildRows(table, mapping, dateOrder) : []),
    [table, mapping, dateOrder]
  );
  const summary = useMemo(() => summarise(rows), [rows]);
  const plan = useMemo(() => (rows.length > 0 ? planImport(rows) : null), [rows]);

  const choose = async () => {
    setPickError(null);
    try {
      const picked = await pickCsvFile();
      if (picked === null) return;

      const parsed = parseCsv(picked.content);
      if (parsed.headers.length === 0) {
        setPickError('That file has no column names in its first row.');
        return;
      }

      const guessed = guessMapping(parsed.headers);
      setFile(picked);
      /* The guess is a starting point, not a decision — step 2 shows it. */
      setMapping(guessed);

      /* Infer the date order from the file, and remember whether the file could
         actually settle it — an unconfident guess has to be shown, not applied
         silently. */
      const dates =
        guessed.date === null ? [] : parsed.rows.map((row) => row[guessed.date!] ?? '');
      const inferred = inferDateOrder(dates);
      setDateOrder(inferred.order);
      setOrderConfident(inferred.confident);

      setStep(1);
    } catch (cause) {
      setPickError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const assign = (field: ImportField, column: number | null) =>
    setMapping((current) => {
      if (!current) return current;

      const next = { ...current, [field]: column };

      /* One column can only mean one thing, so taking it releases it elsewhere. */
      if (column !== null) {
        for (const other of IMPORT_FIELDS) {
          if (other !== field && next[other] === column) next[other] = null;
        }
      }

      return next;
    });

  /** The first readable date, spelled out the way the chosen order reads it. */
  const firstDatePreview = useMemo(() => {
    const row = rows.find((candidate) => candidate.occurredAt !== null);
    if (row === undefined) return null;
    return `“${row.date}” will be read as ${formatDateLong(row.occurredAt!)}`;
  }, [rows]);

  const canContinue =
    step === 0
      ? file !== null
      : step === 1
        ? mapping !== null && isMappingComplete(mapping)
        : step === 2 && summary.ready > 0;

  const runTheImport = async () => {
    const outcome = await importAction.run(rows, { skipDuplicates });
    if (!outcome.ok) return;
    setResult(outcome.value);
    setStep(3);
  };

  /**
   * Reached by a push from Settings, but also straight from onboarding, where
   * there is nothing underneath to pop back to — GO_BACK there is unhandled and
   * throws. Falling back to the tabs rather than guarding at each call site,
   * because a deep link lands this screen at the root of the stack too.
   */
  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <View className="gap-3 px-5 pb-3">
        <ScreenHeader
          title="Import a spreadsheet"
          onBack={close}
          backIcon={X}
          backLabel="Close"
        />
        <StepIndicator steps={STEPS} current={step} />
      </View>

      {/* Keyed by step, so each one starts at its top. */}
      <ScrollView
        key={step}
        className="flex-1"
        contentContainerClassName="gap-3.5 px-5 pb-6"
        showsVerticalScrollIndicator={false}>
        {/* ---- 1. Choose a file ---------------------------------------- */}
        {step === 0 && (
          <View className="gap-3.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose a CSV file"
              onPress={choose}
              className="min-h-16 flex-row items-center gap-3 rounded-3xl bg-surface px-5 py-3 active:opacity-60">
              <Icon icon={FileSpreadsheet} color="link" size={22} />
              <View className="flex-1">
                <Typography type="body" weight="semibold" numberOfLines={2}>
                  {file === null ? 'Pick a CSV file' : file.name}
                </Typography>
                <Typography className="type-caption text-muted">
                  Exported from your spreadsheet or bank
                </Typography>
              </View>
              <Icon icon={ChevronRight} color="muted" size={18} />
            </Pressable>

            {pickError !== null && (
              <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
                {pickError}
              </Typography>
            )}

            <Typography className="type-caption px-1 text-muted">
              The first row is read as column names. Nothing is written until you have seen what
              will be imported.
            </Typography>
          </View>
        )}

        {/* ---- 2. Map columns ------------------------------------------ */}
        {step === 1 && table && mapping && (
          <View className="gap-3.5">
            <SettingsHeading
              label="Which column is which"
              trailing={plural(table.headers.length, 'column', 'columns')}
            />

            {IMPORT_FIELDS.map((field) => (
              <View key={field} className="gap-2">
                <View className="flex-row items-center gap-2 px-1">
                  <Typography type="body" weight="semibold">
                    {IMPORT_FIELD_LABELS[field]}
                  </Typography>
                  {REQUIRED_FIELDS.includes(field) && (
                    <Typography className="type-caption text-muted">required</Typography>
                  )}
                </View>

                <View className="flex-row flex-wrap gap-2">
                  <Chip
                    compact
                    label="Ignore"
                    selected={mapping[field] === null}
                    onPress={() => assign(field, null)}
                  />

                  {table.headers.map((header, column) => (
                    <Chip
                      compact
                      key={header + column}
                      label={header}
                      className="max-w-full"
                      selected={mapping[field] === column}
                      onPress={() => assign(field, column)}
                    />
                  ))}
                </View>
              </View>
            ))}

            <View className="gap-2 border-t border-border pt-3.5">
              <View className="flex-row items-center gap-2 px-1">
                <Typography type="body" weight="semibold">
                  Date format
                </Typography>
                {!orderConfident && (
                  <Typography className="type-caption text-warning">please check</Typography>
                )}
              </View>

              <View className="flex-row flex-wrap gap-2">
                {(Object.keys(DATE_ORDER_LABELS) as DateOrder[]).map((order) => (
                  <Chip
                    compact
                    key={order}
                    label={DATE_ORDER_LABELS[order]}
                    selected={dateOrder === order}
                    onPress={() => setDateOrder(order)}
                  />
                ))}
              </View>

              {/* Reading 03/04 the wrong way round files every row in the wrong
                  month, silently. Showing the first date as it will actually be
                  read is the only way the user can catch that. */}
              {firstDatePreview !== null && (
                <Typography className="type-caption px-1 text-muted">{firstDatePreview}</Typography>
              )}
              {!orderConfident && (
                <Typography className="type-caption px-1 text-warning">
                  Every date in this file could be read either way round. Check the example above
                  before continuing.
                </Typography>
              )}
            </View>

            {!isMappingComplete(mapping) && (
              <Typography className="type-caption px-1 text-danger">
                Date, Item and Amount all need a column — an expense can’t exist without them.
              </Typography>
            )}
          </View>
        )}

        {/* ---- 3. Preview ---------------------------------------------- */}
        {step === 2 && (
          <View className="gap-3.5">
            <SettingsHeading label="What will be created" trailing={plural(summary.total, 'row', 'rows')} />

            <View className="flex-row gap-3">
              <View className="flex-1 rounded-3xl bg-surface px-5 py-4">
                <Typography className="type-caption text-muted">Ready</Typography>
                <Typography className="type-total text-success">{String(summary.ready)}</Typography>
              </View>
              <View className="flex-1 rounded-3xl bg-surface px-5 py-4">
                <Typography className="type-caption text-muted">Skipped</Typography>
                <Typography
                  className={`type-total ${summary.blocked > 0 ? 'text-danger' : 'text-muted'}`}>
                  {String(summary.blocked)}
                </Typography>
              </View>
            </View>

            {rows.length > 0 && (
              <GroupCard>
                {rows.slice(0, PREVIEW_LIMIT).map((row) => (
                  <PreviewRow key={row.index} row={row} />
                ))}
              </GroupCard>
            )}

            {rows.length > PREVIEW_LIMIT && (
              <Typography className="type-caption px-1 text-muted">
                {`and ${plural(rows.length - PREVIEW_LIMIT, 'more row', 'more rows')}`}
              </Typography>
            )}

            {plan !== null && (plan.newAccounts.length > 0 || plan.newCategories.length > 0) && (
              <View className="gap-1 rounded-3xl bg-surface px-5 py-4">
                <Typography type="body" weight="semibold">
                  Will also be created
                </Typography>
                {plan.newAccounts.length > 0 && (
                  <Typography className="type-caption text-muted">
                    {`${plan.newAccounts.length === 1 ? 'Account' : 'Accounts'}: ${plan.newAccounts.join(', ')}`}
                  </Typography>
                )}
                {plan.newCategories.length > 0 && (
                  <Typography className="type-caption text-muted">
                    {`${plan.newCategories.length === 1 ? 'Category' : 'Categories'}: ${plan.newCategories.join(', ')}`}
                  </Typography>
                )}
                <Typography className="type-caption text-muted">
                  Imported accounts are added as bank accounts — a statement doesn’t say what kind
                  it is, and a card needs a credit limit the file can’t supply.
                </Typography>
              </View>
            )}

            {plan !== null && plan.duplicates.length > 0 && (
              <ToggleRow
                card
                label={`Skip ${plural(plan.duplicates.length, 'that looks', 'that look')} already recorded`}
                description="Same date, description and amount as an expense you already have. Two identical coffees on one day look the same as one imported twice, so this is your call."
                value={skipDuplicates}
                onValueChange={setSkipDuplicates}
              />
            )}

            {importAction.errorMessage !== null && (
              <Typography accessibilityRole="alert" className="type-caption px-1 text-danger">
                {importAction.errorMessage}
              </Typography>
            )}

            <Typography className="type-caption px-1 text-muted">
              Rows with a problem are skipped, not guessed at. Fix them in the spreadsheet and
              import again — nothing already recorded is touched either way.
            </Typography>
          </View>
        )}

        {/* ---- 4. Done -------------------------------------------------- */}
        {step === 3 && (
          <View accessibilityLiveRegion="polite" className="px-3 py-10">
            {/* What actually happened, not what was predicted. The design pass
                claimed a number here having written nothing at all. */}
            <StateMessage
              icon={Check}
              title={`${plural(result?.imported ?? 0, 'expense', 'expenses')} imported`}
              description={
                [
                  summary.blocked > 0
                    ? plural(summary.blocked, 'row had a problem', 'rows had problems')
                    : null,
                  (result?.skipped ?? 0) > 0 ? `${result?.skipped} looked already recorded` : null,
                  (result?.createdAccounts ?? 0) > 0
                    ? plural(result?.createdAccounts ?? 0, 'account created', 'accounts created')
                    : null,
                  (result?.createdCategories ?? 0) > 0
                    ? plural(result?.createdCategories ?? 0, 'category created', 'categories created')
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Every row came across cleanly.'
              }
            />
          </View>
        )}
      </ScrollView>

      <View className="flex-row gap-3 px-5 py-3">
        {step > 0 && step < 3 && (
          <View className="flex-1">
            <Button tone="secondary" size="lg" label="Back" onPress={() => setStep((s) => s - 1)} />
          </View>
        )}

        <View className="flex-1">
          {step === 3 ? (
            <Button label="Done" onPress={close} />
          ) : (
            <Button
              label={
                importAction.isPending
                  ? 'Importing…'
                  : step === 2
                    ? `Import ${summary.ready}`
                    : 'Continue'
              }
              isDisabled={!canContinue || importAction.isPending}
              onPress={() => {
                if (step === 2) void runTheImport();
                else setStep((s) => s + 1);
              }}
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
