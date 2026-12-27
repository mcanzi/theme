import { createRequire } from "node:module";

export const website = new URL("../mcanzi.github.io/", import.meta.url);

export async function inBrowser(run, engine = "chromium") {
  const playwright = createRequire(new URL("package.json", website))("playwright");
  const browser = await playwright[engine].launch();
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
}
