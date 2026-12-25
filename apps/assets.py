"""Makes the pictures, letters and icons the native apps carry, out of what the web app already has.

    npm run build && python apps/assets.py [windows|android|ios ...]      needs Pillow, fonttools and brotli

  drawings   public/*.png, smaller, each with a silhouette for its hard shadow
  the cafe   public/artwork/cafe.png, cut out of its wall: each app paints the room around it in the look's colours
  letters    the web build's own font files (all under the SIL Open Font License), one file for each weight, the money signs from src/app/fonts in them
  icons      the brush outlines in src/components/icons/drawn.ts, spelled the way every platform can read them
"""
import io
import re
import struct
import sys
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WIN = ROOT / "apps" / "windows" / "AppleDHD"
DROID = ROOT / "apps" / "android" / "app" / "src" / "main"
DRAWINGS = ("logo", "calendar", "today", "upcoming", "goals", "cycle", "budget", "notes", "settings", "search")
STICKERS = ("flame", "flame-low", "flame-out", "moon", "apples", "bell", "taka", "rupee", "dollar", "euro", "pound", "yen", "naira", "rs")


def drawing(name, size):
    im = Image.open(ROOT / "public" / ("stickers" if name in STICKERS else ".") / f"{name}.png").convert("RGBA")
    return im.resize((size, size), Image.LANCZOS)


def silhouette(im):
    out = Image.new("RGBA", im.size, (80, 26, 18, 0))
    out.putalpha(im.getchannel("A"))
    return out


def small(im, colours=256):
    """Flat drawings need few colours, and a tenth of the room."""
    return im.quantize(colours, method=Image.Quantize.FASTOCTREE if im.mode == "RGBA" else Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def icon(to):
    """One .ico with every size Windows asks for, the large ones as they are and none of them blurred from another."""
    sizes = (16, 20, 24, 32, 40, 48, 64, 128, 256)
    pics = []
    for s in sizes:
        b = io.BytesIO()
        drawing("logo", s).save(b, "PNG")
        pics.append(b.getvalue())
    at, head = 6 + 16 * len(sizes), struct.pack("<HHH", 0, 1, len(sizes))
    for s, p in zip(sizes, pics):
        head += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(p), at)
        at += len(p)
    to.write_bytes(head + b"".join(pics))


def fonts(to):
    parts = {}
    for f in sorted((ROOT / "out" / "_next" / "static" / "media").glob("*.woff2")):
        t = TTFont(f)
        cmap = t.getBestCmap()
        name = t["name"].getDebugName(1).replace(" ExtraLight", "").replace(" Light", "")
        if 0x61 in cmap:
            parts.setdefault(name, [None, None])[0] = f                     # plain latin
        elif 0x101 in cmap and 0x142 in cmap:
            parts.setdefault(name, [None, None])[1] = f                     # the letters with marks, and the currency signs
    for name, weights in (("Fredoka", (600, 700)), ("Nunito", (700, 800)), ("Patrick Hand", (400,))):
        for w in weights:
            files = []
            for i, f in enumerate(x for x in parts[name] if x):
                t = TTFont(f)
                if "fvar" in t:
                    t = instancer.instantiateVariableFont(t, {"wght": w})
                for tag in ("STAT", "avar", "HVAR", "MVAR", "GDEF", "GSUB", "GPOS") if i else ("STAT",):
                    if tag in t:
                        del t[tag]
                if i:
                    have = set(TTFont(parts[name][0]).getBestCmap())
                    cut = subset.Subsetter(subset.Options(notdef_outline=True, layout_features=[]))
                    cut.populate(unicodes=set(t.getBestCmap()) - have)
                    cut.subset(t)
                t.flavor = None
                tmp = to / f"~{i}.ttf"
                t.save(tmp)
                files.append(str(tmp))
            signs = to / "~signs.ttf"
            t = TTFont(ROOT / "src" / "app" / "fonts" / f"signs-{400 if w == 400 else 700}.woff2")
            for tag in ("STAT", "GDEF", "GSUB", "GPOS"):
                if tag in t:
                    del t[tag]
            if have := set(t.getBestCmap()) & set().union(*(TTFont(f).getBestCmap() for f in files)):
                cut = subset.Subsetter(subset.Options(notdef_outline=True, layout_features=[]))
                cut.populate(unicodes=set(t.getBestCmap()) - have)
                cut.subset(t)
            t.flavor = None
            t.save(signs)
            files.append(str(signs))
            first = TTFont(files[0])
            merged = Merger().merge(files)
            for table, keys in (("hhea", ("ascent", "descent", "lineGap")), ("OS/2", ("sTypoAscender", "sTypoDescender", "sTypoLineGap", "usWinAscent", "usWinDescent"))):
                for k in keys:
                    setattr(merged[table], k, getattr(first[table], k))         # the lines stay as tall as the letters ask, whatever the signs are
            style = {400: "Regular", 600: "SemiBold", 700: "Bold", 800: "ExtraBold"}[w]
            merged["OS/2"].usWeightClass = 400
            merged["OS/2"].fsSelection = 0x40
            merged["head"].macStyle = 0
            n = merged["name"]
            n.names = [r for r in n.names if r.nameID in (0, 7, 8, 9, 11, 13, 14)]
            family = {"Fredoka Bold": "Dhd Show", "Fredoka SemiBold": "Dhd Soft", "Nunito Bold": "Dhd Text", "Nunito ExtraBold": "Dhd Strong", "Patrick Hand Regular": "Dhd Hand"}.get(f"{name} {style}", name)          # each weight is a family of its own, and none has a weight in its name: Windows' text fields drop a font whose name says bold
            for i, v in ((1, family), (2, "Regular"), (3, f"{family} appledhd"), (4, family), (6, family.replace(" ", "")), (13, "Licensed under the SIL Open Font License, Version 1.1"), (14, "https://openfontlicense.org")):
                n.setName(v, i, 3, 1, 0x409)
            merged.save(to / f"{name.replace(' ', '')}-{style}.ttf")
            for f in files:
                Path(f).unlink()


