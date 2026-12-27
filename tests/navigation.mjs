import assert from "node:assert/strict";
import { inBrowser } from "../browser.mjs";
import { test } from "node:test";
import { scrollingPage, statisticsDeck, contrast, eachDeck, open, themeColours, workshop, tutorials, lectures, refresher, forensics, workshopMaterials } from "./setup.mjs";

test("A bar marks the newest fragment and all text keeps the main colour", () => inBrowser(async (browser) => {
  for (const file of [statisticsDeck, refresher, forensics, workshop]) {
    const page = await open(browser, file);
    for (const light of [false, true]) {
      if (light) await page.keyboard.press("t");
      const theme = await themeColours(page);
      const result = await page.evaluate(async () => {
        const fragment = [...document.querySelectorAll(".slides section.slide .fragment")]
          .find((element) => element.previousElementSibling?.matches("p, li"));
        const earlier = fragment.previousElementSibling;
        const slide = fragment.closest("section.slide");
        const { h, v } = Reveal.getIndices(slide);
        Reveal.slide(h, v, Number(fragment.dataset.fragmentIndex));
        do await frame();
        while ([fragment, earlier].some((element) => element.getAnimations().length));
        const bar = slide.querySelector(".fragment-bar");
        const edge = bar.getBoundingClientRect();
        const beside = (element) => {
          const text = element.getBoundingClientRect();
          return edge.right < text.left && edge.top > text.top && edge.bottom < text.bottom;
        };
        return {
          text: [fragment, earlier].map((element) => getComputedStyle(element).color),
          bar: getComputedStyle(bar).backgroundColor,
          beside: [fragment, earlier].map(beside),
        };
      });
      const label = `${file} ${light ? "light" : "dark"}`;
      assert.deepEqual(result, { text: [theme.mist, theme.mist], bar: theme.hornbill, beside: [true, false] }, label);
      assert.ok(contrast(theme.hornbill, theme.floor) >= 3, label);
    }
    const barEdges = () => page.evaluate(async () => {
      const item = document.querySelector(".slides section.slide li.fragment");
      const block = document.querySelector(".slides section.slide div.fragment:not(:has(.fragment))");
      const bar = async (element) => {
        const slide = element.closest("section.slide");
        const { h, v } = Reveal.getIndices(slide);
        Reveal.slide(h, v, Number(element.dataset.fragmentIndex));
        await frame();
        return slide.querySelector(".fragment-bar").getBoundingClientRect();
      };
      const beside = await bar(item);
      return { item: beside.left, width: beside.width, list: item.parentElement.getBoundingClientRect().left, block: (await bar(block)).left };
    });
    for (const width of [1050, 1120, 1121, 1280]) {
      await page.setViewportSize({ width, height: 700 });
      const edges = await barEdges();
      assert.ok(edges.item + edges.width < edges.list, `${file} ${width}: the bar covers the bullet`);
      assert.ok(Math.min(edges.item, edges.block) >= 2, `${file} ${width}: the bar leaves the screen`);
    }
    const besideHidden = await page.evaluate(async () => {
      let found = 0;
      for (const block of [...document.querySelectorAll(".slides section.slide div.fragment")].filter((block) => block.querySelector("li.fragment"))) {
        const slide = block.closest("section.slide");
        const { h, v } = Reveal.getIndices(slide);
        Reveal.slide(h, v, Number(block.dataset.fragmentIndex));
        await frame();
        const bar = slide.querySelector(".fragment-bar");
        if (getComputedStyle(bar).opacity === "0") continue;
        const edge = bar.getBoundingClientRect();
        found += [...block.querySelectorAll("li.fragment:not(.visible)")].filter((item) => {
          const text = item.getBoundingClientRect();
          return edge.bottom > text.top && edge.top < text.bottom;
        }).length;
      }
      return found;
    });
    assert.equal(besideHidden, 0, file);
    await page.close();
    const print = await open(browser, file, { query: "?print-pdf" });
    assert.equal(await print.locator(".fragment-bar").count(), 0, file);
    await print.close();
  }
}));

