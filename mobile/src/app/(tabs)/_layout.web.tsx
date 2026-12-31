import { Tabs } from 'expo-router/js-tabs';
import { useWindowDimensions } from 'react-native';

import { palette } from '@/lib/theme';
import { useWatchlist, WatchlistProvider } from '@/lib/watchlist-store';

// Browser preview only. The iOS layout uses the system tab bar and SF Symbols.
const destinations = [
  ['store', 'Store', 'M3 9h18l-2-5H5L3 9Zm2 0v11h14V9M9 20v-6h6v6'],
  ['watchlist', 'Watchlist', 'M12 3l3 6 6 1-4.5 4.5 1 6L12 18l-5.5 2.5 1-6L3 10l6-1Z'],
  ['collection', 'Collection', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
  ['account', 'Account', 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0'],
  ['search', 'Search', 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6'],
] as const;

function WebTabs() {
  const { watchedCount } = useWatchlist();
  const compact = useWindowDimensions().width < 600;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.text,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarLabelPosition: compact ? 'below-icon' : 'beside-icon',
        tabBarLabelStyle: { fontSize: compact ? 11 : 14 },
        tabBarStyle: { minHeight: 60, borderTopColor: palette.line },
      }}>
      {destinations.map(([name, title, path]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarBadge: name === 'watchlist' && watchedCount ? watchedCount : undefined,
            tabBarIcon: ({ color, focused }) => (
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
                <path d={path} fill="none" stroke={String(color)} strokeWidth={focused ? 2.3 : 1.6}
                  strokeLinejoin="round" strokeLinecap="round" />
              </svg>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

export default function WebLayout() {
  return (
    <WatchlistProvider>
      <WebTabs />
    </WatchlistProvider>
  );
}