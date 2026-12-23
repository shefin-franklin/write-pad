// Screen coordinates follow the mirrored, cover-fitted video.
export function project(p, aspect, w, h) {
  const width = Math.max(w, h * aspect),
    height = width / aspect;
  return [w / 2 + (0.5 - p.x) * width, h / 2 + (p.y - 0.5) * height];
}

export function effects(canvas, hand, aspect, gesture, time) {
  const w = (canvas.width = canvas.clientWidth),
    h = (canvas.height = canvas.clientHeight);
  if (!hand) return;
  const c = canvas.getContext("2d");
  const pt = (i) => project(hand[i], aspect, w, h);
  const [x, y] = pt(9),
    [a, b] = pt(0),
    [u, v] = pt(8),
    [m, n] = pt(6);
  const r = Math.max(45, Math.min(155, Math.hypot(x - a, y - b)));
  c.globalCompositeOperation = "lighter";
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "white");
    g.addColorStop(0.16, color);
    g.addColorStop(1, color + "00");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function arc(x, y, X, Y, jitter, color, size) {
    c.beginPath();
    c.moveTo(x, y);
    for (let i = 1; i < 30; i++) {
      const t = i / 30,
        offset = () => jitter * (Math.random() - 0.5);
      c.lineTo(x + (X - x) * t + offset(), y + (Y - y) * t + offset());
    }
    c.lineTo(X, Y);
    c.shadowColor = color;
    c.shadowBlur = 14;
    c.strokeStyle = color;
    c.lineWidth = size;
    c.stroke();
    c.strokeStyle = "white";
    c.shadowBlur = 6;
    c.lineWidth = size / 3;
    c.stroke();
  }
  if (gesture === "Palm") {
    const angle = Math.atan2(y - b, x - a),
      len = w + h;
    c.translate(x, y);
    c.rotate(angle);
    const width = r * (0.35 + Math.sin(time / 50) * 0.04);
    const g = c.createLinearGradient(0, -width, 0, width);
    ["#ff4d0000", "#ff5714", "#ffffdc", "#ff5714", "#ff4d0000"].forEach(
      (col, i) => g.addColorStop(i / 4, col),
    );
    c.fillStyle = g;
    c.fillRect(0, -width, len, width * 2);
    arc(0, 0, len, 0, 14, "#ff9e12", width * 0.4);
    glow(0, 0, r, "#fc6411");
  } else if (gesture === "Fist") {
    glow(x, y, r * 1.6, "#7132ff");
    for (let j = 0; j < 7; j++) {
      c.beginPath();
      for (let i = 0; i <= 70; i++) {
        const angle = (i * Math.PI) / 35,
          d =
            r *
            (0.82 +
              0.11 * Math.sin(angle * 3 + time / 180 + j) +
              Math.random() * 0.07);
        c.lineTo(x + d * Math.cos(angle), y + d * Math.sin(angle));
      }
      c.shadowColor = "#5421ff";
      c.shadowBlur = 12;
      c.strokeStyle = j % 2 ? "#82bfff" : "#8e44ff";
      c.lineWidth = 2;
      c.stroke();
      const angle = time / 400 + j * 1.2;
      arc(
        x,
        y,
        x + r * Math.cos(angle),
        y + r * Math.sin(angle),
        r * 0.23,
        "#734cff",
        2,
      );
    }
  } else if (gesture === "Point") {
    const theta = Math.atan2(v - n, u - m);
    glow(u, v, 57, "#00bfff");
    for (let i = -1; i <= 1; i++) {
      const angle = theta + i * 0.16;
      arc(
        u,
        v,
        u + (w + h) * Math.cos(angle),
        v + (w + h) * Math.sin(angle),
        70,
        "#009cff",
        i ? 3 : 7,
      );
    }
  }
}
