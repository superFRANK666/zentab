// The sidebar and new tab page offer the same move action for mouse, keyboard
// and drag users. A drag never places a tab title, URL or ID on the clipboard.
function createZenTabActions({ state, request, notify, refresh }) {
  const { t } = ZenLocale;
  let dragging = null;
  let choosing;
  let deferred = false;

  let lastWorkspaces;
  const membership = new Map();

  function workspaceFor(tab) {
    if (state.workspaces !== lastWorkspaces) {
      membership.clear();
      lastWorkspaces = state.workspaces;
      for (const workspace of state.workspaces) {
        for (const id of workspace.tabIds) membership.set(id, workspace);
      }
    }
    return membership.get(tab.id);
  }

  function finishInteraction() {
    dragging = null;
    choosing = null;
    if (deferred) refresh();
    deferred = false;
  }

  async function move(tab, workspace) {
    const result = await request({ type: ZenBridge.messages.moveTab, tabId: tab.id, workspaceId: workspace.id });
    if (result.ok) notify(t("Moved to {name}.", { name: result.name }));
  }

  function movable(tab) {
    return tab && !tab.pinned && !tab.manualGroup && state.workspaces.length > 1;
  }

  function destinations(tab) {
    if (!movable(tab)) return [];
    const current = workspaceFor(tab);
    return state.workspaces.filter(ws => ws !== current);
  }

  function commands() {
    const active = state.tabs.find(tab => tab.active);
    return [
      ...state.workspaces.filter(ws => ws.id !== state.activeWorkspaceId).map(workspace => ({
        icon: "layout-grid", title: t("Switch to {name}", { name: workspace.name }),
        subtitle: t("Workspace"),
        keywords: "workspace switch 切换 工作区",
        run: () => request({ type: ZenBridge.messages.workspaceSwitch, workspaceId: workspace.id })
      })),
      ...destinations(active).map(workspace => ({
        icon: "arrow-right", title: t("Move current tab to {name}", { name: workspace.name }),
        subtitle: t("Move to workspace"),
        keywords: "move send tab workspace 移动 发送 工作区",
        run: () => move(active, workspace)
      }))
    ];
  }

  function bindSource(button, tab) {
    if (!movable(tab)) return null;
    button.draggable = true;
    button.addEventListener("dragstart", event => {
      if (!event.isTrusted) return;
      dragging = tab;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", "");
    });
    button.addEventListener("dragend", () => {
      if (!dragging) return;
      finishInteraction();
    });

    const label = document.createElement("label");
    label.className = "zen-move";
    label.title = t("Move to workspace");
    const icon = document.createElement("span");
    icon.textContent = "↗";
    icon.setAttribute("aria-hidden", "true");
    const select = document.createElement("select");
    select.setAttribute("aria-label", t("Move to workspace") + " · " + tab.title);
    const prompt = new Option(t("Move to workspace"), "");
    prompt.disabled = true;
    select.append(prompt);
    // Don't build a tab × workspace matrix of DOM nodes on every refresh.
    function populate() {
      if (select.options.length > 1) return;
      for (const ws of destinations(tab)) select.append(new Option(ws.name, ws.id));
      select.value = "";
    }
    select.addEventListener("pointerdown", populate);
    select.addEventListener("focus", () => {
      choosing = select;
      populate();
    });
    select.addEventListener("blur", () => {
      if (choosing !== select) return;
      finishInteraction();
    });
    select.addEventListener("change", () => {
      finishInteraction();
      const destination = state.workspaces.find(ws => ws.id === select.value);
      select.value = "";
      if (destination) move(tab, destination);
    });
    label.append(icon, select);
    return label;
  }

  function bindTarget(button, workspace) {
    button.addEventListener("dragover", event => {
      if (!dragging || !event.isTrusted || workspaceFor(dragging)?.id === workspace.id) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      button.classList.add("is-drop-target");
    });
    button.addEventListener("dragleave", () => button.classList.remove("is-drop-target"));
    button.addEventListener("drop", event => {
      if (!dragging || !event.isTrusted) return;
      event.preventDefault();
      button.classList.remove("is-drop-target");
      const tab = dragging;
      finishInteraction();
      if (workspaceFor(tab)?.id !== workspace.id) move(tab, workspace);
    });
  }

  return {
    commands, workspaceFor, bindSource, bindTarget,
    deferRefresh() {
      deferred = Boolean(dragging || choosing?.isConnected);
      return deferred;
    }
  };
}
