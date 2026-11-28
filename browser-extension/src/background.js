import { classifyRiotAuthCallback } from "./auth-callback.js";
import { browserApi, hasRiotHostAccess } from "./browser-api.js";

// Replaced with the hosted app origin by scripts/build-extension.mjs.
const APP_ORIGIN = "__VAL_CHECKER_APP_ORIGIN__";
const CONNECT_API = `${APP_ORIGIN}/api/desktop/connect`;
const RIOT_AUTH_URL =
  "https://auth.riotgames.com/authorize" +
  "?redirect_uri=https%3A%2F%2Fplayvalorant.com%2Fopt_in" +
  "&client_id=play-valorant-web-prod" +
  "&response_type=token%20id_token&nonce=1&scope=account%20openid";
const JOB_TTL_MS = 5 * 60 * 1000;
const JOBS_KEY = "riotConnectJobs";
// The last start attempt's steps, so a stalled attempt can be diagnosed by
// reading session storage from the service worker's DevTools. Holds step
// names and browser error messages only: never the pairing token, cookies, or
// Riot URLs.
const TRACE_KEY = "riotConnectTrace";
// Browser calls that should answer at once. A call that never settles must
// not leave the user waiting on a Riot tab that will never open.
const BROWSER_CALL_TIMEOUT_MS = 10_000;
const ALARM_PREFIX = "riot-connect:";
const SESSION_PROOF_COOKIE_NAMES = new Set([
  "ssid",
  "clid",
  "csid",
  "sub",
  "asid",
  "did",
]);
const processingTabs = new Set();

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validStartPayload(value) {
  return (
    isRecord(value) &&
    typeof value.requestId === "string" &&
    value.requestId.length >= 16 &&
    value.requestId.length <= 128 &&
    typeof value.token === "string" &&
    value.token.length >= 32 &&
    value.token.length <= 128 &&
    (value.region === undefined || typeof value.region === "string") &&
    (value.label === undefined || typeof value.label === "string") &&
    (value.connectionId === undefined || typeof value.connectionId === "string")
  );
}

function normalizeSameSite(value) {
  switch (value) {
    case "strict":
      return "strict";
    case "lax":
      return "lax";
    case "no_restriction":
      return "no_restriction";
    default:
      return undefined;
  }
}

function toCanonicalCookie(cookie) {
  const mapped = {
    domain: cookie.domain,
    hostOnly: cookie.hostOnly,
    httpOnly: cookie.httpOnly,
    name: cookie.name,
    path: cookie.path || "/",
    secure: cookie.secure,
    value: cookie.value,
  };
  if (typeof cookie.expirationDate === "number") {
    mapped.expires = cookie.expirationDate;
  }
  const sameSite = normalizeSameSite(cookie.sameSite);
  if (sameSite) {
    mapped.sameSite = sameSite;
  }
  return mapped;
}

async function readJobs() {
  const stored = await browserApi.storage.session.get(JOBS_KEY);
  return isRecord(stored[JOBS_KEY]) ? stored[JOBS_KEY] : {};
}

async function writeJobs(jobs) {
  await browserApi.storage.session.set({ [JOBS_KEY]: jobs });
}

async function findJobByRiotTab(tabId) {
  const jobs = await readJobs();
  for (const [requestId, job] of Object.entries(jobs)) {
    if (isRecord(job) && job.riotTabId === tabId) {
      return { job, jobs, requestId };
    }
  }
  return null;
}

async function notifyResult(job, requestId, ok, reason) {
  try {
    await browserApi.tabs.sendMessage(job.originTabId, {
      ok,
      reason,
      requestId,
      type: "VAL_CHECKER_RIOT_CONNECT_RESULT",
    });
  } catch {
    // The originating VAL Checker tab may have been closed.
  }
}

async function removeJob(requestId, jobs) {
  delete jobs[requestId];
  await writeJobs(jobs);
  await browserApi.alarms.clear(`${ALARM_PREFIX}${requestId}`);
}

async function finishJob(requestId, job, jobs, ok, reason) {
  await removeJob(requestId, jobs);
  await notifyResult(job, requestId, ok, reason);
  try {
    await browserApi.tabs.remove(job.riotTabId);
  } catch {
    // The Riot tab may already have been closed by the user.
  }
  try {
    await browserApi.tabs.update(job.originTabId, { active: true });
  } catch {
    // Returning focus is convenience only.
  }
}

