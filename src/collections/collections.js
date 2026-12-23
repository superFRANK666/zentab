import { MESSAGE_TYPES as MSG, STORAGE_KEYS } from "../shared/constants.js";
import { pinnedFirst, planRestore, validateLibrary, webUrl } from "../shared/collections.js";
import { sendRuntimeMessage } from "../shared/tabs.js";
import { applyTheme, createToast, qs } from "../shared/ui.js";
import { captureDialog, confirmDialog, exportDialog, importDialog } from "./dialogs.js";

const { t } = ZenLocale;
const applyLanguage = ZenLocale.bind(document);
const toast = createToast();
const filter = qs("#filter");
const workspace = qs("#workspace");
const restoreButton = qs("#restoreButton");
const selectMissing = qs("#selectMissing");
const pinButton = qs("#pinButton");
const excluded = new Set();
// Track successful opens only for the current view. A sign-in redirect or
// rewritten URL should not put the same link back into the next batch.
const openedHere = new Map();
let visibleLinks = [];
let batch = [];
let selectionKey;
const route = location.hash.slice(1);
let activeId = route;
let entries = [];
let state;
let busy = false;
let revision = 0;

qs(".brand").replaceChildren(zenIcon("mountain-snow"));
qs("#addButton").prepend(zenIcon("plus"));
applyLanguage("auto");
init().catch(report);

async function init() {
  if (chrome.extension.inIncognitoContext) throw new Error("Collections require a regular window.");
  const [tab] = await Promise.all([chrome.tabs.getCurrent(), loadLibrary(), refreshTabs()]);
  bind(tab.id);
  render();
  qs("#saveButton").disabled = false;
  qs("#importButton").disabled = false;
  if (route === "save" || /^tab=\d+$/.test(route)) {
    saveTabs(undefined, route === "save" ? undefined : Number(route.slice(4)));
  }
}

function report(error) {
  const notice = qs("#notice");
  notice.textContent = t(error.message);
  notice.hidden = false;
}

async function request(message) {
  const result = await sendRuntimeMessage(message);
  if (!result.ok) throw new Error(result.error || "Action failed.");
  return result;
}

async function loadLibrary() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.collections);
  entries = validateLibrary(data[STORAGE_KEYS.collections] ?? []);
}

async function refreshTabs() {
  const current = ++revision;
  const next = await request({ type: MSG.getBootstrap });
  if (current !== revision) return;
  const languageChanged = applyLanguage(next.settings.language);
  applyTheme(next.settings);
  // Leave a native dropdown undisturbed during ordinary tab updates.
  const changed = !state || state.workspaces.length !== next.workspaces.length ||
    state.workspaces.some((ws, i) => ws.id !== next.workspaces[i].id || ws.name !== next.workspaces[i].name);
  if (changed) {
    const target = workspace.value || next.activeWorkspaceId;
    workspace.replaceChildren(...next.workspaces.map(ws => new Option(ws.name, ws.id)));
    workspace.value = next.workspaces.some(ws => ws.id === target) ? target : next.activeWorkspaceId;
  }
  state = next;
  if (openedHere.size) {
    const ids = new Set(state.tabs.map(tab => tab.id));
    for (const [url, id] of openedHere) {
      if (!ids.has(id)) openedHere.delete(url);
    }
  }
  if (languageChanged) render();
  else updateStatus();
}

