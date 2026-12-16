import assert from "node:assert/strict";
import test from "node:test";
import {
  LIMITS, captureCandidates, collectionIndex, compactCollection, editCollection, exportCollections, importCollections,
  planRestore, restoreLinks, selectedLinks, validateLibrary, webUrl
} from "../src/shared/collections.js";

const a = { title: "海岸", url: "https://coast.example/article#map" };
const b = { title: "Study", url: "https://studio.example/doc?q=trees" };
const sample = () => editCollection([], { kind: "create", name: "  研究  " }, [a, b]);
const edit = (entry, kind, extra) => ({ id: entry.id, revision: entry.revision, kind, ...extra });

test("capture only regular web pages, retaining tab order and unique normalized addresses", () => {
  const tabs = [
    { id: 1, url: "chrome://settings/" },
    { id: 2, url: "HTTPS://HOST.example:443" },
    { id: 3, url: "https://host.example/" },
    { id: 4, incognito: true, ...b },
    { id: 5, url: "https://private.example/", pendingUrl: a.url, title: "Previous private page" }
  ];
  assert.deepEqual(captureCandidates(tabs), [
    { id: 2, url: "https://host.example/", title: "host.example" },
    { id: 5, url: a.url, title: "coast.example" }
  ]);
  assert.deepEqual(selectedLinks([{ id: 5, url: a.url, title: "other" }], tabs), [{ url: a.url, title: "coast.example" }]);
  assert.throws(() => selectedLinks([{ id: 5, url: b.url }], tabs), /tab changed/);
  assert.throws(() => selectedLinks([{ id: 4, url: b.url }], tabs), /tab changed/);
  assert.throws(() => selectedLinks([{ id: 6, url: b.url }], tabs), /tab changed/);
  assert.throws(() => selectedLinks([], tabs), /Choose/);
});

test("preserve distinct queries and anchors, reject restricted and credential-bearing addresses", () => {
  for (const value of [
    null, 123, "", "https://", "file:///tmp/file", "data:text/plain,test", "javascript:void(0)",
    "chrome-extension://id/settings", "https://user:password@host.example/", "https://name@host.example",
    "http://host.example/\r\n", "https://host.example/" + "x".repeat(LIMITS.url)
  ]) assert.equal(webUrl(value), null);
  const urls = ["?item=1", "?item=2", "#top", "#bottom"].map(part => "https://host.example/" + part);
  assert.deepEqual(captureCandidates(urls.map((url, id) => ({ url, id }))).map(link => link.url), urls);
});

test("edits are immutable, reject stale revisions and never store browser tab IDs", () => {
  const entries = sample();
  const [first] = entries;
  const renamed = editCollection(entries, edit(first, "rename", { name: "New name" }));
  assert.equal(first.name, "研究");
  assert.equal(renamed[0].revision, 2);
  assert.throws(() => editCollection(renamed, edit(first, "delete")), /changed/);
  const smaller = editCollection(renamed, edit(renamed[0], "remove", { url: b.url }));
  assert.deepEqual(smaller[0].links, [a]);
  assert.throws(() => editCollection(smaller, edit(smaller[0], "remove", { url: a.url })), /last page/);
  assert.throws(() => editCollection(smaller, edit(smaller[0], "append"), [a]), /already saved/);
  const both = editCollection(smaller, edit(smaller[0], "append"), [a, { ...b, id: 123 }]);
  assert.deepEqual(both[0].links, [a, b]);
  assert.deepEqual(collectionIndex(both), [{ id: first.id, name: "New name", count: 2, pinned: false }]);
  assert.deepEqual(editCollection(both, edit(both[0], "delete")), []);
});

test("pinning reserves new tab slots, enforces the limit and keeps preferences out of exports", () => {
  let entries = [];
  for (const name of ["A", "B", "C", "D"]) {
    entries = editCollection(entries, { kind: "create", name }, [a]);
    if (name !== "D") entries = editCollection(entries, edit(entries[0], "togglePin"));
  }
  assert.deepEqual(collectionIndex(entries).map(item => item.name), ["C", "B", "A", "D"]);
  const fourth = edit(entries[0], "togglePin");
  assert.throws(() => editCollection(entries, fourth), /Unpin/);
  entries = editCollection(entries, edit(entries[1], "togglePin"));
  entries = editCollection(entries, fourth);
  assert.deepEqual(collectionIndex(entries).map(item => item.name), ["D", "B", "A", "C"]);
  assert.equal(importCollections([], exportCollections(entries)).entries.some(item => item.pinned), false);
  assert.throws(() => editCollection(entries, fourth), /changed/);
});

