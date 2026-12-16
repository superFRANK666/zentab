# Zentab v1.3.0 · Simplify

[下载扩展安装包 · Download Zentab-v1.3.0.zip](https://github.com/superFRANK666/zentab/releases/download/v1.3.0/Zentab-v1.3.0.zip) · [GitHub Release](https://github.com/superFRANK666/zentab/releases/tag/v1.3.0)

## 更新亮点

- 缩小矮窗口中的时钟，将保存入口移至标签集标题旁。最近网页按本窗口的普通网页计数。新版默认快捷链接移除 Google Search，升级保留已有链接。
- 快捷链接「编辑」直接定位设置编辑区。设置分为常规、外观、工作区、快捷链接、数据与重置。逐行保存时保留其他行的草稿。
- 查看标签集时优先复用当前窗口的管理页。保存网页时保留来源和已有草稿。筛选结果显示数量，整集操作归入「更多」。
- 命令面板优先显示最近网页，在新标签页输入关键词可查找标签集。网页侧栏区分创建工作区、新建标签页与页面专注模式。
- 未增加权限。原有标签集和备份格式保持兼容。

## Changes

- Short windows use a compact clock. Save tabs sits next to Collections. Recent counts reflect web pages in the current window. Existing shortcuts survive the change to fresh defaults.
- Edit jumps to Quick links. Five settings sections separate browsing preferences, appearance, workspace management, links and reset. Saving one row preserves other drafts.
- Browsing collections reuses an available view in the same window. Capture preserves the source tab and existing drafts. Filter counts and the More menu clarify which actions affect the entire collection.
- Recent sites lead the palette. Type on the new tab page to find collections. Sidebar controls distinguish creating a workspace, opening a tab and toggling focus mode.
- Permissions and backup format are unchanged.

# Zentab v1.2.0

[下载扩展安装包 · Download Zentab-v1.2.0.zip](https://github.com/superFRANK666/zentab/releases/download/v1.2.0/Zentab-v1.2.0.zip) · [GitHub Release](https://github.com/superFRANK666/zentab/releases/tag/v1.2.0)

## 更新亮点

- 将当前网页、整个窗口或一个工作区的网页保存为本地标签集。可按标题和网址筛选，最多将 3 个常用标签集固定到新标签页。
- 选择目标工作区，按需恢复网页，每次最多在后台打开 20 个。当前窗口已打开的网页会跳过，上一批跳转后的标签仍在时也不会重复打开。
- 支持 JSON 备份和导入预览。单独导出一个标签集时，可移除网页标题、查询参数和锚点。完整备份包含明文标题和网址，分享前请核对文件内容。
- 拖动标签页、点击 ↗ 或使用命令面板即可移动标签。界面支持简体中文和英文。工作区菜单按需加载，减少大量标签页同时打开时的渲染开销。
- 仍支持桌面版 Chrome 111 及以上版本，无新增权限。升级时请将包括 `_locales` 在内的文件解压到原安装目录，重新加载扩展并刷新已打开的网页。

## Collections

- Save selected web pages from the current window or one workspace. Filter by title or URL, append to an existing collection, or use **Save this page** on a website. The original tabs stay open.
- Search saved pages, rename collections, remove links and pin up to three collections to the new tab page. Collections survive browser restarts and settings resets.
- Reopen selected pages in a workspace. Each click opens up to 20 background tabs. Pages already open in that window are skipped, and redirects are excluded from the next batch while their tabs remain open.
- Export one collection or the entire library as JSON. A single export can replace titles with host names and omit queries and fragments. Review paths and collection names before sharing. Full backups contain plain-text titles and complete URLs. Pins are local preferences.
- Preview and validate imports. Identical collection names and ordered URL lists are skipped. Imports never overwrite existing collections or open tabs. Stale edits from another view are rejected.
- Collections accept HTTP and HTTPS pages in regular windows, excluding embedded credentials. Limits are 100 collections, 200 links per collection and 2 MiB each for the library and import file.

## Workspaces and interface

- Move a tab by dragging it to a workspace, using its ↗ menu or searching for **Move current tab to** in the command palette. Moving the active tab follows it into the destination. Pinned tabs and manually grouped tabs stay protected.
- Use English or Simplified Chinese across the sidebar, new tab, collections, settings and command palette. The interface follows the browser language by default. Chrome controls use its own locale.
- Build workspace menus on demand, plan Chrome groups in one pass and skip unchanged group updates. Restrict direct local storage access to trusted extension contexts.

## Upgrade

Chrome 111 or newer is required. No new permissions are requested. Include `_locales` alongside `manifest.json`, `assets` and `src`. Replace the files in the original folder, reload Zentab in `chrome://extensions/` and refresh existing web pages.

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
