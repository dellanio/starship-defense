"""Turn the Codex card art (art/cards/raw/*.png, prompts in art/cards/PROMPTS.md) into the light WebP files the game loads.

Usage: python -I tools/make_card_art.py

- Illustrations (every raw file not named emblem-*): opaque painted squares on a dark backdrop, scaled to ILLU px, lossy WebP within ILLU_KB.
- Emblems (emblem-<family>.png): stencils on a flat white backdrop. The backdrop is flood-filled from the border (so white inside the
  insignia stays), the cut is cropped to the insignia, centred in a square with a small margin, scaled to EMBLEM px, WebP with alpha.
Writes src/assets/cards/<name>.webp; the card art module (src/ui/cardArt.ts) finds them by file name.
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

RAW = Path("art/cards/raw")
OUT = Path("src/assets/cards")
ILLU, ILLU_KB = 224, 30
EMBLEM, EMBLEM_KB, MARGIN = 96, 12, 0.06


def save_webp(img: Image.Image, path: Path, limit_kb: int) -> int:
    """Lossy WebP, stepping the quality down until the file fits the limit."""
    for quality in range(86, 30, -6):
        img.save(path, "WEBP", quality=quality, method=6)
        size = path.stat().st_size
        if size <= limit_kb * 1024:
            return size
    return size


def illustration(src: Path) -> Image.Image:
    return Image.open(src).convert("RGB").resize((ILLU, ILLU), Image.LANCZOS)


def emblem(src: Path) -> Image.Image:
    rgb = np.array(Image.open(src).convert("RGB"))
    h, w = rgb.shape[:2]
    # Flood the near-white backdrop from every border pixel that is backdrop.
    mask = np.zeros((h + 2, w + 2), np.uint8)
    flags = 4 | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE | (255 << 8)
    work = rgb.copy()
    for x in range(0, w, 8):
        for y in (0, h - 1):
            if mask[y + 1, x + 1] == 0 and work[y, x].min() > 225:
                cv2.floodFill(work, mask, (x, y), (0, 0, 0), (18, 18, 18), (18, 18, 18), flags)
    for y in range(0, h, 8):
        for x in (0, w - 1):
            if mask[y + 1, x + 1] == 0 and work[y, x].min() > 225:
                cv2.floodFill(work, mask, (x, y), (0, 0, 0), (18, 18, 18), (18, 18, 18), flags)
    alpha = 255 - mask[1:-1, 1:-1]
    # Soften the cut edge by a pixel so the stencil does not look jagged once scaled down.
    alpha = cv2.GaussianBlur(cv2.erode(alpha, np.ones((3, 3), np.uint8)), (3, 3), 0)
    ys, xs = np.nonzero(alpha > 16)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgba = np.dstack([rgb, alpha])[y0:y1, x0:x1]
    side = int(max(y1 - y0, x1 - x0) * (1 + 2 * MARGIN))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(Image.fromarray(rgba, "RGBA"), ((side - (x1 - x0)) // 2, (side - (y1 - y0)) // 2))
    return canvas.resize((EMBLEM, EMBLEM), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for src in sorted(RAW.glob("*.png")):
        name = src.stem
        if name.startswith("emblem-"):
            size = save_webp(emblem(src), OUT / f"{name}.webp", EMBLEM_KB)
        else:
            size = save_webp(illustration(src), OUT / f"{name}.webp", ILLU_KB)
        print(f"{name}: {size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
