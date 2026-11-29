#!/usr/bin/env python3
"""Chụp favicon = con Blocker 3D thật, nhìn trực diện: python3 tools/make-favicon.py
   Mở tools/favicon-capture.html bằng Chromium (Playwright), cắt sát hình, lưu img/favicon.png (256) và img/favicon-32.png.
   Cần three.js r128: đặt tools/three.min.js hoặc bật mạng (giống tools/make-guide-images.py)."""
import base64, io, os, sys, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
from PIL import Image
root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
local3 = os.path.join(root, 'tools', 'three.min.js')
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root); H.log_message = lambda *a, **k: None
srv = socketserver.TCPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 800, 'height': 700}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    if os.path.exists(local3): pg.route('**/three.min.js', lambda r: r.fulfill(path=local3, content_type='application/javascript'))
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/tools/favicon-capture.html')
    pg.wait_for_function("document.body.dataset.done", timeout=60000)
    if pg.evaluate("document.body.dataset.done") != '1': print('Không tải được three.js', errs); sys.exit(1)
    png = base64.b64decode(pg.evaluate("window.__png").split(',')[1]); b.close()
im = Image.open(io.BytesIO(png)).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
side = int(max(im.size) * 1.06); sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2), im)
sq.resize((256, 256), Image.LANCZOS).save(os.path.join(root, 'img', 'favicon.png'), optimize=True)
sq.resize((32, 32), Image.LANCZOS).save(os.path.join(root, 'img', 'favicon-32.png'), optimize=True)
print('Đã lưu img/favicon.png + img/favicon-32.png', errs or '')