test("The bar grows in, slides and resizes to each new fragment, and stands still with reduced motion", () => inBrowser(async (browser) => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const page = await open(browser, refresher, { reducedMotion });
    const result = await page.evaluate(async () => {
      const enter = async (slide, index) => {
        const { h, v } = Reveal.getIndices(slide);
        Reveal.slide(h, v, index);
        await frame();
        const bar = slide.querySelector(".fragment-bar");
        const moving = bar.getAnimations().map((animation) => animation.transitionProperty).sort();
        await Promise.all(bar.getAnimations().map((animation) => animation.finished));
        return { bar, moving };
      };
      const fits = (bar, element) => {
        const edge = bar.getBoundingClientRect();
        const text = element.getBoundingClientRect();
        const inset = 0.4 * parseFloat(getComputedStyle(element).fontSize) * Reveal.getScale();
        return edge.right < text.left && Math.abs(edge.top - text.top - inset / 2) < 1 && Math.abs(edge.height - text.height + inset) < 1;
      };
      const blocks = (slide) => [...slide.querySelectorAll(":scope > :is(p, div).fragment:not(:has(.fragment))")];
      let pair;
      for (const slide of Reveal.getSlides().filter((slide) => blocks(slide).length >= 2)) {
        await enter(slide, -1);
        const [first, second] = blocks(slide);
        if (Math.abs(first.offsetHeight - second.offsetHeight) > 30) {
          pair = { slide, first, second };
          break;
        }
      }
      const list = Reveal.getSlides().find((slide) => slide.querySelector("li.fragment[data-fragment-index='0']"));
      await enter(list, -1);
      const grow = await enter(list, 0);
      const grown = fits(grow.bar, list.querySelector("li.fragment[data-fragment-index='0']")) && getComputedStyle(grow.bar).opacity === "1";
      await enter(pair.slide, Number(pair.first.dataset.fragmentIndex));
      const move = await enter(pair.slide, Number(pair.second.dataset.fragmentIndex));
      const moved = fits(move.bar, pair.second);
      const last = [...pair.slide.querySelectorAll(".fragment")].at(-1);
      Reveal.next();
      await frame();
      Reveal.prev();
      await frame();
      const back = pair.slide.querySelector(".fragment-bar");
      return {
        grow: grow.moving, grown,
        move: move.moving, moved,
        back: back.getAnimations().length, returned: last.classList.contains("current-fragment") && back.getBoundingClientRect().top >= last.getBoundingClientRect().top,
      };
    });
    const still = reducedMotion === "reduce";
    assert.deepEqual(result, {
      grow: still ? [] : ["height", "opacity"], grown: true,
      move: still ? [] : ["height", "translate"], moved: true,
      back: 0, returned: true,
    }, reducedMotion);
    await page.close();
  }
}));

test("The lecture line fills up on opening and on returning to the title, and stands still with reduced motion", () => inBrowser(async (browser) => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const page = await open(browser, "advanced_statistics/docs/08_factor_analysis.html", { reducedMotion });
    const result = await page.evaluate(async () => {
      const line = document.querySelector("#title-slide .quarto-title-authors");
      const fill = () => Number(getComputedStyle(line, "::before").getPropertyValue("--lecture-fill"));
      const filling = () => document.getAnimations().filter((animation) => animation.animationName === "lecture-fill");
      const watch = async () => {
        const animations = filling();
        const seen = animations.length ? [] : [fill()];
        for (const animation of animations) {
          for (const at of [0, 0.3, 0.6]) {
            animation.currentTime = at * animation.effect.getComputedTiming().endTime;
            seen.push(fill());
          }
          animation.finish();
        }
        seen.push(fill());
        return seen;
      };
      const opening = await watch();
      Reveal.next();
      await frame();
      Reveal.slide(0, 0);
      await frame();
      return { opening, returning: await watch() };
    });
    const still = reducedMotion === "reduce";
    for (const seen of Object.values(result)) {
      assert.equal(seen.at(-1), 8, reducedMotion);
      if (still) assert.deepEqual(seen, [8, 8], reducedMotion);
      else assert.ok(seen.length === 4 && seen[0] === 0 && seen[1] > 0 && seen[1] < seen[2] && seen[2] < 8, `${reducedMotion}: ${seen}`);
    }
    await page.close();
  }
}));

