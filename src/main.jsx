import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  Play,
  X,
  Camera,
  MousePointer2,
  Hand,
  ScanLine,
  ShieldCheck,
  Shield,
  PencilLine,
  Zap,
  FolderOpen,
} from "lucide-react";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/space-grotesk/index.css";
import "./style.css";
import Studio from "./Studio";
import { SuitPreview } from "./Armor";

function Illustration({ fx }) {
  return (
    <svg
      className="art"
      viewBox="0 0 250 200"
      aria-hidden="true"
      fill="none"
      stroke="#171717"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <pattern id="dots" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".85" fill="black" stroke="none" />
        </pattern>
      </defs>
      {fx ? (
        <g transform="rotate(12 130 100)">
          <path
            stroke="#7954dd"
            strokeWidth="6"
            d="M25 150l35-48 3 17 26-31M164 104l32-32-2 20 37-48M147 170l22-32 3 10 23-24"
          />
          <path d="M119 13H172L142 78H180L91 193L108 111H76Z" fill="#161616" />
          <path d="M112 8H164L134 72H172L84 187L101 105H69Z" fill="#a88aff" />
          <path
            d="M112 8H164L134 72H172L84 187L101 105H69Z"
            fill="url(#dots)"
          />
          <path
            d="M119 19L87 86M120 83h26l-34 56"
            stroke="white"
            strokeWidth="5"
          />
          <path d="M65 44L45 24M55 58l-20-4M78 32l-3-16" />
        </g>
      ) : (
        <>
          <path
            d="M15 174C-3 146 103 117 60 153C22 181 74 166 96 155"
            stroke="#fc561f"
            strokeWidth="6"
          />
          <g transform="rotate(35 147 93)">
            <path
              d="M126 27Q147 17 168 27V139L147 183L126 139Z"
              fill="#fff6de"
            />
            <path d="M126 27Q147 17 168 27V52H126Z" fill="#ff6429" />
            <path
              d="M126 62H168V139L158 132L147 140L136 132L126 139Z"
              fill="#ff6429"
            />
            <path d="M136 62v70M158 62V132M126 43h42M126 54h42" />
            <path d="M158 62h10v77l-10-7zM139 167h16l-8 16Z" fill="#151515" />
            <path d="M137 63h20v69l-10 8-10-8Z" fill="url(#dots)" />
          </g>
          <path d="M67 111l-17-9M80 101L67 79M95 88l-2-13" />
        </>
      )}
      <path
        fill="#171717"
        stroke="none"
        d="M205 116q0 21 16 22-16 2-16 22-2-20-18-22 16-1 18-22M43 48q0 14 12 15-12 1-12 15-1-14-12-15 11-1 12-15"
      />
    </svg>
  );
}

