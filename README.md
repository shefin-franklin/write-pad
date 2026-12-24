# WritePad

A gesture-controlled whiteboard and camera effects studio. React and Vite run in the browser. Express and the MongoDB Node driver provide optional guest backups.

## Deploy

Follow the [deployment guide](DEPLOYMENT.md) for Vercel, Render and MongoDB Atlas. It includes provider settings, verification, troubleshooting and rollback. See [.env.example](.env.example) for local defaults and production examples.

## Run locally

Use Node 24 and npm. From the repository root, run `npm ci`, copy `.env.example` to `.env`, then run `npm run dev`. Open localhost on port 3000. Vite forwards /api requests to the API port (4000 by default). Installation copies MediaPipe Hands and Pose assets into the ignored `public/hands` and `public/pose` directories. Camera frames are processed locally with WebGL. The browser needs HTTPS or localhost and camera permission.

For the full stack, start MongoDB before launching the app. On the first run with Docker available, use

```sh
docker run -d --name writepad-db -p 127.0.0.1:27017:27017 -v writepad-data:/data/db mongo:8.0
MONGODB_URI=mongodb://127.0.0.1:27017/writepad npm run dev
```

On later runs use `docker start writepad-db`. The loopback database is for development. Use an authenticated database with TLS for deployment.

- `npm run build` creates dist.
- `npm test` runs the geometry, gesture, input validation and device-only API tests.
- `TEST_MONGODB_URI=mongodb://127.0.0.1:27017/writepad_test npm test` also runs the backup and guest isolation test. Use a dedicated test database. The test creates and drops a randomly named collection.
- `curl -fsS http://127.0.0.1:3000/api/health` should report ok and the cloud storage mode.

## Use the studio

Choose Air Canvas, Power FX or Iron Man and press **Enable camera**. Keep your hands visible in good light. Point to aim. Hover over a button for one second or pinch to activate it. After selecting a tool, release before beginning a new gesture.

- **Pen and shapes** — pinch index finger to thumb, move, then release. Keep other fingers open for clearer pinch recognition. Palette sets ink color and stroke width. With strokes selected, it also restyles them.
- **Air pen smoothing** — choose Pen → Palette and select Light for quick, fine lettering, Balanced for everyday writing (default), or Strong for steadier lines. WritePad remembers this setting in your browser. Hold a pinch briefly for a dot. Release between letters and pinch again after moving outside the board. Mouse, touch and shape tools use their own input handling.
- **Lasso** — pinch and circle strokes, then release. You can also tap a stroke. The lasso includes strokes that cross its outline. Pinch or close a fist inside the selection to drag it. Copy makes an offset duplicate you can move. Delete removes the selection.
- **Eraser** removes whole strokes. Undo and redo also support Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. PNG exports the drawing on white at 1600 × 900.
- **Power FX** — show both hands to create an energy ball between your palms. Spread them to expand it, bring them closer to shrink it, and move them together to steer. Lower one hand to return to single-hand effects. Open your palm and aim your fingers for a light beam, make a fist for an electric orb, or extend just your index finger for lightning. Point with one hand to use the toolbar. Color cycles through four effect palettes. Return to Canvas to resume drawing.
- **Iron Man** — choose **Suit up** on the home page or toggle **Suit** in Power FX. Face the camera with both shoulders in view. Step back to show your legs for full armor. Point at **Visor** for one second or press it to lift the faceplate and reveal your face. Repeat to close it. All Power FX gestures still work. **Color** changes the armor and effects together.

The red-and-gold suit is a custom WebGL 2 model built from the supplied front and three-quarter reference images. Its jointed pieces follow a single wearer. For the best fit, face the camera in good light. Very fast turns or crossed limbs can affect alignment. The browser's reduced motion setting skips the assembly and visor transitions.

The lightweight body tracker loads only while using Iron Man with the camera on. It processes the same video locally. If tracking slows down, toggle **Suit** off to keep using hand effects. If the armor disappears, bring both shoulders back into view.

Mouse and touch can operate the whiteboard without a camera. Boards autosave in this browser. With MongoDB enabled, use Boards → Back up to save a snapshot and Boards → Cloud to restore a backup as a new local copy. The gallery shows four boards per page, with the latest backups first. The API accepts up to 2 MB per save. A randomly generated browser key authorizes the guest's backups. The server stores its hash. Anyone with the key can access the backups. Clearing site data removes local boards and the key, so export important work first. There is no account recovery or automatic cross-device sync.

## Manage boards

Open **Boards** to rename, duplicate or remove local drawings. The check mark identifies the active board. **Back up** saves that board. Opening a backup creates an independent local copy. Removing a local board leaves its cloud backup intact, and deleting a backup leaves local copies intact. Both actions ask for confirmation.

Each board has its own undo and redo history for the current studio session, up to 60 edits on 10 boards. PNG exports use the board name. **Hide view** hides the camera thumbnail while tracking continues. Use **Stop camera** to release the camera.

| Shortcut | Action |
| --- | --- |
| Ctrl/Cmd+A | Select all strokes |
| Ctrl/Cmd+D | Duplicate the selection |
| Delete or Backspace | Remove selected strokes |
| Ctrl/Cmd+Z | Undo |
| Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y | Redo |
| Escape | Close a dialog, cancel a stroke or clear the selection |

If another tab changes the local library, saving in the older tab stops to avoid overwriting those changes. Export any unsaved drawings before reloading. The same warning applies when browser storage is full or blocked.