# ---------------------------------------------------------------- icons
NUMBER = re.compile(r"[+-]?(?:\d+\.?\d*|\.\d+)")
TAKES = {"m": 2, "l": 2, "h": 1, "v": 1, "c": 6, "s": 4, "q": 4, "t": 2, "a": 7, "z": 0}


def spell(d):
    """Every letter and number on its own, with a space between: SVG allows them run together, other readers do not."""
    out, i, cmd = [], 0, ""
    while i < len(d):
        ch = d[i]
        if ch in " ,\n\t":
            i += 1
        elif ch.isalpha():
            cmd = ch
            out.append(ch)
            i += 1
            n = 0
        elif cmd.lower() == "a" and n % 7 in (3, 4):
            out.append(ch)
            i += 1
            n += 1
        else:
            m = NUMBER.match(d, i)
            x = float(m.group())
            out.append(f"{x:g}" if x else "0")
            i = m.end()
            n += 1
    return " ".join(out)


def icons():
    """Each is one outline in the colour of the words around it, and for some a second one: the inside, for a wash of that colour."""
    ts = (ROOT / "src" / "components" / "icons" / "drawn.ts").read_text(encoding="utf-8")
    return {n: [spell(d) for d in re.findall(r"'([^']*)'", row)] for n, row in re.findall(r"^  (\w+): \[(.*?)\],?$", ts, re.M)}


def windows():
    a = WIN / "Assets"
    a.mkdir(parents=True, exist_ok=True)
    for n in DRAWINGS + STICKERS:
        im = drawing(n, 224)
        (im if n == "logo" else small(im)).save(a / f"{n}.png", optimize=True)     # the painted apple needs all its colours
        if n in DRAWINGS:
            small(silhouette(im.resize((176, 176), Image.LANCZOS)), 32).save(a / f"{n}-shadow.png", optimize=True)
    small(Image.open(ROOT / "public" / "artwork" / "cafe.png").convert("RGBA")).save(a / "cafe.png", optimize=True)
    icon(a / "appledhd.ico")
    drawing("logo", 256).save(a / "appledhd.png", optimize=True)
    fonts(a)
    rows = "\n".join(f'        ["{k}"] = [{", ".join(chr(34) + d + chr(34) for d in v)}],' for k, v in sorted(icons().items()))
    (WIN / "Icons.cs").write_text(f"""namespace AppleDHD;

/// The small one-colour signs, painted with the brush the drawings have, on a 240 by 240 grid: the line, and for some the inside.
/// Made by apps/assets.py from src/components/icons/drawn.ts; change them there.
public static class Icons
{{
    public static readonly Dictionary<string, string[]> Paths = new()
    {{
{rows}
    }};
}}
""", encoding="utf-8")