function bind(tabId) {
  const update = () => refreshTabs().catch(report);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type === MSG.showCollection && message.targetTabId === tabId) {
      if (busy || document.querySelector("dialog[open]") || !entries.some(entry => entry.id === message.route)) {
        reply(false);
        return;
      }
      filter.value = "";
      activeId = message.route;
      render();
      qs("#name").scrollIntoView({ block: "nearest" });
      reply(true);
    }
    if (!document.hidden && [MSG.tabsChanged, MSG.stateChanged, MSG.settingsChanged].includes(message?.type)) update();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[STORAGE_KEYS.collections]) return;
    try {
      entries = validateLibrary(changes[STORAGE_KEYS.collections].newValue ?? []);
      render();
    } catch (error) {
      report(error);
    }
  });

  filter.addEventListener("input", render);
  selectMissing.onchange = () => {
    for (const { url } of visibleLinks) setSelection(url, selectMissing.checked);
    updateStatus();
  };
  qs("#clearFilter").onclick = () => {
    filter.value = "";
    render();
    filter.focus();
  };
  const more = qs("#more");
  function closeMore() {
    more.open = false;
    more.querySelector("summary").focus();
  }
  more.querySelector(".more-actions").addEventListener("click", event => {
    if (event.target.closest("button")) closeMore();
  }, true);
  more.addEventListener("keydown", event => {
    if (event.key === "Escape") closeMore();
  });
  document.addEventListener("click", event => {
    if (!more.contains(event.target)) more.open = false;
  });
  more.addEventListener("focusout", event => {
    if (event.relatedTarget && !more.contains(event.relatedTarget)) more.open = false;
  });
  qs("#saveButton").onclick = qs("#firstButton").onclick = () => saveTabs();
  qs("#addButton").onclick = () => saveTabs(activeId);
  pinButton.onclick = async () => {
    const { id, revision, pinned } = selected();
    pinButton.disabled = true;
    try {
      await request({ type: MSG.editCollection, action: { kind: "togglePin", id, revision } });
      qs("#notice").hidden = true;
      toast(t(pinned ? "Unpinned from new tab." : "Pinned to new tab."));
    } catch (error) {
      report(error);
    } finally {
      pinButton.disabled = false;
    }
  };
  qs("#renameButton").onclick = () => rename(selected());
  qs("#deleteButton").onclick = () => remove(selected());
  restoreButton.onclick = () => restore(selected());
  qs("#exportButton").onclick = () => exportDialog(entries);
  qs("#exportCurrent").onclick = () => exportDialog([selected()], true);
  const fileInput = qs("#importFile");
  qs("#importButton").onclick = () => fileInput.click();
  fileInput.onchange = () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (file) importDialog(file, entries, save).catch(report);
  };
}

function selected() {
  return entries.find(entry => entry.id === activeId);
}

function pageCount(count) {
  return t(count === 1 ? "1 page" : "{count} pages", { count });
}

function matches(link, query) {
  return link.title.toLowerCase().includes(query) || link.url.toLowerCase().includes(query);
}

function copy(title, detail) {
  const container = document.createElement("span");
  container.className = "copy";
  const heading = document.createElement("strong");
  heading.dir = "auto";
  heading.textContent = title;
  const subtitle = document.createElement("small");
  subtitle.textContent = detail;
  container.append(heading, subtitle);
  return container;
}

