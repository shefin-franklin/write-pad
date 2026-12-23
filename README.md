# WritePad

A gesture-controlled whiteboard and camera effects studio. React and Vite run in the browser. Express and the MongoDB Node driver provide optional guest backups.

## Deploy

Follow the [deployment guide](DEPLOYMENT.md) for Vercel, Render and MongoDB Atlas. It includes provider settings, verification, troubleshooting and rollback. See [.env.example](.env.example) for local defaults and production examples.

## Run locally

Use Node 24 and npm. From the repository root, run `npm ci`, copy `.env.example` to `.env`, then run `npm run dev`. Open localhost on port 3000. Vite forwards /api requests to the API port (4000 by default). Installation copies the MediaPipe Hands assets into the ignored public/hands directory. Camera frames are processed locally with WebGL. The browser needs HTTPS or localhost and camera permission.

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

Choose Air Canvas or Power FX and press **Enable camera**. Keep your hands visible in good light. Point to aim. Hover over a button for one second or pinch to activate it. After selecting a tool, release before beginning a new gesture.

- **Pen and shapes** — pinch index finger to thumb, move, then release. Keep other fingers open for clearer pinch recognition. Palette sets ink color and stroke width.
- **Lasso** — pinch and circle strokes, then release. Pinch or close a fist inside the selection to drag it. Copy makes an offset duplicate you can move. Delete removes the selection.
- **Eraser** removes whole strokes. Undo and redo also support Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. PNG exports the drawing on white at 1600 × 900.
- **Power FX** — show both hands to create an energy ball between your palms. Spread them to expand it, bring them closer to shrink it, and move them together to steer. Lower one hand to return to single-hand effects. Open your palm and aim your fingers for a light beam, make a fist for an electric orb, or extend just your index finger for lightning. Point with one hand to use the toolbar. Return to Canvas to resume drawing.

Mouse and touch can operate the whiteboard without a camera. Boards autosave in this browser. With MongoDB enabled, use Boards → Back up to save a snapshot and Boards → Cloud to restore a backup as a new local copy. The gallery lists the 20 most recent cloud saves. The API accepts up to 2 MB per save. A randomly generated browser key authorizes the guest's backups. The server stores its hash. Anyone with the key can access the backups. Clearing site data removes local boards and the key, so export important work first. There is no account recovery or automatic cross-device sync.
