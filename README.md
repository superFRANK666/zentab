<div align="center">
  <img src="assets/icon128.png" width="72" height="72" alt="">
  <h1>Zentab</h1>
  <p><strong>在 Chrome 里用垂直侧栏整理标签，按标题或网址找回打开的页面。</strong></p>
  <p>Organize Chrome tabs in a vertical sidebar and find open pages by title or URL.</p>
  <p>
    <a href="https://github.com/superFRANK666/zentab/releases/latest"><strong>下载最新版 · Latest release</strong></a>
    &nbsp; · &nbsp;
    <a href="https://github.com/superFRANK666/zentab/releases/download/v1.1.0/Zentab-v1.1.0.zip"><strong>v1.1.0 ZIP</strong></a>
  </p>
  <p>
    <a href="#中文安装教程">中文安装教程</a> ·
    <a href="#english-setup">English setup</a> ·
    <a href="#screenshots">运行截图 / Screenshots</a> ·
    <a href="#shortcuts">快捷键 / Shortcuts</a>
  </p>
</div>

![Zentab 网页侧栏，显示工作区、垂直标签和专注模式按钮 · Vertical tabs and workspaces on a sample page](docs/screenshots/sidebar.png)

## 中文安装教程

Zentab 是一款受 Zen Browser 启发的 Chrome 扩展。你可以把工作、阅读和个人页面分到不同工作区，在新标签页访问常用网站，也可以直接在当前网页打开命令面板。设置和快捷链接保存在本机，无需注册或编译。

**适用于桌面版 Chrome 111 及以上版本。** 当前扩展界面使用英文。

