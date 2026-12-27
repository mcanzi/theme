import assert from "node:assert/strict";
import { inBrowser } from "../browser.mjs";
import { test } from "node:test";
import { engines, errorsOf, moving, open, phone, scrollingPage } from "./setup.mjs";

const writingState = (page) => page.evaluate(() => ({
  step: Number(document.querySelector(".slide-number").textContent.split(" / ")[0]),
  busy: document.querySelectorAll(".waiting, .writing, .thinking, .unopened, .growing").length,
  hidden: document.querySelectorAll("#cr-chat .upcoming").length,
  shown: [...document.querySelectorAll(".chat-track > :not(.thinking)")].filter((message) => message.getClientRects().length).length,
  unwritten: CSS.highlights.get("unwritten")?.size ?? 0,
  styled: document.querySelectorAll('.chat-track [style]:not([style=""])').length,
  text: document.querySelector(".chat-track").textContent,
}));

const sampleWriting = async (page, duration, selector = ".writing") => {
  await page.waitForFunction((selector) => document.querySelector(selector), selector, { timeout: 60000 });
  return page.evaluate(async ([duration, selector]) => {
    const message = document.querySelector(selector);
    const samples = [];
    const begin = performance.now();
    while (message.matches(".writing") && performance.now() - begin < duration) {
      await frame();
      const [range] = CSS.highlights.get("unwritten");
      if (!range) break;
      samples.push({
        at: performance.now() - begin, typing: message.matches(".typing"),
        rest: range.collapsed
          ? [...message.querySelectorAll(".unopened")].filter((box) => !box.parentElement.closest(".unopened"))
            .reduce((length, box) => length + box.textContent.trim().length, 0)
          : range.toString().trim().length,
        stuck: !range.collapsed && range.startContainer.nodeType === Node.TEXT_NODE && range.startOffset === range.startContainer.length,
        height: message.offsetHeight, scrolled: document.querySelector(".chat-track").scrollTop,
        early: [...message.querySelectorAll(":is(td, th).unopened")].filter((cell) => getComputedStyle(cell).color !== "rgba(0, 0, 0, 0)").length,
        cells: [...message.querySelectorAll("tr")].filter((row) => getComputedStyle(row).visibility === "visible" && row.getClientRects().length).length,
        widths: [...message.querySelectorAll("th")].map((cell) => cell.offsetWidth).join(), space: message.offsetHeight + parseFloat(getComputedStyle(message).marginBottom),
      });
    }
    return { id: message.id, samples };
  }, [duration, selector]);
};

