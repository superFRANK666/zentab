// Classic script shared by the isolated content world and the new tab page.
function createZenPalette({ elements, prefix, commands, onError }) {
  const { t } = ZenLocale;
  const { palette, paletteInput: input, paletteList: list } = elements;
  let previous;
  let selected = 0;
  let matches = [];
  let start = 0;
  const pageSize = 60;
  const open = () => palette.classList.contains("is-open");

  function highlight(index) {
    const old = list.children[selected - start];
    old?.classList.remove("is-selected");
    old?.setAttribute("aria-selected", "false");
    selected = matches.length ? (index + matches.length) % matches.length : 0;
    if (selected < start || selected >= start + pageSize) drawPage();
    const row = list.children[selected - start];
    if (!row) return;
    row.classList.add("is-selected");
    row.setAttribute("aria-selected", "true");
    row.scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", row.id);
  }

  function render() {
    if (!open()) return;
    input.setAttribute("aria-label", t("Search commands and open tabs"));
    const query = input.value.trim().toLowerCase();
    matches = commands().filter(item => !query ? !item.searchOnly :
      [item.title, item.subtitle, item.keywords].some(text => text?.toLowerCase().includes(query))
    );
    list.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    if (!matches.length) {
      list.textContent = t("No matching commands or tabs.");
      return;
    }
    selected = Math.min(selected, matches.length - 1);
    drawPage();
    highlight(selected);
  }

  // Keep keyboard navigation across the entire result set with bounded DOM work.
  function drawPage() {
    start = Math.floor(selected / pageSize) * pageSize;
    const rows = document.createDocumentFragment();
    matches.slice(start, start + pageSize).forEach((command, offset) => {
      const index = start + offset;
      const button = document.createElement("button");
      button.type = "button";
      button.tabIndex = -1;
      button.id = "zen-result-" + index;
      button.className = prefix + "palette-item";
      button.setAttribute("role", "option");
      button.setAttribute("aria-posinset", index + 1);
      button.setAttribute("aria-setsize", matches.length);
      button.addEventListener("click", () => run(command));
      const title = document.createElement("strong");
      title.textContent = command.title;
      const detail = document.createElement("span");
      detail.textContent = command.subtitle;
      button.append(zenIcon(command.icon || "command", 17), title, detail);
      rows.append(button);
    });
    if (matches.length > pageSize) {
      const info = document.createElement("div");
      info.textContent = t("{start}–{end} of {total} · ↑ ↓ or refine search", {
        start: start + 1, end: Math.min(start + pageSize, matches.length), total: matches.length
      });
      rows.append(info);
    }
    list.replaceChildren(rows);
  }

  function close() {
    if (!open()) return;
    palette.classList.remove("is-open");
    palette.setAttribute("aria-hidden", "true");
    previous?.focus({ preventScroll: true });
    list.replaceChildren();
    matches = [];
  }

  async function run(command) {
    close();
    try {
      await command.run();
    } catch (error) {
      onError(error.message || "Command failed.");
    }
  }

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-label", t("Search commands and open tabs"));
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "true");
  list.setAttribute("role", "listbox");
  palette.addEventListener("click", event => {
    if (event.target === palette) close();
  });
  input.addEventListener("input", () => {
    selected = 0;
    render();
  });
  palette.addEventListener("keydown", event => {
    if (event.isComposing) return;
    event.stopPropagation();
    if (!["ArrowDown", "ArrowUp", "Enter", "Escape", "Tab"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Escape") close();
    if (event.key === "Tab") input.focus();
    if (event.key === "ArrowDown") highlight(selected + 1);
    if (event.key === "ArrowUp") highlight(selected - 1);
    if (event.key === "Enter" && matches[selected]) run(matches[selected]);
  });

  return {
    render,
    close,
    open() {
      if (open()) return;
      previous = input.getRootNode().activeElement || document.activeElement;
      palette.classList.add("is-open");
      palette.setAttribute("aria-hidden", "false");
      input.value = "";
      selected = 0;
      render();
      input.focus();
    }
  };
}

async function zenCreateWorkspace(request, refresh) {
  const { t } = ZenLocale;
  const name = window.prompt(t("Workspace name"), t("New Workspace"))?.trim();
  if (!name) return;
  const result = await request({ type: ZenBridge.messages.workspaceCreate, name });
  if (result.ok) await refresh();
}

// Keep recent pages immediately reachable. Large saved libraries only enter
// the result set when typing, and are never sent to content scripts.
function zenCommands({ state, actions, request, browse, save, copy, extra = [] }) {
  const { t } = ZenLocale;
  const msg = ZenBridge.messages;
  const home = !copy;
  const internal = path => state.tabs.find(tab => tab.url.split("#")[0] === chrome.runtime.getURL(path));
  const settings = internal("src/options/options.html");
  const library = internal("src/collections/collections.html");
  const activate = tabId => request({ type: msg.activateTab, tabId });
  const pages = state.tabs.filter(tab => (home || !tab.active) && /^https?:/i.test(tab.url))
    .sort((a, b) => b.lastAccessed - a.lastAccessed);
  const tabs = pages.map(tab => ({
    icon: "globe", title: tab.title, subtitle: t("Tab") + " · " + tab.url,
    keywords: "switch tab 标签页", run: () => activate(tab.id)
  }));
  const other = state.tabs.filter(tab => !tab.active && !/^https?:/i.test(tab.url) &&
    !tab.url.startsWith(chrome.runtime.getURL(""))).map(tab => ({
      icon: "globe", title: tab.title, subtitle: t("Tab"), searchOnly: true, run: () => activate(tab.id)
    }));
  return [
    ...tabs.slice(0, 5),
    ...(browse ? [{
      icon: "layers", title: t(library ? "Switch to collections" : "Open collections"),
      subtitle: t("Browse saved pages"), keywords: "open collections switch to collections library 打开标签集 切换到标签集",
      run: browse
    }] : []),
    ...(save ? [{
      icon: "folder", title: t(home ? "Save tabs…" : "Save this page…"),
      subtitle: t(home ? "Choose pages from this window" : "Choose a collection"),
      keywords: "save collection bookmark 收藏 保存 标签集", run: save
    }] : []),
    { id: "settings", icon: "settings", title: t(settings ? "Switch to settings" : "Open settings"),
      subtitle: t("Theme, shortcuts, workspaces"), keywords: "open settings switch to settings options preferences 打开设置 切换到设置",
      run: () => settings ? activate(settings.id) : request({ type: msg.openOptions }) },
    ...extra,
    ...actions.commands(),
    { id: "new-tab", title: t("New tab"), subtitle: t("Open a Zentab page"),
      searchOnly: home, keywords: "tab create", run: () => request({ type: msg.newTab }) },
    ...(copy ? [{ id: "copy-url", title: t("Copy current URL"), subtitle: location.href,
      keywords: "clipboard url", run: copy }] : []),
    { id: "close-tab", title: t("Close current tab"), subtitle: t("Close this page"),
      searchOnly: home, keywords: "tab close", run: () => request({ type: msg.closeCurrentTab }) },
    ...tabs.slice(5), ...other
  ];
}

// Avoid loading arbitrary favicon URLs from other tabs into the current page.
function zenTabIcon(tab) {
  const icon = document.createElement("span");
  icon.className = "zen-tab-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = Array.from(tab.title.trim())[0]?.toUpperCase() || "•";
  return icon;
}
