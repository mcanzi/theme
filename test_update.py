import itertools
import math
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from update import QUARTO, ROOT, minified, read_palette

MACHADO = {
    "protan": ((0.152286, 1.052583, -0.204868), (0.114503, 0.786281, 0.099216), (-0.003882, -0.048116, 1.051998)),
    "deutan": ((0.367322, 0.860646, -0.227968), (0.280085, 0.672501, 0.047413), (-0.011820, 0.042940, 0.968881)),
    "tritan": ((1.255528, -0.076749, -0.178779), (-0.078411, 0.930809, 0.147602), (0.004733, 0.691367, 0.303900)),
}
ACCENTS = ("pandan", "hornbill", "kingfisher", "orchid", "leaf")


def linear(colour):
    channels = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]


def contrast(one, other):
    high, low = sorted((sum(w * c for w, c in zip((0.2126, 0.7152, 0.0722), linear(colour))) for colour in (one, other)),
                       reverse=True)
    return (high + 0.05) / (low + 0.05)


def oklab(channels):
    l, m, s = (sum(w * c for w, c in zip(row, channels)) ** (1 / 3) for row in (
        (0.4122214708, 0.5363325363, 0.0514459929),
        (0.2119034982, 0.6806995451, 0.1073969566),
        (0.0883024619, 0.2817188376, 0.6299787005)))
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def seen(colour, kind):
    channels = linear(colour)
    return [min(1, max(0, sum(w * c for w, c in zip(row, channels)))) for row in MACHADO[kind]]


def difference(one, other, kind=None):
    pair = [linear(colour) if kind is None else seen(colour, kind) for colour in (one, other)]
    return 100 * math.dist(*map(oklab, pair))


class PaletteTests(unittest.TestCase):
    def setUp(self):
        self.css, self.dark = read_palette()
        self.modes = [self.dark]
        for block in self.css.split("}")[1:]:
            colours = dict(re.findall(r"--([\w-]+):\s*(#[0-9a-f]{6});", block))
            if "floor" in colours:
                self.modes.append(colours)
        self.light = self.modes[1]

    def test_typhoon_night_in_every_season(self):
        self.assertEqual([mode["floor"] for mode in self.modes], ["#051415", "#e8f2f4"])
        self.assertNotIn("[data-season", self.css)

    def test_typhoon_accents_and_plot_order(self):
        for mode, expected in zip(self.modes, (
                ("#ffd052", "#ffa794", "#81c6d6", "#d16853", "#e0b84f", "#9677ca", "#f1f6f6"),
                ("#6a440b", "#8b2b2c", "#29708f", "#7a1f21", "#945d00", "#492a92", "#070a0a"))):
            self.assertEqual((mode["pandan"], mode["hornbill"], *self.series(mode)), expected)

    @staticmethod
    def series(mode):
        return [mode[f"series-{i}"] for i in range(1, 5)] + [mode["strong"]]

    def test_contour_contrast(self):
        strokes = []
        for path in (ROOT / "contours").glob("*.svg"):
            svg = path.read_text()
            group = re.search(r'<g [^>]*\bopacity="([\d.]+)"', svg)
            paths = re.findall(r'stroke-opacity="([\d.]+)"', svg)
            self.assertEqual(len(paths), svg.count("<path "))
            overlap = 1 - math.prod(1 - float(value) for value in paths)
            strokes.append(overlap * (float(group[1]) if group else 1))
        slides = (ROOT / "decks/slides.scss").read_text()
        sites, decks = (float(re.search(r"--motif-opacity: ([\d.]+);", css)[1]) for css in (self.css, slides))
        self.assertEqual(decks, 0.7)
        text = ("pandan", "mist", "kingfisher", "hornbill")
        for mode, (weight, keys) in itertools.product(self.modes, ((sites, (*text, "muted")), (decks, text))):
            floor, line, share = mode["floor"], mode["pandan"], max(strokes) * weight
            background = "#" + "".join(f"{round(int(floor[i:i+2], 16) * (1 - share) + int(line[i:i+2], 16) * share):02x}"
                                       for i in (1, 3, 5))
            for key in keys:
                with self.subTest(floor=floor, weight=weight, key=key):
                    self.assertGreaterEqual(contrast(mode[key], background), 4.5)

    def test_text_and_plots_on_every_surface(self):
        for mode in self.modes:
            text = [mode[key] for key in (*ACCENTS, "mist", "muted", "moss", "comment", "operator", "error")]
            for colour, ground in itertools.product(text + self.series(mode), ("floor", "understory", "raised")):
                with self.subTest(colour=colour, ground=mode[ground]):
                    self.assertGreaterEqual(contrast(colour, mode[ground]), 4.5)

    def test_dark_accents_on_floor(self):
        for key in ACCENTS:
            self.assertGreaterEqual(contrast(self.dark[key], self.dark["floor"]), 7)

    def test_series_stay_apart(self):
        for mode in self.modes:
            series = self.series(mode)
            for kind in (None, *MACHADO):
                for colour in series:
                    with self.subTest(colour=colour, kind=kind):
                        self.assertGreaterEqual(difference(colour, mode["muted"], kind), 8)
                for one, other in itertools.combinations(series, 2):
                    with self.subTest(pair=(one, other), kind=kind):
                        self.assertGreaterEqual(difference(one, other, kind), 14)

    def test_board_stays_fixed(self):
        self.assertEqual(self.dark["board-top"], "#e18b75")
        self.assertEqual(self.dark["board-bottom"], "#96bcd4")
        css = self.css + (ROOT / "shared/boards.css").read_text()
        for key in ("board-light", "board-dark", "board-arrow", "board-last", "board-last-alpha"):
            self.assertEqual(css.count(f"--{key}:"), 1)
        self.assertEqual(self.dark["board-light"], "#ccccb1")
        self.assertEqual(self.dark["board-dark"], "#546d6e")
        self.assertGreaterEqual(contrast(self.dark["piece-white"], self.dark["board-dark"]), 4.5)
        self.assertGreaterEqual(contrast(self.dark["piece-ink"], self.dark["board-light"]), 4.5)

    def test_marker_stands_out_behind_dark_text(self):
        self.assertEqual(self.css.count("--marker:"), 1)
        self.assertGreaterEqual(contrast(self.dark["on-accent"], self.dark["marker"]), 7)
        self.assertEqual(self.dark["marker"], self.dark["series-3"])


