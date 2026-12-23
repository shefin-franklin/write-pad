import test from "node:test";
import assert from "node:assert/strict";
import {
  move,
  duplicateSelection,
  touches,
  lassoSelection,
  constrain,
  W,
  H,
} from "./src/board.js";
import { library } from "./src/storage.js";

const long = {
  points: [
    [0, 100],
    [900, 100],
  ],
  size: 5,
  color: "#191916",
};
const dot = { points: [[400, 100]], size: 4, color: "#191916" };

test("lasso catches crossing segments, selects dots and taps topmost strokes", () => {
  const all = [long, dot];
  assert.deepEqual(
    lassoSelection(all, [
      [380, 80],
      [420, 80],
      [420, 120],
      [380, 120],
    ]),
    all,
  );
  assert.deepEqual(lassoSelection(all, [[400, 100]]), [dot]);
  assert.deepEqual(
    lassoSelection(all, [
      [10, 400],
      [20, 400],
      [10, 450],
    ]),
    [],
  );
});
test("continuous eraser sweep catches crossed strokes without erasing distant ones", () => {
  assert.equal(touches(long, [400, 0], [400, 200]), true);
  assert.equal(touches(dot, [400, 0], [400, 200]), true);
  assert.equal(touches(dot, [460, 0], [460, 200]), false);
});
test("move and duplicate preserve group offsets and keep the selection on the canvas", () => {
  const all = [long, dot];
  assert.equal(move(all, 0, 0), all);
  const bottomRight = move(all, 10000, 10000);
  assert.deepEqual(bottomRight[0].points[1], [W, H]);
  assert.deepEqual(bottomRight[1].points[0], [W - 500, H]);
  const copy = duplicateSelection(bottomRight);
  assert.deepEqual(copy[0].points[1], [W - 45, H - 45]);
  assert.deepEqual(constrain([-100, 10000]), [0, H]);
  assert.deepEqual(move(copy, -10000, -10000)[0].points[0], [0, 0]);
});

test("recover readable boards and refuse stale overwrites", (t) => {
  const entries = new Map();
  const storage = {
    getItem: (k) => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, v),
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
  t.after(() => delete globalThis.localStorage);
  entries.set("writepad-v1", "[]");
  const store = library();
  assert.equal(store.boards.length, 1);
  const damaged = JSON.stringify([{}, ...store.boards]);
  entries.set("writepad-v1", damaged);
  const recovered = library();
  assert.equal(recovered.boards.length, 1);
  assert.equal(recovered.save(recovered.boards), "");
  assert.ok([...entries.values()].includes(damaged));
  const older = library();
  const latest = [{ ...recovered.boards[0], strokes: [dot] }];
  assert.equal(recovered.save(latest), "");
  assert.match(older.save(older.boards), /Another tab/);
  assert.deepEqual(library().boards, latest);
});

test("new board names skip numbers already in use", async () => {
  const { fresh } = await import("./src/storage.js");
  assert.equal(
    fresh([{ name: "Board 1" }, { name: "Board 3" }]).name,
    "Board 2",
  );
});
