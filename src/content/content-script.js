(() => {
  const HOST_ID = "zentab-overlay-root";
  const MSG = {
    getBootstrap: "ZEN_GET_BOOTSTRAP",
    activateTab: "ZEN_ACTIVATE_TAB",
    closeTab: "ZEN_CLOSE_TAB",
    closeCurrentTab: "ZEN_CLOSE_CURRENT_TAB",
    newTab: "ZEN_NEW_TAB",
    openOptions: "ZEN_OPEN_OPTIONS",
    updateSettings: "ZEN_UPDATE_SETTINGS",
    workspaceCreate: "ZEN_WORKSPACE_CREATE",
    workspaceSwitch: "ZEN_WORKSPACE_SWITCH",
    workspaceNext: "ZEN_WORKSPACE_NEXT",
    workspacePrev: "ZEN_WORKSPACE_PREV",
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
    visibilityInitialized: false,
    immersive: false,
    commands: [],
    selectedCommand: 0
  };

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.position = "fixed";
  host.style.inset = "0";
  host.style.zIndex = "2147483647";
  host.style.pointerEvents = "none";
  host.style.colorScheme = "dark";

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <link rel="stylesheet" href="${chrome.runtime.getURL("src/content/content-style.css")}">
    <button class="zen-edge-handle" id="edgeHandle" type="button" title="Open Zentab">Z</button>
    <aside class="zen-sidebar" id="sidebar" aria-label="Zentab sidebar">
      <header class="zen-sidebar-header">
        <button class="zen-brand" id="brandButton" type="button" title="Toggle collapse">Z</button>
        <div class="zen-title-block">
          <strong>Zentab</strong>
          <span id="workspaceLabel">Workspace</span>
        </div>
        <button class="zen-icon-button" id="pinButton" type="button" title="Pin sidebar">⌖</button>
        <button class="zen-icon-button" id="closeButton" type="button" title="Hide sidebar">×</button>
      </header>
      <section class="zen-workspaces">
        <div class="zen-section-heading">
          <span>Workspaces</span>
          <button class="zen-mini-button" id="addWorkspaceButton" type="button" title="New workspace">+</button>
        </div>
        <nav class="zen-workspace-list" id="workspaceList"></nav>
      </section>
      <section class="zen-tabs">
        <div class="zen-section-heading">
          <span>Tabs</span>
          <button class="zen-mini-button" id="newTabButton" type="button" title="New tab">+</button>
        </div>
        <div class="zen-tab-list" id="tabList"></div>
      </section>
      <footer class="zen-sidebar-footer">
        <button class="zen-footer-button" id="paletteButton" type="button">Command</button>
        <button class="zen-footer-button" id="immersiveButton" type="button">Focus</button>
      </footer>
    </aside>
    <section class="zen-palette" id="palette" aria-hidden="true">
      <div class="zen-palette-panel" role="dialog" aria-modal="true" aria-label="Command palette">
        <input id="paletteInput" autocomplete="off" spellcheck="false" placeholder="Type a command">
        <div class="zen-palette-list" id="paletteList"></div>
      </div>
    </section>
    <div class="zen-toast" id="toast"></div>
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
    "palette",
    "paletteInput",
    "paletteList",
    "toast"
  ];

  for (const id of ids) {
    elements[id] = shadow.getElementById(id);
  }

  let toastTimer = 0;

  document.documentElement.append(host);
  injectImmersiveStyle();
  bindEvents();
  refresh().catch((error) => notify(error.message || "Zentab failed to load."));

  function bindEvents() {
    elements.edgeHandle.addEventListener("click", () => setSidebarVisible(true));
    elements.closeButton.addEventListener("click", () => setSidebarVisible(false));
    elements.brandButton.addEventListener("click", toggleCollapsed);
    elements.pinButton.addEventListener("click", togglePinned);
    elements.newTabButton.addEventListener("click", () => request({ type: MSG.newTab }));
    elements.paletteButton.addEventListener("click", openPalette);
    elements.immersiveButton.addEventListener("click", toggleImmersive);
    elements.addWorkspaceButton.addEventListener("click", createWorkspaceFromPrompt);

    elements.palette.addEventListener("click", (event) => {
      if (event.target === elements.palette) closePalette();
    });
    elements.paletteInput.addEventListener("input", () => {
      state.selectedCommand = 0;
      renderPalette();
    });
    elements.paletteInput.addEventListener("keydown", handlePaletteKeydown);

    document.addEventListener("keydown", (event) => {
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        openPalette();
      }
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === "z") {
        event.preventDefault();
        toggleSidebar();
      }
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === "i") {
        event.preventDefault();
        toggleImmersive();
      }
      if (event.key === "Escape") {
        if (elements.palette.classList.contains("is-open")) closePalette();
        else if (!state.pinned) setSidebarVisible(false);
      }
    }, true);

    chrome.runtime.onMessage.addListener((message) => {
      if (!message) return;
      if (message.type === MSG.toggleSidebar) toggleSidebar();
      if (message.type === MSG.openCommandPalette) openPalette();
      if (message.type === MSG.toggleImmersive) toggleImmersive();
      if ([MSG.tabsChanged, MSG.stateChanged, MSG.settingsChanged].includes(message.type)) {
        refresh();
      }
    });
  }

  function request(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          const error = chrome.runtime.lastError;
          if (error) {
            resolve({ ok: false, error: error.message });
            return;
          }
          resolve(response || { ok: true });
        });
      } catch (error) {
        resolve({ ok: false, error: error.message || String(error) });
      }
    });
  }

  async function refresh() {
    const response = await request({ type: MSG.getBootstrap });
    if (!response.ok) {
      notify(response.error || "Unable to read tabs.");
      return;
    }

    state.settings = response.settings || {};
    state.workspaces = response.workspaces || [];
    state.activeWorkspaceId = response.activeWorkspaceId;
    state.tabs = response.tabs || [];
    state.collapsed = state.settings.sidebarMode === "collapsed";

    if (!state.visibilityInitialized) {
      state.visible = state.settings.sidebarMode !== "auto";
      state.visibilityInitialized = true;
    }

    if (state.settings.immersiveDefault !== state.immersive) {
      applyImmersive(Boolean(state.settings.immersiveDefault));
    }

    render();
  }

  function render() {
    const activeWorkspace = state.workspaces.find((workspace) => workspace.id === state.activeWorkspaceId);
    elements.workspaceLabel.textContent = activeWorkspace?.name || "Workspace";
    elements.sidebar.style.setProperty("--accent", state.settings.accent || "#8bd3dd");
    elements.palette.style.setProperty("--accent", state.settings.accent || "#8bd3dd");
    elements.sidebar.classList.toggle("is-visible", state.visible);
    elements.sidebar.classList.toggle("is-collapsed", state.collapsed);
    elements.sidebar.classList.toggle("is-pinned", state.pinned);
    elements.edgeHandle.classList.toggle("is-hidden", state.visible);
    elements.immersiveButton.classList.toggle("is-active", state.immersive);
    elements.pinButton.classList.toggle("is-active", state.pinned);
    renderWorkspaces();
    renderTabs();
    buildCommands();
    renderPalette();
  }

  function renderWorkspaces() {
    elements.workspaceList.replaceChildren();
    for (const workspace of state.workspaces) {
      const button = document.createElement("button");
      button.className = "zen-workspace-item";
      button.type = "button";
      button.classList.toggle("is-active", workspace.id === state.activeWorkspaceId);
      button.addEventListener("click", async () => {
        await request({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
        await refresh();
      });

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

      const favicon = document.createElement("img");
      favicon.alt = "";
      favicon.src = tab.favIconUrl || chrome.runtime.getURL("assets/icon32.png");

      const copy = document.createElement("span");
      copy.className = "zen-tab-copy";
      const title = document.createElement("strong");
      title.textContent = tab.title || "Untitled";
      const url = document.createElement("span");
      url.textContent = displayUrl(tab.url || "");
      copy.append(title, url);

      const close = document.createElement("span");
      close.className = "zen-close-tab";
      close.textContent = "×";
      close.title = "Close tab";
      close.addEventListener("click", (event) => {
        event.stopPropagation();
        request({ type: MSG.closeTab, tabId: tab.id });
      });

      item.append(favicon, copy, close);
      elements.tabList.append(item);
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
    const name = window.prompt("Workspace name", "New Workspace");
    if (!name) return;
    const response = await request({ type: MSG.workspaceCreate, name });
    if (!response.ok) notify(response.error || "Could not create workspace.");
    await refresh();
  }

  function buildCommands() {
    const workspaceCommands = state.workspaces.map((workspace) => ({
      id: `workspace-${workspace.id}`,
      title: `Switch to ${workspace.name}`,
      subtitle: "Workspace",
      keywords: "workspace switch",
      run: async () => {
        await request({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
        await refresh();
      }
    }));

    state.commands = [
      {
        id: "new-tab",
        title: "New tab",
        subtitle: "Open a Zentab page",
        keywords: "tab create",
        run: () => request({ type: MSG.newTab })
      },
      {
        id: "close-tab",
        title: "Close current tab",
        subtitle: "Close this page",
        keywords: "tab close",
        run: () => request({ type: MSG.closeCurrentTab })
      },
      {
        id: "copy-url",
        title: "Copy current URL",
        subtitle: location.href,
        keywords: "clipboard url",
        run: copyCurrentUrl
      },
      {
        id: "settings",
        title: "Open settings",
        subtitle: "Theme, shortcuts, workspaces",
        keywords: "options preferences",
        run: () => request({ type: MSG.openOptions })
      },
      {
        id: "toggle-sidebar",
        title: "Toggle Zen sidebar",
        subtitle: state.visible ? "Hide overlay" : "Show overlay",
        keywords: "sidebar overlay",
        run: toggleSidebar
      },
      {
        id: "toggle-focus-mode",
        title: "Toggle focus mode",
        subtitle: state.immersive ? "Restore page chrome" : "Mute sticky distractions",
        keywords: "focus ads sticky",
        run: toggleImmersive
      },
      ...workspaceCommands
    ];
  }

  function filterCommands(query) {
    const needle = String(query || "").trim().toLowerCase();
    if (!needle) return state.commands;
    return state.commands.filter((command) => (
      `${command.title} ${command.subtitle || ""} ${command.keywords || ""}`.toLowerCase().includes(needle)
    ));
  }

  function renderPalette() {
    const commands = filterCommands(elements.paletteInput.value);
    state.selectedCommand = clampSelection(state.selectedCommand, commands.length);
    elements.paletteList.replaceChildren();

    for (const [index, command] of commands.entries()) {
      const button = document.createElement("button");
      button.className = "zen-palette-item";
      button.type = "button";
      button.classList.toggle("is-selected", index === state.selectedCommand);
      button.addEventListener("click", () => runCommand(command));
      const title = document.createElement("strong");
      title.textContent = command.title;
      const subtitle = document.createElement("span");
      subtitle.textContent = command.subtitle || "";
      button.append(title, subtitle);
      elements.paletteList.append(button);
    }
  }

  function clampSelection(index, length) {
    if (length <= 0) return 0;
    if (index < 0) return length - 1;
    if (index >= length) return 0;
    return index;
  }

  function handlePaletteKeydown(event) {
    const commands = filterCommands(elements.paletteInput.value);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      state.selectedCommand = clampSelection(state.selectedCommand + 1, commands.length);
      renderPalette();
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      state.selectedCommand = clampSelection(state.selectedCommand - 1, commands.length);
      renderPalette();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const command = commands[state.selectedCommand];
      if (command) runCommand(command);
    }
  }

  async function runCommand(command) {
    closePalette();
    try {
      await command.run();
    } catch (error) {
      notify(error.message || "Command failed.");
    }
  }

  function openPalette() {
    state.selectedCommand = 0;
    elements.paletteInput.value = "";
    elements.palette.classList.add("is-open");
    elements.palette.setAttribute("aria-hidden", "false");
    renderPalette();
    setTimeout(() => elements.paletteInput.focus(), 0);
  }

  function closePalette() {
    elements.palette.classList.remove("is-open");
    elements.palette.setAttribute("aria-hidden", "true");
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
      document.execCommand("copy");
      input.remove();
      notify("URL copied.");
    }
  }

  async function toggleImmersive() {
    applyImmersive(!state.immersive);
    const response = await request({
      type: MSG.updateSettings,
      settings: { immersiveDefault: state.immersive }
    });
    if (!response.ok) notify(response.error || "Could not save focus mode.");
  }

  function applyImmersive(enabled) {
    state.immersive = Boolean(enabled);
    document.documentElement.classList.toggle("zen-immersive-mode", state.immersive);
    if (state.immersive) markDistractingElements();
    render();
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
      html.zen-immersive-mode iframe[src*="ads"],
      html.zen-immersive-mode iframe[id*="ad"],
      html.zen-immersive-mode [aria-label*="advert" i],
      html.zen-immersive-mode [class*="cookie" i],
      html.zen-immersive-mode [id*="cookie" i] {
        opacity: 0.08 !important;
        pointer-events: none !important;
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
      if (fixedLike && edge && largeEnough) {
        element.dataset.zenMuted = "true";
      }
    }
  }

  function notify(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elements.toast.classList.remove("is-visible");
    }, 2200);
  }
})();
