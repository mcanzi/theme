import argparse
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import quote


ROOT = Path(__file__).resolve().parent
PROJECTS = ROOT.parent
COURSES = {"statistics": "Statistics", "advanced_statistics": "Advanced Statistics",
           "fss": "Introduction to Forensic Speech Science", "lrca": "Linguistic research with coding agents"}
DECKS = {repo: PROJECTS / repo / "source" for repo in COURSES}
CONTOURS = ROOT / "contours"
DECK = ROOT / "decks"
SHARED = ROOT / "shared"
DRAWINGS = ROOT / "drawings"
HUB_CONTOURS = "aletsch"


def read_palette():
    palette = (ROOT / "palette.css").read_text()
    dark = dict(re.findall(r"--([\w-]+):\s*([^;]+);", palette.split("}")[0]))
    return palette, dark


QUARTO = shutil.which("quarto") or "/Applications/RStudio.app/Contents/Resources/app/quarto/bin/quarto"


def minified(code):
    esbuild = next(Path(QUARTO).resolve().parent.glob("tools/**/esbuild"))
    shorter = subprocess.run([esbuild, "--minify", "--log-level=error"], input=code, capture_output=True, text=True, check=True).stdout
    return shorter.strip().replace("\n", "\\n") + "\n"


def website_files(palette, dark, icon, switch, seasons):
    hub = PROJECTS / "hub/static"
    site = PROJECTS / "mcanzi.github.io/themes/arang"
    yield hub.parent / "seasons.js", seasons
    name = "theme-serif-bold.woff2"
    yield site.parents[1] / "static/fonts" / name, ROOT / "fonts" / name
    yield site / "assets/css/palette.css", palette + (SHARED / "boards.css").read_text()
    yield site / "assets/css/syntax.css", SHARED / "syntax.css"
    yield site / "assets/js/theme.js", switch
    yield site / "assets/js/solar.js", (SHARED / "solar.js").read_text() + "\nexport { themeSun };\n"
    yield site / "static/img/motifs/contours.svg", CONTOURS / "santis.svg"
    yield site / "static/img/motifs/contours-card.svg", CONTOURS / "santis-card.svg"
    yield hub / "img/contours.svg", CONTOURS / f"{HUB_CONTOURS}.svg"
    manifest = hub / "manifest.webmanifest"
    data = json.loads(manifest.read_text())
    data["background_color"] = data["theme_color"] = dark["floor"]
    yield manifest, json.dumps(data, indent=1) + "\n"
    ridge = re.search(r' d="([^"]+)"', icon)[1]
    def line(colour, width):
        return f'<path d="{ridge}" stroke="{colour}" stroke-width="{width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    icons = {
        "icon": ("0.5 -0.25 24 24", line(dark["floor"], 3.4)),
        "app-icon": ("-3.5 -4.25 32 32", f'<rect x="-3.5" y="-4.25" width="32" height="32" fill="{dark["floor"]}"/>'),
    }
    for name, (box, under) in icons.items():
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}">{under}{line(dark["pandan"], 1.7)}</svg>\n'
        yield hub / f"icons/{name}.svg", svg
        if name == "icon":
            yield site / "static/img/favicon/icon.svg", svg


def pi_theme(dark):
    path = PROJECTS / "agents/pi/typhoon-night.json"
    data = json.loads(path.read_text())
    data["vars"] = {name: dark[name] for name in data["vars"]}
    yield path, json.dumps(data, indent=2) + "\n"


