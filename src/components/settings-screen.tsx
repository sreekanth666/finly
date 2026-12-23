import { Typography } from 'heroui-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { SafeAreaView } from './safe-area-view';
import { ScreenHeader } from './screen-header';

/** A pushed settings page: the header, then a scrolling column of cards. */
export function SettingsScreenFrame({
  title,
  children,
  contentClassName = 'gap-3.5',
  topClassName = 'pt-3',
}: {
  title: string;
  children: ReactNode;
  /** The gap between cards, which the boards vary. */
  contentClassName?: string;
  /** The space under the header, likewise. */
  topClassName?: string;
}) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <View className="px-5">
        <ScreenHeader title={title} onBack={() => router.back()} />
      </View>

      <ScrollView
        contentContainerClassName={`px-5 pb-8 ${topClassName} ${contentClassName}`}
        showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** A heading above a card, inset 4 as on the boards. */
export function SettingsHeading({ label, trailing }: { label: string; trailing?: string }) {
  return (
    <View className="flex-row items-center justify-between gap-3 px-1 pt-1">
      <Typography accessibilityRole="header" className="type-heading shrink">
        {label}
      </Typography>
      {trailing !== undefined && <Typography className="type-caption text-muted">{trailing}</Typography>}
    </View>
  );
}
