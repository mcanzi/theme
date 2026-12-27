import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inBrowser } from "../browser.mjs";
import { contrast, courses, engines, errorsOf, faded, lectures, open, phone, refresher, scrollingPage, serveWebsite, statisticsDeck, themeColours, tutorials } from "./setup.mjs";

const state = (page) => faded(page).then(() => page.evaluate(() => {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const colour = (name) => css.getPropertyValue("--" + name).trim();
  return {
    mode: root.dataset.theme || "dark",
    floor: colour("floor"),
    series: [1, 2, 3, 4].map((n) => colour("series-" + n)),
    board: ["light", "dark", "last", "arrow"].map((key) => colour("board-" + key)),
    opacity: Number(colour("board-arrow-alpha")),
  };
}));

async function cycle(page, label) {
  assert.equal(await page.locator('.season-toggle, [aria-keyshortcuts="Y" i], [data-shortcut="Y"]').count(), 0, label);
  const initial = await state(page);
  assert.equal(initial.opacity, .6, label);
  assert.ok(initial.board.every(Boolean), label);
  await page.keyboard.press("y");
  assert.deepEqual(await state(page), initial, label);
  const rays = page.locator(".theme-toggle .rays").first();
  assert.equal(await rays.isVisible(), initial.mode === "light", label);
  await page.keyboard.press("t");
  const other = await state(page);
  assert.equal(await rays.isVisible(), other.mode === "light", label);
  assert.notEqual(other.mode, initial.mode, label);
  assert.notEqual(other.floor, initial.floor, label);
  assert.notDeepEqual(other.series, initial.series, label);
  assert.deepEqual(other.board, initial.board, label);
  await page.keyboard.press("t");
  assert.deepEqual(await state(page), initial, label);
}

const abroad = { reducedMotion: "reduce", timezoneId: "America/Los_Angeles" };

