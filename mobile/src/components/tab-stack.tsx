import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { palette } from '@/lib/theme';

// Give the native header a title before asynchronous detail screens mount.
// Only the tab root gets a collapsing large title. Web needs a header in flow
// because it has no UIKit scroll inset adjustment.
export function TabStack({ title }: { readonly title: string }) {
  return (
    <Stack
      screenOptions={({ route }) => ({
        contentStyle: { backgroundColor: palette.background },
        headerLargeTitle: route.name === 'index',
        headerTransparent: Platform.OS === 'ios',
        title: route.name === 'index' ? title : route.name.startsWith('weapon/') ? 'Weapon' : 'Skin',
      })}
    />
  );
}