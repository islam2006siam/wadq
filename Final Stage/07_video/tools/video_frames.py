"""video_frames.py - opens the finished video in Chrome, reports its length and size, and saves a sheet of frames.

    python -I tools/video_frames.py videos/Wadq_Prototype_Demo.mp4 <output folder> [number of frames]

It is the last look before upload: the first frame, the cards, the pictures, the subtitles, the closing slide.
"""
import sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

video = Path(sys.argv[1]).resolve(); out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
n = int(sys.argv[3]) if len(sys.argv) > 3 else 12
page_file = out / "_player.html"
page_file.write_text(f'<!doctype html><body style="margin:0;background:#000"><video id="v" src="{video.as_uri()}" style="width:960px;height:540px" muted preload="auto"></video></body>', encoding="utf-8")
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True); pg = b.new_page(viewport={"width": 960, "height": 540})
    pg.goto(page_file.as_uri())
    pg.wait_for_function("document.getElementById('v').readyState >= 1", timeout=30000)
    info = pg.evaluate("(() => { const v = document.getElementById('v'); return { d: v.duration, w: v.videoWidth, h: v.videoHeight }; })()")
    dur = info["d"]; times = [0.4] + [round(dur * (k + 0.5) / (n - 2), 1) for k in range(n - 2)] + [round(dur - 1.0, 1)]
    files = []
    for k, t in enumerate(times):
        pg.evaluate("t => new Promise(r => { const v = document.getElementById('v'); v.addEventListener('seeked', () => r(), { once: true }); v.currentTime = t; })", t)
        pg.wait_for_timeout(250)
        f = out / f"frame_{k:02d}.png"; pg.screenshot(path=str(f)); files.append((t, f))
    has_audio = pg.evaluate("(() => { const v = document.getElementById('v'); return v.mozHasAudio || !!v.webkitAudioDecodedByteCount || !!(v.audioTracks && v.audioTracks.length); })()")
    b.close()
cols = 4; rows = (len(files) + cols - 1) // cols; w, h = 640, 360
sheet = Image.new("RGB", (cols * w, rows * h), "black")
for k, (t, f) in enumerate(files):
    sheet.paste(Image.open(f).resize((w, h)), ((k % cols) * w, (k // cols) * h))
sheet.save(out / "video_sheet.png")
mb = video.stat().st_size / 1048576
print(f"{video.name}: {dur:.1f} s, {info['w']}x{info['h']}, {mb:.2f} MB ({mb * 8 / dur:.2f} Mbit/s), frames at {[t for t, _ in files]}")
print("within the 20 MB limit" if mb <= 20 else "OVER the 20 MB limit")
