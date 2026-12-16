import test from "node:test";
import assert from "node:assert/strict";
import { changeLibrary, openCollections, restoreCollection } from "../src/background/collections.js";
import { COLLECTIONS_PATH, MESSAGE_TYPES as MSG, STORAGE_KEYS } from "../src/shared/constants.js";
import { editCollection } from "../src/shared/collections.js";

const getURL = path => "chrome-extension://test/" + path;
const sender = { tab: { windowId: 16, id: 123 }, url: getURL(COLLECTIONS_PATH) + "#save" };
const links = ["one", "two", "three"].map(title => ({ title, url: "https://" + title + ".example/" }));

function setup(t) {
  const library = editCollection([], { name: "Test", kind: "create" }, links);
  const data = { [STORAGE_KEYS.collections]: library };
  const writes = [];
  const created = [];
  const tabs = [];
  globalThis.chrome = {
    runtime: { getURL },
    storage: {
      local: {
        get: async () => structuredClone(data),
        async set(values) {
          writes.push(values);
          Object.assign(data, values);
        }
      }
    },
    tabs: {
      async query({ windowId }) {
        assert.equal(windowId, sender.tab.windowId);
        return tabs;
      },
      async create(properties) {
        assert.equal(properties.windowId, sender.tab.windowId);
        assert.equal(properties.active, false);
        if (properties.url === links[1].url) throw new Error("Simulated tab failure");
        created.push(properties);
        return { id: created.length };
      }
    }
  };
  t.after(() => { delete globalThis.chrome; });
  const { id, revision } = library[0];
  return { data, writes, created, tabs, request: { id, revision, workspaceId: "ws-personal" } };
}

test("only the library in a regular window can write or restore collections", async t => {
  const { writes, request, created } = setup(t);
  const incognito = { ...sender, tab: { ...sender.tab, incognito: true } };
  for (const source of [incognito, { ...sender, url: "https://site.example/" }, { url: sender.url }]) {
    await assert.rejects(changeLibrary({}, source), /regular window/);
    await assert.rejects(restoreCollection(request, source), /regular window/);
  }
  await assert.rejects(openCollections(incognito, true), /regular window/);
  assert.equal(writes.length, 0);
  assert.equal(created.length, 0);
});

test("a partial open records successful tabs once, skips live URLs and preserves saved data", async t => {
  const { tabs, created, request, writes, data } = setup(t);
  tabs.push({ id: 123, url: links[0].url });
  const result = await restoreCollection(request, sender);
  assert.equal(result.opened, 1);
  assert.deepEqual(result.created, [{ id: 1, url: links[2].url }]);
  assert.equal(result.failed, 1);
  assert.equal(result.skipped, 1);
  assert.equal(created[0].url, links[2].url);
  assert.equal(writes.length, 1);
  assert.deepEqual(data[STORAGE_KEYS.tabWorkspaceMap], { 1: "ws-personal" });
  assert.deepEqual(data[STORAGE_KEYS.collections][0].links, links);
});

test("quota failures reach the caller and never discard an existing collection", async t => {
  const { data, request } = setup(t);
  const before = structuredClone(data);
  chrome.storage.local.set = async () => { throw new Error("quota"); };
  await assert.rejects(changeLibrary({
    type: MSG.editCollection, action: { ...request, kind: "delete" }
  }, sender), /quota/);
  await assert.rejects(restoreCollection(request, sender), /workspace could not be saved/);
  assert.deepEqual(data, before);
});

test("reject a stale selection before opening tabs or writing storage", async t => {
  const { writes, request, created } = setup(t);
  await assert.rejects(restoreCollection({ ...request, revision: 8 }, sender), /changed/);
  await assert.rejects(restoreCollection({ ...request, workspaceId: "missing" }, sender), /unavailable/);
  await assert.rejects(restoreCollection({ ...request, urls: [] }, sender), /unavailable/);
  assert.equal(writes.length, 0);
  assert.equal(created.length, 0);
});
