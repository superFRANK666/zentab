// Also loaded as a classic script in Chrome's isolated content world.
const zenMessages = Object.freeze({
  getBootstrap: "ZEN_GET_BOOTSTRAP",
  moveTab: "ZEN_MOVE_TAB",
  showCollection: "ZEN_SHOW_COLLECTION",
  openCollections: "ZEN_OPEN_COLLECTIONS",
  editCollection: "ZEN_EDIT_COLLECTION",
  importCollections: "ZEN_IMPORT_COLLECTIONS",
  restoreCollection: "ZEN_RESTORE_COLLECTION",
  activateTab: "ZEN_ACTIVATE_TAB",
  closeTab: "ZEN_CLOSE_TAB",
  closeCurrentTab: "ZEN_CLOSE_CURRENT_TAB",
  newTab: "ZEN_NEW_TAB",
  openUrl: "ZEN_OPEN_URL",
  openOptions: "ZEN_OPEN_OPTIONS",
  updateSettings: "ZEN_UPDATE_SETTINGS",
  resetAll: "ZEN_RESET_ALL",
  workspaceCreate: "ZEN_WORKSPACE_CREATE",
  workspaceRename: "ZEN_WORKSPACE_RENAME",
  workspaceDelete: "ZEN_WORKSPACE_DELETE",
  workspaceSwitch: "ZEN_WORKSPACE_SWITCH",
  workspaceNext: "ZEN_WORKSPACE_NEXT",
  workspacePrev: "ZEN_WORKSPACE_PREV",
  toggleSidebar: "ZEN_TOGGLE_SIDEBAR",
  openCommandPalette: "ZEN_OPEN_COMMAND_PALETTE",
  toggleImmersive: "ZEN_TOGGLE_IMMERSIVE",
  tabsChanged: "ZEN_TABS_CHANGED",
  stateChanged: "ZEN_STATE_CHANGED",
  settingsChanged: "ZEN_SETTINGS_CHANGED"
});

function sendRuntimeMessage(message) {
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

function displayUrl(url = "") {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0] || "New tab";
  }
}

globalThis.ZenBridge = Object.freeze({ messages: zenMessages, sendRuntimeMessage, displayUrl });
