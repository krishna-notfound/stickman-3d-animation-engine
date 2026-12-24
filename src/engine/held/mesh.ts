/** Turns the points of held cloth into surfaces to draw, the same for both styles. */
import type { Side } from '../actor.ts';
import { lerp, lerp3, mul, norm, sub, type Vec3 } from '../math.ts';
import { cross, tone } from '../solid/sculpt.ts';
import type { Held } from './held.ts';
import { bunched, carried, scarfAt, type Pattern, type Sheet, type Style, type Tube } from './shape.ts';

export interface Skin { color: string; ink: number; shine: number }
/** One surface. `open` ones have two sides: the outer colour, and `lining` seen from behind. */
export interface Surface {
  kind: 'sheet' | 'tube' | 'detail';
  pos: Float32Array;
  idx: Uint32Array;
  /** Edges as [from, to, triangle, triangle or -1]. */
  edges: Int32Array;
  open: boolean;
  skins: Skin[];
  /** Which skin a triangle has. */
  skin: Uint8Array;
  lining: string;
  /** Place in the painted picture of the garment. */
  uv?: Float32Array;
  /** Rows and columns of a sheet, for the solid style. */
  grid?: { nu: number; nv: number; loop: boolean; /** Rows below this one are drawn by the details. */ from: number };
  /** The arm that is in this sleeve, and how far. */
  arm?: { side: Side; go: number; /** The whole sleeve is on: it can be drawn like any worn sleeve. */ on: boolean };
  /** Lies on another surface: how far before it a point is drawn, and which way is out. */
  raised: boolean;
  /** A scarf: how much it is worn, 0 to 1. Then it is shaded round, as the worn one. */
  round?: number;
  lift?: Float32Array;
  /** How much the cloth at each point is bunched up, 0 to 1. */
  crush?: Float32Array;
  away?: Float32Array;
}
type Shape = Pick<Surface, 'idx' | 'edges' | 'skin' | 'uv' | 'grid'>;

/** Edges with the triangles beside them. */
export function edgesOf(idx: ArrayLike<number>): Int32Array {
  const seen = new Map<number, number>();
  const out: number[] = [];
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const [p, q] = [idx[i + k], idx[i + ((k + 1) % 3)]];
    const key = Math.min(p, q) * 1e6 + Math.max(p, q);
    const at = seen.get(key);
    if (at === undefined) { seen.set(key, out.length); out.push(p, q, i, -1); } else out[at + 3] = i;
  }
  return new Int32Array(out);
}

const spline = (a: number, b: number, c: number, d: number) => (-a + 9 * b + 9 * c - d) / 16;
/** Twice as many points, on a smooth curve through the simulated ones. */
function finer(x: ArrayLike<number>, s: Sheet, step: 1 | 2): { pos: Float32Array; nu: number; nv: number } {
  if (step === 1) return { pos: Float32Array.from({ length: s.nu * s.nv * 3 }, (_, i) => x[s.first * 3 + i]), nu: s.nu, nv: s.nv };
  const nu = s.loop ? s.nu * 2 : s.nu * 2 - 1;
  const nv = s.nv * 2 - 1;
  const pos = new Float32Array(nu * nv * 3);
  const src = (i: number, j: number, k: number) => {
    i = s.loop ? (i + s.nu) % s.nu : i;
    // Beyond an edge the cloth goes straight on.
    if (i < 0) return 2 * x[(s.first + j * s.nu) * 3 + k] - x[(s.first + j * s.nu + 1) * 3 + k];
    if (i >= s.nu) return 2 * x[(s.first + j * s.nu + s.nu - 1) * 3 + k] - x[(s.first + j * s.nu + s.nu - 2) * 3 + k];
    return x[(s.first + j * s.nu + i) * 3 + k];
  };
  for (let j = 0; j < s.nv; j++) for (let i = 0; i < nu; i++) for (let k = 0; k < 3; k++) {
    const h = i >> 1;
    pos[(j * 2 * nu + i) * 3 + k] = i % 2 ? spline(src(h - 1, j, k), src(h, j, k), src(h + 1, j, k), src(h + 2, j, k)) : src(h, j, k);
  }
  for (let j = 1; j < nv; j += 2) for (let i = 0; i < nu * 3; i++) {
    const at = (r: number) => pos[r * nu * 3 + i];
    const [b, c] = [at(j - 1), at(j + 1)];
    pos[j * nu * 3 + i] = spline(j > 2 ? at(j - 3) : 2 * b - c, b, c, j < nv - 3 ? at(j + 3) : 2 * c - b);
  }
  return { pos, nu, nv };
}

