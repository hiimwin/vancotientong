#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
grab.py — Lay anh VUA TAI VE tu thu muc Downloads, dat ten chuan vao assets/raw/
va chay luon buoc tach nen + cat cum.

Dung sau moi lan bam tai ve tren Google Flow:
  python tools/grab.py --sheet sheet_char_thuy --expect 3 --canvas 512 ^
      --names char_thuy_01_t1,char_thuy_01_t2,char_thuy_01_t3

Tuy chon:
  --mode vfx        anh nen den (hieu ung)
  --max-age 300     chi nhan file tai ve trong 300 giay gan day (mac dinh 300)
  --no-split        chi chep vao raw/, khong cat
"""

import argparse
import glob
import os
import shutil
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")
RAW = os.path.join(ROOT, "assets", "raw")
DOWNLOADS = os.path.join(os.path.expanduser("~"), "Downloads")


def newest_download(max_age, exts=(".png", ".jpg", ".jpeg", ".webp")):
    now = time.time()
    best, best_t = None, 0.0
    for f in glob.glob(os.path.join(DOWNLOADS, "*")):
        if not f.lower().endswith(exts) or not os.path.isfile(f):
            continue
        t = os.path.getmtime(f)
        if now - t > max_age:
            continue
        if t > best_t:
            best, best_t = f, t
    return best, best_t


def main():
    ap = argparse.ArgumentParser(description="Lay anh moi tai ve -> raw/ -> cat cum")
    ap.add_argument("--sheet", required=True, help="ten file sheet trong raw/ (khong duoi)")
    ap.add_argument("--names", help="ten cac file dau ra, cach nhau bang dau phay")
    ap.add_argument("--expect", type=int, help="so cum mong doi")
    ap.add_argument("--canvas", type=int, default=512)
    ap.add_argument("--mode", choices=["sprite", "vfx"], default="sprite")
    ap.add_argument("--min-gap", type=float, default=0.015)
    ap.add_argument("--max-age", type=int, default=1800, help="tuoi toi da cua file (giay)")
    ap.add_argument("--no-split", action="store_true")
    ap.add_argument("--extra", default="", help="tham so them cho process_sheets.py")
    args = ap.parse_args()

    src, mtime = newest_download(args.max_age)
    if not src:
        sys.exit("[LOI] Khong thay anh nao tai ve trong %d giay qua.\n"
                 "      Kiem tra lai da bam Tai xuong -> 1K tren Google Flow chua."
                 % args.max_age)

    age = int(time.time() - mtime)
    ext = os.path.splitext(src)[1].lower()
    dst = os.path.join(RAW, args.sheet + "_raw" + ext)
    os.makedirs(RAW, exist_ok=True)
    shutil.copy2(src, dst)
    print("Nguon : %s  (tai ve %ds truoc)" % (os.path.basename(src), age))
    print("Luu   : assets/raw/%s" % os.path.basename(dst))

    if args.no_split:
        return
    if not args.names or args.expect is None:
        sys.exit("[LOI] Can --names va --expect de cat (hoac dung --no-split).")

    cmd = [sys.executable, "-I", os.path.join(TOOLS, "process_sheets.py"),
           "--in", dst, "--names", args.names, "--expect", str(args.expect),
           "--canvas", str(args.canvas), "--mode", args.mode,
           "--min-gap", str(args.min_gap)]
    if args.mode == "vfx":
        cmd.append("--no-bottom-anchor")
    if args.extra:
        cmd += args.extra.split()
    print("")
    sys.exit(subprocess.call(cmd, cwd=ROOT))


if __name__ == "__main__":
    main()
