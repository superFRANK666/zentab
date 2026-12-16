// Exercise the same routes from a real new tab and an already-open editor.
const assert = require("node:assert/strict");
const { launch } = require("./browser-fixture.cjs");

async function navigation() {
  const { context, page, base, errors } = await launch({ locale: "zh-CN" });
  try {
    await page.goto("chrome://newtab/");
    await page.waitForSelector(".shortcut");
    assert.equal(await page.locator(".shortcut").count(), 5);
    assert.equal(await page.innerText("#tabCountLabel"), "");
    assert.ok(await page.isHidden("#saveTabs"));
    for (const width of [320, 390, 768, 1280, 1366]) {
      await page.setViewportSize({ width, height: 720 });
      const bounds = await page.locator("#allCollections").boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
      if (width >= 1280) assert.ok(bounds.y + bounds.height <= 720);
    }

    const [settings] = await Promise.all([context.waitForEvent("page"), page.click("#editShortcutsButton")]);
    const focused = () => settings.waitForFunction(() => document.activeElement.id === "shortcutTitleInput");
    await focused();
    assert.equal(await settings.locator(".settings-nav nav a").count(), 5);
    assert.equal(await settings.locator(".current-label").count(), 1);
    await settings.fill("#shortcutTitleInput", "保留输入");
    await settings.click('a[href="#general"]');
    await page.bringToFront();
    await page.click("#editShortcutsButton");
    await focused();
    assert.equal(await settings.inputValue("#shortcutTitleInput"), "保留输入");
    assert.equal(context.pages().length, 2);
    const rows = settings.locator("#shortcutEditorList .editor-row");
    await rows.nth(0).locator("input").first().fill("First draft");
    await rows.nth(1).locator("input").first().fill("Second draft");
    await rows.nth(0).locator("button").first().click();
    await settings.waitForFunction(async () => (await chrome.storage.local.get()).zen_settings.shortcuts[0].title === "First draft");
    assert.equal(await rows.nth(1).locator("input").first().inputValue(), "Second draft");
    await settings.close();

    const library = await context.newPage();
    await library.goto(base + "src/collections/collections.html");
    await library.waitForSelector("#noPages");
    for (const id of ["#firstButton", "#saveButton", "#exportButton"]) assert.ok(await library.isHidden(id));

    await context.route("https://demo.example/**", route => route.fulfill({
      contentType: "text/html", body: "<title>Ocean demo</title>"
    }));
    const site = await context.newPage();
    await site.goto("https://demo.example/");
    await library.bringToFront();
    await library.waitForSelector("#firstButton");
    assert.ok(await library.isHidden("#saveButton"));
    const collections = Array.from({ length: 100 }, (_, i) => ({
      name: "Reading " + i, links: ["sea", "sand"].map(title => ({ title, url: "https://demo.example/" + i + "/" + title }))
    }));
    const reply = await library.evaluate(collections => chrome.runtime.sendMessage({
      type: "ZEN_IMPORT_COLLECTIONS", text: JSON.stringify({ format: "zentab-collections", version: 1, collections })
    }), collections);
    assert.equal(reply.added, 100);
    await library.waitForSelector("#detail");
    await library.fill("#filter", "sand");
    assert.match(await library.innerText("#meta"), /1 \/ 2/);
    for (const width of [320, 390, 1280]) {
      await library.setViewportSize({ width, height: 720 });
      await library.click("#more summary");
      const menu = await library.locator(".more-actions").boundingBox();
      assert.ok(menu.x >= 0 && menu.x + menu.width <= width);
      assert.ok(await library.locator("#deleteButton").evaluate(el => el.scrollWidth <= el.clientWidth));
      await library.keyboard.press("Escape");
      assert.ok(await library.isHidden("#deleteButton"));
    }

    await page.bringToFront();
    await page.waitForSelector(".recent-row");
    await page.waitForSelector(".collection-link");
    assert.match(await page.innerText("#tabCountLabel"), /1\/1/);
    await page.click("#paletteButton");
    assert.equal(await page.locator(".palette-item strong").first().innerText(), "Ocean demo");
    assert.doesNotMatch(await page.innerText("#paletteList"), /Reading|chrome-extension:|复制当前网址/);
    await page.fill("#paletteInput", "Reading 97");
    await page.keyboard.press("Enter");
    await library.waitForFunction(() => !document.hidden && document.querySelector("#name").textContent === "Reading 97");
    assert.equal(await library.inputValue("#filter"), "");
    await library.click("#addButton");
    await library.fill("#captureFilter", "draft");
    await page.bringToFront();
    await page.click("#allCollections");
    await library.waitForFunction(() => !document.hidden);
    assert.equal(await library.inputValue("#captureFilter"), "draft");
    assert.equal(context.pages().length, 3);
    const created = context.waitForEvent("page");
    const remote = await page.evaluate(async () => {
      const w = await chrome.windows.create({ url: chrome.runtime.getURL("src/newtab/newtab.html") });
      return w.id;
    });
    const other = await created;
    await other.waitForSelector(".collection-link");
    await other.click("#allCollections");
    await other.waitForSelector("#detail");
    assert.equal(await other.evaluate(async () => (await chrome.tabs.getCurrent()).windowId), remote);
    assert.equal(await library.inputValue("#captureFilter"), "draft");
    await other.close();
    assert.deepEqual(errors, []);
    console.log("Settings focus, layout, empty states, filtering, 100-set ranking, library reuse and drafts passed");
  } finally {
    await context.close();
  }
}

navigation().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
