import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { createStorefrontRefreshSnapshot } from "@/src/lib/storefront/canonicalize";
import {
  extractNightMarketSkinLevelUuids,
  parseNightMarketPayload,
  parseStorefrontPayload,
} from "@/src/lib/storefront/schema";

vi.mock("server-only", () => ({}));
// Bundle art is fetched from valorant-api at render time; these tests are
// about the stored shape, so keep them off the network.
vi.mock("@/src/lib/catalog/bundle-metadata", () => ({
  loadBundleMetadata: async () => null,
}));

const CHECKED_AT = new Date("2026-08-20T00:05:00.000Z");
const SKIN_LEVEL_ITEM_TYPE_ID = "e7c63390-eda7-46e0-bb7a-a6abdacd2433";
const VP = "85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741";

function realStorefront(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(new URL("../fixtures/storefront-real.json", import.meta.url), "utf8"),
  ) as Record<string, unknown>;
}

function bonusStore(offerCount = 2) {
  return {
    BonusStoreOffers: Array.from({ length: offerCount }, (_, index) => ({
      BonusOfferID: `0000000${index}-0000-0000-0000-00000000000${index}`,
      DiscountCosts: { [VP]: 875 },
      // Riot sends the night market discount as a whole percent, unlike the
      // bundle's fractional TotalDiscountPercent.
      DiscountPercent: 47,
      IsSeen: false,
      Offer: {
        Cost: { [VP]: 1775 },
        IsDirectPurchase: true,
        OfferID: `1111111${index}-1111-1111-1111-11111111111${index}`,
        Rewards: [
          {
            ItemID: `2222222${index}-2222-2222-2222-22222222222${index}`,
            ItemTypeID: SKIN_LEVEL_ITEM_TYPE_ID,
            Quantity: 1,
          },
        ],
        StartDate: "2026-08-20T00:00:00Z",
      },
    })),
    BonusStoreRemainingDurationInSeconds: 3_600,
  };
}

describe("bundle snapshots", () => {
  it("captures every live bundle from a real storefront, featured first", () => {
    const snapshot = createStorefrontRefreshSnapshot(
      parseStorefrontPayload(realStorefront()),
      CHECKED_AT,
    );

    expect(snapshot.bundles.map((bundle) => bundle.bundleUuid)).toEqual([
      "4d368017-4f98-1e89-dbec-31abd2533eb9",
      "8d29f5fe-402a-94ee-2d67-e29b97dda6f4",
    ]);
    const [featured, second] = snapshot.bundles;
    expect(featured?.items).toHaveLength(6);
    expect(featured?.totalBaseCost).toBe(9775);
    expect(featured?.totalDiscountedCost).toBe(6700);
    expect(featured?.totalDiscountPercent).toBeCloseTo(0.315);
    expect(second?.items).toHaveLength(9);
    expect(second?.expiresAt).toBe("2026-08-24T16:38:13.000Z");
  });

  it("lists a bundle once however many places Riot repeats it", () => {
    // The real payload already repeats each bundle in Bundle, Bundles, and
    // FeaturedTileEntries; doubling the lists must still give two bundles.
    const payload = realStorefront();
    const featured = payload.FeaturedBundle as {
      Bundles: unknown[];
      FeaturedTileEntries: unknown[];
    };
    featured.Bundles = [...featured.Bundles, ...featured.Bundles];
    featured.FeaturedTileEntries = [
      ...featured.FeaturedTileEntries,
      ...featured.FeaturedTileEntries,
    ];

    const snapshot = createStorefrontRefreshSnapshot(
      parseStorefrontPayload(payload),
      CHECKED_AT,
    );

    expect(snapshot.bundles).toHaveLength(2);
  });

  it("keeps the featured bundle when Riot sends no bundle list", () => {
    const payload = realStorefront();
    const featured = payload.FeaturedBundle as {
      Bundles: unknown[];
      FeaturedTileEntries: unknown[];
    };
    featured.Bundles = [];
    featured.FeaturedTileEntries = [];

    const snapshot = createStorefrontRefreshSnapshot(
      parseStorefrontPayload(payload),
      CHECKED_AT,
    );

    expect(snapshot.bundles.map((bundle) => bundle.bundleUuid)).toEqual([
      "4d368017-4f98-1e89-dbec-31abd2533eb9",
    ]);
  });

  it("prices bundle items and keeps their skin-level ids for resolution", () => {
    const snapshot = createStorefrontRefreshSnapshot(
      parseStorefrontPayload(realStorefront()),
      CHECKED_AT,
    );
    const skinItems = snapshot.bundles
      .flatMap((bundle) => bundle.items)
      .filter((item) => item.itemTypeUuid === SKIN_LEVEL_ITEM_TYPE_ID);

    expect(skinItems.length).toBeGreaterThan(0);
    for (const item of skinItems) {
      expect(item.discountedPrice).toBeLessThanOrEqual(item.basePrice);
    }
  });
});

