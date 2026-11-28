import { describe, expect, it } from "vitest";

import { publicUrl } from "@/src/lib/http/public-url";

function request(url: string, headers: Record<string, string> = {}) {
  return new Request(url, { headers });
}

describe("publicUrl", () => {
  it("uses the Host header and forwarded scheme instead of the bind address", () => {
    expect(
      publicUrl(
        "/dashboard",
        request("http://0.0.0.0:8080/auth/confirm", {
          host: "val-checker.example.run.app",
          "x-forwarded-proto": "https",
        }),
      ).href,
    ).toBe("https://val-checker.example.run.app/dashboard");
  });

  it("keeps the request scheme and port for local development", () => {
    expect(
      publicUrl(
        "/sign-in",
        request("http://localhost:3000/auth/confirm", { host: "localhost:3000" }),
      ).href,
    ).toBe("http://localhost:3000/sign-in");
  });

  it("ignores X-Forwarded-Host, which any client can set", () => {
    expect(
      publicUrl(
        "/dashboard",
        request("http://0.0.0.0:8080/auth/confirm", {
          host: "val-checker.example.run.app",
          "x-forwarded-host": "attacker.example",
          "x-forwarded-proto": "https",
        }),
      ).host,
    ).toBe("val-checker.example.run.app");
  });

  it("falls back to the request URL for a malformed Host or unknown scheme", () => {
    expect(
      publicUrl(
        "/dashboard",
        request("http://localhost/auth/confirm", {
          host: "evil.example/path",
          "x-forwarded-proto": "https",
        }),
      ).href,
    ).toBe("http://localhost/dashboard");
    expect(
      publicUrl(
        "/dashboard",
        request("http://localhost/auth/confirm", {
          host: "localhost",
          "x-forwarded-proto": "javascript",
        }),
      ).href,
    ).toBe("http://localhost/dashboard");
  });
});