1. 打开[最新版下载页](https://github.com/superFRANK666/zentab/releases/latest)，在 **Assets** 下下载文件名以 `Zentab-v` 开头的 ZIP。也可以[直接下载 v1.1.0](https://github.com/superFRANK666/zentab/releases/download/v1.1.0/Zentab-v1.1.0.zip)。
2. 将 ZIP 解压到准备长期保留的文件夹。打开文件夹，确认能直接看到 `manifest.json`、`assets` 和 `src`。
3. 在 Chrome 地址栏输入 `chrome://extensions/`，开启右上角的**开发者模式**。
4. 点击**加载已解压的扩展程序**，选择第 2 步中包含 `manifest.json` 的文件夹。
5. 打开新标签页，看到时钟和快捷链接即表示加载成功。刷新已打开的普通网页，按 `Alt+Shift+Z` 显示或隐藏侧栏。

**首次使用**　按 `Alt+Shift+P`，输入网页标题的一部分，用 ↑ / ↓ 选择，再按 Enter 跳转。想让侧栏平时收起，可以在新标签页点击齿轮，将 **Sidebar default** 设为 **Auto hide**。

**更新**　将新版解压到原安装目录，替换旧文件。在 `chrome://extensions/` 中点击 Zentab 卡片上的重新加载按钮，再刷新已打开的网页。请保留安装目录，Chrome 会从这里读取扩展。

## English setup

Zentab is a Zen Browser–inspired extension for **desktop Chrome 111 or later**. Separate work, reading and personal tabs into workspaces, start from a new tab with your favorite links, or switch pages from the command palette. Settings and quick links stay on your device. No account or build step is required.

1. Open the [latest release](https://github.com/superFRANK666/zentab/releases/latest) and download the `Zentab-v…zip` file under **Assets**, or [download v1.1.0 directly](https://github.com/superFRANK666/zentab/releases/download/v1.1.0/Zentab-v1.1.0.zip).
2. Extract the ZIP to a permanent folder. Open it and look for `manifest.json`, `assets` and `src` together.
3. Enter `chrome://extensions/` in Chrome’s address bar and enable **Developer mode**.
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Open a new tab. You should see the clock and quick links. Refresh an existing web page and press `Alt+Shift+Z` to toggle the sidebar.

**Try it** — Press `Alt+Shift+P`, type part of a page title, use ↑ / ↓ to select a result and press Enter. To keep the sidebar out of the way, open the gear on the new tab page and set **Sidebar default** to **Auto hide**.

**Update** — Replace the files in the original installation folder with the new ZIP contents. Click **Reload** on the Zentab card at `chrome://extensions/`, then refresh open web pages. Keep the folder in place so Chrome can load the extension.

## Screenshots

以下截图和页首侧栏均来自 Chrome 中实际运行的 v1.1.0，网页与标签为演示内容。<br>
Captured in Chrome with the published v1.1.0 extension, using sample pages and tabs.

### 新标签页 · New tab

从左侧切换工作区，或从右侧返回最近浏览的页面。<br>
Switch workspaces on the left or revisit a recent tab on the right.

![深色新标签页，显示时钟、搜索栏、快捷链接和最近标签 · Dark new tab with clock, search, quick links and recent tabs](docs/screenshots/new-tab.png)

### 命令面板 · Command palette

输入 `coast` 就能找到两个相关标签。按 Esc 关闭面板。<br>
Typing `coast` finds two matching tabs. Press Esc to dismiss the palette.

![命令面板中的两个匹配标签 · Two open tabs matching coast](docs/screenshots/palette.png)

### 设置 · Settings

切换浅色、深色或跟随系统，选择搜索引擎，编辑工作区名称和颜色。<br>
Choose light, dark or system mode, pick a search engine and customize workspace names and colors.

![浅色设置页与工作区编辑器 · Light theme settings and workspace editor](docs/screenshots/settings.png)

## Shortcuts

| 默认快捷键 / Default | 中文 | English |
| --- | --- | --- |
| `Alt+Shift+Z` | 显示或隐藏网页侧栏 | Toggle the sidebar |
| `Alt+Shift+P` | 搜索命令和已打开的标签 | Search commands and open tabs |
| `Alt+Shift+N` | 打开 Zentab 新标签页 | Open a Zentab new tab |
| `Alt+Shift+I` | 切换当前页面的专注模式 | Toggle focus mode on the current page |

macOS 上的 Alt 对应 Option（⌥）。如果快捷键冲突，请在 `chrome://extensions/shortcuts` 中查看或修改。<br>
On macOS, Alt is Option (⌥). Check or reassign conflicting shortcuts at `chrome://extensions/shortcuts`.

## 使用限制与隐私 · Limits and privacy

- **工作区**　Zentab 用 Chrome 标签组折叠非活动工作区。固定标签始终可见。工作区选择在窗口间共享，标签计数和搜索结果只覆盖当前窗口。<br>
  **Workspaces** use Chrome tab groups to collapse inactive workspaces. Pinned tabs stay available. Workspace selection is shared across windows, while counts and search results cover the current window.
- **重启浏览器**　Zentab 仅管理本次会话中由它创建的标签组，不接管手动分组或重启后恢复的分组。重启后标签与工作区的对应关系可能变化。<br>
  **After a restart**, tab membership may change. Zentab manages only groups it created in the current session, leaving manual and restored groups alone.
- **网页侧栏**　侧栏覆盖普通网页，不替换 Chrome 原生标签栏。在 `chrome://` 页面、Chrome 应用商店及其他受限页面无法使用。专注模式只会淡化部分固定元素。<br>
  **The sidebar** overlays ordinary web pages and leaves Chrome’s native tab strip in place. It cannot run on `chrome://` pages, the Chrome Web Store or other restricted pages. Focus mode dims selected fixed or sticky elements.
- **搜索**　命令面板在本地查找标签。提交新标签页的网络搜索时，搜索词会发送给所选引擎，默认为 Google，也可选 Bing、DuckDuckGo 或百度。<br>
  **Search** in the command palette runs locally. Submitting a web search from the new tab page sends the query to the selected engine. Google is the default, with Bing, DuckDuckGo and Baidu available in Settings.

<details>
<summary>权限用途 · Permissions</summary>

| 权限 / Permission | 用途 / Purpose |
| --- | --- |
| `storage` | 保存本地设置、工作区和标签归属 / Store settings, workspaces and tab assignments locally |
| `tabs` | 读取标签标题和网址，切换、新建和关闭标签 / Read titles and URLs, activate, create and close tabs |
| `tabGroups` | 创建、展开和折叠工作区标签组 / Create, expand and collapse workspace groups |
| `http://*/*`、`https://*/*` | 在普通网页显示侧栏、命令面板和专注模式 / Run the sidebar, command palette and focus mode on web pages |

</details>

## 开发与测试 · Development

[Manifest V3](manifest.json) · [Background](src/background/) · [Overlay](src/content/) · [New tab](src/newtab/) · [Settings](src/options/) · [Shared code](src/shared/) · [Release notes](RELEASE_NOTES.md)

使用 Node.js 22.12+ 运行核心测试。浏览器测试使用独立临时配置，只有开发测试需要 Playwright。<br>
Use Node.js 22.12+ for the core tests. Browser checks run in a temporary profile and require Playwright only for development.

```sh
node --test tests/core.test.mjs
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
```

如需使用本机 Chrome for Testing，将 `CHROMIUM_PATH` 设为其可执行文件路径。<br>
To use an existing Chrome for Testing binary, set `CHROMIUM_PATH` to its executable path.
