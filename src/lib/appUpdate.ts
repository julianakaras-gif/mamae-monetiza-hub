// Keeps the published app on the newest version without ever dropping a message:
// the page reloads by itself only when nothing is being typed or awaited.
import { useEffect, useSyncExternalStore } from "react";

const SW_PATH = "/sw.js";
const CHECK_INTERVAL_MS = 30_000;

/* ---------- "is she in the middle of something?" ---------- */

const busyFlags = new Set<string>();

export function setBusy(key: string, on: boolean) {
  if (on) busyFlags.add(key);
  else busyFlags.delete(key);
}

/** Marks the app as busy (typing a draft, waiting for a robot, building a file) while `on` is true. */
export function useBusy(key: string, on: boolean) {
  useEffect(() => {
    setBusy(key, on);
    return () => setBusy(key, false);
  }, [key, on]);
}

const TEXT_INPUT_TYPES = new Set(["text", "email", "password", "search", "tel", "url", "number", ""]);

/** True when there is text that a reload would throw away. */
export function hasUnsentText(doc: Document = document): boolean {
  const active = doc.activeElement as HTMLElement | null;
  if (active) {
    if (active.isContentEditable && (active.textContent ?? "").trim() !== "") return true;
    if (
      active instanceof HTMLInputElement &&
      TEXT_INPUT_TYPES.has((active.getAttribute("type") ?? "").toLowerCase()) &&
      active.value.trim() !== ""
    ) {
      return true;
    }
  }
  return Array.from(doc.querySelectorAll("textarea")).some((t) => !t.disabled && t.value.trim() !== "");
}

/** The one rule: reload alone only when nothing is being typed or awaited. */
export function canReloadNow(doc: Document = document): boolean {
  return busyFlags.size === 0 && !hasUnsentText(doc);
}

/* ---------- where the offline worker may run ---------- */

const LOVABLE_PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const LOVABLE_DEV_LABEL = /^project--.+-dev$/;
const LOVABLE_HOSTS = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"];

/** Previews and editors never keep an offline copy; only the published app does. */
export function isPreviewHostname(rawHostname: string): boolean {
  const hostname = rawHostname.toLowerCase();
  const label = hostname.split(".")[0];
  if (LOVABLE_HOSTS.some((h) => hostname.endsWith(h))) {
    if (LOVABLE_PREVIEW_LABEL.test(label) || LOVABLE_DEV_LABEL.test(label)) return true;
  }
  return ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some(
    (h) => hostname === h || hostname.endsWith(`.${h}`),
  );
}

function isInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

async function unregisterAppWorkers() {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((r) => {
          const url = (r.active ?? r.waiting ?? r.installing)?.scriptURL;
          return !!url && new URL(url).pathname === SW_PATH;
        })
        .map((r) => r.unregister()),
    );
  } catch {
    /* nothing to clean */
  }
}

/* ---------- new version ---------- */

let updateReady = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while a new version is waiting for the learner to finish what she is doing. */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(subscribe, () => updateReady, () => false);
}

export function applyUpdate() {
  window.location.reload();
}

function onNewVersion() {
  if (canReloadNow()) {
    applyUpdate();
    return;
  }
  updateReady = true;
  listeners.forEach((l) => l());
}

export function initAppUpdates() {
  if (!("serviceWorker" in navigator)) return;

  const refused =
    !import.meta.env.PROD ||
    isInIframe() ||
    isPreviewHostname(window.location.hostname) ||
    new URLSearchParams(window.location.search).get("sw") === "off";
  if (refused) {
    void unregisterAppWorkers();
    return;
  }

  // The very first worker of a new visitor also "takes control"; that is not an update.
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    onNewVersion();
  });

  let registration: ServiceWorkerRegistration | undefined;
  let lastCheck = 0;
  const check = () => {
    if (!registration || !navigator.onLine) return;
    const now = Date.now();
    if (now - lastCheck < CHECK_INTERVAL_MS) return;
    lastCheck = now;
    registration.update().catch(() => {});
  };

  const register = async () => {
    try {
      registration = await navigator.serviceWorker.register(SW_PATH, { updateViaCache: "none" });
      check();
    } catch {
      /* the app keeps working without the offline copy */
    }
  };

  if (document.readyState === "complete") void register();
  else window.addEventListener("load", () => void register(), { once: true });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (updateReady && canReloadNow()) applyUpdate();
    else check();
  });
  window.addEventListener("online", check);
}
