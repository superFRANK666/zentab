import { webUrl } from "../shared/collections.js";
import { MESSAGE_TYPES, NEWTAB_COLLECTION_SLOTS, STORAGE_KEYS } from "../shared/constants.js";
import { displayUrl, sendRuntimeMessage, toNavigationUrl } from "../shared/tabs.js";
import { applyTheme, createToast, formatDateTime, qs } from "../shared/ui.js";

const MSG = MESSAGE_TYPES;
const { t } = ZenLocale;
const applyLanguage = ZenLocale.bind(document);
const collectionsPath = "../collections/collections.html";
const privateWindow = chrome.extension.inIncognitoContext;
const state = {
  settings: null,
  workspaces: [],
  activeWorkspaceId: "",
  tabs: [],
  recentTabs: [],
  collections: [],
  commands: []
};

const elements = {};
let toast;
let palette;
let revision = 0;
const actions = createZenTabActions({ state, request, notify: message => toast(message), refresh });

async function request(message) {
  const response = await sendRuntimeMessage(message);
  if (!response.ok) toast(response.error || "Action failed.");
  return response;
}

document.addEventListener("DOMContentLoaded", init);

async function init() {
  applyLanguage("auto");
  bindElements();
  toast = createToast(document.body);
  palette = createZenPalette({ elements, prefix: "", commands: () => state.commands, onError: toast });
  for (const [selector, icon] of Object.entries({
    ".brand-mark": "mountain-snow", "#paletteButton": "command", "#settingsButton": "settings",
    "#createWorkspaceButton": "plus", "#editShortcutsButton": "pencil", "#quietButton": "eye",
    "#searchForm": "search", "#searchForm button": "arrow-right", "#saveTabs": "plus",
    "#savedBlock h2": "layers", ".surface-block h2": "clock-3", "#collectionHint": "folder-open"
  })) qs(selector).prepend(zenIcon(icon, selector === ".brand-mark" ? 27 : 18));
  bindEvents();
  updateClock();
  qs("#searchInput").focus();
  await Promise.all([refresh(), loadCollections()]);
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
    "savedBlock",
    "collectionList",
    "collectionHint",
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
  const quiet = qs("#quietButton");
  quiet.onclick = () => {
    const minimal = document.body.classList.toggle("minimal");
    quiet.setAttribute("aria-pressed", String(minimal));
    quiet.replaceChildren(zenIcon(minimal ? "eye-off" : "eye"));
  };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.isComposing && !event.defaultPrevented &&
        document.body.classList.contains("minimal")) quiet.click();
  });
  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    openInput(elements.searchInput.value);
  });

  elements.settingsButton.addEventListener("click", openOptions);
  elements.editShortcutsButton.addEventListener("click", () => openOptions("shortcuts"));
  elements.savedBlock.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link || link.hash === "#save" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openLibrary(link.hash.slice(1));
  });
  elements.paletteButton.addEventListener("click", palette.open);
  elements.createWorkspaceButton.addEventListener("click", () => zenCreateWorkspace(request, refresh));

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      updateClock();
      refresh();
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[STORAGE_KEYS.collectionIndex]) loadCollections();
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

async function loadCollections() {
  if (privateWindow) return;
  try {
    const values = await chrome.storage.local.get(STORAGE_KEYS.collectionIndex);
    state.collections = values[STORAGE_KEYS.collectionIndex] || [];
    renderCollections();
    buildCommands();
    palette.render();
  } catch (error) {
    toast(error.message);
  }
}

function updateLibraryActions() {
  if (privateWindow) return;
  const eligible = state.tabs.some(tab => webUrl(tab.pendingUrl || tab.url));
  qs("#saveTabs").hidden = !eligible;
  qs("#allCollections").hidden = !state.collections.length && eligible;
  qs("#allCollections").textContent = t(state.collections.length ? "View all" : "Open collections");
}

function renderCollections() {
  if (privateWindow) return;
  elements.savedBlock.hidden = false;
  updateLibraryActions();
  elements.collectionHint.hidden = state.collections.length > 0;
  elements.collectionList.replaceChildren();
  for (const entry of state.collections.slice(0, NEWTAB_COLLECTION_SLOTS)) {
    const link = document.createElement("a");
    link.className = "collection-link";
    link.href = collectionsPath + "#" + entry.id;
    link.classList.toggle("is-pinned", entry.pinned);
    link.title = entry.pinned ? t("Pinned") + " · " + entry.name : entry.name;
    const name = document.createElement("strong");
    name.textContent = entry.name;
    const count = document.createElement("span");
    count.textContent = t(entry.count === 1 ? "1 page" : "{count} pages", entry);
    link.append(zenIcon(entry.pinned ? "star" : "folder", 17), name, count);
    elements.collectionList.append(link);
  }
}

