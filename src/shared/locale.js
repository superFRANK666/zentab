// Classic script shared by the isolated content world and extension pages.
// English source strings double as the fallback when a translation is missing.
const ZenLocale = (() => {
  const chinese = new Map();
  let language;
  let dateLocale;

  function add(strings) {
    for (const [key, value] of Object.entries(strings)) chinese.set(key, value);
  }

  function t(key, values = {}) {
    const template = language === "zh-CN" ? chinese.get(key) ?? key : key;
    return template.replace(/\{(\w+)\}/g, (token, field) => Object.hasOwn(values, field) ? values[field] : token);
  }

  // Bind only the original static markup. Page titles, addresses and workspace
  // names added later may coincide with a translation key and must stay intact.
  function bind(root) {
    const bindings = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const key = node.textContent.trim();
      if (chinese.has(key)) bindings.push(() => { node.textContent = t(key); });
    }
    for (const element of root.querySelectorAll("[title], [placeholder], [aria-label]")) {
      for (const attr of ["title", "placeholder", "aria-label"]) {
        const key = element.getAttribute(attr);
        if (chinese.has(key)) bindings.push(() => element.setAttribute(attr, t(key)));
      }
    }
    return preference => {
      const locale = preference && preference !== "auto" ? preference : navigator.language;
      const next = /^zh\b/i.test(locale) ? "zh-CN" : "en";
      if (language === next && dateLocale === locale) return false;
      language = next;
      dateLocale = locale;
      (root.host || root.documentElement).lang = next;
      bindings.forEach(update => update());
      return true;
    };
  }

  add({
    "Zentab sidebar": "Zentab 侧栏",
    "Open Zentab": "打开 Zentab",
    "Toggle collapse": "展开或收起侧栏",
    "Pin sidebar": "固定侧栏",
    "Hide sidebar": "隐藏侧栏",
    "Workspaces": "工作区",
    "Workspace": "工作区",
    "New workspace": "新建工作区",
    "New Workspace": "新工作区",
    "Workspace name": "工作区名称",
    "Tabs": "标签页",
    "Tab": "标签页",
    "New tab": "新建标签页",
    "Close tab": "关闭标签页",
    "Close {title}": "关闭「{title}」",
    "Command": "命令",
    "Focus mode": "页面专注",
    "Switch to collections": "切换到标签集",
    "Switch to settings": "切换到设置",
    "Collections": "标签集",
    "Open collections": "打开标签集",
    "Browse saved pages": "查看已保存的网页",
    "Save this page…": "保存此页到标签集…",
    "Choose a collection": "选择标签集",
    "Save tabs…": "保存标签页…",
    "Choose pages from this window": "选择此窗口中的网页",
    "Move current tab to {name}": "将当前标签页移到「{name}」",
    "Move to workspace": "移到工作区",
    "Moved to {name}.": "已移到「{name}」。",
    "Command palette": "命令面板",
    "Search commands and open tabs": "搜索命令和已打开的标签页",
    "No matching commands or tabs.": "未找到匹配的命令或标签页。",
    "{start}–{end} of {total} · ↑ ↓ or refine search": "第 {start}–{end} 项，共 {total} 项 · 按 ↑ ↓ 或继续输入",
    "Switch to {name}": "切换到「{name}」",
    "Open a Zentab page": "打开 Zentab 新标签页",
    "Close current tab": "关闭当前标签页",
    "Close this page": "关闭此页",
    "Copy current URL": "复制当前网址",
    "Open settings": "打开设置",
    "Theme, shortcuts, workspaces": "主题、快捷链接和工作区",
    "Toggle Zen sidebar": "切换侧栏",
    "Hide overlay": "隐藏侧栏",
    "Show overlay": "显示侧栏",
    "Toggle focus mode": "切换专注模式",
    "Restore page chrome": "恢复页面显示",
    "Mute sticky distractions": "淡化悬浮元素",
    "Sidebar pinned.": "侧栏已固定。",
    "Sidebar unpinned.": "侧栏已取消固定。",
    "URL copied.": "已复制网址。",
    "Clipboard unavailable.": "剪贴板不可用。",
    "Action failed.": "操作失败。",
    "Command failed.": "命令执行失败。",
    "No response from Zentab.": "Zentab 暂未响应。",
    "Unable to read tabs.": "无法读取标签页。",
    "Could not create workspace.": "无法创建工作区。",
    "Workspace unavailable.": "工作区不可用。",
    "This tab moved to another window.": "此标签页已移到另一个窗口。",
    "Unpin this tab before moving it.": "请先取消固定此标签页。",
    "Remove this tab from its Chrome group before moving it.": "请先将此标签页从 Chrome 标签组中移出。",
    "Collections require a regular window.": "请在普通窗口中使用标签集。",
    "Invalid tab.": "无效的标签页。",
    "Unsupported address.": "不支持此网址。"
  });

  return { t, add, bind, get dateLocale() { return dateLocale; } };
})();
