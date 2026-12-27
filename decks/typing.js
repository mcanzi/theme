const themeBetween = (low, high) => low + (high - low) * Math.random();

const themePaces = {
  shown: { opening: 0, pieces: /[^]+/g, wait: () => 0 },
  typed: {
    opening: 450,
    pieces: /./gsu,
    wait: (piece) => {
      const pause = /[.,:?!]/.test(piece) ? 0.5 : /\s/.test(piece) ? 0.1 : 0.02;
      const stroke = Math.random() < 0.4 ? themeBetween(10, 20) : themeBetween(20, 48);
      return stroke + (Math.random() < pause ? themeBetween(80, 220) : 0);
    },
  },
  streamed: {
    opening: 80,
    pieces: /\s*\S+(?:\s+\S+){0,2}/g,
    wait: () => themeBetween(15, 40) + (Math.random() < 0.05 ? themeBetween(80, 220) : 0),
  },
  code: {
    opening: 200,
    pieces: /\s*\S{1,4}/g,
    wait: (piece) => themeBetween(15, 45) + (piece.includes("\n") ? themeBetween(60, 200) : 0),
  },
  output: { opening: 900, pieces: /[^\n]*\n|[^\n]+$/g, wait: () => themeBetween(50, 130) },
};

const themeSpinner = {
  glyphs: [..."▖▘▝▗"],
  words: ["Thinking", "Working", "Checking", "Reasoning"],
  used: 0,
};

function themePlay(duration, draw, signal) {
  return new Promise((resolve) => {
    const begin = performance.now();
    const tick = () => {
      const elapsed = signal?.aborted ? duration : Math.min(duration, performance.now() - begin);
      draw(elapsed);
      if (elapsed < duration) requestAnimationFrame(tick);
      else resolve();
    };
    tick();
  });
}

async function themeThink(place, duration, signal) {
  const line = document.createElement("div");
  line.className = "thinking";
  line.setAttribute("aria-hidden", "true");
  line.style.translate = `${place.offsetLeft}px ${place.offsetTop}px`;
  const [glyph, word, clock] = ["glyph", "word", "clock"].map((name) => {
    const part = document.createElement("span");
    part.className = name;
    line.append(part);
    return part;
  });
  word.textContent = `${themeSpinner.words[themeSpinner.used++ % themeSpinner.words.length]}…`;
  place.offsetParent.append(line);
  const rate = themeBetween(400, 900);
  await themePlay(duration, (elapsed) => {
    glyph.textContent = `${themeSpinner.glyphs[Math.floor(elapsed / 110) % themeSpinner.glyphs.length]}\ufe0e`;
    const seconds = Math.floor(elapsed / 1000);
    const time = seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    const tokens = Math.round(rate * 0.15 * Math.floor(elapsed / 150));
    clock.textContent = `(${time} · \u2193 ${tokens < 1000 ? tokens : `${(tokens / 1000).toFixed(1)}k`} tokens)`;
  }, signal);
  line.remove();
}

function themeBeats(element, typed, shown) {
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const blocks = [];
  const beats = [];
  let at = 0;
  while (texts.nextNode()) {
    const node = texts.currentNode;
    if (!node.data.trim() || node.parentElement.closest("svg")) continue;
    const parent = node.parentElement;
    let box = parent.closest("pre") ?? parent;
    while (getComputedStyle(box).display.startsWith("inline")) box = box.parentElement;
    const pace = themePaces[shown && parent.closest(shown) ? "shown"
      : box.matches("pre.r-output") ? "output" : box.matches("pre") ? "code" : typed ? "typed" : "streamed"];
    if (blocks.at(-1)?.box !== box) {
      if (blocks.length) at += pace.opening;
      const opens = [];
      for (let outer = box; outer !== element && !blocks.some((block) => outer.contains(block.box)); outer = outer.parentElement) {
        opens.push(outer);
      }
      blocks.push({ box, opens });
    }
    for (const piece of node.data.matchAll(pace.pieces)) {
      blocks.at(-1).last = { at, node, from: piece.index, to: piece.index + piece[0].length, block: blocks.length - 1 };
      beats.push(blocks.at(-1).last);
      at += pace.wait(piece[0]);
    }
  }
  return { blocks, beats, length: at };
}

async function themeWrite(element, { typed = false, shown, longest = 12000, follow, signal } = {}) {
  const { blocks, beats, length } = themeBeats(element, typed, shown);
  const speed = Math.min(1, longest / length);
  const full = element.offsetHeight;
  const margin = parseFloat(getComputedStyle(element).marginBottom);
  const unwritten = new Range();
  const probe = new Range();
  const scale = () => element.getBoundingClientRect().width / element.offsetWidth;
  const edge = ({ node, from, to }, ahead) => {
    probe.setStart(node, from);
    probe.setEnd(node, ahead ? from + 1 : to);
    return [...probe.getClientRects()].at(ahead ? 0 : -1);
  };
  const reached = (box, rect) => (rect.bottom - box.getBoundingClientRect().top) / scale();
  for (const block of blocks) block.below = block.box.offsetHeight - reached(block.box, edge(block.last));
  element.style.marginBottom = `${margin + full}px`;
  for (const { opens } of blocks) for (const box of opens) box.classList.add("unopened");
  if (!CSS.highlights.has("unwritten")) CSS.highlights.set("unwritten", new Highlight());
  unwritten.selectNodeContents(element);
  CSS.highlights.get("unwritten").add(unwritten);
  element.classList.add("writing");
  element.classList.toggle("typing", typed);

  let written = 0, open = -1, height = 0;
  await themePlay(length * speed + (typed ? 400 : 0), (elapsed) => {
    const before = written;
    while (written < beats.length && beats[written].at * speed <= elapsed) written++;
    if (written === before) return;
    const next = beats[written];
    const ahead = typed && next;
    const front = ahead ? next : beats[written - 1];
    while (open < front.block) {
      blocks[open]?.box.classList.remove("growing");
      for (const box of blocks[++open].opens) box.classList.remove("unopened");
      height = 0;
    }
    let rest = written;
    while (rest < beats.length && beats[rest].block !== front.block && blocks[beats[rest].block].opens.length) rest++;
    if (rest < beats.length) unwritten.setStart(beats[rest].node, beats[rest].from);
    else unwritten.collapse();
    const { box, below } = blocks[open];
    const rect = edge(front, ahead);
    if (!rect) return;
    height = Math.max(height, reached(box, rect) + below);
    box.style.setProperty("--written-height", `${height}px`);
    box.classList.add("growing");
    element.style.marginBottom = `${margin + full - element.offsetHeight}px`;
    follow?.(rect);
    if (!typed) return;
    const frame = element.getBoundingClientRect();
    element.style.setProperty("--caret-x", `${((ahead ? rect.left : rect.right) - frame.left) / scale() - element.clientLeft}px`);
    element.style.setProperty("--caret-y", `${(rect.top - frame.top) / scale() - element.clientTop}px`);
    element.style.setProperty("--caret-height", `${rect.height / scale()}px`);
    for (const blink of element.getAnimations({ subtree: true })) if (blink.animationName === "caret") blink.currentTime = 0;
  }, signal);

  CSS.highlights.get("unwritten").delete(unwritten);
  element.classList.remove("writing", "typing");
  element.style.marginBottom = "";
  for (const name of ["--caret-x", "--caret-y", "--caret-height"]) element.style.removeProperty(name);
  for (const { box } of blocks) {
    box.classList.remove("growing");
    box.style.removeProperty("--written-height");
  }
}
