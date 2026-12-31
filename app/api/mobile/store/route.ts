import {
  mobileBearerToken,
  mobileJson,
  mobileUnauthorized,
  verifyMobileUser,
} from "@/src/lib/mobile/request";
import { loadDailyShops } from "@/src/lib/storefront/daily-shop";
import { createAdminSupabaseClient } from "@/src/lib/supabase/server-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The stored storefront of each Riot account this login has connected: daily
 * offers, bundles still on sale, and the night market while it is running.
 *
 * Read only, and the same data the dashboard shows. It never contacts Riot, so
 * opening the app cannot use up an account's one store check per day.
 * shop_checks stays service-role only; see the riot-accounts route for how the
 * owner is verified.
 */
export async function GET(request: Request): Promise<Response> {
  const token = mobileBearerToken(request);

  if (!token) {
    return mobileUnauthorized();
  }

  try {
    const admin = createAdminSupabaseClient();
    const userId = await verifyMobileUser(admin, token);

    if (!userId) {
      return mobileUnauthorized();
    }

    const shops = await loadDailyShops(admin, userId);

    return mobileJson(
      {
        shops: shops.map((shop) => ({
          bundles: shop.bundles.map((bundle) => ({
            bundleUuid: bundle.bundleUuid,
            displayIcon: bundle.displayIcon,
            displayName: bundle.displayName,
            expiresAt: bundle.expiresAt,
            items: bundle.items.map((item) => ({
              displayIcon: item.displayIcon,
              displayName: item.displayName,
              price: item.price,
              skinUuid: item.skinUuid,
            })),
            otherItemCount: bundle.otherItemCount,
            totalBaseCost: bundle.totalBaseCost,
            totalDiscountedCost: bundle.totalDiscountedCost,
          })),
          checkedAt: shop.checkedAt,
          connectionId: shop.connectionId,
          expiresAt: shop.expiresAt,
          nightMarket: shop.nightMarket
            ? {
                expiresAt: shop.nightMarket.expiresAt,
                offers: shop.nightMarket.offers.map((offer) => ({
                  basePrice: offer.basePrice,
                  discountPercent: offer.discountPercent,
                  displayIcon: offer.displayIcon,
                  displayName: offer.displayName,
                  price: offer.discountedPrice,
                  skinUuid: offer.skinUuid,
                  weaponName: offer.weaponName,
                })),
              }
            : null,
          offers: shop.offers.map((offer) => ({
            displayIcon: offer.displayIcon,
            displayName: offer.displayName,
            price: offer.price,
            skinUuid: offer.skinUuid,
            weaponName: offer.weaponName,
          })),
          rotationDate: shop.rotationDate,
        })),
      },
      200,
    );
  } catch {
    return mobileJson({ error: "Your store could not be loaded." }, 503);
  }
}