for (const engine of engines) {
  test(`The scrolling page types, thinks and writes one message after the other, also around a plot, in ${engine}`, () => inBrowser(async (browser) => {
    const page = await open(browser, scrollingPage, { reducedMotion: "no-preference" });
    const errors = errorsOf(page);
    const idle = () => page.waitForFunction(() => !document.querySelector(".waiting, .writing, .thinking"));
    const goTo = (step) => page.evaluate(async (step) => {
      while (document.documentElement.style.scrollSnapType) await frame();
      while (!document.querySelector(".slide-number").textContent.startsWith(`${step} `)) {
        document.querySelectorAll(".new-trigger")[step - 1].scrollIntoView();
        await frame();
      }
    }, step);
    const steadily = ({ samples }) => {
      const rises = (key, sign) => samples.every((sample, i) => !i || sign * (sample[key] - samples[i - 1][key]) >= 0);
      assert.ok(rises("rest", -1) && rises("height", 1));
      assert.ok(samples.every(({ space, stuck, early }) => !stuck && !early && Math.abs(space - samples[0].space) <= 1));
    };
    assert.equal(await page.evaluate(async () => {
      const box = document.createElement("div");
      box.innerHTML = '<p>output/curves.csv</p><svg viewBox="0 0 100 20" role="img"><title>Two curves</title><text x="0" y="15">quiet</text></svg>';
      document.querySelector(".chat-track").append(box);
      await themeWrite(box);
      box.remove();
      return CSS.highlights.get("unwritten").size;
    }), 0, "text inside an SVG stops the writing");
    assert.equal(await page.evaluate(async () => {
      const box = document.createElement("div");
      box.innerHTML = "<ul><li>first<ul><li>second</li></ul>third</li></ul>";
      document.querySelector(".chat-track").append(box);
      const inner = box.querySelector("li li");
      const third = box.querySelector("li").lastChild;
      let done = false;
      let early = 0;
      const writing = themeWrite(box).then(() => { done = true; });
      while (!done) {
        await frame();
        const [range] = CSS.highlights.get("unwritten");
        if (inner.matches(".unopened") && !range?.intersectsNode(third)) early++;
      }
      await writing;
      box.remove();
      return early;
    }), 0, "text after a nested list waits for the list");
    const start = await writingState(page);
    assert.ok(start.hidden > 0);

    await page.keyboard.press("ArrowRight");
    await page.locator(".typing").waitFor({ state: "attached" });
    const [typed, continued] = await Promise.all([
      sampleWriting(page, 3000),
      page.evaluate(() => new Promise((resolve, reject) => {
        const message = document.querySelector(".typing");
        const timer = setTimeout(() => reject(new Error("Closeread did not report the step again")), 4000);
        document.querySelector(".new-trigger").addEventListener("closeread-step", async () => {
          clearTimeout(timer);
          await frame();
          await frame();
          resolve(message.matches(".typing"));
        }, { once: true });
        dispatchEvent(new Event("resize"));
      })),
    ]);
    assert.ok(continued, "the step reported again after a resize cuts the typing off");
    steadily(typed);
    assert.ok(typed.samples.every(({ typing }) => typing));
    const strokes = typed.samples.filter(({ rest }, i) => i && rest < typed.samples[i - 1].rest).map(({ at }) => at);
    const gaps = strokes.slice(1).map((at, i) => at - strokes[i]);
    assert.ok(gaps.length > 10 && Math.max(...gaps) > 2 * Math.min(...gaps));

    await page.keyboard.press("ArrowRight");
    await idle();
    const skipped = await writingState(page);
    assert.deepEqual([skipped.step, skipped.busy, skipped.unwritten, skipped.styled], [1, 0, 0, start.styled]);
    assert.equal(skipped.text, start.text);

    await page.keyboard.press("ArrowRight");
    const line = page.locator(".thinking");
    await line.waitFor();
    assert.match(await line.textContent(), /^.\ufe0e?\w+…/u);
    assert.equal(await line.evaluate((element) => {
      const next = document.querySelector(".waiting");
      return element.getAttribute("aria-hidden") === "true" && getComputedStyle(next).visibility === "hidden" &&
        Math.abs(element.getBoundingClientRect().top - next.getBoundingClientRect().top) < 2;
    }), true);
    const counts = [];
    for (let read = 0; read < 3; read++) {
      counts.push(await line.locator(".clock").textContent());
      await page.waitForTimeout(200);
    }
    const tokens = (clock) => parseFloat(clock.split("\u2193 ")[1]) * (clock.includes("k tokens") ? 1000 : 1);
    assert.ok(counts.every((clock) => /^\((\d+m )?\d+s · \u2193 \d+(\.\d)?k? tokens\)$/u.test(clock)), counts.join(" | "));
    assert.ok(tokens(counts[2]) > tokens(counts[0]), counts.join(" | "));
    await page.keyboard.press("ArrowRight");
    await idle();
    await page.keyboard.press("ArrowRight");
    const streamed = await sampleWriting(page, 20000);
    steadily(streamed);
    assert.equal(streamed.samples.at(-1).rest, 0);
    await idle();

    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(() => document.querySelector(".slide-number").textContent.startsWith("2 "));
    const back = await writingState(page);
    assert.equal(back.busy, 0);
    assert.ok(back.shown > skipped.shown);

    const table = await page.evaluate(() => 1 + [...document.querySelectorAll(".new-trigger")].findIndex((step) =>
      step.dataset.highlight.split(",").some((id) => document.getElementById(id).closest(".chat-track > *").querySelector("table"))));
    await goTo(table - 1);
    await page.keyboard.press("ArrowRight");
    await idle();
    await goTo(table);
    const recorded = await sampleWriting(page, 12000, ".writing:has(table)");
    steadily(recorded);
    const opened = recorded.samples.filter(({ widths }) => !widths.startsWith("0"));
    assert.ok(opened[0].cells < opened.at(-1).cells);
    assert.equal(new Set(opened.map(({ widths }) => widths)).size, 1);
    assert.equal(new Set(opened.map(({ scrolled }) => Math.round(scrolled))).size, 1);
    await idle();

    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => scrollY === 0);
    for (let press = 0; press < 5; press++) await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.querySelector(".slide-number").textContent.startsWith("5 ") && !document.documentElement.style.scrollSnapType);

    await page.keyboard.press("w");
    const everything = await page.locator(".chat-track > *").count();
    assert.equal((await writingState(page)).shown, everything);
    await page.reload();
    const pause = page.getByRole("button", { name: "Pause typing", pressed: true });
    await pause.waitFor();
    assert.equal((await writingState(page)).shown, everything);
    await pause.click();
    assert.ok((await writingState(page)).shown < everything);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("button.motion-toggle").waitFor({ state: "hidden" });
    assert.equal((await writingState(page)).shown, everything);
    assert.deepEqual(errors, []);
    await page.close();
  }, engine));
}