def android():
    """The same, by the names Android allows, and larger: a phone shows more points to the inch."""
    pics, letters = DROID / "res" / "drawable-nodpi", DROID / "res" / "font"
    for d in (pics, letters):
        d.mkdir(parents=True, exist_ok=True)
    for n in DRAWINGS + STICKERS:
        im = drawing(n, 320)
        to = "art_" + n.replace("-", "_")
        (im if n == "logo" else small(im)).save(pics / f"{to}.png", optimize=True)
        if n in DRAWINGS:
            small(silhouette(im.resize((224, 224), Image.LANCZOS)), 32).save(pics / f"{to}_shadow.png", optimize=True)
    small(Image.open(ROOT / "public" / "artwork" / "cafe.png").convert("RGBA")).save(pics / "art_cafe.png", optimize=True)
    for f, to in (("Fredoka-Bold", "show"), ("Fredoka-SemiBold", "soft"), ("Nunito-Bold", "text"), ("Nunito-ExtraBold", "strong"), ("PatrickHand-Regular", "hand")):
        (letters / f"{to}.ttf").write_bytes((WIN / "Assets" / f"{f}.ttf").read_bytes())
    rows = "\n".join(f'    "{k}" to arrayOf({", ".join(chr(34) + d + chr(34) for d in v)}),' for k, v in sorted(icons().items()))
    (DROID / "kotlin" / "com" / "appledhd" / "planner" / "Icons.kt").write_text(f"""package com.appledhd.planner

/** The small one-colour signs, painted with the brush the drawings have, on a 240 by 240 grid: the line, and for some the inside. Made by apps/assets.py from src/components/icons/drawn.ts; change them there. */
val ICONS: Map<String, Array<String>> = mapOf(
{rows}
)
""", encoding="utf-8")


def ios():
    """The same again for iPhone and iPad. SwiftUI only ever adds room between lines, so the letters get lines of one height, a quarter more than their size, and the app adds the rest."""
    app = ROOT / "apps" / "ios" / "App"
    pics, letters, mark = app / "Art", app / "Fonts", app / "Assets.xcassets"
    for d in (pics, letters, mark / "AppIcon.appiconset", mark / "wall.colorset"):
        d.mkdir(parents=True, exist_ok=True)
    for n in DRAWINGS + STICKERS:
        im = drawing(n, 320)
        (im if n == "logo" else small(im)).save(pics / f"{n}.png", optimize=True)
        if n in DRAWINGS:
            small(silhouette(im.resize((224, 224), Image.LANCZOS)), 32).save(pics / f"{n}-shadow.png", optimize=True)
    small(Image.open(ROOT / "public" / "artwork" / "cafe.png").convert("RGBA")).save(pics / "cafe.png", optimize=True)
    for f, to in (("Fredoka-Bold", "DhdShow"), ("Fredoka-SemiBold", "DhdSoft"), ("Nunito-Bold", "DhdText"), ("Nunito-ExtraBold", "DhdStrong"), ("PatrickHand-Regular", "DhdHand")):
        t = TTFont(WIN / "Assets" / f"{f}.ttf")
        em, up, down = t["head"].unitsPerEm, t["hhea"].ascent, -t["hhea"].descent
        up = round(up + (1.25 * em - up - down) / 2)
        t["hhea"].ascent = t["OS/2"].sTypoAscender = up
        t["hhea"].descent = t["OS/2"].sTypoDescender = up - round(1.25 * em)
        t["hhea"].lineGap = t["OS/2"].sTypoLineGap = 0
        t.save(letters / f"{to}.ttf")
    # The system cuts the corners itself and allows no see-through, so the apple stands on the wall of the first look.
    face = Image.new("RGB", (1024, 1024), "#f7c9ae")
    im = Image.open(ROOT / "public" / "logo.png").convert("RGBA").resize((820, 820), Image.LANCZOS)
    face.paste(im, (102, 102), im)
    face.save(mark / "AppIcon.appiconset" / "icon.png", optimize=True)
    info = '"info" : { "author" : "xcode", "version" : 1 }'
    (mark / "Contents.json").write_text("{ " + info + " }\n", encoding="utf-8")
    (mark / "AppIcon.appiconset" / "Contents.json").write_text('{ "images" : [ { "filename" : "icon.png", "idiom" : "universal", "platform" : "ios", "size" : "1024x1024" } ], ' + info + " }\n", encoding="utf-8")
    parts = ", ".join(f'"{k}" : "0x{v}"' for k, v in (("red", "FA"), ("green", "E5"), ("blue", "D8"))) + ', "alpha" : "1.000"'
    (mark / "wall.colorset" / "Contents.json").write_text('{ "colors" : [ { "idiom" : "universal", "color" : { "color-space" : "srgb", "components" : { ' + parts + " } } } ], " + info + " }\n", encoding="utf-8")      # behind the app while it opens
    rows = "\n".join(f'    "{k}": [{", ".join(chr(34) + d + chr(34) for d in v)}],' for k, v in sorted(icons().items()))
    (app / "Icons.swift").write_text(f"""/// The small one-colour signs, painted with the brush the drawings have, on a 240 by 240 grid: the line, and for some the inside. Made by apps/assets.py from src/components/icons/drawn.ts; change them there.
let ICONS: [String: [String]] = [
{rows}
]
""", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    asked = sys.argv[1:] or ["windows", "android", "ios"]
    if "windows" in asked and not (ROOT / "out" / "_next").exists():
        sys.exit("run npm run build first: the letters come from the web build")
    for name in ("windows", "android", "ios"):              # the other two take their letters from the first
        if name in asked:
            {"windows": windows, "android": android, "ios": ios}[name]()
