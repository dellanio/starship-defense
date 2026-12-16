"""Cut the tower reference images into dock icons: one transparent WebP per tower kind in src/assets/icons/towers/.

Usage: python -I tools/make_tower_icons.py [--sheet <preview.png>]

Sources (art/towers/README.md): the eleven checkerboard images already have a clean RGBA cut in art/towers/clean/ (tools/clean_checker.py);
the nine on a solid backdrop (grey, black or white, softly shaded) are cut here: the backdrop is fitted as a smooth field from the picture's
outer ring and whatever is close to it and touches the border goes. Two have a cast shadow or light wing tips close to the backdrop's grey
(the jet and the Ricochet) and are cut by GrabCut seeded from the same field. The Ricochet (`arc`), the one legacy tower outside the 20-tower
catalog, comes from its Meshy reference render.
Each cut is cropped to the subject, centred in a square with a small margin and scaled to SIZE px, then written as lossy WebP with alpha.
The file names are the tower kinds of src/sim/config.ts (kinds that are not in the game yet are ready for when they arrive).
"""
import glob
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

SIZE = 160
MARGIN = 0.05
OUT = Path("src/assets/icons/towers")

# kind -> (catalog number, how the background goes, tolerance for the flood fill, pixels to eat from the edge)
SOURCES: dict[str, tuple[str, str, int, int]] = {
    "pulse": ("01", "clean", 0, 0),
    "flak": ("02", "clean", 0, 0),
    "disc": ("03", "clean", 0, 0),
    "polymer": ("04", "clean", 0, 0),
    "cryo": ("05", "solid", 14, 1),
    "nova": ("06", "clean", 0, 0),
    "rail": ("07", "solid", 14, 1),
    "mortar": ("08", "clean", 0, 0),
    "vulcan": ("09", "clean", 0, 0),
    "drone": ("10", "solid", 14, 1),
    "gunship": ("11", "solid", 14, 1),
    "incin": ("12", "solid", 14, 1),
    "plasma": ("13", "clean", 0, 0),
    "optical": ("14", "clean", 0, 0),
    "tesla": ("15", "solid", 14, 1),
    "overclock": ("16", "solid", 16, 2),
    "extractor": ("17", "clean", 0, 0),
    "mines": ("18", "solid", 14, 1),
    "radar": ("19", "solid", 14, 1),
    "engineer": ("20", "clean", 0, 0),
}
# Not in the 20-tower catalog: the Ricochet's own reference render (black backdrop).
EXTRA = {"arc": ("art/meshy/reference/towers/render-ricochet/image_0.png", 14, 1)}


def find(folder: str, number: str) -> str:
    hits = glob.glob(f"art/towers/{folder}/{number}-*.png")
    if len(hits) != 1:
        raise SystemExit(f"expected one image for #{number} in art/towers/{folder}, found {hits}")
    return hits[0]


def backdrop(rgb: np.ndarray) -> np.ndarray:
    """The shaded backdrop as a smooth field: a quadratic fitted, per channel, to the outer ring of the picture (twice, the second time without the ring pixels the subject touches)."""
    h, w, _ = rgb.shape
    ring = max(8, int(0.03 * min(h, w)))
    on_ring = np.zeros((h, w), bool)
    on_ring[:ring] = on_ring[-ring:] = True
    on_ring[:, :ring] = on_ring[:, -ring:] = True
    ys, xs = np.mgrid[0:h, 0:w]
    u, v = xs / w - 0.5, ys / h - 0.5
    terms = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], axis=-1)
    field = np.zeros((h, w, 3), np.float32)
    for c in range(3):
        use = on_ring.copy()
        for _ in range(2):
            coef, *_ = np.linalg.lstsq(terms[use], rgb[..., c][use].astype(np.float64), rcond=None)
            fit = terms @ coef
            resid = np.abs(rgb[..., c] - fit)
            use = on_ring & (resid < max(4.0, 3 * np.median(resid[on_ring])))
        field[..., c] = fit
    return field


