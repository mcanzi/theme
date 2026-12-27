function themeFooter(name, url) {
  const line = document.querySelector(".reveal .footer-default p");
  if (!line) return;
  const link = document.createElement("a");
  link.href = url;
  link.textContent = name;
  if (line.textContent.trim() === name) line.replaceChildren(link);
  else line.prepend(link);
}
