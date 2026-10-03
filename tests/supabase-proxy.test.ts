import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

interface CookieToSet {
  name: string;
  options?: {
    httpOnly?: boolean;
    path?: string;
    sameSite?: "lax" | "strict" | "none";
  };
  value: string;
}

interface CookieAdapter {
  getAll(): { name: string; value: string }[];
  setAll(cookies: CookieToSet[]): void;
}

const mocks = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  getClaims: vi.fn(),
  getPublicSupabaseConfig: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: mocks.createServerClient,
}));

vi.mock("@/src/lib/supabase/public-env", () => ({
  getPublicSupabaseConfig: mocks.getPublicSupabaseConfig,
}));

import { refreshAuthSession } from "@/src/lib/supabase/proxy";

describe("Supabase auth refresh proxy", () => {
  let cookieAdapter: CookieAdapter | undefined;

  beforeEach(() => {
    cookieAdapter = undefined;
    mocks.createServerClient.mockReset();
    mocks.getClaims.mockReset();
    mocks.getPublicSupabaseConfig.mockReset();
    mocks.getPublicSupabaseConfig.mockReturnValue({
      key: "local-public-key",
      url: "http://127.0.0.1:54321",
    });
    mocks.createServerClient.mockImplementation((_url, _key, options) => {
      cookieAdapter = options.cookies as CookieAdapter;
      return { auth: { getClaims: mocks.getClaims } };
    });
  });

  it("passes request cookies through and propagates refreshed cookies", async () => {
    let cookiesRead: { name: string; value: string }[] = [];
    mocks.getClaims.mockImplementation(async () => {
      cookiesRead = cookieAdapter?.getAll() ?? [];
      cookieAdapter?.setAll([
        {
          name: "renewed-auth",
          options: { httpOnly: true, path: "/", sameSite: "lax" },
          value: "fresh-value",
        },
      ]);
      return { data: { claims: { sub: "verified-user" } } };
    });
    const request = new NextRequest("http://localhost/dashboard/profile", {
      headers: { cookie: "incoming-auth=old-value" },
    });

    const response = await refreshAuthSession(request);

    expect(cookiesRead).toContainEqual({ name: "incoming-auth", value: "old-value" });
    expect(request.cookies.get("renewed-auth")?.value).toBe("fresh-value");
    expect(response.cookies.get("renewed-auth")).toMatchObject({
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      value: "fresh-value",
    });
    expect(response.headers.get("location")).toBeNull();
    expect(mocks.createServerClient).toHaveBeenCalledWith(
      "http://127.0.0.1:54321",
      "local-public-key",
      expect.objectContaining({ cookies: expect.any(Object) }),
    );
    expect(mocks.getClaims).toHaveBeenCalledOnce();
  });

  it("preserves refreshed cookies on an unauthenticated redirect", async () => {
    mocks.getClaims.mockImplementation(async () => {
      cookieAdapter?.setAll([
        {
          name: "renewed-auth",
          options: { httpOnly: true, path: "/", sameSite: "lax" },
          value: "fresh-value",
        },
      ]);
      return { data: { claims: {} } };
    });
    const request = new NextRequest("http://localhost/dashboard/settings");

    const response = await refreshAuthSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost/sign-in?next=%2Fdashboard%2Fsettings",
    );
    expect(response.cookies.get("renewed-auth")).toMatchObject({
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      value: "fresh-value",
    });
    expect(mocks.getClaims).toHaveBeenCalledOnce();
  });

  it("persists a refresh made on a page outside the dashboard", async () => {
    // Regression: only /dashboard went through this proxy. A page such as
    // /connect/riot refreshed an expired session in a Server Component, could
    // not save the rotated refresh token, and the next request was signed out.
    mocks.getClaims.mockImplementation(async () => {
      cookieAdapter?.setAll([
        { name: "renewed-auth", options: { path: "/" }, value: "fresh-value" },
      ]);
      return { data: { claims: { sub: "verified-user" } } };
    });

    const response = await refreshAuthSession(
      new NextRequest("http://localhost/connect/riot"),
    );

    expect(response.headers.get("location")).toBeNull();
    expect(response.cookies.get("renewed-auth")?.value).toBe("fresh-value");
  });

  it("sends a signed-in visitor from the landing page to the dashboard", async () => {
    mocks.getClaims.mockImplementation(async () => {
      cookieAdapter?.setAll([
        { name: "renewed-auth", options: { path: "/" }, value: "fresh-value" },
      ]);
      return { data: { claims: { sub: "verified-user" } } };
    });

    const response = await refreshAuthSession(new NextRequest("http://localhost/"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/dashboard");
    expect(response.cookies.get("renewed-auth")?.value).toBe("fresh-value");
  });

  it("leaves public pages alone for signed-out visitors", async () => {
    mocks.getClaims.mockResolvedValue({ data: null });

    for (const path of ["/", "/sign-in", "/connect/riot"]) {
      const response = await refreshAuthSession(
        new NextRequest(`http://localhost${path}`),
      );
      expect(response.headers.get("location")).toBeNull();
    }
  });

  it("serves public pages when Supabase is not configured, but not the dashboard", async () => {
    mocks.getPublicSupabaseConfig.mockImplementation(() => {
      throw new Error("Missing environment variable: NEXT_PUBLIC_SUPABASE_URL");
    });

    const response = await refreshAuthSession(new NextRequest("http://localhost/"));
    expect(response.headers.get("location")).toBeNull();
    expect(mocks.createServerClient).not.toHaveBeenCalled();

    await expect(
      refreshAuthSession(new NextRequest("http://localhost/dashboard")),
    ).rejects.toThrow("NEXT_PUBLIC_SUPABASE_URL");
  });
});

describe("proxy matcher", () => {
  it("covers every page but not APIs, the auth callback, or static files", async () => {
    const { config } = await import("@/proxy");
    const [source] = config.matcher;
    // Next compiles the matcher with path-to-regexp; this pattern is a single
    // capture group, so a plain anchored RegExp matches the same paths.
    const matches = (path: string) => new RegExp(`^${source}$`).test(path);

    for (const path of [
      "/",
      "/sign-in",
      "/dashboard",
      "/dashboard/connection",
      "/connect/riot",
      "/connect/riot/abc",
    ]) {
      expect(matches(path), path).toBe(true);
    }
    for (const path of [
      "/api/cron/storefront",
      "/api/desktop/connect",
      "/auth/confirm",
      "/_next/static/chunks/app.js",
      "/favicon.ico",
      "/downloads/val-checker-chrome.zip",
      "/hero/prime-vandal.webp",
      "/brand/val-checker-eye-vandal.png",
    ]) {
      expect(matches(path), path).toBe(false);
    }
  });
});
