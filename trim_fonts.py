import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


FONTS = Path(__file__).resolve().parent / "fonts"
FEATURES = ["calt", "ccmp", "kern", "liga", "locl", "mark", "mkmk", "tnum"]
GRAPHITE = ["Feat", "Glat", "Gloc", "Silf", "Sill", "Silt"]
LATIN = [(0x20, 0x7E), (0xA0, 0x36F), (0x1E00, 0x1EFF), (0x2000, 0x209F), (0x20AC, 0x20AC), (0x2190, 0x2193), (0x2212, 0x2212)]
GREEK = [(0x370, 0x3FF)]
WIDE = [(0x400, 0x45F), (0x1AB0, 0x1AFF), (0x1D00, 0x1DFF), (0x20A0, 0x23FF), (0x2500, 0x27BF), (0x2C60, 0x2C7F), (0xA700, 0xA7FF), (0xFB00, 0xFB06)]
SERIF = "Theme Serif"
TRIMMED = {
    "Charis-Regular.woff2": ("theme-serif-regular", LATIN + GREEK + WIDE, SERIF),
    "Charis-Bold.woff2": ("theme-serif-bold", LATIN + GREEK, SERIF),
    **{f"FiraSans-{style}.woff2": (f"fira-sans-{name}", LATIN + GREEK + WIDE, None)
       for style, name in (("Regular", "regular"), ("Italic", "italic"), ("Bold", "bold"))},
    **{f"FiraMono-{style}.woff2": (f"fira-mono-{style.lower()}", LATIN + GREEK + WIDE, None) for style in ("Regular", "Bold")},
}


def rename(font, family):
    style = font["name"].getDebugName(2)
    names = {1: family, 3: f"{family} {style}", 4: f"{family} {style}", 6: f"{family.replace(' ', '')}-{style}", 16: family}
    for record in font["name"].names:
        if record.nameID in names:
            record.string = names[record.nameID]


def trim(source, name, ranges, family):
    font = TTFont(source)
    options = subset.Options(layout_features=FEATURES, name_IDs=["*"], hinting=False, notdef_outline=True)
    options.drop_tables += GRAPHITE
    trimmer = subset.Subsetter(options)
    trimmer.populate(unicodes=[code for first, last in ranges for code in range(first, last + 1)])
    trimmer.subset(font)
    if family:
        rename(font, family)
    font.flavor = "woff2"
    target = FONTS / f"{name}.woff2"
    font.save(target)
    return f"{target.name}: {source.stat().st_size // 1024} KB to {target.stat().st_size // 1024} KB"


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 trim_fonts.py <folder with the released fonts>")
    folder = Path(sys.argv[1])
    with ProcessPoolExecutor() as pool:
        for done in [pool.submit(trim, folder / source, *plan) for source, plan in TRIMMED.items()]:
            print(done.result())
