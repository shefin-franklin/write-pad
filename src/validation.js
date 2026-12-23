export function valid(board, { local = false } = {}) {
  return (
    typeof board?.id === "string" &&
    /^[a-f0-9-]{36}$/.test(board.id) &&
    typeof board.name === "string" &&
    board.name.length <= 120 &&
    Array.isArray(board.strokes) &&
    (local || board.strokes.length <= 10000) &&
    board.strokes.every(
      (s) =>
        typeof s?.color === "string" &&
        /^#[a-f0-9]{6}$/i.test(s.color) &&
        Number.isFinite(s.size) &&
        s.size > 0 &&
        s.size <= 60 &&
        Array.isArray(s.points) &&
        s.points.length &&
        s.points.every(
          (p) =>
            Array.isArray(p) &&
            p.length === 2 &&
            p.every(
              (x) => Number.isFinite(x) && (local || Math.abs(x) <= 10000),
            ),
        ),
    )
  );
}
