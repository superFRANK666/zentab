export function filterCommands(commands, query) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return commands;
  return commands.filter((command) => {
    const haystack = `${command.title} ${command.subtitle || ""} ${command.keywords || ""}`.toLowerCase();
    return haystack.includes(needle);
  });
}

export function clampSelection(index, length) {
  if (length <= 0) return 0;
  if (index < 0) return length - 1;
  if (index >= length) return 0;
  return index;
}

export function baseCommandLabels() {
  return {
    newTab: "New tab",
    closeTab: "Close current tab",
    copyUrl: "Copy current URL",
    openSettings: "Open settings",
    toggleSidebar: "Toggle sidebar",
    toggleImmersive: "Toggle focus mode"
  };
}
