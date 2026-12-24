import { armorMeshes } from "./armorModel.js";

// Fixed orthographic projection keeps every joint on its camera landmark.
// Normals use the inverse transpose so foreshortened limbs stay reflective.
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform mat3 basis;
uniform vec3 origin;
uniform vec2 viewport;
out vec3 n;
out vec3 paint;
out vec3 local;
void main(){
  local=position;
  n=transpose(inverse(basis))*normal;
  paint=color;
  vec3 p=basis*position+origin;
  gl_Position=vec4(p.x*2./viewport.x-1.,1.-p.y*2./viewport.y,-p.z/16384.,1.);
}`;

// Analytic reflections of a studio ceiling, two strip lights and a cool
// backlight. No external HDR map or costly per-frame environment capture.
const fragment = `#version 300 es
precision highp float;
in vec3 n;
in vec3 paint;
in vec3 local;
uniform float pulse;
uniform int light;
out vec4 pixel;
float panel(vec3 r, vec3 axis, float width, float height) {
 vec3 d=normalize(axis);
 vec3 x=normalize(cross(d,vec3(0.,1.,0.)));
 vec3 y=cross(x,d);
 vec2 q=abs(vec2(dot(r,x),dot(r,y)))/vec2(width,height);
 return smoothstep(.12,.65,dot(r,d))*(1.-smoothstep(.68,1.25,max(q.x,q.y)));
}
void main(){
 vec3 N=normalize(n);
 if(N.z<0.) N=-N;
 vec3 R=reflect(vec3(0.,0.,-1.),N);
 float edge=pow(1.-N.z,3.);
 float key=max(0.,dot(N,normalize(vec3(-.65,-.85,.7))));
 float soft=panel(R,vec3(-.75,-.95,.45),.78,.54);
 float strip=panel(R,vec3(-1.,-.28,.21),.125,.86);
 float rim=panel(R,vec3(1.,-.16,-.18),.26,.94);
 float peak=panel(R,vec3(.6,-1.,.0),.6,.12);
 float floorLight=panel(R,vec3(-.08,1.,-.15),.92,.23);
 float fill=.28+.49*key+.14*N.z+.09*R.x-.145*R.y;
 float spec=.53*soft+.54*strip+.32*rim+.74*peak+.29*floorLight;
 vec3 metal=paint*(fill+spec)+vec3(.86,.93,1.)*(spec*.42+edge*.32+rim*.24);
 metal+=vec3(.22,.28,.34)*pow(max(0.,dot(R,normalize(vec3(.58,-.48,.66)))),14.);
 float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
 metal+=.021*(grain-.5);
 if(paint.r>1.5) metal=vec3(paint.g,paint.b,1.);
 float glow=0.;
 if(light==1){
   vec2 dist=vec2(abs(local.x)-23.,local.y+abs(local.x)*.20-5.);
   glow=exp(-dot(dist*vec2(.054,.14),dist*vec2(.054,.14)));
 }
 if(light==2) glow=exp(-dot(local.xy-vec2(0.,38.),local.xy-vec2(0.,38.))/660.);
 metal+=vec3(.05,.76,1.)*glow*pulse;
 pixel=vec4(metal,1.);
}`;

function programFor(gl) {
  const program = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  return program;
}

const clamp = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export function createRenderer(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) throw Error("WebGL 2 unavailable");
  const program = programFor(gl);
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const basis = uniform("basis"),
    origin = uniform("origin"),
    viewport = uniform("viewport"),
    light = uniform("light"),
    pulse = uniform("pulse");
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const parts = {},
    vertices = [],
    indices = [];
  for (const [name, m] of Object.entries(armorMeshes())) {
    const offset = vertices.length / 9;
    parts[name] = { count: m.indices.length, first: indices.length * 4 };
    vertices.push(...m.vertices);
    indices.push(...m.indices.map((i) => offset + i));
  }
  const vertexBuffer = gl.createBuffer(),
    indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint32Array(indices),
    gl.STATIC_DRAW,
  );
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
  }
  function part(
    name,
    x,
    y,
    z,
    scale,
    height,
    roll,
    { yaw = 0, shear = 0, pitch = 0 } = {},
  ) {
    const c = Math.cos(roll),
      s = Math.sin(roll),
      a = Math.cos(yaw),
      b = Math.sin(yaw),
      d = Math.cos(pitch),
      e = Math.sin(pitch);
    gl.uniformMatrix3fv(basis, false, [
      scale * c * a,
      scale * s * a,
      -scale * b,
      height * (c * b * e - s * d) + c * shear,
      height * (s * b * e + c * d) + s * shear,
      height * a * e,
      scale * (c * b * d + s * e),
      scale * (s * b * d - c * e),
      scale * a * d,
    ]);
    gl.uniform3f(origin, x, y, z);
    gl.uniform1i(light, name === "face" ? 1 : name === "chest" ? 2 : 0);
    const { first, count } = parts[name];
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first);
  }
  function clear() {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  function draw(frame, now, progress = 1, visor = 0) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio, 1.6, 1920 / Math.max(w, h));
    if (canvas.width !== Math.round(w * ratio))
      canvas.width = Math.round(w * ratio);
    if (canvas.height !== Math.round(h * ratio))
      canvas.height = Math.round(h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(viewport, w, h);
    gl.uniform1f(pulse, 0.86 + 0.13 * Math.sin(now * 0.004));
    clear();
    const { span, angle, center, head, sides, torso, lean } = frame;
    const k = span / 200;
    function segment(name, from, to, z, offset = 0) {
      if (!from || !to) return;
      const dx = to[0] - from[0],
        dy = to[1] - from[1],
        len = Math.hypot(dx, dy);
      if (len < 2) return;
      part(
        name,
        from[0] + offset,
        from[1],
        k * z,
        k,
        len / 100,
        Math.atan2(-dx, dy),
      );
    }
    // Each assembly has an independent insertion path and lock time.
    const spread = span * (1 - smooth((progress - 0.12) / 0.6)) * 0.57;
    for (const side of sides) {
      const { shoulder, hip, knee, ankle, foot, elbow, wrist, hand } = side;
      const shift = (shoulder[0] > center[0] ? 1 : -1) * spread;
      segment("thigh", hip, knee, -27, shift);
      segment("shin", knee, ankle, -30, shift);
      if (knee) part("knee", knee[0] + shift, knee[1], -32 * k, k, k, 0);
      segment("boot", ankle, foot, 2, shift);
      segment("upper", shoulder, elbow, -4, shift);
      part("shoulder", shoulder[0] + shift, shoulder[1], k * 12, k, k, angle);
      if (elbow) part("elbow", elbow[0] + shift, elbow[1], k * 6, k, k, 0);
      segment("forearm", elbow, wrist, 102, shift);
      segment("glove", wrist, hand, 135, shift);
    }
    part(
      "chest",
      center[0],
      center[1] + span * 0.85 * (1 - smooth(progress / 0.54)),
      0,
      k,
      torso / 250,
      angle,
      { shear: lean / 250 },
    );
    if (head) {
      const { x, y, radius, angle: roll, yaw } = head;
      const size = radius / 49;
      const lift = span * 0.75 * (1 - smooth((progress - 0.26) / 0.5));
      const baseY = y - lift;
      segment("neck", [x, baseY + radius * 0.87], center, -8);
      part("helmet", x, baseY, k * 90, size, size, roll, { yaw });
      const open = Math.max(visor, 1 - smooth((progress - 0.6) / 0.4));
      const travel = size * 46 * open;
      part(
        "face",
        x + Math.sin(roll) * travel,
        baseY - Math.cos(roll) * travel,
        k * 90 + size * (1 + 30 * open),
        size,
        size,
        roll,
        { yaw, pitch: open * 0.9 },
      );
    }
  }
  return {
    draw,
    clear,
    dispose() {
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    },
  };
}
