import { inflateSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const ZOOM = 12;
const TILE = 256;
const TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const BAND = [2560, 352];
const CARD = [1000, 500];
const CASES = [[], [[3, 2]], [[1, 2]], [[3, 1]], [[0, 1]], [[0, 1], [3, 2]], [[0, 2]], [[0, 3]],
  [[0, 3]], [[0, 2]], [[0, 3], [1, 2]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 2]], []];
const STROKES = {
  line: { opacity: 0.3, width: 1.2 },
  index: { opacity: 0.34, width: 2 },
  hair: { opacity: 0.3, width: 1 },
  glacier: { opacity: 0.34, width: 1.65 },
  rock: { opacity: 0.18, width: 1.05 },
  card: { opacity: 0.2, width: 1 },
};

const indexed = (every) => (level) => (level % every === 0 ? "index" : "line");

const VARIANTS = [
  { name: "santis", card: true, focus: [47.2493, 9.3434], sigma: 2.2, scale: 2, interval: 40, classify: indexed(5) },
  { name: "santis-hair", focus: [47.2493, 9.3434], sigma: 2.2, scale: 2, interval: 50, classify: () => "hair" },
  {
    name: "aletsch", focus: [46.5, 8.05], sigma: 2.5, scale: 1.6, interval: 50,
    classify: (level, height, slope) => (height > 2300 && slope < 22 ? "glacier" : "rock"),
  },
  { name: "hegau", focus: [47.7657, 8.8187], sigma: 1.6, scale: 2.4, interval: 10, classify: indexed(5) },
];

function pixel(lat, lon) {
  const n = 2 ** ZOOM * TILE, phi = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * n];
}

function decodePng(bytes) {
  if (bytes.readUInt32BE(0) !== 0x89504e47) throw new Error("Elevation tile is not a PNG");
  let width = 0, height = 0;
  const data = [];
  for (let at = 8; at < bytes.length;) {
    const size = bytes.readUInt32BE(at), type = bytes.toString("ascii", at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + size);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 2 || body[12] !== 0) throw new Error("Elevation tile is not 8-bit RGB");
    }
    if (type === "IDAT") data.push(body);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(data)), stride = width * 3, out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const left = x >= 3 ? out[y * stride + x - 3] : 0, up = y ? out[(y - 1) * stride + x] : 0;
      const corner = x >= 3 && y ? out[(y - 1) * stride + x - 3] : 0;
      let value = row[x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner, pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - corner);
        value += pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      }
      out[y * stride + x] = value & 255;
    }
  }
  return { width, height, rgb: out };
}

