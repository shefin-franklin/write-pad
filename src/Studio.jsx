import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  PenLine,
  Lasso,
  Eraser,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Download,
  FolderOpen,
  Plus,
  CloudUpload,
  CloudDownload,
  Minus,
  Square,
  Circle,
  Zap,
  X,
  ChevronLeft,
  ChevronRight,
  Palette,
  Check,
} from "lucide-react";
import {
  W,
  H,
  colors,
  shape,
  inside,
  touches,
  bounds,
  move,
  render,
  download,
} from "./board";
import { fresh, read, save, remote, api } from "./storage";
import { camera, pose } from "./camera";
import { effects, project } from "./effects";
import { trackEffects } from "./tracking";
import "./studio.css";

const tools = {
  Pen: PenLine,
  Line: Minus,
  Box: Square,
  Oval: Circle,
  Lasso,
  Eraser,
};
const tips = {
  Pen: "Pinch and move to write",
  Lasso: "Circle strokes, then pinch or close your fist to move",
  Eraser: "Pinch over strokes to erase",
};
const sizes = [3, 7, 14, 26];
function Tile({ board, onClick }) {
  const ref = useRef();
  useEffect(() => render(ref.current, board.strokes), [board]);
  return (
    <button className="tile" onClick={onClick}>
      <canvas ref={ref} width={W} height={H} />
      {board.name}
    </button>
  );
}

