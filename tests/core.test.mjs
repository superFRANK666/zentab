import test from "node:test";
import assert from "node:assert/strict";
import { hydrateWorkspaceTabs, getNextWorkspaceId, removeWorkspace } from "../src/shared/workspaces.js";
import { normalizeSettings, normalizeWorkspaces, getZenState, updateSettingsPatch } from "../src/shared/storage.js";
import { toNavigationUrl } from "../src/shared/tabs.js";

test("search encodes Unicode, handles local development and rejects unknown providers", () => {
  assert.equal(toNavigationUrl("中 & ?", "bing"), "https://www.bing.com/search?q=%E4%B8%AD%20%26%20%3F");
  assert.equal(toNavigationUrl("localhost:3000/app"), "http://localhost:3000/app");
  assert.equal(toNavigationUrl("example.org", "baidu"), "https://example.org");
  assert.equal(toNavigationUrl("hello", "__proto__"), "https://www.google.com/search?q=hello");
  assert.equal(normalizeSettings({ searchEngine: "constructor" }).searchEngine, "google");
});

test("workspace recovery keeps valid entries and repairs duplicate IDs and colors", () => {
  const workspaces = normalizeWorkspaces([null, { id: "a", color: "?" }, { id: "a" }]);
  assert.equal(workspaces.length, 2);
  assert.equal(workspaces[0].color, "grey");
  assert.notEqual(workspaces[0].id, workspaces[1].id);
  assert.ok(normalizeWorkspaces([null]).length);
});

test("relative switching wraps, deletion always leaves a valid workspace", () => {
  const list = [{ id: "a" }, { id: "b" }];
  assert.equal(getNextWorkspaceId(list, "a", -1), "b");
  const remaining = removeWorkspace(list, "a", "a");
  assert.equal(remaining.activeWorkspaceId, "b");
  assert.equal(removeWorkspace(remaining.workspaces, "b").workspaces.length, 1);
});

test("large tab sets respect window boundaries, including an empty window", () => {
  const workspaces = Array.from({ length: 100 }, (_, id) => ({ id }));
  const map = Object.fromEntries(Array.from({ length: 10000 }, (_, i) => [i, i % 100]));
  assert.equal(hydrateWorkspaceTabs(workspaces, map)[0].tabIds.length, 100);
  assert.deepEqual(hydrateWorkspaceTabs(workspaces, map, [100, 200])[0].tabIds, [100, 200]);
  assert.deepEqual(hydrateWorkspaceTabs(workspaces, map, [])[0].tabIds, []);
});

test("storage failures surface and stale quick links cannot overwrite newer data", async () => {
  let writes = 0;
  const local = {
    async get() { throw new Error("read failed"); },
    async set() { writes++; throw new Error("quota"); }
  };
  globalThis.chrome = { storage: { local } };
  try {
    await assert.rejects(getZenState(), /read failed/);
    local.get = async () => ({});
    await assert.rejects(updateSettingsPatch({ shortcuts: [] }, []), /another window/);
    assert.equal(writes, 0);
    await assert.rejects(updateSettingsPatch({ theme: "light" }), /quota/);
  } finally {
    delete globalThis.chrome;
  }
});

test("fresh defaults omit Google Search but upgrades preserve all saved links", () => {
  const defaults = normalizeSettings().shortcuts;
  assert.ok(!defaults.some(item => item.id === "search"));
  const shortcuts = [...defaults, { id: "search", title: "Search", url: "https://www.google.com" }];
  assert.deepEqual(normalizeSettings({ shortcuts }).shortcuts, shortcuts);
  assert.deepEqual(normalizeSettings({ shortcuts: [] }).shortcuts, []);
});
