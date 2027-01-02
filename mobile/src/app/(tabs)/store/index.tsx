import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { Link, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccountMenu } from '@/components/account-menu';
import { CardPressable } from '@/components/card-pressable';
import { ErrorState, NoRiotAccount, Unavailable } from '@/components/states';
import { WatchedBadge } from '@/components/watched-badge';
import { useTextSizeStep } from '@/hooks/use-text-size';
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

  // The Store draws its own large title right under the status bar, like the
  // App Store's Today tab, instead of the navigation bar's empty top row.
  const header = <StoreTitle menu={accountMenu} />;

  let body;
  if (loading && accounts.length === 0) {
    body = <StoreSkeleton header={header} />;
  } else if (accountsError && accounts.length === 0) {
    body = (
      <StateScreen header={header}>
        <ErrorState message={accountsError} onRetry={() => void reload()} />
      </StateScreen>
    );
  } else if (!selectedAccount) {
    body = (
      <StateScreen header={header}>
        <NoRiotAccount />
      </StateScreen>
    );
  } else if (shop.loading && !shop.data) {
    body = <StoreSkeleton header={header} />;
  } else if (shop.error && !shop.data) {
    body = (
      <StateScreen header={header}>
        <ErrorState message={shop.error} onRetry={reloadShop} />
      </StateScreen>
    );
  } else if (!shop.data) {
    body = (
      <StateScreen header={header}>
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
      </StateScreen>
    );
  } else {
    body = (
      <ShopView
        header={header}
        now={now}
        onRefresh={reloadShop}
        refreshing={shop.refreshing}
        shop={shop.data}
      />
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Store' }} />
      {body}
      <StatusBarScrim />
    </>
  );
}

/** The large "Store" title, with the Riot account menu beside it when there is a choice. */
function StoreTitle({ menu }: { readonly menu: (() => ReactNode) | undefined }) {
  return (
    <View style={styles.titleRow}>
      <Text accessibilityRole="header" style={styles.largeTitle}>
        Store
      </Text>
      {menu ? menu() : null}
    </View>
  );
}

/** Empty, error and no-account views, under the same title as the store itself. */
function StateScreen({ children, header }: { readonly children: ReactNode; readonly header: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.stateScreen, { paddingTop: insets.top }]}>
      {header}
      {children}
    </View>
  );
}

/**
 * Without a navigation bar nothing covers the status bar, so content scrolling
 * under the clock gets a dark band to sit behind.
 */
function StatusBarScrim() {
  const insets = useSafeAreaInsets();
  return <View pointerEvents="none" style={[styles.scrim, { height: insets.top }]} />;
}

/**
 * Placeholder cards in the store's own layout while it loads, gently pulsing.
 * With Reduce Motion on they hold still.
 */
