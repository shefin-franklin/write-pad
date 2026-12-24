// Coordinates are in the wearer's local frame. X goes right, Y down, Z
// toward the camera. Each moving part has its own indexed triangle mesh.
const red = [0.69, 0.028, 0.086],
  ruby = [0.43, 0.022, 0.065],
  gold = [0.95, 0.72, 0.43],
  bronze = [0.65, 0.41, 0.23],
  steel = [0.33, 0.35, 0.4],
  black = [0.068, 0.05, 0.077],
  white = [2, 1, 1],
  cyan = [2, 0.25, 0.94];

const blend = (a, b, t) => a + (b - a) * t;
function mesh() {
  const vertices = [],
    indices = [];
  // Build a grid with shared vertex normals. Sharp creases use adjacent
  // rings close together, leaving long surfaces smooth between the seams.
  function grid(color, columns, rows, sample) {
    const base = vertices.length / 9;
    const points = [];
    for (let j = 0; j <= rows; j++) {
      const line = [];
      for (let i = 0; i <= columns; i++) line.push(sample(i / columns, j));
      points.push(line);
    }
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const p = points[j][i];
        const l = points[j][Math.max(0, i - 1)],
          r = points[j][Math.min(columns, i + 1)];
        const t = points[Math.max(j - 1, 0)][i],
          b = points[Math.min(j + 1, rows)][i];
        const dx = r[0] - l[0],
          dy = r[1] - l[1],
          dz = r[2] - l[2];
        const ex = b[0] - t[0],
          ey = b[1] - t[1],
          ez = b[2] - t[2];
        const nx = dy * ez - dz * ey,
          ny = dz * ex - dx * ez,
          nz = dx * ey - dy * ex;
        const len = Math.hypot(nx, ny, nz) || 1;
        vertices.push(...p, nx / len, ny / len, nz / len, ...color);
        if (i < columns && j < rows) {
          const a = base + j * (columns + 1) + i,
            d = a + columns + 1;
          indices.push(a, a + 1, d, d, a + 1, d + 1);
        }
      }
    }
  }
  // Rounded cross sections [height, radius, depth, forward offset, edge rise].
  function shell(color, rows, x = 0, power = 1) {
    grid(color, 48, rows.length - 1, (u, j) => {
      const [y, w, d, z = 0, rise = 0] = rows[j];
      const a = (u - 0.5) * 2 * Math.PI;
      const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), power);
      const s = curve(Math.sin(a));
      return [x + w * s, y + rise * s * s, z + d * curve(Math.cos(a))];
    });
  }
  // Curved sheet metal between two rails. Each row gives the endpoints
  // [x,y,z, x,y,z] and optional outward curvature between them.
  function plate(color, rows, sign = 1) {
    grid(color, 16, rows.length - 1, (u, j) => {
      const [x, y, z, X, Y, Z, bulge = 0] = rows[j];
      return [sign * blend(x, X, u), blend(y, Y, u), blend(z, Z, u) + 4 * bulge * u * (1 - u)];
    });
  }
  function pair(color, rows) {
    plate(color, rows);
    plate(color, rows, -1);
  }
  // Symmetric shield with a curved front, for the reactor and chin.
  function shield(color, rows) {
    grid(color, 32, rows.length - 1, (u, j) => {
      const [y, w, z, drop = 0, rise = 0] = rows[j],
        s = 2 * u - 1;
      return [w * s, y + rise * s * s, z - drop * s * s];
    });
  }
  return { vertices, indices, shell, pair, shield };
}

