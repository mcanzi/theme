import assert from "node:assert/strict";
import { inBrowser } from "../browser.mjs";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { lectures, tutorials, eachDeck, statisticsDeck, tutorial, workshop, figures, phone } from "./setup.mjs";

async function checkFigures(page, deck) {
  const missing = await page.evaluate(() => [
    ...[...document.querySelectorAll(".slides img")].filter((image) => !image.alt.trim()).map((image) => image.src.slice(0, 60)),
    ...[...document.querySelectorAll(".slides svg[role='img']")].filter((chart) => {
      const label = chart.getAttribute("aria-labelledby")?.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join("");
      return !(label || chart.getAttribute("aria-label") || "").trim();
    }).map((chart) => chart.closest("section").querySelector("h2")?.textContent),
  ]);
  assert.deepEqual(missing, [], deck);
}

test("The footer of every deck and tutorial starts with a link to its course page, before the deck's own footer", () => inBrowser(async (browser) => {
  const footerOf = (page) => page.evaluate(() => {
    Reveal.slide(1);
    const line = document.querySelector(".reveal .footer-default p");
    const link = line?.firstElementChild;
    const box = link?.getBoundingClientRect();
    return {
      first: link?.tagName === "A" && line.firstChild === link,
      href: link?.href,
      name: link?.textContent.trim(),
      rest: [...line.childNodes].slice(1).map((node) => node.textContent).join("").trim(),
      reachable: box && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === link,
    };
  });
  const check = (footer, deck, own) => {
    const repo = deck.split("/")[0];
    assert.ok(footer.first && footer.name, deck);
    assert.equal(footer.href, `https://mcanzi.de/${repo}/`, deck);
    assert.ok(footer.reachable, deck);
    assert.equal(footer.rest, own === footer.name ? "" : own, deck);
  };
  await eachDeck(browser, async (page, deck) => {
    const source = readFileSync(new URL(`../../${deck.replace("/docs/", "/source/").replace(/\.html$/, ".qmd")}`, import.meta.url), "utf8");
    const own = source.match(/^footer: "(.*)"$/m)[1].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
    check(await footerOf(page), deck, own);
  });
  await eachDeck(browser, async (page, deck) => {
    const number = Number(deck.split("/").at(-1).slice(0, 2));
    const title = await page.evaluate(() => document.querySelector(".reveal h1.title").textContent.trim());
    check(await footerOf(page), deck, `Tutorial ${number}: ${title}`);
  }, { decks: tutorials });
}));

async function checkAccessibility(page, deck, reading = false) {
  await page.addScriptTag({ path: new URL("../../mcanzi.github.io/node_modules/axe-core/axe.min.js", import.meta.url).pathname });
  const problems = [];
  for (const mode of ["dark", "light"]) {
    if (mode === "light") await page.keyboard.press("t");
    await page.evaluate(() => Promise.all(document.getAnimations().filter((animation) => animation instanceof CSSTransition).map((animation) => animation.finished)));
    problems.push(...await page.evaluate(async ({ mode, reading }) => {
      const found = [];
      const record = (where, result) => {
        for (const rule of result.violations) for (const node of rule.nodes) found.push(`${mode} ${where} ${rule.id} ${node.target.join(" ")}`);
      };
      record("page", await axe.run(document, { resultTypes: ["violations"] }));
      if (reading) return found;
      for (const slide of Reveal.getSlides()) {
        const { h, v } = Reveal.getIndices(slide);
        Reveal.slide(h, v, 999);
        record(`[${h}/${v ?? 0}]`, await axe.run(slide, { resultTypes: ["violations"] }));
      }
      return found;
    }, { mode, reading }));
  }
  assert.deepEqual([...new Set(problems)], [], deck);
}

for (const [kind, decks] of [["Lecture", lectures], ["Tutorial", tutorials]]) {
  test(`${kind} figures have text alternatives`, () => inBrowser((browser) => eachDeck(browser, checkFigures, { decks })));
  test(`${kind} slides pass axe in both modes`, () => inBrowser((browser) => eachDeck(browser, checkAccessibility, { decks })));
}

test("Reading mode passes axe in both colours on a phone", () => inBrowser((browser) =>
  eachDeck(browser, (page, file) => checkAccessibility(page, file, true),
    { ...phone, decks: [statisticsDeck, tutorial, workshop, figures] })));
