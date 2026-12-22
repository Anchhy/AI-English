#!/usr/bin/env python3
"""
Local Wi-Fi APK Download Server (`mobile/scripts/serve-apk-lan.py`).

Serves the locally compiled standalone Android `.apk` over LAN HTTP so an
Android phone on the same Wi-Fi can download and install it directly without
needing a USB cable or Google Play upload.
"""

from __future__ import annotations

import argparse
import http.server
import socket
import socketserver
from pathlib import Path


def detect_lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve compiled Android APK on LAN Wi-Fi.")
    parser.add_argument(
        "--apk",
        type=Path,
        default=Path(
            r"c:\Users\anchh\AI-English\mobile\android\app\build\outputs\apk\release\app-release.apk"
        ),
    )
    parser.add_argument("--port", type=int, default=8090)
    args = parser.parse_args()

    apk_path = args.apk.resolve()
    if not apk_path.exists():
        raise FileNotFoundError(f"APK not found at {apk_path}")

    lan_ip = detect_lan_ip()
    apk_size_mb = apk_path.stat().st_size / (1024 * 1024)
    dl_url = f"http://{lan_ip}:{args.port}/pocket-english-tutor.apk"

    html_page = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Install Pocket English Tutor (Android APK)</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; text-align: center; }}
    .card {{ max-width: 440px; margin: 24px auto; background: #fff; border-radius: 16px; padding: 24px; border: 1px solid #e2e8f0; box-shadow: 0 4px 16px rgba(15,23,42,0.06); }}
    h1 {{ font-size: 22px; margin: 0 0 8px; }}
    p {{ font-size: 14px; color: #475569; line-height: 1.5; }}
    .btn {{ display: inline-block; margin-top: 16px; background: #1d4ed8; color: #fff; text-decoration: none; font-weight: 700; padding: 14px 24px; border-radius: 10px; font-size: 16px; }}
    code {{ display: block; margin-top: 14px; background: #f1f5f9; padding: 10px; border-radius: 8px; font-size: 13px; word-break: break-all; }}
  </style>
</head>
<body>
  <div class="card">
    <h1>Pocket English Tutor v1.0.0</h1>
    <p>Standalone Offline Android Build (<code>arm64-v8a</code> with native <code>llama.rn</code> + <code>whisper.rn</code> + <code>SQLite v3</code>)</p>
    <p>File size: <strong>{apk_size_mb:.1f} MB</strong></p>
    <a class="btn" href="/pocket-english-tutor.apk">Download APK to Android Phone</a>
    <code>{dl_url}</code>
    <p style="font-size:12px;margin-top:16px;">On your Android phone, open the URL above in Chrome, tap the button, and allow "Install unknown apps" if prompted.</p>
  </div>
</body>
</html>
""".encode("utf-8")

    class ApkHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if self.path in ("/", "/index.html"):
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(html_page)))
                self.end_headers()
                self.wfile.write(html_page)
            elif self.path.startswith("/pocket-english-tutor.apk"):
                size = apk_path.stat().st_size
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.android.package-archive")
                self.send_header(
                    "Content-Disposition",
                    'attachment; filename="pocket-english-tutor-v1.0.0.apk"',
                )
                self.send_header("Content-Length", str(size))
                self.end_headers()
                with apk_path.open("rb") as fh:
                    while True:
                        buf = fh.read(1024 * 256)
                        if not buf:
                            break
                        self.wfile.write(buf)
            else:
                self.send_error(404)

    with socketserver.ThreadingTCPServer(("0.0.0.0", args.port), ApkHandler) as httpd:
        print(f"Serving APK ({apk_size_mb:.1f} MB) at:\n  Landing page: http://{lan_ip}:{args.port}/\n  Direct APK  : {dl_url}", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    raise SystemExit(main())