async function refresh() {
  if (actions.deferRefresh()) return;
  const current = ++revision;
  const response = await sendRuntimeMessage({ type: MSG.getBootstrap, includeRecent: true });
  if (current !== revision || actions.deferRefresh()) return;
  if (!response.ok) {
    toast(response.error || "Unable to load Zentab state.");
    return;
  }

  const shortcutsChanged = JSON.stringify(state.settings?.shortcuts) !== JSON.stringify(response.settings.shortcuts);
  const languageChanged = applyLanguage(response.settings.language);
  const workspacesChanged = languageChanged || state.activeWorkspaceId !== response.activeWorkspaceId ||
    JSON.stringify(state.workspaces) !== JSON.stringify(response.workspaces);
  state.settings = response.settings;
  state.workspaces = response.workspaces || [];
  state.activeWorkspaceId = response.activeWorkspaceId;
  state.tabs = response.tabs || [];
  state.pageCount = response.pageCount;
  state.recentTabs = response.recentTabs || [];

  document.documentElement.dataset.scene = state.settings.scene;
  applyTheme(state.settings);
  if (languageChanged) {
    updateClock();
    renderCollections();
  }
  if (workspacesChanged) renderWorkspaces();
  if (shortcutsChanged) renderShortcuts();
  updateLibraryActions();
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
  const [time, suffix] = parts.time.split(/\s+(?=[AP]M$)/i);
  elements.timeLine.textContent = time;
  if (suffix) {
    const period = document.createElement("small");
    period.textContent = suffix;
    elements.timeLine.append(period);
  }
  elements.dateLine.textContent = parts.date;
}

function renderWorkspaces() {
  const active = state.workspaces.find(ws => ws.id === state.activeWorkspaceId);
  qs("#workspaceSummary").textContent = active ? t("{name} · {count} in workspace", { name: active.name, count: active.tabIds.length }) : "";
  elements.workspaceList.replaceChildren();

  for (const workspace of state.workspaces) {
    const button = document.createElement("button");
    button.className = "workspace-dot";
    button.type = "button";
    button.title = workspace.name;
    button.dataset.color = workspace.color;
    button.setAttribute("aria-label", workspace.name);
    button.setAttribute("aria-pressed", workspace.id === state.activeWorkspaceId);
    button.textContent = Array.from(workspace.name)[0].toUpperCase();
    button.classList.toggle("is-active", workspace.id === state.activeWorkspaceId);
    actions.bindTarget(button, workspace);
    button.addEventListener("click", () => request({ type: MSG.workspaceSwitch, workspaceId: workspace.id }));
    elements.workspaceList.append(button);
  }
}

const shortcutIcons = new Map([
  ["github.com", "code-xml"], ["developer.chrome.com", "book-open"], ["mail.google.com", "mail"],
  ["calendar.google.com", "calendar-days"], ["keep.google.com", "notebook-pen"], ["google.com", "globe"]
]);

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
    const host = displayUrl(shortcut.url);
    const symbol = document.createElement("span");
    const icon = shortcutIcons.get(host);
    if (icon) symbol.append(zenIcon(icon, 23));
    else symbol.textContent = Array.from(shortcut.title)[0].toUpperCase();
    symbol.dataset.icon = icon || "custom";
    button.title = host;
    button.append(symbol, title);
    elements.shortcutGrid.append(button);
  }
}

function renderRecentTabs() {
  const tabs = state.recentTabs;
  elements.recentList.replaceChildren();
  elements.tabCountLabel.textContent = tabs.length
    ? t("Window · {shown}/{total}", { shown: tabs.length, total: state.pageCount }) : "";

  for (const tab of tabs) {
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
    const row = document.createElement("div");
    row.className = "recent-row";
    const move = actions.bindSource(button, tab);
    row.append(button);
    if (move) row.append(move);
    elements.recentList.append(row);
  }

  if (!tabs.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = t("No recent tabs yet.");
    empty.prepend(zenIcon("clock-3", 24));
    elements.recentList.append(empty);
  }
}

async function openLibrary(route = "") {
  if (route === "save") return location.assign(collectionsPath + "#save");
  const result = await request({ type: MSG.openCollections, route, reuseOnly: true });
  if (result.ok && !result.reused) location.assign(collectionsPath + (route ? "#" + route : ""));
}

function buildCommands() {
  state.commands = zenCommands({
    state, actions, request,
    browse: privateWindow ? null : () => openLibrary(),
    save: qs("#saveTabs").hidden ? null : () => openLibrary("save"),
    extra: state.collections.map(entry => ({
      icon: "folder", title: entry.name, searchOnly: true,
      subtitle: t("Collections") + " · " + t(entry.count === 1 ? "1 page" : "{count} pages", entry),
      keywords: "collection 标签集",
      run: () => openLibrary(entry.id)
    }))
  });
}

async function openInput(value) {
  if (!value.trim()) return;
  const url = toNavigationUrl(value, state.settings?.searchEngine);
  await request({ type: MSG.openUrl, url });
}

async function openOptions(section) {
  await request({ type: MSG.openOptions, shortcuts: section === "shortcuts" });
}
