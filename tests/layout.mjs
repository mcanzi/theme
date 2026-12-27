import assert from "node:assert/strict";
import { inBrowser } from "../browser.mjs";
import { test } from "node:test";
import { lectures, tutorials, scrollingPage, statisticsDeck, contrast, eachDeck, engines, open, moving, themeColours, workshop, tutorial, figures } from "./setup.mjs";

async function sampleImage(page, clip, sample) {
  const png = (await page.screenshot({ clip })).toString("base64");
  const pixels = await page.evaluateHandle(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height);
  }, png);
  try {
    return await pixels.evaluate(sample);
  } finally {
    await pixels.dispose();
  }
}

const pixelColours = (page, clip) => sampleImage(page, clip, ({ data }) => {
  const colours = new Set();
  for (let i = 0; i < data.length; i += 4) colours.add(`rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`);
  return [...colours];
});

test("Controls, foreground colours and slide position", () => inBrowser(async (browser) => {
  for (const file of [statisticsDeck, "statistics/docs/04_linear_models.html", tutorial, scrollingPage]) {
    const page = await open(browser, file);
    const button = page.getByRole("button", { name: "Light mode (T)" });
    await button.waitFor();
    const position = () => page.evaluate(() => window.Reveal?.getIndices());
    const mask = await page.evaluate(() => getComputedStyle(document.body, "::before").maskImage);
    assert.match(mask, /url\("data:image\/svg\+xml/, file);
    if (await page.locator(".reveal").count()) {
      await page.evaluate(() => {
        const slide = Reveal.getSlides().find((s) => s.querySelector(".fragment")) || Reveal.getSlides()[2];
        const { h, v } = Reveal.getIndices(slide);
        Reveal.slide(h, v, 0);
      });
    }
    const before = await position();
    if (file.endsWith("04_linear_models.html")) {
      assert.ok(await page.locator("pre.r-output code").filter({ hasText: "Coefficients:" }).count());
    }
    for (const light of [true, false]) {
      if (light) await page.keyboard.press("t");
      else await button.click({ timeout: 3000 });
      assert.equal(await button.getAttribute("aria-pressed"), String(light));
      assert.deepEqual(await position(), before);
      const colours = await page.evaluate((theme) => {
        const sample = document.querySelector(".opening .subtitle") || document.querySelector("code.sourceCode");
        const actual = [getComputedStyle(sample).color, getComputedStyle(document.body).backgroundColor];
        const expected = [sample.closest(".opening") ? getComputedStyle(sample.closest(".opening")).color : theme.mist, theme.floor];
        for (const code of document.querySelectorAll("pre.sourceCode:not(.r-output, .result *)")) {
          const panel = getComputedStyle(code);
          actual.push(panel.backgroundColor, panel.borderTopColor);
          expected.push(theme.raised, theme.vine);
        }
        for (const code of document.querySelectorAll("pre.r-output:not(.r-error, .result *) code")) {
          const text = getComputedStyle(code);
          const output = getComputedStyle(code.parentElement);
          actual.push(text.color, text.backgroundColor, output.backgroundColor, output.borderLeftColor, output.borderTopWidth);
          expected.push(theme.mist, "rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)", theme.vine, "0px");
        }
        return { actual, expected };
      }, await themeColours(page));
      assert.deepEqual(colours.actual, colours.expected, file);
    }
    await page.close();
  }
}));

test("Statistics code fits without sideways scrolling", () => inBrowser((browser) => eachDeck(browser, async (page, file) => {
  const clipped = await page.evaluate(() => {
    const found = [];
    for (const slide of Reveal.getSlides()) {
      if (!slide.querySelector("pre code")) continue;
      const { h, v } = Reveal.getIndices(slide);
      Reveal.slide(h, v);
      if ([...slide.querySelectorAll("pre code")].some((code) => code.scrollWidth > code.clientWidth + 1)) found.push(slide.id);
    }
    return found;
  });
  assert.deepEqual(clipped, [], file + " " + clipped);
}, { decks: [...lectures, ...tutorials], wanted: (file) => file.startsWith("statistics/") })));

test("The controls stay above content headings in short windows", () => inBrowser(async (browser) => {
  const page = await open(browser, statisticsDeck);
  for (const [width, height] of [[840, 560], [600, 400], [480, 320]]) {
    await page.setViewportSize({ width, height });
    const gap = await page.evaluate(() => {
      Reveal.layout();
      const slide = Reveal.getSlides().find((item) => item.querySelector("h2"));
      const { h, v } = Reveal.getIndices(slide);
      Reveal.slide(h, v);
      const controls = document.querySelectorAll(".deck-views, .theme-toggle, .motion-toggle");
      const bottom = Math.max(...[...controls].map((control) => control.getBoundingClientRect().bottom));
      return slide.querySelector("h2").getBoundingClientRect().top - bottom;
    });
    assert.ok(gap >= 0, width + "px: controls overlap the heading by " + -gap);
  }
}));

test("Every slide shows the contours at 70% in both modes, readable under every text that reaches them", () => inBrowser((browser) => eachDeck(browser, async (page, deck) => {
  const { width, height } = page.viewportSize();
  const band = Math.ceil(height * 0.22);
  for (const mode of ["dark", "light"]) {
    if (mode === "light") await page.keyboard.press("t");
    const { hidden, highest } = await page.evaluate((band) => {
      const quiet = document.body.appendChild(document.createElement("i"));
      quiet.style.color = "var(--muted)";
      const grey = getComputedStyle(quiet).color, hidden = [];
      let highest = band;
      quiet.remove();
      for (const slide of Reveal.getSlides()) {
        const { h, v } = Reveal.getIndices(slide);
        Reveal.slide(h, v, 99);
        const { display, opacity, position } = getComputedStyle(document.body, "::before");
        if (display === "none" || opacity !== "0.7" || position !== "fixed") hidden.push([slide.id, display, opacity, position]);
        for (const element of slide.querySelectorAll("*")) {
          if (![...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim())) continue;
          const { top, bottom } = element.getBoundingClientRect(), look = getComputedStyle(element);
          if (bottom > 0 && top < band && [look.color, look.fill].includes(grey) && element.checkVisibility()) highest = Math.min(highest, Math.max(0, Math.floor(top)));
        }
      }
      return { hidden, highest };
    }, band);
    assert.deepEqual(hidden, [], `${deck} ${mode}`);
    const theme = await themeColours(page), strip = { x: 200, y: 45, width: width - 400, height: 45 };
    for (const slide of ["#title-slide", "section.title-slide:not(#title-slide)"]) {
      if (!await page.evaluate((slide) => {
        const found = document.querySelector(slide);
        if (found) Reveal.slide(...Object.values(Reveal.getIndices(found)).slice(0, 2));
        return found;
      }, slide)) continue;
      assert.ok((await pixelColours(page, strip)).length > 1, `${deck} ${mode}: no contours on ${slide}`);
    }
    const cover = await page.addStyleTag({ content: "body > * { display: none !important; }" });
    const behind = async (top) => top < band ? pixelColours(page, { x: 0, y: top, width, height: band - top }) : [];
    const whole = await behind(0), low = await behind(highest);
    await cover.evaluate((style) => style.remove());
    assert.ok(whole.length > 1, `${deck} ${mode}: no contours`);
    for (const [name, colours] of [["mist", whole], ["pandan", whole], ["hornbill", whole], ["kingfisher", whole], ["muted", low]]) {
      const lowest = Math.min(...colours.map((colour) => contrast(theme[name], colour)));
      assert.ok(lowest >= 4.5, `${deck} ${mode}: ${name} at ${lowest.toFixed(2)} from ${highest}`);
    }
  }
}, { decks: [...lectures, ...tutorials] })));

test("The workshop page shows the contours on the opening, beside every session and on the endings", () => inBrowser(async (browser) => {
  const page = await open(browser, scrollingPage, { viewport: { width: 1280, height: 800 } });
  const strip = { x: 40, y: 10, width: 420, height: 80 };
  for (const place of [".opening", ".cr-section .trigger:nth-of-type(6)", ".ending"]) {
    await page.locator(place).first().evaluate((element) => element.scrollIntoView({ block: element.matches(".trigger") ? "center" : "start" }));
    await page.evaluate(() => frame());
    assert.ok((await pixelColours(page, strip)).length > 1, place);
  }
}));

test("The contours stay at the top of the reading view", () => inBrowser(async (browser) => {
  const page = await open(browser, statisticsDeck, { query: "?reading" });
  const band = () => page.evaluate(() => {
    const { display, position, opacity } = getComputedStyle(document.body, "::before");
    return { display, position, opacity };
  });
  assert.deepEqual(await band(), { display: "block", position: "absolute", opacity: "0.7" });
}));

for (const engine of engines) test("The title and the QR code stand in the vertical middle of the opening in " + engine, () => inBrowser(async (browser) => {
  for (const file of [statisticsDeck, tutorial, workshop, scrollingPage]) for (const viewport of [moving.viewport, { width: 1050, height: 700 }, { width: 1024, height: 768 }]) {
    const page = await open(browser, file, { viewport });
    const [text, code] = await page.evaluate(() => {
      const slide = document.getElementById("title-slide"), box = slide.getBoundingClientRect(), scale = box.width / slide.offsetWidth;
      const parts = [...slide.children].filter((part) => part.offsetWidth).map((part) => part.getBoundingClientRect());
      const { top, height } = getComputedStyle(slide, "::after");
      return [(Math.min(...parts.map((part) => part.top)) + Math.max(...parts.map((part) => part.bottom))) / 2, box.top + scale * (parseFloat(top) + parseFloat(height) / 2)].map((middle) => middle - innerHeight / 2);
    });
    for (const [part, distance] of Object.entries({ text, code })) assert.ok(Math.abs(distance) < 3, `${file} at ${viewport.width}: ${part} ${distance}`);
    await page.close();
  }
}, engine));

test("Text, tables, diagrams and plots share one size on every slide, small and fine text the next sizes down, and plots are shown unscaled", () => inBrowser((browser) => eachDeck(browser, async (page, deck) => {
  const { wrong, plots } = await page.evaluate(async () => {
    const pixelsPerInch = Reveal.getConfig().width / 10;
    const root = getComputedStyle(document.documentElement);
    const bodySize = root.getPropertyValue("--text-size").trim();
    const smallSize = Math.round(parseFloat(root.getPropertyValue("--size-small")) * parseFloat(bodySize)) + "px";
    const fineSize = Math.round(parseFloat(root.getPropertyValue("--size-fine")) * parseFloat(bodySize)) + "px";
    const wrong = [];
    let plots = 0;
    for (const slide of Reveal.getSlides()) {
      const { h, v } = Reveal.getIndices(slide);
      Reveal.slide(h, v, 99);
      await frame();
      const title = slide.querySelector("h1, h2")?.textContent;
      const texts = slide.matches(".refs, #title-slide") ? [] : slide.querySelectorAll(":is(p, li, td, th, .svg-chart text):not(.fact *, .qr-block *, .window *)");
      for (const text of texts) {
        const size = Math.round(parseFloat(getComputedStyle(text).fontSize)) + "px";
        const wanted = text.closest(".fine-text") ? fineSize : text.closest(".small-text") ? smallSize : bodySize;
        if (text.textContent.trim() && size !== wanted && !text.closest(".plot-chart")) wrong.push(`${title}: ${size} ${text.textContent.trim().slice(0, 40)}`);
      }
      for (const plot of slide.querySelectorAll(":is(.cell, .r-stack) img, .plot-chart svg")) {
        const inches = plot.matches("img") ? plot.naturalWidth / 192 : plot.viewBox.baseVal.width / 72;
        const shown = plot.getBoundingClientRect().width / Reveal.getScale() / inches;
        plots += 1;
        if (Math.abs(shown / pixelsPerInch - 1) > 0.02) wrong.push(`${title}: a plot shows ${Math.round(shown)} pixels per inch`);
      }
    }
    return { wrong, plots };
  });
  assert.deepEqual(wrong, [], deck);
  if (deck.endsWith("03_descriptive_statistics.html")) assert.ok(plots > 5, deck);
})));

test("A diagram or plot alone on its slide is centred in the space below the heading", () => inBrowser(async (browser) => {
  const alone = async (path) => (await open(browser, path)).evaluate(async () => {
    const found = [];
    for (const chart of document.querySelectorAll(".slides section > h2 + :is(.svg-chart, .r-stack, .cell)")) {
      const slide = chart.closest("section");
      if ([...slide.children].some((part) => part !== chart && !part.matches("h2, .fragment-bar"))) continue;
      if (!chart.matches(".svg-chart") && (!chart.querySelector("img, .svg-chart") || chart.querySelector("pre"))) continue;
      const { h, v } = Reveal.getIndices(slide);
      Reveal.slide(h, v);
      await frame();
      const scale = Reveal.getScale();
      const top = chart.firstElementChild.getBoundingClientRect().top;
      const end = chart.lastElementChild.getBoundingClientRect().bottom;
      const heading = slide.querySelector("h2").getBoundingClientRect();
      const bottom = document.querySelector(".slides").getBoundingClientRect().bottom;
      found.push({ title: slide.querySelector("h2").textContent, offset: Math.round(((top + end) - (heading.bottom + bottom)) / 2 / scale) });
    }
    return found;
  });
  for (const [path, least] of [[workshop, 4], ["advanced_statistics/docs/03_gamms.html", 1], [figures, 1]]) {
    const offsets = await alone(path);
    assert.ok(offsets.length >= least, path);
    assert.deepEqual(offsets.filter(({ offset }) => Math.abs(offset) > 30), [], path);
  }
}));
