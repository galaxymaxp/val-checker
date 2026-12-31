import { Button, Host, Menu, Section } from '@expo/ui/swift-ui';

import { useWatchlist } from '@/lib/watchlist-store';

/**
 * A native header menu for switching Riot accounts. Each Riot account has its
 * own watchlist, as on the website.
 */
function AccountMenu() {
  const { accounts, selectAccount, selectedAccount } = useWatchlist();

  if (!selectedAccount) return null;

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

/**
 * The headerRight option for a screen: the menu when there are accounts to
 * switch between, otherwise nothing. iOS draws a glass button around any
 * header item, even an empty one, so the option itself has to be absent.
 */
export function useAccountMenu() {
  const { accounts, selectedAccount } = useWatchlist();
  return accounts.length > 1 && selectedAccount ? () => <AccountMenu /> : undefined;
}
