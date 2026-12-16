const { chromium } = require("playwright");
const { resolve } = require("node:path");

async function launch({ profile = "", locale = "en-US" } = {}) {
  const root = resolve(process.env.ZENTAB_DIR || process.cwd());
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    locale,
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--disable-extensions-except=" + root, "--load-extension=" + root]
  });
  context.setDefaultTimeout(10000);
  const errors = [];
  context.on("weberror", err => errors.push(err.error().message));
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    const base = new URL("/", worker.url()).href;
    return { context, worker, base, page: context.pages()[0], errors };
  } catch (error) {
    await context.close();
    throw error;
  }
}

module.exports = { launch };
