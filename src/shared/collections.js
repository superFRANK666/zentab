// No Chrome APIs here. The preview, the service worker and tests use the same rules.
import { NEWTAB_COLLECTION_SLOTS } from "./constants.js";

export const LIMITS = Object.freeze({
  collections: 100,
  links: 200,
  name: 64,
  title: 240,
  url: 8192,
  bytes: 2 * 1024 * 1024,
  batch: 20
});

const format = "zentab-collections";
const invalid = "Invalid collection backup.";
const tooLarge = "Collections exceed the 2 MB limit.";
const conflict = "This collection changed. Close this dialog and try again.";

export function webUrl(value) {
  if (typeof value !== "string" || value.length > LIMITS.url ||
      !/^https?:\/\//i.test(value) || /[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.href.length > LIMITS.url) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function captureCandidates(tabs) {
  const seen = new Set();
  const links = [];
  for (const tab of tabs) {
    if (tab.incognito || !Number.isSafeInteger(tab.id) || tab.id < 0) continue;
    const url = webUrl(tab.pendingUrl || tab.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const navigating = tab.pendingUrl && tab.url && webUrl(tab.url) !== url;
    const title = (navigating ? "" : tab.title?.trim()) || new URL(url).hostname;
    links.push({ id: tab.id, title: title.slice(0, LIMITS.title), url });
  }
  return links;
}

// A tab can navigate, move to another window, or close while its preview is open.
// Never save an unseen replacement page in its place.
export function selectedLinks(selection, liveTabs) {
  if (!Array.isArray(selection) || !selection.length || selection.length > LIMITS.links) {
    throw new Error("Choose between 1 and 200 pages.");
  }
  const byId = new Map(liveTabs.map(tab => [tab.id, tab]));
  const tabs = selection.map(({ id, url }) => {
    const tab = byId.get(id);
    if (!tab || tab.incognito || !url || webUrl(tab.pendingUrl || tab.url) !== url) {
      throw new Error("A tab changed. Close this dialog and select the pages again.");
    }
    return tab;
  });
  return captureCandidates(tabs).map(({ title, url }) => ({ title, url }));
}

function validName(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > LIMITS.name) {
    throw new Error("Use a name between 1 and 64 characters.");
  }
  return value.trim();
}

function uniqueLinks(links) {
  const seen = new Set();
  return links.filter(({ url }) => {
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

function parseEntry(value) {
  if (!Array.isArray(value?.links) || !value.links.length || value.links.length > LIMITS.links) {
    throw new Error("Choose between 1 and 200 pages.");
  }
  const name = validName(value.name);
  const links = value.links.map(link => {
    const url = webUrl(link?.url);
    if (!url || typeof link.title !== "string" || link.title.length > LIMITS.title) {
      throw new Error("Only valid HTTP and HTTPS pages without embedded credentials are supported.");
    }
    return { title: link.title.trim() || new URL(url).hostname.slice(0, LIMITS.title), url };
  });
  return { name, links: uniqueLinks(links) };
}

function checkSize(value) {
  if (new TextEncoder().encode(value).byteLength > LIMITS.bytes) throw new Error(tooLarge);
}

export function validateLibrary(entries) {
  if (!Array.isArray(entries)) throw new Error(invalid);
  if (entries.length > LIMITS.collections) throw new Error("Keep up to 100 collections.");
  const ids = new Set();
  const normalized = entries.map(entry => {
    const { id, revision, updatedAt } = entry || {};
    if (typeof id !== "string" || !id || ids.has(id) || !Number.isSafeInteger(revision) ||
        revision < 1 || !Number.isSafeInteger(updatedAt) || !Number.isFinite(new Date(updatedAt).getTime())) {
      throw new Error("Saved collections could not be read.");
    }
    ids.add(id);
    return { id, revision, updatedAt, pinned: entry.pinned === true, ...parseEntry(entry) };
  });
  // URL encoding, default titles and local fields can increase the byte size.
  // Count the exact representation to be stored so it can always be read back.
  checkSize(JSON.stringify(normalized));
  return normalized;
}

export function pinnedFirst(entries) {
  return [...entries.filter(item => item.pinned), ...entries.filter(item => !item.pinned)];
}

export function collectionIndex(entries) {
  return pinnedFirst(entries).map(({ id, name, links, pinned }) => ({ id, name, count: links.length, pinned }));
}

export function getCollection(entries, { id, revision }) {
  const entry = entries.find(item => item.id === id);
  if (!entry || entry.revision !== revision) throw new Error(conflict);
  return entry;
}

function createEntry(name, links) {
  return {
    id: crypto.randomUUID(), revision: 1, updatedAt: Date.now(),
    name: validName(name), links
  };
}

// Return a fresh list for one atomic storage write. Revision checks apply per
// collection so that unrelated edits in different windows can both succeed.
export function editCollection(entries, action, newLinks) {
  let entry;
  if (action.kind === "create") {
    entry = createEntry(action.name, newLinks);
  } else {
    const current = getCollection(entries, action);
    entry = { ...current, revision: current.revision + 1, updatedAt: Date.now() };
    switch (action.kind) {
      case "togglePin":
        if (!current.pinned && entries.filter(item => item.pinned).length >= NEWTAB_COLLECTION_SLOTS) {
          throw new Error("Unpin one of the three collections on your new tab first.");
        }
        entry.pinned = !current.pinned;
        break;
      case "append":
        entry.links = uniqueLinks([...current.links, ...newLinks]);
        if (entry.links.length === current.links.length) throw new Error("These pages are already saved here.");
        break;
      case "rename":
        entry.name = validName(action.name);
        break;
      case "remove":
        entry.links = current.links.filter(link => link.url !== action.url);
        if (!entry.links.length) throw new Error("Delete the collection to remove its last page.");
        if (entry.links.length === current.links.length) throw new Error(conflict);
        break;
      case "delete":
        return entries.filter(item => item.id !== current.id);
      default:
        throw new Error("Unknown collection action.");
    }
  }
  return validateLibrary([entry, ...entries.filter(item => item.id !== entry.id)]);
}

export function exportCollections(entries) {
  const collections = entries.map(({ name, links }) => ({ name, links }));
  const data = JSON.stringify({ format, version: 1, collections });
  checkSize(data);
  return data;
}

// This is an optional copy for sharing. The collection name, host and path
// are still visible, so the caller must preview the exact links before export.
export function compactCollection({ name, links }) {
  const shortened = links.map(link => {
    const url = new URL(link.url);
    url.search = "";
    url.hash = "";
    return { title: url.hostname.slice(0, LIMITS.title), url: url.href };
  });
  return { name, links: uniqueLinks(shortened) };
}

function signature({ name, links }) {
  return JSON.stringify([name, links.map(link => link.url)]);
}

export function importCollections(entries, text) {
  if (typeof text !== "string") throw new Error(invalid);
  checkSize(text);
  let backup;
  try {
    backup = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error(invalid);
  }
  if (backup?.format !== format || backup.version !== 1 || !Array.isArray(backup.collections) ||
      !backup.collections.length || backup.collections.length > LIMITS.collections) throw new Error(invalid);
  const known = new Set(entries.map(signature));
  const added = [];
  for (const value of backup.collections) {
    const { name, links } = parseEntry(value);
    const key = signature({ name, links });
    if (known.has(key)) continue;
    known.add(key);
    added.push(createEntry(name, links));
  }
  return {
    entries: validateLibrary([...added, ...entries]),
    added,
    skipped: backup.collections.length - added.length
  };
}

// Resolve every requested page against the saved revision. Clients cannot supply
// arbitrary addresses, and an empty selection must never mean “open all”.
export function restoreLinks(entry, { url, urls }) {
  if (url !== undefined && urls !== undefined) throw new Error("Page unavailable.");
  if (url === undefined && urls === undefined) return entry.links;
  const wanted = url === undefined ? urls : [url];
  if (!Array.isArray(wanted) || !wanted.length || wanted.length > entry.links.length) {
    throw new Error("Page unavailable.");
  }
  const requested = new Set(wanted);
  const result = entry.links.filter(link => requested.has(link.url));
  if (result.length !== wanted.length) throw new Error("Page unavailable.");
  return result;
}

// Match complete, normalized addresses. Query strings and fragments may point to
// different documents. Check pending navigations too, before the new page loads.
export function planRestore(links, tabs) {
  const open = new Map();
  for (const tab of tabs) {
    const url = webUrl(tab.pendingUrl || tab.url);
    if (url && !open.has(url)) open.set(url, tab.id);
  }
  const missing = [];
  const existing = [];
  for (const { url } of links) {
    if (open.has(url)) existing.push(open.get(url));
    else missing.push(url);
  }
  return { existing, next: missing.slice(0, LIMITS.batch), remaining: Math.max(0, missing.length - LIMITS.batch) };
}