test("backups round trip without internal metadata and repeated imports are idempotent", () => {
  const source = sample();
  const json = exportCollections(source);
  const data = JSON.parse(json);
  assert.deepEqual(data.collections, [{ name: "研究", links: [a, b] }]);
  const { entries, added } = importCollections([], json);
  assert.equal(added.length, 1);
  assert.notEqual(source[0].id, entries[0].id);
  assert.equal(exportCollections(entries), json);
  assert.deepEqual(importCollections(entries, json), { entries, added: [], skipped: 1 });
  const sameName = editCollection([], { kind: "create", name: "研究" }, [a]);
  const merged = importCollections(sameName, json);
  assert.equal(merged.entries.length, 2);
  assert.deepEqual(merged.entries[1], sameName[0]);
});

test("a compact export removes titles, queries and fragments without changing a full backup", () => {
  const source = sample();
  source[0].links.push({ title: "Private title", url: "https://studio.example/doc?private=1#section" });
  const before = exportCollections(source);
  const compact = compactCollection(source[0]);
  assert.deepEqual(compact, { name: "研究", links: [
    { title: "coast.example", url: "https://coast.example/article" },
    { title: "studio.example", url: "https://studio.example/doc" }
  ] });
  const cleaned = exportCollections([compact]);
  assert.equal(exportCollections(importCollections([], cleaned).entries), cleaned);
  assert.equal(exportCollections(source), before);
});

test("reject malformed, oversized or partly invalid backups before changing any data", () => {
  const entries = sample();
  const initial = exportCollections(entries);
  const good = JSON.parse(initial);
  for (const bad of [
    null, "{", "x".repeat(LIMITS.bytes + 1), "null", "[]", JSON.stringify({ ...good, version: 2 }),
    JSON.stringify({ ...good, format: "another-app" }),
    ...[
      null, { name: " ", links: [a] }, { name: "demo", links: [] },
      { name: "demo", links: [a, { title: "invalid", url: "file:///private" }] },
      { name: "demo", links: Array(LIMITS.links + 1).fill(a) }
    ].map(value => JSON.stringify({ ...good, collections: [...good.collections, value] }))
  ]) assert.throws(() => importCollections(entries, bad));
  assert.throws(() => validateLibrary([...entries, ...entries]), /could not be read/);
  assert.throws(() => validateLibrary(Array(LIMITS.collections + 1).fill(entries[0])), /100/);
  assert.equal(exportCollections(entries), initial);
});

test("the size limit counts encoded URLs and defaults before committing to storage", () => {
  const entries = ["a", "b"].map(id => ({
    id, name: "Large", updatedAt: 1, revision: 1,
    links: Array.from({ length: 150 }, (_, i) => ({
      title: "", url: "https://host.example/" + i + "/" + "云".repeat(800)
    }))
  }));
  assert.ok(Buffer.byteLength(JSON.stringify(entries)) < LIMITS.bytes);
  assert.throws(() => validateLibrary(entries), /2 MB/);
  const valid = validateLibrary(entries.slice(0, 1));
  assert.deepEqual(validateLibrary(valid), valid);
});

test("restore respects loaded and pending tabs and bounds each batch", () => {
  const links = Array.from({ length: 45 }, (_, i) => ({ title: "Test", url: "https://host.example/" + i }));
  const open = [
    { id: 12, pinned: true, url: links[0].url },
    { id: 15, url: "about:blank", pendingUrl: links[1].url },
    { id: 19, url: links[1].url }
  ];
  const plan = planRestore(links, open);
  assert.deepEqual(plan.existing, [12, 15]);
  assert.equal(plan.next[0], links[2].url);
  assert.equal(plan.next.length, LIMITS.batch);
  assert.equal(plan.remaining, 23);
  assert.equal(planRestore(links, links.map((link, id) => ({ ...link, id }))).next.length, 0);
});

test("selective restore accepts an exact subset and never opens arbitrary URLs", () => {
  const [entry] = sample();
  assert.deepEqual(restoreLinks(entry, { urls: [b.url] }), [b]);
  assert.deepEqual(restoreLinks(entry, { url: a.url }), [a]);
  for (const request of [
    { urls: [] }, { urls: [a.url, a.url] }, { urls: [a.url, "https://other.example"] },
    { urls: [a.url], url: b.url }, { url: null }
  ]) assert.throws(() => restoreLinks(entry, request), /unavailable/);
});