async function captureAndSubmit(requestId, job, jobs) {
  let cookies;
  try {
    cookies = await browserApi.cookies.getAll({ domain: "riotgames.com" });
  } catch {
    await finishJob(requestId, job, jobs, false, "capture-failed");
    return;
  }

  const riotCookies = cookies.filter((cookie) => {
    const domain = cookie.domain.replace(/^\./, "");
    return domain === "riotgames.com" || domain.endsWith(".riotgames.com");
  });
  const hasSessionProof = riotCookies.some((cookie) =>
    SESSION_PROOF_COOKIE_NAMES.has(cookie.name),
  );
  if (!hasSessionProof) {
    await finishJob(requestId, job, jobs, false, "capture-failed");
    return;
  }

  const submission = {
    connectionId: job.connectionId,
    jar: JSON.stringify(riotCookies.map(toCanonicalCookie)),
    label: job.label,
    region: job.region,
    token: job.token,
  };

  try {
    const response = await fetch(CONNECT_API, {
      body: JSON.stringify(submission),
      cache: "no-store",
      credentials: "omit",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      method: "POST",
      redirect: "error",
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !isRecord(result) || result.ok !== true) {
      await finishJob(
        requestId,
        job,
        jobs,
        false,
        response.status === 401 ? "expired" : "connect-failed",
      );
      return;
    }
  } catch {
    await finishJob(requestId, job, jobs, false, "connect-failed");
    return;
  }

  await finishJob(requestId, job, jobs, true);
}

async function handleRiotCallback(tabId, outcome) {
  if (
    (outcome !== "completed" && outcome !== "denied") ||
    processingTabs.has(tabId)
  ) {
    return;
  }

  processingTabs.add(tabId);
  try {
    const match = await findJobByRiotTab(tabId);
    if (!match) return;
    if (outcome === "denied") {
      await finishJob(match.requestId, match.job, match.jobs, false, "denied");
      return;
    }
    await captureAndSubmit(match.requestId, match.job, match.jobs);
  } finally {
    processingTabs.delete(tabId);
  }
}

function withTimeout(promise, step) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${step} did not answer`)),
        BROWSER_CALL_TIMEOUT_MS,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

async function trace(requestId, step, detail) {
  try {
    const stored = await browserApi.storage.session.get(TRACE_KEY);
    const current = stored[TRACE_KEY];
    const steps =
      isRecord(current) && current.request === requestId.slice(0, 8)
        ? current.steps
        : [];
    await browserApi.storage.session.set({
      [TRACE_KEY]: {
        request: requestId.slice(0, 8),
        steps: [
          ...steps,
          detail === undefined
            ? { at: Date.now(), step }
            : { at: Date.now(), detail: String(detail).slice(0, 200), step },
        ],
      },
    });
  } catch {
    // Tracing is diagnostic only and must never block a connection.
  }
}

async function notifyStarted(originTabId, requestId) {
  try {
    await browserApi.tabs.sendMessage(originTabId, {
      requestId,
      type: "VAL_CHECKER_RIOT_CONNECT_STARTED",
    });
  } catch {
    // The page also times out on its own if this acknowledgement is lost.
  }
}

async function startConnect(payload, sender) {
  const originTabId = sender.tab?.id;
  const requestId = isRecord(payload) ? payload.requestId : undefined;
  // Every early exit reports a reason. A silent return leaves the page waiting
  // for a Riot tab that never opens, with nothing to act on.
  const reject = async (reason, detail) => {
    if (typeof requestId === "string") {
      await trace(requestId, `rejected:${reason}`, detail);
    }
    if (originTabId !== undefined && typeof requestId === "string") {
      await notifyResult({ originTabId }, requestId, false, reason);
    }
  };

  if (!validStartPayload(payload)) {
    await reject("invalid-request");
    return;
  }
  if (
    originTabId === undefined ||
    sender.tab.url === undefined ||
    !sender.tab.url.startsWith(`${APP_ORIGIN}/`)
  ) {
    await reject("wrong-origin");
    return;
  }
  await trace(requestId, "received");

  // Firefox can install the add-on without granting the Riot host permissions.
  // Opening the Riot tab without them would sign the user in and then fail at
  // capture, so the request stops here with an actionable reason instead.
  let hostAccess;
  try {
    hostAccess = await withTimeout(hasRiotHostAccess(), "permissions.contains");
  } catch (error) {
    await reject("open-failed", error instanceof Error ? error.message : error);
    return;
  }
  if (!hostAccess) {
    await reject("permissions-needed");
    return;
  }
  await trace(requestId, "host-access");

  // Create the tab before navigating so the owner-bound job exists even when
  // an existing Riot session redirects to the callback immediately. The
  // window is named explicitly: a worker's default window is the last focused
  // one, which can be another window than the page's, and an opener must share
  // the new tab's window.
  let riotTab;
  try {
    riotTab = await withTimeout(
      browserApi.tabs.create({
        active: true,
        openerTabId: originTabId,
        url: "about:blank",
        windowId: sender.tab.windowId,
      }),
      "tabs.create",
    );
  } catch (error) {
    await reject("open-failed", error instanceof Error ? error.message : error);
    return;
  }
  if (riotTab.id === undefined) {
    await reject("open-failed", "tab has no id");
    return;
  }
  await trace(requestId, "tab-created");

  const jobs = await readJobs();
  jobs[payload.requestId] = {
    connectionId: payload.connectionId,
    deadline: Date.now() + JOB_TTL_MS,
    label: payload.label,
    originTabId: sender.tab.id,
    region: payload.region,
    riotTabId: riotTab.id,
    token: payload.token,
  };
  await writeJobs(jobs);
  await browserApi.alarms.create(`${ALARM_PREFIX}${payload.requestId}`, {
    delayInMinutes: JOB_TTL_MS / 60_000,
  });

  await trace(requestId, "job-saved");

  try {
    await browserApi.tabs.update(riotTab.id, { url: RIOT_AUTH_URL });
  } catch (error) {
    await trace(
      requestId,
      "rejected:open-failed",
      error instanceof Error ? error.message : error,
    );
    await finishJob(
      payload.requestId,
      jobs[payload.requestId],
      jobs,
      false,
      "open-failed",
    );
    return;
  }
  await trace(requestId, "riot-opened");
  await notifyStarted(originTabId, requestId);
}

browserApi.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "VAL_CHECKER_RIOT_CONNECT_START") {
    void startConnect(message.payload, sender).catch(async (error) => {
      if (
        validStartPayload(message.payload) &&
        sender.tab?.id !== undefined
      ) {
        await trace(
          message.payload.requestId,
          "rejected:open-failed",
          error instanceof Error ? error.message : error,
        );
        await notifyResult(
          { originTabId: sender.tab.id },
          message.payload.requestId,
          false,
          "open-failed",
        );
      }
    });
    return;
  }

  if (
    message?.type === "VAL_CHECKER_RIOT_CALLBACK_OBSERVED" &&
    sender.tab?.id !== undefined
  ) {
    // Reclassify the trusted tab URL in the worker. The callback content
    // script never forwards the fragment or any token material.
    const outcome = classifyRiotAuthCallback(sender.tab.url);
    if (outcome === message.outcome) {
      void handleRiotCallback(sender.tab.id, outcome);
    }
  }
});

browserApi.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const url = changeInfo.url ?? tab.url;
  const outcome = classifyRiotAuthCallback(url);
  if (outcome) void handleRiotCallback(tabId, outcome);
});

browserApi.tabs.onRemoved.addListener((tabId) => {
  void findJobByRiotTab(tabId).then(async (match) => {
    if (!match) return;
    await removeJob(match.requestId, match.jobs);
    await notifyResult(
      match.job,
      match.requestId,
      false,
      "cancelled",
    );
  });
});

browserApi.alarms.onAlarm.addListener((alarm) => {
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  const requestId = alarm.name.slice(ALARM_PREFIX.length);
  void readJobs().then(async (jobs) => {
    const job = jobs[requestId];
    if (!isRecord(job)) return;
    await finishJob(requestId, job, jobs, false, "expired");
  });
});