async function fetchTile(x, y) {
  const response = await fetch(`${TILES}/${ZOOM}/${x}/${y}.png`);
  if (!response.ok) throw new Error(`Elevation tile ${x}/${y}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 1_000_000) throw new Error(`Elevation tile ${x}/${y} is larger than 1 MB`);
  return decodePng(bytes);
}

async function elevation(x0, y0, width, height) {
  const out = new Float32Array(width * height);
  const jobs = [];
  for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + height - 1) / TILE); ty++) {
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + width - 1) / TILE); tx++) {
      jobs.push(fetchTile(tx, ty).then(({ rgb }) => {
        for (let py = 0; py < TILE; py++) {
          const y = ty * TILE + py - y0;
          if (y < 0 || y >= height) continue;
          for (let px = 0; px < TILE; px++) {
            const x = tx * TILE + px - x0;
            if (x < 0 || x >= width) continue;
            const i = (py * TILE + px) * 3;
            out[y * width + x] = rgb[i] * 256 + rgb[i + 1] + rgb[i + 2] / 256 - 32768;
          }
        }
      }));
    }
  }
  await Promise.all(jobs);
  return out;
}

function gaussian(src, width, height, sigma) {
  const radius = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)));
  const total = kernel.reduce((a, b) => a + b, 0);
  const pass = (from, step, count, along) => {
    const out = new Float32Array(from.length);
    for (let i = 0; i < from.length; i++) {
      const at = along(i);
      let s = 0;
      for (let k = -radius; k <= radius; k++) s += kernel[k + radius] * from[i + Math.min(count - 1 - at, Math.max(-at, k)) * step];
      out[i] = s / total;
    }
    return out;
  };
  return pass(pass(src, 1, width, (i) => i % width), width, height, (i) => Math.floor(i / width));
}

function chain(segments) {
  const ends = new Map();
  segments.forEach(([a, b], s) => {
    for (const e of [a, b]) {
      if (!ends.has(e)) ends.set(e, []);
      ends.get(e).push(s);
    }
  });
  const used = new Uint8Array(segments.length);
  const walk = (start, line) => {
    for (let end = start; ;) {
      const next = ends.get(end).find((s) => !used[s]);
      if (next === undefined) return;
      used[next] = 1;
      const [a, b] = segments[next];
      end = a === end ? b : a;
      line.push(end);
    }
  };
  const lines = [];
  for (let s = 0; s < segments.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const forward = [...segments[s]], backward = [];
    walk(segments[s][1], forward);
    walk(segments[s][0], backward);
    lines.push([...backward.reverse(), ...forward]);
  }
  return lines;
}

function runs(steps, shortest) {
  const found = [];
  steps.forEach((cls, n) => {
    const last = found[found.length - 1];
    if (last && last.cls === cls) last.end = n + 1;
    else found.push({ cls, start: n, end: n + 1 });
  });
  const merged = [];
  for (const run of found) {
    const last = merged[merged.length - 1];
    if (last && (run.end - run.start < shortest || last.cls === run.cls)) last.end = run.end;
    else merged.push({ ...run });
  }
  if (merged.length > 1 && merged[0].end - merged[0].start < shortest) {
    merged[1].start = 0;
    merged.shift();
  }
  return merged;
}

function simplify(points, tolerance) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    const [ax, ay] = points[first], [bx, by] = points[last];
    const length = Math.hypot(bx - ax, by - ay);
    let far = 0, index = -1;
    for (let i = first + 1; i < last; i++) {
      const [px, py] = points[i];
      const distance = length ? Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length : Math.hypot(px - ax, py - ay);
      if (distance > far) [far, index] = [distance, i];
    }
    if (far > tolerance) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function number(value) {
  return String(Math.round(value * 10) / 10).replace(/^(-?)0\./, "$1.");
}

function path(points) {
  const rounded = points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  let d = `M${number(rounded[0][0])} ${number(rounded[0][1])}l`;
  for (let i = 1; i < rounded.length; i++) {
    const dx = number(rounded[i][0] - rounded[i - 1][0]), dy = number(rounded[i][1] - rounded[i - 1][1]);
    d += `${i > 1 && !dx.startsWith("-") ? " " : ""}${dx}${dy.startsWith("-") ? "" : " "}${dy}`;
  }
  return d;
}

function lengthOf(points) {
  let s = 0;
  for (let i = 1; i < points.length; i++) s += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return s;
}

export function contours(data, width, height, metres, variant, scale) {
  const { interval, classify } = variant;
  const eps = interval * 1e-4;
  const levels = new Map();
  const pair = (a, b) => (a < b ? a * 8388608 + b : b * 8388608 + a);
  for (let j = 0; j < height - 1; j++) {
    for (let i = 0; i < width - 1; i++) {
      const o = j * width + i;
      const a = data[o], b = data[o + 1], c = data[o + width + 1], e = data[o + width];
      const low = Math.min(a, b, c, e), high = Math.max(a, b, c, e);
      const slope = (Math.atan(Math.hypot((b - a + c - e) / 2, (e - a + c - b) / 2) / metres) * 180) / Math.PI;
      for (let k = Math.floor((low - eps) / interval) + 1; k * interval + eps < high; k++) {
        const t = k * interval + eps;
        const index = (a > t ? 8 : 0) | (b > t ? 4 : 0) | (c > t ? 2 : 0) | (e > t ? 1 : 0);
        if (!index || index === 15) continue;
        if (!levels.has(k)) levels.set(k, { segments: [], points: new Map(), classes: new Map() });
        const level = levels.get(k);
        const cls = classify(k, (a + b + c + e) / 4, slope);
        const edge = (n) => [o * 2, (o + 1) * 2 + 1, (o + width) * 2, o * 2 + 1][n];
        const point = (n) => [
          [(i + (t - a) / (b - a)) * scale, j * scale],
          [(i + 1) * scale, (j + (t - b) / (c - b)) * scale],
          [(i + (t - e) / (c - e)) * scale, (j + 1) * scale],
          [i * scale, (j + (t - a) / (e - a)) * scale],
        ][n];
        for (const [p, q] of CASES[index]) {
          const ep = edge(p), eq = edge(q);
          level.segments.push([ep, eq]);
          level.points.set(ep, point(p));
          level.points.set(eq, point(q));
          level.classes.set(pair(ep, eq), cls);
        }
      }
    }
  }
  const paths = new Map();
  for (const level of levels.values()) {
    for (const line of chain(level.segments)) {
      const points = line.map((e) => level.points.get(e));
      if (lengthOf(points) < 40) continue;
      const steps = line.slice(1).map((e, n) => level.classes.get(pair(line[n], e)));
      for (const run of runs(steps, 16)) {
        if (!paths.has(run.cls)) paths.set(run.cls, []);
        paths.get(run.cls).push(path(simplify(points.slice(run.start, run.end + 1), 0.25)));
      }
    }
  }
  return paths;
}

function svg([width, height], paths) {
  const peak = Math.max(...[...paths.keys()].map((cls) => STROKES[cls].opacity));
  const body = [...paths].map(([cls, list]) => {
    const { opacity, width: stroke } = STROKES[cls];
    return `<path stroke-opacity="${opacity / peak}" stroke-width="${stroke}" d="${list.join("")}"/>`;
  }).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">\n<g opacity="${peak}" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">\n${body}\n</g>\n</svg>\n`;
}

async function draw(variant, [width, height], scale, at, classify) {
  const columns = Math.ceil(width / scale) + 2, rows = Math.ceil(height / scale) + 2;
  const margin = Math.ceil(variant.sigma * 3);
  const [fx, fy] = pixel(...variant.focus);
  const x0 = Math.round(fx - at[0] * columns) - margin, y0 = Math.round(fy - at[1] * rows) - margin;
  const w = columns + 2 * margin, h = rows + 2 * margin;
  const smooth = gaussian(await elevation(x0, y0, w, h), w, h, variant.sigma);
  const crop = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++) crop.set(smooth.subarray((j + margin) * w + margin, (j + margin) * w + margin + columns), j * columns);
  const metres = (156543.03392 * Math.cos((variant.focus[0] * Math.PI) / 180)) / 2 ** ZOOM;
  return svg([width, height], contours(crop, columns, rows, metres, { ...variant, classify: classify || variant.classify }, scale));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = new URL("contours/", import.meta.url);
  await mkdir(folder, { recursive: true });
  for (const variant of VARIANTS) {
    const band = await draw(variant, BAND, variant.scale, [0.62, 0.5]);
    await writeFile(new URL(`${variant.name}.svg`, folder), band);
    if (variant.card) {
      const card = await draw(variant, CARD, variant.scale / 1.6, [0.3, 0.6], () => "card");
      await writeFile(new URL(`${variant.name}-card.svg`, folder), card);
    }
  }
}
