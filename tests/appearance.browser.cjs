const { launch } = require("./browser-fixture.cjs");
const assert = require("node:assert/strict");

async function checkLayout(page, selector) {
  for (const width of [320, 390, 768, 921, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 720 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, page.url());
    const outside = await page.locator(selector).evaluateAll(items => items.filter(el => {
      const b = el.getBoundingClientRect();
      return b.width && (b.left < -1 || b.right > innerWidth + 1);
    }).map(el => el.outerHTML.slice(0, 80)));
    assert.deepEqual(outside, [], "Out of bounds at " + width);
  }
}

async function checkAppearance(locale) {
  const { context, page, base, errors } = await launch({ locale });
  try {
    await context.setOffline(true);
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
    const home = "chrome://newtab/";
    const settings = base + "src/options/options.html";
    await page.goto(home);
    await page.waitForSelector('html[data-scene="lake"] .shortcut');
    await page.evaluate(async () => {
      const image = new Image();
      image.src = chrome.runtime.getURL("assets/dusk.jpg");
      await image.decode();
    });
    await checkLayout(page, ".topbar button, .shortcut, .surface-grid > *, #searchForm");
    await page.focus("#quietButton");
    await page.keyboard.press("Space");
    assert.equal(await page.getAttribute("#quietButton", "aria-pressed"), "true");
    assert.ok(await page.isHidden("#savedBlock"));
    assert.ok(await page.isVisible("#searchInput"));
    await page.keyboard.press("Escape");
    assert.ok(await page.isVisible("#savedBlock"));
    await page.click("#paletteButton");
    await page.waitForSelector(".palette-item.is-selected svg");
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await page.keyboard.press("Escape");
    await page.goto(settings);
    await page.waitForSelector(".editor-row");
    await checkLayout(page, ".scenes label, .editor-row, .settings-nav a");
    await page.selectOption("#themeSelect", "system");
    await page.waitForSelector('html[data-theme="system"]');
    for (const scene of ["aurora", "solid", "lake"]) {
      await page.check('input[value="' + scene + '"]');
      await page.waitForFunction(async value => (await chrome.storage.local.get("zen_settings")).zen_settings.scene === value, scene);
      await page.goto(home);
      await page.waitForSelector('html[data-scene="' + scene + '"] .shortcut');
      const background = await page.evaluate(() => getComputedStyle(document.body, "::before").backgroundImage);
      if (scene === "lake") assert.match(background, /dusk.jpg/);
      if (scene === "solid") assert.equal(background, "none");
      if (scene === "aurora") assert.match(background, /radial-gradient/);
      await page.goto(settings);
      await page.waitForSelector('input[value="' + scene + '"]:checked');
    }
    await page.goto(base + "src/collections/collections.html");
    await page.waitForSelector("#importButton:enabled");
    await checkLayout(page, ".page-header, #empty, #importButton");
    assert.deepEqual(errors, []);
    console.log(locale, "offline backgrounds, persistence, minimal view, reduced motion and responsive layout passed");
  } finally {
    await context.close();
  }
}
checkAppearance("zh-CN").then(() => checkAppearance("en-US")).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
