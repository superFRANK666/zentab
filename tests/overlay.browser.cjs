// Exercise the packaged content script without opening its closed shadow root.
// Use Chrome's accessibility tree to find the same controls a user sees.
const assert = require("node:assert/strict");
const { launch } = require("./browser-fixture.cjs");

async function controlPoint(page, name, role = "button") {
  const client = await page.context().newCDPSession(page);
  try {
    const { nodes } = await client.send("Accessibility.getFullAXTree");
    const node = nodes.find(item => item.role?.value === role && item.name?.value === name);
    assert.ok(node, "Missing control " + name);
    const { model } = await client.send("DOM.getBoxModel", { backendNodeId: node.backendDOMNodeId });
    const [left, top, , , right, bottom] = model.border;
    return [(left + right) / 2, (top + bottom) / 2];
  } finally {
    await client.detach();
  }
}

async function ready(page) {
  await page.waitForFunction(() => {
    const host = document.querySelector("#zentab-overlay-root");
    return host?.dataset.theme && !host.shadowRoot;
  });
  await page.evaluate(async () => {
    // Complete the sidebar's slide-in before measuring click targets.
    await new Promise(resolve => requestAnimationFrame(resolve));
    await Promise.allSettled(document.getAnimations().map(animation => animation.finished));
  });
}

async function palette(page, query) {
  await page.mouse.click(...await controlPoint(page, "Command"));
  await page.waitForFunction(() => document.activeElement?.id === "zentab-overlay-root");
  await page.keyboard.type(query);
  await page.keyboard.press("Enter");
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
    await ready(page);
    const [library] = await Promise.all([context.waitForEvent("page"), palette(page, "save this page")]);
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
    await ready(page);
    await palette(page, "move current tab to Research");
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
