// Exercise the packaged content script without opening its closed shadow root.
// Use Chrome's accessibility tree to find the same controls a user sees.
const assert = require("node:assert/strict");
const { launch } = require("./browser-fixture.cjs");

// document.getAnimations() can miss transitions inside the closed shadow
// tree. Wait for a stable, on-screen hit target over successive frames.
async function commandPoint(page) {
  const client = await page.context().newCDPSession(page);
  try {
    const deadline = Date.now() + 6000;
    let previous;
    while (Date.now() < deadline) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      const { nodes } = await client.send("Accessibility.getFullAXTree");
      const button = nodes.find(item => item.role?.value === "button" && item.name?.value === "Command");
      if (!button) continue;
      const { model } = await client.send("DOM.getBoxModel", { backendNodeId: button.backendDOMNodeId });
      const [left, top, , , right, bottom] = model.border;
      const point = [(left + right) / 2, (top + bottom) / 2];
      if (previous && point.every((n, i) => n === previous[i]) &&
          await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === "zentab-overlay-root", point)) {
        return point;
      }
      previous = point;
    }
    assert.fail("Command button did not settle inside the viewport");
  } finally {
    await client.detach();
  }
}

async function prepareCommand(page, query) {
  await page.mouse.click(...await commandPoint(page));
  const client = await page.context().newCDPSession(page);
  try {
    const { nodes } = await client.send("Accessibility.getFullAXTree");
    const input = nodes.find(node => node.role?.value === "combobox" && node.name?.value === "Search commands and open tabs");
    assert.ok(input?.properties.some(prop => prop.name === "focused" && prop.value.value), "Palette must have focus");
    await page.keyboard.type(query);
    // A freshly activated page may still be receiving its tab list.
    const deadline = Date.now() + 5000;
    do {
      const results = await client.send("Accessibility.getFullAXTree");
      const match = results.nodes.find(node => node.role?.value === "option" &&
        node.properties.some(prop => prop.name === "selected" && prop.value.value));
      if (match?.name.value.toLowerCase().includes(query.toLowerCase())) return;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    } while (Date.now() < deadline);
    assert.fail("Command was not selected: " + query);
  } finally {
    await client.detach();
  }
}

async function overlay() {
  const { context, worker, page, errors } = await launch();
  try {
    await context.route("https://*.example/**", route => route.fulfill({
      contentType: "text/html", body: "<title>" + new URL(route.request().url()).hostname + "</title>Demo"
    }));
    await page.goto("https://first.example/");
    const other = await context.newPage();
    await other.goto("https://second.example/");
    await page.bringToFront();
    await page.waitForFunction(() => {
      const host = document.querySelector("#zentab-overlay-root");
      return host?.dataset.theme && !host.shadowRoot;
    });

    // Trigger a fresh slide-in just before interacting with the palette.
    const point = await commandPoint(page);
    const toggle = () => worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      chrome.tabs.sendMessage(tab.id, { type: "ZEN_TOGGLE_SIDEBAR" }, () => void chrome.runtime.lastError);
    });
    await toggle();
    await page.waitForFunction(([x, y]) => document.elementFromPoint(x, y)?.id !== "zentab-overlay-root", point);
    await toggle();
    await prepareCommand(page, "save this page");
    const [library] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("Enter")]);
    await library.waitForSelector("#capture[open]");
    assert.equal(await library.locator(".candidate").count(), 2);
    assert.equal(await library.locator(".candidate input:checked").count(), 1);
    assert.match(await library.locator(".candidate:has(input:checked)").innerText(), /first\.example/);
    await library.fill("#newName", "Read later");
    await library.click("#saveSelection");
    await library.waitForSelector("#links .link");
    assert.equal(await library.locator("#links .link").count(), 1);

    // Save a filtered subset; exclude pages already in the destination.
    await library.click("#addButton");
    assert.equal(await library.locator(".candidate:visible").count(), 1);
    await library.selectOption("#destination", "");
    await library.fill("#captureFilter", "second");
    await library.fill("#newName", "Second");
    await library.click("#saveSelection");
    await library.waitForFunction(() => document.querySelector("#name").textContent === "Second");
    assert.equal(await library.locator("#links .link").count(), 1);
    assert.match(await library.innerText("#links"), /second\.example/);

    await page.bringToFront();
    await prepareCommand(page, "switch to collections");
    const before = context.pages().length;
    await page.keyboard.press("Enter");
    await library.waitForFunction(() => !document.hidden);
    assert.equal(context.pages().length, before);
    await page.bringToFront();
    await prepareCommand(page, "move current tab to Research");
    await page.keyboard.press("Enter");
    await library.waitForFunction(async () => (await chrome.storage.local.get()).zen_active_workspace_id === "ws-research");
    const active = await worker.evaluate(async () => (await chrome.tabs.query({ active: true }))[0]);
    assert.equal(active.url, page.url());
    const pinned = await worker.evaluate(async () => {
      const tab = await chrome.tabs.create({ pinned: true, active: false, url: "about:blank" });
      return tab.id;
    });
    const manual = await worker.evaluate(async () => {
      const tab = await chrome.tabs.create({ active: false, url: "about:blank" });
      const groupId = await chrome.tabs.group({ tabIds: [tab.id] });
      return { tabId: tab.id, groupId };
    });
    for (const tabId of [pinned, manual.tabId]) {
      const result = await library.evaluate(tabId => chrome.runtime.sendMessage({
        type: "ZEN_MOVE_TAB", workspaceId: "ws-personal", tabId
      }), tabId);
      assert.equal(result.ok, false);
    }
    assert.equal(await worker.evaluate(async id => (await chrome.tabs.get(id)).groupId, manual.tabId), manual.groupId);
    assert.deepEqual(errors, []);
    console.log("Overlay commands, current-page capture, filtered saves, active move and protected groups passed");
  } finally {
    await context.close();
  }
}

overlay().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
