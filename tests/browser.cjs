// Run from the repository root with a development installation of Playwright.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

async function smoke() {
  const root = process.cwd();
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--disable-extensions-except=" + root, "--load-extension=" + root]
  });
  try {
    context.setDefaultTimeout(10000);
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    const base = new URL("/", worker.url()).href;
    const page = context.pages()[0];
    const errors = [];
    context.on("weberror", err => errors.push(err.error().message));
    await page.goto(base + "src/newtab/newtab.html");
    await page.waitForSelector(".workspace-dot");
    await page.click("#paletteButton");
    await page.fill("#paletteInput", "no-such-command");
    assert.match(await page.innerText("#paletteList"), /No matching/);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.activeElement.id), "paletteButton");

    const manual = await worker.evaluate(async () => {
      const tab = await chrome.tabs.create({ url: "about:blank", active: false });
      const id = await chrome.tabs.group({ tabIds: [tab.id] });
      await chrome.tabGroups.update(id, { title: "Manual" });
      return id;
    });
    await page.click(".workspace-dot:nth-child(2)");
    await page.waitForFunction(async () => (await chrome.tabGroups.query({ title: "Research" })).length);
    assert.equal(await worker.evaluate(async id => (await chrome.tabGroups.get(id)).title, manual), "Manual");
    const site = await context.newPage();
    await context.route("http://localhost:9871/**", route => route.fulfill({
      contentType: "text/html", body: "<title>Local example</title>Local page"
    }));
    await site.goto("http://localhost:9871/");
    await site.waitForSelector("#zentab-overlay-root", { state: "attached" });
    assert.equal(await site.evaluate(() => document.querySelector("#zentab-overlay-root").shadowRoot), null);
    await context.setOffline(true);
    await page.bringToFront();
    await page.click("#paletteButton");
    await page.fill("#paletteInput", "Local example");
    await page.waitForSelector(".palette-item");
    await page.keyboard.press("Enter");
    await site.waitForFunction(() => !document.hidden);
    await page.bringToFront();
    await page.goto(base + "src/options/options.html");
    await page.waitForSelector(".editor-row");
    await page.selectOption("#themeSelect", "light");
    await page.waitForFunction(async () => (await chrome.storage.local.get()).zen_settings.theme === "light");
    await page.fill("#shortcutTitleInput", "Offline");
    await page.fill("#shortcutUrlInput", "localhost:3000");
    await page.click("#addShortcutButton");
    await page.waitForFunction(async () => (await chrome.storage.local.get()).zen_settings.shortcuts.length === 7);
    for (const width of [320, 390, 768, 900, 1024, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    const ids = await worker.evaluate(async () => {
      const tabs = await Promise.all(Array.from({ length: 64 }, () =>
        chrome.tabs.create({ url: "about:blank", active: false })));
      return tabs.map(tab => tab.id);
    });
    await page.waitForFunction(async ids => {
      const state = await chrome.storage.local.get();
      return ids.every(id => state.zen_tab_workspace_map[id] === "ws-research");
    }, ids);
    const replies = await page.evaluate(() => Promise.all([
      { theme: "dark" }, { searchEngine: "baidu" }, { sidebarMode: "auto" }
    ].map(settings => chrome.runtime.sendMessage({ type: "ZEN_UPDATE_SETTINGS", settings }))));
    assert.ok(replies.every(reply => reply.ok));
    const settings = await worker.evaluate(async () => (await chrome.storage.local.get()).zen_settings);
    assert.deepEqual([settings.theme, settings.searchEngine, settings.sidebarMode], ["dark", "baidu", "auto"]);
    await page.goto(base + "src/newtab/newtab.html");
    await page.waitForSelector(".workspace-dot");
    await page.click("#paletteButton");
    await page.keyboard.press("ArrowUp");
    assert.equal(await page.locator(".palette-item.is-selected").count(), 1);
    await page.keyboard.press("ArrowDown");
    assert.equal(await page.locator(".palette-item.is-selected").getAttribute("aria-posinset"), "1");
    await page.keyboard.press("Escape");
    await worker.evaluate(ids => chrome.tabs.remove(ids), ids);
    await page.waitForFunction(async ids => {
      const state = await chrome.storage.local.get();
      return ids.every(id => !(id in state.zen_tab_workspace_map));
    }, ids);
    assert.deepEqual(errors, []);
    console.log("Browser checks passed");
  } finally {
    await context.close();
  }
}

smoke().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
