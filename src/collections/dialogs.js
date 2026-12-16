import { LIMITS, captureCandidates, compactCollection, exportCollections, importCollections } from "../shared/collections.js";
import { MESSAGE_TYPES as MSG } from "../shared/constants.js";
import { qs } from "../shared/ui.js";

const { t } = ZenLocale;

// Native dialogs handle focus trapping, Escape and restoring the opener.
// Errors stay inside the active dialog so users don't lose their selection.
function setup(dialog, submit, focus) {
  const form = dialog.querySelector("form");
  const error = dialog.querySelector(".error");
  const cancel = dialog.querySelector("[data-cancel]");
  const action = dialog.querySelector('[type="submit"]');
  let pending = false;
  error.textContent = "";
  cancel.onclick = () => dialog.close();
  dialog.oncancel = event => { if (pending) event.preventDefault(); };
  form.onsubmit = async event => {
    event.preventDefault();
    if (pending) return;
    error.textContent = "";
    pending = true;
    form.inert = true;
    action.setAttribute("aria-busy", "true");
    try {
      await submit();
      dialog.close();
    } catch (reason) {
      error.textContent = t(reason.message);
    } finally {
      pending = false;
      form.inert = false;
      action.removeAttribute("aria-busy");
      if (dialog.open) action.focus();
    }
  };
  dialog.showModal();
  focus.focus();
}

export function captureDialog({ entries, tabs, workspaces, targetId, tabId, save }) {
  const dialog = qs("#capture");
  const destination = qs("#destination");
  const scope = qs("#scope");
  const selectAll = qs("#selectAll");
  const candidates = qs("#candidates");
  const name = qs("#newName");
  const action = qs("#saveSelection");
  const filter = qs("#captureFilter");
  const boxes = new Map();
  let available = [];
  let capacity;
  filter.value = "";

  destination.replaceChildren(new Option(t("New collection"), ""));
  for (const entry of entries) destination.append(new Option(entry.name, entry.id));
  destination.value = targetId || "";
  scope.replaceChildren(new Option(t("This window"), ""));
  for (const ws of workspaces) scope.append(new Option(ws.name, ws.id));
  name.value = "";

  function updateSelection() {
    const count = available.filter(([, input]) => input.checked).length;
    const total = available.length;
    qs("#selectionCount").textContent = t("{count} of {total} selected", { count, total });
    selectAll.disabled = !total;
    selectAll.indeterminate = count > 0 && count < total;
    selectAll.checked = count > 0 && count === total;
    action.disabled = !count || count > capacity;
    let hint = "Only unique HTTP and HTTPS pages are shown. Saving keeps tabs open.";
    if (!boxes.size) hint = "No eligible web pages here. Open a website or choose another workspace.";
    else if (!total) hint = filter.value ? "No matching unsaved pages." : "These pages are already saved here.";
    else if (count > capacity) hint = "Space for {capacity} more pages in this collection.";
    else if (tabId != null && ![...boxes.keys()].some(link => link.id === tabId)) {
      hint = "This page is no longer available. Select another page to save.";
    }
    qs("#captureHint").textContent = t(hint, { capacity });
  }

  function filterCandidates() {
    const entry = entries.find(item => item.id === destination.value);
    const saved = new Set(entry?.links.map(link => link.url));
    capacity = LIMITS.links - saved.size;
    const query = filter.value.trim().toLowerCase();
    available = [...boxes].filter(([link, input]) => {
      const matches = link.title.toLowerCase().includes(query) || link.url.toLowerCase().includes(query);
      input.parentElement.hidden = !matches || saved.has(link.url);
      return !input.parentElement.hidden;
    });
    candidates.scrollTop = 0;
    updateSelection();
  }

  function renderCandidates() {
    const ws = workspaces.find(ws => ws.id === scope.value);
    const ids = ws && new Set(ws.tabIds);
    const visible = ids ? tabs.filter(tab => ids.has(tab.id)) : tabs;
    // Prefer the explicitly requested tab if there are duplicate addresses.
    const requested = visible.find(tab => tab.id === tabId);
    const links = captureCandidates(requested ? [requested, ...visible] : visible);
    const fragment = document.createDocumentFragment();
    boxes.clear();
    for (const link of links) {
      const label = document.createElement("label");
      label.className = "candidate";
      label.title = link.url;
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = tabId == null || tabId === link.id;
      boxes.set(link, input);
      const copy = document.createElement("span");
      copy.className = "copy";
      const title = document.createElement("strong");
      title.textContent = link.title;
      title.dir = "auto";
      const url = document.createElement("small");
      url.textContent = link.url;
      copy.append(title, url);
      label.append(input, copy);
      fragment.append(label);
    }
    candidates.replaceChildren(fragment);
    filterCandidates();
  }

  function updateDestination() {
    const entry = entries.find(item => item.id === destination.value);
    qs("#captureTitle").textContent = entry ? t("Add to “{name}”", entry) : t("New collection");
    action.textContent = t(entry ? "Add pages" : "Create collection");
    name.disabled = Boolean(destination.value);
    qs("#nameField").hidden = name.disabled;
  }

  destination.onchange = () => {
    updateDestination();
    filterCandidates();
  };
  filter.oninput = filterCandidates;
  filter.onkeydown = event => {
    if (event.key === "Enter") event.preventDefault();
  };
  scope.onchange = () => {
    tabId = undefined;
    renderCandidates();
  };
  selectAll.onchange = () => {
    for (const [, input] of available) input.checked = selectAll.checked;
    updateSelection();
  };
  candidates.onchange = updateSelection;
  updateDestination();
  renderCandidates();

  setup(dialog, async () => {
    const selection = available.filter(([, input]) => input.checked).map(([{ id, url }]) => ({ id, url }));
    const entry = entries.find(entry => entry.id === destination.value);
    const change = entry
      ? { kind: "append", id: entry.id, revision: entry.revision, selection }
      : { kind: "create", name: name.value.trim(), selection };
    await save({ type: MSG.editCollection, action: change });
  }, name.disabled ? destination : name);
}

