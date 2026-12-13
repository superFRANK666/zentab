# Zentab - Zen Experience Layer for Chrome

Zentab is a Manifest V3 Chrome extension that adds a Zen Browser inspired experience layer: a calm new tab page, a left-side vertical tab overlay, local workspaces, a command palette, and a gentle focus mode.

## What It Can And Cannot Do

Chrome extensions cannot modify Chrome's native address bar, native tab strip, window frame, bookmarks bar, extension menu, settings pages, or native context menus. Zentab stays within extension APIs and uses a custom new tab page, content-script overlay, keyboard commands, `chrome.tabs`, `chrome.tabGroups`, and `chrome.storage.local`.

Workspace switching is implemented with tab grouping: the active workspace group is expanded, inactive workspace groups are collapsed. This is the closest reliable approximation available without controlling Chrome's native UI.

## Install

Use Chrome 111 or newer on desktop.

1. Open `chrome://extensions`.
2. Enable `Developer mode`.
3. Click `Load unpacked`.
4. Select the `zentab` folder.

No build step, server, paid API, or remote dependency is required.

## Use

- Open a new tab to see the Zentab start page.
- On normal `http` and `https` pages, use the left edge handle or shortcut to open the overlay.
- Click vertical tabs to switch, `×` to close, `+` to create a tab.
- Search open tabs by title or address in the command palette. Use ↑/↓ and Enter to switch, or Escape to dismiss.
- Focus affects the current page. Settings controls the default. In Auto hide mode, clicking outside an unpinned sidebar closes it.
- Configure theme, accent, sidebar behavior, workspaces, shortcuts, and reset from the extension options page.

## Default Shortcuts

- `Alt+Shift+Z`: Toggle Zen sidebar overlay.
- `Alt+Shift+P`: Open command palette.
- `Alt+Shift+N`: Open Zentab new tab.
- `Alt+Shift+I`: Toggle focus mode.

Chrome Manifest V3 allows at most 4 registered extension commands. Workspace switching remains available inside the command palette instead of being registered as global shortcuts. Chrome may reserve or conflict with some shortcuts on certain systems. Change them at `chrome://extensions/shortcuts`.

## Files

```text
zentab/
  manifest.json
  README.md
  assets/
    icon16.png
    icon32.png
    icon48.png
    icon128.png
  src/
    background/service-worker.js
    content/content-script.js
    content/content-style.css
    newtab/newtab.html
    newtab/newtab.css
    newtab/newtab.js
    options/options.html
    options/options.css
    options/options.js
    shared/constants.js
    shared/storage.js
    shared/tabs.js
    shared/workspaces.js
    shared/palette.js
    shared/ui.js
```

## Permissions

- `storage`: Local settings, workspaces, shortcuts, and tab mappings.
- `tabs`: Query, activate, create, and close tabs.
- `tabGroups`: Approximate workspace visibility by grouping and collapsing tabs.
- `http://*/*`, `https://*/*`: Inject the optional overlay on normal web pages.

## Known Limits

- Native Chrome UI cannot be replaced.
- Overlay cannot run on `chrome://`, Chrome Web Store, extension pages from other extensions, or restricted pages.
- Workspaces are approximate because Chrome does not let extensions truly hide arbitrary tabs.
- Focus mode is intentionally gentle and may not catch every sticky header or ad container.
- Search defaults to Google. Choose Bing, DuckDuckGo or Baidu in Settings. Search terms are sent to the selected engine only on submission.
- Workspace selection is shared across windows. Counts and search results reflect the current window. Pinned tabs remain available across workspaces.
- Zentab manages only groups it created in the current browser session. Existing groups, including groups restored after restart, are left alone. Tab IDs are session-specific, so membership is not guaranteed across restarts.

## Extension Ideas

- Per-window workspace profiles.
- Drag-and-drop tab reassignment.
- Import/export settings JSON.
- Optional side panel support for Chrome versions where the Side Panel API is preferred.
- Richer command palette fuzzy search and aliases.

## Development checks

Use Node.js 22.12+ for the core tests. Browser checks use a temporary profile and require Playwright only for development.

```sh
node --test tests/core.test.mjs
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
```

To use an existing Chrome for Testing binary, set `CHROMIUM_PATH` to its executable path.
