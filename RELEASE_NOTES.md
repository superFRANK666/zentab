# Zentab v1.1.0

- Find open tabs from either command palette. Search by title or address, then press Enter to switch. Arrow keys move through results, including across pages of 60 matches.
- Choose a search engine in Settings. Localhost and loopback development addresses default to HTTP.
- Keep focus mode local to the page. Auto hide respects the sidebar pin. Light themes, narrower windows, keyboard focus and reduced motion are supported.
- Limit tab broadcasts to active web tabs and refresh background pages on return. Serialize writes and reconcile tab changes in batches.
- Protect manually created Chrome groups. Only groups created by Zentab during the current session are managed.
- Use a closed overlay shadow root and local initials in place of third-party favicon requests.
- Requires Chrome 111 or newer. Reload existing web pages after updating the extension to pick up the new content script.

# Zentab v1.0.0

Initial public release of Zentab, a local Manifest V3 Chrome extension that adds a Zen Browser inspired experience layer to Chrome.

## Highlights

- Custom Zen style new tab page with search, shortcuts, workspaces, current time, and recent open tabs.
- Shadow DOM based page overlay with vertical tabs, tab switching, tab close, new tab, workspace list, and command palette entry.
- Local workspace model stored in `chrome.storage.local`.
- Workspace switching through `chrome.tabGroups`, with inactive workspace groups collapsed as a Chrome-compatible approximation.
- Keyboard-first command palette for new tabs, closing tabs, copying URLs, opening settings, toggling the sidebar, toggling focus mode, and switching workspaces.
- Gentle focus mode that reduces sticky headers, fixed sidebars, cookie prompts, and ad-like containers without permanently modifying pages.
- Options page for theme, accent color, sidebar defaults, focus mode default, workspaces, quick links, and reset.

## Chrome Extension Notes

Chrome extensions cannot replace native Chrome UI such as the address bar, browser tab strip, window frame, extension menu, or native context menus. Zentab intentionally works within Manifest V3 APIs and renders its experience through extension pages and content-script overlays.

Manifest V3 allows at most 4 registered extension commands. Zentab registers only:

- `toggle-sidebar`
- `open-command-palette`
- `new-zen-tab`
- `toggle-focus-mode`

Workspace switching remains available inside the command palette.

## Validation

- `manifest.json` parses successfully.
- Manifest paths point to existing files.
- All JavaScript files pass `node --check`.
