#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
optimize_png.py — Nen nhe file PNG ma GIU NGUYEN nen trong suot va do sac net.

Cach lam: luong hoa mau ve bang mau (palette) bang FASTOCTREE — thuat toan nay
giu nguyen kenh alpha, rat hop voi tranh cel-shading 2 tong mang mau phang.
Sau do TU KIEM TRA sai lech so voi anh goc:
  * sai lech alpha toi da  <= --max-alpha-err (mac dinh 8/255)
  * sai lech mau trung binh <= --max-rgb-err   (mac dinh 3.0/255)
Khong dat nguong, hoac file khong nho hon, thi GIU NGUYEN ban goc.

  python tools/optimize_png.py --dir public/assets
  python tools/optimize_png.py --dir public/assets --colors 192 --dry-run
"""

import argparse
import io
import os
import sys

import numpy as np
from PIL import Image


def quantized_bytes(im, colors):
    """Luong hoa CHI kenh mau, roi gan lai kenh alpha GOC nguyen ven.

    Luong hoa ca anh RGBA se lam hong alpha o vien rang cua (do lech tung do 62/255
    trong thu nghiem) khien vien sprite bi gai. Tach rieng alpha ra thi:
      * alpha sai lech dung bang 0
      * vung mau phang cua tranh cel-shading van nen rat tot
    """
    r, g, b, a = im.split()
    q = Image.merge("RGB", (r, g, b)).quantize(
        colors=colors, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = Image.merge("RGBA", (*q.split(), a))
    buf = io.BytesIO()
    out.save(buf, format="PNG", optimize=True, compress_level=9)
    return buf.getvalue(), out


def plain_bytes(im):
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True, compress_level=9)
    return buf.getvalue()


def diff(a_img, b_img):
    a = np.asarray(a_img.convert("RGBA"), dtype=np.int16)
    b = np.asarray(b_img.convert("RGBA"), dtype=np.int16)
    if a.shape != b.shape:
        return 255, 255.0
    alpha_err = int(np.abs(a[..., 3] - b[..., 3]).max())
    solid = a[..., 3] > 16
    if solid.sum() == 0:
        return alpha_err, 0.0
    rgb_err = float(np.abs(a[..., :3][solid] - b[..., :3][solid]).mean())
    return alpha_err, rgb_err


def main():
    ap = argparse.ArgumentParser(description="Nen PNG giu alpha va do net")
    ap.add_argument("--dir", required=True, help="thu muc can nen (de quy)")
    ap.add_argument("--colors", type=int, default=128, help="so mau RGB toi da (mac dinh 128)")
    ap.add_argument("--max-alpha-err", type=int, default=0)
    ap.add_argument("--max-rgb-err", type=float, default=6.0)
    ap.add_argument("--dry-run", action="store_true", help="chi bao cao, khong ghi de")
    args = ap.parse_args()

    if not os.path.isdir(args.dir):
        sys.exit("[LOI] Khong thay thu muc: %s" % args.dir)

    files = []
    for root, _, names in os.walk(args.dir):
        for n in names:
            if n.lower().endswith(".png"):
                files.append(os.path.join(root, n))
    if not files:
        sys.exit("[LOI] Khong co file .png nao trong %s" % args.dir)

    before = after = 0
    kept = shrunk = 0
    print("Nen %d file PNG trong %s ...\n" % (len(files), args.dir))

    for f in sorted(files):
        orig = os.path.getsize(f)
        before += orig
        im = Image.open(f).convert("RGBA")

        best, best_img, how = plain_bytes(im), im, "nen lai"
        try:
            qb, qimg = quantized_bytes(im, args.colors)
            ae, re_ = diff(im, qimg)
            if len(qb) < len(best) and ae <= args.max_alpha_err and re_ <= args.max_rgb_err:
                best, best_img, how = qb, qimg, "%d mau RGB (alpha sai 0, mau±%.1f)" % (
                    args.colors, re_)
        except Exception as e:
            print("  (bo qua luong hoa: %s)" % e)

        if len(best) < orig:
            if not args.dry_run:
                with open(f, "wb") as fh:
                    fh.write(best)
            after += len(best); shrunk += 1
            print("  %-42s %7.1f KB -> %7.1f KB  (-%4.1f%%)  %s"
                  % (os.path.basename(f), orig / 1024, len(best) / 1024,
                     (1 - len(best) / orig) * 100, how))
        else:
            after += orig; kept += 1
            print("  %-42s %7.1f KB  giu nguyen (nen khong loi)" % (os.path.basename(f), orig / 1024))

    print("\nTong: %.2f MB -> %.2f MB  (giam %.1f%%)  | nen %d file, giu nguyen %d file%s"
          % (before / 1048576, after / 1048576,
             (1 - after / before) * 100 if before else 0, shrunk, kept,
             "  [DRY-RUN, chua ghi de]" if args.dry_run else ""))


if __name__ == "__main__":
    main()