function helmet() {
  const m = mesh(),
    { shell, pair } = m;
  shell(
    red,
    [
      [-65, 3, 3],
      [-64, 15, 17],
      [-61, 25, 27],
      [-55, 36, 39],
      [-47, 43, 44],
      [-36, 47, 47],
      [-21, 49, 48],
      [-19, 49, 46],
    ],
    0,
    0.82,
  );
  pair(ruby, [
    [30, -43, 29, 43, -43, -3],
    [36, -26, 32, 49, -26, -3],
    [38, -6, 29, 50, -6, -2],
    [36, 13, 30, 48, 14, 0],
    [28, 32, 33, 43, 27, 4],
    [21, 47, 34, 27, 45, 10],
    [19, 55, 30, 22, 53, 18],
  ]);
  pair(red, [
    [34, -45, 29, 40, -45, 22, 2],
    [39, -30, 32, 47, -28, 19, 3],
    [40, -8, 34, 49, -12, 18, 3],
    [38, 15, 34, 47, 16, 18, 2],
    [26, 34, 38, 40, 30, 22, 2],
    [20, 50, 39, 27, 45, 26],
    [16, 56, 36, 22, 53, 25],
  ]);
  pair(steel, [
    [39, 4, 36, 46, -1, 22],
    [36, 15, 36, 45, 10, 25],
    [26, 32, 40, 35, 27, 29],
    [23, 38, 39, 27, 36, 34],
  ]);
  for (const side of [-1, 1]) {
    shell(
      steel,
      [
        [-21, 1, 4],
        [-17, 5, 13],
        [-8, 7, 19],
        [9, 7, 19],
        [19, 5, 13],
        [23, 1, 5],
      ],
      side * 45,
    );
    shell(
      red,
      [
        [-18, 1, 3, 6],
        [-11, 5, 11, 6],
        [9, 5, 12, 6],
        [19, 1, 3, 6],
      ],
      side * 47,
    );
  }
  return m;
}

function faceplate() {
  const m = mesh(),
    { shell, pair, shield } = m;
  // The recessed liner closes the gaps around the faceplate when turned.
  shell(ruby, [
    [-54, 23, 10, 24],
    [-41, 39, 16, 22],
    [-29, 43, 18, 19],
    [-2, 44, 21, 20],
    [20, 37, 19, 21],
    [45, 22, 10, 31],
    [53, 15, 7, 30],
  ]);
  // Red crown inset into the swept gold brow.
  shield(red, [
    [-60, 13, 37, 3],
    [-55, 26, 44, 7],
    [-46, 32, 49, 10],
    [-23, 13, 54, 2],
    [-20, 8, 54, 1],
  ]);
  pair(bronze, [
    [9, -20, 54, 34, -49, 36, 3],
    [10, -15, 54, 39, -44, 31, 4],
    [9, 4, 53, 43, 2, 34, 4],
    [19, 33, 48, 34, 21, 34, 2],
    [16, 43, 47, 19, 42, 43],
  ]);
  pair(gold, [
    [9, -20, 55, 32, -48, 40, 3],
    [9, -17, 56, 37, -46, 36, 3.8],
    [9, -13, 57, 39, -38, 37, 4],
    [9, -7, 57, 40, -21, 38, 3],
    [9, -4, 56, 40, -13, 38, 3],
    [9, -2, 55, 39, -9, 38, 3],
  ]);
  shield(gold, [
    [-20, 9.5, 56, 1],
    [-17, 9.5, 57, 1],
    [-13, 9.5, 58, 1],
    [-7, 9.5, 58, 1],
    [-4, 9.5, 57, 1],
    [-2, 9.5, 56, 1],
  ]);
  shield(gold, [
    [-4, 9, 54, 1],
    [6, 10, 55, 2],
    [14, 14, 54, 2],
    [33, 15, 52, 3],
  ]);
  // Recessed sockets, emissive lenses and gold cheek panels.
  pair(black, [
    [7, -3, 56, 40, -12, 40, 3.9],
    [9, 6, 56, 39, -1, 41, 4],
    [16, 10, 55, 34, 3, 46, 2],
  ]);
  pair(cyan, [
    [10, 0, 56.6, 37, -8, 44, 2.9],
    [13, 6, 56.3, 36, -3, 45, 2.9],
    [17, 7, 55, 31, 1, 48, 2],
  ]);
  pair(white, [
    [12, 0.5, 57, 36, -6.5, 45, 3],
    [14, 5, 57, 35, -3, 46, 3],
    [18, 5.5, 56, 30, 0, 49, 2.5],
  ]);
  pair(gold, [
    [0, -1, 56, 8, -1, 55.5],
    [0, 5, 56, 11, 6, 55],
    [0, 9, 56, 18, 8, 54, 0.6],
    [0, 12, 56, 36, 2, 44, 3],
    [0, 22, 55, 35, 13, 44, 2.7],
    [0, 30, 54, 26, 31, 44, 2.3],
    [0, 33, 53, 19, 40, 46, 1.2],
  ]);
  pair(gold, [
    [37, 1, 43, 40, -2, 38],
    [35, 11, 44, 40, 7, 37],
    [26, 30, 45, 33, 22, 39],
    [19, 41, 46, 22, 40, 42],
  ]);
  shield(black, [
    [31, 13, 54, 3],
    [32, 16, 54, 4, 1],
    [36, 20, 53, 6, 6],
    [41, 16, 50, 5, 3],
  ]);
  shield(gold, [
    [35, 13, 54, 2],
    [36, 15, 54, 3],
    [40, 18, 53, 5, 4],
    [47, 17, 51, 5, 1],
    [49, 15, 49, 4],
    [51, 15, 44, 4],
  ]);
  shield(ruby, [
    [49, 17, 48, 5],
    [51, 20, 47, 6],
    [56, 18, 42, 5],
    [58, 14, 35, 3],
  ]);
  return m;
}