test("Every click reveals something", () => inBrowser(async (browser) => {
  await eachDeck(browser, async (page, deck) => {
    const empty = await page.evaluate(() => {
      const title = (element) => element.closest("section.slide").querySelector("h1, h2").textContent;
      const drawing = (frame) => frame.querySelector("svg").innerHTML.replace(/<title.*?<\/title>|id="[^"]*"|url\([^)]*\)/g, "");
      const pauses = [...document.querySelectorAll("div.fragment")].filter((block) => [...block.children].every((child) => child.querySelector(".fragment")));
      const frames = [...document.querySelectorAll(".r-stack > .fragment + .fragment")].filter((frame) => drawing(frame) === drawing(frame.previousElementSibling));
      const steps = [...document.querySelectorAll(".plot-chart .step.fragment")].filter((step) => [...step.closest("section.slide").querySelectorAll(`.fragment[data-fragment-index="${step.dataset.fragmentIndex}"]`)]
        .every((other) => other.matches(".step") && !other.querySelector("[class]")));
      return [...pauses, ...frames, ...steps].map(title);
    });
    assert.deepEqual(empty, [], deck);
  });
}));

test("The terminal cursor blinks until its own pause button stops it", () => inBrowser(async (browser) => {
  const page = await open(browser, workshop, { reducedMotion: "no-preference" });
  const button = page.locator("button.motion-toggle");
  const enter = (index) => page.evaluate((index) => {
    const { h, v } = Reveal.getIndices(document.querySelector(".terminal").closest("section"));
    Reveal.slide(h, v, index);
  }, index);
  const cursors = () => page.evaluate(() => document.getAnimations()
    .filter((animation) => animation.animationName === "caret").map((animation) => {
      const { iterations, duration, delay } = animation.effect.getComputedTiming();
      return {
        iterations,
        blink: [0.25, 0.75, 1000.25, 1000.75].map((cycle) => {
          animation.currentTime = delay + cycle * duration;
          return getComputedStyle(animation.effect.target, "::after").opacity;
        }),
      };
    }));
  const blinking = [{ iterations: Infinity, blink: ["1", "0", "1", "0"] }];
  const still = [{ iterations: Infinity, blink: ["1", "1", "1", "1"] }];
  const check = async (name, pressed, expected) => {
    await page.getByRole("button", { name, pressed }).waitFor();
    assert.deepEqual(await cursors(), expected);
  };

  await page.keyboard.press("w");
  for (const index of [-1, 0, 1, 2, 3]) {
    await enter(index);
    assert.deepEqual(await cursors(), blinking, `click ${index + 1}`);
  }
  await check("Pause cursor", false, blinking);
  await page.keyboard.press("w");
  await check("Pause cursor", true, still);
  await page.reload();
  await page.waitForFunction(() => window.Reveal?.isReady());
  await enter(0);
  await check("Pause cursor", true, still);
  await button.click();
  await check("Pause cursor", false, blinking);
  await page.evaluate(() => Reveal.slide(0, 0));
  await button.waitFor({ state: "hidden" });
  await enter(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button.waitFor({ state: "hidden" });
  assert.deepEqual(await cursors(), []);
  await page.close();
}));

test("Links to other websites open in a new tab and all other links in the same one", () => inBrowser(async (browser) => {
  const pages = [...lectures, ...tutorials, scrollingPage];
  const wrong = [];
  const linked = new Set();
  await eachDeck(browser, async (page, deck) => {
    const links = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((link) => ({
      address: link.getAttribute("href"),
      underlined: getComputedStyle(link).textDecorationLine.includes("underline"),
      leaves: /^https?:$/.test(link.protocol) && link.hostname !== "mcanzi.de",
      target: link.target,
      rel: link.rel,
    })));
    assert.deepEqual(links.filter(link => link.underlined).map(link => link.address), [], deck);
    if (links.some((link) => link.leaves)) linked.add(deck);
    wrong.push(...links.filter(({ leaves, target, rel }) => leaves ? target !== "_blank" || rel !== "noopener" : target)
      .map((link) => `${deck}: ${link.address}`));
  }, { decks: pages });
  assert.deepEqual([...tutorials, scrollingPage, workshopMaterials].filter((page) => !linked.has(page)), []);
  assert.deepEqual(wrong, []);
}));

