export const NEWTAB_COLLECTION_SLOTS = 3;

export const STORAGE_KEYS = Object.freeze({
  settings: "zen_settings",
  collections: "zen_collections",
  collectionIndex: "zen_collection_index",
  workspaces: "zen_workspaces",
  activeWorkspaceId: "zen_active_workspace_id",
  tabWorkspaceMap: "zen_tab_workspace_map"
});

export const MESSAGE_TYPES = Object.freeze({
  getBootstrap: "ZEN_GET_BOOTSTRAP",
  getTabs: "ZEN_GET_TABS",
  moveTab: "ZEN_MOVE_TAB",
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
  getCurrentTab: "ZEN_GET_CURRENT_TAB",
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

export const DEFAULT_SHORTCUTS = Object.freeze([
  { id: "github", title: "GitHub", url: "https://github.com" },
  { id: "docs", title: "Docs", url: "https://developer.chrome.com/docs/extensions/" },
  { id: "mail", title: "Mail", url: "https://mail.google.com" },
  { id: "calendar", title: "Calendar", url: "https://calendar.google.com" },
  { id: "notes", title: "Notes", url: "https://keep.google.com" },
  { id: "search", title: "Search", url: "https://www.google.com" }
]);

export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  theme: "dark",
  language: "auto",
  searchEngine: "google",
  accent: "#8bd3dd",
  sidebarMode: "expanded",
  immersiveDefault: false,
  shortcuts: DEFAULT_SHORTCUTS
});

export const DEFAULT_WORKSPACES = Object.freeze([
  {
    id: "ws-focus",
    name: "Focus",
    color: "cyan",
    tabIds: [],
    createdAt: 1
  },
  {
    id: "ws-research",
    name: "Research",
    color: "blue",
    tabIds: [],
    createdAt: 2
  },
  {
    id: "ws-personal",
    name: "Personal",
    color: "purple",
    tabIds: [],
    createdAt: 3
  }
]);

export const TAB_GROUP_COLORS = Object.freeze([
  "grey",
  "blue",
  "red",
  "yellow",
  "green",
  "pink",
  "purple",
  "cyan",
  "orange"
]);

export const COLLECTIONS_PATH = "src/collections/collections.html";
export const NEWTAB_PATH = "src/newtab/newtab.html";
export const SEARCH_ENGINES = Object.freeze({
  google: "https://www.google.com/search?q=",
  bing: "https://www.bing.com/search?q=",
  duckduckgo: "https://duckduckgo.com/?q=",
  baidu: "https://www.baidu.com/s?wd="
});
