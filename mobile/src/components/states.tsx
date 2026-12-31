import { ContentUnavailableView, Host } from '@expo/ui/swift-ui';
import * as WebBrowser from 'expo-web-browser';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { NativeButton } from '@/components/native-button';
import { config } from '@/lib/config';
import { palette } from '@/lib/theme';

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={palette.textMuted} size="large" />
    </View>
  );
}

/** The system's own empty and error view (ContentUnavailableView). */
export function Unavailable({
  action,
  description,
  systemImage,
  title,
}: {
  readonly action?: { readonly label: string; readonly onPress: () => void };
  readonly description: string;
  readonly systemImage: SFSymbol;
  readonly title: string;
}) {
  return (
    <View style={styles.center}>
      <Host matchContents style={styles.host}>
        <ContentUnavailableView description={description} systemImage={systemImage} title={title} />
      </Host>
      {action ? (
        <NativeButton label={action.label} onPress={action.onPress} size="large" variant="glass" />
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { readonly message: string; readonly onRetry: () => void }) {
  return (
    <Unavailable
      action={{ label: 'Try again', onPress: onRetry }}
      description={message}
      systemImage="wifi.exclamationmark"
      title="Couldn't load"
    />
  );
}

/** A watchlist belongs to a Riot account, and Riot accounts are connected on the website. */
export function NoRiotAccount() {
  return (
    <Unavailable
      action={{
        label: 'Connect on the website',
        onPress: () => {
          if (config) void WebBrowser.openBrowserAsync(`${config.websiteUrl}/dashboard/connection`);
        },
      }}
      description="Your watchlist belongs to a Riot account. Connect one on the VAL Checker website, then come back here."
      systemImage="person.crop.circle.badge.questionmark"
      title="No Riot account yet"
    />
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', flex: 1, gap: 16, justifyContent: 'center', padding: 24 },
  host: { alignSelf: 'stretch' },
});