describe("night market snapshot", () => {
  it("captures a running night market", () => {
    const payload = { ...realStorefront(), BonusStore: bonusStore() };
    const snapshot = createStorefrontRefreshSnapshot(
      parseStorefrontPayload(payload),
      CHECKED_AT,
    );

    expect(snapshot.nightMarket?.offers).toHaveLength(2);
    expect(snapshot.nightMarket?.expiresAt).toBe("2026-08-20T01:05:00.000Z");
    const [offer] = snapshot.nightMarket?.offers ?? [];
    expect(offer?.basePrice).toBe(1775);
    expect(offer?.discountedPrice).toBe(875);
    expect(offer?.discountPercent).toBe(47);
    expect(offer?.levelUuid).toMatch(/^2222222\d-/);
  });

  it("is null when Riot is not running one", () => {
    const snapshot = createStorefrontRefreshSnapshot(
      parseStorefrontPayload(realStorefront()),
      CHECKED_AT,
    );

    expect(snapshot.nightMarket).toBeNull();
  });

  it("exposes its skin levels for catalog resolution", () => {
    const payload = { ...realStorefront(), BonusStore: bonusStore(3) };

    expect(extractNightMarketSkinLevelUuids(payload)).toHaveLength(3);
  });

  it("degrades to null instead of failing the storefront on an unknown shape", () => {
    // The night market shape was written from documentation, never observed
    // live. A wrong guess must cost the panel, not the daily check.
    const payload = {
      ...realStorefront(),
      BonusStore: { Unexpected: "shape", BonusStoreOffers: "not-an-array" },
    };

    expect(() => parseStorefrontPayload(payload)).not.toThrow();
    expect(parseNightMarketPayload(payload)).toBeNull();
    expect(
      createStorefrontRefreshSnapshot(parseStorefrontPayload(payload), CHECKED_AT)
        .nightMarket,
    ).toBeNull();
  });

  it("never lets a night market change the shop identity", () => {
    const withoutMarket = createStorefrontRefreshSnapshot(
      parseStorefrontPayload(realStorefront()),
      CHECKED_AT,
    );
    const withMarket = createStorefrontRefreshSnapshot(
      parseStorefrontPayload({ ...realStorefront(), BonusStore: bonusStore() }),
      CHECKED_AT,
    );

    expect(withMarket.shopHash).toBe(withoutMarket.shopHash);
  });
});

describe("night market visibility", () => {
  it("is dropped once Riot has closed it", async () => {
    // The stored check outlives the market: yesterday's row keeps its
    // BonusStore, so an expired one must not keep rendering.
    const { loadDailyShops } = await import("@/src/lib/storefront/daily-shop");
    const now = new Date("2026-08-20T12:00:00.000Z");
    const closed = {
      expiresAt: "2026-08-19T00:00:00.000Z",
      offers: [{ basePrice: 1775, discountPercent: 47, discountedPrice: 940, levelUuid: null, offerId: "o" }],
    };
    const running = { ...closed, expiresAt: "2026-08-21T00:00:00.000Z" };

    for (const [nightMarket, expected] of [
      [closed, null],
      [running, "shown"],
    ] as const) {
      const supabase = {
        from: (table: string) => ({
          select: () => ({
            eq: () => ({
              order: () => ({ data: [{ id: "c1", label: "A" }], error: null }),
            }),
            in: () =>
              table === "shop_checks"
                ? {
                    order: () => ({
                      data: [
                        {
                          bundle: null,
                          checked_at: "2026-08-20T00:05:00.000Z",
                          connection_id: "c1",
                          expires_at: "2026-08-21T00:00:00.000Z",
                          night_market: nightMarket,
                          offer_details: [],
                          offer_skin_uuids: [],
                          rotation_date: "2026-08-20",
                        },
                      ],
                      error: null,
                    }),
                  }
                : { data: [], error: null },
          }),
        }),
      };

      const [view] = await loadDailyShops(
        supabase as never,
        "user-id",
        now,
      );
      expect(view?.nightMarket === null ? null : "shown").toBe(expected);
    }
  });
});

