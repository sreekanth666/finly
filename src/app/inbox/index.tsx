import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { X } from '@/components/icons';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, BackHandler, SectionList, useWindowDimensions, View } from 'react-native';

import { AccountSheet } from '@/components/account-sheet';
import { Button } from '@/components/button';
import { CandidateRow, type CandidateAction } from '@/components/candidate-row';
import { CategorySheet } from '@/components/category-sheet';
import { ErrorState } from '@/components/error-state';
import { IconButton } from '@/components/icon-button';
import { InboxEmpty } from '@/components/inbox-empty';
import { InboxLinks } from '@/components/inbox-links';
import { NewCategorySheet } from '@/components/new-category-sheet';
import { planFor, withPicks, type Picks, type PlanContext } from '@/components/inbox-plan';
import { SafeAreaView } from '@/components/safe-area-view';
import { ScreenHeader } from '@/components/screen-header';
import { UndoToast } from '@/components/undo-toast';
import type { CandidateSummary } from '@/db/repositories/captures';
import { getActiveCurrency } from '@/domain/money';
import { formatClock, formatDayLabel } from '@/domain/period';
import { plural } from '@/domain/plural';
import { batchPrompt, INBOX_SECTIONS, splitForAdd, type BatchPrompt, type InboxSection } from '@/domain/txn-detect';
import { accountDetail } from '@/features/accounts/presentation';
import {
  useAddCandidates,
  useCaptureEnabled,
  useConfirmAsRead,
  useConfirmCandidate,
  useDismissCandidates,
  useInbox,
  useResolveCandidate,
  useRestoreCandidates,
  useUndoConfirms,
  type InboxCandidate,
} from '@/features/capture/hooks';
import { useListenerState } from '@/features/capture/native';
import {
  alsoSeenLine,
  kindLabel,
  oneTapInput,
  originLine,
  SECTION_HINTS,
  SECTION_TITLES,
  sentenceAmount,
} from '@/features/capture/presentation';
import { useAccounts, useCategories, useCategoriesByUse } from '@/features/catalog/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';
import { useActiveRules } from '@/features/rules/hooks';

type Section = { key: InboxSection; data: InboxCandidate[]; total: number };

/** What the toast offers to take back, and how. */
type Undoable = { ids: string[]; message: string; action: 'restore' | 'unconfirm' };

/** A card's add that still needs something chosen. */
type Flow = { id: string; step: 'account' | 'category'; picks: Picks };

/** The card waiting on a category that is still being made. */
type Creating = Pick<Flow, 'id' | 'picks'> & { name: string };

const EMPTY: readonly InboxCandidate[] = [];

