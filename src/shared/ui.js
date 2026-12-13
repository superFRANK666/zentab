export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function applyTheme(settings = {}) {
  const root = document.documentElement;
  root.dataset.theme = settings.theme || "dark";
  root.style.setProperty("--accent", settings.accent || "#8bd3dd");
}

export function formatDateTime(now = new Date()) {
  const locale = navigator.language || "zh-CN";
  return {
    time: new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit"
    }).format(now),
    date: new Intl.DateTimeFormat(locale, {
      weekday: "long",
      month: "long",
      day: "numeric"
    }).format(now)
  };
}

export function createToast(target = document.body) {
  let toast = target.querySelector(".zen-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.setAttribute("role", "status");
    toast.className = "zen-toast";
    target.append(toast);
  }

  let timer = 0;
  return (message) => {
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2200);
  };
}
