// Real extension pages, a fresh Chrome profile and local test responses only.
const { launch } = require("./browser-fixture.cjs");
const assert = require("node:assert/strict");
const { mkdtemp, readFile, rm } = require("node:fs/promises");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const library = "src/collections/collections.html";
const home = "src/newtab/newtab.html";
const options = "src/options/options.html";
const title = "Coastal reading";
const labels = { a: "Field notes", b: "Tidal pools", c: "Weekend walks", d: "New paper" };

async function session(profile, run) {
  const browser = await launch({ profile, locale: "zh-CN" });
  const { context, errors } = browser;
  try {
    await run(browser);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function site(context, origin, name) {
  const tab = await context.newPage();
  await tab.goto(origin + "/" + name + ".example/");
  await tab.waitForSelector("#zentab-overlay-root", { state: "attached" });
  return tab;
}

function message(page, data) {
  return page.evaluate(value => chrome.runtime.sendMessage(value), data);
}

function expectWorkspace(page, url, workspace) {
  return page.waitForFunction(async ([url, workspace]) => {
    const tab = (await chrome.tabs.query({ currentWindow: true })).find(tab => tab.url === url);
    if (!tab || tab.groupId < 0) return false;
    const { zen_tab_workspace_map: map } = await chrome.storage.local.get("zen_tab_workspace_map");
    return map[tab.id] === workspace;
  }, [url, workspace]);
}

async function readCollections(page) {
  return page.evaluate(async () => (await chrome.storage.local.get("zen_collections")).zen_collections || []);
}

async function expectCount(page, count) {
  await page.waitForFunction(count => document.querySelectorAll("#links li").length === count, count);
}

async function capture({ page, base, context, worker }, origin) {
  await page.goto(base + options);
  await page.waitForSelector('html[lang="zh-CN"] .editor-row');
  assert.equal(await page.innerText("h1"), "Zentab 设置");
  await page.selectOption("#languageSelect", "en");
  await page.waitForSelector('html[lang="en"]');
  assert.equal(await page.innerText("h1"), "Zentab settings");
  await page.selectOption("#themeSelect", "light");
  await page.waitForFunction(async () => (await chrome.storage.local.get()).zen_settings.theme === "light");
  const first = await site(context, origin, "a");
  const duplicate = await site(context, origin, "a");
  const second = await site(context, origin, "b");
  const third = await site(context, origin, "c");
  await page.bringToFront();
  await page.goto(base + home);
  await page.waitForSelector(".recent-row:nth-child(4)");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  const row = page.locator(".recent-row").filter({ hasText: "Tidal pools" });
  await row.locator("select").focus();
  await row.locator("select").selectOption("ws-research");
  await expectWorkspace(page, second.url(), "ws-research");
  await page.locator(".recent-item").filter({ hasText: "Weekend walks" }).dragTo(page.getByRole("button", { name: "Personal", exact: true }));
  await expectWorkspace(page, third.url(), "ws-personal");
  const ids = await page.evaluate(async () => (await chrome.tabs.query({ currentWindow: true })).map(tab => tab.id));
  const another = await worker.evaluate(async origin => {
    const w = await chrome.windows.create({ focused: false, url: origin + "/d.example/" });
    return { id: w.id, tabId: w.tabs[0].id };
  }, origin);
  assert.equal((await message(page, { type: "ZEN_MOVE_TAB", tabId: another.tabId, workspaceId: "ws-personal" })).ok, false);
  assert.equal((await message(page, { type: "ZEN_EDIT_COLLECTION", action: { kind: "delete" } })).ok, false);
  await page.bringToFront();
  await page.waitForFunction(() => !document.hidden && document.hasFocus());
  await page.click("#saveTabs");
  await page.waitForSelector("#capture[open]");
  assert.equal(await page.locator(".candidate").count(), 3);
  await page.selectOption("#scope", "ws-research");
  assert.equal(await page.locator(".candidate").count(), 1);
  assert.match(await page.innerText(".candidate"), /Tidal pools/);
  await page.selectOption("#scope", "");
  await page.uncheck("#selectAll");
  assert.ok(await page.isDisabled("#saveSelection"));
  await page.check("#selectAll");
  await page.fill("#newName", title);
  await page.click("#saveSelection");
  await expectCount(page, 3);
  assert.equal(await page.innerText("#name"), title);
  assert.ok(await page.isDisabled("#restoreButton"));
  const after = await page.evaluate(async () => (await chrome.tabs.query({ currentWindow: true })).map(tab => tab.id));
  assert.deepEqual(after.sort(), ids.sort());
  await worker.evaluate(id => chrome.windows.remove(id), another.id);
  await duplicate.close();
  await first.close();

  await page.waitForFunction(() => document.querySelector("#restoreButton").textContent === "Open 1 tab");
  await page.selectOption("#workspace", "ws-research");
  await page.click("#restoreButton");
  await expectWorkspace(page, origin + "/a.example/", "ws-research");
  await page.waitForFunction(() => document.querySelector("#restoreButton").textContent === "All open");
  const [entry] = await readCollections(page);
  const repeat = await message(page, {
    type: "ZEN_RESTORE_COLLECTION", workspaceId: "ws-research", id: entry.id, revision: entry.revision
  });
  assert.equal(repeat.opened, 0);
  assert.equal(repeat.skipped, 3);
  assert.equal((await message(page, {
    type: "ZEN_RESTORE_COLLECTION", workspaceId: "ws-research", id: entry.id, revision: entry.revision,
    url: "https://unlisted.example/"
  })).ok, false);

  await page.locator(".link").filter({ hasText: "Tidal pools" }).click();
  await second.waitForFunction(() => !document.hidden);
  // Chrome activates the tab before the service worker persists the workspace.
  await page.waitForFunction(async () => {
    const state = await chrome.storage.local.get("zen_active_workspace_id");
    return state.zen_active_workspace_id === "ws-research";
  }, undefined, { polling: 50 });
  await page.bringToFront();
  await page.fill("#filter", "b.example");
  assert.equal(await page.locator("#links .match").count(), 1);
  await page.fill("#filter", "no match here");
  await page.click("#clearFilter");
  assert.equal(await page.innerText("#name"), title);
  await page.click("#more summary");
  await page.click("#renameButton");

  // A stale rename must not overwrite an edit in another view.
  const peer = await context.newPage();
  await peer.goto(base + library);
  await peer.click("#more summary");
  await peer.click("#renameButton");
  await peer.fill("#renameInput", "From another tab");
  await peer.click("#confirmAction");
  await page.bringToFront();
  await page.waitForFunction(() => document.querySelector("#name").textContent === "From another tab");
  await page.fill("#renameInput", "Old value");
  await page.click("#confirmAction");
  await page.waitForSelector("#confirm .error:not(:empty)");
  assert.match(await page.innerText("#confirm .error"), /changed/);
  await page.keyboard.press("Escape");
  assert.equal((await readCollections(page))[0].name, "From another tab");
  await peer.close();

  await page.click("#more summary");
  await page.click("#renameButton");
  await page.fill("#renameInput", title);
  await page.click("#confirmAction");
  await page.waitForFunction(title => document.querySelector("#name").textContent === title, title);
  await page.locator(".remove").first().click();
  await page.click("#confirmAction");
  await expectCount(page, 2);
  await page.click("#addButton");
  await page.click("#saveSelection");
  await expectCount(page, 3);
  const dashboard = await context.newPage();
  await dashboard.goto(base + home);
  await dashboard.waitForSelector(".collection-link:not(.is-pinned)");
  await page.bringToFront();
  await page.click("#pinButton");
  await page.waitForSelector('#pinButton[aria-pressed="true"]');
  await dashboard.waitForSelector(".collection-link.is-pinned");
  await dashboard.close();
  await page.goto(base + home);
  await page.waitForSelector(".collection-link.is-pinned");
  assert.match(await page.innerText(".collection-link"), /Coastal reading/);
  await page.click("#paletteButton");
  await page.fill("#paletteInput", title);
  await page.keyboard.press("Enter");
  await page.waitForSelector("#detail:not([hidden])");
  assert.equal(await page.innerText("#name"), title);
  console.log("Language, tab moves, capture, deduplication, restore and concurrent edits passed");
}

async function backup({ context, page, base }) {
  await page.goto(base + library);
  await expectCount(page, 3);
  assert.equal(await page.innerText("#name"), title);
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  const original = await readCollections(page);
  assert.ok(original[0].pinned);
  assert.equal(await page.locator("#pinButton").getAttribute("aria-pressed"), "true");
  await page.click("#exportButton");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#confirmAction")]);
  const data = await readFile(await download.path(), "utf8");
  const backup = JSON.parse(data);
  assert.equal(backup.collections.length, 1);
  assert.ok(!data.includes(original[0].id));
  await page.click("#more summary");
  await page.click("#deleteButton");
  await page.keyboard.press("Escape");
  assert.deepEqual(await readCollections(page), original);
  await page.click("#more summary");
  await page.click("#deleteButton");
  await page.click("#confirmAction");
  await page.waitForSelector("#empty");
  const upload = text => page.setInputFiles("#importFile", {
    name: "backup.json", mimeType: "application/json", buffer: Buffer.from(text)
  });
  await upload('{"bad":true}');
  await page.waitForSelector("#notice:not([hidden])");
  assert.deepEqual(await readCollections(page), []);
  const count = context.pages().length;
  await upload(data);
  await page.waitForSelector("#preview li");
  assert.deepEqual(await readCollections(page), []);
  await page.click("#confirmAction");
  await expectCount(page, 3);
  const imported = await readCollections(page);
  assert.equal(imported[0].pinned, false);
  assert.deepEqual(imported[0].links, original[0].links);
  assert.notEqual(imported[0].id, original[0].id);
  await upload(data);
  await page.waitForFunction(() => document.querySelector("#notice").textContent.includes("already saved"));
  assert.deepEqual(await readCollections(page), imported);
  assert.equal(context.pages().length, count);

  await page.goto(base + options);
  await page.waitForSelector(".editor-row");
  page.once("dialog", dialog => dialog.accept());
  await page.click("#resetButton");
  await page.waitForFunction(() => document.documentElement.lang === "zh-CN");
  assert.deepEqual(await readCollections(page), imported);
  await page.goto(base + library);
  await expectCount(page, 3);
  for (const width of [320, 390, 768, 810, 1024, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  console.log("Restart, export, import preview, duplicate import, reset and responsive layout passed");
}

// A browser-initiated chrome.tabs.create navigation may start before
// Playwright can intercept it. Serve both the original and restored URLs.
async function withLocalSite(browser, run) {
  const server = createServer((req, res) => {
    if (req.url.startsWith("/batch/0?")) {
      res.writeHead(302, { Location: "/batch/redirected" });
      return res.end();
    }
    res.writeHead(200, { "Content-Type": "text/html" });
    const name = req.url.slice(1).split(".")[0];
    res.end("<title>" + (labels[name] || "Local reading") + "</title>Example");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await run(browser, "http://127.0.0.1:" + server.address().port);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

async function checkBatches({ page, context, base }, origin) {
  await page.goto(base + library);
  await page.waitForSelector("#importButton:enabled");
  const links = Array.from({ length: 23 }, (_, i) => ({
    title: "Read " + i, url: origin + "/batch/" + i + "?from=demo#reading"
  }));
  const file = JSON.stringify({
    format: "zentab-collections", version: 1, collections: [{ name: "Large set", links }]
  });
  await page.setInputFiles("#importFile", { name: "library.json", mimeType: "application/json", buffer: Buffer.from(file) });
  await page.click("#confirmAction");
  await expectCount(page, 23);
  await page.click("#more summary");
  await page.click("#exportCurrent");
  await page.check("#compactExport");
  const preview = await page.locator("#preview li").allTextContents();
  assert.deepEqual(preview, links.map(link => link.url.split("?")[0]));
  const [compact] = await Promise.all([page.waitForEvent("download"), page.click("#confirmAction")]);
  const fileCopy = JSON.parse(await readFile(await compact.path(), "utf8"));
  assert.deepEqual(fileCopy.collections[0].links, preview.map(url => ({ title: "127.0.0.1", url })));
  await page.click("#more summary");
  await page.click("#exportCurrent");
  assert.equal(await page.isChecked("#compactExport"), false);
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#confirmAction")]);
  assert.deepEqual(JSON.parse(await readFile(await download.path(), "utf8")).collections, [{ name: "Large set", links }]);
  await page.uncheck("#selectMissing");
  assert.ok(await page.isDisabled("#restoreButton"));
  await page.locator("#links input").last().check();
  await page.selectOption("#workspace", "ws-personal");
  await page.click("#restoreButton");
  await expectWorkspace(page, links[22].url, "ws-personal");
  const opened = () => page.evaluate(async () => (await chrome.tabs.query({ currentWindow: true }))
    .filter(tab => (tab.pendingUrl || tab.url).includes("/batch/")).map(tab => tab.pendingUrl || tab.url));
  assert.deepEqual(await opened(), [links[22].url]);
  await page.check("#selectMissing");
  await page.click("#restoreButton");
  // After the first link redirects, the next batch must still advance.
  await page.waitForFunction(async () => (await chrome.tabs.query({ currentWindow: true }))
    .some(tab => tab.url.includes("/batch/redirected") && tab.status === "complete"));
  await page.waitForFunction(() => document.querySelectorAll("#links .live").length === 20);
  await page.waitForSelector("#restoreButton:enabled");
  assert.equal((await opened()).length, 21);
  assert.equal(await page.locator("#links input").first().isChecked(), false);
  assert.equal(await page.locator("#links input:checked").count(), 2);
  await page.click("#restoreButton");
  await page.waitForFunction(() => document.querySelectorAll("#links .live").length === 22);
  assert.equal((await opened()).length, 23);
  assert.equal(new Set(await opened()).size, 23);
  assert.ok(await page.isDisabled("#restoreButton"));
  const redirected = context.pages().find(tab => tab.url().includes("/batch/redirected"));
  assert.ok(redirected);
  await redirected.close();
  await page.waitForSelector("#restoreButton:enabled");
  assert.equal(await page.locator("#links input:checked").count(), 1);
  assert.equal(await page.evaluate(() => document.hidden), false);
  assert.equal(context.pages().filter(p => p.url().includes("collections.html")).length, 1);
  console.log("Selective restore and 20-tab batches passed");
}

async function run() {
  const profile = await mkdtemp(join(tmpdir(), "zentab-test-"));
  try {
    await session(profile, browser => withLocalSite(browser, capture));
    await session(profile, backup);
    await session(profile, browser => withLocalSite(browser, checkBatches));
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
