import { MESSAGE_TYPES, TAB_GROUP_COLORS } from "../shared/constants.js";
import { isProbablyUrl, sendRuntimeMessage, toNavigationUrl } from "../shared/tabs.js";
import { applyTheme, createToast, qs } from "../shared/ui.js";

const MSG = MESSAGE_TYPES;
const { t } = ZenLocale;
const applyLanguage = ZenLocale.bind(document);
const state = {
  settings: null,
  workspaces: [],
  activeWorkspaceId: "",
  saveTimer: 0
};

const elements = {};
let toast;

document.addEventListener("DOMContentLoaded", init);

async function init() {
  applyLanguage("auto");
  bindElements();
  toast = createToast(document.body);
  bindEvents();
  await refresh();
}

function bindElements() {
  for (const id of [
    "openNewTabButton",
    "searchEngineSelect",
    "languageSelect",
    "themeSelect",
    "accentInput",
    "sidebarModeSelect",
    "immersiveDefaultInput",
    "workspaceNameInput",
    "workspaceColorInput",
    "addWorkspaceButton",
    "workspaceEditorList",
    "shortcutTitleInput",
    "shortcutUrlInput",
    "addShortcutButton",
    "shortcutEditorList",
    "resetButton"
  ]) {
    elements[id] = qs(`#${id}`);
  }
}

function bindEvents() {
  elements.openNewTabButton.addEventListener("click", async () => {
    const result = await sendRuntimeMessage({ type: MSG.newTab });
    if (!result.ok) toast(result.error);
  });

  elements.searchEngineSelect.addEventListener("change", saveAppearance);
  elements.languageSelect.addEventListener("change", saveAppearance);
  elements.themeSelect.addEventListener("change", saveAppearance);
  elements.accentInput.addEventListener("input", saveAppearanceDebounced);
  elements.sidebarModeSelect.addEventListener("change", saveAppearance);
  elements.immersiveDefaultInput.addEventListener("change", saveAppearance);

  elements.addWorkspaceButton.addEventListener("click", addWorkspace);
  elements.addShortcutButton.addEventListener("click", addShortcut);
  elements.resetButton.addEventListener("click", resetAll);

  chrome.runtime.onMessage.addListener((message) => {
    if ([MSG.stateChanged, MSG.settingsChanged].includes(message?.type)) {
      refresh();
    }
  });
}

async function refresh() {
  const response = await sendRuntimeMessage({ type: MSG.getBootstrap });
  if (!response.ok) {
    toast(response.error || "Unable to load settings.");
    return;
  }

  const languageChanged = applyLanguage(response.settings.language);
  const linksChanged = languageChanged || JSON.stringify(state.settings?.shortcuts) !== JSON.stringify(response.settings.shortcuts);
  const workspacesChanged = languageChanged || JSON.stringify(state.workspaces) !== JSON.stringify(response.workspaces)
    || state.activeWorkspaceId !== response.activeWorkspaceId;
  state.settings = response.settings;
  state.workspaces = response.workspaces || [];
  state.activeWorkspaceId = response.activeWorkspaceId;
  applyTheme(state.settings);
  if (!state.saveTimer) fillAppearance();
  if (workspacesChanged) renderWorkspaces();
  if (linksChanged) renderShortcuts();
}

function fillAppearance() {
  elements.searchEngineSelect.value = state.settings.searchEngine;
  elements.languageSelect.value = state.settings.language;
  elements.themeSelect.value = state.settings.theme || "dark";
  elements.accentInput.value = state.settings.accent || "#8bd3dd";
  elements.sidebarModeSelect.value = state.settings.sidebarMode || "expanded";
  elements.immersiveDefaultInput.checked = Boolean(state.settings.immersiveDefault);
}

function collectAppearance() {
  return {
    searchEngine: elements.searchEngineSelect.value,
    language: elements.languageSelect.value,
    theme: elements.themeSelect.value,
    accent: elements.accentInput.value,
    sidebarMode: elements.sidebarModeSelect.value,
    immersiveDefault: elements.immersiveDefaultInput.checked
  };
}

async function saveAppearance(event) {
  const fields = {
    languageSelect: "language",
    themeSelect: "theme",
    searchEngineSelect: "searchEngine",
    sidebarModeSelect: "sidebarMode",
    immersiveDefaultInput: "immersiveDefault"
  };
  const key = fields[event?.target.id] || "accent";
  const appearance = collectAppearance();
  const patch = { [key]: appearance[key] };
  if (state.saveTimer) patch.accent = appearance.accent;
  clearTimeout(state.saveTimer);
  state.saveTimer = 0;
  applyTheme(appearance);
  const response = await sendRuntimeMessage({ type: MSG.updateSettings, settings: patch });
  if (!response.ok) {
    toast(response.error || "Could not save settings.");
    if (state.settings) { fillAppearance(); applyTheme(state.settings); }
    return;
  }
  state.settings = response.settings;
  if (key === "language") await refresh();
  toast("Settings saved.");
}

function saveAppearanceDebounced() {
  clearTimeout(state.saveTimer);
  applyTheme({ ...state.settings, accent: elements.accentInput.value });
  state.saveTimer = setTimeout(saveAppearance, 160);
}