function torso() {
  const m = mesh(),
    { shell, pair, shield } = m;
  shell(
    black,
    [
      [-20, 35, 30],
      [-7, 99, 32],
      [46, 93, 46],
      [105, 74, 45],
      [158, 60, 37],
      [210, 70, 45],
      [246, 72, 38],
      [271, 32, 30],
    ],
    0,
    0.83,
  );
  // Underarm ribs and abdominal lamellae overlap as the waist bends.
  for (let i = 0; i < 6; i++) {
    const y = 67 + i * 16,
      w = 89 - 4 * i;
    shell(
      i % 2 ? ruby : steel,
      [
        [y, w - 6, 43, 0, -14],
        [y + 3, w, 47, 0, -14],
        [y + 9, w - 1, 46, 0, -16],
        [y + 14, w - 6, 40, 0, -15],
      ],
      0,
      0.82,
    );
  }
  shell(ruby, [
    [166, 56, 32],
    [196, 68, 47],
    [222, 77, 49],
    [239, 76, 50],
    [262, 47, 45],
    [280, 29, 32],
    [284, 18, 23],
  ]);
  for (let i = 0; i < 5; i++) {
    const y = 88 + i * 25,
      w = 64 - i * 3;
    shell(
      red,
      [
        [y - 10, w - 5, 48, 5, -5],
        [y - 6, w, 50, 6, -8],
        [y + 4, w, 52, 6, -12],
        [y + 14, w - 3, 50, 5, -16],
        [y + 20, w - 8, 48, 4, -16],
        [y + 22, w - 9, 45, 3, -16],
      ],
      0,
      0.78,
    );
  }
  pair(gold, [
    [64, 143, 25, 69, 138, 19, 1],
    [58, 152, 34, 69, 144, 22, 1],
    [53, 178, 39, 62, 175, 30, 1],
    [43, 193, 43, 57, 189, 35, 1],
    [45, 197, 41, 48, 197, 40],
  ]);
  pair(red, [
    [4, 220, 50, 56, 189, 33, 2],
    [12, 230, 52, 68, 199, 29, 4],
    [20, 254, 49, 74, 219, 22, 5],
    [21, 266, 43, 59, 235, 33, 4],
    [17, 272, 39, 42, 249, 40, 1],
  ]);
  // Upper breastplate with inset clavicle trim.
  shell(
    red,
    [
      [-33, 34, 27],
      [-28, 50, 34],
      [-14, 87, 43],
      [-7, 98, 45],
      [6, 99, 50],
      [34, 96, 57],
      [55, 92, 57],
      [81, 82, 56, 0, -12],
      [92, 69, 55, 0, -20],
      [97, 58, 53, 0, -19],
    ],
    0,
    0.82,
  );
  pair(steel, [
    [19, -22, 35, 37, -26, 25],
    [37, -12, 46, 71, -19, 26, 3],
    [64, 4, 43, 89, -8, 22, 4],
    [78, 19, 41, 96, -5, 18, 2],
    [88, 47, 32, 97, 13, 12, 2],
  ]);
  pair(red, [
    [24, -22, 36, 38, -27, 26],
    [32, -18, 43, 60, -22, 24, 3],
    [47, -6, 49, 72, -15, 28, 2],
    [63, -1, 44, 74, -9, 34],
  ]);
  pair(white, [
    [55, -8, 45, 69, -11, 36],
    [55, -5, 46, 71, -9, 36],
    [62, 0, 46, 69, -7, 38],
  ]);
  pair(ruby, [
    [0, 31, 61, 69, -3, 39, 4],
    [0, 46, 67, 89, 21, 37, 7],
    [0, 65, 67, 92, 40, 32, 9],
    [0, 95, 63, 76, 61, 42, 6],
    [0, 99, 60, 58, 86, 49, 3],
    [0, 102, 58, 34, 99, 54, 1],
  ]);
  pair(red, [
    [0, 31, 61, 67, -2, 40, 4],
    [0, 35, 66, 75, 1, 39, 6],
    [0, 44, 69, 87, 17, 39, 8],
    [0, 58, 70, 91, 33, 36, 10],
    [0, 72, 68, 87, 45, 38, 10],
    [0, 89, 66, 72, 61, 46, 7],
    [0, 95, 64, 52, 84, 53, 4],
    [0, 98, 63, 32, 97, 59, 1],
  ]);
  shield(ruby, [
    [-13, 35, 46, 3],
    [-9, 29, 51, 4],
    [14, 23, 56, 2],
    [31, 12, 62, 2],
  ]);
  shield(steel, [
    [-13, 30, 46, 3],
    [-9, 25, 52, 3],
    [-6, 21, 53, 2],
    [-4, 18, 52, 1],
  ]);
  // Rounded triangular arc reactor, milled bezel and luminous inner diffuser.
  for (const [size, z, color] of [
    [1.28, 70, black],
    [1.17, 72, steel],
    [1.08, 74, cyan],
    [0.96, 75, white],
  ]) {
    shield(
      color,
      [
        [-16, 14, 0],
        [-13, 19, 1],
        [-8, 20, 2],
        [14, 10, 2],
        [17, 7, 1],
        [17.5, 5, 0],
      ].map(([y, w, d]) => [39 + y * size, w * size, z + d, 1]),
    );
  }
  return m;
}

