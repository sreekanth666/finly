import { router } from 'expo-router';
import { Typography } from 'heroui-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { FormScreen } from '@/components/form-screen';
import { GroupCard } from '@/components/group-card';
import { ProfileAvatar } from '@/components/profile-avatar';
import { SettingsRow } from '@/components/settings-row';
import { SettingsHeading } from '@/components/settings-screen';
import { TextField } from '@/components/text-field';
import { setProfileName } from '@/db/repositories/settings';
import { useAction } from '@/db/use-action';
import { formatPeriodLong } from '@/domain/period';
import { useProfileName, useProfileSummary } from '@/features/profile/hooks';
import { useNavigateOnce } from '@/features/navigation/hooks';

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/**
 * Who the app thinks it is talking to.
 *
 * There is still no account and no user table (§1) — this is one name in the
 * settings table, shown beside figures the database already holds. It exists so
 * the header avatar has somewhere to go, and so the name asked for during
 * onboarding can be changed by whoever answered it.
 */
export default function ProfileScreen() {
  /* One push per press: the row stays tappable for the whole transition. */
  const navigate = useNavigateOnce();

  const stored = useProfileName();
  const summary = useProfileSummary();
  const save = useAction(setProfileName);

  /* Seeded once from the stored name rather than mirrored into state on every
     read: re-seeding would overwrite what is being typed the moment the save
     lands and the query refetches. */
  const [draft, setDraft] = useState<string | null>(null);
  const name = stored.data ?? null;
  const current = draft ?? name ?? '';

  const isChanged = stored.data !== undefined && current.trim() !== (name ?? '');
  const canSave = isChanged && !save.isPending;

  return (
    <FormScreen
      title="Profile"
      onClose={() => router.back()}
      contentContainerClassName="gap-3.5 px-5 pb-8 pt-3"
      footer={
        <>
          {save.errorMessage !== null && (
            <Typography accessibilityRole="alert" className="type-caption text-danger">
              {save.errorMessage}
            </Typography>
          )}

          <Button
            label={save.isPending ? 'Saving…' : 'Save'}
            isDisabled={!canSave}
            /* The draft is deliberately left alone afterwards. Writing to
               `settings` invalidates the query on its own, so the avatar and
               heading above update themselves and Save goes dim once the stored
               name matches — clearing the draft here would instead blank the
               field for the frame between the write and the requery. */
            onPress={() => void save.run(current)}
          />
        </>
      }>
      <View className="items-center gap-3">
        {/* The saved name, not the draft: the avatar is what the rest of the
            app shows, and having it change under a half-typed name would
            claim the edit had already landed. */}
        <ProfileAvatar name={name} size="lg" />
        <View className="items-center">
          <Typography type="h4" weight="semibold" className="text-center" numberOfLines={2}>
            {name ?? 'No name set'}
          </Typography>
          {summary.data !== undefined && (
            <Typography className="type-caption text-muted">
              {summary.data.since === null
                ? 'Nothing logged yet'
                : `Tracking since ${formatPeriodLong(summary.data.since)}`}
            </Typography>
          )}
        </View>
      </View>

      <TextField
        label="Name"
        helper="Only ever stored on this phone, and only used to say hello. Clear it to go back to a plain greeting."
        placeholder="Your name"
        value={current}
        onChangeText={setDraft}
        autoCapitalize="words"
        autoComplete="name"
        accessibilityLabel="Your name"
      />

      <SettingsHeading label="So far" />
      <GroupCard>
        <SettingsRow
          label="Expenses logged"
          value={
            summary.data === undefined
              ? '—'
              : plural(summary.data.expenseCount, 'expense', 'expenses')
          }
        />
        <SettingsRow label="Spending in" value={summary.data?.currency.code ?? '—'} />
      </GroupCard>

      <GroupCard>
        <SettingsRow label="Settings" onPress={() => navigate('/settings')} />
      </GroupCard>
    </FormScreen>
  );
}
