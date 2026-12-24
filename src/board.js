export const W = 1600,
  H = 900;
export const colors = [
  "#191916",
  "#ff521c",
  "#6640e0",
  "#146bfb",
  "#008660",
  "#e12667",
];
export function shape(type, a, b) {
  const [x, y] = a,
    [u, v] = b;
  if (type === "Box") return [a, [u, y], b, [x, v], a];
  if (type === "Oval")
    return Array.from({ length: 81 }, (_, i) => [
      (x + u + (x - u) * Math.cos((i * Math.PI) / 40)) / 2,
      (y + v + (y - v) * Math.sin((i * Math.PI) / 40)) / 2,
    ]);
  return [a, b];
}
export function inside([x, y], poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i],
      [c, d] = poly[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
function distanceToSegment([x, y], [a, b], [u, v]) {
  const dx = u - a,
    dy = v - b;
  const t = Math.min(
    1,
    Math.max(0, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
  );
  return Math.hypot(x - a - dx * t, y - b - dy * t);
}

function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function intersects(a, b, c, d) {
  for (let i = 0; i < 2; i++) {
    if (
      Math.max(a[i], b[i]) < Math.min(c[i], d[i]) ||
      Math.max(c[i], d[i]) < Math.min(a[i], b[i])
    )
      return false;
  }
  return (
    cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0
  );
}

// Test the entire eraser sweep, including the gaps between camera frames.
export function touches(s, from, to = from) {
  const radius = 18 + s.size / 2;
  return s.points.some((b, i, points) => {
    const a = points[i - 1] ?? b;
    return (
      distanceToSegment(from, a, b) <= radius ||
      (to !== from &&
        (intersects(from, to, a, b) ||
          distanceToSegment(to, a, b) <= radius ||
          distanceToSegment(a, from, to) <= radius ||
          distanceToSegment(b, from, to) <= radius))
    );
  });
}

export function lassoSelection(strokes, path) {
  if (
    path.length < 3 ||
    path.every((p) => Math.hypot(p[0] - path[0][0], p[1] - path[0][1]) < 8)
  ) {
    const single = strokes.findLast((s) => touches(s, path[0]));
    return single ? [single] : [];
  }
  const [l, t, w, h] = bounds([{ points: path }]);
  return strokes.filter(({ points }) => {
    if (inside(points[0], path)) return true;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      if (
        Math.max(a[0], b[0]) < l ||
        Math.min(a[0], b[0]) > l + w ||
        Math.max(a[1], b[1]) < t ||
        Math.min(a[1], b[1]) > t + h
      )
        continue;
      if (path.some((p, j) => intersects(a, b, p, path[(j + 1) % path.length])))
        return true;
    }
    return false;
  });
}

export function constrain([x, y]) {
  return [Math.min(W, Math.max(0, x)), Math.min(H, Math.max(0, y))];
}

export function bounds(strokes) {
  if (!strokes.length) return [0, 0, 0, 0];
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const s of strokes)
    for (const [x, y] of s.points) {
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  return [l - 16, t - 16, r - l + 32, b - t + 32];
}
export function move(strokes, dx, dy) {
  const [l, t, w, h] = bounds(strokes);
  dx = Math.min(W - l - w + 16, Math.max(-l - 16, dx));
  dy = Math.min(H - t - h + 16, Math.max(-t - 16, dy));
  if (!dx && !dy) return strokes;
  return strokes.map((s) => ({
    ...s,
    points: s.points.map(([x, y]) => [x + dx, y + dy]),
  }));
}
export function duplicateSelection(strokes) {
  const [l, t, w, h] = bounds(strokes);
  const offset = (min, span, limit) =>
    limit - min - span + 16 >= 45 || limit - min - span + 16 > min + 16
      ? 45
      : -45;
  const copy = move(strokes, offset(l, w, W), offset(t, h, H));
  return copy === strokes ? structuredClone(strokes) : copy;
}

export function drawSegment(canvas, { color, size }, from, to) {
  const c = canvas.getContext("2d");
  c.lineCap = "round";
  c.lineWidth = size;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(...from);
  c.lineTo(to[0] + (from === to ? 0.01 : 0), to[1]);
  c.stroke();
}

export function render(canvas, strokes, selected = [], lasso = []) {
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, W, H);
  c.lineCap = c.lineJoin = "round";
  function path({ points, color, size }) {
    c.strokeStyle = color;
    c.lineWidth = size;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points) c.lineTo(...p);
    if (points.length === 1) c.lineTo(points[0][0] + 0.01, points[0][1]);
    c.stroke();
  }
  strokes.forEach(path);
  c.save();
  c.setLineDash([10, 9]);
  if (selected.length) {
    c.strokeStyle = "#6940eb";
    c.lineWidth = 3;
    const [x, y, w, h] = bounds(selected);
    c.strokeRect(
      Math.max(2, x),
      Math.max(2, y),
      Math.min(W - 2, x + w) - Math.max(2, x),
      Math.min(H - 2, y + h) - Math.max(2, y),
    );
  }
  if (lasso.length)
    path({ points: [...lasso, lasso[0]], color: "#6940eb", size: 4 });
  c.restore();
}
export function download(strokes, name = "WritePad") {
  const el = document.createElement("canvas");
  el.width = W;
  el.height = H;
  render(el, strokes);
  const c = el.getContext("2d");
  c.globalCompositeOperation = "destination-over";
  c.fillStyle = "white";
  c.fillRect(0, 0, W, H);
  const a = document.createElement("a");
  a.download =
    (name.replace(/[^\p{L}\p{N} ._-]/gu, "-").trim() || "WritePad") + ".png";
  a.href = el.toDataURL();
  a.click();
}
