import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID, randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";
import { pose } from "./src/camera.js";
import { shape, touches, inside, bounds, move } from "./src/board.js";
import { app, valid } from "./server/app.js";

test("lasso, line hit testing and moving keep originals intact", () => {
  const box = shape("Box", [5, 0], [500, 100]);
  assert.ok(inside([65, 54], box));
  assert.ok(!inside([605, 54], box));
  const s = { size: 5, points: box };
  assert.ok(touches(s, [250, 2]));
  assert.ok(!touches(s, [250, 50]));
  assert.deepEqual(bounds(move([s], 25, 75)), [14, 59, 527, 132]);
  assert.deepEqual(s.points[0], [5, 0]);
  assert.equal(shape("Oval", [0, 0], [100, 100]).length, 81);
});
test("distinguish gestures and keep a pinch through small fluctuations", () => {
  const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0.3 }));
  p[0].y = 0.5;
  p[9].y = 0.4;
  p[4].x = 0.2;
  assert.equal(pose(p, 1), "Fist");
  p[4].x = 0;
  assert.equal(pose(p, 1), "Pinch");
  p[4].x = 0.2;
  p[8].y = 0.1;
  assert.equal(pose(p, 1), "Point");
  for (const i of [12, 16, 20]) p[i].y = 0.1;
  assert.equal(pose(p, 1), "Palm");
  p[4] = { x: 0.02, y: 0.1 };
  assert.equal(pose(p, 1), "Pinch");
  p[4].x = 0.04;
  assert.equal(pose(p, 1, "Pinch"), "Pinch");
  assert.equal(pose(p, 1), "Palm");
});
const board = {
  id: randomUUID(),
  name: "Sample",
  strokes: [{ color: "#ffffaa", size: 5, points: [[25, 30]] }],
};
test("reject unsafe or broken drawing data", () => {
  assert.ok(valid(board));
  assert.ok(!valid({ ...board, id: { $ne: 1 } }));
  assert.ok(
    !valid({
      ...board,
      strokes: [{ ...board.strokes[0], points: [[1, null]] }],
    }),
  );
});
async function listen(t, collection) {
  const server = app(collection).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port + "/api";
}
test("guest mode exposes health and clearly disables cloud writes", async (t) => {
  const url = await listen(t);
  assert.deepEqual(await fetch(url + "/health").then((r) => r.json()), {
    ok: true,
    cloud: false,
  });
  assert.equal((await fetch(url + "/boards", { method: "PUT" })).status, 503);
});
test(
  "private MongoDB save, overwrite, and isolation",
  { skip: !process.env.TEST_MONGODB_URI },
  async (t) => {
    const client = new MongoClient(process.env.TEST_MONGODB_URI);
    const collection = client.db().collection("test_" + randomUUID());
    t.after(async () => {
      await collection.drop();
      await client.close();
    });
    const url = (await listen(t, collection)) + "/boards";
    const headers = {
      authorization: "Bearer " + randomBytes(32).toString("hex"),
      "content-type": "application/json",
    };
    const put = (item) =>
      fetch(url, { headers, method: "PUT", body: JSON.stringify(item) });
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await put({})).status, 400);
    assert.equal((await put(board)).status, 200);
    const latest = { ...board, name: "Edited" };
    assert.equal((await put(latest)).status, 200);
    assert.deepEqual(await fetch(url, { headers }).then((r) => r.json()), [
      latest,
    ]);
    headers.authorization = "Bearer " + randomBytes(32).toString("hex");
    assert.deepEqual(await fetch(url, { headers }).then((r) => r.json()), []);
  },
);

test(
  "cloud pages and deletion stay scoped to one guest",
  { skip: !process.env.TEST_MONGODB_URI },
  async (t) => {
    const client = new MongoClient(process.env.TEST_MONGODB_URI);
    const collection = client.db().collection("test_" + randomUUID());
    t.after(async () => {
      await collection.drop();
      await client.close();
    });
    const url = (await listen(t, collection)) + "/boards";
    const guest = () => ({
      authorization: "Bearer " + randomBytes(32).toString("hex"),
      "content-type": "application/json",
    });
    const headers = guest();
    for (let i = 0; i < 5; i++) {
      const r = await fetch(url, {
        headers,
        method: "PUT",
        body: JSON.stringify({ ...board, id: randomUUID() }),
      });
      assert.equal(r.status, 200);
    }
    const get = (page) =>
      fetch(url + "?page=" + page, { headers }).then((r) => r.json());
    const a = await get(0),
      b = await get(1);
    assert.equal(a.boards.length, 4);
    assert.equal(a.more, true);
    assert.equal(b.boards.length, 1);
    assert.equal(b.more, false);
    const path = url + "/" + b.boards[0].id;
    assert.equal(
      (await fetch(path, { headers: guest(), method: "DELETE" })).status,
      404,
    );
    assert.equal(
      (await fetch(path, { headers, method: "DELETE" })).status,
      204,
    );
    assert.equal((await get(0)).more, false);
    assert.equal((await fetch(url + "?page=-1", { headers })).status, 400);
  },
);
