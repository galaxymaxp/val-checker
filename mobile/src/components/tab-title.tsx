import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette } from '@/lib/theme';

/**
 * A tab's large title, drawn right under the status bar like the App Store's
 * Today tab, in place of the navigation bar's large title, which leaves an
 * empty row above the title. The tab's screen hides its navigation bar
 * (headerShown: false) and puts this first in its scrolling content.
 * `menu` is the Riot account menu, when there is a choice of accounts.
 */
export function TabTitle({
  menu,
  title,
}: {
  readonly menu?: (() => ReactNode) | undefined;
  readonly title: string;
}) {
  return (
    <View style={styles.row}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {menu ? menu() : null}
    </View>
  );
}

/**
 * For a tab's screens that don't scroll (loading, empty, error): the title
 * sits under the status bar, and the view fills the rest.
 */
export function TabStateScreen({
  children,
  header,
}: {
  readonly children: ReactNode;
  readonly header: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.inset}>{header}</View>
      {children}
    </View>
  );
}

/**
 * Without a navigation bar nothing covers the status bar, so content
 * scrolling under the clock gets a dark band to pass behind.
 */
export function StatusBarScrim() {
  const insets = useSafeAreaInsets();
  return <View pointerEvents="none" style={[styles.scrim, { height: insets.top }]} />;
}

const styles = StyleSheet.create({
  // Lists pad their content by 10 on each side, so 6 more lines the title up
  // with the cards and with iOS's own 16-point title margin.
  inset: { paddingHorizontal: 10 },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    minHeight: 52,
    paddingBottom: 4,
    paddingHorizontal: 6,
    paddingTop: 4,
  },
  scrim: {
    backgroundColor: 'rgba(8,9,11,0.94)',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  screen: { backgroundColor: palette.background, flex: 1 },
  title: { color: palette.text, flexShrink: 1, fontSize: 34, fontWeight: '700' },
});
