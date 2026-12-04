#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
process_sheets.py — Tach nen + tu dong cat SPRITE SHEET ngang thanh tung file rieng.

KHONG cat tay/chan/dau. Chi cat tam anh nhieu nhan vat thanh nhieu anh
MOT NHAN VAT NGUYEN KHOI, moi anh dat tren canvas chuan de gan xuong ve sau.

Quy trinh:
  1. Tach nen trang #FFFFFF (hoac den #000000 voi VFX) bang bgkit -> RGBA, vien muot.
  2. Chieu alpha xuong truc X -> tim cac "khe trong" (cot khong co pixel nao).
     Cat tai giua khe. Cach nay gom dung ca phu kien roi rac cua cung mot nhan vat
     (phi kiem bay, dai lua) — thu ma connected-components thuan se tach nham.
  3. Loc bo cum qua nho (dom nhieu), canh bao neu so cum != --expect.
  4. Dat moi cum vao canvas vuong co dinh, giu nguyen ty le, CAN GIUA THEO CHIEU NGANG
     va SAT LE DUOI (chan nhan vat cham day) -> thuan tien dat goc xoay khi rig.

Vi du:
  python tools/process_sheets.py --in assets/raw/sheet_char_kim_raw.jpg ^
      --expect 3 --canvas 512 --names char_kim_t1,char_kim_t2,char_kim_t3

  python tools/process_sheets.py --in assets/raw/sheet_summon_raw.jpg ^
      --expect 2 --canvas 1024 --names summon_bachho,summon_thanhlong
