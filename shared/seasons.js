const themeStill = matchMedia("(prefers-reduced-motion: reduce)");

const themeEase = (p) => p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p);

function themeBright(rgb) {
  const [r, g, b] = Array.from(rgb, (v) => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b > .179;
}

const themeSeason = (() => {
  const root = document.documentElement;
  const duration = 4000;
  let transition, progress = 1;
  const still = () => themeStill.matches || document.hidden || root.dataset.motion === "off";
  const daylight = (change) => {
    if (still()) {
      transition?.finish();
      return change();
    }
    if (transition) {
      change();
      transition.reverse();
      return;
    }
    if (!document.querySelector(".globe, .tmap, .plate-map")) return change();
    const colours = getComputedStyle(root);
    const surfaces = ["--floor", "--raised", "--vine", "--understory"];
    const ink = ["--mist", "--muted", "--pandan", "--hornbill", "--kingfisher", "--orchid", "--strong", "--leaf"];
    const keys = [...surfaces, ...ink];
    const palette = () => keys.map((key) => colours.getPropertyValue(key).trim());
    const day = root.dataset.theme === "light";
    const from = palette();
    change();
    const to = palette();
    let start = performance.now(), forward = true, frame, last = -Infinity;
    const reverse = () => {
      forward = !forward;
      progress = 1 - progress;
      last = performance.now();
      start = last - progress * duration;
    };
    const channels = (hex) => hex.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16));
    const steps = keys.map((key, i) => ({ key, a: channels(from[i]), b: channels(to[i]), surface: surfaces.includes(key) }));
    const accent = steps.find(({ key }) => key === "--pandan");
    steps.push({ ...accent, key: "--scene-pandan", surface: true });
    const black = [0, 0, 0], white = [255, 255, 255];
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const finish = () => {
      for (const { key } of steps) root.style.removeProperty(key);
      cancelAnimationFrame(frame);
      progress = 1;
      transition = undefined;
      document.dispatchEvent(new Event("daylightend"));
    };
    const paint = (now) => {
      if (now <= last) return;
      last = now;
      progress = Math.min(1, Math.max(0, (now - start) / duration));
      if (progress === 1 || still()) return finish();
      const p = themeEase(forward ? progress : 1 - progress);
      const bright = themeBright(mix(steps[0].a, steps[0].b, p));
      const contrast = Math.min(1, 3 * (bright === day ? p : 1 - p));
      for (const { key, a, b, surface } of steps) {
        const rgb = surface ? mix(a, b, p) : mix(bright === day ? a : b, bright ? black : white, contrast);
        root.style.setProperty(key, "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join(""));
      }
    };
    const animate = (now) => {
      paint(now);
      if (transition) frame = requestAnimationFrame(animate);
    };
    transition = { reverse, finish };
    animate(start);
  };
  return { fade: daylight, get progress() { return progress; }, bulb: BULB_ICON };
})();
