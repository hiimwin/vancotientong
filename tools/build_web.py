#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
build_web.py — Gom ban web hoan chinh vao public/ de deploy len Firebase Hosting.

public/
  index.html, style.css, game.js, vendor/pixi.min.js
  assets/database.json
  assets/processed/*.png
  assets/backgrounds/*.png

KHONG chep assets/raw/ (anh goc nang, chi dung de cat).

  python tools/build_web.py
  python tools/build_web.py --optimize      (nen PNG luon sau khi chep)
"""

import argparse
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_WEB = os.path.join(ROOT, "prototype_web")
PUBLIC = os.path.join(ROOT, "public")


def copy_tree(src, dst, exts=None):
    n = 0
    if not os.path.isdir(src):
        return 0
    os.makedirs(dst, exist_ok=True)
    for name in os.listdir(src):
        s, d = os.path.join(src, name), os.path.join(dst, name)
        if os.path.isdir(s):
            n += copy_tree(s, d, exts)
        elif exts is None or name.lower().endswith(exts):
            shutil.copy2(s, d); n += 1
    return n


def main():
    ap = argparse.ArgumentParser(description="Dung ban web vao public/")
    ap.add_argument("--optimize", action="store_true", help="nen PNG sau khi chep")
    args = ap.parse_args()

    # 1. cap nhat database theo tai nguyen thuc te
    print("1) Cap nhat database ...")
    subprocess.check_call([sys.executable, "-I",
                           os.path.join(ROOT, "tools", "build_database.py")], cwd=ROOT)

    # 2. don public/ cu
    if os.path.isdir(PUBLIC):
        shutil.rmtree(PUBLIC)
    os.makedirs(PUBLIC)

    # 3. chep ban web
    print("\n2) Chep ban web ...")
    nweb = copy_tree(SRC_WEB, PUBLIC)
    print("   %d file tu prototype_web/" % nweb)

    # 4. chep tai nguyen (khong lay raw/)
    adst = os.path.join(PUBLIC, "assets")
    os.makedirs(adst, exist_ok=True)
    shutil.copy2(os.path.join(ROOT, "assets", "database.json"),
                 os.path.join(adst, "database.json"))
    npro = copy_tree(os.path.join(ROOT, "assets", "processed"),
                     os.path.join(adst, "processed"), (".png",))
    nbg = copy_tree(os.path.join(ROOT, "assets", "backgrounds"),
                    os.path.join(adst, "backgrounds"), (".png",))
    print("   %d anh processed/, %d anh backgrounds/" % (npro, nbg))

    # 5. nen PNG
    if args.optimize:
        print("\n3) Nen PNG ...")
        subprocess.check_call([sys.executable, "-I",
                               os.path.join(ROOT, "tools", "optimize_png.py"),
                               "--dir", adst], cwd=ROOT)

    total = sum(os.path.getsize(os.path.join(r, f))
                for r, _, fs in os.walk(PUBLIC) for f in fs)
    count = sum(len(fs) for _, _, fs in os.walk(PUBLIC))
    print("\nXong: public/  %d file, %.2f MB" % (count, total / 1048576))
    print("Deploy: firebase deploy --only hosting")


if __name__ == "__main__":
    main()