"""

import argparse
import json
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bgkit  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "processed")
QA_DIR = os.path.join(ROOT, "docs", "qa_preview")


def find_clusters(alpha, min_gap_frac=0.015, min_width_frac=0.04, min_area_frac=0.002,
                  min_box=80):
    """Tim cac cum vat the theo chieu ngang dua tren khe trong cua alpha."""
    h, w = alpha.shape
    col = (alpha > 8).sum(axis=0)
    occupied = col > 0

    # gom cac doan lien tuc co pixel
    runs = []
    s = None
    for x in range(w):
        if occupied[x] and s is None:
            s = x
        elif not occupied[x] and s is not None:
            runs.append((s, x))
            s = None
    if s is not None:
        runs.append((s, w))
    if not runs:
        return []

    # noi hai doan ke nhau neu khe giua chung HEP (cung mot nhan vat)
    min_gap = max(4, int(w * min_gap_frac))
    merged = [list(runs[0])]
    for a, b in runs[1:]:
        if a - merged[-1][1] < min_gap:
            merged[-1][1] = b
        else:
            merged.append([a, b])

    # loc cum qua nho
    total_area = float((alpha > 8).sum()) or 1.0
    out = []
    for a, b in merged:
        if (b - a) < w * min_width_frac:
            continue
        sub = alpha[:, a:b]
        if (sub > 8).sum() < total_area * min_area_frac:
            continue
        ys = np.nonzero((sub > 8).any(axis=1))[0]
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        # Bo vung nhieu nho hon min_box x min_box px (vd watermark "AI" goc duoi phai)
        if (b - a) < min_box or (y1 - y0) < min_box:
            continue
        out.append((a, y0, b, y1))
    return out


def force_split(alpha, clusters, want, edge_guard=0.18):
    """Khi hieu ung (lua, hao quang) cua 2 nhan vat cham nhau, khong con khe trong
    nao de cat. Khi do ta cat cum RONG NHAT tai COT THUA PIXEL NHAT cua no,
    lap lai cho den khi du so cum. Vung sat hai mep cum duoc loai tru (edge_guard)
    de khong cat pham vao than nhan vat o ria."""
    clusters = [list(c) for c in clusters]
    while len(clusters) < want:
        i = max(range(len(clusters)), key=lambda k: clusters[k][2] - clusters[k][0])
        x0, y0, x1, y1 = clusters[i]
        if x1 - x0 < 160:
            break
        col = (alpha[:, x0:x1] > 8).sum(axis=0).astype(np.int32)
        g = max(8, int((x1 - x0) * edge_guard))
        inner = col[g:len(col) - g]
        if inner.size == 0:
            break
        cut = x0 + g + int(np.argmin(inner))

        parts = []
        for a, b in ((x0, cut), (cut, x1)):
            sub = alpha[:, a:b]
            ys = np.nonzero((sub > 8).any(axis=1))[0]
            xs = np.nonzero((sub > 8).any(axis=0))[0]
            if ys.size == 0 or xs.size == 0:
                parts = []
                break
            parts.append([a + int(xs.min()), int(ys.min()),
                          a + int(xs.max()) + 1, int(ys.max()) + 1])
        if len(parts) != 2:
            break
        clusters[i:i + 1] = parts
        clusters.sort(key=lambda c: c[0])
        print("       (cat cuong buc tai x=%d do hieu ung dinh nhau)" % cut)
    return [tuple(c) for c in clusters]


def place_on_canvas(rgba, size, margin=0.06, bottom_anchor=True):
    """Dat anh vao canvas vuong: giu ty le, can giua ngang, sat le duoi."""
    h, w = rgba.shape[:2]
    avail = int(size * (1.0 - margin * 2))
    scale = min(avail / float(w), avail / float(h))
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_CUBIC
    small = cv2.resize(rgba, (nw, nh), interpolation=interp)

    canvas = np.zeros((size, size, 4), np.uint8)
    x0 = (size - nw) // 2
    y0 = size - nh - int(size * margin) if bottom_anchor else (size - nh) // 2
    y0 = max(0, y0)
    canvas[y0:y0 + nh, x0:x0 + nw] = small
    return canvas, (x0, y0, nw, nh)


def main():
    ap = argparse.ArgumentParser(
        description="Tach nen + cat sprite sheet ngang thanh tung nhan vat rieng")
    ap.add_argument("--in", dest="src", required=True, help="anh sheet dau vao")
    ap.add_argument("--names", required=True,
                    help="ten file dau ra, cach nhau bang dau phay, tu TRAI sang PHAI")
    ap.add_argument("--expect", type=int, default=None, help="so cum mong doi")
    ap.add_argument("--canvas", type=int, default=512, help="canh canvas vuong (px)")
    ap.add_argument("--mode", choices=["sprite", "vfx"], default="sprite")
    ap.add_argument("--tol", type=int, default=26, help="dung sai mau nen")
    ap.add_argument("--min-gap", type=float, default=0.015,
                    help="be rong khe toi thieu de coi la ranh gioi (ty le be ngang)")
    ap.add_argument("--force", action="store_true",
                    help="neu thieu cum, cat cuong buc tai cot thua pixel nhat")
    ap.add_argument("--min-box", type=int, default=80,
                    help="bo qua cum nho hon NxN px (mac dinh 80, loai watermark 'AI')")
    ap.add_argument("--margin", type=float, default=0.06, help="le chua quanh canvas")
    ap.add_argument("--no-bottom-anchor", action="store_true",
                    help="can giua doc thay vi sat le duoi")
    ap.add_argument("--out-dir", default=OUT_DIR)
    args = ap.parse_args()

    names = [n.strip() for n in args.names.split(",") if n.strip()]
    if not os.path.exists(args.src):
        sys.exit("[LOI] Khong thay file: %s" % args.src)

    print("Doc: %s" % args.src)
    bgr = bgkit.imread_unicode(args.src)
    print("  kich thuoc goc: %dx%d" % (bgr.shape[1], bgr.shape[0]))

    rgba = bgkit.cutout(bgr, mode=args.mode, tol=args.tol)
    alpha = rgba[..., 3]

    clusters = find_clusters(alpha, min_gap_frac=args.min_gap, min_box=args.min_box)
    if args.force and args.expect and len(clusters) < args.expect:
        clusters = force_split(alpha, clusters, args.expect)
    print("  tim thay %d cum vat the" % len(clusters))
    for i, (x0, y0, x1, y1) in enumerate(clusters):
        print("    cum %d: x=%d..%d  y=%d..%d  (%dx%d)"
              % (i + 1, x0, x1, y0, y1, x1 - x0, y1 - y0))

    if args.expect is not None and len(clusters) != args.expect:
        print("\n[CANH BAO] Mong doi %d cum nhung tim thay %d." % (args.expect, len(clusters)))
        print("           Nguyen nhan thuong gap: cac nhan vat dung qua sat nhau,")
        print("           hoac co bong do / vet mau noi lien chung.")
        print("           Thu chinh --min-gap (vd 0.008 de cat manh hon, 0.03 de gom lai).")
        print("           KHONG xuat file de tranh tao asset sai.")
        qa = rgba[..., :3].copy()
        for (x0, y0, x1, y1) in clusters:
            cv2.rectangle(qa, (x0, y0), (x1, y1), (0, 0, 255), 4)
        os.makedirs(QA_DIR, exist_ok=True)
        bgkit.imwrite_unicode(os.path.join(QA_DIR, "clusters_debug.png"), qa)
        print("           Xem: docs/qa_preview/clusters_debug.png")
        sys.exit(2)

    if len(names) != len(clusters):
        sys.exit("[LOI] Co %d cum nhung --names cho %d ten." % (len(clusters), len(names)))

    os.makedirs(args.out_dir, exist_ok=True)
    report = []
    print("")
    for (x0, y0, x1, y1), nm in zip(clusters, names):
        crop = rgba[y0:y1, x0:x1]
        canvas, box = place_on_canvas(crop, args.canvas, args.margin,
                                      bottom_anchor=not args.no_bottom_anchor)
        fp = os.path.join(args.out_dir, nm + ".png")
        bgkit.imwrite_unicode(fp, canvas)

        a = canvas[..., 3]
        rec = {
            "name": nm, "file": nm + ".png",
            "canvas": [args.canvas, args.canvas],
            "source_box": [x0, y0, x1, y1],
            "placed_box": list(box),
            "opaque_px": int((a >= 235).sum()),
            "semi_px": int(((a > 20) & (a < 235)).sum()),
            "coverage_pct": round(float((a > 20).mean()) * 100.0, 2),
        }
        report.append(rec)
        print("  [OK] %-26s %dx%d  vat the %dx%d  phu %.1f%%"
              % (rec["file"], args.canvas, args.canvas, box[2], box[3], rec["coverage_pct"]))

    rp = os.path.join(args.out_dir, "_sheet_report_%s.json"
                      % os.path.splitext(os.path.basename(args.src))[0])
    with open(rp, "w", encoding="utf-8") as fh:
        json.dump({"source": args.src, "parts": report}, fh, indent=2, ensure_ascii=False)
    print("\nDa luu %d file vao %s" % (len(report), args.out_dir))


if __name__ == "__main__":
    main()
