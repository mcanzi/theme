import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { inBrowser } from "./browser.mjs";

const weights = { normal: "400", bold: "700" };
const faceKey = (family, weight, style) => [family.replace(/["']/g, "").trim(), weights[weight] ?? weight, style].join(" ");
const property = (rule, name) => rule.match(new RegExp(`font-${name}:\\s*([^;}]+)`))?.[1].trim() ?? "normal";

const plain = (css) => css.replace(/[%"#<>\n\r]/g, encodeURIComponent);

export async function compact(browser, url, html) {
  const page = await browser.newPage({ reducedMotion: "reduce", offline: true });
  try {
    await page.addInitScript(() => { FontFace.prototype.load = () => Promise.resolve(); });
    await page.goto(url.href);
    if (await page.locator(".reveal").count()) await page.waitForFunction(() => window.Reveal?.isReady());
    await page.addStyleTag({ content: ".reveal .slides section, .fragment { display:block!important; opacity:1!important; visibility:visible!important }" });
    const faces = await page.evaluate(async () => {
      document.body.offsetHeight;
      await document.fonts.ready;
      return [...document.fonts].filter((face) => face.status === "unloaded").map((face) => [face.family, face.weight, face.style]);
    });
    const unused = new Set(faces.map((face) => faceKey(...face)));
    const strip = (css) => css.replace(/@font-face\s*\{[^}]*\}/g, (rule) =>
      rule.includes("url(data:") && unused.has(faceKey(...["family", "weight", "style"].map((name) => property(rule, name)))) ? "" : rule);
    const aligned = html.replace(/<pre class="r-output[^"]*">[^]*?<\/pre>/g, (block) => block.replace(/[ \t]+\n/g, "\n"));
    return strip(aligned).replace(/(<link[^>]*href=")data:text\/css,([^"]*)"/g, (_, start, css) => `${start}data:text/css,${plain(strip(decodeURIComponent(css)))}"`);
  } finally {
    await page.close();
  }
}

async function decksIn(path) {
  if (!(await stat(path)).isDirectory()) return [path];
  return (await readdir(path)).filter((name) => /^\d\d_.*\.html$/.test(name)).map((name) => join(path, name));
}

if (import.meta.main) await inBrowser(async (browser) => {
  const files = (await Promise.all(process.argv.slice(2).map(decksIn))).flat();
  const work = async () => {
    for (let file = files.shift(); file; file = files.shift()) {
      const html = await readFile(file, "utf8");
      const smaller = await compact(browser, pathToFileURL(file), html);
      if (smaller !== html) await writeFile(file, smaller);
    }
  };
  await Promise.all(Array.from({ length: 4 }, work));
});
