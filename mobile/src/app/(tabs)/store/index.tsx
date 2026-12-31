import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { Link, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { useAccountMenu } from '@/components/account-menu';
import { CardPressable } from '@/components/card-pressable';
import { ErrorState, Loading, NoRiotAccount, Unavailable } from '@/components/states';
import { useAsync } from '@/hooks/use-async';
import { loadOfferTiers, type Tier } from '@/lib/catalog';
import { loadShop, type Bundle, type Shop } from '@/lib/store';
import { palette, radius } from '@/lib/theme';
import { useWatchlist } from '@/lib/watchlist-store';

const MINUTE = 60_000;

/** Today's store for the selected Riot account, as the website last saw it. */
export default function Store() {
  const accountMenu = useAccountMenu();
  const { accounts, accountsError, loading, reload, selectedAccount } = useWatchlist();
  const accountId = selectedAccount?.id ?? null;
  const shop = useAsync(
    () => (accountId ? loadShop(accountId) : Promise.resolve(null)),
    [accountId],
  );
  const reloadShop = shop.reload;
  const now = useNow();

  // The store changes daily, so coming back to the app looks for a newer one.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') reloadShop();
    });
    return () => subscription.remove();
  }, [reloadShop]);

  let body;
  if (loading && accounts.length === 0) {
    body = <Loading />;
  } else if (accountsError && accounts.length === 0) {
    body = <ErrorState message={accountsError} onRetry={() => void reload()} />;
  } else if (!selectedAccount) {
    body = <NoRiotAccount />;
  } else if (shop.loading && !shop.data) {
    body = <Loading />;
  } else if (shop.error && !shop.data) {
    body = <ErrorState message={shop.error} onRetry={reloadShop} />;
  } else if (!shop.data) {
    body = (
      <Unavailable
        action={{ label: 'Check again', onPress: reloadShop }}
        description={
          selectedAccount.authStatus === 'CONNECTED'
            ? 'The website checks this Riot account once a day. Its first store will show up here.'
            : 'Reconnect this Riot account on the website, and its store will show up here.'
        }
        systemImage="cart"
        title="No store yet"
      />
    );
  } else {
    body = (
      <ShopView now={now} onRefresh={reloadShop} refreshing={shop.refreshing} shop={shop.data} />
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerRight: accountMenu, title: 'Store' }} />
      {body}
    </>
  );
}

