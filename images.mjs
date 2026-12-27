import { inBrowser, website } from "./browser.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const hub = new URL("../hub/static/", import.meta.url);
const theme = new URL("themes/arang/static/", website);
await inBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const failed = [];
  page.on("requestfailed", (request) => failed.push(request.url()));
  await page.route("http://card.test/**", (route) => {
    const file = new URL("." + new URL(route.request().url()).pathname, website);
    return route.fulfill({ path: fileURLToPath(file) }).catch(() => route.abort());
  });
  await page.goto("http://card.test/tools/card.html", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (failed.length) throw new Error(`The share card could not load ${failed.join(", ")}`);
  await writeFile(new URL("static/img/card.jpg", website), await page.screenshot({ type: "jpeg", quality: 88 }));
  const render = async (svg, size) => {
    await page.setViewportSize({ width: size, height: size });
    const data = (await readFile(svg)).toString("base64");
    await page.setContent(`<body style="margin:0"><img width="${size}" height="${size}" src="data:image/svg+xml;base64,${data}">`);
    await page.evaluate(() => document.images[0].decode());
    return page.screenshot({ omitBackground: true });
  };
  const apps = {
    180: [new URL("apple-touch-icon.png", hub), new URL("img/favicon/apple-touch-icon.png", theme)],
    192: [new URL("icons/icon-192.png", hub), new URL("img/favicon/android-chrome-192x192.png", theme)],
    512: [new URL("icons/icon-512.png", hub), new URL("img/favicon/android-chrome-512x512.png", theme)],
  };
  for (const [size, files] of Object.entries(apps)) {
    const png = await render(new URL("icons/app-icon.svg", hub), Number(size));
    for (const file of files) await writeFile(file, png);
  }
  const favicon = await render(new URL("icons/icon.svg", hub), 32);
  const header = Buffer.from([0, 0, 1, 0, 1, 0, 32, 32, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0]);
  header.writeUInt32LE(favicon.length, 14);
  for (const folder of [hub, theme]) await writeFile(new URL("favicon.ico", folder), Buffer.concat([header, favicon]));
});
