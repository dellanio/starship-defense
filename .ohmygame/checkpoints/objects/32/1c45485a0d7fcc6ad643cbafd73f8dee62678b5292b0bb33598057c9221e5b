"""Remove a baked checkerboard "transparency" grid from a reference image and save an RGBA PNG.

Usage: python -I tools/clean_checker.py <in.png> <out.png> [tolerance]

How: sample the two checker tones from the four corners, mark every grey pixel close to either tone,
keep only the connected regions that touch the image border (so grey metal inside the tower is never touched),
grow that mask by one pixel to eat the anti-aliased fringe, and write it as alpha.
"""
import sys
from collections import Counter

import cv2
import numpy as np
from PIL import Image


def checker_tones(a: np.ndarray) -> list[tuple[int, int, int]]:
    h, w, _ = a.shape
    counts: Counter = Counter()
    for k in (a[:12, :12], a[:12, w - 12:], a[h - 12:, :12], a[h - 12:, w - 12:]):
        for p in k.reshape(-1, 3):
            counts[tuple(int(x) >> 2 << 2 for x in p)] += 1
    tones: list[tuple[int, int, int]] = []
    for tone, _ in counts.most_common():
        if all(max(abs(tone[i] - t[i]) for i in range(3)) > 12 for t in tones):
            tones.append(tone)
        if len(tones) == 2:
            break
    return tones


def main() -> None:
    src, dst = sys.argv[1], sys.argv[2]
    tol = int(sys.argv[3]) if len(sys.argv) > 3 else 14
    a = np.array(Image.open(src).convert("RGB"))
    tones = checker_tones(a)
    grey = (np.abs(a[..., 0].astype(int) - a[..., 1]) < 12) & (np.abs(a[..., 1].astype(int) - a[..., 2]) < 12)
    # Tile edges are anti-aliased, so thin lines of in-between grey separate the two tones: accept the whole
    # grey band between them (plus tolerance) and rely on border connectivity to keep metal safe.
    lo, hi = min(t[0] for t in tones) - tol, max(t[0] for t in tones) + tol
    lum = a.mean(axis=2)
    near = (lum >= lo) & (lum <= hi)
    cand = (near & grey).astype(np.uint8)
    n, labels = cv2.connectedComponents(cand, connectivity=4)
    border = set(np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))) - {0}
    bg = np.isin(labels, list(border))
    bg = cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    # drop tiny opaque specks left in the background, fill tiny holes in the subject
    keep, lab2 = cv2.connectedComponents((alpha > 0).astype(np.uint8), connectivity=8)
    sizes = np.bincount(lab2.ravel())
    big = [i for i in range(1, keep) if sizes[i] > 600]
    alpha = np.where(np.isin(lab2, big), 255, 0).astype(np.uint8)
    out = np.dstack([a, alpha])
    Image.fromarray(out, "RGBA").save(dst)
    print(f"{src}: tones={tones} background={100 * (alpha == 0).mean():.0f}% subject-components={len(big)}")


if __name__ == "__main__":
    main()
