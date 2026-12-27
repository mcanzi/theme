const themeView = new URLSearchParams(location.search);
const themePrint = themeView.has("print-pdf") || themeView.get("view") === "print";
const themeReading = !themePrint && themeView.has("reading");
const themeHandout = themePrint && themeView.has("handout");

if (!themePrint || themeHandout) {
  const root = document.documentElement;
  const original = location.href;
  const url = new URL(original);
  if (themeHandout) {
    root.dataset.theme = "light";
    root.classList.add("handout");
    url.searchParams.set("pdfSeparateFragments", "false");
  } else {
    if (themeReading) root.classList.add("reading");
    url.searchParams.set("scrollActivationWidth", "0");
  }
  history.replaceState(history.state, "", url);
  document.addEventListener("DOMContentLoaded", () => history.replaceState(history.state, "", original));
}

document.addEventListener("DOMContentLoaded", () => {
  const deck = document.querySelector(".reveal");
  if (!deck || themePrint) return;
  const nav = document.createElement("nav");
  nav.className = "deck-views";
  nav.setAttribute("aria-label", "Presentation views");
  const add = (label, query) => {
    const link = document.createElement("a");
    const target = new URL(location.href);
    target.search = query;
    target.hash = "";
    link.href = target.href;
    link.textContent = label;
    nav.append(link);
  };
  if (themeReading) {
    add("Slides", "");
    add("Handout", "?print-pdf&handout");
  } else add("Read", "?reading");
  document.body.append(nav);
  if (!themeReading) return;
  const read = () => {
    if (Reveal.destroy) Reveal.destroy();
    else {
      Reveal.removeEventListeners();
      document.documentElement.classList.remove("reveal-full-page");
      document.body.classList.remove("reveal-viewport");
    }
    deck.setAttribute("role", "main");
    const slides = deck.querySelector(".slides");
    for (const section of slides.querySelectorAll("section")) {
      section.removeAttribute("aria-hidden");
      section.hidden = false;
      section.classList.remove("present", "past", "future");
    }
    for (const part of slides.querySelectorAll(".fragment")) {
      part.classList.add("visible");
      part.removeAttribute("aria-hidden");
    }
    for (const media of slides.querySelectorAll("[data-src]")) media.src = media.dataset.src;
    const scrollable = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target.scrollWidth > target.clientWidth) target.tabIndex = 0;
        else target.removeAttribute("tabindex");
      }
    });
    for (const element of slides.querySelectorAll(".svg-chart, .screen, pre, table")) scrollable.observe(element);
  };
  if (Reveal.isReady()) read();
  else deck.addEventListener("ready", read, { once: true });
});