function joint(color, width) {
  const m = mesh();
  m.shell(color, [
    [-width, 0.4, 0.4],
    [-width * 0.8, width * 0.64, width * 0.64],
    [0, width, width],
    [width * 0.8, width * 0.64, width * 0.64],
    [width, 0.4, 0.4],
  ]);
  return m;
}

function limbs() {
  const upper = mesh(),
    forearm = mesh(),
    thigh = mesh(),
    shin = mesh(),
    boot = mesh(),
    glove = mesh(),
    shoulder = mesh(),
    neck = mesh();
  neck.shell(ruby, [
    [0, 28, 23],
    [44, 30, 25],
    [83, 31, 28],
    [109, 39, 32],
  ]);
  for (let i = 0; i < 5; i++) {
    let y = 35 + i * 14;
    neck.shell(red, [
      [y, 28, 26],
      [y + 6, 31, 28],
      [y + 12, 30, 26],
    ]);
  }
  shoulder.shell(ruby, [
    [-32, 6, 7],
    [-28, 19, 19],
    [-11, 33, 32],
    [8, 36, 33],
    [35, 32, 24],
    [41, 20, 19],
  ]);
  shoulder.shell(gold, [
    [-30, 7, 8, 7],
    [-25, 20, 22, 6],
    [-12, 29, 29, 7],
    [3, 33, 33, 7],
    [22, 34, 32, 6, -7],
    [30, 30, 28, 7, -6],
    [32, 27, 24, 7, -6],
  ]);
  shoulder.pair(steel, [
    [19, -20, 24, 21, -19, 23],
    [27, -5, 28, 30, -7, 21],
    [30, 20, 24, 34, 14, 12],
    [20, 29, 30, 26, 27, 23],
  ]);
  upper.shell(steel, [
    [-4, 24, 26],
    [35, 28, 28],
    [65, 28, 25],
    [102, 23, 22],
  ]);
  upper.shell(gold, [
    [10, 24, 25, 4],
    [25, 28, 28, 5],
    [48, 31, 30, 4],
    [64, 30, 30, 4],
    [79, 27, 26, 3],
    [92, 20, 20, 4],
    [94, 17, 15, 4],
  ]);
  upper.shield(bronze, [
    [90, 13, 27, 3, -6],
    [93, 13, 25, 2, -5],
    [97, 10, 19, 3],
  ]);
  forearm.shell(ruby, [
    [-8, 15, 14],
    [2, 23, 24],
    [26, 30, 31],
    [50, 29, 27],
    [85, 19, 19],
    [103, 20, 20],
  ]);
  forearm.shell(red, [
    [0, 15, 16, 5],
    [10, 24, 27, 6],
    [24, 28, 29, 6],
    [41, 27, 27, 5],
    [58, 24, 24, 5, -8],
    [74, 19, 20, 5, -10],
    [76, 17, 18, 4, -11],
  ]);
  forearm.pair(steel, [
    [16, 14, 29, 21, 9, 20],
    [18, 33, 31, 26, 20, 23],
    [16, 47, 29, 28, 34, 17],
    [13, 56, 27, 21, 50, 20],
  ]);
  forearm.shield(red, [
    [67, 18, 25, 7, -10],
    [73, 20, 27, 9, -10],
    [90, 16, 24, 7, -3],
    [97, 17, 20, 6, -2],
  ]);
  glove.shell(red, [
    [-9, 18, 17],
    [6, 21, 20],
    [31, 25, 19],
    [63, 25, 17],
    [91, 21, 15],
    [101, 15, 10],
  ]);
  for (let i = -1.5; i <= 1.5; i++) {
    glove.shell(
      ruby,
      [
        [54, 5, 5, 14],
        [62, 6, 7, 14],
        [78, 6, 7, 14],
        [93, 5, 5, 12],
        [99, 2, 3, 10],
      ],
      i * 11.4,
    );
  }
  glove.shield(steel, [
    [13, 3, 20],
    [21, 11, 22],
    [32, 12, 22],
    [40, 4, 19],
  ]);
  glove.shield(white, [
    [16, 3, 22],
    [22, 9, 24],
    [30, 9, 24],
    [37, 3, 22],
  ]);
  thigh.shell(ruby, [
    [-9, 27, 26],
    [6, 41, 38],
    [32, 43, 41],
    [60, 39, 38],
    [89, 31, 30],
    [100, 28, 26],
  ]);
  thigh.shell(gold, [
    [12, 28, 30, 10],
    [18, 38, 37, 9],
    [33, 40, 41, 8],
    [57, 37, 38, 7],
    [81, 30, 28, 6],
    [85, 28, 25, 6],
  ]);
  thigh.pair(bronze, [
    [14, 16, 47, 19, 17, 44],
    [24, 31, 42, 31, 24, 35],
    [26, 54, 36, 35, 35, 29],
    [20, 73, 32, 34, 58, 22],
    [11, 83, 31, 22, 80, 22],
  ]);
  thigh.shield(gold, [
    [70, 8, 40, 3],
    [81, 17, 40, 6],
    [94, 17, 36, 7],
    [103, 10, 30, 4],
  ]);
  shin.shell(black, [
    [-7, 20, 21],
    [7, 31, 30],
    [39, 31, 29],
    [87, 22, 22],
    [104, 22, 23],
  ]);
  shin.shell(red, [
    [3, 22, 26],
    [18, 32, 34],
    [34, 35, 35],
    [51, 33, 32],
    [76, 25, 26],
    [96, 22, 26],
    [102, 20, 23],
  ]);
  shin.shield(ruby, [
    [16, 23, 34, 9, -9],
    [23, 26, 37, 12, -6],
    [43, 20, 36, 9],
    [85, 10, 28, 4],
    [94, 8, 26, 2],
  ]);
  shin.shield(red, [
    [20, 21, 36, 9, -9],
    [29, 20, 39, 6],
    [46, 16, 37, 4],
    [91, 5, 27, 1],
  ]);
  boot.shell(ruby, [
    [-12, 20, 23],
    [12, 26, 31],
    [72, 29, 28],
    [98, 24, 25],
    [105, 18, 20],
  ]);
  boot.shield(red, [
    [14, 21, 31, 8],
    [34, 25, 36, 9],
    [74, 29, 32, 9],
    [92, 24, 30, 7],
    [98, 18, 25, 3],
  ]);
  return {
    neck,
    shoulder,
    upper,
    forearm,
    glove,
    thigh,
    shin,
    boot,
    elbow: joint(black, 24),
    knee: joint(steel, 30),
  };
}

export function armorMeshes() {
  return { ...limbs(), chest: torso(), helmet: helmet(), face: faceplate() };
}
