import assert from "node:assert/strict";
import { inBrowser } from "../browser.mjs";
import { contours } from "../contours.mjs";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast, eachDeck, engines, faded, introduction, open, settle, themeColours, workshop } from "./setup.mjs";

test("The four clusters and five speech materials use the theme colours", () => {
  for (const [file, count] of [["advanced_statistics/docs/10_cluster_analysis", 4], ["statistics/docs/tutorials/04_linear_models", 5]]) {
    const html = readFileSync(new URL("../../" + file + ".html", import.meta.url), "utf8");
    const plots = html.match(/<svg\b[^>]*>[^]*?<\/svg>/g);
    const groups = plots.map((svg) => new Set(svg.match(/var\(--(?:series-\d|strong)\)/g)));
    assert.ok(groups.some((colours) => colours.size === count), file);
  }
});

test("The diagrams and token bars use the same palette as plots", () => inBrowser(async (browser) => {
  const page = await open(browser, workshop);
  await page.evaluate(() => {
    const { h, v } = Reveal.getIndices(document.querySelector(".token-chart").closest("section"));
    Reveal.slide(h, v);
  });
  await faded(page);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, theme);
    const colours = Object.values(await themeColours(page, ["series-1", "series-2", "series-3", "series-4"]));
    const { bars, nodes, labels } = await page.evaluate(() => {
      const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const paint = (node) => {
        pen.fillStyle = getComputedStyle(node).fill;
        pen.fillRect(0, 0, 1, 1);
        return "rgb(" + pen.getImageData(0, 0, 1, 1).data.slice(0, 3).join(", ") + ")";
      };
      return {
        bars: ["history", "new", "output"].map((part) => paint(document.querySelector(".token-chart .part-" + part))),
        nodes: [...new Set([...document.querySelectorAll(".diagram-chart .node:not(.mist) rect")].map((node) => getComputedStyle(node).stroke))],
        labels: [...document.querySelectorAll(".diagram-chart :is(.node-label, .zone-label)")].map((label) => [paint(label), paint(label.matches(".zone-label") ? label.parentNode.querySelector(".zone." + label.classList[1]) : label.previousElementSibling)])
      };
    });
    assert.equal(new Set(bars).size, 3);
    assert.ok(nodes.length >= 2 && [...bars, ...nodes].every((c) => colours.includes(c)), [theme, bars, nodes].join());
    for (const [ink, paper] of labels) assert.ok(contrast(ink, paper) >= 4.5, [theme, ink, paper].join());
  }
}));