test("The scrolling page opens with the title slide of the decks", () => inBrowser(async (browser) => {
  const look = async (file) => {
    const page = await open(browser, file);
    const seen = await page.evaluate(() => {
      const slide = document.getElementById("title-slide");
      const box = slide.getBoundingClientRect();
      const ratio = box.width / slide.offsetWidth;
      const parts = [".title", ".subtitle", ".quarto-title-authors", ".quarto-title-author-name"].map((name) => {
        const part = slide.querySelector(name);
        const { fontFamily, fontSize, fontWeight, color, margin } = getComputedStyle(part);
        return [name, fontFamily, fontSize, fontWeight, color, margin, Math.round(part.getBoundingClientRect().left)];
      });
      const [code, label, lecture] = [[slide, "::after"], [slide, "::before"], [slide.querySelector(".quarto-title-authors"), "::before"]]
        .map(([element, pseudo]) => getComputedStyle(element, pseudo));
      return {
        parts, ratio: ratio.toFixed(2), right: Math.round(box.right), middle: Math.round(box.top + box.height / 2),
        code: [code.width, code.height, code.right], label: [label.content, label.color, label.fontSize], lecture: [lecture.backgroundSize, lecture.fontSize],
        contours: ["opacity", "height"].map((property) => getComputedStyle(document.body, "::before")[property]),
      };
    });
    await page.close();
    return seen;
  };
  assert.deepEqual(await look(scrollingPage), await look("lrca/docs/03_workshop_materials.html"));
  const narrow = await open(browser, scrollingPage, { viewport: { width: 667, height: 375 } });
  const title = await narrow.locator("#title-slide").boundingBox();
  assert.ok(title.y > 0 && title.y + title.height < 375, JSON.stringify(title));
  const turned = await open(browser, scrollingPage, { viewport: phone.viewport, reducedMotion: "no-preference" }), button = turned.getByRole("button", { name: "Pause typing" });
  await button.waitFor();
  await turned.setViewportSize(moving.viewport);
  await button.waitFor();
}));