/** Under this the board's title does not fit beside "Add N ready". */
const NARROW = 360;

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** Every batch action asks first: it decides many things the user has not looked at one by one. */
function confirmFirst(prompt: BatchPrompt, onConfirm: () => void) {
  Alert.alert(prompt.title, prompt.message, [
    { text: 'Cancel', style: 'cancel' },
    { text: prompt.confirmLabel, style: prompt.destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}

/**
 * The review inbox (D17): everything read from payment alerts, waiting for a
 * decision. Nothing here has touched the budget yet.
 */
export default function InboxScreen() {
  /* One push per press: a row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();
  const { width } = useWindowDimensions();

  const inbox = useInbox();
  const enabled = useCaptureEnabled();
  const { state: listener } = useListenerState();
  const rules = useActiveRules();
  const accounts = useAccounts(true);
  const categories = useCategories(true);
  const categoriesByUse = useCategoriesByUse();

  const confirm = useConfirmAsRead();
  const confirmPicked = useConfirmCandidate();
  const addMany = useAddCandidates();
  const resolve = useResolveCandidate();
  const dismissMany = useDismissCandidates();
  const restoreMany = useRestoreCandidates();
  const unconfirmMany = useUndoConfirms();

  const [showFiltered, setShowFiltered] = useState(false);
  const [undoable, setUndoable] = useState<Undoable | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [marks, setMarks] = useState<ReadonlySet<string>>(() => new Set());
  const [flow, setFlow] = useState<Flow | null>(null);
  /* Kept apart from `flow`, which ends when the category sheet closes. */
  const [creating, setCreating] = useState<Creating | null>(null);

  const data = inbox.data;
  /* The pills depend on rules and catalog, so nothing is drawn until they are in. */
  const isReady =
    data !== undefined &&
    rules.data !== undefined &&
    accounts.data !== undefined &&
    categories.data !== undefined &&
    categoriesByUse.data !== undefined;

  const openAccounts = (accounts.data ?? []).filter((account) => !account.isArchived);
  const openCategories = categoriesByUse.data ?? [];
  const currency = getActiveCurrency().code;
  const context: PlanContext = {
    rules: rules.data ?? [],
    hasAccounts: openAccounts.length > 0,
    hasCategories: openCategories.length > 0,
    appCurrency: currency,
  };
  const accountNames = new Map((accounts.data ?? []).map((account) => [account.id, account.name]));
  const categoryNames = new Map((categories.data ?? []).map((category) => [category.id, category.name]));

  const sections: Section[] = !isReady
    ? []
    : INBOX_SECTIONS.filter((key) => key === 'filtered' || data[key].length > 0).map((key) => ({
        key,
        total: data[key].length,
        /* Filtered is collapsed until asked for: it is the noise the other three
           sections exist to keep out of the way. Its header is the links card,
           so the section is always there. */
        data: key === 'filtered' && !showFiltered ? [] : data[key],
      }));

  /* "All" means what the screen shows without asking: Filtered has its own. */
  const visible = data === undefined ? EMPTY : [...data.review, ...data.maybe, ...data.money_in];
  const filtered = data?.filtered ?? EMPTY;
  const shown = sections.flatMap((section) => section.data);

  /* One array for the label and the write, so the number is what gets added.
     A possible second copy and anything still missing a choice stay out. */
  const ready = isReady ? data.review.filter((candidate) => planFor(candidate, 'review', context).pill === 'add') : [];

  /* Marks are kept against what is still waiting: one dealt with elsewhere, or
     hidden by collapsing Filtered, drops out of the count. */
  const marked = shown.filter((candidate) => marks.has(candidate.id));
  const isSelecting = selecting && shown.length > 0;

  const stopSelecting = () => {
    setSelecting(false);
    setMarks(new Set());
  };

  useEffect(() => {
    if (!isSelecting) return;
    /* Back leaves marking before it leaves the screen. */
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelecting(false);
      setMarks(new Set());
      return true;
    });
    return () => subscription.remove();
  }, [isSelecting]);

  const errorMessage =
    confirm.errorMessage ??
    confirmPicked.errorMessage ??
    addMany.errorMessage ??
    resolve.errorMessage ??
    dismissMany.errorMessage ??
    restoreMany.errorMessage ??
    unconfirmMany.errorMessage;

  const find = (id: string) => {
    for (const key of INBOX_SECTIONS) {
      const candidate = data?.[key].find((entry) => entry.id === id);
      if (candidate !== undefined) return { candidate, section: key };
    }
    return null;
  };

  const addOne = async (candidate: CandidateSummary, picks: Picks) => {
    let outcome;
    if (picks.account === undefined && picks.category === undefined) {
      outcome = await confirm.run(candidate);
    } else {
      outcome = await confirmPicked.run(candidate.id, {
        ...oneTapInput(withPicks(candidate, picks), context.rules),
        /* The tail is learned from a chosen account, as the review screen does by default. */
        rememberAccount: picks.account !== undefined && candidate.instrumentTail !== null && candidate.account === null,
      });
    }
    if (outcome.ok) setUndoable({ ids: [candidate.id], message: `Added “${candidate.item}”`, action: 'unconfirm' });
  };

  /* Asks for whatever is still missing, one sheet at a time, then adds. */
  const proceed = (id: string, picks: Picks) => {
    const found = find(id);
    if (found === null) {
      setFlow(null);
      return;
    }
    const { pill } = planFor(withPicks(found.candidate, picks), found.section, context, true);
    if (pill === 'account' || pill === 'category') {
      setFlow({ id, step: pill, picks });
      return;
    }
    setFlow(null);
    if (pill === 'add') void addOne(found.candidate, picks);
  };

  const dismiss = async (candidate: CandidateSummary) => {
    const outcome = await resolve.run(candidate.id, 'dismissed');
    if (outcome.ok) setUndoable({ ids: [candidate.id], message: `Dismissed “${candidate.item}”`, action: 'restore' });
  };

  const toggleMark = (id: string) =>
    setMarks((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const handle = (id: string, action: CandidateAction) => {
    switch (action) {
      case 'mark':
        setSelecting(true);
        toggleMark(id);
        return;
      case 'dismiss': {
        const found = find(id);
        if (found !== null) void dismiss(found.candidate);
        return;
      }
      case 'add': {
        const found = find(id);
        if (found !== null) void addOne(found.candidate, {});
        return;
      }
      case 'keep':
      case 'account':
      case 'category':
        proceed(id, {});
        return;
      default:
        navigate(`/inbox/${id}`);
    }
  };

  /* Rows take one callback that never changes, so a mark re-renders one row. */
  const latest = useRef(handle);
  useLayoutEffect(() => {
    latest.current = handle;
  });
  const onAction = useCallback((id: string, action: CandidateAction) => latest.current(id, action), []);

  const addReady = () => {
    confirmFirst(batchPrompt('add', ready.length, visible.length - ready.length), async () => {
      const outcome = await addMany.run(ready);
      if (!outcome.ok) return;
      setUndoable({ ids: outcome.value, message: `Added ${counted(outcome.value.length, 'payment', 'payments')}`, action: 'unconfirm' });
    });
  };

  const addMarked = () => {
    const { addable, skipped } = splitForAdd(marked, currency);
    if (addable.length === 0) {
      Alert.alert('Nothing to add as read', 'None of these can be added without a look. Open each one to confirm it.');
      return;
    }
    confirmFirst(batchPrompt('add', addable.length, skipped.length), async () => {
      const outcome = await addMany.run(addable);
      if (!outcome.ok) return;
      stopSelecting();
      setUndoable({ ids: outcome.value, message: `Added ${counted(outcome.value.length, 'payment', 'payments')}`, action: 'unconfirm' });
    });
  };

  const discard = (candidates: readonly CandidateSummary[], action: 'discard' | 'discard_filtered') => {
    if (candidates.length === 0) return;
    const ids = candidates.map((candidate) => candidate.id);
    confirmFirst(batchPrompt(action, ids.length), async () => {
      const outcome = await dismissMany.run(ids);
      if (!outcome.ok) return;
      stopSelecting();
      setUndoable({ ids, message: `Discarded ${counted(ids.length, 'item', 'items')}`, action: 'restore' });
    });
  };

  const renderRow = (candidate: InboxCandidate, section: InboxSection) => {
    const plan = planFor(candidate, section, context);
    const accountName = plan.accountId === null ? undefined : accountNames.get(plan.accountId);
    const categoryName = plan.categoryId === null ? undefined : categoryNames.get(plan.categoryId);
    const when = `${formatDayLabel(candidate.occurredAt)}, ${formatClock(candidate.occurredAt)}`;
    const filing = [categoryName, accountName].filter(Boolean).join(', ');
    const detail =
      candidate.sameAs !== null
        ? `Same as ${candidate.sameAs.item}, ${sentenceAmount(candidate.sameAs.amountMinor)}?`
        : filing || when;
    const caption = [
      kindLabel(candidate.kind),
      detail === when ? null : when,
      /* Where it came from is what says which account, when none is named. */
      accountName === undefined ? originLine(candidate) : null,
      alsoSeenLine(candidate),
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <CandidateRow
        id={candidate.id}
        title={candidate.item}
        detail={detail}
        caption={caption}
        amountMinor={candidate.amountMinor}
        foreignCurrency={candidate.currency !== null && candidate.currency !== currency ? candidate.currency : null}
        isCredit={candidate.direction === 'credit'}
        pill={plan.pill}
        selecting={isSelecting}
        marked={marks.has(candidate.id)}
        onAction={onAction}
      />
    );
  };

  const allMarked = marked.length === shown.length;
  const hasHeadings = sections.filter((section) => section.key !== 'filtered').length > 1;
  const flowCandidate = flow === null ? null : (find(flow.id)?.candidate ?? null);
  /* Closing one sheet must not end a flow that has already moved to the next. */
  const closeStep = (step: Flow['step']) => (isOpen: boolean) => {
    if (!isOpen) setFlow((current) => (current?.step === step ? null : current));
  };
  const loadError = inbox.error ?? rules.error ?? accounts.error ?? categories.error ?? categoriesByUse.error;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <View className="px-5">
        {isSelecting ? (
          <View className="min-h-12 flex-row items-center gap-1">
            <IconButton icon={X} label="Stop marking" onPress={stopSelecting} className="-ml-3" />
            <Typography className="type-title flex-1" numberOfLines={1}>
              {`${marked.length} marked`}
            </Typography>
            <Button
              label={allMarked ? 'Clear' : 'Mark all'}
              tone="text"
              size="sm"
              onPress={() => setMarks(allMarked ? new Set() : new Set(shown.map((candidate) => candidate.id)))}
            />
          </View>
        ) : (
          <ScreenHeader
            title={ready.length > 1 && width < NARROW ? 'Detected' : 'Detected expenses'}
            onBack={() => router.back()}
            backLabel="Go back"
            trailing={
              ready.length > 1 ? (
                <Button
                  label={`Add ${ready.length} ready`}
                  tone="text"
                  size="sm"
                  isDisabled={addMany.isPending}
                  onPress={addReady}
                />
              ) : undefined
            }
          />
        )}
      </View>

      {errorMessage !== null && (
        <Typography accessibilityRole="alert" className="type-caption px-5 pt-2 text-danger">
          {errorMessage}
        </Typography>
      )}

      {loadError !== null ? (
        <ErrorState
          error={loadError}
          onRetry={() => {
            inbox.refetch();
            rules.refetch();
            accounts.refetch();
            categories.refetch();
            categoriesByUse.refetch();
          }}
        />
      ) : (
        <SectionList
          className="flex-1"
          sections={sections}
          extraData={marks}
          keyExtractor={(candidate) => candidate.id}
          stickySectionHeadersEnabled={false}
          contentContainerClassName="px-5 pt-3 pb-28"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            isReady && visible.length === 0 && enabled.data !== undefined ? (
              <InboxEmpty
                isEnabled={enabled.data}
                isGranted={listener.available && listener.granted}
                onSetUp={() => navigate('/settings/capture')}
              />
            ) : null
          }
          renderSectionHeader={({ section }) => {
            if (section.key !== 'filtered') {
              if (section.key === 'review' && !hasHeadings) return null;
              return (
                <View className="gap-0.5 px-1 pt-2 pb-3">
                  <Typography accessibilityRole="header" className="type-heading">
                    {`${SECTION_TITLES[section.key]} · ${section.total}`}
                  </Typography>
                  <Typography className="type-caption text-muted">{SECTION_HINTS[section.key]}</Typography>
                </View>
              );
            }
            return (
              <View className="gap-3 pb-3">
                {!isSelecting && visible.length > 0 && (
                  <View className="flex-row flex-wrap justify-center gap-x-6">
                    {/* A long press on a card does the same, but nothing shows it. */}
                    {visible.length > 1 && (
                      <Button label="Mark several" tone="text" size="sm" onPress={() => setSelecting(true)} />
                    )}
                    <Button
                      label="Discard all"
                      tone="text"
                      size="sm"
                      isDisabled={dismissMany.isPending}
                      accessibilityLabel={`Discard all ${plural(visible.length, 'item', 'items')} waiting for review`}
                      onPress={() => discard(visible, 'discard')}
                    />
                  </View>
                )}
                <InboxLinks
                  isSelecting={isSelecting}
                  onPaste={() => navigate('/inbox/paste')}
                  onSettings={() => navigate('/settings/capture')}
                  ignoredCount={section.total}
                  isIgnoredOpen={showFiltered}
                  onToggleIgnored={() => setShowFiltered((current) => !current)}
                />
                {showFiltered && section.total > 0 && (
                  <View className="gap-1 px-1">
                    <Typography className="type-caption text-muted">{SECTION_HINTS.filtered}</Typography>
                    {!isSelecting && (
                      <Button
                        label="Discard all ignored"
                        tone="text"
                        size="sm"
                        className="self-start"
                        isDisabled={dismissMany.isPending}
                        accessibilityLabel={`Discard all ${plural(section.total, 'ignored message', 'ignored messages')}`}
                        onPress={() => discard(filtered, 'discard_filtered')}
                      />
                    )}
                  </View>
                )}
              </View>
            );
          }}
          renderItem={({ item, section }) => renderRow(item, section.key)}
          ListFooterComponent={
            enabled.data === true && !isSelecting ? (
              <Button
                label="Payment alert not showing up? Tell the developer"
                tone="text"
                size="sm"
                className="self-center"
                onPress={() => navigate({ pathname: '/settings/contact', params: { topic: 'detection' } })}
              />
            ) : null
          }
        />
      )}

      {isSelecting && (
        <View className="flex-row gap-2.5 px-5 pt-3 pb-3">
          <Button
            label="Add marked"
            className="flex-1"
            isDisabled={marked.length === 0 || addMany.isPending}
            accessibilityLabel={`Add ${marked.length} marked`}
            onPress={addMarked}
          />
          <Button
            label="Discard marked"
            tone="secondary"
            className="flex-1"
            isDisabled={marked.length === 0 || dismissMany.isPending}
            accessibilityLabel={`Discard ${marked.length} marked`}
            onPress={() => discard(marked, 'discard')}
          />
        </View>
      )}

      {undoable !== null && (
        <View className="absolute inset-x-0 bottom-0">
          <SafeAreaView edges={['bottom']}>
            <UndoToast
              message={undoable.message}
              accessibilityLabel="Undo"
              onUndo={async () => {
                if (undoable.action === 'restore') await restoreMany.run(undoable.ids);
                else await unconfirmMany.run(undoable.ids);
                setUndoable(null);
              }}
              onExpire={() => setUndoable(null)}
            />
          </SafeAreaView>
        </View>
      )}

      <AccountSheet
        isOpen={flow?.step === 'account'}
        onOpenChange={closeStep('account')}
        accounts={openAccounts.map((account) => ({
          id: account.id,
          name: account.name,
          detail: accountDetail(account),
        }))}
        selectedId={null}
        onSelect={(accountId) => {
          const account = openAccounts.find((entry) => entry.id === accountId);
          if (flow === null || flowCandidate === null || account === undefined) return;
          const { id, name, colorToken, last4 } = account;
          proceed(flow.id, { ...flow.picks, account: { id, name, colorToken, last4 } });
        }}
        onNew={() => navigate('/settings/accounts/new')}
      />
      <CategorySheet
        isOpen={flow?.step === 'category'}
        onOpenChange={closeStep('category')}
        categories={openCategories}
        selectedId={null}
        onSelect={(categoryId) => {
          const category = openCategories.find((entry) => entry.id === categoryId);
          if (flow === null || flowCandidate === null || category === undefined) return;
          const { id, name, icon, colorToken } = category;
          proceed(flow.id, { ...flow.picks, category: { id, name, icon, colorToken } });
        }}
        onCreate={(name) => {
          if (flow !== null) setCreating({ id: flow.id, picks: flow.picks, name });
        }}
      />
      <NewCategorySheet
        isOpen={creating !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setCreating(null);
        }}
        initialName={creating?.name}
        onCreated={(id, made) => {
          if (creating === null) return;
          /* The row is not in the list yet; only its id is written. */
          proceed(creating.id, { ...creating.picks, category: { id, ...made, colorToken: 'muted' } });
        }}
      />
    </SafeAreaView>
  );
}
