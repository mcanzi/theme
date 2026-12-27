function themeHandwrite(note, at = 0) {
  const said = document.createElement("span");
  said.className = "spoken";
  said.textContent = note.textContent;
  const letters = [...note.textContent].map((character) => {
    const letter = document.createElement("span");
    letter.className = "letter";
    letter.setAttribute("aria-hidden", "true");
    letter.textContent = character;
    letter.style.setProperty("--at", `${at.toFixed(2)}s`);
    at += character === " " ? 0.03 : themeBetween(0.04, 0.08);
    return letter;
  });
  note.replaceChildren(said, ...letters);
  return at;
}

themeSlides((slides) => {
  let at = 0;
  for (const note of slides.querySelectorAll("#title-slide .title-note .handwritten")) at = themeHandwrite(note, at + 0.35);
});