function StoreSkeleton({ header }: { readonly header: ReactNode }) {
  const { width } = useWindowDimensions();
  const textStep = useTextSizeStep();
  const columns = width >= 700 ? 4 - textStep : textStep === 2 ? 1 : 2;
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    pulse.set(withRepeat(withTiming(1, { duration: 850 }), -1, true));
  }, [pulse, reduceMotion]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: 0.55 + pulse.get() * 0.45 }));

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      scrollEnabled={false}>
      {header}
      <View
        accessibilityLabel="Loading today's store"
        accessibilityRole="progressbar"
        accessible>
        <View style={styles.sectionHeader}>
          <Animated.View style={[styles.skeletonLine, { width: 132 }, pulseStyle]} />
          <Animated.View style={[styles.skeletonPill, pulseStyle]} />
        </View>
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((index) => (
            <View key={index} style={[styles.cell, { width: `${100 / columns}%` }]}>
              <Animated.View style={[styles.card, pulseStyle]}>
                <View style={styles.art} />
                <View style={[styles.caption, styles.skeletonCaption]}>
                  <View style={[styles.skeletonLine, { height: 10, width: '40%' }]} />
                  <View style={[styles.skeletonLine, { width: '75%' }]} />
                  <View style={[styles.skeletonLine, { height: 10, width: '55%' }]} />
                </View>
              </Animated.View>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

function ShopView({
  header,
  now,
  onRefresh,
  refreshing,
  shop,
}: {
  readonly header: ReactNode;
  readonly now: number;
  readonly onRefresh: () => void;
  readonly refreshing: boolean;
  readonly shop: Shop;
}) {
  const { width } = useWindowDimensions();
  // One offer per row at the accessibility text sizes, so names and prices fit.
  const textStep = useTextSizeStep();
  const columns = width >= 700 ? 4 - textStep : textStep === 2 ? 1 : 2;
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
      {header}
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
          <Grid columns={columns} startIndex={shop.offers.length}>
            {nightMarket.offers.map((offer, index) => (
              <OfferCard key={`${offer.skinUuid}-${index}`} {...offer} tier={tiers.data?.get(offer.skinUuid ?? '')} />
            ))}
          </Grid>
        </>
      ) : null}

      {bundles.length > 0 ? (
        <>
          {bundles.length > 1 ? <SectionHeader detail={null} title="Bundles" /> : null}
          {bundles.map((bundle, index) => (
            <Animated.View
              entering={cardEntrance(shop.offers.length + nightMarketCount(nightMarket) + index)}
              key={bundle.bundleUuid}>
              <BundleCard bundle={bundle} now={now} />
            </Animated.View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function Countdown({ text }: { readonly text: string }) {
  const label = <Text style={styles.detail}>{text}</Text>;
  // One VoiceOver element with the whole sentence, not a bare "3h 2m".
  return isLiquidGlassAvailable() ? (
    <GlassView accessibilityLabel={text} accessible style={styles.timer}>
      {label}
    </GlassView>
  ) : (
    <View accessibilityLabel={text} accessible style={[styles.timer, styles.timerFallback]}>
      {label}
    </View>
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

/**
 * The cards rise into place one after another when the store first shows, on
 * a soft spring. Pull-to-refresh and coming back to the app keep them still,
 * and Reduce Motion turns the entrance off.
 */
function cardEntrance(index: number) {
  return FadeInDown.delay(Math.min(index, 8) * 55)
    .springify()
    .damping(18)
    .stiffness(170)
    .reduceMotion(ReduceMotion.System);
}

function nightMarketCount(nightMarket: Shop['nightMarket']): number {
  return nightMarket?.offers.length ?? 0;
}

function Grid({
  children,
  columns,
  startIndex = 0,
}: {
  readonly children: ReactNode[];
  readonly columns: number;
  readonly startIndex?: number;
}) {
  return (
    <View style={styles.grid}>
      {children.map((child, index) => (
        <Animated.View
          entering={cardEntrance(startIndex + index)}
          key={index}
          style={[styles.cell, { width: `${100 / columns}%` }]}>
          {child}
        </Animated.View>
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
  const { isWatched, selectedAccount, toggle } = useWatchlist();
  const watched = skinUuid !== null && isWatched(skinUuid);

  async function onToggle() {
    if (!skinUuid) return;
    const error = await toggle(skinUuid);
    if (error) Alert.alert('Watchlist not updated', error);
  }

  const card = (
    <CardPressable
      accessibilityActions={
        skinUuid && selectedAccount
          ? [{ label: watched ? 'Stop watching' : 'Watch', name: 'toggleWatch' }]
          : undefined
      }
      accessibilityHint={skinUuid ? 'Opens the skin' : undefined}
      accessibilityLabel={[displayName, tier?.name, vp(price), discountPercent ? discountPercent + '% off' : null, watched ? 'on your watchlist' : null]
        .filter(Boolean)
        .join(', ')}
      accessibilityRole={skinUuid ? 'button' : undefined}
      disabled={!skinUuid}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'toggleWatch') void onToggle();
      }}
      style={watched ? { ...styles.card, ...styles.watched } : styles.card}>
      <View style={[styles.art, tier?.color ? { backgroundColor: tier.color.slice(0, 7) + '14' } : null]}>
        {displayIcon ? (
          <Image
            contentFit="contain"
            accessible={false}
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
      <WatchedBadge watched={watched} />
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
  const watched = isWatched(item.skinUuid);

  return (
    <Link
      asChild
      href={{ params: { skinUuid: item.skinUuid }, pathname: '/store/skin/[skinUuid]' }}>
      <CardPressable
        accessibilityHint="Opens the skin"
        accessibilityLabel={[item.displayName, vp(item.price), watched ? 'on your watchlist' : null]
          .filter(Boolean)
          .join(', ')}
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
        {watched ? (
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
    fontSize: 12,
    letterSpacing: 0.8,
    marginBottom: 3,
    textTransform: 'uppercase',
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
  bundleRow: {
    alignItems: 'center',
    backgroundColor: 'rgba(8,9,11,0.76)',
    borderCurve: 'continuous',
    borderRadius: 22,
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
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
  name: { flexGrow: 1, color: palette.text, fontSize: 15, fontWeight: '600' },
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
  largeTitle: { color: palette.text, flexShrink: 1, fontSize: 34, fontWeight: '700' },
  scrim: {
    backgroundColor: 'rgba(8,9,11,0.94)',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  sectionTitle: { color: palette.text, flexShrink: 1, fontSize: 20, fontWeight: '700' },
  skeletonCaption: { gap: 8 },
  skeletonLine: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 6, height: 14 },
  skeletonPill: { backgroundColor: palette.card, borderRadius: 24, height: 30, width: 128 },
  stateScreen: { backgroundColor: palette.background, flex: 1 },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    minHeight: 52,
    paddingBottom: 4,
    paddingHorizontal: 6,
    paddingTop: 4,
  },
  was: { color: palette.textMuted, fontSize: 13, textDecorationLine: 'line-through' },
  watched: { borderColor: palette.tint, borderWidth: 1 },
});
