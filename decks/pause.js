function themePause(names, moving, change) {
  const paused = new Set();
  try {
    for (const name of names) if (localStorage.getItem(name) === "paused") paused.add(name);
  } catch {}
  const button = document.createElement("button");
  button.className = "motion-toggle";
  button.type = "button";
  button.setAttribute("aria-keyshortcuts", "W");
  button.innerHTML = "<svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"currentColor\"><path class=\"pause\" d=\"M6 4h4v16H6zM14 4h4v16h-4z\"/><path class=\"play\" d=\"M7 4v16l13-8z\"/></svg>";
  document.body.append(button);
  let name;
  const sync = () => {
    name = moving();
    button.hidden = !name || themeStill.matches;
    if (name) {
      button.title = `${paused.has(name) ? "Resume" : "Pause"} ${name} (W)`;
      button.setAttribute("aria-label", `Pause ${name}`);
      button.setAttribute("aria-pressed", String(paused.has(name)));
    }
    document.documentElement.dataset.paused = [...paused].join(" ");
    change?.((motion) => !themeStill.matches && !paused.has(motion));
  };
  const toggle = () => {
    if (button.hidden) return;
    if (!paused.delete(name)) paused.add(name);
    try { localStorage.setItem(name, paused.has(name) ? "paused" : "moving"); } catch {}
    sync();
  };
  button.addEventListener("click", toggle);
  themeShortcut("w", toggle);
  themeStill.addEventListener("change", sync);
  return sync;
}
