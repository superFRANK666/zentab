import { SEARCH_ENGINES } from "./constants.js";

export const { sendRuntimeMessage, displayUrl } = globalThis.ZenBridge;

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
