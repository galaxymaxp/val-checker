import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getUser, loadRiotAccountsWithClient } = vi.hoisted(() => ({
  getUser: vi.fn(),
  loadRiotAccountsWithClient: vi.fn(),
}));

vi.mock("@/src/lib/supabase/server-admin", () => ({
  createAdminSupabaseClient: () => ({ auth: { getUser } }),
}));

vi.mock("@/src/lib/riot/connection-state", () => ({
  loadRiotAccountsWithClient,
}));

import { GET } from "@/app/api/mobile/riot-accounts/route";

function request(authorization?: string) {
  return new Request("https://val-checker.test/api/mobile/riot-accounts", {
    headers: authorization ? { Authorization: authorization } : {},
  });
}

describe("mobile Riot accounts route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuses a request without a bearer token before reading anything", async () => {
    const response = await GET(request());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Please sign in again.",
    });
    expect(getUser).not.toHaveBeenCalled();
    expect(loadRiotAccountsWithClient).not.toHaveBeenCalled();
  });

  it("refuses a token Supabase Auth does not accept", async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "invalid JWT" },
    });

    const response = await GET(request("Bearer not.a.token"));

    expect(response.status).toBe(401);
    expect(loadRiotAccountsWithClient).not.toHaveBeenCalled();
  });

  it("returns only presentation fields for the verified owner", async () => {
    getUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    loadRiotAccountsWithClient.mockResolvedValue([
      {
        authStatus: "CONNECTED",
        connectedAt: "2026-12-01T00:00:00Z",
        gameName: "PlayerOne",
        id: "11111111-1111-4111-8111-111111111111",
        label: null,
        lastRefreshAt: null,
        region: "ap",
        tagLine: "SEA",
      },
      {
        authStatus: "REAUTH_REQUIRED",
        connectedAt: "2026-12-02T00:00:00Z",
        gameName: null,
        id: "22222222-2222-4222-8222-222222222222",
        label: null,
        lastRefreshAt: null,
        region: null,
        tagLine: null,
      },
    ]);

    const response = await GET(request("Bearer header.payload.signature"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(getUser).toHaveBeenCalledWith("header.payload.signature");
    expect(loadRiotAccountsWithClient).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
    );
    await expect(response.json()).resolves.toEqual({
      accounts: [
        {
          authStatus: "CONNECTED",
          id: "11111111-1111-4111-8111-111111111111",
          name: "PlayerOne#SEA",
          region: "ap",
        },
        {
          authStatus: "REAUTH_REQUIRED",
          id: "22222222-2222-4222-8222-222222222222",
          name: "Riot account 2",
          region: null,
        },
      ],
    });
  });

  it("redacts database failures", async () => {
    getUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    loadRiotAccountsWithClient.mockRejectedValue(
      new Error("sensitive-upstream-detail"),
    );

    const response = await GET(request("Bearer header.payload.signature"));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Your Riot accounts could not be loaded.",
    });
  });
});
