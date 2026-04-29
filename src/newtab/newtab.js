import { MESSAGE_TYPES } from "../shared/constants.js";
import { filterCommands, clampSelection } from "../shared/commands.js";
import { displayUrl, fallbackFavicon, sendRuntimeMessage, toNavigationUrl } from "../shared/tabs.js";
import { applyTheme, createToast, formatDateTime, qs } from "../shared/ui.js";

const MSG = MESSAGE_TYPES;
const state = {
  settings: null,
  workspaces: [],
  activeWorkspaceId: "",
  tabs: [],
  recentTabs: [],
  commands: [],
  selectedCommand: 0
};

const elements = {};
let toast;

document.addEventListener("DOMContentLoaded", init);

async function init() {
  bindElements();
  toast = createToast(document.body);
  bindEvents();
  updateClock();
  setInterval(updateClock, 1000);
  await refresh();
  qs("#searchInput").focus();
}

function bindElements() {
  for (const id of [
    "workspaceList",
    "createWorkspaceButton",
    "timeLine",
    "dateLine",
    "searchForm",
    "searchInput",
    "settingsButton",
    "paletteButton",
    "editShortcutsButton",
    "shortcutGrid",
    "recentList",
    "tabCountLabel",
    "palette",
    "paletteInput",
    "paletteList"
  ]) {
    elements[id] = qs(`#${id}`);
  }
}

function bindEvents() {
  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    openInput(elements.searchInput.value);
  });

  elements.settingsButton.addEventListener("click", openOptions);
  elements.editShortcutsButton.addEventListener("click", openOptions);
  elements.paletteButton.addEventListener("click", openPalette);
  elements.createWorkspaceButton.addEventListener("click", createWorkspaceFromPrompt);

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
    if (event.key === "Escape" && elements.palette.classList.contains("is-open")) {
      closePalette();
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (!message) return;
    if (message.type === MSG.openCommandPalette) openPalette();
    if ([MSG.tabsChanged, MSG.stateChanged, MSG.settingsChanged].includes(message.type)) {
      refresh();
    }
  });
}

async function refresh() {
  const response = await sendRuntimeMessage({ type: MSG.getBootstrap });
  if (!response.ok) {
    toast(response.error || "Unable to load Zentab state.");
    return;
  }

  state.settings = response.settings;
  state.workspaces = response.workspaces || [];
  state.activeWorkspaceId = response.activeWorkspaceId;
  state.tabs = response.tabs || [];
  state.recentTabs = response.recentTabs || [];

  applyTheme(state.settings);
  renderWorkspaces();
  renderShortcuts();
  renderRecentTabs();
  buildCommands();
  renderPalette();
}

function updateClock() {
  const parts = formatDateTime(new Date());
  elements.timeLine.textContent = parts.time;
  elements.dateLine.textContent = parts.date;
}

