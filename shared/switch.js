function themeShortcut(key, action) {
  document.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== key || event.defaultPrevented || event.isComposing ||
        event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        event.target.isContentEditable || event.target.closest?.("input, textarea, select, [role=textbox]")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) action();
  }, true);
}

(() => {
  const root = document.documentElement;
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector(".theme-toggle") || document.createElement("button");
    if (!button.isConnected) {
      button.className = "theme-toggle";
      button.type = "button";
      button.title = "Light mode (T)";
      button.setAttribute("aria-label", button.title);
      document.body.append(button);
    }
    button.innerHTML = themeSeason.bulb;
    button.hidden = false;
    button.setAttribute("aria-keyshortcuts", "T");
    const meta = document.querySelector('meta[name="theme-color"]');
    const sync = () => {
      button.setAttribute("aria-pressed", String(root.dataset.theme === "light"));
      if (meta) meta.content = getComputedStyle(root).getPropertyValue("--floor").trim();
    };
    sync();
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    const toggle = () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      if (window.setTheme) return window.setTheme(next);
      if (next === "dark") delete root.dataset.theme;
      else root.dataset.theme = next;
    };
    button.addEventListener("click", toggle);
    themeShortcut("t", toggle);
  });
})();