def cut_solid(rgb: np.ndarray, tol: int, eat: int) -> np.ndarray:
    """Alpha for a subject on a softly shaded solid backdrop: whatever is within `tol` of the fitted backdrop and connected to the border is backdrop."""
    smooth = cv2.GaussianBlur(rgb, (0, 0), 1.0).astype(np.float32)
    near = (np.abs(smooth - backdrop(rgb)).max(axis=2) < tol).astype(np.uint8)
    count, labels = cv2.connectedComponents(near, connectivity=4)
    edge = np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])
    background = np.isin(labels, np.unique(edge[edge > 0]))
    subject = (~background).astype(np.uint8)
    # Keep only the large pieces of the subject (drops specks) and close pinholes.
    count, labels, stats, _ = cv2.connectedComponentsWithStats(subject, connectivity=8)
    keep = [i for i in range(1, count) if stats[i, cv2.CC_STAT_AREA] > 1500]
    subject = np.isin(labels, keep).astype(np.uint8)
    subject = cv2.morphologyEx(subject, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    if eat:
        subject = cv2.erode(subject, np.ones((2 * eat + 1, 2 * eat + 1), np.uint8))
    alpha = cv2.GaussianBlur(subject.astype(np.float32) * 255, (0, 0), 0.9)
    return np.clip(alpha, 0, 255).astype(np.uint8)


def cut_grab(rgb: np.ndarray, sure_bg: int, sure_fg: int, eat: int) -> np.ndarray:
    """GrabCut at 640 px: the border-connected backdrop is certain background, what is far from the fitted backdrop is certain subject, the rest is left to the colour models.
    Bays the cut opened in the subject (the dark inside of a muzzle matches a black backdrop) are put back from the plain cut."""
    h, w, _ = rgb.shape
    scale = 640 / max(h, w)
    small = cv2.resize(rgb, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_AREA)
    dist = np.abs(cv2.GaussianBlur(small, (0, 0), 1.0).astype(np.float32) - backdrop(small)).max(axis=2)
    count, labels = cv2.connectedComponents((dist < sure_bg).astype(np.uint8), connectivity=4)
    edge = np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])
    mask = np.full(small.shape[:2], cv2.GC_PR_FGD, np.uint8)
    mask[dist < sure_fg] = cv2.GC_PR_BGD
    mask[np.isin(labels, np.unique(edge[edge > 0]))] = cv2.GC_BGD
    core = cv2.erode((dist >= sure_fg * 2.2).astype(np.uint8), np.ones((5, 5), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
    mask[np.isin(labels, [i for i in range(1, count) if stats[i, cv2.CC_STAT_AREA] > 300])] = cv2.GC_FGD
    cv2.grabCut(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    subject = ((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(subject, connectivity=8)
    subject = np.isin(labels, [i for i in range(1, count) if stats[i, cv2.CC_STAT_AREA] > 400]).astype(np.uint8)
    plain = (cut_solid(small, 14, 0) > 127).astype(np.uint8)
    subject |= cv2.morphologyEx(subject, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)) & plain
    subject = (cv2.resize(subject, (w, h), interpolation=cv2.INTER_LINEAR) > 0.5).astype(np.uint8)
    if eat:
        subject = cv2.erode(subject, np.ones((2 * eat + 1, 2 * eat + 1), np.uint8))
    return np.clip(cv2.GaussianBlur(subject.astype(np.float32) * 255, (0, 0), 1.1), 0, 255).astype(np.uint8)


# Cut by GrabCut instead: (certain background distance, certain subject distance, pixels to eat).
GRAB = {"drone": (8, 22, 1), "arc": (8, 22, 1)}


def load_rgba(kind: str) -> Image.Image:
    if kind in EXTRA:
        path, tol, eat = EXTRA[kind]
        rgb = np.array(Image.open(path).convert("RGB"))
    else:
        number, how, tol, eat = SOURCES[kind]
        if how == "clean":
            return Image.open(find("clean", number)).convert("RGBA")
        rgb = np.array(Image.open(find("png", number)).convert("RGB"))
    alpha = cut_grab(rgb, *GRAB[kind]) if kind in GRAB else cut_solid(rgb, tol, eat)
    return Image.fromarray(np.dstack([rgb, alpha]), "RGBA")


def icon(img: Image.Image) -> Image.Image:
    box = img.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
    if box is None:
        raise SystemExit("empty cut")
    img = img.crop(box)
    side = max(img.size)
    inner = round(SIZE * (1 - 2 * MARGIN))
    scale = inner / side
    img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2))
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    kinds = list(SOURCES) + list(EXTRA)
    tiles: list[tuple[str, Image.Image]] = []
    total = 0
    for kind in kinds:
        tile = icon(load_rgba(kind))
        path = OUT / f"{kind}.webp"
        tile.save(path, "WEBP", quality=86, alpha_quality=92, method=6)
        total += path.stat().st_size
        tiles.append((kind, tile))
        print(f"{kind:10s} {path.stat().st_size / 1024:5.1f} KB")
    print(f"{len(kinds)} icons, {total / 1024:.0f} KB in all")
    if "--sheet" in sys.argv:
        sheet_path = sys.argv[sys.argv.index("--sheet") + 1]
        cols = 7
        rows = (len(tiles) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * SIZE, rows * SIZE), (44, 52, 33))
        for i, (_, tile) in enumerate(tiles):
            sheet.paste(tile, ((i % cols) * SIZE, (i // cols) * SIZE), tile)
        sheet.save(sheet_path)


if __name__ == "__main__":
    main()