export function confirmDialog({ title, description, action, value, danger, preview = [], compact, submit }) {
  const dialog = qs("#confirm");
  const input = qs("#renameInput");
  const button = qs("#confirmAction");
  const list = qs("#preview");
  qs("#confirmTitle").textContent = title;
  qs("#renameField").hidden = input.disabled = value === undefined;
  input.value = value || "";
  input.required = !input.disabled;
  button.textContent = action;
  button.className = danger ? "destructive" : "primary";
  const option = qs("#compactExport");
  qs("#compactField").hidden = !compact;
  option.checked = false;
  function showPreview() {
    const shortened = compact && option.checked;
    const rows = shortened ? compact.links.map(link => link.url) : preview;
    qs("#confirmCopy").textContent = shortened
      ? t("Review the collection name and paths before sharing. Matching links are merged. Some links may stop working.")
      : description;
    list.hidden = !rows.length;
    list.replaceChildren(...rows.map(text => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    }));
    list.scrollTop = 0;
  }
  option.onchange = showPreview;
  showPreview();
  setup(dialog, () => submit(input.value.trim(), option.checked), input.disabled ? dialog.querySelector("[data-cancel]") : input);
  if (!input.disabled) input.select();
}

export async function importDialog(file, entries, save) {
  if (file.size > LIMITS.bytes) throw new Error("Collections exceed the 2 MB limit.");
  const text = await file.text();
  const { added, skipped } = importCollections(entries, text);
  if (!added.length) throw new Error("Everything in this backup is already saved.");
  confirmDialog({
    title: t("Import collections"),
    description: t("New collections ({count}) · Duplicates skipped ({skipped}). No tabs will open or existing collections change.", {
      count: added.length, skipped
    }),
    action: t("Import"),
    preview: added.map(entry => entry.name + " · " + t(entry.links.length === 1 ? "1 page" : "{count} pages", { count: entry.links.length })),
    submit: () => save({ type: MSG.importCollections, text })
  });
}

export function exportDialog(entries, single = false) {
  const compact = single ? compactCollection(entries[0]) : null;
  confirmDialog({
    title: single ? t("Export “{name}”", entries[0]) : t("Export all collections"),
    description: t("This JSON file contains page titles and full URLs, including query strings. Keep it private."),
    action: t("Download JSON"),
    compact,
    submit(_, useCompact) {
      const data = exportCollections(useCompact && compact ? [compact] : entries);
      const blob = new Blob([data], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      const prefix = useCompact ? "Zentab-links-" : single ? "Zentab-collection-" : "Zentab-collections-";
      link.download = prefix + new Date().toISOString().slice(0, 10) + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
  });
}
