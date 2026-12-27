function themeSlides(start) {
  document.addEventListener("DOMContentLoaded", () => {
    const slides = document.querySelector(".reveal .slides");
    if (slides && !themePrint && !themeReading) start(slides);
  });
}

const themePresent = (elements) => elements.find((element) => !element.closest("section:not(.present)"));

themeSlides((slides) => {
  document.addEventListener("keydown", (event) => {
    if ([" ", "Enter"].includes(event.key) && event.target.closest?.(".theme-toggle, .motion-toggle")) {
      event.stopPropagation();
    }
  }, true);
  const endless = [...slides.querySelectorAll("[data-pause]")];
  const sync = themePause(endless.map((element) => element.dataset.pause), () => themePresent(endless)?.dataset.pause);
  new MutationObserver(sync).observe(slides, { attributes: true, attributeFilter: ["class"], subtree: true });
  sync();
});
