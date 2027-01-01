import {
  Tabs,
  TabList,
  TabSlot,
  TabTrigger,
  type ExpoTabsScreenOptions,
  type UseTabsOptions,
} from 'expo-router/ui';
import {
  ChartNoAxesColumn,
  CreditCard,
  House,
  Plus,
  TextAlignStart,
  type LucideIcon,
} from '@/components/icons';
import type { Href } from 'expo-router';
import { View } from 'react-native';
import { ScopedTheme, useUniwind } from 'uniwind';

import { AddButton, TabBar, TabItem } from '@/components/tab-bar';
import { useNavigateOnce } from '@/features/navigation/hooks';

/**
 * Contains a crash to the tabs rather than the whole app.
 *
 * The root layout exports one too, but a boundary only catches what is *below*
 * it — so without this, a render throw in Insights replaced the entire app,
 * navigation and all, and the user's only way back was to force-quit.
 */
export { ErrorBoundary } from 'expo-router';

type TabDefinition = {
  name: string;
  href: Href;
  label: string;
  icon: LucideIcon;
};

const HOME: TabDefinition = { name: 'index', href: '/', label: 'Home', icon: House };
/* The route keeps its name, which deep links and params already use. */
const ACTIVITY: TabDefinition = {
  name: 'transactions',
  href: '/transactions',
  label: 'Activity',
  icon: TextAlignStart,
};
const INSIGHTS: TabDefinition = {
  name: 'insights',
  href: '/insights',
  label: 'Insights',
  icon: ChartNoAxesColumn,
};
const ACCOUNTS: TabDefinition = {
  name: 'accounts',
  href: '/accounts',
  label: 'Accounts',
  icon: CreditCard,
};

/**
 * A tab stays mounted once visited — TabSlot is lazy, not unmount-on-blur — so
 * its live queries keep answering every write. Freezing a hidden tab holds
 * those renders until it is shown again, instead of re-rendering three screens
 * nobody can see.
 *
 * The cast is for expo-router's types, which require `title` and `action` on
 * screen options; nothing reads those from here, and the merge into each tab's
 * options only needs the one field.
 */
const TAB_OPTIONS: UseTabsOptions = {
  screenOptions: { freezeOnBlur: true } as ExpoTabsScreenOptions,
};

const renderTab = ({ name, href, label, icon }: TabDefinition) => (
  <TabTrigger key={name} name={name} href={href} asChild>
    <TabItem icon={icon} label={label} />
  </TabTrigger>
);

/**
 * Headless tabs — the bar is fully custom, so this skips the default bottom-tab
 * chrome. The triggers live here rather than inside a bar component because
 * expo-router discovers routes by walking this element tree. That walk only
 * collects `TabTrigger`s and ignores everything else, so the add button sits in
 * the same list, between the tabs, without being a route.
 *
 * The bar is docked under the slot. Settings is not in it: Home's avatar opens
 * it.
 */
export default function TabsLayout() {
  /* One push per press: the button stays tappable for the whole transition. */
  const navigate = useNavigateOnce();
  /*
   * A frozen tab is unsubscribed from theme changes, so one made while it was
   * hidden would never reach it. Context does reach it, on the way back in.
   */
  const { theme } = useUniwind();

  return (
    <View className="flex-1 bg-background">
      <Tabs style={{ flex: 1 }} options={TAB_OPTIONS}>
        <ScopedTheme theme={theme}>
          <TabSlot />
        </ScopedTheme>
        <TabList asChild>
          <TabBar>
            {renderTab(HOME)}
            {renderTab(ACTIVITY)}
            <AddButton icon={Plus} label="Add expense" onPress={() => navigate('/expense/new')} />
            {renderTab(INSIGHTS)}
            {renderTab(ACCOUNTS)}
          </TabBar>
        </TabList>
      </Tabs>
    </View>
  );
}