function render() {
  if (!state) return;
  const query = filter.value.trim().toLowerCase();
  const filtered = pinnedFirst(entries).filter(entry => !query || entry.name.toLowerCase().includes(query) ||
    entry.links.some(link => matches(link, query)));
  const current = filtered.find(entry => entry.id === activeId) || filtered[0];
  qs("#library").hidden = !entries.length;
  qs("#empty").hidden = Boolean(entries.length);
  qs("#noMatch").hidden = Boolean(current);
  qs("#detail").hidden = !current;
  qs("#exportButton").hidden = !entries.length;
  qs("#saveButton").hidden = !entries.length;
  qs("#more").open = false;
  qs("#collectionCount").textContent = String(filtered.length);
  const list = qs("#collections");
  const rows = document.createDocumentFragment();
  for (const entry of filtered) {
    const button = document.createElement("button");
    button.className = "collection";
    button.title = entry.name;
    button.setAttribute("aria-current", entry === current);
    const icon = zenIcon(entry.pinned ? "star" : "folder");
    const detail = (entry.pinned ? t("Pinned") + " · " : "") + pageCount(entry.links.length);
    button.append(icon, copy(entry.name, detail));
    button.onclick = () => {
      activeId = entry.id;
      render();
      list.querySelector("[aria-current=true]")?.focus({ preventScroll: true });
    };
    rows.append(button);
  }
  list.replaceChildren(rows);
  if (!current) {
    if (!entries.length) updateStatus();
    if (!entries.length && location.hash) history.replaceState(null, "", location.pathname);
    return;
  }
  const key = current.id + "/" + current.revision;
  if (key !== selectionKey) {
    excluded.clear();
    openedHere.clear();
  }
  selectionKey = key;
  activeId = current.id;
  if (location.hash !== "#" + current.id) history.replaceState(null, "", "#" + current.id);
  qs("#name").textContent = current.name;
  pinButton.setAttribute("aria-pressed", current.pinned);
  pinButton.title = t(current.pinned ? "Unpin from new tab" : "Pin to new tab");
  const date = new Intl.DateTimeFormat(ZenLocale.dateLocale, { dateStyle: "medium" }).format(current.updatedAt);
  qs("#meta").textContent = pageCount(current.links.length) + " · " + t("Updated {date}", { date });
  const links = qs("#links");
  visibleLinks = current.name.toLowerCase().includes(query)
    ? current.links
    : current.links.filter(link => matches(link, query));
  if (query) qs("#meta").textContent = t("Showing {shown} of {total} pages", {
    shown: visibleLinks.length, total: current.links.length
  });
  links.replaceChildren(...visibleLinks.map(link => linkRow(link, current, query)));
  links.scrollTop = 0;
  updateStatus();
}

function setSelection(url, checked) {
  openedHere.delete(url);
  if (checked) excluded.delete(url);
  else excluded.add(url);
}

function linkRow(link, entry, query) {
  const row = document.createElement("li");
  row.classList.toggle("match", Boolean(query) && matches(link, query));
  const check = document.createElement("input");
  check.type = "checkbox";
  check.setAttribute("aria-label", t("Select {title}", link));
  check.onchange = () => {
    setSelection(link.url, check.checked);
    updateStatus();
  };
  const button = document.createElement("button");
  button.className = "link";
  button.title = link.url;
  const domain = new URL(link.url).hostname.replace(/^www\./, "");
  const icon = document.createElement("span");
  icon.className = "monogram";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = domain[0].toUpperCase();
  const hue = [...domain].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 360, 0);
  icon.style.setProperty("--site", `hsl(${hue} 64% 57%)`);
  const status = document.createElement("span");
  status.className = "status";
  button.append(icon, copy(link.title, link.url), status);
  button.onclick = () => restore(entry, link.url);
  const removeButton = document.createElement("button");
  removeButton.className = "remove danger";
  removeButton.title = t("Remove {title}", link);
  removeButton.setAttribute("aria-label", removeButton.title);
  removeButton.textContent = "×";
  removeButton.onclick = () => remove(entry, link);
  row.append(check, button, removeButton);
  return row;
}

