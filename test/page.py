#!/usr/bin/env python3
"""The page in a real Chrome: every way to play, every page, both languages, the sound measured. test/page.py [pictures folder]"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web'); pics = sys.argv[1] if len(sys.argv) > 1 else None
Q = type('Q', (http.server.SimpleHTTPRequestHandler,), {'log_message': lambda *a: None})
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=root)); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_port}/'
fails = []
def ok(c, name): print(('ok   ' if c else 'FAIL ') + name); c or fails.append(name)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
    def page(lang='en-US', w=1280, h=720):
        c = b.new_context(viewport={'width': w, 'height': h}, locale=lang, accept_downloads=True); q = c.new_page(); q.errors = []
        q.on('pageerror', lambda e: q.errors.append(str(e))); q.goto(url); q.wait_for_function('window.y3'); return q
    snap = lambda q, n: pics and q.screenshot(path=f'{pics}/{n}.png')
    at = lambda q, f: q.mouse.move((f % 3 + .5) / 3 * q.viewport_size['width'], (f // 3 + .5) / 3 * q.viewport_size['height'])
    q = page(); snap(q, '1-start'); q.click('#way-pointer'); q.wait_for_timeout(300)
    at(q, 4); q.wait_for_timeout(1500); ok(q.evaluate('y3.song.length') == 0, 'the middle plays nothing')
    at(q, 0); q.wait_for_timeout(500); snap(q, '2-filling'); q.wait_for_timeout(1100); ok(q.evaluate('y3.band.chord') == 0, 'looking plays a chord')
    q.wait_for_timeout(1500); ok(len(q.evaluate("y3.song.filter(e=>e.what==='chord'&&!e.again)")) == 1, 'staying does not play it again')
    at(q, 8); q.wait_for_timeout(1300); ok(q.evaluate('y3.page') == 'MORE', 'MORE by looking'); at(q, 4); q.wait_for_timeout(300); snap(q, '3-more')
    at(q, 2); q.wait_for_timeout(1300); ok(q.evaluate('y3.page') == 'BEAT', 'BEAT by looking'); at(q, 4)
    q.evaluate('for (const i of [0,0,1,2,2,3,5,6]) y3.fire(i)'); q.wait_for_timeout(3200); snap(q, '4-beat')
    ok(q.evaluate("['kick','snare','hats','perc','bass','arp'].every(l=>y3.song.some(e=>e.name===l||e.what===l))"), 'the whole band plays')
    for i, n in enumerate(['MELODY', 'LOOP', 'SOUND', 'SETUP', 'PAUSE', 'CHORDS']):
        q.evaluate(f"y3.open('{n}')"); q.wait_for_timeout(350); snap(q, f'5-{n.lower()}')
        r = q.evaluate("[...document.querySelectorAll('.f')].filter(f=>{const o=f.getBoundingClientRect();return [...f.children].some(c=>{const r=c.getBoundingClientRect();return r.width&&(r.left<o.left+4||r.right>o.right-4||r.top<o.top+4||r.bottom>o.bottom-4)})}).map(f=>f.innerText)")
        ok(r == [], f'{n}: every word inside its field {r}')
    q.evaluate("y3.open('LOOP'); y3.fire(2); y3.fire(2); y3.band.bpm=170; y3.fire(0)"); ok(q.evaluate('y3.band.bars') == 2, 'two bars')
    q.wait_for_function("y3.band.rec==='on'", timeout=9000); q.evaluate('y3.band.pickTune(3)'); q.wait_for_timeout(400); snap(q, '6-recording'); q.wait_for_function('y3.band.layers.length===1', timeout=9000); ok(True, 'recorded a layer')
    with q.expect_download(timeout=60000) as d: q.evaluate('y3.fire(5)')
    f = d.value.path(); data = open(f, 'rb').read(); import array; s = array.array('h', data[44:]); L = 2 * 16 * 60 / 170 / 4
    ok(abs(len(s) / 2 / 44100 - L) < .001, f'the loop is exactly two bars ({d.value.suggested_filename})'); ok(3000 < max(map(abs, s)) < 32000 * .95, f'loop peak {max(map(abs, s))}'); ok(abs(s[0] - s[-2]) < 5000, f'the loop closes {s[-2]} {s[0]}')
    with q.expect_download(timeout=60000) as d: q.evaluate('y3.fire(6)')
    ok(os.path.getsize(d.value.path()) > 44100 * 4 * 5, f'the song: {d.value.suggested_filename}')
    q.click('#gear'); q.wait_for_timeout(300); snap(q, '7-settings')
    with q.expect_download(timeout=20000) as d: q.click('text=SONG AS MIDI FILE')
    ok(open(d.value.path(), 'rb').read(4) == b'MThd', 'MIDI file'); q.click('#close')
    # every sound by itself: loud enough, never too loud, none much louder than the others
    lv = q.evaluate("""async () => { const db = (x) => { let s = 0, p = 0; for (const c of x) for (const v of c) { s += v * v; p = Math.max(p, Math.abs(v)); } return [10 * Math.log10(s / x[0].length / 2 + 1e-12), 20 * Math.log10(p + 1e-9)]; }, o = {}, ch = [{ what: 'chord', t: 0, notes: [57, 60, 64, 67], root: 33 }, { what: 'chord', t: 2, notes: [55, 60, 64], root: 36 }];
      for (const s of ['PAD', 'KEYS', 'ORGAN', 'GLASS']) o[s] = db(await y3.render(ch, 0, 4, { chordSound: s, space: 'ROOM' }));
      for (const s of ['BELL', 'FLUTE', 'PLUCK']) o[s] = db(await y3.render([0, 1, 2, 3].map((i) => ({ what: 'tune', t: i / 2, note: 69 + i * 3, dur: .5, vel: .8 })), 0, 2, { tuneSound: s }));
      const all = []; for (let i = 0; i < 64; i++) { const t = i / 8; if (i % 4 === 0) all.push({ what: 'drum', t, name: 'kick', vel: 1 }, { what: 'tune', t, note: 72, dur: .4, vel: 1 }); if (i % 8 === 4) all.push({ what: 'drum', t, name: 'snare', vel: 1 }); all.push({ what: 'drum', t, name: 'hats', vel: 1 }, { what: 'drum', t, name: 'perc', vel: .6 }, { what: 'arp', t, note: 76, dur: .1, vel: .6 }); if (i % 2) all.push({ what: 'bass', t, note: 33, dur: .2, vel: 1 }); }
      o.ALL = db(await y3.render([...ch, ...all], 0, 8, { chordSound: 'ORGAN', space: 'HALL' })); o.QUIET = db(await y3.render([{ what: 'chord', t: 0, notes: [60, 64], root: 36 }, { what: 'chord', t: 1, notes: [] }], 9, 10, {})); return o; }""")
    print({k: [round(x, 1) for x in v] for k, v in lv.items()})
    ok(all(-34 < lv[k][0] < -14 for k in lv if k not in ('ALL', 'QUIET')), 'every sound can be heard'); ok(lv['ALL'][1] < -.9 and lv['ALL'][0] > -20, 'everything at once does not clip'); ok(lv['QUIET'][1] < -70, 'silence after STOP')
    ok(q.errors == [], f'no errors {q.errors}'); q.context.close()
    # one key: the light goes round, the space bar takes a field; and the number block
    q = page('de-DE'); snap(q, '8-start-de'); q.click('#way-key'); q.wait_for_function('y3.field===2', timeout=9000); snap(q, '9-key-de'); q.keyboard.press('Space'); q.wait_for_timeout(700); ok(q.evaluate('y3.band.chord') == 2, 'one key takes the lit field')
    q.keyboard.press('4'); q.wait_for_timeout(700); ok(q.evaluate('y3.band.chord') == 3, 'number block')
    for n in ['MORE', 'BEAT', 'LOOP', 'SOUND', 'SETUP', 'PAUSE']:
        q.evaluate(f"y3.open('{n}')"); q.wait_for_timeout(300); snap(q, f'de-{n.lower()}')
        r = q.evaluate("[...document.querySelectorAll('.f')].filter(f=>{const o=f.getBoundingClientRect();return [...f.children].some(c=>{const r=c.getBoundingClientRect();return r.width&&(r.left<o.left+4||r.right>o.right-4)})}).map(f=>f.innerText)"); g = q.evaluate("(()=>{const k=[...document.querySelector('#mid').children].map(c=>c.getBoundingClientRect());return k.every((r,i)=>!i||r.top>=k[i-1].bottom-1)})()"); ok(g, 'nothing overlaps in the middle'); ok(r == [], f'de {n}: words fit {r}')
    q.evaluate("y3.open('CHORDS'); y3.open('PAUSE'); y3.fire(1)"); ok(q.evaluate('y3.page') == 'PAUSE', 'PAUSE holds'); q.evaluate('y3.fire(0)'); ok(q.evaluate('y3.page') == 'CHORDS', 'and lets go')
    ok(q.errors == [], f'no errors {q.errors}'); q.context.close()
    # D4WN beside it: an invented one that listens the way its NOTE FX does
    import json, websockets.sync.server as wss
    got = []
    def d4wn(ws):
        ws.send(json.dumps({'type': 'hello', 'product': 'D4WN', 'look': {'chords': ['Cm', 'Eb', 'Fm', 'Gm', 'Ab', 'Bb', 'Csus4'], 'notes': list('CEFGBCE')}}))
        try:
            for m in ws: got.append(json.loads(m))
        except Exception: pass
    ds = wss.serve(d4wn, '127.0.0.1', 47861); threading.Thread(target=ds.serve_forever, daemon=True).start()
    q = page(); q.click('#way-pointer'); q.wait_for_function('y3.daw.on', timeout=9000); ok('Eb' in q.inner_text('#grid'), "D4WN's chords on the fields"); snap(q, '12-d4wn')
    at(q, 1); q.wait_for_timeout(1300); ok(got and got[-1]['chord'] == 1 and got[-1]['field'] == 1, 'a look goes to D4WN'); ok(q.evaluate("y3.song.filter(e=>e.what==='chord'&&e.notes.length).length") == 0, '3Y3 itself is quiet')
    q.evaluate("y3.open('MELODY'); y3.fire(2)"); q.wait_for_timeout(200); ok(sum('pick' in m for m in got) == 1 and [m['pick'] for m in got if 'pick' in m] == [2], 'one note, once'); q.evaluate('y3.humTo(61)'); q.wait_for_timeout(100); ok(got[-1]['hum'] == 61, 'a hum'); q.evaluate('y3.humTo(0)')
    q.evaluate("y3.open('MORE')"); q.wait_for_timeout(200); snap(q, '13-d4wn-more'); ok('BEAT' not in q.inner_text('#grid'), 'only what D4WN needs'); n = len(got); q.wait_for_timeout(1000); ok(20 < len(got) - n < 45, f'{len(got) - n} messages a second')
    q.evaluate("y3.open('MORE'); y3.tiles.findIndex(t=>t&&t.b==='STOP')>=0&&y3.fire(y3.tiles.findIndex(t=>t&&t.b==='STOP'))"); q.wait_for_timeout(150); ok(got[-1]['chord'] == -1, 'STOP')
    ds.shutdown(); q.wait_for_function('!y3.daw.on', timeout=9000); q.evaluate("y3.open('CHORDS'); y3.fire(0)"); q.wait_for_timeout(700); ok(q.evaluate('y3.band.chord') == 0, 'D4WN gone: it plays by itself again'); ok(q.errors == [], f'no errors {q.errors}'); q.context.close()
    # eyes and head with an invented face (the real tracker is tested where its model can be loaded: test/face.py)
    q = page()
    q.evaluate("""() => { window.look = { x: .5, y: .5, yaw: 0, pit: 0, bl: 0 }; const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * .06;
      window.feed = setInterval(() => { const l = window.look, d = document.querySelector('#learn i'); let x = l.x, y = l.y; if (y3.learning && d) { x = parseFloat(d.style.left) / 100; y = parseFloat(d.style.top) / 100; }
        x = (x - .5) * 2 + g(); y = (y - .5) * 2 + g(); y3.onFace({ eyes: [x * .18, y * .1, .3 - y * .05, x * .5, x * .5, -y * .4], head: [l.yaw + g() * .02, l.pit + g() * .02], place: [.5, .5, .25], blink: l.bl, mouth: 0, brows: 0 }); }, 33); y3.S.aim = 'pointer'; }""")
    q.click('#way-pointer'); q.evaluate("y3.S.aim='eyes'; y3.S.press='dwell'; y3.learn()"); q.wait_for_timeout(700); snap(q, '10-learn'); q.wait_for_function('!y3.learning', timeout=40000); ok(q.evaluate('y3.sure') >= 8, f"eyes learned: {q.evaluate('y3.sure')} of 9")
    right = 0
    for f in [0, 2, 6, 1, 5, 3, 7]:
        q.evaluate(f"window.look.x={(f%3+.5)/3}; window.look.y={(f//3+.5)/3}"); q.wait_for_timeout(500); right += q.evaluate('y3.field') == f
        if f == 2: snap(q, '11-eyes')
    ok(right == 7, f'the eyes find the fields: {right} of 7')
    q.evaluate("y3.S.press='blink'; window.look.x=.17; window.look.y=.17"); q.wait_for_timeout(500); q.evaluate('window.look.bl=.9'); q.wait_for_timeout(700); q.evaluate('window.look.bl=0'); q.wait_for_timeout(500); ok(q.evaluate('y3.band.chord') == 0, 'a long blink plays')
    q.evaluate("y3.S.aim='head'; y3.S.press='dwell'; window.look.yaw=0; y3.head.zero=null"); q.wait_for_timeout(300); ok(q.evaluate('y3.field') == 4, 'head straight = the middle'); q.evaluate('window.look.yaw=.11'); q.wait_for_timeout(500); ok(q.evaluate('y3.field') == 5, 'head to the right = the right field')
    q.evaluate('clearInterval(window.feed)'); q.wait_for_timeout(1000); ok(q.evaluate('y3.field') == -1 and "can't see" in q.inner_text('#mid'), 'face gone: nothing plays'); ok(q.errors == [], f'no errors {q.errors}'); q.context.close()
    for w, h in [(1920, 1080), (1024, 768), (820, 1180), (800, 480)]:
        q = page('de-DE', w, h); over = q.evaluate("document.querySelector('#intro').scrollWidth>innerWidth"); snap(q, f'size-{w}-start'); q.click('#way-pointer'); bad = []
        for n in ['CHORDS', 'BEAT', 'LOOP', 'SOUND', 'SETUP', 'MORE']:
            q.evaluate(f"y3.open('{n}')"); q.wait_for_timeout(60); bad += q.evaluate("[...document.querySelectorAll('.f,#mid')].filter(f=>f.scrollWidth>f.clientWidth+1||f.scrollHeight>f.clientHeight+1).map(f=>f.innerText)")
        snap(q, f'size-{w}'); ok(not over and not bad, f'{w} x {h}: all fits {bad}'); q.context.close()
    b.close()
print('page:', 'FAILED ' + str(fails) if fails else 'ok'); sys.exit(bool(fails))
