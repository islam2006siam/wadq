# Demo video of the Wadq prototype

Deliverable 1 of the pitch stage accepts "a file or short video demonstrating the prototype", 20 MB at most.
This folder makes that video. It is a narrated lesson, built with the team's lesson engine, whose stage shows pictures
taken from the packed prototype itself.

## What is in it

| Path | What it is |
|---|---|
| `tools/make_shots.py` | Opens `../02_prototype/dist/wadq.html` with the network off, goes through the driver's journey on 24 November 2022 and saves each step to `shots/`. |
| `shots/` | The 16 pictures and `shots.json` (sizes, and where the parts the narration points at are). |
| `wadq_demo.R` | Reads the fact sheet, the engine's event table and the hourly rain file, re-checks the readings (12 checks) and writes `lesson_data.json`. |
| `topic.js`, `topic.css`, `lesson.json` | The script (English and Arabic), the stage, the settings. |
| `tools/render_capped.js` | Renders the video with the bit rate capped, so the file stays under 20 MB. |
| `videos/Wadq_Prototype_Demo.mp4` | The video. |

## Make it again

Run from this folder. The prototype must be built first (`npm run build` in `../02_prototype`), and
`LESSON_ENGINE` must hold the folder of the lesson engine on this machine.

```
python -I tools/make_shots.py                                            # only if the prototype's screens changed
python -I %LESSON_ENGINE%\engine\build.py . --r --check
python -X utf8 -I %LESSON_ENGINE%\engine\serve.py --root .. --port 8791      # leave running
node tools/render_capped.js --url http://localhost:8791/07_video/wadq_demo.html --kbps 950 --rate 1.05
```

`record.cmd` opens the lesson page for recording a voice or changing a sentence; it serves the folder on port 8765.

## The voice

The narration is Microsoft's online Arabic voice "Hamed" (Saudi Arabia), made through the lesson server.
To use the presenter's own voice instead, open the lesson page with `record.cmd` and record or voice each
sentence there, then render again with that voice chosen in the Record video window.

## What the video says about limits

It says that the water line of the test photos is a prepared reading, that plate matching and the bank transfer
are simulated, and that the free index caught 7 of 18 documented floods. Keep those sentences if the script is edited.
