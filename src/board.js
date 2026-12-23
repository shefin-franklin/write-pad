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
export function touches(s, [x, y]) {
  return s.points.some(([u, v], i, p) => {
    const [a, b] = p[i - 1] || p[i],
      dx = u - a,
      dy = v - b;
    const t = Math.min(
      1,
      Math.max(0, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
    );
    return Math.hypot(x - a - dx * t, y - b - dy * t) < 18 + s.size / 2;
  });
}
export function bounds(strokes) {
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
  dx = Math.min(W - l - 16, Math.max(-l - w + 16, dx));
  dy = Math.min(H - t - 16, Math.max(-t - h + 16, dy));
  return strokes.map((s) => ({
    ...s,
    points: s.points.map(([x, y]) => [x + dx, y + dy]),
  }));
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
    c.strokeRect(...bounds(selected));
  }
  if (lasso.length) path({ points: lasso, color: "#6940eb", size: 4 });
  c.restore();
}
export function download(strokes) {
  const el = document.createElement("canvas");
  el.width = W;
  el.height = H;
  render(el, strokes);
  const c = el.getContext("2d");
  c.globalCompositeOperation = "destination-over";
  c.fillStyle = "white";
  c.fillRect(0, 0, W, H);
  const a = document.createElement("a");
  a.download = "WritePad.png";
  a.href = el.toDataURL();
  a.click();
}
