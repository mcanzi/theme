# Theme

[mcanzi/theme](https://github.com/mcanzi/theme) holds the shared theme of mcanzi.de, the hub, the six R package sites and the teaching slides. Each visit to mcanzi.de starts in dark mode. The tab remembers the choice across pages and reloads. The hub and slide decks open in dark mode. The lightbulb or `T` changes the mode. Contour lines run along the top of every page and every slide, opening and section slides included, at 55% opacity on the sites and 70% on slides.

On every slide deck, a round bar in the second accent marks the newest fragment: it grows in beside the first one, then slides and resizes to each next or previous one, and jumps instead with reduced motion. It sits closer to the text on screens narrower than 16:10, and all text keeps its colours.

## Palette

Typhoon night uses two backgrounds, `#051415` in dark mode and `#e8f2f4` in light mode. Headings and the main accent (`--pandan`) are New gold in dark mode and bronze in light mode. The second accent (`--hornbill`) is ember. The hub copies the website’s `/css/palette.css` at build time. The package sites load `/css/pkgdown.css` and `/js/theme.js` from mcanzi.de. `update.py` also writes the dark colours into the author's theme for the terminal agent pi. Scoresheet, the two sites and the R package rafflesia use the same squares and gold last move. The board and translucent arrow keep their colours in both modes. `update.py` copies the night and day colours to Scoresheet’s `resources/palette.css`. In move lists the marks follow the page colours.

Plots use blue, ember, gold, violet and `--strong`, in that order. The first four are `--series-1` through `--series-4`. In R their names are `pandan`, `kingfisher`, `hornbill` and `orchid`. Text and plot colours reach 4.5:1 on `--floor`, `--understory` and `--raised`. Headings, body text, links and ember also reach 4.5:1 over contours, and so does muted text on the sites. On slides muted text stays below the contours, because it only reaches 3.9:1 over the stronger lines. On the OKLab scale multiplied by 100, plot colours stay at least 14 apart and at least 8 from muted text. Tests measure both modes in full colour and with protanopia, deuteranopia and tritanopia (Machado et al., 2009, severity 1).

On slides, code sits on a raised panel with a thin border. Output follows below in the main text colour, indented beside a thin line. SVG plots use the palette variables and follow the page mode, including in handouts.

## Structure

| Folder or file | Holds |
| --- | --- |
| `palette.css` | Colours, fonts, chessboard colours, the contour band, focus rings, links and the lightbulb and pause buttons |
| `shared/` | The colour transition (`seasons.js`), the position of the sun for the website's travel maps (`solar.js`), the mode button (`switch.js`), their place on slides (`page.css`), code colours for slides and package sites (`syntax.css`), chess marks and square highlights (`boards.css`) and the Quarto filter (`theme.lua`) |
| `decks/` | Slide styles, scripts, Quarto settings and R code |
| `drawings/` | The lightbulb and the mountain ridge for the website and hub icons |
| `contours/` | Four contour bands (the Säntis with heavier index lines, the Säntis as hairlines, the Aletsch glacier and the Hegau) and a Säntis for the lecture cards |
| `fonts/` | Theme Serif (Charis with fewer characters), Fira Sans, Fira Mono and Reenie Beanie with their licences |

`update.py` joins these files, shortens the scripts with the esbuild inside Quarto and copies the result into the projects. The website uses the Säntis, the hub the Aletsch glacier, and each deck one of the four bands, chosen from its file name by `theme.lua`. The filter also keeps the lists of `{.refs}` slides from appearing one item per click and opens links to other websites in a new tab. Links within a deck, between decks and to mcanzi.de open in the same tab. A link written as HTML needs `target="_blank" rel="noopener"` of its own.

In `decks/`, `slides.js` holds `themeSlides(start)`, which runs the deck scripts once the slides exist, never in print. `pause.js` holds the pause button and remembers the choice; `themePause(names, moving, change)` gives the same button to any other page, for several motions with a choice each. An element with `data-pause="cursor"` brings the button to its slide, labelled "Pause cursor"; while it is paused, the root element lists the name in `data-paused`, which the deck's styles use to stop the motion. `bar.js` places the bar beside the newest fragment. `footer.js` puts a link to the course's page, mcanzi.de/<repo>/, at the start of the footer of every deck, with the course's name from `COURSES` in `update.py`; a footer that is only that name becomes the link. Slides without a footer, such as the Statistics tutorials, get one with the text of `--footer-text`. `handwriting.js` writes the handwritten notes of a title; `themeHandwrite(note, at)` splits a note into letters that appear from `at` seconds once its `.title-note` has the class `visible`, and returns when the last one appears; the closing screen of the workshop's scrolling page uses it too.

The slides and their plots set text in Fira Sans and code in Fira Mono, with Charis headings and Reenie Beanie for handwritten notes, as on the travel maps of the website; Fira Sans covers the IPA, which Atkinson Hyperlegible Next, the text font of the website and hub, lacks. Each course keeps its own content and QR links. The HTML decks work offline. `trim_fonts.py` makes the web fonts from the released files: they keep Latin with all accents, the IPA, Greek, Cyrillic, arrows and symbols, and lose the other scripts, small capitals and hinting. The bold headings keep only Latin, the IPA and Greek. Charis is called Theme Serif in them, because its licence reserves the name for the unchanged font. Run `python3 trim_fonts.py <folder>` with the released WOFF2 files of [Charis](https://software.sil.org/charis/) and [Fira](https://github.com/bBoxType/FiraSans); it needs fontTools and Brotli.

## Websites

Use the same files on a new site. Copy the built `css/palette.css` and `js/theme.js` from mcanzi.de into the site at build time. Load it in the head. Every page opens in dark mode. Put the lightbulb where the controls belong.

```html
<link rel="stylesheet" href="css/palette.css">
<link rel="stylesheet" href="css/site.css">
<script src="js/theme.js"></script>
```

```html
<div class="theme-controls">
  <button class="theme-toggle" type="button" aria-label="Light mode" hidden></button>
</div>
```

In `css/site.css`, point `--contour` at a local contour file and set the page layout. Supply the fonts locally or let the browser use the system fonts.

```css
:root { --contour: url("../img/contours.svg"); }
body { isolation: isolate; background: var(--floor); color: var(--mist); font: 1.0625rem/1.6 var(--f-body); }
body::before { z-index: -1; }
.theme-controls { display: flex; gap: 4px; }
h1, h2, h3 { font-family: var(--f-head); }
```

Use `--raised` for panels, `--vine` for borders and `--muted` for secondary text. Links in running text have a heavier weight and no underline. Keep the focus outline on interactive elements.

## Decks

Each course's `_quarto.yml` loads `theme.yml` with `metadata-files` and adds only its own settings: the render list, whether code is shown, and extra stylesheets. `theme.yml` holds every shared Reveal option (size, margin, transitions, controls, slide numbers, figure size). `deck.R`, part of `theme.R`, works out the lecture number and count from the file name, makes the QR code of the slides with `qr_for()`, and adds both to the title slide, so a deck needs no `<style>` block of its own.

Tutorials are decks too. A course with a `source/tutorials` folder gets `theme_tutorials.R` there, from `decks/tutorials.R`: `read_tutorial()` tells text, code and `::: solution` blocks apart, `write_sheet()` writes the sheet without the solutions and without backticks in headings, which `darkly` shows as white on white, and `render_quarto()` renders a file with Quarto and stops with its last lines if that fails. The course's own `render_tutorials.qmd` says what is made of them. In Statistics it writes each tutorial with its solutions to `source/tutorial_04_linear_models.qmd`, which is rendered like a lecture, with the same options, title slide and footer; `deck.R` takes the address of the slides, `tutorials/04_linear_models.html`, from that name.

Text comes in six sizes, for a slide of 1050 by 700 pixels, set in `slides.scss`:

| Text | Size | Variable |
| --- | --- | --- |
| Title and section titles | 60px | `--size-title` |
| Headings | 42px | `--size-heading` |
| Body text, tables, prompts, the boxes of diagrams, plot titles, axis titles and labels | 26px | `$text-size` |
| Small text: the labels on the links of diagrams and their notes, axis values, legends and captions of plots, code within a sentence, fact boxes | 22px | `--size-small` |
| References, sources, author, code blocks, output, terminal | 18px | `--size-fine` |
| Slide number, footer, address of the QR code | 14px | `--size-tiny` |

`$text-size` is the size of the body text, and the other variables are multiples of it. Any other element that should be small takes the class `small-text`, and one that should be smaller still, such as the labels of links in diagrams, `fine-text`. `update.py` passes the body, small and fine sizes to R, where `plots.R` turns them into `plot_text_size`, `plot_small_size` and `plot_fine_size` for ggplot2. There is no smaller variant: a slide that does not fit is split. Plots keep the size of their text only when they are shown unscaled, 105 pixels to the inch, so `fig-width` stays at 10 and `fig-height` at 4.2 or less, about 2.7 on a slide with code. `--plot-height` is the height at which plots are cut to fit, and a stylesheet that raises it, as the agents workshop does to 550px, allows `fig-height` up to 5.2. Text in a plot is made smaller only when its rows or panels would overlap, and then to `plot_fine_size`. A plot, graph or diagram that is alone on its slide is centred below the heading. The title slide stands in the vertical middle, balances the title over its lines, shows the QR code and its address on the right and, for numbered lectures, a line of one segment per lecture with those done so far in the first accent, which fill up from the left, gathering speed and then settling, each time the title slide opens, and stand still with reduced motion. The agents workshop counts parts instead of lectures. Its scrolling page opens with the same title slide: the page writes the slide's HTML itself, prints `title_style()` for the QR code and the line, and scales the slide to the window as Reveal does. `title-notes` with `before` and `after` adds handwritten words before and after the title: the first click writes them one letter after the other, `before` first, as the notes on the website's travel maps are written. Screen readers hear the whole sentence once the notes are shown. Every deck ends with `## References {.refs}` and `## Sources of the animal facts {.refs}`, in APA style. Every plot has a text alternative in `fig-alt`.

F shows the slides in fullscreen, and Alt with a click zooms into the place of the click and out again. In fullscreen on a Mac, Safari shows the slide twice during its own pinch, so `pinch.js` takes the gesture over: the slide grows around the fingers, up to four times, two fingers on the trackpad move it, and leaving fullscreen resets it.

## Animated graphs

`theme.R` gives every deck the same functions for animated graphs. They draw SVG in the colours of the current mode and stand still with reduced motion. A chunk needs `results: asis` and takes its size from `fig-width` and `fig-height`.

Wrap the layers of a ggplot2 plot in `enter()` and pass the plot to `animate_plot()` with a text alternative:

```r
animate_plot(
  ggplot(speed, aes(change, source)) +
    enter(geom_col(data = forecasts), "grow", step = 2) +
    enter(geom_col(data = measured), "grow", step = 3),
  alt = "Change in completion time with AI tools"
)
```

| Argument of `enter()` | Meaning |
| --- | --- |
| `how` | `"fade"`, `"pop"` (points), `"grow"` (bars, from zero), `"draw"` (solid lines and arrows) or `"move"` (points). Text always fades. |
| `from` | The old position of points that move, such as `aes(x = before)`. They wait there until their step. |
| `step` | 1 plays when the slide opens. Each later step, up to 12, takes one click. |
| `transient` | `TRUE` for a layer that gives way when the next step appears. |
| `delay` | Seconds before the marks enter, one value or one for each row of the layer. By default they follow each other in the order of the data. |
| `duration` | Seconds each mark takes. |

A layer whose marks all fade or move in the same way at the same time is animated as one element. Use `delay = 0` with `"fade"` for layers of thousands of points.

Layers without `enter()` are visible from the start. Facets, flipped coordinates and patchwork work too. Colours from the theme's palette follow the page mode, and so do ggplot2's defaults, which are mixes of the text and background colours. Other colours stay fixed, black, white and grey included, so a figure on white paper stays one. The clicks of a graph come before the other fragments of its slide. To show a text with a step, put it in a `.fragment` div whose `fragment-index` is the step minus 1.

`enter_by(data, column, layers)` gives each group of a column its own click, from step 2 or from `first`. `layers` is a function of the rows of one group and its step, and returns one `enter()` layer or a list of them. `shrinkage_plot()` takes a table with the columns `group`, `own` and `model` and the average, and moves each group from its own estimate to the estimate of the mixed model.

`frames()` shows one plot for each click, all of them without `enter()`.

`svg_diagram()` draws nodes and links from `node_table()` and `link_table()` and uses the same steps. The text of its boxes is as large as body text, the labels of links are fine text and the notes small text. The graph is drawn at the scale of the slide, centred: each zone ends a little beyond the nodes, labels and notes it holds, `split` only says which zone a node belongs to, and the graph is as tall as its content, so `svg_chart()` needs no height. Captions are centred and wrap onto a second line when they are wider than the slide. The build stops when the zones overlap or the graph is wider than the slide, and says by how much. A pulse travels along each link, and the box it reaches glows through a filter that the diagram brings along, because Safari ignores CSS blur inside an SVG. A label never sits on its link: it sits beside the middle of the link, 10 pixels from it, outside the curve of a bent link, above a link that runs across and left of one that runs up or down. It moves along the link as little as it can to stay inside one zone and clear of the nodes and of the labels shown with it; the build stops when it finds no such place.

`svg_chart()` with `svg_text()`, `svg_rect()` and `svg_line()` is for graphs that ggplot2 cannot draw. Give their parts the classes `step`, `pop`, `grow-x`, `grow-y`, `fade` and `draw`.

## Typed text and terminals

`terminal(folder, commands, responses)` draws a terminal window, in a chunk with `results: asis`. The first command types itself when the slide opens, and each click types the next one and prints its response. `title_bar()` and the class `window` give the same frame to other windows.

`typing.js` writes the text of any element as if someone typed it. The functions return promises, so `await` plays one after the other. The text stays in the page while it is hidden, and the element keeps its final space from the start.

| Function | Effect |
| --- | --- |
| `themeWrite(element, options)` | Writes the element. With `typed: true` a person types it, unevenly, with quick runs, hesitations, pauses after punctuation and a block cursor. Otherwise it streams in groups of words, faster, the way an agent answers. Code blocks are written in short pieces, the output of code (`pre.r-output`) appears line by line after a pause, and tables fill row by row with their final column widths. Text inside an SVG, such as the labels of a plot, is shown with its drawing. |
| `themeThink(place, duration, signal)` | Shows the line of an agent at work, such as "▘ Thinking… (2s · ↓ 1.3k tokens)", with a made-up token count that grows while it works, in the mono font: a small square that circles and the word in the second accent, with a band of the first accent sweeping across the word, and the time and tokens in grey, where the waiting element `place` will appear. |
| `themePlay(duration, draw, signal)` | Calls `draw` with the elapsed milliseconds on every frame. |

`themeWrite()` also takes `shown`, a selector for text that is there from the start, `longest`, the most milliseconds that a text may take (12,000 by default; longer texts are written faster), `follow`, a function that gets the place of the newest text so that the page can scroll along, and `signal`. Aborting the signal completes the text at once. The functions always move, so a page leaves them out with reduced motion and while its pause button is pressed, as `source/chat.js` of the agents workshop does.

## Reading and printing

Each deck is one HTML file, including its fonts, figures and controls. Phones open in presentation mode with a compact course link. Choose Read to scroll through the deck. Text wraps to the window and wide plots, tables and code scroll horizontally. Choose Slides to present again. The scrolling workshop page already has its own layout.

Choose Handout from the reading view, then print from the browser in landscape with backgrounds enabled and browser headers and footers off. The handout uses light colours and shows each slide once, with graphs at their last step.

| View | Append to the HTML file name before any `#` |
| --- | --- |
| Reading | `?reading` |
| PDF with every step | `?print-pdf` |
| Handout | `?print-pdf&handout` |

## Standalone decks

Run `python3 update.py --standalone ../talk` here. Choose a folder outside the theme directory. Its name can contain spaces. The command creates it if needed and installs the theme without course links, a course QR code or a default author. In an existing Quarto project, keep the current `_quarto.yml` and add `theme.yml` to its `metadata-files` list. Run the same command to refresh the theme. It replaces the generated theme files and matching fonts, leaving other fonts and slides alone.

Save the following as `talk.qmd` in that folder, then run `quarto render talk.qmd` there. Only `talk.html` needs to travel with you.

````markdown
---
title: Vowel quality
---

## Vowels

[ɪ ʊ ə ɐ ɜː]{.hl}
````

For plots, source `theme.R` in a hidden setup chunk with `source("theme.R", local = knitr::knit_global())`. The R helpers use ggplot2 and knitr, with svglite, xml2 and jsonlite for animated graphs.

## Project builds

The shared build expects the author's projects beside this one. Install their build dependencies, including Quarto, R, Hugo, Node.js and the website's Playwright Chromium and WebKit. The PDF tests use Poppler's `pdfinfo` and `pdftotext`.

Add `--dry-run` to preview changed theme files without writing or rendering. Use `--decks-only` for the four teaching projects and `--sync-only` to skip rendering. A full teaching build runs `compact.mjs` after rendering. It trims trailing spaces from printed R output and keeps the spacing between columns. It opens each deck offline in Chromium, exposes all slides and fragments and removes unused font faces, and writes the embedded stylesheets without needless escapes. Each retained font keeps all its characters. Direct Quarto renders embed the full set. To compact a course after a direct render, run `node compact.mjs ../statistics/docs ../statistics/docs/tutorials` with the relevant directories. The script processes numbered HTML decks.

Run `node contours.mjs` to draw the contours again from the Terrain Tiles on AWS (SRTM data courtesy of the U.S. Geological Survey). Run `python3 update.py` here to copy the theme, rebuild the decks and tutorials, render the icons and share card and build the sites locally. The generated slide files are `theme.scss`, `theme.html`, `theme.R`, `theme.lua` and `theme.yml`, with `theme_tutorials.R` in the folders of tutorials. Edit their sources here.

## Tests

Run `python3 -m unittest` for the palettes, the joined scripts and standalone installation. Run `node --test test.mjs` for all browser tests, or a single file such as `node --test tests/views.mjs`. The suites in `tests/` cover layout, navigation, the workshop chat, light and dark modes, graphs, reading and PDF output. The accessibility tests check figure descriptions and run axe on the lectures and Statistics tutorials in both colours, with separate phone checks for reading mode.

Review the changes in each repository. The command does not commit or publish. Publish the website first so the hub, the package sites and rafflesia-r can read its updated styles.

## Licence

The code and the drawings (the icons `mountain.svg` and `lightbulb.svg`) use the MIT licence (`LICENSE-CODE.md`). The fonts in `fonts/` use the SIL Open Font Licence 1.1, each with its own text: Charis and Theme Serif, which is made from it (`OFL-charis.txt`), Fira Sans and Fira Mono (`OFL-fira.txt`) and Reenie Beanie (`OFL-reenie-beanie.txt`). The contour lines in `contours/` are drawn from the Terrain Tiles on AWS: SRTM data courtesy of the U.S. Geological Survey, and produced using Copernicus data and information funded by the European Union - EU-DEM layers. Every project that shows them repeats this credit.
