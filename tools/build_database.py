#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
build_database.py — Sinh assets/database.json tu DANH SACH 20 NHAN VAT co dinh,
doi chieu voi cac file thuc su DA CO trong assets/processed/.

Moi muc deu co co "available": true/false. Nho vay prototype_web chay duoc ngay
voi so tai nguyen hien co, va tu dong day du hon khi them anh moi — chi can
chay lai script nay.

  python tools/build_database.py
"""

import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROC = os.path.join(ROOT, "assets", "processed")
BG = os.path.join(ROOT, "assets", "backgrounds")
OUT = os.path.join(ROOT, "assets", "database.json")

# Khac che: A khac B -> A danh B +25%
COUNTER = {"kim": "moc", "moc": "tho", "tho": "thuy", "thuy": "hoa", "hoa": "kim"}

ELEMENTS = {
    "kim": {"label": "Kim",  "color": "#E8E8F0", "accent": "#FFD95A",
            "role": "Sat thuong don muc tieu", "summon": "bachho"},
    "moc": {"label": "Moc",  "color": "#4FBF6A", "accent": "#C8F0A0",
            "role": "Hoi phuc / Tang ich",     "summon": "thanhlong"},
    "thuy": {"label": "Thuy", "color": "#4FA8E0", "accent": "#BFE8FF",
             "role": "Khong che dien rong",    "summon": "huyenvu"},
    "hoa": {"label": "Hoa",  "color": "#E8452A", "accent": "#FFB03A",
            "role": "Sat thuong dien rong",    "summon": "chutuoc"},
    "tho": {"label": "Tho",  "color": "#A87B4A", "accent": "#E0C070",
            "role": "Do don / Khien",          "summon": "cuvien"},
}

# (id, ten, vai tro chi tiet, hp, atk, def, spd, rarity)
ROSTER = [
    ("kim_01", "Thien Kiem Tu",      "Kiem tu chu luc, bao kich cao",      980, 165, 70,  118, "SSR"),
    ("kim_02", "Bach Y Kiem Co",     "Nu song kiem, danh nhanh lien hoan", 880, 152, 64,  126, "SR"),
    ("kim_03", "Kim Cang Dao Khach", "Dai dao ban rong, chem manh",       1120, 158, 82,  96,  "SR"),
    ("kim_04", "Tu Dien Thich Khach","Sat thu doan kiem, xuyen giap",      820, 178, 56,  138, "SR"),

    ("moc_01", "Duoc Vuong Tien Tu", "Dan su chu luc, hoi mau toan doi",   900, 118, 68,  110, "SSR"),
    ("moc_02", "Thanh Truc Dao Nhan","Lao dao si, giai doc va tang ich",   940, 112, 74,  104, "SR"),
    ("moc_03", "Linh Diep Tieu Muoi","Sao truc goi buom, hoi mau theo thoi gian", 850, 108, 60, 122, "SR"),
    ("moc_04", "Van Doc Ton Gia",    "Luyen doc, gay sat thuong theo thoi gian",  890, 140, 62, 112, "SR"),

    ("thuy_01", "Huyen Bang Phu Su", "Phu chu su chu luc, dong bang dien rong", 870, 146, 62, 114, "SSR"),
    ("thuy_02", "Bich Thuy Thanh Nu","Truong ngoc, lam cham va giam phong",     860, 138, 64, 116, "SR"),
    ("thuy_03", "Han Suong Cam Su",  "Co cam tao song am bang gia",             830, 134, 58, 124, "SR"),
    ("thuy_04", "Thuong Hai Lao To", "Dinh ba hai than, day lui doi hinh",     1010, 144, 78, 100, "SR"),

    ("hoa_01", "Xich Viem Chien Than","Hoa tu chu luc, truong thuong lua",      890, 182, 58, 120, "SSR"),
    ("hoa_02", "Phuong Vu Nu De",     "Song luan lua, no dien rong",            860, 174, 60, 128, "SR"),
    ("hoa_03", "Liet Hoa Cuong Tang", "Vo tang thien truong, vua danh vua chiu", 990, 160, 74, 102, "SR"),
    ("hoa_04", "Phan Thien Tan Nhan", "Ho lo phun lua, thieu dot keo dai",      840, 176, 54, 116, "SR"),

    ("tho_01", "Ban Thach Cu Ve",    "The tu chu luc, khien da khong lo",     1350, 124, 108, 84, "SSR"),
    ("tho_02", "Khai Son Luc Si",    "Bua ta khong lo, choang muc tieu",      1240, 150, 92,  88, "SR"),
    ("tho_03", "Hau Tho Nuong Nuong","An ngoc tran son, phu khien toan doi",  1180, 118, 100, 94, "SR"),
    ("tho_04", "Thiet Giap Hanh Gia","Giap da co dai, phan sat thuong",       1420, 132, 116, 78, "SR"),
]

SUMMONS = [
    ("bachho",    "Bach Ho Kim Giap",   "kim",  "Lao ngang xuyen doi hinh, xe giap 8s"),
    ("thanhlong", "Thanh Long Moc Linh","moc",  "Mua linh khi, hoi HP toan doi 10s"),
    ("huyenvu",   "Huyen Vu Bang Quy",  "thuy", "Song bang, dong bang toan bo dich 2.5s"),
    ("chutuoc",   "Chu Tuoc Liet Diem", "hoa",  "Bien lua AoE toan san + thieu dot 6s"),
    ("cuvien",    "Son Than Cu Vien",   "tho",  "Dam dat chan dong, phu khien + khieu khich"),
]

BACKGROUNDS = [
    ("bg_01_tienson",    "Dinh Con Lon Tien Son", "spirit",  "#F6C98A"),
    ("bg_02_rungtruc",   "Tu Truc Lam",           "leaf",    "#9BD4A0"),
    ("bg_03_hoalong",    "Hoa Long Dung Nham",    "ember",   "#E8683A"),
    ("bg_04_bangcung",   "Huyen Bang Than Cung",  "snow",    "#BFE8FF"),
    ("bg_05_cophaptran", "Co Chien Truong Kiem Trung", "dust", "#C8BFA8"),
    ("bg_06_thientrieu", "Lang Tieu Thien Dien",  "feather", "#FFE9A8"),
]

VFX_SLOTS = [("vfx_%s_01" % e, e) for e in ELEMENTS]
MINIONS = ["minion_01", "minion_02", "minion_03", "minion_04"]

TIER_NAMES = {"t1": "Luyen Khi", "t2": "Kim Dan", "t3": "Hoa Than"}
TIER_MULT = {"t1": 1.0, "t2": 2.6, "t3": 7.2}


def rel(folder, name):
    """Tra ve duong dan tuong doi + co ton tai hay khong."""
    path = os.path.join(folder, name)
    sub = "backgrounds" if folder == BG else "processed"
    return "assets/%s/%s" % (sub, name), os.path.exists(path)


def main():
    chars = []
    for cid, name, role, hp, atk, dfn, spd, rarity in ROSTER:
        el = cid.split("_")[0]
        tiers = {}
        for t in ("t1", "t2", "t3"):
            p, ok = rel(PROC, "char_%s_%s.png" % (cid, t))
            m = TIER_MULT[t]
            tiers[t] = {
                "realm": TIER_NAMES[t], "sprite": p, "available": ok,
                "hp": int(hp * m), "atk": int(atk * m), "def": int(dfn * m),
            }
        sp, sok = rel(PROC, "char_%s_skill.png" % cid)
        chars.append({
            "id": cid, "name": name, "element": el, "role": role,
            "rarity": rarity, "speed": spd,
            "counters": COUNTER[el], "summon": ELEMENTS[el]["summon"],
            "tiers": tiers,
            "skill_pose": {"sprite": sp, "available": sok},
        })

    summons = []
    for sid, name, el, desc in SUMMONS:
        p, ok = rel(PROC, "summon_%s.png" % sid)
        summons.append({"id": sid, "name": name, "element": el,
                        "desc": desc, "sprite": p, "available": ok})

    vfx = []
    for vid, el in VFX_SLOTS:
        p, ok = rel(PROC, vid + ".png")
        vfx.append({"id": vid, "element": el, "sprite": p, "available": ok})

    minions = []
    for mid in MINIONS:
        p, ok = rel(PROC, mid + ".png")
        minions.append({"id": mid, "sprite": p, "available": ok})

    backgrounds = []
    for bid, name, weather, tint in BACKGROUNDS:
        p, ok = rel(BG, bid + ".png")
        backgrounds.append({"id": bid, "name": name, "weather": weather,
                            "tint": tint, "sprite": p, "available": ok})

    db = {
        "version": 1,
        "elements": ELEMENTS,
        "counter": COUNTER,
        "counter_bonus": 0.25,
        "tier_names": TIER_NAMES,
        "characters": chars,
        "summons": summons,
        "vfx": vfx,
        "minions": minions,
        "backgrounds": backgrounds,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(db, fh, indent=2, ensure_ascii=False)

    def count(items, key="available"):
        return sum(1 for i in items if i.get(key))

    tier_ready = sum(1 for c in chars for t in c["tiers"].values() if t["available"])
    print("Da ghi %s" % os.path.relpath(OUT, ROOT))
    print("  Nhan vat          : %d (anh cap da co %d/60)" % (len(chars), tier_ready))
    print("  Dang tung chieu   : %d/%d" % (count([c['skill_pose'] for c in chars]), len(chars)))
    print("  Than thu          : %d/%d" % (count(summons), len(summons)))
    print("  VFX               : %d/%d" % (count(vfx), len(vfx)))
    print("  Quai linh         : %d/%d" % (count(minions), len(minions)))
    print("  Ban do            : %d/%d" % (count(backgrounds), len(backgrounds)))


if __name__ == "__main__":
    main()
