"""build_photos.py - writes app/js/photos.js: the six test cases of the photo check, with their credits.

The app must open without internet, so the photos travel inside it. Each case gives the two photos the
product asks for: a wide shot of the vehicle, and a close-up of the water line cut from the same picture.
The credit of every photo is carried with it and shown in the app's notes view.

    python -I tools/build_photos.py
"""
import base64, io, json
from pathlib import Path
from PIL import Image

PROTO = Path(__file__).resolve().parent.parent
SRC = PROTO / "photos"
# the close-up: the part of each picture that shows the vehicle and the water line (left, top, right, bottom as shares of the picture)
CLOSE = {"sill": (0.27, 0.25, 0.87, 0.62), "bonnet": (0.42, 0.44, 1.00, 0.88), "roof": (0.30, 0.22, 0.80, 0.66),
         "jeddah_underpass": (0.30, 0.38, 0.72, 0.68), "jeddah_swept": (0.25, 0.30, 0.68, 0.78), "below_sill": (0.14, 0.00, 0.62, 0.42)}


def data_url(im, width):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, "JPEG", quality=80, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode(), buf.tell()


manifest = json.loads((SRC / "photos.json").read_text(encoding="utf-8"))
out, total = [], 0
for p in manifest["photos"]:
    im = Image.open(SRC / p["file"]).convert("RGB"); l, t, r, b = CLOSE[p["id"]]
    wide, n1 = data_url(im, 800)
    close, n2 = data_url(im.crop((round(l * im.width), round(t * im.height), round(r * im.width), round(b * im.height))), 640)
    total += n1 + n2
    out.append({"id": p["id"], "ar": p["shows_ar"], "expected_tier": p["expected_tier"], "author": p["author"], "licence": p["licence"],
                "licence_url": p["licence_url"], "source": p["source"], "place": p["place"],
                "changes": p["changes"], "wide": wide, "close": close})
text = ("/* photos.js — written by tools/build_photos.py from photos/. Do not edit by hand.\n"
        "   'expected_tier' is the team's reading of each test photo by eye; it is test data, not a measured accuracy.\n"
        "   'close' is a part cut from the same picture. Credits: photos/CREDITS.md and the notes view of the app. */\n"
        "window.WADQ_PHOTOS = " + json.dumps(out, ensure_ascii=False) + ";\n")
(PROTO / "app" / "js" / "photos.js").write_text(text, encoding="utf-8")
print(f"photos.js: {len(out)} cases, two photos each, {total / 1024:.0f} KB of pictures")