test("Every offline QR code uses the current dark floor", () => {
  const palette = readFileSync(new URL("../palette.css", import.meta.url), "utf8");
  const floor = palette.match(/--floor:\s*(#[\da-f]{6});/)[1];
  for (const file of [...lectures, scrollingPage, ...tutorials]) {
    const html = readFileSync(new URL("../../" + file, import.meta.url), "utf8");
    const codes = Array.from(html.matchAll(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/g),
      ([, data]) => Buffer.from(data, "base64").toString()).filter((svg) => svg.includes('shape-rendering="crispEdges"'));
    assert.ok(codes.length, file);
    for (const svg of codes) assert.ok(svg.includes(`<path fill="${floor}"`), file);
  }
});

async function serveHub(page) {
  const { answer } = await import("../../hub/tests/pages.mjs");
  await page.route("**/*", (route) => new URL(route.request().url()).origin === "http://localhost" ? answer(route) : route.abort());
}

test("Package code and chess moves stay legible in both modes", () => inBrowser(async (browser) => {
  const page = await browser.newPage();
  await serveWebsite(page);
  await page.goto("https://mcanzi.de/demo/rafflesia/#simul");
  await page.waitForSelector(".rf-moves button.blunder, .rf-moves button.mistake, .rf-moves button.inaccuracy", { state: "attached" });
  const check = async (selector, ground) => {
    for (const mode of ["dark", "light"]) {
      const colours = await themeColours(page, [ground]);
      assert.equal(await page.locator("html").getAttribute("data-theme") || "dark", mode);
      const samples = await page.locator(selector).evaluateAll((nodes) => [...new Set(nodes.map((node) => getComputedStyle(node).color))]);
      assert.ok(samples.length);
      for (const ink of samples) assert.ok(contrast(ink, colours[ground]) >= 4.5, `${mode} ${selector} ${ink}`);
      await page.keyboard.press("t");
      await faded(page);
    }
  };
  await check(".rf-moves button:is(.inaccuracy, .mistake, .blunder)", "floor");
  await page.goto("about:blank");
  await page.setContent(`<style>pre code span.fu, pre code span.st { color: yellow }</style>
    <link rel="stylesheet" href="https://mcanzi.de/css/pkgdown.css">
    <script defer src="https://mcanzi.de/js/theme.js"></script>
    <pre><code><span class="fu">print</span>(<span class="st">"hello"</span>)</code></pre>`);
  await check("pre code span", "understory");
  await page.close();
}));

const sites = ["https://mcanzi.de/", "http://localhost/"];

async function home(browser, site, options) {
  const page = await browser.newPage({ ...abroad, ...options });
  if (site === "http://localhost/") await serveHub(page);
  else await serveWebsite(page);
  return page;
}

for (const file of [refresher, scrollingPage, ...sites]) test("Dark on opening despite saved light mode on " + file, () => inBrowser(async (browser) => {
  const site = sites.includes(file);
  const page = site ? await home(browser, file) : await open(browser, file, abroad);
  await page.addInitScript(() => {
    localStorage.setItem("theme", "light");
    localStorage.setItem("hub-theme", "light");
  });
  if (site) await page.goto(file);
  else await page.reload();
  const mode = () => page.locator("html").getAttribute("data-theme");
  assert.notEqual(await mode(), "light");
  await page.keyboard.press("t");
  assert.equal(await mode(), "light");
  await page.reload();
  if (file === sites[0]) {
    assert.equal(await mode(), "light");
    await page.goto(file + "travel/");
    assert.equal(await mode(), "light");
    await page.goto(file + courses[0] + "/");
    assert.equal(await mode(), "light");
    await page.locator(".theme-toggle").click();
    await page.goBack();
    assert.notEqual(await mode(), "light");
  } else assert.notEqual(await mode(), "light");
}));

test("Website and course homepages use the same controls", () => inBrowser(async (browser) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await serveWebsite(page);
  for (const path of ["/de/", "/it/", "/pt/", ...courses.map((name) => "/" + name + "/"), "/"]) {
    await page.goto("https://mcanzi.de" + path);
    await cycle(page, path);
  }
  const initial = await state(page);
  await page.focus("#term-line");
  await page.keyboard.type("ty");
  assert.deepEqual(await state(page), initial);
}));

test("The hub map and Option setting keep Y free", () => inBrowser(async (browser) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await serveHub(page);
  await page.goto("http://localhost/");
  await page.keyboard.press("m");
  await page.locator('button[data-shortcut="T"]').waitFor({ timeout: 5000 });
  await cycle(page, "Hub map");
  await page.evaluate(() => hubKeys.use("option", false));
  const initial = await state(page);
  await page.keyboard.press("y");
  assert.deepEqual(await state(page), initial);
  await page.keyboard.press("Alt+y");
  assert.deepEqual(await state(page), initial);
}));

for (const engine of engines) test("Lightbulb and T change a deck and the workshop page, and a phone keeps the slide and its footer in " + engine, () => inBrowser(async (browser) => {
  for (const file of [statisticsDeck, scrollingPage]) {
    const page = await open(browser, file);
    await cycle(page, file);
    await page.close();
  }
  const page = await open(browser, refresher, { viewport: phone.viewport, reducedMotion: "no-preference", isMobile: true, hasTouch: true });
  await page.tap(".theme-toggle");
  assert.equal((await state(page)).mode, "light");
  await page.evaluate(() => Reveal.slide(2));
  const sample = await page.evaluate(() => ({
    background: getComputedStyle(document.body).backgroundColor,
    scroll: document.body.classList.contains("reveal-scroll"),
    right: document.querySelector(".footer p").getBoundingClientRect().right
  }));
  assert.equal(sample.background, (await themeColours(page)).floor);
  assert.equal(sample.scroll, false);
  assert.ok(sample.right <= phone.viewport.width, JSON.stringify(sample));
}, engine));
