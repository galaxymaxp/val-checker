import {
  Button,
  Form,
  Host,
  LabeledContent,
  Picker,
  Section,
  Text,
} from '@expo/ui/swift-ui';
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import { TabStateScreen, TabTitle } from '@/components/tab-title';

import { config } from '@/lib/config';
import { signOut, useSession } from '@/lib/session';
import { useWatchlist } from '@/lib/watchlist-store';

const STATUS_LABEL: Readonly<Record<string, string>> = {
  CONNECTED: 'Connected',
  NETWORK_BLOCKED: 'Riot could not be reached',
  RATE_LIMITED: 'Riot asked to slow down',
  REAUTH_REQUIRED: 'Sign in to Riot again on the website',
  RIOT_UNAVAILABLE: 'Riot is unavailable',
};

/**
 * A native SwiftUI Form, so every row, picker and button is drawn by iOS.
 * Riot connection, store checks and email alerts stay on the website.
 */
export default function Account() {
  const { session } = useSession();
  const { accounts, reload, selectAccount, selectedAccount } = useWatchlist();

  function openWebsite(path = '/dashboard') {
    if (config) void WebBrowser.openBrowserAsync(`${config.websiteUrl}${path}`);
  }

  function confirmSignOut() {
    Alert.alert('Sign out of VAL Checker on this iPhone?', 'Your watchlist stays saved.', [
      { style: 'cancel', text: 'Cancel' },
      { onPress: () => void signOut(), style: 'destructive', text: 'Sign out' },
    ]);
  }

  // The tab draws its own title under the status bar, so the empty top row of
  // the navigation bar's large title is gone. The form scrolls below it.
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Account' }} />
      <TabStateScreen header={<TabTitle title="Account" />}>
        <Host colorScheme="dark" style={{ flex: 1 }} useViewportSizeMeasurement>
          <Form>
            <Section title="Signed in as">
              <Text>{session?.user.email ?? ''}</Text>
            </Section>

            <Section
              footer={
                <Text>
                  Each Riot account has its own watchlist. Riot accounts are connected on the website.
                </Text>
              }
              title="Riot account">
              {accounts.length > 1 && selectedAccount ? (
                <Picker
                  label="Watchlist for"
                  modifiers={[pickerStyle('menu')]}
                  onSelectionChange={(id: string) => selectAccount(id)}
                  selection={selectedAccount.id}>
                  {accounts.map((account) => (
                    <Text key={account.id} modifiers={[tag(account.id)]}>
                      {account.name}
                    </Text>
                  ))}
                </Picker>
              ) : null}
              {accounts.map((account) => (
                <LabeledContent key={account.id} label={account.name}>
                  <Text>{STATUS_LABEL[account.authStatus] ?? account.authStatus}</Text>
                </LabeledContent>
              ))}
              {accounts.length === 0 ? <Text>No Riot account connected yet.</Text> : null}
              <Button
                label="Connect or manage on the website"
                onPress={() => openWebsite('/dashboard/connection')}
                systemImage="link"
              />
              <Button label="Refresh" onPress={() => void reload()} systemImage="arrow.clockwise" />
            </Section>

            <Section
              footer={
                <Text>
                  {"The website checks each Riot account's store once a day and emails you when a watched skin is in it."}
                </Text>
              }
              title="Store checks and alerts">
              <Button label="Open VAL Checker" onPress={() => openWebsite()} systemImage="safari" />
            </Section>

            <Section>
              <Button label="Sign out" onPress={confirmSignOut} role="destructive" />
            </Section>
          </Form>
        </Host>
      </TabStateScreen>
    </>
  );
}
