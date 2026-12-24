#!/usr/bin/env python3
"""The real tracker on a real face: a film as Chrome's camera -> MediaPipe -> 3Y3 sees a face. For CI, where the model
can be loaded. test/face.py <site with vendor/> <film.mjpeg>"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
site, film = sys.argv[1:3]
Q = type('Q', (http.server.SimpleHTTPRequestHandler,), {'log_message': lambda *a: None})
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=site)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + film, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    q = b.new_page(); q.on('console', lambda m: print('page:', m.text)); q.goto(f'http://127.0.0.1:{srv.server_port}/?cpu'); q.click('#way-head')
    q.wait_for_function('y3.head.zero && y3.field >= 0', timeout=90000)
    print('face: ok, head at', q.evaluate('y3.head.zero')); b.close()