class StandaloneTests(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        root = Path(workspace.name)
        self.theme = shutil.copytree(ROOT, root / "theme", ignore=shutil.ignore_patterns(".git", "__pycache__"))
        self.project = root / "Teaching slides"

    def install(self, *options, status=0):
        result = subprocess.run(
            [sys.executable, "update.py", "--standalone", str(self.project), *options],
            cwd=self.theme, capture_output=True, text=True
        )
        self.assertEqual(result.returncode, status, result.stderr)
        return result.stderr if status else result.stdout

    def render(self, deck=None, *options):
        args = [deck.name, *options] if deck else []
        subprocess.run([QUARTO, "render", *args], cwd=self.project, check=True)
        if deck:
            return deck.with_suffix(".html").read_text()

    def test_install_refuses_the_theme_directory(self):
        for folder in (".", "decks", "shared"):
            with self.subTest(folder=folder):
                self.project = self.theme / folder
                self.install(status=2)
                self.assertFalse((self.project / "_quarto.yml").exists())
        for template in ("shared/theme.lua", "decks/theme.yml"):
            self.assertEqual((self.theme / template).read_bytes(), (ROOT / template).read_bytes())

    def test_preview_lists_outputs_without_writing(self):
        preview = self.install("--dry-run")
        self.assertFalse(self.project.exists())
        self.assertIn("theme.scss", preview)
        self.assertIn("theme.R", preview)

    def test_repeated_install_preserves_local_fonts_and_content(self):
        fonts = self.project / "fonts"
        fonts.mkdir(parents=True)
        local = fonts / "local.woff2"
        local.write_bytes(b"local font")
        deck = self.project / "example.qmd"
        deck.write_text("## My slides")
        for _ in range(2):
            self.install()
            self.assertEqual(local.read_bytes(), b"local font")
            self.assertEqual(deck.read_text(), "## My slides")
            self.assertEqual((fonts / "theme-serif-bold.woff2").read_bytes(), (ROOT / "fonts/theme-serif-bold.woff2").read_bytes())

    def test_shortened_scripts_have_no_line_breaks_for_pandoc_to_indent(self):
        self.assertEqual(minified('const breaks = (text) => text.includes("\\n");').count("\n"), 1)
        self.assertEqual(minified("const icon = `<svg>\n  <path/>\n</svg>`;").count("\n"), 1)

    def test_joined_script_is_valid(self):
        self.install()
        script = self.project / "joined.js"
        script.write_text((self.project / "theme.html").read_text().removeprefix("<script>\n").removesuffix("</script>\n"))
        result = subprocess.run(["node", "--check", str(script)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_render_without_sibling_repositories(self):
        self.install()
        deck = self.project / "phonetics.qmd"
        deck.write_text("""---
title: Phonetics
author: Example lecturer
---

```{r, include=FALSE}
source("theme.R", local = knitr::knit_global())
```

## Vowels

[ɪ ʊ ə ɐ ɜː]{.hl}
""")
        html = self.render(deck)
        for text in ("ɪ ʊ ə ɐ ɜː", "data:font/woff2", "Example lecturer", "themeSlides"):
            self.assertIn(text, html)
        self.assertNotIn("mcanzi.de/", html)

    def test_plots_keep_their_labels_and_chosen_colours_and_draw_defaults_in_the_text_colour(self):
        self.install()
        deck = self.project / "01_colours.qmd"
        deck.write_text("""```{r, include=FALSE}
source("theme.R", local = knitr::knit_global())
```

```{r}
#| echo: false
#| fig-alt: "Points, a boxplot and a label"
points <- data.frame(x = 1, y = c(1, 2, 4, 9))
ggplot2::ggplot(points, ggplot2::aes(x, y)) +
  ggplot2::annotate("rect", xmin = 0, xmax = 1, ymin = 0, ymax = 1, fill = "grey85") +
  ggplot2::geom_boxplot() +
  ggplot2::geom_point() +
  ggplot2::geom_point(x = 2, colour = "black") +
  ggplot2::annotate("text", x = 1, y = 3, label = "p = 0.05, n = 20")
```
""")
        html = self.render(deck, "--to", "html")
        plot = re.search(r"<svg viewbox.*?</svg>", html, re.S)[0]
        self.assertIn(">p = 0.05, n = 20</text>", plot)
        self.assertIsNone(re.search(r"(points|cx|x1)='[^']*\\.\\d\\d[ ,']", plot))
        for paint in ("fill: #D9D9D9", "fill: #000000", "stroke: var(--mist); fill: var(--mist)",
                      "stroke: color-mix(in srgb, var(--mist) 80%, var(--floor))"):
            self.assertIn(paint, plot)

    def test_graph_layers_keep_their_steps_and_refuse_what_cannot_be_animated(self):
        self.install()
        deck = self.project / "01_graph.qmd"
        deck.write_text("""```{r}
#| echo: false
#| results: asis
source("theme.R", local = knitr::knit_global())
steps <- data.frame(x = 1:4, y = c(1, 3, 2, 4))
base <- ggplot2::ggplot(steps, ggplot2::aes(x, y))
line <- ggplot2::geom_line
animate_plot(base + enter(line(), "draw", 1, transient = TRUE) + enter(line(ggplot2::aes(y = y / 2)), "draw", 2), "Two lines")
refused <- list(
  \\() enter(line(), "run"),
  \\() animate_plot(base + enter(line(linetype = "dashed"), "draw"), "A dashed line"),
  \\() animate_plot(base + enter(line(), "draw", transient = TRUE), "A last step")
)
for (attempt in refused) cat("refused:", tryCatch({ attempt(); "nothing" }, error = conditionMessage), "\\n\\n")
```
""")
        html = self.render(deck, "--to", "html")
        self.assertEqual(re.findall(r'<g class="step (step-1 until-2|step-2 fragment custom)"', html), ["step-1 until-2", "step-2 fragment custom"])
        self.assertEqual(len(re.findall(r'<polyline[^>]*class="draw"', html)), 2)
        self.assertEqual(html.count("refused:"), 3)
        self.assertNotIn("refused: nothing", html)
        for reason in ("A dashed line cannot be drawn.", "A transient layer needs a later step"):
            self.assertEqual(html.count(reason), 1)


class TutorialTests(unittest.TestCase):
    def test_sheet_headings_have_no_backticks_and_code_keeps_them(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "02_data.qmd").write_text("---\ntitle: x\n---\n## The `.by` argument {.wide}\nUse `.by`.\n::: solution\nHidden\n:::\n")
            script = f'source("{ROOT}/decks/tutorials.R"); dir.create("out"); write_sheet("02_data.qmd", "out")'
            subprocess.run(["Rscript", "-e", script], cwd=folder, check=True, capture_output=True)
            self.assertEqual((Path(folder) / "out/02_data.qmd").read_text().split("---\n")[2], "## The .by argument\nUse `.by`.\n")