function ShopView({
  now,
  onRefresh,
  refreshing,
  shop,
}: {
  readonly now: number;
  readonly onRefresh: () => void;
  readonly refreshing: boolean;
  readonly shop: Shop;
}) {
  const { width } = useWindowDimensions();
  const columns = width >= 700 ? 4 : 2;
  const current = shop.expiresAt === null || Date.parse(shop.expiresAt) > now;
  const bundles = shop.bundles.filter((bundle) => Date.parse(bundle.expiresAt) > now);
  const nightMarket =
    shop.nightMarket && Date.parse(shop.nightMarket.expiresAt) > now ? shop.nightMarket : null;

  // Optional catalog metadata must never hold up the store or its prices.
  const ids = [...shop.offers, ...(nightMarket?.offers ?? [])]
    .flatMap((offer) => offer.skinUuid ? [offer.skinUuid] : []);
  const tiers = useAsync(() => loadOfferTiers(ids), ids);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          onRefresh={onRefresh}
          refreshing={refreshing}
          tintColor={palette.textMuted}
        />
      }>
      <SectionHeader
        detail={current && shop.expiresAt ? `Ends in ${timeLeft(shop.expiresAt, now)}` : null}
        title={current ? 'Daily offers' : `Store from ${day(`${shop.rotationDate}T00:00:00Z`)}`}
      />
      {current ? null : (
        <Text style={styles.note}>
          This store has ended. The website has not recorded a newer one for this account yet.
        </Text>
      )}
      <Grid columns={columns}>
        {shop.offers.map((offer, index) => (
          <OfferCard key={`${offer.skinUuid}-${index}`} {...offer} tier={tiers.data?.get(offer.skinUuid ?? '')} />
        ))}
      </Grid>

      {nightMarket ? (
        <>
          <SectionHeader
            detail={`Ends in ${timeLeft(nightMarket.expiresAt, now)}`}
            title="Night Market"
          />
          <Grid columns={columns}>
            {nightMarket.offers.map((offer, index) => (
              <OfferCard key={`${offer.skinUuid}-${index}`} {...offer} tier={tiers.data?.get(offer.skinUuid ?? '')} />
            ))}
          </Grid>
        </>
      ) : null}

      {bundles.length > 0 ? (
        <>
          {bundles.length > 1 ? <SectionHeader detail={null} title="Bundles" /> : null}
          {bundles.map((bundle) => (
            <BundleCard bundle={bundle} key={bundle.bundleUuid} now={now} />
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function Countdown({ text }: { readonly text: string }) {
  const label = <Text style={styles.detail}>{text}</Text>;
  return isLiquidGlassAvailable() ? (
    <GlassView style={styles.timer}>{label}</GlassView>
  ) : (
    <View style={[styles.timer, styles.timerFallback]}>{label}</View>
  );
}

function SectionHeader({ detail, title }: { readonly detail: string | null; readonly title: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {detail ? <Countdown text={detail} /> : null}
    </View>
  );
}

function Grid({ children, columns }: { readonly children: ReactNode[]; readonly columns: number }) {
  return (
    <View style={styles.grid}>
      {children.map((child, index) => (
        <View key={index} style={[styles.cell, { width: `${100 / columns}%` }]}>
          {child}
        </View>
      ))}
    </View>
  );
}

function OfferCard({
  basePrice = null,
  discountPercent = 0,
  displayIcon,
  displayName,
  price,
  skinUuid,
  tier,
  weaponName,
}: {
  readonly basePrice?: number | null;
  readonly discountPercent?: number;
  readonly displayIcon: string | null;
  readonly displayName: string;
  readonly price: number | null;
  readonly skinUuid: string | null;
  readonly tier?: Tier;
  readonly weaponName: string | null;
}) {
  const { isWatched } = useWatchlist();
  const watched = skinUuid !== null && isWatched(skinUuid);

  const card = (
    <CardPressable
      accessibilityLabel={[displayName, tier?.name, vp(price), discountPercent ? discountPercent + '% off' : null, watched ? 'on your watchlist' : null]
        .filter(Boolean)
        .join(', ')}
      accessibilityRole={skinUuid ? 'button' : undefined}
      disabled={!skinUuid}
      style={watched ? { ...styles.card, ...styles.watched } : styles.card}>
      <View style={[styles.art, tier?.color ? { backgroundColor: tier.color.slice(0, 7) + '14' } : null]}>
        {displayIcon ? (
          <Image
            contentFit="contain"
            source={{ uri: displayIcon }}
            style={styles.offerImage}
            transition={160}
          />
        ) : (
          <Text style={{ color: palette.textMuted, textAlign: 'center' }}>No artwork</Text>
        )}
      </View>
      <View style={styles.caption}>
        <Text numberOfLines={1} style={styles.weapon}>{weaponName ?? 'Weapon skin'}</Text>
        <Text numberOfLines={2} style={styles.name}>
          {displayName}
        </Text>
        <View style={styles.priceRow}>
          {tier && !discountPercent ? <Text style={styles.edition}>{tier.name}</Text> : null}
          {price !== null ? <Text style={styles.price}>{vp(price)}</Text> : null}
          {basePrice !== null && basePrice !== price ? (
            <Text style={styles.was}>{basePrice.toLocaleString()}</Text>
          ) : null}
          {discountPercent > 0 ? (
            <Text style={styles.discount}>−{Math.round(discountPercent)}%</Text>
          ) : null}
        </View>
      </View>
      {watched ? (
        <View style={styles.badge}>
          <SymbolView name="star.fill" size={13} tintColor={palette.background} />
        </View>
      ) : null}
    </CardPressable>
  );

  if (!skinUuid) return card;
  return (
    <Link asChild href={{ params: { skinUuid }, pathname: '/store/skin/[skinUuid]' }}>
      <Link.Trigger withAppleZoom>{card}</Link.Trigger>
    </Link>
  );
}

function BundleCard({ bundle, now }: { readonly bundle: Bundle; readonly now: number }) {
  const discounted =
    bundle.totalBaseCost !== null && bundle.totalBaseCost !== bundle.totalDiscountedCost;

  return (
    <View style={styles.bundle}>
      {bundle.displayIcon ? (
        <Image
          contentFit="cover"
          source={{ uri: bundle.displayIcon }}
          style={styles.bundleArt}
          transition={200}
        />
      ) : null}
      <View style={styles.bundleBody}>
        <Text style={styles.weapon}>Featured bundle</Text>
        <View style={styles.bundleHeader}>
          <Text accessibilityRole="header" style={styles.bundleName}>
            {bundle.displayName ?? 'Bundle'}
          </Text>
          <Text style={styles.detail}>{timeLeft(bundle.expiresAt, now)} left</Text>
        </View>
        {bundle.totalDiscountedCost !== null ? (
          <View style={styles.priceRow}>
            <Text style={styles.price}>{vp(bundle.totalDiscountedCost)}</Text>
            {discounted ? (
              <Text style={styles.was}>{bundle.totalBaseCost?.toLocaleString()}</Text>
            ) : null}
          </View>
        ) : null}
        {bundle.items.map((item, index) => (
          <BundleRow item={item} key={`${item.skinUuid}-${index}`} />
        ))}
        {bundle.otherItemCount > 0 ? (
          <Text style={styles.detail}>
            Plus {bundle.otherItemCount} other {bundle.otherItemCount === 1 ? 'item' : 'items'},
            such as buddies, sprays or cards
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function BundleRow({ item }: { readonly item: Bundle['items'][number] }) {
  const { isWatched } = useWatchlist();
  if (!item.skinUuid) return null;

  return (
    <Link
      asChild
      href={{ params: { skinUuid: item.skinUuid }, pathname: '/store/skin/[skinUuid]' }}>
      <CardPressable
        accessibilityRole="button"
        style={styles.bundleRow}>
        <View style={styles.bundleRowArt}>
          {item.displayIcon ? (
            <Image
              contentFit="contain"
              source={{ uri: item.displayIcon }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </View>
        <Text numberOfLines={1} style={styles.bundleRowName}>
          {item.displayName}
        </Text>
        {isWatched(item.skinUuid) ? (
          <SymbolView name="star.fill" size={13} tintColor={palette.tint} />
        ) : null}
        {item.price !== null ? <Text style={styles.detail}>{vp(item.price)}</Text> : null}
      </CardPressable>
    </Link>
  );
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function vp(price: number | null): string | null {
  return price === null ? null : `${price.toLocaleString()} VP`;
}

function timeLeft(expiresAt: string, now: number): string {
  const minutes = Math.max(1, Math.ceil((Date.parse(expiresAt) - now) / MINUTE));
  const days = Math.floor(minutes / 1_440);
  const hours = Math.floor((minutes % 1_440) / 60);
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

function day(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

const styles = StyleSheet.create({
  art: { aspectRatio: 0.94, justifyContent: 'center' },
  offerImage: { width: '88%', height: '90%', alignSelf: 'center' },
  edition: { color: palette.textMuted, fontSize: 12, flexGrow: 1 },
  timer: { borderRadius: 24, paddingHorizontal: 12, paddingVertical: 6 },
  timerFallback: { borderColor: palette.line, borderWidth: 1, backgroundColor: palette.card },
  caption: {
    backgroundColor: palette.inset,
    borderTopColor: palette.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    flex: 1,
    padding: 12,
  },
  weapon: {
    color: palette.textMuted,
    fontSize: 11,
    letterSpacing: 1,
    marginBottom: 3,
    textTransform: 'uppercase',
  },
  badge: {
    alignItems: 'center',
    backgroundColor: palette.tint,
    borderRadius: 12,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: 8,
    top: 8,
    width: 24,
  },
  bundle: {
    backgroundColor: palette.card,
    borderColor: palette.line,
    borderCurve: 'continuous',
    borderRadius: radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
    marginHorizontal: 6,
    overflow: 'hidden',
  },
  bundleArt: { ...StyleSheet.absoluteFill, opacity: 0.26 },
  bundleBody: { gap: 8, padding: 16 },
  bundleHeader: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  bundleName: { color: palette.text, flexShrink: 1, fontSize: 20, fontWeight: '700' },
  bundleRow: { alignItems: 'center', backgroundColor: 'rgba(8,9,11,0.76)', borderRadius: 22, flexDirection: 'row', gap: 8, minHeight: 44, paddingHorizontal: 12 },
  bundleRowArt: { height: 32, width: 50 },
  bundleRowName: { color: palette.text, flex: 1, fontSize: 15 },
  card: {
    backgroundColor: palette.card,
    borderColor: palette.line,
    borderCurve: 'continuous',
    borderRadius: radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    overflow: 'hidden',
  },
  cell: { padding: 6 },
  content: { paddingBottom: 32, paddingHorizontal: 10 },
  detail: { color: palette.textMuted, fontSize: 13, fontVariant: ['tabular-nums'] },
  discount: { color: palette.text, fontSize: 13, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  name: { flexGrow: 1, color: palette.text, fontSize: 15, fontWeight: '600', lineHeight: 20, minHeight: 20 },
  note: { color: palette.textMuted, fontSize: 13, lineHeight: 18, paddingHorizontal: 6 },
  price: { color: palette.text, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '600' },
  priceRow: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  sectionHeader: {
    alignItems: 'center',
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  sectionTitle: { color: palette.text, flexShrink: 1, fontSize: 20, fontWeight: '700' },
  was: { color: palette.textMuted, fontSize: 13, textDecorationLine: 'line-through' },
  watched: { borderColor: palette.tint, borderWidth: 1 },
});