function renderWorkspaces() {
  elements.workspaceEditorList.replaceChildren();

  for (const workspace of state.workspaces) {
    const row = document.createElement("div");
    row.className = "editor-row";

    const nameInput = document.createElement("input");
    nameInput.setAttribute("aria-label", t("Workspace name"));
    nameInput.value = workspace.name;
    nameInput.maxLength = 32;
    nameInput.addEventListener("change", async () => {
      const result = await sendRuntimeMessage({
        type: MSG.workspaceRename,
        workspaceId: workspace.id,
        name: nameInput.value
      });
      if (!result.ok) return toast(result.error);
      toast("Workspace renamed.");
      await refresh();
    });

    const colorSelect = document.createElement("select");
    colorSelect.setAttribute("aria-label", t("Workspace color"));
    for (const color of TAB_GROUP_COLORS) {
      const option = document.createElement("option");
      option.value = color;
      option.textContent = t(color[0].toUpperCase() + color.slice(1));
      option.selected = color === workspace.color;
      colorSelect.append(option);
    }
    colorSelect.addEventListener("change", async () => {
      const result = await sendRuntimeMessage({
        type: MSG.workspaceRename,
        workspaceId: workspace.id,
        color: colorSelect.value
      });
      if (!result.ok) return toast(result.error);
      toast("Workspace updated.");
      await refresh();
    });

    const actions = document.createElement("div");
    actions.className = "row-actions";

    const switchButton = document.createElement("button");
    switchButton.type = "button";
    switchButton.textContent = workspace.id === state.activeWorkspaceId ? t("On") : t("Go");
    switchButton.addEventListener("click", async () => {
      const result = await sendRuntimeMessage({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
      if (!result.ok) return toast(result.error);
      await refresh();
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = t("Delete");
    deleteButton.disabled = state.workspaces.length <= 1;
    deleteButton.addEventListener("click", async () => {
      if (!window.confirm(t("Delete workspace “{name}”? Tabs will move to another workspace.", { name: workspace.name }))) return;
      const result = await sendRuntimeMessage({ type: MSG.workspaceDelete, workspaceId: workspace.id });
      if (!result.ok) return toast(result.error);
      toast("Workspace deleted.");
      await refresh();
    });

    actions.append(switchButton, deleteButton);
    row.append(nameInput, colorSelect, actions);
    elements.workspaceEditorList.append(row);
  }
}

async function addWorkspace() {
  const name = elements.workspaceNameInput.value.trim() || t("New Workspace");
  const color = elements.workspaceColorInput.value || "cyan";
  const response = await sendRuntimeMessage({ type: MSG.workspaceCreate, name, color });
  if (!response.ok) {
    toast(response.error || "Could not create workspace.");
    return;
  }
  elements.workspaceNameInput.value = "";
  toast("Workspace created.");
  await refresh();
}

function renderShortcuts() {
  elements.shortcutEditorList.replaceChildren();
  const shortcuts = state.settings.shortcuts || [];

  for (const shortcut of shortcuts) {
    const row = document.createElement("div");
    row.className = "editor-row";

    const titleInput = document.createElement("input");
    titleInput.setAttribute("aria-label", t("Shortcut title"));
    titleInput.value = shortcut.title;
    titleInput.maxLength = 48;

    const urlInput = document.createElement("input");
    urlInput.setAttribute("aria-label", t("Shortcut address"));
    urlInput.value = shortcut.url;

    const actions = document.createElement("div");
    actions.className = "row-actions";

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.textContent = t("Save");
    saveButton.addEventListener("click", async () => {
      if (!validAddress(urlInput.value)) return toast("Enter a valid address.");
      await saveShortcuts(shortcuts.map(item => item.id === shortcut.id ? {
        ...item, title: titleInput.value.trim() || t("Link"), url: toNavigationUrl(urlInput.value)
      } : item));
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = t("Delete");
    deleteButton.addEventListener("click", async () => {
      await saveShortcuts(shortcuts.filter((item) => item.id !== shortcut.id));
    });

    actions.append(saveButton, deleteButton);
    row.append(titleInput, urlInput, actions);
    elements.shortcutEditorList.append(row);
  }
}

function validAddress(value) {
  if (!isProbablyUrl(value)) return false;
  try {
    new URL(toNavigationUrl(value));
    return true;
  } catch {
    return false;
  }
}

async function addShortcut() {
  const title = elements.shortcutTitleInput.value.trim();
  const url = elements.shortcutUrlInput.value.trim();
  if (!title || !url) {
    toast("Title and URL are required.");
    return;
  }

  if (!validAddress(url)) return toast("Enter a valid address.");
  const shortcuts = [
    ...(state.settings.shortcuts || []),
    {
      id: `shortcut-${Date.now()}`,
      title,
      url: toNavigationUrl(url)
    }
  ];
  if (!await saveShortcuts(shortcuts)) return;
  elements.shortcutTitleInput.value = "";
  elements.shortcutUrlInput.value = "";
}

async function saveShortcuts(shortcuts) {
  const response = await sendRuntimeMessage({
    type: MSG.updateSettings,
    previousShortcuts: state.settings.shortcuts,
    settings: { shortcuts }
  });
  if (!response.ok) {
    toast(response.error || "Could not save shortcuts.");
    return;
  }
  state.settings = response.settings;
  toast("Quick links saved.");
  renderShortcuts();
  return true;
}

async function resetAll() {
  if (!window.confirm(t("Reset all Zentab settings and workspace mappings? Saved collections will be kept."))) return;
  clearTimeout(state.saveTimer);
  state.saveTimer = 0;
  const response = await sendRuntimeMessage({ type: MSG.resetAll });
  if (!response.ok) {
    toast(response.error || "Reset failed.");
    return;
  }
  toast("Reset complete.");
  await refresh();
}
