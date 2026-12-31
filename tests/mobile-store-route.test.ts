import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getUser, loadDailyShops } = vi.hoisted(() => ({
  getUser: vi.fn(),
  loadDailyShops: vi.fn(),
}));

vi.mock("@/src/lib/supabase/server-admin", () => ({
  createAdminSupabaseClient: () => ({ auth: { getUser } }),
}));

vi.mock("@/src/lib/storefront/daily-shop", () => ({ loadDailyShops }));

import { GET } from "@/app/api/mobile/store/route";

function request(authorization?: string) {
  return new Request("https://val-checker.test/api/mobile/store", {
    headers: authorization ? { Authorization: authorization } : {},
  });
}

const offer = {
  displayIcon: "https://media.valorant-api.com/skin.png",
  displayName: "Prime Vandal",
  price: 1775,
  skinUuid: "33333333-3333-4333-8333-333333333333",
  weaponName: "Vandal",
};

const shop = {
  bundles: [
    {
      bundleUuid: "44444444-4444-4444-8444-444444444444",
      displayIcon: null,
      displayName: "Prime",
      expiresAt: "2027-01-05T00:00:00Z",
      items: [
        {
          displayIcon: null,
          displayName: "Prime Vandal",
          price: 1775,
          skinUuid: offer.skinUuid,
        },
      ],
      otherItemCount: 2,
      totalBaseCost: 7100,
      totalDiscountedCost: 5900,
      totalDiscountPercent: 0.17,
    },
  ],
  checkedAt: "2026-12-31T00:05:00Z",
  connectionId: "11111111-1111-4111-8111-111111111111",
  expiresAt: "2027-01-01T00:00:00Z",
  label: "private label",
  nightMarket: {
    expiresAt: "2027-01-10T00:00:00Z",
    offers: [
      {
        basePrice: 1775,
        discountPercent: 30,
        discountedPrice: 1242,
        displayIcon: null,
        displayName: "Prime Vandal",
        skinUuid: offer.skinUuid,
        watched: true,
        weaponName: "Vandal",
      },
    ],
  },
  offers: [{ ...offer, tierName: "Premium", watched: true }],
  rotationDate: "2026-12-31",
};

describe("mobile store route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuses a request without a bearer token before reading anything", async () => {
    const response = await GET(request());

    expect(response.status).toBe(401);
    expect(getUser).not.toHaveBeenCalled();
    expect(loadDailyShops).not.toHaveBeenCalled();
  });

  it("refuses a token Supabase Auth does not accept", async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "invalid JWT" },
    });

    const response = await GET(request("Bearer not.a.token"));

    expect(response.status).toBe(401);
    expect(loadDailyShops).not.toHaveBeenCalled();
  });

  it("returns the verified owner's offers, bundles and night market", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    loadDailyShops.mockResolvedValue([shop]);

    const response = await GET(request("Bearer header.payload.signature"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(loadDailyShops).toHaveBeenCalledWith(expect.anything(), "user-1");
    const body = await response.json();
    expect(body.shops).toHaveLength(1);
    expect(body.shops[0]).toMatchObject({
      connectionId: shop.connectionId,
      offers: [offer],
      rotationDate: "2026-12-31",
    });
    expect(body.shops[0]).not.toHaveProperty("label");
    expect(body.shops[0].bundles[0]).toMatchObject({
      displayName: "Prime",
      otherItemCount: 2,
      totalDiscountedCost: 5900,
    });
    expect(body.shops[0].nightMarket.offers[0]).toMatchObject({
      basePrice: 1775,
      discountPercent: 30,
      price: 1242,
    });
  });

  it("returns null when no night market is running", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    loadDailyShops.mockResolvedValue([{ ...shop, bundles: [], nightMarket: null }]);

    const body = await (
      await GET(request("Bearer header.payload.signature"))
    ).json();

    expect(body.shops[0].nightMarket).toBeNull();
    expect(body.shops[0].bundles).toEqual([]);
  });

  it("redacts database failures", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    loadDailyShops.mockRejectedValue(new Error("sensitive-upstream-detail"));

    const response = await GET(request("Bearer header.payload.signature"));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Your store could not be loaded.",
    });
  });
});
