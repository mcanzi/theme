import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { compact } from "../compact.mjs";
import { inBrowser } from "../browser.mjs";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { engines, statisticsDeck, open, introduction, figures, tutorial, tutorials, lectures, eachDeck, phone, scrollingPage } from "./setup.mjs";

for (const engine of engines) {
  test(`Reading mode reflows text and shows later fragments on phones in ${engine}`, () => inBrowser(async (browser) => {
    const page = await open(browser, statisticsDeck, phone);
    const paragraph = page.getByText("Like a map, a summary", { exact: false }).last();
    await paragraph.evaluate((p) => p.scrollIntoView({ block: "center" }));
    const layout = await paragraph.evaluate((p) => {
      const box = p.getBoundingClientRect();
      return {
        size: parseFloat(getComputedStyle(p).fontSize) * box.width / p.offsetWidth,
        visible: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth &&
          p.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        scrollable: document.documentElement.scrollHeight > innerHeight && document.documentElement.scrollWidth <= innerWidth,
      };
    });
    assert.ok(layout.size >= 16, JSON.stringify(layout));
    assert.ok(layout.visible && layout.scrollable, JSON.stringify(layout));
  }, engine));
}

test("Reading mode fits every lecture and tutorial at phone width", () => inBrowser((browser) =>
  eachDeck(browser, async (page, file) => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), phone.viewport.width, file);
  }, { ...phone, decks: [...lectures, ...tutorials] })));

for (const [file, mode] of [[statisticsDeck, ""], [statisticsDeck, "&handout"], [tutorial, "&handout"]]) {
  test(`PDF export has no surplus pages for ${file}${mode}`, () => inBrowser(async (browser) => {
    const original = await open(browser, file);
    const count = await original.evaluate(() => Reveal.getSlides().length);
    await original.close();
    const page = await open(browser, file, { query: "?print-pdf" + mode });
    await page.emulateMedia({ media: "print" });
    const input = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const info = execFileSync("pdfinfo", ["-"], { input, encoding: "utf8" });
    const text = execFileSync("pdftotext", ["-", "-"], { input, encoding: "utf8" }).replace(/\s+/g, " ");
    const pages = Number(info.match(/^Pages:\s+(\d+)/m)[1]);
    const frames = await page.locator(".pdf-page").count();
    if (!mode) assert.ok(frames > count);
    assert.equal(pages, mode ? count : frames);
    assert.match(text, file === tutorial ? /Slides and exercises/ : /Like a map, a summary/);
    if (mode) {
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
      assert.deepEqual(await page.locator(".plot-chart .step:last-child").evaluateAll((steps) =>
        steps.filter((step) => !step.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((step) => step.className.baseVal)), []);
    }
  }));
}

test("Every deck is one file that asks for nothing outside itself", () => inBrowser(async (browser) => {
  const files = [...lectures, ...tutorials, scrollingPage];
  const check = async () => {
    for (let file = files.shift(); file; file = files.shift()) {
      const asked = [];
      const page = await browser.newPage();
      page.on("request", (request) => { if (!/^(data|blob):/.test(request.url())) asked.push(request.url()); });
      await page.goto(new URL("../../" + file, import.meta.url).href);
      await page.waitForTimeout(300);
      assert.equal(asked.length, 1, asked.join(" "));
      await page.close();
    }
  };
  await Promise.all(Array.from({ length: 4 }, check));
}));

test("Compacting removes trailing spaces from R output and preserves column spacing and source", () => inBrowser(async (browser) => {
  const url = new URL("../../" + statisticsDeck, import.meta.url);
  const source = '<pre class="sourceCode"><code>x  \n</code></pre>';
  const output = '<pre class="r-output"><code>  A   B   \n  1   2</code></pre>';
  assert.equal(await compact(browser, url, source + output), source + output.replace("B   ", "B"));
}));

test("Offline slides embed less font data than the full font collection", () => inBrowser(async (browser) => {
  const fonts = new URL("../fonts/", import.meta.url);
  const bytes = readdirSync(fonts).filter((name) => name.endsWith(".woff2"))
    .reduce((sum, name) => sum + readFileSync(new URL(name, fonts)).length, 0);
  const url = new URL("../../" + statisticsDeck, import.meta.url);
  const html = await compact(browser, url, readFileSync(url, "utf8"));
  const embedded = [...html.matchAll(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g)]
    .reduce((sum, match) => sum + Buffer.byteLength(match[1], "base64"), 0);
  assert.ok(embedded > 0 && embedded < bytes, `${embedded} of ${bytes} bytes`);
  for (const font of ["Fira Sans", "Theme Serif", "Fira Mono"]) assert.ok(html.includes(`font-family: "${font}"`));
}));

for (const query of ["?reading", "?print-pdf&handout"]) {
  test(`Static charts show only the final frame in ${query}`, () => inBrowser(async (browser) => {
    for (const [file, selector] of [
      [introduction, ".plot-chart:has(#index-picks-title) .step"],
      [figures, ".r-stack > .fragment"],
    ]) {
      const page = await open(browser, file, { query });
      const frames = await page.locator(selector).evaluateAll((marks) => {
        const groups = new Map();
        for (const mark of marks) {
          const group = mark.closest(".r-stack") ?? mark.closest(".plot-chart");
          if (!groups.has(group)) groups.set(group, []);
          groups.get(group).push(mark);
        }
        return [...groups.values()].map((layers) => layers.map((mark) => ({
          shown: mark.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          final: mark.matches(".step-4") || (mark.matches(".r-stack > *") && mark === layers.at(-1)),
        })));
      });
      assert.ok(frames.length, file);
      for (const frame of frames) {
        assert.ok(frame.some((mark) => mark.final) && frame.some((mark) => !mark.final), file);
        assert.deepEqual(frame.map((mark) => mark.shown), frame.map((mark) => mark.final), file);
      }
      await page.close();
    }
  }));
}
