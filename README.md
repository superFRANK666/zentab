<div align="center">
  <img src="assets/icon128.png" width="72" height="72" alt="">
  <h1>Zentab</h1>
  <p><strong>用侧栏整理 Chrome 标签页，把一组资料留到下次继续读。</strong></p>
  <p>Organize Chrome tabs in a sidebar and save groups of pages to revisit later.</p>
  <p>
    <a href="https://github.com/superFRANK666/zentab/releases/download/v1.3.0/Zentab-v1.3.0.zip"><strong>下载 v1.3.0 安装包 · Download ZIP</strong></a>
    &nbsp; · &nbsp;
    <a href="https://github.com/superFRANK666/zentab/releases/latest">最新发布版 · Latest release</a>
    &nbsp; · &nbsp;
    <a href="RELEASE_NOTES.md">更新日志 · Changelog</a>
  </p>
  <p>
    <a href="#中文安装教程">中文安装教程</a> ·
    <a href="#english-setup">English setup</a> ·
    <a href="#screenshots">运行截图 / Screenshots</a> ·
    <a href="#shortcuts">快捷键 / Shortcuts</a>
  </p>
</div>

> **[Zentab v1.3.0 · Simplify](https://github.com/superFRANK666/zentab/releases/tag/v1.3.0)**　命令面板优先显示最近网页，快捷链接「编辑」直达设置。再次查看标签集会优先复用当前窗口的管理页，保留未完成的编辑。<br>
> Recent pages appear first in the command palette. **Edit** jumps to Quick links. Reopening Collections reuses an available view in this window and keeps drafts intact.

![Zentab 网页侧栏，显示工作区、垂直标签和专注模式按钮 · Vertical tabs and workspaces on a sample page](docs/screenshots/sidebar.png)

## 中文安装教程

Zentab 是一款受 Zen Browser 启发的扩展，适用于 **桌面版 Chrome 111 及以上版本**。工作区用来整理当前打开的标签页，标签集用来保存以后还会用到的网页。数据保存在本机，无需注册或编译。

1. 直接下载 [Zentab-v1.3.0.zip](https://github.com/superFRANK666/zentab/releases/download/v1.3.0/Zentab-v1.3.0.zip)，或在[最新发布页](https://github.com/superFRANK666/zentab/releases/latest)的 **Assets** 中选择文件名以 `Zentab-v` 开头的扩展安装包。
2. 将 ZIP 解压到准备长期保留的文件夹，确认能直接看到 `manifest.json`、`_locales`、`assets` 和 `src`。
3. 在 Chrome 地址栏输入 `chrome://extensions/`，开启右上角的**开发者模式**。
4. 点击**加载已解压的扩展程序**，选择包含 `manifest.json` 的文件夹。
5. 打开新标签页，看到时钟和快捷链接即表示加载成功。刷新已打开的普通网页，按 `Alt+Shift+Z` 显示或隐藏侧栏。

**原目录升级**　将新版文件放到原安装目录，替换旧文件，确保 `manifest.json` 位置不变。在扩展管理页点击 Zentab 卡片上的重新加载按钮，再刷新已打开的网页。请保留安装目录和原有扩展，避免丢失本机设置。

### 用 v1.3.0 接着上次的工作

- **保存资料**　先打开需要保存的网页，再到新标签页点击「保存标签页」，按窗口或工作区取出候选网页，再按标题或网址筛选。勾选后新建标签集，或追加到已有标签集。原标签保持打开。只想保存当前网页时，按 `Alt+Shift+P`，搜索「保存此页」。
- **下次继续**　在侧栏打开「标签集」，按名称、标题或网址搜索。点击星标可将最多 3 个常用标签集固定到新标签页。选择目标工作区后，勾选需要恢复的网页。每次最多在后台打开 20 个，当前窗口已打开的网页可以直接切换过去。
- **移动标签**　将侧栏或最近标签里的网页拖到工作区，或点击旁边的 ↗ 选择目的地。也可以在命令面板搜索「将当前标签页移到」。固定标签和手动分组的标签需先解除固定或移出该组。
- **切换语言**　在新标签页点击齿轮，进入「常规 → 界面语言」，可选跟随浏览器、简体中文或 English。工作区名称等自定义内容保持原样。

## English setup

Zentab is a Zen Browser–inspired extension for **desktop Chrome 111 or later**. Workspaces organize open tabs. Collections save links for your next session. Data stays on your device. No account or build step is required.

1. Download [Zentab-v1.3.0.zip](https://github.com/superFRANK666/zentab/releases/download/v1.3.0/Zentab-v1.3.0.zip) directly, or choose the ZIP starting with `Zentab-v` under **Assets** on the [latest release page](https://github.com/superFRANK666/zentab/releases/latest).
2. Extract the ZIP to a permanent folder. Check that `manifest.json`, `_locales`, `assets` and `src` are together in that folder.
3. Enter `chrome://extensions/` in Chrome’s address bar and enable **Developer mode**.
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Open a new tab. You should see the clock and quick links. Refresh an existing web page and press `Alt+Shift+Z` to toggle the sidebar.

**Updating in place** keeps the extension path stable. Replace the files in the original folder, click **Reload** on the Zentab card, then refresh open pages. Keep the extension installed and the folder in place to preserve local settings.

### Pick up where you left off in v1.3.0

- **Save a reading list.** Open the sites first, then choose **Save tabs** on the new tab page. Filter the window or a workspace by title or URL. Save the checked pages to a new or existing collection. The original tabs stay open. For a single web page, press `Alt+Shift+P` and search for **Save this page**.
- **Resume later.** Open **Collections** in the sidebar and search names, titles or URLs. Star up to three collections to keep them on the new tab page. Pick a workspace and check the links to reopen. Zentab opens up to 20 background tabs per click. Switch directly to a page already open in this window.
- **Move tabs.** Drag a sidebar or recent tab onto a workspace, use the ↗ menu, or search for **Move current tab to** in the command palette. Unpin pinned tabs or remove manually grouped tabs from their Chrome group before moving them.
- **Choose a language.** Open the gear on the new tab page and go to **General → Language**. Choose the browser default, English or 简体中文. Custom names stay as you entered them.

## 主分支界面预览 · UI preview on main

主分支 v1.4.0 在「设置 → 外观」提供山湖夜色、极光和纯色背景。新标签页右上角的眼睛按钮可暂时隐藏工作区、快捷链接和列表。再次点击或按 Esc 恢复。背景和图标均随扩展离线提供。正式版下载仍为 v1.3.0。

In the v1.4.0 source build, choose Mountain lake, Aurora or Solid under **Settings → Appearance**. Click the eye on a new tab to hide the workspace rail, shortcuts and lists for that tab. Click again or press Esc to restore them. The background and [Lucide icons](assets/lucide-LICENSE.txt) ship locally. The current release download is v1.3.0.

![新版新标签页 · New tab preview](docs/screenshots/preview-1.4.jpg)

## Screenshots

以下截图和页首侧栏均来自 Chrome 中实际运行的 v1.3.0，网页和标签为演示内容。<br>
Captured in Chrome with Zentab v1.3.0, using sample pages and tabs.

### 标签集 · Collections

三篇资料中已有一篇打开，只需将另外两篇恢复到 Research 工作区。<br>
One of three pages is already open. Restore the other two in the Research workspace.

![中文标签集，已勾选两个网页，第三个可直接切换 · Two pages selected for restore and one open tab](docs/screenshots/collections.png)

<details>
<summary>查看「更多」菜单 · See the More menu</summary>

「更多」可重命名、导出或删除整个标签集。搜索筛选会缩小批量打开的范围，导出仍包含本集全部网页。<br>
Use **More** to rename, export or delete the entire collection. Filtering narrows which pages you can reopen in a batch. The export still includes all pages in the collection.

![标签集的更多菜单 · Collection actions under More](docs/screenshots/more.png)

</details>

### 新标签页 · New tab

在左侧切换工作区，从星标标签集或最近标签继续浏览。<br>
Switch workspaces on the left or jump back into a pinned collection or recent tab.

![新标签页显示时钟、搜索、快捷链接、标签集和最近标签 · New tab with clock, search, shortcuts, collections and recent tabs](docs/screenshots/new-tab.png)

### 命令面板 · Command palette

在新标签页按 `Alt+Shift+P`，输入 `coast` 找到一个标签集和两个打开的标签。按 ↑ / ↓ 选择，Enter 打开，Esc 关闭。<br>
Type `coast` on the new tab palette to find one collection and two open tabs. Use ↑ / ↓ to select, Enter to open and Esc to dismiss.

![命令面板中的标签集和标签页 · A collection and two tabs matching coast](docs/screenshots/palette.png)

### 设置 · Settings

切换语言、主题和搜索引擎，编辑工作区名称和颜色。<br>
Choose a language, theme and search engine, then customize workspace names and colors.

![浅色设置页与工作区编辑器 · Light theme settings and workspace editor](docs/screenshots/settings.png)

## Shortcuts

| 默认快捷键 / Default | 中文 | English |
| --- | --- | --- |
| `Alt+Shift+Z` | 显示或隐藏网页侧栏 | Toggle the sidebar |
| `Alt+Shift+P` | 搜索命令和已打开的标签，新标签页还可搜索标签集名称 | Find commands and tabs, plus collection names on the new tab page |
| `Alt+Shift+N` | 打开 Zentab 新标签页 | Open a Zentab new tab |
| `Alt+Shift+I` | 切换当前页面的专注模式 | Toggle focus mode on the current page |

macOS 上的 Alt 对应 Option（⌥）。如果快捷键冲突，请在 `chrome://extensions/shortcuts` 中查看或修改。<br>
On macOS, Alt is Option (⌥). Check or reassign conflicting shortcuts at `chrome://extensions/shortcuts`.

## 备份与隐私 · Backups and privacy

- **保存范围**　只保存普通窗口的 HTTP/HTTPS 网页标题和网址，排除内嵌用户名或密码的地址。完整网址去重时保留查询参数和锚点。标签集保存链接，阅读进度、表单和网页正文不会随之保存。<br>
  **Saved data** includes titles and URLs of regular HTTP/HTTPS pages. Incognito tabs and addresses with embedded credentials are excluded. Matching uses the complete normalized URL, including queries and fragments. Page contents, form values and scroll positions are outside the backup.
- **导出**　可导出当前标签集或全部标签集。默认 JSON 是明文，完整网址可能含有敏感信息。单独导出时可选择移除标题、查询参数和锚点，并预览合并后的链接。分享前请复查名称和路径，部分链接可能依赖被移除的参数。<br>
  **Export** one collection or the entire library. The default JSON contains plain-text titles and full URLs that can include sensitive data. For one collection, you can omit page titles, queries and fragments, then review the merged links. Check names and paths before sharing. Some links require their original parameters.
- **导入**　先预览，确认后再添加。名称和网址顺序都相同的标签集将跳过。不会打开网页或覆盖已有内容。固定状态仅保留在本机。重置设置会保留标签集。<br>
  **Import** shows a preview before adding anything. Identical names and ordered URL lists are skipped. Import keeps existing collections intact and opens no tabs. Pins stay local. Resetting settings keeps collections.
- **容量**　最多 100 个标签集，每个最多 200 个网页。整个标签库和单个导入文件各限 2 MiB。<br>
  **Limits** are 100 collections with up to 200 pages each. The library and each import file are limited to 2 MiB each.

<details>
<summary>工作区、搜索与权限 · Workspaces, search and permissions</summary>

- **工作区**　Zentab 用 Chrome 标签组折叠非活动工作区。固定标签始终可见。工作区选择在窗口间共享，标签计数和打开的标签搜索仅覆盖当前窗口。<br>
  **Workspaces** use Chrome tab groups to collapse inactive workspaces. Pinned tabs stay available. Workspace selection is shared across windows. Counts and open-tab searches cover the current window.
- **重启浏览器**　Zentab 仅管理本次会话中由它创建的标签组。手动分组和重启后恢复的分组会保留，标签与工作区的对应关系可能变化。<br>
  **After a restart**, tab membership may change. Zentab manages only groups it created in the current session, leaving manual and restored groups alone.
- **网页侧栏**　侧栏覆盖普通网页，Chrome 原生标签栏仍然可见。在 `chrome://` 页面、Chrome 应用商店及其他受限页面无法使用。专注模式只会淡化部分固定元素。<br>
  **The sidebar** overlays ordinary web pages and leaves Chrome’s native tab strip in place. It cannot run on `chrome://` pages, the Chrome Web Store or other restricted pages. Focus mode dims selected fixed or sticky elements.
- **搜索**　命令面板在本地查找标签。提交新标签页的网络搜索时，搜索词会发送给所选引擎，默认为 Google，也可选 Bing、DuckDuckGo 或百度。<br>
  **Search** in the command palette runs locally. Submitting a web search from the new tab page sends the query to the selected engine. Google is the default, with Bing, DuckDuckGo and Baidu available in Settings.

| 权限 / Permission | 用途 / Purpose |
| --- | --- |
| `storage` | 本机保存设置、工作区、标签归属和标签集 / Store settings, workspaces, tab assignments and collections locally |
| `tabs` | 读取标题和网址，切换、新建和关闭标签 / Read titles and URLs, activate, create and close tabs |
| `tabGroups` | 创建、展开和折叠工作区标签组 / Create, expand and collapse workspace groups |
| `http://*/*`、`https://*/*` | 在普通网页显示侧栏、命令面板和专注模式 / Run the sidebar, command palette and focus mode on web pages |

</details>

## 开发与测试 · Development

[Manifest V3](manifest.json) · [Background](src/background/) · [Overlay](src/content/) · [New tab](src/newtab/) · [Collections](src/collections/) · [Settings](src/options/) · [Shared code](src/shared/) · [Release notes](RELEASE_NOTES.md)

使用 Node.js 22.12+ 运行核心测试。浏览器测试使用独立临时配置，只有开发测试需要 Playwright。<br>
Use Node.js 22.12+ for the core tests. Browser checks run in a temporary profile and require Playwright only for development.

```sh
node --test tests/*.test.mjs
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
node tests/appearance.browser.cjs
node tests/collections.browser.cjs
node tests/overlay.browser.cjs
node tests/navigation.browser.cjs
node tests/collections-scale.browser.cjs
```

最后一项在离线和模拟 4 倍 CPU 降速下运行，以 100 个标签集、2 万条测试链接验证搜索、备份、固定上限和并发编辑。<br>
The last check simulates a 4× CPU slowdown offline. It exercises search, backup, the pin limit and concurrent edits with 20,000 sample links across 100 collections.

如需使用本机 Chrome for Testing，将 `CHROMIUM_PATH` 设为其可执行文件路径。将 `ZENTAB_DIR` 设为解压目录可测试安装包。<br>
Set `CHROMIUM_PATH` to an existing Chrome for Testing executable or `ZENTAB_DIR` to an unpacked extension for package testing.

在仓库根目录打包已提交的扩展文件。<br>
Package the committed extension files from the repository root.

```sh
git archive --format=zip --output=Zentab-v1.4.0.zip HEAD manifest.json _locales assets src
```