def deck_files(decks, palette, dark, page, switch, lua):
    roles = dict(pandan="series-1", kingfisher="series-2", hornbill="series-3", orchid="series-4", floor_col="floor",
                 dim_col="raised")
    names = ["mist", "strong", "moss", "muted", "vine", *roles]
    scripts = minified(switch + "".join((DECK / f"{name}.js").read_text() for name in (
        "pause", "views", "slides", "pinch", "bar", "typing", "handwriting", "footer")))
    header = f"""<script>
{scripts}document.addEventListener("DOMContentLoaded", () => {{
  document.querySelector('meta[name="viewport"]').content = "width=device-width, initial-scale=1";
  for (const corner of document.querySelectorAll("thead th")) if (!corner.textContent.trim()) corner.replaceWith(document.createElement("td"));
  for (const head of document.querySelectorAll("thead:not(:has(th))")) head.remove();
  themeFooter(COURSE);
}});
</script>
"""
    slides = "\n".join((DECK / f"{name}.scss").read_text() for name in ("slides", "charts", "typing"))
    diagram = ", ".join(f"{key}: {value}" for key, value in roles.items() if value.startswith("series-"))
    syntax = (SHARED / "syntax.css").read_text().rstrip()
    slides = slides.replace("CODE_COLOURS", syntax.replace("pre code ", ":is(.reveal, .experiment) pre code "))
    slides = slides.replace("DIAGRAM_COLOURS", diagram)
    plot_code = "\n".join((DECK / name).read_text() for name in ("plots.R", "charts.R", "terminal.R", "deck.R"))
    variables = ", ".join(f'{key} = "{roles.get(key, key)}"' for key in names)
    defaults = "".join(f"${key}: {dark[key]};\n" for key in ("floor", "mist", "kingfisher", "pandan", "hornbill", "understory", "vine"))
    scss = slides.replace("/*-- scss:rules --*/", "/*-- scss:rules --*/\n\n" + palette + "\n" + page)
    values = ",\n".join(f'  {key} = "{dark[roles.get(key, key)]}"' for key in names)
    config = (DECK / "theme.yml").read_text()
    width = re.search(r"^\s+width: (\d+)$", config, re.M)[1]
    text_size = int(re.search(r"^\$text-size: (\d+)px;$", slides, re.M)[1])
    smaller = {name: round(text_size * float(re.search(rf"--size-{name}: ([\d.]+);", slides)[1])) for name in ("small", "fine")}
    plots = (f"slide_palette <- list(\n{values}\n)\nslide_variables <- c({variables})\nslide_width <- {width}\n"
             f"slide_text_size <- {text_size}\nslide_small_size <- {smaller['small']}\nslide_fine_size <- {smaller['fine']}\n"
             + plot_code)
    for repo, source in decks.items():
        yield source / "theme.lua", lua
        for font in (ROOT / "fonts").iterdir():
            if font.is_file() and not font.name.startswith("."):
                yield source / "fonts" / font.name, font
        yield source / "fonts.css", DECK / "fonts.css"
        if repo:
            footer = f'"github.com/mcanzi/{repo}"'
            course = json.dumps(COURSES[repo]) + ", " + json.dumps(f"https://mcanzi.de/{repo}/")
            include = header.replace("themeFooter(COURSE)", f"themeFooter({course})")
        else:
            footer = "none"
            config = re.sub(r"^author:.*\n+", "", config)
            include = header.replace("  themeFooter(COURSE);\n", "")
            if not (source / "_quarto.yml").exists():
                yield source / "_quarto.yml", "project:\n  type: default\nmetadata-files:\n  - theme.yml\n"
        yield source / "theme.yml", config
        yield source / "theme.scss", "/*-- scss:defaults --*/\n\n" + defaults + f"$repo-text: {footer};\n" + scss
        yield source / "theme.R", f'slide_repo <- "{repo}"\n' + plots
        yield source / "theme.html", include
        if (source / "tutorials").is_dir():
            yield source / "tutorials/theme_tutorials.R", DECK / "tutorials.R"


def outputs(decks, all_projects):
    palette, dark = read_palette()
    page = (SHARED / "page.css").read_text()
    icon, bulb = ((DRAWINGS / f"{name}.svg").read_text() for name in ("mountain", "lightbulb"))
    seasons = (SHARED / "seasons.js").read_text().replace("BULB_ICON", json.dumps(bulb.strip()))
    switch = seasons + (SHARED / "switch.js").read_text()
    bands = sorted(path for path in CONTOURS.glob("*.svg") if not path.stem.endswith("-card"))
    uris = ",\n".join(f'  [==[data:image/svg+xml,{quote(path.read_text().strip(), safe=" /=:;,")}]==]' for path in bands)
    lua = (SHARED / "theme.lua").read_text().replace("CONTOURS", "{\n" + uris + "\n}", 1)
    yield from deck_files(decks, palette, dark, page, switch, lua)
    if all_projects:
        yield from website_files(palette, dark, icon, switch, seasons)
        yield PROJECTS / "scoresheet/resources/palette.css", "".join(re.findall(r"^\[data-sky=[^}]*}\n", palette, re.M))
        yield from pi_theme(dark)


def rebuild(decks, all_projects):
    for repo, source in decks.items():
        subprocess.run([QUARTO, "render"], cwd=source, check=True)
        folders = [source.parent / "docs"]
        if (source / "tutorials").is_dir():
            subprocess.run([QUARTO, "render", "render_tutorials.qmd"], cwd=source / "tutorials", check=True)
            folders.append(folders[0] / "tutorials")
        subprocess.run(["node", ROOT / "compact.mjs", *folders], check=True)
    if not all_projects:
        return
    subprocess.run(["node", ROOT / "images.mjs"], check=True)
    site = PROJECTS / "mcanzi.github.io"
    with tempfile.TemporaryDirectory() as output:
        subprocess.run(["hugo", "--destination", output], cwd=site, check=True)
        subprocess.run(["python3", "build.py", "--site", Path(output).as_uri()], cwd=PROJECTS / "hub", check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sync-only", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    target = parser.add_mutually_exclusive_group()
    target.add_argument("--standalone", type=Path)
    target.add_argument("--decks-only", action="store_true")
    args = parser.parse_args()
    if args.standalone and args.standalone.resolve().is_relative_to(ROOT):
        parser.error("Choose a project outside the theme directory.")
    decks = {"": args.standalone.resolve()} if args.standalone else DECKS
    all_projects = not (args.standalone or args.decks_only)
    for path, content in outputs(decks, all_projects):
        data = content.read_bytes() if isinstance(content, Path) else content.encode()
        if path.is_file() and path.read_bytes() == data:
            continue
        print(path)
        if not args.dry_run:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    if not (args.sync_only or args.standalone or args.dry_run):
        rebuild(decks, all_projects)