test("A link to another website leaves the deck on its slide, and a link within the deck opens no tab", () => inBrowser(async (browser) => {
  const page = await open(browser, workshopMaterials);
  const context = page.context();
  await context.route(/^https?:/, (route) => route.fulfill({ contentType: "text/html", body: "" }));
  const show = (link) => link.evaluate((element) => {
    const { h, v } = Reveal.getIndices(element.closest("section.slide"));
    Reveal.slide(h, v, 99);
  });
  const outside = page.locator('.slides a[href^="https://"]').first();
  await show(outside);
  const address = page.url();
  const [tab] = await Promise.all([context.waitForEvent("page", { timeout: 3000 }), outside.click()]);
  await tab.waitForURL(await outside.getAttribute("href"));
  assert.equal(page.url(), address);
  await tab.close();
  const inside = page.locator('.slides a[href^="#"]').first();
  await show(inside);
  const before = page.url();
  await inside.click();
  await page.waitForFunction((url) => location.href !== url, before);
  assert.equal(context.pages().length, 1);
  await page.close();
}));

test("In fullscreen a pinch zooms the slide around the fingers and two fingers move it, never past its edges, and leaving fullscreen resets it", () => inBrowser(async (browser) => {
  const page = await open(browser, statisticsDeck, { viewport: { width: 1440, height: 900 } });
  const seen = await page.evaluate(() => {
    let full = null;
    Object.defineProperty(document, "fullscreenElement", { get: () => full });
    const send = (type, details, kind = Event) => {
      const event = kind === Event ? Object.assign(new Event(type, { cancelable: true, bubbles: true }), details)
        : new kind(type, { cancelable: true, bubbles: true, ...details });
      document.body.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const place = () => {
      const { left, top, width } = document.body.getBoundingClientRect();
      return { left, top, scale: width / innerWidth };
    };
    const pinch = (scale) => ["gesturestart", "gesturechange", "gestureend"].map((type) => send(type, { scale, clientX: 720, clientY: 300 }));
    const wheel = (deltaX, deltaY) => send("wheel", { deltaX, deltaY }, WheelEvent);
    const windowed = { taken: pinch(2), wheel: wheel(10, 10), ...place() };
    full = document.documentElement;
    const near = { taken: pinch(2), ...place() };
    const moved = { taken: wheel(100, 50), ...place() };
    wheel(9000, 9000);
    const corner = place();
    pinch(100);
    const most = place();
    pinch(0.001);
    const least = { wheel: wheel(10, 10), ...place() };
    pinch(3);
    full = null;
    document.dispatchEvent(new Event("fullscreenchange"));
    return { windowed, near, moved, corner, most: most.scale, least, after: place() };
  });
  const whole = { left: 0, top: 0, scale: 1 };
  assert.deepEqual(seen, {
    windowed: { taken: [false, false, false], wheel: false, ...whole },
    near: { taken: [true, true, true], left: -720, top: -300, scale: 2 },
    moved: { taken: true, left: -820, top: -350, scale: 2 },
    corner: { left: -1440, top: -900, scale: 2 },
    most: 4, least: { wheel: false, ...whole }, after: whole,
  });
}));
