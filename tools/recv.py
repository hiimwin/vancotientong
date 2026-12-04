#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
recv.py — May chu nho nhan anh tu trang web, thay cho nut "Tai xuong".

Ly do: nut tai xuong cua Google Flow bao da tai nhung file khong bao gio xuat
hien trong thu muc Downloads. Thay vi phu thuoc vao no, ta cho chinh trang web
fetch anh (no dang dang nhap, URL anh can cookie) roi POST thang ve day.

Chay nen:
  python tools/recv.py            # lang nghe cong 8799, ghi vao assets/raw/

Trong trang Flow, chay doan JS (xem tools/fetch_snippet.js) de day anh ve.
Chi lang nghe tren 127.0.0.1 nen khong mo ra ngoai may.
"""

import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "assets", "raw")
PORT = 8799
MAX_BYTES = 40 * 1024 * 1024


def safe_name(name):
    """Chi cho phep ten file don gian, khong cho thoat ra ngoai assets/raw."""
    name = os.path.basename(name or "")
    keep = "-_."
    name = "".join(c for c in name if c.isalnum() or c in keep)
    if not name:
        name = "untitled.png"
    if not name.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
        name += ".png"
    return name


class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        # Chromium chan trang HTTPS cong khai goi ve dia chi noi bo
        # tru khi may chu noi bo xac nhan bang header nay (Private Network Access).
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "86400")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        q = parse_qs(urlparse(self.path).query)
        name = safe_name((q.get("name") or ["untitled.png"])[0])
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BYTES:
            self.send_response(400); self._cors(); self.end_headers()
            self.wfile.write(b"bad size")
            return
        data = self.rfile.read(n)
        os.makedirs(RAW, exist_ok=True)
        path = os.path.join(RAW, name)
        with open(path, "wb") as fh:
            fh.write(data)
        print("  [NHAN] %s  (%.0f KB)" % (name, len(data) / 1024), flush=True)
        self.send_response(200); self._cors()
        self.send_header("Content-Type", "text/plain")
        self.end_headers()
        self.wfile.write(("OK %s %d" % (name, len(data))).encode())

    def do_GET(self):
        self.send_response(200); self._cors()
        self.send_header("Content-Type", "text/plain")
        self.end_headers()
        self.wfile.write(b"recv ready")

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print("recv.py: nghe tai http://127.0.0.1:%d  -> ghi vao assets/raw/" % PORT, flush=True)
    try:
        HTTPServer(("127.0.0.1", PORT), H).serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
