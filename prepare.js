import { cpSync } from "node:fs";
cpSync("node_modules/@mediapipe/hands", "public/hands", { recursive: true });
// Iron Suit uses the lightweight pose model. Omit the two unused variants.
cpSync("node_modules/@mediapipe/pose", "public/pose", {
  recursive: true,
  filter: (path) => !/pose_landmark_(full|heavy)\.tflite$/.test(path),
});
