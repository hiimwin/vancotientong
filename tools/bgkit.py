#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
bgkit.py — Loi xu ly tach nen dung chung cho ca pipeline.

Da kiem chung tren anh mau: giu nguyen do day vien den, khong de lai halo trang,
va KHONG xoa nham cac mang trang nam ben trong nhan vat (long Bach Ho, ao trang, rang).
"""

import cv2
import numpy as np


# ---------------------------------------------------------------- I/O Unicode
def imread_unicode(path, flags=cv2.IMREAD_COLOR):
    """cv2.imread khong doc duoc duong dan Unicode tren Windows -> doc qua numpy."""
    data = np.fromfile(path, dtype=np.uint8)
    if data.size == 0:
        raise IOError("Khong doc duoc file: %s" % path)
    img = cv2.imdecode(data, flags)
    if img is None:
        raise IOError("Khong decode duoc anh: %s" % path)
    return img


def imwrite_unicode(path, img):
    import os
    ok, buf = cv2.imencode(os.path.splitext(path)[1], img)
    if not ok:
        raise IOError("Khong encode duoc anh: %s" % path)
    buf.tofile(path)


# ------------------------------------------------------------- mask tien ich
def largest_components(mask, min_area_ratio=0.0008):
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    total = mask.shape[0] * mask.shape[1]
    out = np.zeros_like(mask)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= total * min_area_ratio:
            out[labels == i] = 255
    return out


def fill_internal_holes(fg):
    """Lap cac lo thung nam hoan toan ben trong foreground (khe ho do nhieu JPEG)."""
    h, w = fg.shape
    inv = cv2.bitwise_not(fg)
    ff = inv.copy()
    m = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(ff, m, (0, 0), 0)
    return cv2.bitwise_or(fg, ff)


def mark_enclosed_bg(bgr, fg, tol_tight=10, min_area_ratio=0.00035, max_std=6.0):
    """Xoa vung NEN BI BAO KIN (khoang trong trong vong day lua, quai ao, ke chan).

    Phan biet voi mang trang CUA nhan vat bang 3 dieu kien:
      * rat sat trang tuyet doi (nen JPEG do ~254.7, long trang sang nhat chi ~240)
      * do lech chuan mau cuc thap (long trang co van -> std cao)
      * duoc VIEN DEN bao quanh (highlight tren than thi duoc mau sang bao quanh)
    """
    white = np.all(bgr >= (255 - tol_tight), axis=2).astype(np.uint8) * 255
    cand = cv2.bitwise_and(white, fg)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(cand, connectivity=8)
    total = bgr.shape[0] * bgr.shape[1]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))

    out = fg.copy()
    removed = 0
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < total * min_area_ratio:
            continue
        comp = labels == i
        if gray[comp].std() > max_std:
            continue
        comp_u8 = comp.astype(np.uint8) * 255
        ring = cv2.subtract(cv2.dilate(comp_u8, k5, iterations=2), comp_u8) > 0
        if ring.sum() == 0 or gray[ring].mean() > 140:
            continue
        out[comp] = 0
        removed += 1
    return out, removed


# --------------------------------------------------------------- tach nen
def build_bg_mask_white(bgr, tol=26):
    """Flood-fill tu 4 mep anh -> mask nen (255 = nen)."""
    h, w = bgr.shape[:2]
    work = bgr.copy()
    ffmask = np.zeros((h + 2, w + 2), np.uint8)
    # FIXED_RANGE: so mau voi PIXEL MAM (mau nen), khong so voi pixel ke ben.
    # Thieu co nay, flood-fill bo dan qua vien rang cua va an ca than nhan vat.
    flags = (4 | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE | (255 << 8))
    lo = up = (tol,) * 3

    seeds = []
    step = max(1, min(h, w) // 64)
    for x in range(0, w, step):
        seeds += [(x, 0), (x, h - 1)]
    for y in range(0, h, step):
        seeds += [(0, y), (w - 1, y)]

    for (x, y) in seeds:
        if bgr[y, x].min() < 200:      # chi gieo mam tai pixel thuc su la nen
            continue
        if ffmask[y + 1, x + 1]:
            continue
        cv2.floodFill(work, ffmask, (x, y), 0, lo, up, flags)
    return ffmask[1:-1, 1:-1]


def alpha_from_white(bgr):
    f = bgr.astype(np.float32)
    a = (255.0 - f.min(axis=2)) / 255.0
    return np.clip(a * 1.35, 0.0, 1.0)


def process_sprite(bgr, tol=26, feather=1.2, verbose=True):
    """Tra ve alpha float [0..1] cho anh nen TRANG."""
    bg = build_bg_mask_white(bgr, tol=tol)
    fg = cv2.bitwise_not(bg)

    k3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, k3, iterations=1)
    fg = largest_components(fg, 0.0008)
    fg = fill_internal_holes(fg)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, k3, iterations=1)
    fg, n_enc = mark_enclosed_bg(bgr, fg)
    if verbose and n_enc:
        print("       (xoa %d vung nen bi bao kin)" % n_enc)

    core = cv2.erode(fg, k3, iterations=1).astype(np.float32) / 255.0
    outer = cv2.dilate(fg, k3, iterations=1).astype(np.float32) / 255.0
    band = np.clip(outer - core, 0.0, 1.0)

    soft = cv2.GaussianBlur(fg.astype(np.float32) / 255.0, (0, 0), feather)
    est = alpha_from_white(bgr)

    alpha = np.clip(core + band * np.minimum(soft, est), 0.0, 1.0)
    alpha[outer < 0.5] = 0.0
    return alpha


def process_vfx(bgr, gamma=0.85, floor=6):
    """Tra ve alpha float [0..1] cho anh nen DEN (hieu ung, blend Additive)."""
    lum = bgr.astype(np.float32).max(axis=2)
    lum = np.where(lum <= floor, 0.0, lum)
    return np.clip((lum / 255.0) ** gamma, 0.0, 1.0)


def defringe(bgr, alpha, opaque_thr=0.92):
    """Gan mau cua pixel DUC gan nhat cho pixel ban trong suot -> triet tieu halo."""
    opaque = (alpha >= opaque_thr).astype(np.uint8)
    if opaque.sum() == 0:
        return bgr
    inv = (1 - opaque).astype(np.uint8)
    _, labels = cv2.distanceTransformWithLabels(
        inv, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)

    ys, xs = np.nonzero(opaque)
    lut = np.zeros((labels.max() + 1, 2), np.int32)
    lut[labels[ys, xs], 0] = ys
    lut[labels[ys, xs], 1] = xs
    nearest = bgr[lut[labels, 0], lut[labels, 1]]

    blend = np.clip(alpha / opaque_thr, 0.0, 1.0)[..., None]
    out = nearest.astype(np.float32) * (1.0 - blend) + bgr.astype(np.float32) * blend
    out[opaque == 1] = bgr[opaque == 1]
    return np.clip(out, 0, 255).astype(np.uint8)


def cutout(bgr, mode="sprite", tol=26, verbose=True):
    """Tien ich mot buoc: anh BGR -> anh RGBA da tach nen.

    VFX KHONG de-fringe: de-fringe thay mau pixel ban trong suot bang mau pixel
    duc gan nhat, viec do se pha nat dai sang chuyen mau (loi sang trang -> ria
    do sam) von la thu lam nen do ruc khi blend Additive/Screen. Voi VFX ta giu
    nguyen RGB goc va chi lay alpha theo do sang.
    """
    if mode == "vfx":
        alpha = process_vfx(bgr)
        return np.dstack([bgr, (alpha * 255.0 + 0.5).astype(np.uint8)])

    alpha = process_sprite(bgr, tol=tol, verbose=verbose)
    rgb = defringe(bgr, alpha)
    return np.dstack([rgb, (alpha * 255.0 + 0.5).astype(np.uint8)])