test("The text of every diagram on a slide is as large as body text, the labels of its links as large as fine text, its notes as large as small text, and each zone ends close to what it holds", () => inBrowser(async (browser) => {
  const deck = await open(browser, workshop);
  let charts = await deck.evaluate(async () => {
    const body = getComputedStyle(document.querySelector(".reveal .slides p")).fontSize;
    const root = getComputedStyle(document.documentElement);
    const small = Math.round(parseFloat(root.getPropertyValue("--size-small")) * parseFloat(root.getPropertyValue("--text-size"))) + "px";
    const fine = Math.round(parseFloat(root.getPropertyValue("--size-fine")) * parseFloat(root.getPropertyValue("--text-size"))) + "px";
    const measured = [];
    for (const svg of document.querySelectorAll(".diagram-chart svg")) {
      const { h, v } = Reveal.getIndices(svg.closest("section"));
      Reveal.slide(h, v);
      await frame();
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width / Reveal.getScale();
      const sizes = [...svg.querySelectorAll("text")].filter((text) => Math.round(parseFloat(getComputedStyle(text).fontSize) * scale) + "px"
        !== (text.matches(".fine-text") ? fine : text.matches(".small-text") ? small : body)).map((text) => text.textContent);
      const smallText = svg.querySelectorAll(".chip-label:not(.fine-text), .diagram-note:not(.small-text)").length;
      const held = [...svg.querySelectorAll(".node rect, .chip rect, .diagram-note")].map((part) => part.getBBox());
      const labels = [...svg.querySelectorAll(".zone-label")].map((label) => label.getBBox().width);
      const zones = [...svg.querySelectorAll("rect.zone")].map((zone) => zone.getBBox());
      const overflowing = [...svg.querySelectorAll(".zone-label")].filter((label, i) => {
        const box = label.getBBox();
        return box.x + box.width > zones[i].x + zones[i].width - 10;
      }).map((label) => label.textContent);
      const loose = held.length === 0 ? [] : [...svg.querySelectorAll("rect.zone")].map((zone, i) => {
        const box = zone.getBBox();
        const inside = held.filter((part) => part.x >= box.x && part.x + part.width <= box.x + box.width);
        const left = Math.min(...inside.map((part) => part.x)) - box.x;
        const right = box.x + box.width - Math.max(...inside.map((part) => part.x + part.width));
        return left > 40 || (right > 40 && box.width > labels[i] + 44);
      });
      measured.push({ title: svg.closest("section").querySelector("h2").textContent, sizes, smallText, loose, overflowing });
    }
    const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
    return { measured, repeated: ids.filter((id, i) => ids.indexOf(id) !== i) };
  });
  assert.deepEqual(charts.repeated, []);
  charts = charts.measured;
  assert.ok(charts.length > 5);
  for (const chart of charts) {
    assert.deepEqual(chart.sizes, [], chart.title);
    assert.equal(chart.smallText, 0, chart.title);
    assert.ok(chart.loose.every((loose) => !loose), chart.title);
    assert.deepEqual(chart.overflowing, [], chart.title);
  }
}));

