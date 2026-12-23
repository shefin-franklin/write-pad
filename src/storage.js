const key = "writepad-v1";
export function fresh() {
  return {
    id:
      crypto.randomUUID?.() ??
      Array.from(crypto.getRandomValues(new Uint8Array(18)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join(""),
    name: "Board " + new Date().toLocaleString(),
    strokes: [],
  };
}
export function read() {
  try {
    return JSON.parse(localStorage.getItem(key)) || [fresh()];
  } catch {
    return [fresh()];
  }
}
export function save(boards) {
  localStorage.setItem(key, JSON.stringify(boards));
}
export const api =
  (import.meta.env.VITE_API_URL || "").replace(/\/$/, "") + "/api";
export async function remote(board) {
  let token = localStorage.getItem("writepad-key");
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem("writepad-key", token);
  }
  const response = await fetch(api + "/boards", {
    method: board ? "PUT" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(board),
  });
  if (!response.ok)
    throw Error(
      response.status === 413
        ? "Board too large for cloud save."
        : "Cloud unavailable. Check your connection.",
    );
  return response.json();
}