describe("catalog gaps in decoration", () => {
  it("keeps the dashboard readable when bundle items are missing from the catalog", async () => {
    // Regression: the strict resolver threw UnknownSkinLevelsError for bundle
    // items absent from a partially synced catalog, which took the whole
    // dashboard down the first time a real bundle was stored.
    const { loadDailyShops } = await import("@/src/lib/storefront/daily-shop");
    const knownLevel = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const knownSkin = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
    const supabase = {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            order: () => ({ data: [{ id: "c1", label: "A" }], error: null }),
            // The watchlist read is select().eq().in().in()
            in: () => ({ in: () => ({ data: [], error: null }) }),
          }),
          in: () => {
            if (table === "shop_checks") {
              return {
                order: () => ({
                  data: [
                    {
                      bundle: {
                        bundleUuid: "cccccccc-3333-4333-8333-cccccccccccc",
                        expiresAt: "2026-08-22T00:00:00.000Z",
                        items: [
                          { amount: 1, basePrice: 4350, discountedPrice: 3350, itemTypeUuid: "e7c63390-eda7-46e0-bb7a-a6abdacd2433", itemUuid: knownLevel },
                          { amount: 1, basePrice: 1775, discountedPrice: 1275, itemTypeUuid: "e7c63390-eda7-46e0-bb7a-a6abdacd2433", itemUuid: "dddddddd-4444-4444-8444-dddddddddddd" },
                        ],
                        totalBaseCost: 6125,
                        totalDiscountedCost: 4625,
                        totalDiscountPercent: 0.24,
                      },
                      checked_at: "2026-08-21T05:36:50.000Z",
                      connection_id: "c1",
                      expires_at: "2026-08-22T00:00:00.000Z",
                      night_market: null,
                      offer_details: [],
                      offer_skin_uuids: [],
                      rotation_date: "2026-08-21",
                    },
                  ],
                  error: null,
                }),
              };
            }
            if (table === "skin_levels") {
              // Only one of the two bundle items exists in the catalog.
              return { data: [{ level_uuid: knownLevel, skin_uuid: knownSkin }], error: null };
            }
            if (table === "skins") {
              return { data: [{ content_tier_uuid: null, display_icon: "icon.png", display_name: "Known Skin", skin_uuid: knownSkin, weapon_uuid: null }], error: null };
            }
            return { data: [], error: null };
          },
        }),
      }),
    };

    const views = await loadDailyShops(
      supabase as never,
      "user-id",
      new Date("2026-08-21T06:00:00.000Z"),
    );

    expect(views).toHaveLength(1);
    // This row predates multiple bundles: one bare object, read as a list.
    expect(views[0]?.bundles).toHaveLength(1);
    expect(views[0]?.bundles[0]?.items).toHaveLength(1);
    expect(views[0]?.bundles[0]?.items[0]?.displayName).toBe("Known Skin");
    // The unresolvable item is still counted, not silently erased.
    expect(views[0]?.bundles[0]?.otherItemCount).toBe(1);
  });
});

describe("stored bundle lists", () => {
  function bundle(bundleUuid: string, expiresAt: string) {
    return {
      bundleUuid,
      expiresAt,
      items: [],
      totalBaseCost: 7100,
      totalDiscountedCost: 4975,
      totalDiscountPercent: 0.3,
    };
  }

  function supabaseWithBundleColumn(bundleColumn: unknown) {
    return {
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            order: () => ({ data: [{ id: "c1", label: "A" }], error: null }),
            in: () => ({ in: () => ({ data: [], error: null }) }),
          }),
          in: () =>
            table === "shop_checks"
              ? {
                  order: () => ({
                    data: [
                      {
                        bundle: bundleColumn,
                        checked_at: "2026-08-21T05:36:50.000Z",
                        connection_id: "c1",
                        expires_at: "2026-08-22T00:00:00.000Z",
                        night_market: null,
                        offer_details: [],
                        offer_skin_uuids: [],
                        rotation_date: "2026-08-21",
                      },
                    ],
                    error: null,
                  }),
                }
              : { data: [], error: null },
        }),
      }),
    };
  }

  it("shows every bundle still on sale, in stored order", async () => {
    const { loadDailyShops } = await import("@/src/lib/storefront/daily-shop");
    const views = await loadDailyShops(
      supabaseWithBundleColumn([
        bundle("aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", "2026-08-24T00:00:00.000Z"),
        // Left the store before this read; the stored check outlived it.
        bundle("bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb", "2026-08-21T05:59:00.000Z"),
        bundle("cccccccc-3333-4333-8333-cccccccccccc", "2026-09-01T00:00:00.000Z"),
      ]) as never,
      "user-id",
      new Date("2026-08-21T06:00:00.000Z"),
    );

    expect(views[0]?.bundles.map((view) => view.bundleUuid)).toEqual([
      "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      "cccccccc-3333-4333-8333-cccccccccccc",
    ]);
  });

  it("skips malformed entries rather than failing the dashboard", async () => {
    const { loadDailyShops } = await import("@/src/lib/storefront/daily-shop");
    const views = await loadDailyShops(
      supabaseWithBundleColumn([
        { bundleUuid: 42 },
        bundle("aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", "2026-08-24T00:00:00.000Z"),
      ]) as never,
      "user-id",
      new Date("2026-08-21T06:00:00.000Z"),
    );

    expect(views[0]?.bundles).toHaveLength(1);
  });

  it("has no bundles when the column is empty", async () => {
    const { loadDailyShops } = await import("@/src/lib/storefront/daily-shop");
    const views = await loadDailyShops(
      supabaseWithBundleColumn(null) as never,
      "user-id",
      new Date("2026-08-21T06:00:00.000Z"),
    );

    expect(views[0]?.bundles).toEqual([]);
  });
});
