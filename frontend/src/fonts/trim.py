"""Makes the font files here (ADR 0073): the package's, without the weights and widths no page uses.

    pip install fonttools==4.69.1 brotli==1.2.1
    python src/fonts/trim.py        (from frontend/, after npm ci)

Run it again after a new version of the font packages, or to keep more: change LIMITS and the
ranges in fonts.css together (fonts.test.ts compares them with the CSS).
"""

from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = Path(__file__).parent
PACKAGES = HERE.parent.parent / "node_modules" / "@fontsource-variable"

UPRIGHT = {"wght": (400, 900), "wdth": (100, None)}
# The italic is never set wide.
ITALIC = {"wght": (400, 900), "wdth": 100}
LIMITS = [
    ("archivo", "normal", UPRIGHT),
    ("roboto-serif", "normal", UPRIGHT),
    ("roboto-serif", "italic", ITALIC),
]

for package, style, limits in LIMITS:
    for letters in ("latin", "latin-ext"):
        name = f"{package}-{letters}-wdth-{style}.woff2"
        source = PACKAGES / package / "files" / name
        # recalcTimestamp: the same files give the same result.
        font = TTFont(source, recalcTimestamp=False)
        font = instancer.instantiateVariableFont(font, limits)
        font.flavor = "woff2"
        target = HERE / name.replace("-wdth", "")
        font.save(target)
        print(f"{target.name}: {source.stat().st_size} -> {target.stat().st_size} bytes")