test("A highlight gives its code and links the dark text, and sweeps in only without reduced motion", () => inBrowser(async (browser) => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const page = await open(browser, scrollingPage, { reducedMotion });
    const seen = await page.evaluate(() => {
      const phrases = [...document.querySelectorAll(".chat-track span[id]:has(code)")];
      for (const phrase of phrases) {
        phrase.append(document.createElement("a"));
        phrase.classList.add("hl");
        phrase.closest(".chat-track > *").classList.add("in-focus");
      }
      const durations = phrases.map((phrase) => getComputedStyle(phrase).transitionDuration);
      for (const animation of document.getAnimations()) if (animation.transitionProperty) animation.finish();
      const wanted = getComputedStyle(document.documentElement).getPropertyValue("--on-accent").trim();
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = wanted;
      const dark = getComputedStyle(probe).color;
      const wrong = phrases.flatMap((phrase) => [...phrase.querySelectorAll("code, a")]).filter((part) => getComputedStyle(part).color !== dark);
      return { phrases: phrases.length, wrong: wrong.map((part) => part.outerHTML), still: durations.every((duration) => /^0s(, 0s)*$/.test(duration)) };
    });
    assert.ok(seen.phrases > 0);
    assert.deepEqual(seen.wrong, [], reducedMotion);
    assert.equal(seen.still, reducedMotion === "reduce", reducedMotion);
    await page.close();
  }
}));

test("The last screen of the scrolling page writes its thanks on the right arrow", () => inBrowser(async (browser) => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const page = await open(browser, scrollingPage, { reducedMotion });
    await page.evaluate(() => [...document.querySelectorAll(".ending")].at(-1).scrollIntoView());
    const seen = () => page.evaluate(() => {
      const note = [...document.querySelectorAll(".ending")].at(-1).querySelector(".title-note");
      const letters = [...note.querySelectorAll(".letter")];
      return {
        written: letters.filter((letter) => getComputedStyle(letter).opacity === "1").length,
        letters: letters.length,
        said: note.querySelector(".spoken").textContent,
        top: Math.round([...document.querySelectorAll(".ending")].at(-1).getBoundingClientRect().top),
      };
    });
    const before = await seen();
    assert.deepEqual([before.written, before.said], [0, "Thank you!"], reducedMotion);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(300);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(2500);
    const after = await seen();
    assert.equal(after.written, after.letters, reducedMotion);
    assert.equal(after.top, 0, reducedMotion);
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(1800);
    assert.equal((await seen()).written, 0, reducedMotion);
    await page.close();
  }
}));

test("The conversation looks like an agent's terminal: monospaced, prompts after >, replies and tool calls after a square, tool output after a corner, and no empty input line", () => inBrowser(async (browser) => {
  const page = await open(browser, scrollingPage);
  const look = await page.evaluate(() => {
    const mark = (element, selector = "::before") => getComputedStyle(element, selector).content.replace(/"/g, "").replace("\ufe0e", "");
    const track = document.querySelector(".chat-track");
    const messages = [...track.querySelectorAll(":scope > :is(.prompt, .reply, .tool, .hook)")];
    return {
      font: getComputedStyle(track).fontFamily,
      marks: [...new Set(messages.map((message) => `${message.classList[0]} ${mark(message)}`))].sort(),
      calls: [...track.querySelectorAll(".tool")].map((tool) => /^\w+\(.+\)$/s.test(tool.querySelector(":scope > .call").textContent.trim())),
      results: [...track.querySelectorAll(".result")].map((result) => mark(result)),
      framed: [...track.querySelectorAll(".result :is(pre, div.sourceCode)")].filter((block) => {
        const style = getComputedStyle(block);
        return style.backgroundColor !== "rgba(0, 0, 0, 0)" || style.borderLeftWidth !== "0px" || style.borderTopWidth !== "0px";
      }).length,
      inputs: track.querySelectorAll(".input").length,
      speakers: [...track.querySelectorAll(".speaker")].map((speaker) => speaker.closest(".chat-track > *").classList[0]),
    };
  });
  assert.match(look.font, /^"?Fira Mono/);
  assert.deepEqual(look.marks, ["hook \u2514", "prompt >", "reply \u25a0", "tool \u25a0"]);
  assert.ok(look.calls.length > 5 && look.calls.every(Boolean), JSON.stringify(look.calls));
  assert.ok(look.results.length > 3 && look.results.every((mark) => mark === "\u2514"));
  assert.equal(look.framed, 0, "tool output has no panel");
  assert.equal(look.inputs, 0, "no empty input line waits for the next prompt");
  assert.ok(look.speakers.every((kind) => kind === "hook"));
}));