const shapes = new WeakMap<Pattern, Map<string, Shape>>();
function shapeOf(p: Pattern, key: string, make: () => Shape): Shape {
  let m = shapes.get(p);
  if (!m) shapes.set(p, (m = new Map()));
  let v = m.get(key);
  if (!v) m.set(key, (v = make()));
  return v;
}

const lifts = new WeakMap<object, Float32Array>();
/** The drawn edge of a pocket or collar lies under it. */
function liftOf(mesh: { pieces: { v0: number; v1: number; ink: number }[] }, n: number): Float32Array {
  let v = lifts.get(mesh);
  if (!v) { lifts.set(mesh, (v = new Float32Array(n).fill(0.034))); for (const q of mesh.pieces) if (q.ink === 0) v.fill(0.02, q.v0, q.v1); }
  return v;
}

const ROUND = 12;
/** The skin of a sleeve or scarf. It is flat where it is empty and round where something fills it. */
function tubeSkin(x: ArrayLike<number>, t: Tube, full: (i: number) => number, flatSide: Vec3, step: 1 | 2, /** A scarf that is nearly worn: the way out of the chest where its end hangs, and how much. */ worn?: { out: Vec3; k: number }): Float32Array {
  const AROUND = step === 2 ? ROUND : 8;
  const rows = (t.n - 1) * step + 1;
  const line: Vec3[] = [];
  const at = (i: number): Vec3 => { const k = (t.first + Math.max(0, Math.min(t.n - 1, i))) * 3; return [x[k], x[k + 1], x[k + 2]]; };
  for (let r = 0; r < rows; r++) {
    const h = step === 2 ? r >> 1 : r;
    line.push(step === 2 && r % 2 ? ([0, 1, 2].map((k) => spline(at(h - 1)[k], at(h)[k], at(h + 1)[k], at(h + 2)[k])) as Vec3) : at(h));
  }
  const pos = new Float32Array(rows * AROUND * 3);
  // On an arm its top is round and covers the shoulder of the shirt.
  const cap = t.side ? full(0) : 0;
  if (cap > 0) { const d = norm(sub(line[0], line[1])); for (let k = 0; k < 3; k++) line[0][k] += d[k] * t.full[0] * 0.95 * cap; }
  const hangs = worn ? Math.round((rows - 1) * 0.62) : rows;
  if (worn) {
    // The worn scarf is sewn with round tips, so its end reaches a little further down.
    const ends = Math.max(1, rows - 1 - hangs);
    const d = norm(sub(line[rows - 1], line[rows - 2]));
    for (let r = hangs + 1; r < rows; r++) { const u = (r - hangs) / ends; for (let k = 0; k < 3; k++) line[r][k] += d[k] * 0.032 * worn.k * u * u; }
  }
  let side: Vec3 = flatSide;
  for (let r = 0; r < rows; r++) {
    const dir = norm(sub(line[Math.min(rows - 1, r + 1)], line[Math.max(0, r - 1)]));
    // Carried along the line, so the cloth does not spin.
    let n = sub(side, [dir[0] * dotOf(side, dir), dir[1] * dotOf(side, dir), dir[2] * dotOf(side, dir)]);
    if (Math.hypot(...n) < 0.05) n = cross(dir, Math.abs(dir[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]);
    side = norm(n);
    let deep = side;
    if (worn && r > hangs) {
      // And it lies flat on the chest.
      const o = norm(sub(worn.out, mul(dir, dotOf(worn.out, dir))));
      const u = worn.k * Math.min(1, (r - hangs) / 3);
      deep = norm(lerp3(dotOf(side, o) < 0 ? mul(side, -1) : side, o, u));
    }
    const wide = cross(dir, deep);
    const u = r / step;
    const [a, b] = [Math.floor(u), Math.min(t.n - 1, Math.floor(u) + 1)];
    const mix = (l: number[]) => lerp(l[a], l[b], u - a);
    const f = lerp(full(a), full(b), u - a);
    const end = !t.side && r === rows - 1 ? 1 - 0.4 * f : 1;
    const tip = r === 0 ? 1 - 0.55 * cap : 1;
    const [w, d] = [lerp(mix(t.wide), mix(t.full), f) * tip * end, lerp(mix(t.flat), mix(t.deep ?? t.full), f) * tip * end];
    for (let i = 0; i < AROUND; i++) {
      const q = (i / AROUND) * Math.PI * 2;
      for (let k = 0; k < 3; k++) pos[(r * AROUND + i) * 3 + k] = line[r][k] + wide[k] * Math.cos(q) * w + deep[k] * Math.sin(q) * d;
    }
  }
  return pos;
}
const dotOf = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const made = new WeakMap<Held, Map<string, Surface[]>>();
/** All surfaces of a held thing on a frame. `fine` doubles the points, for figures that are large in the picture. */
export function surfaces(h: Held, f: number, style: Style, front: Vec3, fine = true): Surface[] {
  // The figure and its shadow ask for the same frame.
  const key = `${f}|${style}|${fine}`;
  const old = made.get(h)?.get(key);
  if (old) return old;
  const list = build(h, f, style, front, fine ? 2 : 1);
  made.set(h, new Map([[key, list]]));
  return list;
}
function build(h: Held, f: number, style: Style, front: Vec3, step: 1 | 2): Surface[] {
  const AROUND = step === 2 ? ROUND : 8;
  const { pattern: p, x, inside, worn } = h.at(f, style);
  const out: Surface[] = [];
  // In ink, folds that a fist bunches together get thinner lines, or they grow into one black spot.
  const cells = p.sheet && style === '2d' && worn < 0.99 ? bunched(p.sheet, x) : undefined;
  const lining = p.lining || tone(p.color, -0.34);
  if (p.sheet) {
    const s = p.sheet;
    const { pos, nu, nv } = finer(x, s, step);
    const clothes = s.az.length > 0;
    const from = clothes ? Math.max(0, s.h.findIndex((v) => v >= -0.001)) * step : 0;
    const shape = shapeOf(p, `sheet${step}`, () => {
      const idx: number[] = [];
      const cols = s.loop ? nu : nu - 1;
      for (let j = from; j < nv - 1; j++) for (let i = 0; i < cols; i++) {
        const [a, b, c, d] = [j * nu + i, j * nu + ((i + 1) % nu), (j + 1) * nu + ((i + 1) % nu), (j + 1) * nu + i];
        idx.push(a, b, c, a, c, d);
      }
      const uv = new Float32Array(nu * nv * 2);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const half = step === 2;
        const [a, b] = half ? [i >> 1, Math.min(s.nu - 1, (i >> 1) + 1)] : [i, i];
        const az = clothes ? (half && i % 2 ? (s.loop && a === s.nu - 1 ? s.az[a] + Math.PI / s.nu : (s.az[a] + s.az[b]) / 2) : s.az[a]) : 0;
        const [c, d] = half ? [j >> 1, Math.min(s.nv - 1, (j >> 1) + 1)] : [j, j];
        // The picture begins and ends at the back: the front is in its middle.
        uv[(j * nu + i) * 2] = clothes ? az / (Math.PI * 2) : i / (nu - 1);
        uv[(j * nu + i) * 2 + 1] = clothes ? (half && j % 2 ? (s.h[c] + s.h[d]) / 2 : s.h[c]) : j / (nv - 1);
      }
      return { idx: new Uint32Array(idx), edges: edgesOf(idx), skin: new Uint8Array(idx.length / 3), uv, grid: { nu, nv, loop: s.loop, from } };
    });
    const crush = cells && Float32Array.from({ length: nu * nv }, (_, i) => cells[Math.min(s.nv - 1, Math.floor(Math.floor(i / nu) / step)) * s.nu + Math.min(s.nu - 1, Math.floor((i % nu) / step))]);
    out.push({ ...shape, kind: 'sheet', pos, crush, open: true, skins: [{ color: p.color, ink: 1, shine: 0 }], lining, raised: false });
  }
  for (const [n, t] of p.tubes.entries()) {
    const go = t.side ? inside[t.side] : 0;
    const full = t.side ? (i: number) => { const s = (1 - go) * 1.03 + (t.reach! * i) / (t.n - 1); return go <= 0 ? 0 : Math.max(0, Math.min(1, (1.04 - s) * 9)); } : () => worn;
    const pos = tubeSkin(x, t, full, front, step, !t.side && worn > 0 ? { out: h.outAt(f, 0.47), k: worn } : undefined);
    const rows = pos.length / 3 / AROUND;
    const shape = shapeOf(p, `tube${n}/${step}`, () => {
      const idx: number[] = [];
      const skin: number[] = [];
      for (let r = 0; r < rows - 1; r++) for (let i = 0; i < AROUND; i++) {
        const j = (i + 1) % AROUND;
        const [a, b, c, d] = [r * AROUND + i, r * AROUND + j, (r + 1) * AROUND + j, (r + 1) * AROUND + i];
        idx.push(a, d, b, b, d, c);
        const tip = !t.side && scarfAt(r / (rows - 1)).tip ? 1 : 0;
        skin.push(tip, tip);
      }
      return { idx: new Uint32Array(idx), edges: edgesOf(idx), skin: new Uint8Array(skin) };
    });
    out.push({ ...shape, kind: 'tube', pos, open: true, skins: [{ color: p.color, ink: 0.95, shine: 0 }, { color: p.tip ?? p.color, ink: 0.95, shine: 0 }], lining: tone(p.color, -0.45), round: t.side ? undefined : worn, arm: t.side && go > 0.02 ? { side: t.side, go, on: go > 0.97 } : undefined, raised: false });
  }
  if (p.details && p.sheet) {
    const coarse = style === '2d';
    const mesh = p.details.part.def.sculpt ? h.detailMesh(p, coarse) : undefined;
    if (mesh) {
      const shape = shapeOf(p, `detail${coarse}`, () => {
        const skin = new Uint8Array(mesh.idx.length / 3);
        mesh.pieces.forEach((q, i) => skin.fill(Math.min(255, i), q.from / 3, q.to / 3));
        const edges = mesh.pieces.flatMap((_, i) => Array.from(mesh.edges[i]));
        return { idx: mesh.idx, edges: new Int32Array(edges), skin };
      });
      const tied = p.details.bind(coarse);
      const { pos, away } = carried(tied, p.sheet, x);
      const crush = cells && Float32Array.from(tied.u, (_, i) => cells[tied.cell[i * 2 + 1] * p.sheet!.nu + tied.cell[i * 2]]);
      out.push({ ...shape, kind: 'detail', pos, away, crush, lift: liftOf(mesh, pos.length / 3), open: false, skins: mesh.pieces.map((q) => ({ color: q.color, ink: q.ink, shine: q.shine })), lining, raised: true });
    }
  }
  return out;
}
