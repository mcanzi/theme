function themeBox(element, host) {
  let top = 0;
  let left = 0;
  for (let node = element; node && node !== host; node = node.offsetParent) {
    top += node.offsetTop;
    left += node.offsetLeft;
  }
  return { top, left, bottom: top + element.offsetHeight };
}

themeSlides((slides) => {
  const sections = [...slides.querySelectorAll("section:not(.stack)")];
  let current = null;
  const targets = (slide) => [...slide.querySelectorAll(".fragment.current-fragment:not(.title-note)")]
    .flatMap((fragment) => fragment.matches("li") || !fragment.querySelector(".fragment") ? [fragment]
      : fragment.matches("div") ? [...fragment.children].filter((child) => !child.matches(".fragment") && !child.querySelector(".fragment"))
      : [])
    .filter((element) => element instanceof HTMLElement && !element.matches("img, video, iframe") && element.getClientRects().length);
  const still = (bar, change) => {
    bar.style.transition = "none";
    change();
    bar.getBoundingClientRect();
    bar.style.transition = "";
  };
  const place = () => {
    const slide = themePresent(sections);
    const moving = slide === current;
    current = slide;
    if (!slide?.querySelector(".fragment")) return;
    let bar = slide.querySelector(":scope > .fragment-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "fragment-bar";
      bar.setAttribute("aria-hidden", "true");
      bar.dataset.shown = "false";
      slide.append(bar);
    }
    const found = targets(slide);
    if (!found.length) {
      if (moving) bar.dataset.shown = "false";
      else still(bar, () => { bar.dataset.shown = "false"; });
      return;
    }
    const boxes = found.map((element) => themeBox(element, slide));
    const top = Math.min(...boxes.map((edge) => edge.top));
    const items = found.every((element) => element.matches("li"));
    const move = () => {
      bar.style.setProperty("--bar-x", `${Math.min(...boxes.map((edge) => edge.left))}px`);
      bar.style.setProperty("--bar-y", `${top}px`);
      bar.style.setProperty("--bar-height", `${Math.max(...boxes.map((edge) => edge.bottom)) - top}px`);
      bar.style.fontSize = getComputedStyle(found[0]).fontSize;
      bar.dataset.kind = !items ? "block" : found.length === 1 && found[0].querySelector(".fragment") ? "head" : "item";
    };
    if (!moving) still(bar, () => { move(); bar.dataset.shown = "true"; });
    else if (bar.dataset.shown !== "true") still(bar, move);
    else move();
    bar.dataset.shown = "true";
  };
  new MutationObserver(place).observe(slides, { attributes: true, attributeFilter: ["class"], subtree: true });
  document.fonts.ready.then(() => { current = null; place(); });
  addEventListener("load", () => { current = null; place(); });
  place();
});
