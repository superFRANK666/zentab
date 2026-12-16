export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function applyTheme(settings = {}) {
  const root = document.documentElement;
  root.dataset.theme = settings.theme || "dark";
  const accent = /^#[0-9a-f]{6}$/i.test(settings.accent) ? String(settings.accent) : "#8bd3dd";
  if (root.style.getPropertyValue("--accent") === accent) return;
  root.style.setProperty("--accent", accent);
  const [r, g, b] = accent.match(/[a-f0-9]{2}/gi).map(pair => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722;
  root.style.setProperty("--accent-ink", luminance > 0.179 ? "#000" : "#fff");
}

export function formatDateTime(now = new Date()) {
  const locale = ZenLocale.dateLocale || navigator.language || "zh-CN";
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
    toast.textContent = ZenLocale.t(message);
    toast.classList.add("is-visible");
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2200);
  };
}
