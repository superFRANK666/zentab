import { MESSAGE_TYPES } from "../shared/constants.js";
import { displayUrl, sendRuntimeMessage, toNavigationUrl } from "../shared/tabs.js";
import { applyTheme, createToast, formatDateTime, qs } from "../shared/ui.js";

const MSG = MESSAGE_TYPES;
const state = {
  settings: null,
  workspaces: [],
  activeWorkspaceId: "",
  tabs: [],
  recentTabs: [],
  commands: []
};

const elements = {};
let toast;
let palette;
let revision = 0;

async function request(message) {
  const response = await sendRuntimeMessage(message);
  if (!response.ok) toast(response.error || "Action failed.");
  return response;
}

document.addEventListener("DOMContentLoaded", init);

async function init() {
  bindElements();
  toast = createToast(document.body);
  palette = createZenPalette({ elements, prefix: "", commands: () => state.commands, onError: toast });
  bindEvents();
  updateClock();
  qs("#searchInput").focus();
  await refresh();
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
  elements.paletteButton.addEventListener("click", palette.open);
  elements.createWorkspaceButton.addEventListener("click", createWorkspaceFromPrompt);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      updateClock();
      refresh();
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || document.hidden) return;
    if (message.type === MSG.openCommandPalette) {
      chrome.tabs.getCurrent().then(tab => {
        if (tab?.id === message.targetTabId) palette.open();
      });
    }
    if ([MSG.tabsChanged, MSG.stateChanged, MSG.settingsChanged].includes(message.type)) {
      refresh();
    }
  });
}

async function refresh() {
  const current = ++revision;
  const response = await sendRuntimeMessage({ type: MSG.getBootstrap });
  if (current !== revision) return;
  if (!response.ok) {
    toast(response.error || "Unable to load Zentab state.");
    return;
  }

  const shortcutsChanged = JSON.stringify(state.settings?.shortcuts) !== JSON.stringify(response.settings.shortcuts);
  const workspacesChanged = state.activeWorkspaceId !== response.activeWorkspaceId ||
    JSON.stringify(state.workspaces) !== JSON.stringify(response.workspaces);
  state.settings = response.settings;
  state.workspaces = response.workspaces || [];
  state.activeWorkspaceId = response.activeWorkspaceId;
  state.tabs = response.tabs || [];
  state.recentTabs = response.recentTabs || [];

  applyTheme(state.settings);
  if (workspacesChanged) renderWorkspaces();
  if (shortcutsChanged) renderShortcuts();
  renderRecentTabs();
  buildCommands();
  palette.render();
}

let clockTimer;
function updateClock() {
  clearTimeout(clockTimer);
  if (document.hidden) return;
  clockTimer = setTimeout(updateClock, 60000 - Date.now() % 60000);
  const parts = formatDateTime(new Date());
  elements.timeLine.textContent = parts.time;
  elements.dateLine.textContent = parts.date;
}

function renderWorkspaces() {
  const active = state.workspaces.find(ws => ws.id === state.activeWorkspaceId);
  qs("#workspaceSummary").textContent = active ? active.name + " · " + active.tabIds.length + " in workspace" : "";
  elements.workspaceList.replaceChildren();

  for (const workspace of state.workspaces) {
    const button = document.createElement("button");
    button.className = "workspace-dot";
    button.type = "button";
    button.title = workspace.name;
    button.setAttribute("aria-label", workspace.name);
    button.setAttribute("aria-pressed", workspace.id === state.activeWorkspaceId);
    button.textContent = Array.from(workspace.name)[0].toUpperCase();
    button.classList.toggle("is-active", workspace.id === state.activeWorkspaceId);
    button.addEventListener("click", async () => {
      await request({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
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
  const tabs = state.recentTabs;
  elements.recentList.replaceChildren();
  elements.tabCountLabel.textContent = `${state.tabs.length} open`;

  for (const tab of tabs.slice(0, 8)) {
    const button = document.createElement("button");
    button.className = "recent-item";
    button.type = "button";
    button.addEventListener("click", async () => {
      if (tab.id) await request({ type: MSG.activateTab, tabId: tab.id });
    });

    const img = zenTabIcon(tab);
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
      await request({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
      await refresh();
    }
  }));

  state.commands = [
    {
      id: "new-tab",
      title: "New tab",
      subtitle: "Open a new Zentab page",
      keywords: "tab create",
      run: () => request({ type: MSG.newTab })
    },
    {
      id: "close-tab",
      title: "Close current tab",
      subtitle: "Close this Zentab tab",
      keywords: "tab close",
      run: () => request({ type: MSG.closeCurrentTab })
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
    ...workspaceCommands,
    ...zenTabCommands(state.tabs, tabId => request({ type: MSG.activateTab, tabId }))
  ];
}

async function openInput(value) {
  if (!value.trim()) return;
  const url = toNavigationUrl(value, state.settings?.searchEngine);
  await request({ type: MSG.openUrl, url });
}

async function openOptions() {
  await request({ type: MSG.openOptions });
}

async function createWorkspaceFromPrompt() {
  const name = window.prompt("Workspace name", "New Workspace");
  if (!name) return;
  await request({ type: MSG.workspaceCreate, name });
  await refresh();
}

async function copyCurrentUrl() {
  const response = await request({ type: MSG.getCurrentTab });
  const url = response.tab?.url || location.href;
  await navigator.clipboard.writeText(url);
  toast("URL copied.");
}
