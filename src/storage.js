import { valid } from "./validation.js";

const key = "writepad-v1";
export function fresh(existing = []) {
  const names = new Set(existing.map((b) => b.name));
  let index = 1;
  while (names.has("Board " + index)) index++;

  return {
    id:
      crypto.randomUUID?.() ??
      Array.from(crypto.getRandomValues(new Uint8Array(18)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join(""),
    name: "Board " + index,
    strokes: [],
  };
}

// A stale tab must never silently replace a newer library.
export function library() {
  let snapshot, boards;
  try {
    snapshot = localStorage.getItem(key);
    if (snapshot !== null) {
      let data;
      try {
        data = JSON.parse(snapshot);
      } catch {
        data = null;
      }
      if (Array.isArray(data))
        boards = data.filter((b) => valid(b, { local: true }));
      if (!boards || boards.length !== data.length) {
        // Keep the raw content intact if the recovery copy cannot be written.
        localStorage.setItem(key + "-recovery-" + Date.now(), snapshot);
      }
    }
  } catch {
    snapshot = undefined;
  }
  return {
    boards: boards?.length ? boards : [fresh()],
    save(items) {
      try {
        if (snapshot === undefined) return "Storage unavailable";
        if (localStorage.getItem(key) !== snapshot)
          return "Another tab changed your boards";
        const next = JSON.stringify(items);
        localStorage.setItem(key, next);
        snapshot = next;
        return "";
      } catch {
        return "Local save failed";
      }
    },
  };
}

export const api =
  (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "") + "/api";
export async function remote({ board, remove, page = 0, signal }) {
  let token;
  try {
    token = localStorage.getItem("writepad-key");
    if (!token) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      localStorage.setItem("writepad-key", token);
    }
  } catch {
    throw Error("Enable browser storage for private backups.");
  }
  const suffix = remove
    ? "/" + encodeURIComponent(remove)
    : board
      ? ""
      : "?page=" + page;
  const response = await fetch(api + "/boards" + suffix, {
    signal,
    method: remove ? "DELETE" : board ? "PUT" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(board),
  });
  if (!response.ok)
    throw Error(
      {
        400: "This board cannot be backed up. Export a PNG instead.",
        404: "Backup unavailable. Refresh the cloud library.",
        413: "Board too large for cloud save.",
        429: "Too many requests. Try again in a minute.",
      }[response.status] || "Cloud unavailable. Check your connection.",
    );
  if (remove) return;
  const data = await response.json();
  if (board) return data;
  // Support the previous API during a rolling deployment.
  const result = Array.isArray(data)
    ? {
        boards: data.slice(page * 4, page * 4 + 4),
        more: data.length > (page + 1) * 4,
      }
    : data;
  if (!Array.isArray(result?.boards) || !result.boards.every((b) => valid(b)))
    throw Error("Invalid backup data.");
  return result;
}
