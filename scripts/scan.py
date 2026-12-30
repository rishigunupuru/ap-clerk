"""Turns a clean PDF into one that looks like it came off an office scanner.

Usage: python3 -I scripts/scan.py clean.pdf scan.pdf
The result is a picture of the page with no text layer, so Claude has to read it by eye.
The same input always gives the same output: the random numbers are seeded by the file name.
"""
import random
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

DPI = 150


def main(source: Path, target: Path) -> None:
    rng = random.Random(target.stem)
    page = rasterise(source)
    page = add_specks(page, rng)
    page = tilt(page, rng)
    page = add_uneven_light(page, rng)
    page = page.filter(ImageFilter.GaussianBlur(0.6))
    page = add_grain(page, rng)
    # A fixed date keeps the file, and so its fingerprint, the same every time.
    fixed = time.gmtime(0)
    page.save(target, "PDF", resolution=DPI, quality=60, creationDate=fixed, modDate=fixed)


def rasterise(source: Path) -> Image.Image:
    with tempfile.TemporaryDirectory() as folder:
        picture = Path(folder) / "page"
        subprocess.run(["pdftoppm", "-r", str(DPI), "-gray", "-singlefile", source, picture], check=True)
        with Image.open(picture.with_suffix(".pgm")) as page:
            return page.convert("L")


def add_specks(page: Image.Image, rng: random.Random) -> Image.Image:
    """Dust on the glass, and two punched holes in the margin."""
    draw = ImageDraw.Draw(page)
    width, height = page.size
    for _ in range(70):
        x, y, size = rng.randrange(width), rng.randrange(height), rng.choice([1, 1, 1, 1, 2, 3])
        draw.ellipse([x, y, x + size, y + size], fill=rng.randrange(60, 190))
    for y in (height // 2 - 236, height // 2 + 236):
        draw.ellipse([20, y - 16, 52, y + 16], fill=95, outline=70)
    return page


def tilt(page: Image.Image, rng: random.Random) -> Image.Image:
    """The sheet went in one or two degrees crooked, so the scanner lid shows at the corners."""
    angle = rng.choice([-1, 1]) * rng.uniform(1.1, 1.9)
    return page.rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor=150)


def add_uneven_light(page: Image.Image, rng: random.Random) -> Image.Image:
    """Darker towards one side, and never pure white, like a tired scanner lamp."""
    dark, light = rng.randrange(196, 206), 246
    shade = Image.linear_gradient("L").rotate(rng.choice([60, 120, 240, 300]), expand=True)
    left = (shade.width - 180) // 2
    shade = shade.crop((left, left, left + 180, left + 180)).resize(page.size, Image.Resampling.BICUBIC)
    shade = shade.point(lambda value: dark + (light - dark) * value // 255)
    return ImageChops.multiply(page, shade)


def add_grain(page: Image.Image, rng: random.Random) -> Image.Image:
    grain = Image.frombytes("L", page.size, rng.randbytes(page.width * page.height))
    return ImageChops.add(page, grain.point(lambda value: value // 18), offset=-7)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
