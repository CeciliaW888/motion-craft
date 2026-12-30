# MotionCraft

MotionCraft is a local motion graphics editor built around [Oil Video](https://github.com/oil-oil/oil-video) and the OilKit shots runtime. Your editable project lives in `projects/<id>/scene.json`. Images and voice tracks stay on this computer.

## Open on the Dell

Double-click **Start-Oil-Studio.cmd** or run `npm start` and open [MotionCraft](http://127.0.0.1:17429/). Keep its terminal open while editing. The new launcher uses port 17429 so it can run alongside a previous Oil Studio session. Close the old session when you have finished any unsaved work. Avoid editing the same project from both.

The editor requires Node 22+, the adjacent Oil Video checkout under `upstream`, Chrome or Edge and FFmpeg/FFprobe. The two npm development packages are only for formatting and automated tests.

## First five minutes

1. Choose **Examples** to create your own editable copy of a vertical product reveal, landscape kinetic type piece or square data story. The examples are five seconds long.
2. In **Design**, select a layer from the canvas or Layers. Use the resize handle, arrow keys or Inspector for exact placement. Raise and Lower set stacking order among siblings.
3. Add a Group, then set a layer's **Parent group**. Children use local coordinates and follow the parent's animation. Turn on **Clip children** for a rectangular or rounded mask. Move children back to Canvas before removing their group.
4. Open **Keyframes**. Set the scene time, position offsets, scale, angle, opacity and easing. Select **Set key** to create or replace a key. Click a timeline diamond to return to it. The static design shows the base arrangement. **Preview** applies keyframes, in/out points and OilKit entrances. Land at is the entrance's arrival time. Changing a scene duration retimes its motion proportionally.
5. Choose **Linked copy** for a reusable layer, or **Copy to next scene**. Edit a linked instance and use **Sync style & text** to propagate changes to unlocked instances. Each instance retains its own layout and keys. Use Duplicate for an independent layer or a group subtree.
6. **History** restores an earlier composition as another revision. It does not roll back external media. Voice replacement keeps a separate WAV backup. Recheck narration after changing scene timing or order.

## AI editing

Select a layer, a scene or the whole project. Check the scope label before submitting. Save agent brief writes the current instruction, local reference material and scoped context to `agent-task.md`. Run Codex agent requires confirmation, invokes the local Codex CLI, and can consume your plan. The CLI receives the brief through stdin. It may transmit its contents to the model provider.

Proposals contain a list of edits. Uncheck unwanted edits, select **Compare preview**, scrub both versions, then apply or discard. Keep dependent operations together, for example creating a group and adding children to it. If the composition changed while an agent was working, generate a new proposal. An applied batch is one undo step.

## Output and interchange

- **720p** captures 24 fps and **1080p** captures 30 fps using Oil Video's headless Chrome launcher, lossless PNG frames and FFmpeg H.264. The preset specifies the short side. The optional voice is encoded as AAC. The job log links to the finished video under the project's `out` folder.
- **Browser** retains the previous JPEG capture option for computers that prevent headless Chrome startup. Keep the tab active. It may differ from the direct renderer.
- **Oil storyboard** explicitly regenerates the local board and stills. Ordinary saves and startup leave existing board, director notes and sound cues intact. After editing, regenerate the storyboard when you want it updated.
- MotionCraft-generated boards include a versioned composition snapshot. Local reimport can copy referenced assets from the original project. Back up or transfer the complete project folder to retain media. External Oil boards without this snapshot import as editable story drafts. Arbitrary HTML cannot be losslessly decomposed.
- Existing v1 projects upgrade in memory and are stored in v2 format on the next real edit. No migration runs on startup.

## Development

Run `npm ci` for the development packages, `npm test` for unit tests and `npm run test:browser` for Chrome integration tests. These use a temporary copy of the bundled Ontology example and disable live model execution. Set `QA_EXPORT=full` to test all three full-length example exports and save them in `test-results`. Set `QA_PICTURES=1` for editor screenshots.

The editor, shared operation validator, keyframe sampler, scene compiler and local job server are separate modules. The original Oil Video checkout is independently versioned at 941fb2e with its local CommonJS package boundary. Its MIT license and bundled asset notices remain in the checkout. MotionCraft is independent of Oil Video.
