# MotionCraft

MotionCraft is a local motion graphics editor for editable, scene-based animation. Your editable project lives in `projects/<id>/scene.json`. Project media is stored locally. A confirmed AI run sends the brief and any attached reference images or preview frames to your model provider.

## Open on the Dell

Double-click **MotionCraft.cmd** on the desktop, open **Start-MotionCraft.cmd** in this folder, or run `npm start` and open [MotionCraft](http://127.0.0.1:17430/). Keep its terminal open while editing. Keep one editing session per project to avoid conflicting changes.

The editor requires Node 22+, the accompanying renderer under `upstream`, Chrome or Edge and FFmpeg/FFprobe. The two npm development packages are only for formatting and automated tests.

## First five minutes

1. Choose **Examples** to create your own editable copy of a vertical product reveal, landscape kinetic type piece, square data story or **Vector trail** map. The examples are five seconds long.
2. In **Design**, select a layer from the canvas or Layers. Use the resize handle, arrow keys or Inspector for exact placement. Raise and Lower set stacking order among siblings.
3. Add a Group, then set a layer's **Parent group**. Children use local coordinates and follow the parent's animation. Turn on **Clip children** for a rectangular or rounded mask. Move children back to Canvas before removing their group.
4. Open **Keyframes**. Set the scene time, position offsets, scale, angle, opacity and easing. Select **Set key** to create or replace a key. Click a timeline diamond to return to it or drag it to retime the key. The static design shows the base arrangement. **Preview** applies keyframes, in/out points and entrance animations. Land at is the entrance's arrival time. Changing a scene duration retimes its motion proportionally.
5. Choose **Linked copy** for a reusable layer, or **Copy to next scene**. Edit a linked instance and use **Sync style & text** to propagate changes to unlocked instances. Each instance retains its own layout and keys. Use Duplicate for an independent layer or a group subtree.
6. **History** restores an earlier composition as another revision. It does not roll back external media. Voice replacement keeps a separate WAV backup. Recheck narration after changing scene timing or order.

## Drawing and animating a route

1. Choose **Path** in Design or select a path layer and choose **Edit path**. Click to add corners or drag as you draw to add curves. Drag square anchors to move them and round handles to bend a segment. Hold Shift while moving a handle to mirror its opposite.
2. **Split next** adds a point on the next segment without changing its shape. Close a contour for a loop or use **New** for another contour in the same layer. Choose stroke, width and fill, then **Apply path**.
3. **Trace stroke** sets stroke progress from zero to full over the first 1.5 seconds of the layer or its available duration, whichever is shorter. This replaces previous stroke progress values. The fill stays visible. For a route, turn fill off. Preview to see it draw.
4. In **Keyframes**, select the destination key after time zero and choose **Edit easing curve**. The graph maps elapsed time to progress from the previous key. Drag the handles, enter values, or try a preset. **Play curve** auditions the easing. Use **Property** to give stroke progress, X, Y, rotation, scale or opacity a separate curve. **Use shared easing** clears the selected override. **Use curves** saves the key immediately.

## AI editing

Select a layer, a scene or the whole project. Choose **Art direction** to pick a visual style, set constraints and add up to three style references. Use **Current frame** or **Three moments** for local preview captures of the active scene. All visible layers appear even if you have selected a single layer for editing. Click a thumbnail to remove it. The editor converts images to JPEG and keeps them in this tab. Clear them or switch projects to remove them from the session. Saved briefs include a local image folder alongside the Markdown file. Running the AI agent sends the selected images and prompt to your configured model after confirmation.

Choose **Prepare next pass** in a review to carry the frame, feedback, ratings and checked changes into a new brief. The previous proposal stays unapplied. Review the images and constraints, close with **Done**, adjust the request and scope if needed, then save the brief or run the agent. Changing scope or editing the project invalidates captured frames and pending revisions. Use **Clear direction** to start over.

Check the scope label before submitting. Save agent brief writes the current instruction, local reference material and scoped context to `agent-task.md`. **Run AI agent** requires confirmation and may use your plan allowance. You can also share a saved brief with another agent of your choice.

### Agent setup

The built-in runner currently uses the local Codex CLI. On Windows the server looks up the installed Codex desktop executable when a job starts, with the npm CLI as a fallback. It uses the model selected by your Codex configuration. The CLI receives the brief through stdin. It may transmit its contents to the model provider.

Proposals contain a list of edits. Uncheck unwanted edits, select **Compare preview**, scrub both versions, then apply or discard. Keep dependent operations together, for example creating a group and adding children to it. If the composition changed while an agent was working, generate a new proposal. An applied batch is one undo step.

**Review frames** checks the current composition locally. **Compare preview** synchronizes both versions and separates new, existing and resolved warnings. Click a warning to inspect the frame. Checks sample up to ten times per scene and can miss brief problems or flag deliberate crops and exits. Watch the whole sequence to judge intent, hierarchy, timing and continuity. **Save review** downloads a JSON report with the findings, your ratings and notes. Save before closing the panel.

## Output and interchange

- **720p** captures 24 fps and **1080p** captures 30 fps using headless Chrome, lossless PNG frames and FFmpeg H.264. The preset specifies the short side. The optional voice is encoded as AAC. The job log links to the finished video under the project's `out` folder.
- **Browser** retains the previous JPEG capture option for computers that prevent headless Chrome startup. Keep the tab active. It may differ from the direct renderer.
- **Storyboard** explicitly regenerates the local board and stills. Ordinary saves and startup leave existing board, director notes and sound cues intact. After editing, regenerate the storyboard when you want it updated.
- MotionCraft-generated boards include a versioned composition snapshot. Local reimport can copy referenced assets from the original project. Back up or transfer the complete project folder to retain media. External boards without this snapshot import as editable story drafts. Arbitrary HTML cannot be losslessly decomposed.
- Existing v1 projects upgrade in memory and are stored in v2 format on the next real edit. No migration runs on startup.

## Development

Run `npm ci` for the development packages, `npm test` for unit tests and `npm run test:browser` for Chrome integration tests. These use a temporary copy of the bundled Ontology example and disable live model execution. Set `QA_EXPORT=full` to export the product, type and data examples, or `QA_EXPORT=vector` to export Vector trail. The five-second movies go to `test-results`. Use `QA_EXPORT=presets` for additional 1080p, browser capture and storyboard checks. Set `QA_PICTURES=1` for editor screenshots.

The editor, shared operation validator, keyframe sampler, scene compiler and local job server are separate modules. The rendering dependency is independently versioned under `upstream`. See its license and bundled asset notices for attribution.
