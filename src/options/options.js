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
  qs(".brand > span").replaceChildren(zenIcon("mountain-snow", 26));
  const links = [...document.querySelectorAll(".settings-nav a")];
  const icons = ["sliders-horizontal", "palette", "layout-grid", "layers", "rotate-ccw"];
  links.forEach((link, i) => link.prepend(zenIcon(icons[i])));
  const sections = links.map(link => qs(link.hash));
  const updateNavigation = () => {
    let active = sections.findLastIndex(section => section.getBoundingClientRect().top <= 90);
    if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) active = sections.length - 1;
    links.forEach((link, i) => {
      if (i === Math.max(0, active)) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  window.addEventListener("scroll", updateNavigation, { passive: true });
  window.addEventListener("resize", updateNavigation);
  updateNavigation();
  toast = createToast(document.body);
  bindEvents((await chrome.tabs.getCurrent()).id);
  await refresh();
  if (location.hash === "#shortcuts") focusShortcuts();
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

function focusShortcuts() {
  history.replaceState(null, "", "#shortcuts");
  qs("#shortcuts").scrollIntoView({ behavior: "instant" });
  elements.shortcutTitleInput.focus({ preventScroll: true });
}

function bindEvents(tabId) {
  elements.openNewTabButton.addEventListener("click", async () => {
    const result = await sendRuntimeMessage({ type: MSG.newTab });
    if (!result.ok) toast(result.error);
  });

  qs(".scenes").addEventListener("change", saveAppearance);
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
    if (message?.type === MSG.openOptions && message.targetTabId === tabId && message.shortcuts) focusShortcuts();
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
  for (const radio of document.querySelectorAll('[name="scene"]')) {
    radio.checked = radio.value === state.settings.scene;
  }
  elements.searchEngineSelect.value = state.settings.searchEngine;
  elements.languageSelect.value = state.settings.language;
  elements.themeSelect.value = state.settings.theme || "dark";
  elements.accentInput.value = state.settings.accent || "#8bd3dd";
  elements.sidebarModeSelect.value = state.settings.sidebarMode || "expanded";
  elements.immersiveDefaultInput.checked = Boolean(state.settings.immersiveDefault);
}

function collectAppearance() {
  return {
    scene: qs('[name="scene"]:checked')?.value || "lake",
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
  const key = event?.target.name === "scene" ? "scene" : fields[event?.target.id] || "accent";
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

    if (workspace.id === state.activeWorkspaceId) {
      const current = document.createElement("span");
      current.className = "current-label";
      current.textContent = t("Current");
      actions.append(current);
    }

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

    actions.append(deleteButton);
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

const drafts = new Map();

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

    const draft = drafts.get(shortcut.id);
    if (draft) {
      titleInput.value = draft.title;
      urlInput.value = draft.url;
    }
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    function markChanges() {
      const dirty = titleInput.value !== shortcut.title || urlInput.value !== shortcut.url;
      if (dirty) drafts.set(shortcut.id, {
        title: titleInput.value, url: urlInput.value, original: draft?.original || shortcut
      });
      else drafts.delete(shortcut.id);
      saveButton.disabled = !dirty;
      saveButton.textContent = t(dirty ? "Save changes" : "Saved");
    }
    row.oninput = markChanges;
    markChanges();
    saveButton.addEventListener("click", async () => {
      const original = drafts.get(shortcut.id)?.original;
      if (original && (original.title !== shortcut.title || original.url !== shortcut.url)) {
        return toast("Quick links changed in another window. Reload before saving.");
      }
      if (!validAddress(urlInput.value)) return toast("Enter a valid address.");
      await saveShortcuts(shortcuts.map(item => item.id === shortcut.id ? {
        ...item, title: titleInput.value.trim() || t("Link"), url: toNavigationUrl(urlInput.value)
      } : item), shortcut.id);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = t("Delete");
    deleteButton.addEventListener("click", async () => {
      await saveShortcuts(shortcuts.filter((item) => item.id !== shortcut.id), shortcut.id);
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

async function saveShortcuts(shortcuts, editedId) {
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
  drafts.delete(editedId);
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
  drafts.clear();
  renderShortcuts();
  toast("Reset complete.");
  await refresh();
}
