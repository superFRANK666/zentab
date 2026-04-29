import { MESSAGE_TYPES, TAB_GROUP_COLORS } from "../shared/constants.js";
import { sendRuntimeMessage, toNavigationUrl } from "../shared/tabs.js";
import { applyTheme, createToast, qs } from "../shared/ui.js";

const MSG = MESSAGE_TYPES;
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
  bindElements();
  toast = createToast(document.body);
  bindEvents();
  await refresh();
}

function bindElements() {
  for (const id of [
    "openNewTabButton",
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
  elements.openNewTabButton.addEventListener("click", () => {
    sendRuntimeMessage({ type: MSG.newTab });
  });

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

  state.settings = response.settings;
  state.workspaces = response.workspaces || [];
  state.activeWorkspaceId = response.activeWorkspaceId;
  applyTheme(state.settings);
  fillAppearance();
  renderWorkspaces();
  renderShortcuts();
}

function fillAppearance() {
  elements.themeSelect.value = state.settings.theme || "dark";
  elements.accentInput.value = state.settings.accent || "#8bd3dd";
  elements.sidebarModeSelect.value = state.settings.sidebarMode || "expanded";
  elements.immersiveDefaultInput.checked = Boolean(state.settings.immersiveDefault);
}

function collectAppearance() {
  return {
    theme: elements.themeSelect.value,
    accent: elements.accentInput.value,
    sidebarMode: elements.sidebarModeSelect.value,
    immersiveDefault: elements.immersiveDefaultInput.checked
  };
}

async function saveAppearance() {
  const patch = collectAppearance();
  applyTheme(patch);
  const response = await sendRuntimeMessage({ type: MSG.updateSettings, settings: patch });
  if (!response.ok) {
    toast(response.error || "Could not save settings.");
    return;
  }
  state.settings = response.settings;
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
    nameInput.value = workspace.name;
    nameInput.maxLength = 32;
    nameInput.addEventListener("change", async () => {
      await sendRuntimeMessage({
        type: MSG.workspaceRename,
        workspaceId: workspace.id,
        name: nameInput.value
      });
      toast("Workspace renamed.");
      await refresh();
    });

    const colorSelect = document.createElement("select");
    for (const color of TAB_GROUP_COLORS) {
      const option = document.createElement("option");
      option.value = color;
      option.textContent = color[0].toUpperCase() + color.slice(1);
      option.selected = color === workspace.color;
      colorSelect.append(option);
    }
    colorSelect.addEventListener("change", async () => {
      await sendRuntimeMessage({
        type: MSG.workspaceRename,
        workspaceId: workspace.id,
        name: workspace.name,
        color: colorSelect.value
      });
      toast("Workspace updated.");
      await refresh();
    });

    const actions = document.createElement("div");
    actions.className = "row-actions";

    const switchButton = document.createElement("button");
    switchButton.type = "button";
    switchButton.textContent = workspace.id === state.activeWorkspaceId ? "On" : "Go";
    switchButton.addEventListener("click", async () => {
      await sendRuntimeMessage({ type: MSG.workspaceSwitch, workspaceId: workspace.id });
      await refresh();
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Del";
    deleteButton.disabled = state.workspaces.length <= 1;
    deleteButton.addEventListener("click", async () => {
      if (!window.confirm(`Delete workspace "${workspace.name}"? Tabs will move to another workspace.`)) return;
      await sendRuntimeMessage({ type: MSG.workspaceDelete, workspaceId: workspace.id });
      toast("Workspace deleted.");
      await refresh();
    });

    actions.append(switchButton, deleteButton);
    row.append(nameInput, colorSelect, actions);
    elements.workspaceEditorList.append(row);
  }
}

async function addWorkspace() {
  const name = elements.workspaceNameInput.value.trim() || "New Workspace";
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
    titleInput.value = shortcut.title;
    titleInput.maxLength = 48;

    const urlInput = document.createElement("input");
    urlInput.value = shortcut.url;

    const actions = document.createElement("div");
    actions.className = "row-actions";

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.textContent = "Save";
    saveButton.addEventListener("click", async () => {
      shortcut.title = titleInput.value.trim() || "Link";
      shortcut.url = toNavigationUrl(urlInput.value);
      await saveShortcuts(shortcuts);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Del";
    deleteButton.addEventListener("click", async () => {
      await saveShortcuts(shortcuts.filter((item) => item.id !== shortcut.id));
    });

    actions.append(saveButton, deleteButton);
    row.append(titleInput, urlInput, actions);
    elements.shortcutEditorList.append(row);
  }
}

async function addShortcut() {
  const title = elements.shortcutTitleInput.value.trim();
  const url = elements.shortcutUrlInput.value.trim();
  if (!title || !url) {
    toast("Title and URL are required.");
    return;
  }

  const shortcuts = [
    ...(state.settings.shortcuts || []),
    {
      id: `shortcut-${Date.now()}`,
      title,
      url: toNavigationUrl(url)
    }
  ];
  elements.shortcutTitleInput.value = "";
  elements.shortcutUrlInput.value = "";
  await saveShortcuts(shortcuts);
}

async function saveShortcuts(shortcuts) {
  const response = await sendRuntimeMessage({
    type: MSG.updateSettings,
    settings: { shortcuts }
  });
  if (!response.ok) {
    toast(response.error || "Could not save shortcuts.");
    return;
  }
  state.settings = response.settings;
  toast("Quick links saved.");
  renderShortcuts();
}

async function resetAll() {
  if (!window.confirm("Reset all Zentab settings and workspace mappings?")) return;
  const response = await sendRuntimeMessage({ type: MSG.resetAll });
  if (!response.ok) {
    toast(response.error || "Reset failed.");
    return;
  }
  toast("Reset complete.");
  await refresh();
}