test("The marks of an animated graph enter with their step and follow the mode", () => inBrowser(async (browser) => {
  const animated = new Set();
  await eachDeck(browser, async (page, deck) => {
    animated.add(deck.split("/")[0]);
    const state = () => page.evaluate(() => [...Reveal.getCurrentSlide().querySelectorAll(".plot-chart .step")].map((step) => ({
      index: Number(step.dataset.fragmentIndex ?? -1),
      shown: [...step.querySelectorAll(".pop, .grow-x, .grow-y, .fade, .draw, .move")].filter((mark) => {
        const style = getComputedStyle(mark);
        return !mark.matches(".move") || ["--dx", "--dy"].some((name) => parseFloat(style.getPropertyValue(name)) !== 0);
      }).map(isShown),
    })));
    const graphs = await page.evaluate(() => Reveal.getSlides().filter((slide) => slide.querySelector(".plot-chart .step")).map((slide) => {
      const steps = [...slide.querySelectorAll(".plot-chart .step.fragment")].map((step) => Number(step.dataset.fragmentIndex));
      return { ...Reveal.getIndices(slide), last: Math.max(-1, ...steps) };
    }));
    assert.ok(graphs.length, deck);
    for (const { h, v, last } of graphs) {
      for (const current of [-1, ...Array(last + 1).keys(), last - 1].filter((index) => index >= -1)) {
        await page.evaluate(([x, y, index]) => Reveal.slide(x, y, index), [h, v, current]);
        await settle(page);
        const steps = await state();
        assert.ok(steps.some(({ shown }) => shown.length > 0), `${deck} slide ${h}/${v}`);
        for (const { index, shown } of steps) {
          assert.ok(shown.every((value) => value === (index <= current)), `${deck} slide ${h}/${v} step ${index} at ${current}`);
        }
      }
    }
    const colour = () => page.evaluate(() => {
      const paints = [...document.querySelectorAll(".plot-chart .step :is(line, polyline, circle, rect)")]
        .map((mark) => getComputedStyle(mark)).map(({ fill, stroke }) => [fill, stroke]);
      return paints.find((paint) => paint.some((value) => value !== "none")).join();
    });
    const dark = await colour();
    await page.keyboard.press("t");
    await faded(page);
    assert.notEqual(await colour(), dark, deck);
  }, { reducedMotion: "no-preference", wanted: (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8").includes('class="step') });
  assert.ok(animated.has("statistics") && animated.has("lrca"));
}));

test("The opening step of a graph waits for its slide", () => inBrowser((browser) => eachDeck(browser, async (page, deck) => {
  const early = await page.evaluate(() => {
    const slides = Reveal.getSlides();
    const go = (slide) => { const { h, v } = Reveal.getIndices(slide); Reveal.slide(h, v); };
    return slides.flatMap((slide, i) => {
      const marks = [...slide.querySelectorAll(".svg-chart .step:not(.fragment) :is(.pop, .grow-x, .grow-y, .fade, .draw)")];
      if (!marks.length) return [];
      go(slides[i - 1]);
      const before = marks.some(isShown);
      go(slide);
      return before || !marks.every(isShown) ? [slide.querySelector("h2").textContent] : [];
    });
  });
  assert.deepEqual(early, [], deck);
})));

test("A diagram sends its pulses and glows on the opening step and stands still with reduced motion", () => inBrowser(async (browser) => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const page = await open(browser, workshop, { reducedMotion });
    const { before, after, filter } = await page.evaluate(() => {
      const [pulse, glow] = ["pulse", "glow"].map((part) => document.querySelector(`.diagram-chart .step:not(.fragment) .${part}`));
      const names = () => [pulse, glow].map((part) => getComputedStyle(part).animationName);
      const before = names();
      const { h, v } = Reveal.getIndices(pulse.closest("section"));
      Reveal.slide(h, v, -1);
      return { before, after: names(), filter: document.querySelector(glow.getAttribute("filter").slice(4, -1))?.localName };
    });
    assert.deepEqual(before, ["none", "none"], reducedMotion);
    assert.deepEqual(after, reducedMotion === "reduce" ? ["none", "none"] : ["diagram-travel", "diagram-glow"], reducedMotion);
    assert.equal(filter, "filter");
    await page.close();
  }
}));

for (const engine of engines) {
  test(`Every label of a diagram sits in the middle of its box, beside its link, inside one zone and clear of the nodes and the labels shown with it in ${engine}`, () => inBrowser(async (browser) => {
    for (const file of [workshop]) {
      const page = await open(browser, file);
      const labels = await page.evaluate(async () => {
        const measured = [];
        for (const chart of document.querySelectorAll(".diagram-chart:has(.node)")) {
          const slide = chart.closest(".reveal section");
          if (slide) {
            const { h, v } = Reveal.getIndices(slide);
            Reveal.slide(h, v);
          }
          await frame();
          await document.fonts.ready;
          const [zones, nodes] = [".zone", ".node rect"].map((name) => [...chart.querySelectorAll(name)].map((box) => box.getBBox()));
          for (const part of chart.querySelectorAll(".node, .chip")) {
            const [box, text] = ["rect", "text"].map((name) => part.querySelector(name).getBBox());
            const [left, top] = [text.x - box.x, text.y - box.y];
            const inside = zones.some((zone) => box.x >= zone.x + 10 && box.x + box.width <= zone.x + zone.width - 10);
            const apart = (other, gap) => box.x >= other.x + other.width + gap || box.x + box.width + gap <= other.x
              || box.y >= other.y + other.height + gap || box.y + box.height + gap <= other.y;
            const shown = [...part.closest(".step").querySelectorAll(".chip rect")].filter((rect) => !part.contains(rect));
            const clear = part.matches(".node") || (nodes.every((node) => apart(node, 8)) && shown.every((rect) => apart(rect.getBBox(), 8)));
            let wire = null;
            if (part.matches(".chip")) {
              const path = part.closest(".link").querySelector(".wire");
              const length = path.getTotalLength();
              wire = Math.min(...Array.from({ length: 201 }, (_, i) => {
                const { x, y } = path.getPointAtLength(length * i / 200);
                return Math.hypot(Math.max(0, box.x - x, x - box.x - box.width), Math.max(0, box.y - y, y - box.y - box.height));
              }));
            }
            measured.push({ label: part.textContent, inside, clear, wire, left, top, right: box.width - text.width - left, bottom: box.height - text.height - top });
          }
        }
        return measured;
      });
      assert.ok(labels.length, file);
      const off = labels.filter(({ inside, clear, wire, left, top, right, bottom }) => !inside || !clear || Math.min(left, top, right, bottom) < 2.5
        || Math.abs(left - right) > 1 || Math.abs(top - bottom) > 1 || (wire !== null && (wire < 8 || wire > 16)));
      assert.deepEqual(off, [], file);
      await page.close();
    }
  }, engine));
}

test("A transient layer gives way to the next step and returns on going back", () => inBrowser(async (browser) => {
  const page = await open(browser, introduction);
  const visible = (click) => page.evaluate((index) => {
    const chart = document.getElementById("index-picks-title").closest(".plot-chart");
    const { h, v } = Reveal.getIndices(chart.closest("section.slide"));
    Reveal.slide(h, v, index);
    return [1, 2, 3, 4].filter((step) => [...chart.querySelectorAll(`.step-${step}`)].every((layer) => getComputedStyle(layer).opacity === "1"
      && [...layer.querySelectorAll(".pop, .fade")].every(isShown)));
  }, click);
  for (const click of [-1, 0, 1, 2, 1, 0, -1]) assert.deepEqual(await visible(click), [click + 2], `click ${click}`);
  await page.close();
}));

test("Points that move wait at their old place and end at the new one", () => inBrowser(async (browser) => {
  const page = await open(browser, "statistics/docs/10_mixed_models.html", { reducedMotion: "no-preference" });
  const places = async (click) => {
    await page.evaluate((index) => {
      const { h, v } = Reveal.getIndices(document.querySelector(".plot-chart:has(.move)").closest("section.slide"));
      Reveal.slide(h, v, index);
    }, click);
    await settle(page);
    return page.evaluate(() => {
      const chart = document.querySelector(".plot-chart:has(.move)");
      const centre = (mark) => { const box = mark.getBoundingClientRect(); return box.x + box.width / 2; };
      const own = [...chart.querySelectorAll("polygon")].map(centre);
      const moving = [...chart.querySelectorAll(".move")];
      return { own, moving: moving.map(centre), visible: moving.every((mark) => mark.checkVisibility({ opacityProperty: true, visibilityProperty: true })) };
    });
  };
  const before = await places(-1);
  assert.equal(before.own.length, 20);
  assert.equal(before.moving.length, 20);
  assert.ok(before.visible);
  before.moving.forEach((x, i) => assert.ok(Math.abs(x - before.own[i]) < 0.2, `point ${i} starts ${x - before.own[i]} away`));
  const after = await places(0);
  assert.ok(after.moving.some((x, i) => Math.abs(x - after.own[i]) > 5));
  const back = await places(-1);
  back.moving.forEach((x, i) => assert.ok(Math.abs(x - before.moving[i]) < 0.2));
  await page.close();
}));

test("Contours of a cone are one closed loop for each level", () => {
  const size = 41, data = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) data[j * size + i] = Math.max(5, 100 - 5 * Math.hypot(i - 20, j - 20));
  const paths = contours(data, size, size, 1, { interval: 10, classify: () => "line" }, 4).get("line");
  assert.equal(paths.length, 9);
  for (const d of paths) {
    const steps = d.slice(d.indexOf("l") + 1).match(/-?\d*\.?\d+/g).map(Number);
    assert.ok(steps.length >= 16, `a level has only ${steps.length / 2} steps`);
    const [dx, dy] = steps.reduce(([x, y], v, n) => (n % 2 ? [x, y + v] : [x + v, y]), [0, 0]);
    assert.ok(Math.hypot(dx, dy) < 1, `a level is not closed: it ends ${Math.hypot(dx, dy).toFixed(1)} from its start`);
  }
});
