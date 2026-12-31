import { DarkTheme, Stack, ThemeProvider, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { config } from '@/lib/config';
import { SessionProvider, useSession } from '@/lib/session';
import { palette } from '@/lib/theme';

void SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: palette.background,
    card: palette.background,
    primary: palette.tint,
    text: palette.text,
  },
};

function RootStack() {
  const { loading, session } = useSession();
  const signedIn = Boolean(session);
  const pathname = usePathname();
  const router = useRouter();
  const home = config === null ? '/setup' : signedIn ? '/store' : '/sign-in';

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync();
  }, [loading]);

  // Signing in or out removes the current screen, which leaves the blank index.
  // A redirect inside index runs before the guards below have let the next
  // screen in, so it goes nowhere and the app stays black. This effect belongs
  // to the guards' parent, so it runs after them.
  useEffect(() => {
    if (!loading && pathname === '/') router.replace(home);
  }, [home, loading, pathname, router]);

  if (loading) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={config === null}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      <Stack.Protected guard={config !== null && signedIn}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={config !== null && !signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <SessionProvider>
        <StatusBar style="light" />
        <RootStack />
      </SessionProvider>
    </ThemeProvider>
  );
}
