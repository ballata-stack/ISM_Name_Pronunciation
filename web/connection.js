"use strict";

// Only a login initiated here and returned by the configured school deployment can open the form.
const schoolConnection = (() => {
  const pendingKey = "ism-name:pending:";
  const tabKey = "ism-name:session";
  const statePattern = /^[0-9a-f]{64}$/;
  const requests = new Map();
  let session = null;

  function googleFrameOrigin(value) {
    const url = new URL(value);
    const host = url.hostname;
    return url.protocol === "https:" && url.origin === value &&
      (host === "script.google.com" || host === "script.googleusercontent.com" ||
       host.endsWith("-script.googleusercontent.com") || host.endsWith(".script.googleusercontent.com"));
  }

  function start(url) {
    const destination = new URL(url);
    if (destination.origin !== "https://script.google.com" || !/\/s\/[\w-]+\/exec$/.test(destination.pathname)) {
      throw new Error("School sign-in is still being configured.");
    }
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const state = Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
    try {
      const now = Date.now();
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(pendingKey) && Number(localStorage.getItem(key)) <= now) localStorage.removeItem(key);
      }
      localStorage.setItem(pendingKey + state, String(now + 20 * 60 * 1000));
      sessionStorage.removeItem(tabKey);
    } catch {
      throw new Error("Allow site storage in this browser, then try signing in again.");
    }
    destination.searchParams.set("state", state);
    location.assign(destination.href);
  }

  function restore() {
    const params = new URLSearchParams(location.hash.slice(1));
    try {
      if (params.has("state") || params.has("source")) {
        const state = params.get("state");
        const origin = params.get("source");
        const deadline = Number(localStorage.getItem(pendingKey + state));
        if (!statePattern.test(state) || !googleFrameOrigin(origin) || deadline <= Date.now() || !window.opener) return false;
        session = {state, origin, expires: Date.now() + 4 * 60 * 60 * 1000};
        sessionStorage.setItem(tabKey, JSON.stringify(session));
        localStorage.removeItem(pendingKey + state);
      } else {
        const old = JSON.parse(sessionStorage.getItem(tabKey) || "null");
        if (old && old.expires > Date.now() && statePattern.test(old.state) && googleFrameOrigin(old.origin)) session = old;
      }
      return connected();
    } catch {
      session = null;
      return false;
    } finally {
      if (location.hash) history.replaceState(null, "", location.pathname);
    }
  }

  function connected() {
    return Boolean(session && session.expires > Date.now() && window.opener && !window.opener.closed);
  }

  function forget() {
    session = null;
    try { sessionStorage.removeItem(tabKey); } catch { /* Sign-in can still be restarted. */ }
  }

  function connectionError(message) {
    const error = new Error(message);
    error.name = "SchoolConnectionError";
    return error;
  }

  function call(method, ...args) {
    if (!connected()) return Promise.reject(connectionError("Your Google sign-in tab is closed or has expired. You can download your WAV here and sign in again."));
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        requests.delete(id);
        reject(connectionError("Google did not confirm this request. Keep the Google tab open and try again. If it closed, download your WAV and sign in again."));
      }, 60000);
      requests.set(id, {resolve, reject, timer});
      try {
        window.opener.postMessage({type:"ism-form-request", state:session.state, id, method, args}, session.origin);
      } catch {
        clearTimeout(timer);
        requests.delete(id);
        reject(connectionError("The Google tab could not be reached. Sign in again."));
      }
    });
  }

  window.addEventListener("message", event => {
    const data = event.data;
    if (!session || event.source !== window.opener || event.origin !== session.origin ||
        data?.type !== "ism-form-response" || data.state !== session.state) return;
    const pending = requests.get(data.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    requests.delete(data.id);
    if (data.ok === true) pending.resolve(data.result);
    else pending.reject(new Error(typeof data.message === "string" ? data.message : "Google could not complete this request."));
  });
  return {start, restore, connected, forget, call};
})();