function renderWorkspaces() {
  elements.workspaceList.replaceChildren();

  for (const workspace of state.workspaces) {
    const button = document.createElement("button");
    button.className = "workspace-dot";
    button.type = "button";
    button.title = workspace.name;
    button.textContent = workspace.name.slice(0, 1).toUpperCase();
    button.classList.toggle("is-active", workspace.id === state.activeWorkspaceId);
    button.addEventListener("click", async () => {
      await sendRuntimeMessage({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
      await refresh();
    });
    elements.workspaceList.append(button);
  }
}

function renderShortcuts() {
  elements.shortcutGrid.replaceChildren();
  const shortcuts = state.settings?.shortcuts || [];

  for (const shortcut of shortcuts) {
    const button = document.createElement("button");
    button.className = "shortcut";
    button.type = "button";
    button.addEventListener("click", () => openInput(shortcut.url));

    const title = document.createElement("strong");
    title.textContent = shortcut.title;
    const url = document.createElement("span");
    url.textContent = displayUrl(shortcut.url);
    button.append(title, url);
    elements.shortcutGrid.append(button);
  }
}

function renderRecentTabs() {
  const tabs = state.recentTabs.length ? state.recentTabs : state.tabs;
  elements.recentList.replaceChildren();
  elements.tabCountLabel.textContent = `${state.tabs.length} open`;

  for (const tab of tabs.slice(0, 8)) {
    const button = document.createElement("button");
    button.className = "recent-item";
    button.type = "button";
    button.addEventListener("click", async () => {
      if (tab.id) await sendRuntimeMessage({ type: MSG.activateTab, tabId: tab.id });
    });

    const img = document.createElement("img");
    img.alt = "";
    img.src = tab.favIconUrl || fallbackFavicon(chrome.runtime.getURL);

    const copy = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = tab.title || "Untitled";
    const url = document.createElement("span");
    url.textContent = displayUrl(tab.url || "");
    copy.append(title, url);

    button.append(img, copy);
    elements.recentList.append(button);
  }

  if (!tabs.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No recent tabs yet.";
    elements.recentList.append(empty);
  }
}

function buildCommands() {
  const workspaceCommands = state.workspaces.map((workspace) => ({
    id: `workspace-${workspace.id}`,
    title: `Switch to ${workspace.name}`,
    subtitle: "Workspace",
    keywords: "workspace switch",
    run: async () => {
      await sendRuntimeMessage({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
      await refresh();
    }
  }));

  state.commands = [
    {
      id: "new-tab",
      title: "New tab",
      subtitle: "Open a new Zentab page",
      keywords: "tab create",
      run: () => sendRuntimeMessage({ type: MSG.newTab })
    },
    {
      id: "close-tab",
      title: "Close current tab",
      subtitle: "Close this Zentab tab",
      keywords: "tab close",
      run: () => sendRuntimeMessage({ type: MSG.closeCurrentTab })
    },
    {
      id: "copy-url",
      title: "Copy current URL",
      subtitle: "Copy the active tab address",
      keywords: "clipboard url",
      run: copyCurrentUrl
    },
    {
      id: "settings",
      title: "Open settings",
      subtitle: "Theme, shortcuts, workspaces",
      keywords: "options preferences",
      run: openOptions
    },
    {
      id: "toggle-sidebar",
      title: "Toggle Zen sidebar",
      subtitle: "Works on regular web pages",
      keywords: "sidebar overlay",
      run: () => toast("Sidebar overlay is available on regular web pages.")
    },
    {
      id: "toggle-focus-mode",
      title: "Toggle focus mode",
      subtitle: "Works on regular web pages",
      keywords: "focus hide ads",
      run: () => toast("Focus mode is available on regular web pages.")
    },
    ...workspaceCommands
  ];
}

function renderPalette() {
  if (!elements.paletteList) return;
  const commands = filterCommands(state.commands, elements.paletteInput.value);
  state.selectedCommand = clampSelection(state.selectedCommand, commands.length);
  elements.paletteList.replaceChildren();

  for (const [index, command] of commands.entries()) {
    const button = document.createElement("button");
    button.className = "palette-item";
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

function handlePaletteKeydown(event) {
  const commands = filterCommands(state.commands, elements.paletteInput.value);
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
    toast(error.message || "Command failed.");
  }
}

function openPalette() {
  elements.palette.classList.add("is-open");
  elements.palette.setAttribute("aria-hidden", "false");
  elements.paletteInput.value = "";
  state.selectedCommand = 0;
  renderPalette();
  setTimeout(() => elements.paletteInput.focus(), 0);
}

function closePalette() {
  elements.palette.classList.remove("is-open");
  elements.palette.setAttribute("aria-hidden", "true");
}

async function openInput(value) {
  const url = toNavigationUrl(value);
  await sendRuntimeMessage({ type: MSG.openUrl, url });
}

async function openOptions() {
  await sendRuntimeMessage({ type: MSG.openOptions });
}

async function createWorkspaceFromPrompt() {
  const name = window.prompt("Workspace name", "New Workspace");
  if (!name) return;
  await sendRuntimeMessage({ type: MSG.workspaceCreate, name });
  await refresh();
}

async function copyCurrentUrl() {
  const response = await sendRuntimeMessage({ type: MSG.getCurrentTab });
  const url = response.tab?.url || location.href;
  await navigator.clipboard.writeText(url);
  toast("URL copied.");
}
