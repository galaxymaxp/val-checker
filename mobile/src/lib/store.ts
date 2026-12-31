import { config } from './config';
import { requireSupabase } from './supabase';
import { SignInRequiredError } from './watchlist';

/**
 * Stores the website already recorded. It checks each Riot account once a day;
 * reading them here never contacts Riot.
 */

export interface StoreOffer {
  readonly displayIcon: string | null;
  readonly displayName: string;
  readonly price: number | null;
  readonly skinUuid: string | null;
  readonly weaponName: string | null;
}

export interface NightMarketOffer extends StoreOffer {
  readonly basePrice: number | null;
  readonly discountPercent: number;
}

export interface Bundle {
  readonly bundleUuid: string;
  readonly displayIcon: string | null;
  readonly displayName: string | null;
  readonly expiresAt: string;
  readonly items: readonly Omit<StoreOffer, 'weaponName'>[];
  /** Buddies, sprays and cards, which the catalog does not hold. */
  readonly otherItemCount: number;
  readonly totalBaseCost: number | null;
  readonly totalDiscountedCost: number | null;
}

export interface Shop {
  readonly bundles: readonly Bundle[];
  readonly checkedAt: string;
  readonly connectionId: string;
  readonly expiresAt: string | null;
  readonly nightMarket: {
    readonly expiresAt: string;
    readonly offers: readonly NightMarketOffer[];
  } | null;
  readonly offers: readonly StoreOffer[];
  readonly rotationDate: string;
}

export async function loadShop(connectionId: string): Promise<Shop | null> {
  if (!config) throw new Error('VAL Checker is not configured.');

  const { data } = await requireSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new SignInRequiredError();

  const response = await fetch(`${config.websiteUrl}/api/mobile/store`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });

  if (response.status === 401) throw new SignInRequiredError();
  if (!response.ok) throw new Error('Your store could not be loaded.');

  const body = (await response.json()) as { shops?: unknown };
  if (!Array.isArray(body.shops)) throw new Error('Your store could not be loaded.');

  return (body.shops as Shop[]).find((shop) => shop.connectionId === connectionId) ?? null;
}
