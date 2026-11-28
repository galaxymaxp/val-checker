import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGIN_TOKEN = "__VAL_CHECKER_APP_ORIGIN__";
const TOKEN = "t".repeat(43);

type Listener = (message: unknown, sender: unknown) => unknown;

function fakeBrowser(overrides: { createTab?: () => Promise<unknown> } = {}) {
  const session: Record<string, unknown> = {};
  const sent: Array<{ tabId: number; message: Record<string, unknown> }> = [];
  const created: unknown[] = [];
  const updated: unknown[] = [];
  let onMessage: Listener | undefined;
  const event = () => ({ addListener: vi.fn() });

  const api = {
    alarms: { clear: vi.fn(async () => true), create: vi.fn(async () => {}), onAlarm: event() },
    cookies: { getAll: vi.fn(async () => []) },
    permissions: { contains: vi.fn(async () => true) },
    runtime: {
      onMessage: {
        addListener: (listener: Listener) => {
          onMessage = listener;
        },
      },
    },
    storage: {
      session: {
        get: vi.fn(async (key: string) => (key in session ? { [key]: session[key] } : {})),
        set: vi.fn(async (values: Record<string, unknown>) => {
          Object.assign(session, structuredClone(values));
        }),
      },
    },
    tabs: {
      create: vi.fn(
        overrides.createTab ??
          (async (options: unknown) => {
            created.push(options);
            return { id: 77 };
          }),
      ),
      onRemoved: event(),
      onUpdated: event(),
      remove: vi.fn(async () => {}),
      sendMessage: vi.fn(async (tabId: number, message: Record<string, unknown>) => {
        sent.push({ message, tabId });
      }),
      update: vi.fn(async (...args: unknown[]) => {
        updated.push(args);
      }),
    },
  };

  return {
    api,
    created,
    dispatch: (message: unknown, sender: unknown) => onMessage?.(message, sender),
    sent,
    session,
    updated,
  };
}

function start(payload: Record<string, unknown>) {
  return {
    payload: {
      connectionId: "7b145185-bf5e-4443-8ac7-bf3e8413e2f7",
      region: "ap",
      requestId: "11111111-2222-3333-4444-555555555555",
      token: TOKEN,
      ...payload,
    },
    type: "VAL_CHECKER_RIOT_CONNECT_START",
  };
}

const sender = {
  tab: { id: 5, url: `${ORIGIN_TOKEN}/dashboard/connection`, windowId: 9 },
};

async function settle(check: () => void) {
  await vi.waitFor(check, { interval: 5, timeout: 2_000 });
}

describe("extension start handler", () => {
  let fake: ReturnType<typeof fakeBrowser>;

  async function load(overrides?: Parameters<typeof fakeBrowser>[0]) {
    fake = fakeBrowser(overrides);
    vi.stubGlobal("browser", fake.api);
    vi.resetModules();
    // @ts-expect-error -- untyped extension worker, loaded for its listeners.
    await import("../browser-extension/src/background.js");
  }

  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens Riot in the page's own window and confirms it started", async () => {
    await load();
    fake.dispatch(start({}), sender);

    await settle(() =>
      expect(fake.sent.map(({ message }) => message.type)).toContain(
        "VAL_CHECKER_RIOT_CONNECT_STARTED",
      ),
    );
    expect(fake.created[0]).toMatchObject({
      openerTabId: 5,
      url: "about:blank",
      windowId: 9,
    });
    expect(fake.updated[0]).toEqual([
      77,
      { url: expect.stringContaining("https://auth.riotgames.com/authorize") },
    ]);

    const trace = fake.session.riotConnectTrace as {
      steps: Array<{ step: string }>;
    };
    expect(trace.steps.map(({ step }) => step)).toEqual([
      "received",
      "host-access",
      "tab-created",
      "job-saved",
      "riot-opened",
    ]);
    expect(JSON.stringify(trace)).not.toContain(TOKEN);
  });

  it("reports a rejected request instead of returning silently", async () => {
    await load();
    fake.dispatch(start({ label: null }), sender);

    await settle(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0]).toEqual({
      message: expect.objectContaining({
        ok: false,
        reason: "invalid-request",
        type: "VAL_CHECKER_RIOT_CONNECT_RESULT",
      }),
      tabId: 5,
    });
    expect(fake.api.tabs.create).not.toHaveBeenCalled();
  });

  it("reports a page on another origin", async () => {
    await load();
    fake.dispatch(start({}), {
      tab: { id: 5, url: "https://val-checker-three.vercel.app/dashboard", windowId: 9 },
    });

    await settle(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0].message).toMatchObject({ ok: false, reason: "wrong-origin" });
  });

  it("reports a tab that could not be created, with the browser's reason traced", async () => {
    await load({
      createTab: async () => {
        throw new Error("Tabs cannot be edited right now");
      },
    });
    fake.dispatch(start({}), sender);

    await settle(() => expect(fake.sent).toHaveLength(1));
    expect(fake.sent[0].message).toMatchObject({ ok: false, reason: "open-failed" });
    const trace = fake.session.riotConnectTrace as {
      steps: Array<{ detail?: string; step: string }>;
    };
    expect(trace.steps.at(-1)).toEqual(
      expect.objectContaining({
        detail: "Tabs cannot be edited right now",
        step: "rejected:open-failed",
      }),
    );
  });

  it("gives up on a browser call that never answers", async () => {
    vi.useFakeTimers();
    await load({ createTab: () => new Promise(() => {}) });
    fake.dispatch(start({}), sender);

    await vi.advanceTimersByTimeAsync(10_000);

    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0].message).toMatchObject({ ok: false, reason: "open-failed" });
    vi.useRealTimers();
  });
});
