(() => {
  const HOST_ID = "zentab-overlay-root";
  const MSG = {
    getBootstrap: "ZEN_GET_BOOTSTRAP",
    activateTab: "ZEN_ACTIVATE_TAB",
    closeTab: "ZEN_CLOSE_TAB",
    closeCurrentTab: "ZEN_CLOSE_CURRENT_TAB",
    newTab: "ZEN_NEW_TAB",
    openOptions: "ZEN_OPEN_OPTIONS",
    workspaceCreate: "ZEN_WORKSPACE_CREATE",
    openCollections: "ZEN_OPEN_COLLECTIONS",
    toggleSidebar: "ZEN_TOGGLE_SIDEBAR",
    openCommandPalette: "ZEN_OPEN_COMMAND_PALETTE",
    toggleImmersive: "ZEN_TOGGLE_IMMERSIVE",
    tabsChanged: "ZEN_TABS_CHANGED",
    stateChanged: "ZEN_STATE_CHANGED",
    settingsChanged: "ZEN_SETTINGS_CHANGED"
  };

  if (document.getElementById(HOST_ID)) return;

  const state = {
    settings: null,
    workspaces: [],
    activeWorkspaceId: "",
    tabs: [],
    visible: false,
    collapsed: false,
    pinned: false,
    immersive: false,
    commands: []
  };

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.position = "fixed";
  host.style.inset = "0";
  host.style.zIndex = "2147483647";
  host.style.pointerEvents = "none";
  host.style.colorScheme = "dark";

  const shadow = host.attachShadow({ mode: "closed" });
  shadow.innerHTML = `
    <link rel="stylesheet" href="${chrome.runtime.getURL("src/content/content-style.css")}">
    <button class="zen-edge-handle" id="edgeHandle" type="button" title="Open Zentab" aria-label="Open Zentab">Z</button>
    <aside class="zen-sidebar" id="sidebar" aria-label="Zentab sidebar">
      <header class="zen-sidebar-header">
        <button class="zen-brand" id="brandButton" type="button" title="Toggle collapse" aria-label="Toggle collapse">Z</button>
        <div class="zen-title-block">
          <strong>Zentab</strong>
          <span id="workspaceLabel">Workspace</span>
        </div>
        <button class="zen-icon-button" id="pinButton" type="button" title="Pin sidebar" aria-label="Pin sidebar">⌖</button>
        <button class="zen-icon-button" id="closeButton" type="button" title="Hide sidebar" aria-label="Hide sidebar">×</button>
      </header>
      <section class="zen-workspaces">
        <div class="zen-section-heading">
          <span>Workspaces</span>
          <button class="zen-mini-button" id="addWorkspaceButton" type="button" title="New workspace" aria-label="New workspace">+</button>
        </div>
        <nav class="zen-workspace-list" id="workspaceList"></nav>
      </section>
      <section class="zen-tabs">
        <div class="zen-section-heading">
          <span>Tabs</span>
          <button class="zen-mini-button" id="newTabButton" type="button" title="New tab" aria-label="New tab">+</button>
        </div>
        <div class="zen-tab-list" id="tabList"></div>
      </section>
      <footer class="zen-sidebar-footer">
        <button class="zen-footer-button" id="paletteButton" type="button">Command</button>
        <button class="zen-footer-button" id="collectionsButton" type="button">Collections</button>
        <button class="zen-footer-button" id="immersiveButton" type="button">Focus</button>
      </footer>
    </aside>
    <section class="zen-palette" id="palette" aria-hidden="true">
      <div class="zen-palette-panel" role="dialog" aria-modal="true" aria-label="Command palette">
        <input id="paletteInput" autocomplete="off" spellcheck="false" placeholder="Search commands and open tabs">
        <div class="zen-palette-list" id="paletteList"></div>
      </div>
    </section>
    <div class="zen-toast" id="toast" role="status"></div>
  `;

  const elements = {};
  const ids = [
    "edgeHandle",
    "sidebar",
    "brandButton",
    "workspaceLabel",
    "pinButton",
    "closeButton",
    "addWorkspaceButton",
    "workspaceList",
    "newTabButton",
    "tabList",
    "paletteButton",
    "immersiveButton",
    "collectionsButton",
    "palette",
    "paletteInput",
    "paletteList",
    "toast"
  ];

  for (const id of ids) {
    elements[id] = shadow.getElementById(id);
  }

  const { t } = ZenLocale;
  const applyLanguage = ZenLocale.bind(shadow);
  applyLanguage("auto");
  const actions = createZenTabActions({ state, request, notify, refresh });
  const palette = createZenPalette({ elements, prefix: "zen-", commands: () => state.commands, onError: notify });
  let revision = 0;
  let toastTimer = 0;
  const lightMode = matchMedia("(prefers-color-scheme: light)");
  lightMode.addEventListener("change", render);
  elements.sidebar.inert = true;

  document.documentElement.append(host);
  injectImmersiveStyle();
  bindEvents();
  if (!document.hidden) refresh();

  function bindEvents() {
    elements.edgeHandle.addEventListener("click", () => setSidebarVisible(true));
    elements.closeButton.addEventListener("click", () => setSidebarVisible(false));
    elements.brandButton.addEventListener("click", toggleCollapsed);
    elements.pinButton.addEventListener("click", togglePinned);
    elements.newTabButton.addEventListener("click", () => request({ type: MSG.newTab }));
    elements.paletteButton.addEventListener("click", palette.open);
    elements.collectionsButton.addEventListener("click", () => openCollections(false));
    elements.immersiveButton.addEventListener("click", toggleImmersive);
    elements.addWorkspaceButton.addEventListener("click", createWorkspaceFromPrompt);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refresh();
    });
    document.addEventListener("keydown", event => {
      if (event.isTrusted && event.key === "Escape" && !event.isComposing && !state.pinned) {
        setSidebarVisible(false);
      }
    });
    document.addEventListener("pointerdown", event => {
      if (event.isTrusted && state.visible && state.settings?.sidebarMode === "auto" &&
          !state.pinned && !event.composedPath().includes(host)) setSidebarVisible(false);
    }, true);

    chrome.runtime.onMessage.addListener((message) => {
      if (!message || document.hidden) return;
      if (message.type === MSG.toggleSidebar) toggleSidebar();
      if (message.type === MSG.openCommandPalette) palette.open();
      if (message.type === MSG.toggleImmersive) toggleImmersive();
      if ([MSG.tabsChanged, MSG.stateChanged, MSG.settingsChanged].includes(message.type)) {
        refresh();
      }
    });
  }

  async function request(message) {
    const response = await send(message);
    if (!response.ok) notify(response.error || "Action failed.");
    return response;
  }

  function send(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          const error = chrome.runtime.lastError;
          if (error) {
            resolve({ ok: false, error: error.message });
            return;
          }
          resolve(response || { ok: false, error: "No response from Zentab." });
        });
      } catch (error) {
        resolve({ ok: false, error: error.message || String(error) });
      }
    });
  }

  async function refresh() {
    if (actions.deferRefresh()) return;
    const current = ++revision;
    const response = await send({ type: MSG.getBootstrap });
    if (current !== revision || actions.deferRefresh()) return;
    if (!response.ok) {
      notify(response.error || "Unable to read tabs.");
      return;
    }

    const previous = state.settings;
    state.settings = response.settings || {};
    applyLanguage(state.settings.language);
    state.workspaces = response.workspaces || [];
    state.activeWorkspaceId = response.activeWorkspaceId;
    state.tabs = response.tabs || [];
    if (previous?.sidebarMode !== state.settings.sidebarMode) {
      state.collapsed = state.settings.sidebarMode === "collapsed";
      state.visible = state.settings.sidebarMode !== "auto";
    }
    if (previous?.immersiveDefault !== state.settings.immersiveDefault) {
      applyImmersive(state.settings.immersiveDefault);
    }
    render();
  }

  function render() {
    if (!state.settings) return;
    host.dataset.theme = state.settings.theme === "system" ? (lightMode.matches ? "light" : "dark") : state.settings.theme;
    elements.sidebar.inert = !state.visible;
    elements.edgeHandle.inert = state.visible;
    elements.pinButton.setAttribute("aria-pressed", state.pinned);
    elements.immersiveButton.setAttribute("aria-pressed", state.immersive);
    const activeWorkspace = state.workspaces.find((workspace) => workspace.id === state.activeWorkspaceId);
    elements.workspaceLabel.textContent = activeWorkspace?.name || t("Workspace");
    elements.collectionsButton.hidden = Boolean(state.tabs.find(tab => tab.active)?.incognito);
    elements.sidebar.style.setProperty("--accent", state.settings.accent || "#8bd3dd");
    elements.palette.style.setProperty("--accent", state.settings.accent || "#8bd3dd");
    elements.sidebar.classList.toggle("is-visible", state.visible);
    elements.sidebar.classList.toggle("is-collapsed", state.collapsed);
    elements.sidebar.classList.toggle("is-pinned", state.pinned);
    elements.edgeHandle.classList.toggle("is-hidden", state.visible);
    elements.immersiveButton.classList.toggle("is-active", state.immersive);
    elements.pinButton.classList.toggle("is-active", state.pinned);
    if (state.visible) {
      renderWorkspaces();
      renderTabs();
    }
    buildCommands();
    palette.render();
  }

  function renderWorkspaces() {
    elements.workspaceList.replaceChildren();
    for (const workspace of state.workspaces) {
      const button = document.createElement("button");
      button.className = "zen-workspace-item";
      button.title = workspace.name;
      button.type = "button";
      button.classList.toggle("is-active", workspace.id === state.activeWorkspaceId);
      button.setAttribute("aria-label", workspace.name);
      button.setAttribute("aria-pressed", workspace.id === state.activeWorkspaceId);
      actions.bindTarget(button, workspace);
      button.addEventListener("click", () => request({ type: "ZEN_WORKSPACE_SWITCH", workspaceId: workspace.id }));

      const dot = document.createElement("span");
      dot.className = `zen-color-dot color-${workspace.color || "grey"}`;
      const name = document.createElement("span");
      name.textContent = workspace.name;
      const count = document.createElement("small");
      count.textContent = String(workspace.tabIds?.length || 0);
      button.append(dot, name, count);
      elements.workspaceList.append(button);
    }
  }

  function renderTabs() {
    elements.tabList.replaceChildren();
    const tabWorkspaceMap = new Map();
    for (const workspace of state.workspaces) {
      for (const tabId of workspace.tabIds || []) {
        tabWorkspaceMap.set(Number(tabId), workspace.id);
      }
    }

    const visibleTabs = state.tabs.filter((tab) => {
      const assigned = tabWorkspaceMap.get(Number(tab.id));
      return !assigned || assigned === state.activeWorkspaceId || tab.active;
    });

    for (const tab of visibleTabs) {
      const item = document.createElement("button");
      item.className = "zen-tab-item";
      item.type = "button";
      item.classList.toggle("is-active", tab.active);
      item.addEventListener("click", () => request({ type: MSG.activateTab, tabId: tab.id }));

      item.title = tab.title;
      const favicon = zenTabIcon(tab);

      const copy = document.createElement("span");
      copy.className = "zen-tab-copy";
      const title = document.createElement("strong");
      title.textContent = tab.title || "Untitled";
      const url = document.createElement("span");
      url.textContent = displayUrl(tab.url || "");
      copy.append(title, url);

      const close = document.createElement("button");
      close.type = "button";
      close.setAttribute("aria-label", t("Close {title}", { title: tab.title }));
      close.className = "zen-close-tab";
      close.textContent = "×";
      close.title = t("Close tab");
      close.addEventListener("click", (event) => {
        event.stopPropagation();
        request({ type: MSG.closeTab, tabId: tab.id });
      });

      const row = document.createElement("div");
      row.className = "zen-tab-row";
      item.append(favicon, copy);
      const move = actions.bindSource(item, tab);
      row.append(item);
      if (move) row.append(move);
      row.append(close);
      elements.tabList.append(row);
    }
  }

  function displayUrl(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return String(url || "New tab").replace(/^https?:\/\//, "").split("/")[0];
    }
  }

  function setSidebarVisible(visible) {
    state.visible = visible;
    render();
  }

  function toggleSidebar() {
    setSidebarVisible(!state.visible);
  }

  function toggleCollapsed() {
    state.collapsed = !state.collapsed;
    render();
  }

  function togglePinned() {
    state.pinned = !state.pinned;
    notify(state.pinned ? "Sidebar pinned." : "Sidebar unpinned.");
    render();
  }

  async function createWorkspaceFromPrompt() {
    const name = window.prompt(t("Workspace name"), t("New Workspace"))?.trim();
    if (!name) return;
    const response = await request({ type: MSG.workspaceCreate, name });
    if (!response.ok) notify(response.error || "Could not create workspace.");
    await refresh();
  }

  function openCollections(captureCurrent) {
    return request({ type: MSG.openCollections, captureCurrent });
  }

  function buildCommands() {
    const privateTab = state.tabs.find(tab => tab.active)?.incognito;
    state.commands = [
      {
        id: "new-tab",
        title: t("New tab"),
        subtitle: t("Open a Zentab page"),
        keywords: "tab create",
        run: () => request({ type: MSG.newTab })
      },
      {
        id: "close-tab",
        title: t("Close current tab"),
        subtitle: t("Close this page"),
        keywords: "tab close",
        run: () => request({ type: MSG.closeCurrentTab })
      },
      {
        id: "copy-url",
        title: t("Copy current URL"),
        subtitle: location.href,
        keywords: "clipboard url",
        run: copyCurrentUrl
      },
      {
        id: "settings",
        title: t("Open settings"),
        subtitle: t("Theme, shortcuts, workspaces"),
        keywords: "options preferences",
        run: () => request({ type: MSG.openOptions })
      },
      {
        id: "toggle-sidebar",
        title: t("Toggle Zen sidebar"),
        subtitle: t(state.visible ? "Hide overlay" : "Show overlay"),
        keywords: "sidebar overlay",
        run: toggleSidebar
      },
      {
        id: "toggle-focus-mode",
        title: t("Toggle focus mode"),
        subtitle: t(state.immersive ? "Restore page chrome" : "Mute sticky distractions"),
        keywords: "focus ads sticky",
        run: toggleImmersive
      },
      ...(privateTab ? [] : [
        {
          title: t("Save this page…"),
          subtitle: t("Choose a collection"),
          keywords: "save collection bookmark 收藏 保存 标签集",
          run: () => openCollections(true)
        },
        {
          title: t("Open collections"),
          subtitle: t("Browse saved pages"),
          keywords: "collections library 标签集",
          run: () => openCollections(false)
        }
      ]),
      ...actions.commands(),
      ...zenTabCommands(state.tabs, tabId => request({ type: MSG.activateTab, tabId }))
    ];
  }

  async function copyCurrentUrl() {
    try {
      await navigator.clipboard.writeText(location.href);
      notify("URL copied.");
    } catch {
      const input = document.createElement("textarea");
      input.value = location.href;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      try {
        notify(document.execCommand("copy") ? "URL copied." : "Clipboard unavailable.");
      } finally {
        input.remove();
      }
    }
  }

  function toggleImmersive() {
    applyImmersive(!state.immersive);
    render();
  }

  function applyImmersive(enabled) {
    state.immersive = Boolean(enabled);
    document.documentElement.classList.toggle("zen-immersive-mode", state.immersive);
    if (state.immersive && document.body) markDistractingElements();
  }

  function injectImmersiveStyle() {
    if (document.getElementById("zentab-immersive-style")) return;
    const style = document.createElement("style");
    style.id = "zentab-immersive-style";
    style.textContent = `
      html.zen-immersive-mode [data-zen-muted="true"] {
        opacity: 0.14 !important;
        filter: saturate(0.55) contrast(0.9) !important;
        transition: opacity 160ms ease, filter 160ms ease !important;
      }
      html.zen-immersive-mode [data-zen-muted="true"]:hover,
      html.zen-immersive-mode [data-zen-muted="true"]:focus-within {
        opacity: 1 !important;
        filter: none !important;
      }
    `;
    document.documentElement.append(style);
  }

  function markDistractingElements() {
    const candidates = Array.from(document.body.querySelectorAll("body > *:not(script):not(style), [role='banner'], [role='complementary']"));
    const viewportArea = Math.max(1, window.innerWidth * window.innerHeight);

    for (const element of candidates) {
      if (element === host || host.contains(element)) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const style = window.getComputedStyle(element);
      const fixedLike = style.position === "fixed" || style.position === "sticky";
      const edge = rect.top <= 90 || rect.left <= 80 || window.innerWidth - rect.right <= 80 || window.innerHeight - rect.bottom <= 80;
      const largeEnough = (rect.width * rect.height) / viewportArea > 0.025 || rect.height > 64;
      if (element.matches("dialog, [role=dialog], [aria-modal=true]") || rect.width * rect.height > viewportArea * 0.65) continue;
      if (fixedLike && edge && largeEnough) {
        element.dataset.zenMuted = "true";
      }
    }
  }

  function notify(message) {
    elements.toast.textContent = t(message);
    elements.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elements.toast.classList.remove("is-visible");
    }, 2200);
  }
})();