function Landing({ open }) {
  const [guide, setGuide] = useState(false);
  React.useEffect(() => {
    if (!guide) return;
    const previous = document.activeElement;
    document.querySelector(".shade .close")?.focus();
    const close = (e) => {
      if (e.key === "Escape") setGuide(false);
    };
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("keydown", close);
      previous?.focus({ preventScroll: true });
    };
  }, [guide]);
  return (
    <>
      <header inert={guide}>
        <nav className="wrap">
          <a className="logo" href="#">
            <img src="/mark.svg" alt="" />
            WritePad
          </a>
          <div className="links">
            <a href="#modes">Modes</a>
            <button onClick={() => setGuide(true)}>How it works</button>
            <button onClick={() => open("boards")}>My boards</button>
          </div>
          <button className="pill black" onClick={() => open("draw")}>
            Launch studio <ArrowUpRight size={19} />
          </button>
        </nav>
      </header>
      <main inert={guide}>
        <section className="hero">
          <div className="wrap">
            <img
              className="hand"
              src="/gesture.png"
              alt="An index finger tracing a sweeping orange line in the air"
            />
            <div className="intro">
              <div className="eyebrow">
                <span /> Gesture-powered studio
              </div>
              <h1>
                Your hands.
                <br />
                <em>No limits.</em>
              </h1>
              <p>
                Write in the air, sketch ideas, and unleash superpowers. All
                with your hands and a webcam.
              </p>
              <div className="actions">
                <button className="pill orange" onClick={() => open("draw")}>
                  Start drawing <ArrowRight size={21} />
                </button>
                <button className="watch" onClick={() => setGuide(true)}>
                  <i>
                    <Play size={14} fill="currentColor" />
                  </i>
                  How it works
                </button>
              </div>
            </div>
          </div>
        </section>
        <section id="modes" className="wrap">
          <h2>
            Choose your mode<span>.</span>
          </h2>
          <div className="cards">
            {[false, true].map((fx) => (
              <button
                key={String(fx)}
                onClick={() => open(fx ? "fx" : "draw")}
                className={"card " + (fx ? "purple" : "")}
              >
                <Illustration fx={fx} />
                <div className="eyebrow">
                  {fx ? <Zap /> : <PencilLine />}Mode 0{fx ? 2 : 1}
                </div>
                <h3>{fx ? "Power FX" : "Air Canvas"}</h3>
                <p>
                  {fx
                    ? "Fire palm beams, shape energy balls with both hands, and cast lightning."
                    : "Write, sketch, and move objects with a pinch of your fingers."}
                </p>
                <span className="enter">
                  {fx ? "Try effects" : "Open canvas"}{" "}
                  <ArrowUpRight size={18} />
                </span>
              </button>
            ))}
            <button className="card iron" onClick={() => open("suit")}>
              <SuitPreview />
              <div className="eyebrow">
                <Shield />
                Mode 03
              </div>
              <h3>Iron Man</h3>
              <p>
                Wear red-and-gold 3D armor, lift the visor, and fire palm beams.
              </p>
              <span className="enter">
                Suit up <ArrowUpRight size={18} />
              </span>
            </button>
          </div>
        </section>
      </main>
      <footer className="wrap" inert={guide}>
        <span>
          <ShieldCheck size={19} /> Camera frames stay on your device
        </span>
        <button onClick={() => open("boards")}>
          <FolderOpen size={19} /> My boards
        </button>
      </footer>
      {guide && (
        <div className="shade" onClick={() => setGuide(false)}>
          <section
            className="panel"
            role="dialog"
            aria-modal="true"
            aria-label="How it works"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              aria-label="Close"
              className="close"
              onClick={() => setGuide(false)}
            >
              <X />
            </button>
            <h2>How it works</h2>
            {[
              [
                Camera,
                "Enable your webcam",
                "Open a mode and choose Enable camera. Allow access and keep your hands in view in good lighting.",
              ],
              [
                MousePointer2,
                "Point to aim",
                "Your index finger controls the cursor. Hover over any tool until its ring fills, or pinch to choose it.",
              ],
              [
                Hand,
                "Pinch to draw",
                "Touch thumb to index finger, move, then release. Circle strokes with Lasso, then pinch or make a fist to drag them.",
              ],
              [
                ScanLine,
                "Try Power FX",
                "Hold both hands up and spread them to grow an energy ball. With one hand, open your palm for a beam, make a fist for an orb, or point for lightning.",
              ],
              [
                Shield,
                "Suit up",
                "Choose Iron Man or toggle Suit inside Power FX. Face the camera with both shoulders visible. Step back for leg armor. Point at Visor for a second to open or close the faceplate.",
              ],
            ].map(([Icon, title, body]) => (
              <div className="step" key={title}>
                <Icon />
                <div>
                  <b>{title}</b>
                  <p>{body}</p>
                </div>
              </div>
            ))}
            <button className="pill orange" onClick={() => open("draw")}>
              Start drawing <ArrowRight />
            </button>
          </section>
        </div>
      )}
    </>
  );
}

function App() {
  const [mode, set] = useState("home");
  function open(next) {
    set(next);
    window.scrollTo(0, 0);
  }
  return mode === "home" ? (
    <Landing open={open} />
  ) : (
    <Studio initial={mode} exit={() => open("home")} />
  );
}
createRoot(document.querySelector("#root")).render(<App />);