export default function Studio({ initial, exit }) {
  const [fx, setFx] = useState(initial === "fx"),
    [dialog, setDialog] = useState(initial === "boards" ? "boards" : "");
  const [boards, setBoards] = useState(read),
    [tool, setTool] = useState("Pen"),
    [color, setColor] = useState(colors[0]),
    [size, setSize] = useState(7);
  const [selected, select] = useState([]),
    [message, notify] = useState(""),
    [cam, setCam] = useState(false),
    [tracking, setTracking] = useState(""),
    [cloud, setCloud] = useState(false),
    [backups, setBackups] = useState([]),
    [page, paginate] = useState(0),
    [saved, setSaved] = useState(true);
  const canvas = useRef(),
    video = useRef(),
    overlay = useRef(),
    cursor = useRef(),
    frame = useRef(),
    action = useRef(),
    history = useRef({ undo: [], redo: [] });
  const board = boards[0],
    strokes = board.strokes;
  const { undo, redo } = history.current;
  const modal = (name) => {
    paginate(0);
    setDialog(name);
  };
  useEffect(() => {
    fetch(api + "/health")
      .then((r) => r.json())
      .then((r) => setCloud(r.cloud))
      .catch(() => {});
  }, []);
  useEffect(() => {
    try {
      save(boards);
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [boards]);
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => notify(""), 3500);
      return () => clearTimeout(id);
    }
  }, [message]);
  useEffect(() => {
    render(canvas.current, strokes, selected);
  }, [strokes, selected, fx]);
  function replace(next) {
    setBoards([{ ...board, strokes: next }, ...boards.slice(1)]);
  }
  function commit(next, selection = []) {
    if (next !== strokes) {
      undo.push(strokes);
      if (undo.length > 60) undo.shift();
      redo.length = 0;
      replace(next);
    }
    select(selection);
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(strokes);
    replace(from.pop());
    select([]);
  }
  function open(item) {
    history.current = { undo: [], redo: [] };
    setBoards([item, ...boards.filter((b) => b.id !== item.id)]);
    modal("");
    select([]);
    setFx(false);
  }
  function duplicate() {
    const copy = move(selected, 45, 45);
    commit([...strokes, ...copy], copy);
  }
  function begin(p) {
    if (fx || dialog || action.current) return;
    const [x, y] = p;
    const [l, t, w, h] = bounds(selected);
    const moving =
      tool === "Lasso" && x >= l && x <= l + w && y >= t && y <= t + h;
    action.current = {
      start: p,
      path: [p],
      kind: moving ? "Move" : tool,
      next: strokes,
    };
    drag(p);
  }
  function drag(p) {
    const a = action.current;
    if (!a) return;
    const [x, y] = p;
    if (a.kind === "Move") {
      a.selection = move(selected, x - a.start[0], y - a.start[1]);
      a.next = strokes.map((s) =>
        selected.includes(s) ? a.selection[selected.indexOf(s)] : s,
      );
    } else if (a.kind === "Eraser") {
      if (a.next.some((s) => touches(s, p)))
        a.next = a.next.filter((s) => !touches(s, p));
    } else {
      const last = a.path.at(-1);
      if (Math.hypot(last[0] - x, last[1] - y) > 1) a.path.push(p);
      if (a.kind === "Lasso")
        return render(canvas.current, strokes, [], a.path);
      const points = a.kind === "Pen" ? a.path : shape(a.kind, a.start, p);
      a.next = [...strokes, { color, size, points }];
    }
    render(canvas.current, a.next, a.selection);
  }
  function end() {
    const a = action.current;
    if (!a) return;
    action.current = null;
    if (a.kind === "Lasso") {
      const group = strokes.filter((s) =>
        s.points.some((p) => inside(p, a.path)),
      );
      if (!group.length) {
        const single = strokes.findLast((s) => touches(s, a.start));
        if (single) group.push(single);
      }
      select(group);
    } else commit(a.next, a.selection);
  }
  function coords(x, y) {
    const rect = canvas.current.getBoundingClientRect();
    return [
      ((x - rect.left) * W) / rect.width,
      ((y - rect.top) * H) / rect.height,
    ];
  }
  function pointer(e) {
    return coords(e.clientX, e.clientY);
  }
  useEffect(() => {
    function key(e) {
      if (e.key === "Escape") {
        modal("");
        select([]);
      }
      if (fx || dialog || action.current) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? travel(redo, undo) : travel(undo, redo);
      }
      if (e.key === "Delete" && selected.length)
        commit(strokes.filter((s) => !selected.includes(s)));
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // Persist the hover timer across React updates without restarting the tracker.
  const air = useRef({});
  const scene = useRef(null);
  const fxEnabled = useRef(fx);
  fxEnabled.current = fx;

  // Paint at display speed, independently of MediaPipe's inference rate.
  useEffect(() => {
    if (!cam || !fx) return;
    const layer = overlay.current;
    let raf,
      painted = false;
    function paint(now) {
      const current = scene.current;
      const active = current && now - current.seen < 450;
      if (active || painted) effects(layer, active ? current : null, now);
      painted = active;
      raf = requestAnimationFrame(paint);
    }
    raf = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(raf);
      scene.current = null;
      layer.getContext("2d").clearRect(0, 0, layer.width, layer.height);
    };
  }, [cam, fx]);

  frame.current = (hands, aspect) => {
    const now = performance.now();
    const dot = cursor.current;
    if (!dot) return;
    const hand = hands[0];
    if (fx) {
      scene.current = trackEffects(scene.current, hands, aspect, now);
      const mode = scene.current?.gesture;
      setTracking(mode || "Show your hands");
      // Both hands control the ball. Avoid accidental toolbar activation.
      if (
        !hand ||
        mode === "Energy ball" ||
        mode === "Palm" ||
        mode === "Fist"
      ) {
        dot.hidden = true;
        air.current = {};
        return;
      }
    }
    const state = air.current;
    if (!hand) {
      dot.hidden = true;
      if (state.down && now - state.seen < 100) return;
      if (state.down) end();
      air.current = {};
      setTracking("Show one hand");
      return;
    }
    state.seen = now;
    const gesture = pose(hand, aspect, state.gesture);
    if (!fx) setTracking(gesture);
    const w = window.innerWidth,
      h = window.innerHeight;
    let [x, y] = fx
      ? project(hand[8], aspect, w, h)
      : [
          (0.5 + (0.5 - hand[8].x) * 1.35) * w,
          (0.5 + (hand[8].y - 0.5) * 1.35) * h,
        ];
    // Track the knuckle while gripping so folding the index finger does
    // not pull a selection away from the point where it was grabbed.
    if (!fx && gesture === "Fist" && tool === "Lasso" && selected.length) {
      const palmX = (0.5 + (0.5 - hand[9].x) * 1.35) * w;
      const palmY = (0.5 + (hand[9].y - 0.5) * 1.35) * h;
      state.grip ??= [(state.x ?? x) - palmX, (state.y ?? y) - palmY];
      x = palmX + state.grip[0];
      y = palmY + state.grip[1];
    } else {
      state.grip = null;
    }
    const clamp = (v, max) => Math.min(max - 2, Math.max(2, v));
    state.x = clamp(state.x == null ? x : state.x * 0.45 + x * 0.55, w);
    state.y = clamp(state.y == null ? y : state.y * 0.45 + y * 0.55, h);
    const target = document.elementFromPoint(state.x, state.y);
    const btn = target?.closest("button:enabled");
    const pressed =
      gesture === "Pinch" ||
      (gesture === "Fist" && tool === "Lasso" && selected.length > 0);
    const p = fx ? null : coords(state.x, state.y);
    let progress = 0;
    if (state.down) {
      if (pressed && p) drag(p);
      else {
        end();
        state.down = false;
      }
    } else if (btn) {
      if (state.btn !== btn) {
        state.btn = btn;
        state.enter = now;
        state.fired = false;
      }
      progress = Math.min(1, (now - state.enter) / 950);
      if (
        !state.fired &&
        (progress === 1 || (gesture === "Pinch" && state.gesture !== "Pinch"))
      ) {
        state.fired = true;
        btn.click();
      }
    } else {
      state.btn = null;
      if (!fx && pressed && !state.pressed && target === canvas.current) {
        begin(p);
        state.down = true;
      }
    }
    Object.assign(state, { gesture, pressed });
    dot.hidden = false;
    dot.style.cssText =
      "left:" +
      state.x +
      "px;top:" +
      state.y +
      "px;--fill:" +
      progress * 360 +
      "deg";
    dot.classList.toggle("pressed", !!pressed);
  };
  useEffect(() => {
    if (!cam) return;
    setTracking("Starting…");
    const stop = camera(
      video.current,
      (h, a) => frame.current(h, a),
      (error) => {
        frame.current([]);
        notify(error);
        setCam(false);
      },
      () => (fxEnabled.current ? 2 : 1),
    );
    return () => {
      stop();
      air.current = {};
    };
  }, [cam]);
  async function backup(upload) {
    try {
      const result = await remote(upload ? board : undefined);
      if (upload) notify("Saved to your private cloud library");
      else {
        setBackups(result);
        modal("cloud");
      }
    } catch (err) {
      notify(err.message);
    }
  }
  const list = dialog === "cloud" ? backups : boards;
  const isGallery = ["boards", "cloud"].includes(dialog);
  function button(label, Icon, click, active = false, disabled = false) {
    return (
      <button
        key={label}
        title={label}
        aria-label={label}
        disabled={disabled}
        className={"tool " + (active ? "active" : "")}
        onClick={click}
      >
        <Icon size={21} />
        <small>{label}</small>
      </button>
    );
  }
  return (
    <div className={"studio " + (fx ? "fx" : "")}>
      <video ref={video} muted playsInline hidden={!cam} />
      <canvas className="energy" ref={overlay} hidden={!fx || !cam} />
      <div className="studioTop">
        {button("Home", ArrowLeft, exit)}
        <strong>{fx ? "Power FX" : "Air Canvas"}</strong>
        {!fx && (
          <span className="save">
            {saved ? "Autosaved locally" : "Storage full • Export now"}
          </span>
        )}
        <div className="spacer" />
        {button(fx ? "Canvas" : "Power FX", fx ? PenLine : Zap, () => {
          end();
          air.current = {};
          setFx(!fx);
        })}
        {!fx && button("Boards", FolderOpen, () => modal("boards"))}
        {!fx && button("PNG", Download, () => download(strokes))}
        <button
          className={"pill " + (cam ? "black" : "orange")}
          onClick={() => {
            end();
            setCam(!cam);
          }}
        >
          {cam ? <CameraOff size={19} /> : <Camera size={19} />}
          {cam ? "Stop camera" : "Enable camera"}
        </button>
      </div>
      <div className="workspace" hidden={fx}>
        <aside>
          {Object.entries(tools).map(([name, Icon]) =>
            button(
              name,
              Icon,
              () => {
                setTool(name);
                select([]);
              },
              tool === name,
            ),
          )}
          {button("Palette", Palette, () => modal("palette"))}
        </aside>
        <div className="sheet">
          <canvas
            width={W}
            height={H}
            ref={canvas}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              begin(pointer(e));
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                drag(pointer(e));
            }}
            onPointerUp={end}
            onPointerCancel={end}
          />
        </div>
        <aside>
          {button("Undo", Undo2, () => travel(undo, redo), false, !undo.length)}
          {button("Redo", Redo2, () => travel(redo, undo), false, !redo.length)}
          {button("Copy", Copy, duplicate, false, !selected.length)}
          {button(
            "Delete",
            Trash2,
            () => commit(strokes.filter((s) => !selected.includes(s))),
            false,
            !selected.length,
          )}
          {button("Clear", X, () => modal("clear"), false, !strokes.length)}
        </aside>
      </div>
      {fx && !cam && (
        <div className="idle">
          <Zap size={68} />
          <h2>Power FX</h2>
          <p>
            Enable your camera, then hold both hands apart to form an energy
            ball.
          </p>
        </div>
      )}
      <div className="hint">
        {cam && <b>{tracking}</b>}
        {fx
          ? tracking === "Energy ball" && cam
            ? "Move both hands to steer · Spread to grow · Bring closer to shrink"
            : "Two hands → energy ball · Palm → beam · Fist → orb · Point → lightning"
          : cam
            ? "Hover for 1s to select · " +
              (tips[tool] || "Pinch and drag to draw")
            : "Draw with mouse or touch, or enable your camera"}
      </div>
      {dialog && (
        <div className="shade">
          <section className="panel" role="dialog">
            <button
              className="close"
              aria-label="Close"
              onClick={() => modal("")}
            >
              <X />
            </button>
            {isGallery && (
              <>
                <h2>{dialog === "cloud" ? "Cloud backups" : "My boards"}</h2>
                <p>
                  {dialog === "cloud"
                    ? "Open a backup as a new local copy."
                    : "Saved on this browser. Clearing site data removes boards and cloud access."}
                </p>
                <div className="shelf">
                  {button("New board", Plus, () => open(fresh()))}
                  {cloud &&
                    dialog === "boards" &&
                    button("Back up", CloudUpload, () => backup(true))}
                  {cloud &&
                    button(
                      dialog === "cloud" ? "Local" : "Cloud",
                      CloudDownload,
                      () =>
                        dialog === "cloud" ? modal("boards") : backup(false),
                    )}
                </div>
                <div className="tiles">
                  {list.slice(page * 4, page * 4 + 4).map((b) => (
                    <Tile
                      key={b.id}
                      board={b}
                      onClick={() =>
                        open(dialog === "cloud" ? { ...b, id: fresh().id } : b)
                      }
                    />
                  ))}
                </div>
                {!list.length && <p>No backups yet.</p>}
                {list.length > 4 && (
                  <div className="shelf">
                    {button(
                      "Previous",
                      ChevronLeft,
                      () => paginate(page - 1),
                      false,
                      !page,
                    )}
                    {page + 1}
                    {button(
                      "Next",
                      ChevronRight,
                      () => paginate(page + 1),
                      false,
                      (page + 1) * 4 >= list.length,
                    )}
                  </div>
                )}
              </>
            )}
            {dialog === "palette" && (
              <>
                <h2>Pen settings</h2>
                <div className="shelf">
                  {colors.map((c) => (
                    <button
                      className="swatch"
                      key={c}
                      aria-label={c}
                      style={{ background: c }}
                      onClick={() => setColor(c)}
                    >
                      {c === color && <Check />}
                    </button>
                  ))}
                </div>
                <div className="shelf">
                  {sizes.map((s) => (
                    <button
                      className={"tool " + (s === size ? "active" : "")}
                      key={s}
                      aria-label={s + " px"}
                      onClick={() => setSize(s)}
                    >
                      <i
                        style={{
                          width: s,
                          height: s,
                          background: color,
                          borderRadius: "100%",
                        }}
                      />
                      {s}px
                    </button>
                  ))}
                </div>
                <button className="pill black" onClick={() => modal("")}>
                  Done
                </button>
              </>
            )}
            {dialog === "clear" && (
              <>
                <h2>Clear canvas?</h2>
                <div className="shelf">
                  <button className="pill black" onClick={() => modal("")}>
                    Cancel
                  </button>
                  <button
                    className="pill orange"
                    onClick={() => {
                      commit([]);
                      modal("");
                    }}
                  >
                    Clear all
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
      {cam && <div ref={cursor} hidden className="cursor" />}
    </div>
  );
}
