// Exercise the documented collection and link limits with no external traffic.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { launch } = require("./browser-fixture.cjs");

async function stress() {
  const { context, page, base, errors } = await launch({ locale: "zh-CN" });
  try {
    context.setDefaultTimeout(35000);
    await page.goto(base + "src/collections/collections.html");
    await page.waitForSelector("#importButton:enabled");
    await context.setOffline(true);
    const client = await context.newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    const collections = Array.from({ length: 100 }, (_, i) => ({
      name: "资料 " + i,
      links: Array.from({ length: 200 }, (_, j) => ({
        title: "引用 " + i + "." + j,
        url: "https://read.example/chapter/" + i + "/" + j
      }))
    }));
    const backup = { format: "zentab-collections", version: 1, collections };
    await page.setInputFiles("#importFile", {
      name: "library.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup))
    });
    await page.waitForSelector("#preview li:nth-child(100)");
    assert.equal(context.pages().length, 1);
    await page.click("#confirmAction");
    await page.waitForSelector("#confirm:not([open])", { state: "attached" });
    await page.waitForSelector("#links li:nth-child(200)");
    assert.equal(await page.locator("#collections .collection").count(), 100);

    // Search by both title and URL near the end of the library.
    for (const query of ["引用 92.191", "chapter/92/191"]) {
      await page.fill("#filter", query);
      assert.equal(await page.locator("#links .link").count(), 1);
      assert.equal(await page.innerText("#name"), "资料 92");
      assert.equal(await page.locator("#links .link").getAttribute("title"), collections[92].links[191].url);
    }
    await page.fill("#filter", "");
    await page.click("#exportButton");
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#confirmAction")]);
    assert.deepEqual(JSON.parse(await readFile(await download.path(), "utf8")), backup);

    for (const name of ["资料 1", "资料 2", "资料 3", "资料 4"]) {
      await page.locator("#collections").getByText(name, { exact: true }).click();
      await page.click("#pinButton");
      if (name === "资料 4") {
        await page.waitForSelector("#notice:not([hidden])");
        assert.match(await page.innerText("#notice"), /最多固定 3 个/);
        assert.equal(await page.locator("#pinButton").getAttribute("aria-pressed"), "false");
      } else {
        await page.waitForSelector('#pinButton[aria-pressed="true"]:enabled');
      }
    }

    // Two edits to the same revision must produce one winner and one conflict.
    const replies = await page.evaluate(async () => {
      const [entry] = (await chrome.storage.local.get("zen_collections")).zen_collections;
      return Promise.all(["更改 A", "更改 B"].map(name => chrome.runtime.sendMessage({
        type: "ZEN_EDIT_COLLECTION", action: { kind: "rename", id: entry.id, revision: entry.revision, name }
      })));
    });
    assert.equal(replies.filter(reply => reply.ok).length, 1);
    assert.match(replies.find(reply => !reply.ok).error, /changed/);
    assert.equal(context.pages().length, 1);
    assert.deepEqual(errors, []);
    console.log("20,000 links offline with CPU throttling, full backup, pin limits and simultaneous edits passed");
  } finally {
    await context.close();
  }
}

stress().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
