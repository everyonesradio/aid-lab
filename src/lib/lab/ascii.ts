/**
 * Draws the lab's current knowledge as an ASCII network: the agent at the
 * centre, its most-mentioned records around it, relations as lines. Pure and
 * deterministic so it renders identically on server and client.
 */
export interface AsciiNode {
  ref: string;
  weight: number;
}
export interface AsciiEdge {
  source: string;
  target: string;
}

export function drawNetwork(
  nodes: AsciiNode[],
  edges: AsciiEdge[],
  opts: { cols?: number; rows?: number; core?: string } = {},
): string {
  const cols = opts.cols ?? 68;
  const rows = opts.rows ?? 21;
  const core = opts.core ?? "[ AID ]";
  const grid: string[][] = Array.from({ length: rows }, () => Array(cols).fill(" "));
  const put = (x: number, y: number, ch: string, force = false) => {
    if (y < 0 || y >= rows || x < 0 || x >= cols) return;
    if (force || grid[y][x] === " " || grid[y][x] === "·") grid[y][x] = ch;
  };
  const text = (x: number, y: number, s: string) => {
    for (let i = 0; i < s.length; i++) put(x + i, y, s[i], true);
  };

  const cx = Math.floor(cols / 2);
  const cy = Math.floor(rows / 2);
  const shown = [...nodes].sort((a, b) => b.weight - a.weight).slice(0, 10);
  const rx = cols / 2 - 10;
  const ry = rows / 2 - 2;
  const pos = new Map<string, { x: number; y: number }>();
  shown.forEach((n, i) => {
    const a = -Math.PI / 2 + (i / Math.max(1, shown.length)) * Math.PI * 2;
    pos.set(n.ref, { x: Math.round(cx + Math.cos(a) * rx), y: Math.round(cy + Math.sin(a) * ry) });
  });

  // Spokes from the core: what the agent holds.
  for (const p of pos.values()) line(cx, cy, p.x, p.y, () => "·");
  // Relations between records: how it connects them.
  for (const e of edges) {
    const a = pos.get(e.source);
    const b = pos.get(e.target);
    if (a && b) line(a.x, a.y, b.x, b.y, slopeChar(b.x - a.x, b.y - a.y), true);
  }

  for (const [r, p] of pos) {
    put(p.x, p.y, "●", true);
    const label = ` ${r}`;
    const left = p.x > cx;
    text(left ? p.x + 1 : p.x - label.length, p.y, left ? label : `${r} `);
  }
  text(cx - Math.floor(core.length / 2), cy, core);
  return grid.map((r) => r.join("").replace(/\s+$/, "")).join("\n");

  function line(x0: number, y0: number, x1: number, y1: number, ch: () => string, strong = false) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let [x, y] = [x0, y0];
    for (let guard = 0; guard < 500; guard++) {
      if (!(x === x0 && y === y0) && !(x === x1 && y === y1)) put(x, y, ch(), strong);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }
}

function slopeChar(dx: number, dy: number): () => string {
  // Terminal cells are ~2x taller than wide.
  const s = (dy * 2) / (dx || 0.0001);
  const c = Math.abs(s) < 0.5 ? "─" : Math.abs(s) > 3 ? "│" : s > 0 ? "╲" : "╱";
  return () => c;
}
