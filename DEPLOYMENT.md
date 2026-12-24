# Deploy WritePad

Use the same [GitHub repository](https://github.com/shefin-franklin/write-pad) and the `main` branch for both services. All commands run in the repository root. There is no separate frontend directory.

| What you want | Steps |
| --- | --- |
| Air Canvas, Power FX, Iron Man, PNG export and browser autosave | [Deploy Vercel](#1-deploy-the-frontend-on-vercel). You can stop there. |
| All features including private guest backups | Complete steps 1–5. The browser calls Express on Render, and Express connects to MongoDB Atlas. |

The easiest order is **Vercel → Render → Atlas → Vercel**. This gives you the real frontend domain before you set up cross-origin requests, and the Render outbound addresses before you configure Atlas. Review each provider's plan and costs before creating resources.

## Settings at a glance

Replace the example hostnames with your assigned production hostnames. An origin includes the scheme and host, with no path, query, or trailing slash.

| Setting | Where to set it | Value |
| --- | --- | --- |
| `VITE_API_URL` | Vercel → Project → Settings → Environment Variables → Production | `https://your-api.onrender.com` after step 3. The app adds `/api`. |
| `CLIENT_ORIGIN` | Render → Web Service → Environment | `https://your-app.vercel.app` or your canonical custom domain |
| `MONGODB_URI` | Render → Web Service → Environment | Private Atlas driver URI including the database name. Omit it for device-only mode. |
| `PORT` | Local development only | Defaults to `4000`. Let Render assign its own port. |
| `TEST_MONGODB_URI` | Local tests or isolated CI only | Dedicated test database. Leave empty to skip the database integration test. |

Vite embeds `VITE_*` values in the downloadable JavaScript. Keep database credentials on Render. Never upload your whole local `.env` to Vercel. Render supplies `RENDER` automatically and the Blueprint selects Node 24.

## 1. Deploy the frontend on Vercel

1. In [Vercel](https://vercel.com/new), import `shefin-franklin/write-pad`. Grant the GitHub integration access to this repository if prompted.
2. Keep the root at the repository root, select **Vite**, and use **Node.js 24.x**. Confirm the production branch is `main`.
3. Use the settings from [vercel.json](vercel.json). The install command is `npm ci --include=dev`, the build command is `npm run build`, and the output directory is `dist`. Keep npm lifecycle scripts enabled. The postinstall script copies the MediaPipe model and WebAssembly files into `public/hands` and `public/pose` before Vite builds.
4. Leave `VITE_API_URL` unset for this first deployment. Click **Deploy**. Copy the stable production origin from the project's Domains page. A per-commit preview address changes with each deployment.
5. Open the HTTPS site directly. Start drawing, make a stroke, reload, and reopen Air Canvas. The stroke should still be present in that browser.

With Vercel alone, the optional request to `/api/health` can return 404. Drawing and local saves still work. Cloud controls appear only after a successful health check with cloud storage enabled.

## 2. Deploy the API on Render

In [Render](https://dashboard.render.com/), choose **New → Blueprint**, connect the same repository and branch, and select [render.yaml](render.yaml). When prompted for `CLIENT_ORIGIN`, paste the exact Vercel production origin from step 1. Review the service plan and apply the Blueprint. Leave `MONGODB_URI` unset for now.

If you prefer manual setup, create **one Web Service** with the following settings instead of creating the Blueprint.

| Render setting | Value |
| --- | --- |
| Runtime | Node |
| Branch | `main` |
| Root directory | Leave blank |
| Build command | `npm ci --omit=dev` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Environment | `NODE_VERSION=24` and `CLIENT_ORIGIN` from step 1 |

Copy the service's public HTTPS origin. Visit its `/api/health` path. Expect `{"ok":true,"cloud":false}` before connecting Atlas. A 404 at the bare API root is normal. The API starts on Render's assigned port. Node may log `.env not found. Continuing without it.` because Render injects environment variables directly.

## 3. Connect MongoDB Atlas

1. In [Atlas](https://cloud.mongodb.com/), create or select a project and cluster. Choose a region near your Render service where available.
2. Under **Database Access**, create a dedicated database user with the `readWrite` role scoped to the `writepad` database. Save the generated password in a password manager. The API creates the `boards` collection and a unique index on first connection.
3. In the Render service dashboard, find **Connect → Outbound** or the outbound IP addresses for the service. Add the listed IP addresses or CIDR ranges to the Atlas project's **Network Access → IP Access List**. Wait for the entries to become active. Keep access restricted to the required ranges.
4. In Atlas, select **Connect → Drivers → Node.js**. Copy the supplied connection string. Insert the database user and password, and put `writepad` between the hostname slash and the query string. Percent-encode reserved characters in the username or password once, keeping the rest of the URI intact. Preserve the query options supplied by Atlas.

   ```text
   mongodb+srv://USER:ENCODED_PASSWORD@CLUSTER_HOST/writepad?retryWrites=true&w=majority
   ```

5. On Render, add `MONGODB_URI` under **Environment**. Enter the complete URI as the value, without surrounding quotes. Save and redeploy. Wait for the deployment to become healthy.
6. Reload `/api/health`. Expect `{"ok":true,"cloud":true}`. This confirms database initialization at startup. Verify a real write and restore in step 5.

## 4. Point Vercel at Render

1. In Vercel's **Production** environment, set `VITE_API_URL` to the Render service's HTTPS origin. For example, use `https://your-api.onrender.com`. Leave off `/api`.
2. **Redeploy the frontend** from the Deployments page. A variable change only affects subsequent builds.
3. Open the stable production domain and reload. In browser developer tools under Network, confirm the health request goes to the Render host at `/api/health`. Open **Boards** in Air Canvas and check for **Back up** and **Cloud**.

The API accepts one browser origin. If you add a custom domain, set it as the canonical frontend domain, update `CLIENT_ORIGIN` on Render and redeploy the API. A different domain has separate browser storage and a different guest key. Export important work before switching. For preview testing, use a separate API with a fixed preview origin and a separate database.

## 5. Verify the deployment

Run these commands in Bash or another POSIX shell after replacing both sample origins.

```sh
WEB=https://your-app.vercel.app
API=https://your-api.onrender.com
curl -fsS "$API/api/health"
curl -fsSI "$WEB/hands/hand_landmark_full.tflite"
curl -fsSI "$WEB/hands/hands_solution_simd_wasm_bin.wasm"
curl -fsSI "$WEB/pose/pose_landmark_lite.tflite"
curl -fsSI "$WEB/pose/pose_solution_simd_wasm_bin.wasm"
curl -i -X OPTIONS "$API/api/boards" \
  -H "Origin: $WEB" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: authorization,content-type"
```

All four static files should return HTTP 200. The preflight should return 204, with `Access-Control-Allow-Origin` matching `$WEB` exactly, PUT in the allowed methods and both requested headers allowed.

- [ ] Draw with a mouse or touch, export a PNG, refresh and verify local autosave.
- [ ] On HTTPS, allow the camera. Point at a tool for one second, pinch to draw, release, then lasso and move a stroke. In Power FX, try an open palm, a fist and a pointing finger. Raise both hands and check that the energy ball follows the midpoint and grows as you spread your hands.
- [ ] In a WebGL 2 browser, toggle **Suit** in Power FX. Face the camera with both shoulders visible. Check the helmet and chest core follow your movements. Point at **Visor** for one second to lift the faceplate, then point away and back to close it. Open a palm to fire a beam. Turn off the suit and verify that the beam still works. Stop the camera.
- [ ] Select **Boards → Back up**, create a new board, then select **Boards → Cloud** and open the saved snapshot. Confirm it opens as a local copy.
- [ ] Open the same site in a fresh browser profile. The first guest's backups should be absent. In the original browser, delete only the test backup and confirm its local copy still opens.

## Local setup and tests

Install Node 24 and npm. In a fresh clone, copy [.env.example](.env.example) to `.env`. If you already have a local file, merge the example keys into it to preserve your settings.

```sh
git clone https://github.com/shefin-franklin/write-pad.git
cd write-pad
cp .env.example .env
npm ci
npm test
npm run build
npm run dev
```

On PowerShell use `Copy-Item .env.example .env` for the copy step. Open `http://localhost:3000`. Leave `VITE_API_URL` blank so Vite forwards `/api` to Express on the local `PORT`. Restart development processes after changing `.env`. Existing shell variables take precedence. The default test run runs the drawing, effects, and API checks and skips the MongoDB integration tests.

To enable local backups and the integration tests, run the following once with Docker available.

```sh
docker run -d --name writepad-db -p 127.0.0.1:27017:27017 -v writepad-data:/data/db mongo:8.0
```

For a stopped container, run `docker start writepad-db`. Replace the two empty entries in `.env` with these values, then rerun `npm test` and restart `npm run dev`.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/writepad
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/writepad_test
```

Use a dedicated test database. Each database test creates and drops a temporary collection. Check `curl -fsS http://localhost:3000/api/health` to verify the development proxy. The local Docker command uses loopback and is intended only for development.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| API requests go to Vercel or include `/api/api` | Verify the production scope and value of `VITE_API_URL`, remove any path and redeploy Vercel. |
| CORS error or browser preflight failure | Compare the browser's `location.origin` with Render's `CLIENT_ORIGIN`. Check the scheme, subdomain and trailing slash. Redeploy Render after editing it. |
| Render exits during database startup | Check the database user's permissions, URI encoding, cluster status, database name and Render outbound IP ranges. Use the Atlas driver URI. |
| Cloud buttons missing | Check `/api/health` directly. A sleeping service may need time to start. Reload the app once the API returns `cloud:true`. |
| Camera unavailable or model fails to load | Use the top-level HTTPS site or localhost, grant camera access, close other camera apps and enable WebGL. Check the model and WebAssembly requests above. Rebuild with npm postinstall enabled if files are missing. |
| A backup returns 413 or 429 | The JSON request limit is 2 MB. Split large drawings across boards. The API allows 45 board requests per IP per minute, so wait before retrying a rate-limited request. |
| Local API proxy fails | Check that `PORT` is free and different from 3000. Restart both processes with `npm run dev` and check for shell overrides. |

## Updates, rollback and data safety

- When automatic deployments are enabled, pushes to `main` trigger builds. Check both provider dashboards for the intended commit and repeat step 5. Keep API changes compatible with the previous frontend during rollout.
- If a release fails, restore the last working Vercel production deployment and roll back the Render service to a compatible successful deploy. Verify environment variables separately. Code rollback does not restore database contents.
- Guest access depends on a key stored in the browser. Clearing site data loses access. The gallery pages through backups in groups of four, most recent first. Set an Atlas backup policy appropriate to your plan, monitor usage and define a retention policy before public launch.
- Keep `.env` and all credentials out of Git. If a database password is exposed, rotate it in Atlas, update Render, redeploy and verify a backup and restore.
