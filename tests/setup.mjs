import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { website } from "../browser.mjs";

export const moving = { reducedMotion: "no-preference", viewport: { width: 1440, height: 900 } };
export const phone = { query: "?reading", viewport: { width: 390, height: 844 } };

export const engines = ["chromium", "webkit"];
export const courses = ["statistics", "advanced_statistics", "fss", "lrca"];

export function serveWebsite(page) {
  return page.route(/^https?:/, (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "https://mcanzi.de") return route.abort();
    const repo = courses.find((name) => url.pathname === "/" + name + "/");
    const file = repo ? new URL(`../${repo}/docs/index.html`, website)
      : new URL("public" + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""), website);
    return existsSync(file) ? route.fulfill({ path: file.pathname }) : route.fulfill({ status: 404 });
  });
}

export const scrollingPage = "lrca/docs/02_working_with_the_skill.html";
export const statisticsDeck = "statistics/docs/03_descriptive_statistics.html";
export const workshop = "lrca/docs/01_introduction.html";
export const workshopMaterials = "lrca/docs/03_workshop_materials.html";
export const introduction = "statistics/docs/01_course_introduction.html";
export const tutorial = "statistics/docs/tutorials/03_descriptive_statistics.html";
export const refresher = "advanced_statistics/docs/01_refresher.html";
export const gams = "advanced_statistics/docs/02_gams.html";
export const corpus = "advanced_statistics/docs/09_factor_analysis_practical.html";
export const figures = "advanced_statistics/docs/12_figures.html";
export const forensics = "fss/docs/01_course_introduction.html";
export const tutorials = readdirSync(new URL("../../statistics/docs/tutorials/", import.meta.url))
  .filter((name) => name.endsWith(".html")).map((name) => `statistics/docs/tutorials/${name}`);
const decksOf = (repo) => {
  const decks = readdirSync(new URL(`../../${repo}/docs/`, import.meta.url)).filter((name) => /^\d\d_.+\.html$/.test(name));
  assert.ok(decks.length, repo);
  return decks.map((deck) => `${repo}/docs/${deck}`).filter((deck) => deck !== scrollingPage);
};

export const lectures = courses.flatMap(decksOf);

export const faded = (page) => page.evaluate(async () => {
  do await new Promise(requestAnimationFrame); while (document.documentElement.matches(":active-view-transition") || themeSeason.progress < 1);
});

export const settle = (page) => page.evaluate(() => {
  const chart = Reveal.getCurrentSlide().querySelector(".plot-chart");
  for (const animation of chart.getAnimations({ subtree: true })) animation.finish();
});

export function errorsOf(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

export async function eachDeck(browser, check, { wanted = () => true, decks = lectures, ...options } = {}) {
  const files = decks.filter(wanted);
  assert.ok(files.length);
  const next = async () => {
    for (let deck = files.shift(); deck; deck = files.shift()) {
      const page = await open(browser, deck, options);
      await check(page, deck);
      await page.close();
    }
  };
  await Promise.all(Array.from({ length: 4 }, next));
}

export async function open(browser, file, { reducedMotion = "reduce", query = "", viewport, ...options } = {}) {
  const page = await browser.newPage({ reducedMotion, viewport, ...options });
  if (query.includes("print-pdf")) await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.querySelector(".reveal").addEventListener("pdf-ready", () => { window.pdfReady = true; });
    });
  });
  await page.addInitScript(() => {
    const due = new Map(), [ask, drop] = [requestAnimationFrame, cancelAnimationFrame].map((call) => call.bind(window));
    window.requestAnimationFrame = (run) => {
      const id = ask((now) => {
        due.delete(id);
        run(now);
      });
      due.set(id, run);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      due.delete(id);
      drop(id);
    };
    window.flush = (now = performance.now()) => {
      for (const [id, run] of [...due]) {
        cancelAnimationFrame(id);
        run(now);
      }
    };
    window.frame = () => new Promise(requestAnimationFrame);
    window.isShown = (mark) => {
      const style = getComputedStyle(mark);
      return style.transform === "none" && style.opacity === "1" && ["0px", "0"].includes(style.strokeDashoffset);
    };
  });
  await page.goto(new URL("../../" + file + query, import.meta.url).href);
  if (await page.locator(".reveal").count()) await page.waitForFunction(() => window.Reveal?.isReady());
  if (query.includes("print-pdf")) await page.waitForFunction(() => window.pdfReady, null, { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

export const themeColours = (page, keys = ["mist", "floor", "pandan", "hornbill", "kingfisher", "muted", "vine", "raised"]) => page.evaluate((keys) => {
  const root = getComputedStyle(document.documentElement);
  return Object.fromEntries(keys.map((key) => {
    const channels = root.getPropertyValue(`--${key}`).trim().match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16));
    return [key, `rgb(${channels.join(", ")})`];
  }));
}, keys);

const luminance = (colour) => colour.match(/\d+/g).map((channel) => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);

export const contrast = (one, other) => {
  const [high, low] = [one, other].map(luminance).sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
};
