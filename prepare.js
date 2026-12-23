import { cpSync } from "node:fs";
cpSync("node_modules/@mediapipe/hands", "public/hands", { recursive: true });
