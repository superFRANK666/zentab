import { SEARCH_ENGINES } from "./constants.js";

export function sendRuntimeMessage(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        const error = chrome.runtime.lastError;
        if (error) {
          resolve({ ok: false, error: error.message });
          return;
        }
        resolve(response || { ok: false, error: "No response from Zentab." });
      });
    } catch (error) {
      resolve({ ok: false, error: error.message || String(error) });
    }
  });
}

export function isProbablyUrl(value) {
  const input = String(value || "").trim();
  if (!input) return false;
  if (/^(https?:\/\/|file:\/\/|chrome:\/\/|edge:\/\/|about:)/i.test(input)) return true;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(input)) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(input)) return true;
  if (/\s/.test(input)) return false;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/.*)?$/i.test(input);
}

export function toNavigationUrl(value, engine = "google") {
  const input = String(value || "").trim();
  if (!input) return "about:blank";
  if (isProbablyUrl(input)) {
    if (/^(https?:\/\/|file:\/\/|chrome:\/\/|edge:\/\/|about:)/i.test(input)) {
      return input;
    }
    const scheme = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(input) ? "http" : "https";
    return `${scheme}://${input}`;
  }
  const base = Object.hasOwn(SEARCH_ENGINES, engine) ? SEARCH_ENGINES[engine] : SEARCH_ENGINES.google;
  return `${base}${encodeURIComponent(input)}`;
}

export function cleanTitle(tab) {
  if (!tab) return "Untitled";
  return tab.title || tab.pendingUrl || tab.url || "Untitled";
}

export function displayUrl(url = "") {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0] || "New tab";
  }
}