function updateStatus() {
  if (!entries.length) {
    const eligible = state.tabs.some(tab => !tab.incognito && webUrl(tab.pendingUrl || tab.url));
    qs("#firstButton").hidden = !eligible;
    qs("#noPages").hidden = eligible;
    return;
  }
  const current = selected();
  if (!current || qs("#detail").hidden) return;
  const open = new Set(state.tabs.map(tab => webUrl(tab.pendingUrl || tab.url)));
  const missing = visibleLinks.filter(link => !open.has(link.url));
  const chosen = missing.filter(link => !excluded.has(link.url) && !openedHere.has(link.url));
  const plan = planRestore(chosen, []);
  batch = plan.next;
  qs("#batchChoice").hidden = !missing.length;
  qs("#batchCount").textContent = t("{count} of {total} selected", { count: chosen.length, total: missing.length });
  selectMissing.checked = chosen.length === missing.length;
  selectMissing.indeterminate = chosen.length > 0 && chosen.length < missing.length;
  selectMissing.disabled = busy;
  restoreButton.disabled = busy || !batch.length;
  if (busy) restoreButton.textContent = t("Opening…");
  else if (!missing.length) restoreButton.textContent = t("All open");
  else if (!batch.length) restoreButton.textContent = t("Select pages");
  else restoreButton.textContent = t(batch.length === 1 ? "Open 1 tab" : "Open {count} tabs", { count: batch.length });
  const hint = t("{count} already open in this window. New tabs open in the background.", {
    count: visibleLinks.length - missing.length
  });
  const hints = [hint];
  if (plan.remaining) hints.push(t("{count} left for the next batch.", { count: plan.remaining }));
  if (missing.some(link => openedHere.has(link.url))) {
    hints.push(t("Previously opened pages that changed address are unchecked."));
  }
  qs("#restoreHint").textContent = hints.join(" ");
  qs("#links").querySelectorAll(".status").forEach((status, index) => {
    const url = visibleLinks[index].url;
    const live = open.has(url);
    const check = status.closest("li").querySelector("input");
    check.hidden = !missing.length;
    check.disabled = live || busy;
    check.checked = !live && !excluded.has(url) && !openedHere.has(url);
    status.classList.toggle("live", live);
    status.textContent = t(live ? "Switch" : "Open");
    status.closest("button").disabled = busy;
  });
}

function saveTabs(targetId, tabId) {
  captureDialog({ entries, tabs: state.tabs, workspaces: state.workspaces, targetId, tabId, save });
}

async function save(message) {
  const result = await request(message);
  qs("#notice").hidden = true;
  filter.value = "";
  activeId = result.firstId || "";
  await loadLibrary();
  render();
  const imported = result.added === 1 ? "Imported 1 collection." : "Imported {count} collections.";
  toast(message.type === MSG.importCollections ? t(imported, { count: result.added }) : t("Collection saved."));
}

function rename(entry) {
  confirmDialog({
    title: t("Rename collection"),
    description: "",
    action: t("Save"),
    value: entry.name,
    submit: name => save({ type: MSG.editCollection, action: { kind: "rename", id: entry.id, revision: entry.revision, name } })
  });
}

function remove(entry, link) {
  const deleting = !link || entry.links.length === 1;
  confirmDialog({
    title: t(deleting ? "Delete collection?" : "Remove page?"),
    description: deleting
      ? t("Delete “{name}” and its saved links? Open tabs will stay open.", entry)
      : t("Remove “{title}” from this collection? Open tabs will stay open.", link),
    danger: true,
    action: t(deleting ? "Delete" : "Remove"),
    async submit() {
      await request({ type: MSG.editCollection, action: {
        kind: deleting ? "delete" : "remove", id: entry.id, revision: entry.revision, url: link?.url
      } });
      qs("#notice").hidden = true;
      toast(t(deleting ? "Collection deleted." : "Page removed."));
    }
  });
}

async function restore(entry, url) {
  if (busy) return;
  const key = selectionKey;
  busy = true;
  qs("#notice").hidden = true;
  updateStatus();
  try {
    const result = await request({
      type: MSG.restoreCollection, id: entry.id, revision: entry.revision, workspaceId: workspace.value, url,
      urls: url ? undefined : batch
    });
    if (result.failed) report(new Error(t("Opened {opened} tabs. {failed} could not open. Try again.", result)));
    else if (!url) toast(t(result.opened === 1 ? "Opened 1 tab." : "Opened {opened} tabs.", result));
    if (selectionKey === key) {
      for (const tab of result.created) openedHere.set(tab.url, tab.id);
    }
    await refreshTabs();
  } catch (error) {
    report(error);
  } finally {
    busy = false;
    updateStatus();
  }
}
