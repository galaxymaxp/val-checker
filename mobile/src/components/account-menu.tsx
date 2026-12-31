import { Button, Host, Menu, Section } from '@expo/ui/swift-ui';

import { useWatchlist } from '@/lib/watchlist-store';

/**
 * A native header menu for switching Riot accounts. Each Riot account has its
 * own watchlist, as on the website. Hidden when there is only one account.
 */
export function AccountMenu() {
  const { accounts, selectAccount, selectedAccount } = useWatchlist();

  if (accounts.length < 2 || !selectedAccount) return null;

  return (
    <Host matchContents>
      <Menu label={selectedAccount.name} systemImage="person.2">
        <Section title="Watchlist for">
          {accounts.map((account) => (
            <Button
              key={account.id}
              label={account.name}
              onPress={() => selectAccount(account.id)}
              systemImage={account.id === selectedAccount.id ? 'checkmark' : undefined}
            />
          ))}
        </Section>
      </Menu>
    </Host>
  );
}
