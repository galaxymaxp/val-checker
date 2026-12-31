import { Stack } from 'expo-router';

import { palette } from '@/lib/theme';

export const unstable_settings = { anchor: 'index' };

export default function WatchlistLayout() {
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: palette.background },
        headerLargeTitle: true,
        headerTransparent: true,
      }}
    />
  );
}
