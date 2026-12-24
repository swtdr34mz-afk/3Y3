# HANDOFF (24.12.2026)
State: first version, built and tested with an invented face and mouse in Chrome. **Not yet tried by a person with a real camera.**
- `web/js/music.js` keys, chords, band, loop, MIDI file · `aim.js` fields, dwell, scan, gaze (ridge regression), head, hum · `synth.js` sound · `app.js` page · `text.js` EN/DE
- `link.js`: D4WN beside it (its NOTE FX 3Y3): then only chords, notes, hum and movements go there, D4WN has key, grid and sound.
- Tests: `node test/logic.test.mjs`, `python3 test/page.py <pictures>` (CHROME=...), `test/face.py` (real tracker, only in CI: the model comes from Google)
- `node tools/single.mjs out.html`: one file to try from disk (takes the tracker from the CDN)
Rules: nothing flashes; the middle never plays; every word in both languages; no names of people in here.
Next: feedback from real eyes (dwell time, filter, calibration), then someone who really plays without hands. Then the homepage card and the Discord post.
