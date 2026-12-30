# Oil Studio – local AI motion editor (MVP)

A local-first visual editing layer built on the MIT-licensed Oil Video project.
Render engine: original OilKit runtime from `upstream/skills/oil-video`; design guidance: upstream SKILL.md and references.
The source clone remains separate. The only added file in upstream is a CommonJS package boundary for its existing modules.

## Run on Windows

Double click `Start-Oil-Studio.cmd`, or run `npm start` from this directory. Open http://127.0.0.1:17428 on the Dell.
The server binds only loopback. Leave the launcher terminal running.
Dependencies: Node 22+, FFmpeg/FFprobe, Chrome or Edge for export. The editor itself has no npm dependencies.

## How the editor works

- Four-scene Ontology project with 52.445-second narration is preloaded.
- Design: select any canvas object or layer; drag, resize, nudge; edit layout, text, color and motion in inspector. Lock an object to protect manual edits from the AI.
- Preview: invokes original OilKit `renderAt(t)`, same generated HTML used by the renderer. Play or scrub.
- Timeline: change scene lengths, reorder scenes, drag entrance timing, add wide and subject close-up camera cues.
- Save: autosave with revision protection; each prior revision in project `.history/`. `scene.json` is source of truth; `board.json`, `导演.md`, `cues.json`, `index.html` are compiled output.
- Import: accepts Oil Video board.json and maps narration, scene text, intent to editable objects; imported scene artwork/HTML is not automatically decomposed. Add individual images.
- AI director: select an object for a scoped change or clear selection for whole-project generation. Save Agent Brief for use with your own agent or click Run Codex Agent. The latter invokes local Codex in read-only sandbox, supplying the real Oil Video skill and current structured project. This consumes your normal Codex allowance and must be confirmed by the user. The returned JSON is validated and changes to locked objects or out-of-scope objects rejected. Apply only after review. The app never executes model-generated arbitrary HTML or JS.
- Export captures real OilKit frames in the local browser and encodes via FFmpeg; this avoids headless Chrome launch restrictions in remote sessions. Keep the browser tab active until complete. The original headless CLI remains available in the project folder. Voice track is muxed when present. Generate voice uses the installed Windows Australian English voice; WAV import also works. No generated music is included.
- Oil storyboard button captures current scene stills, then invokes upstream board CLI so the HTML canvas includes your actual visuals. Use this studio for persistent edits, not copying HTML board feedback.
- Existing arbitrary Oil Video HTML projects are not losslessly convertible into editable scene objects. This is deliberately a structured authoring MVP, not an After Effects replacement.

## Project contract

`projects/<id>/scene.json` (ratio 16:9, style freeform-canvas, scenes with id, title, duration, say, see, move, keep, objects, camera).
Objects have stable id, type, text, sub, x/y/w/h in 1600×900 canvas, fill/color hex, fontSize, radius, motion, at, locked. Type/image src must be local assets.
Use only whitelisted object and motion types. Camera cues support wide/close/follow on stable IDs.
`app/scene.mjs` validates and compiles the project; `server.mjs` handles local persistence and job execution.

## Tests

Run `npm test`. Tests cover schema validation, compile, original OilKit hooks, import, lock and scope rules. Local browser smoke-tested using the Ontology scene: add/undo/save an object, switch preview, scrub to final scene.

## Attribution

Oil Video: https://github.com/oil-oil/oil-video (MIT). Upstream license and bundled asset notices retained in the source checkout. This independent editor is not an official Oil Video product.

