/**
 * Patterns of clothes that are held, thrown and put on: which points they have, how they hang together,
 * and where every point lies once the thing is worn.
 */
import type { Build, Pose, Side } from '../actor.ts';
import { ARM, limbPath, SLEEVE } from '../bands.ts';
import type { Art, Look } from '../draw.ts';
import { add, clamp, dot, lerp, lerp3, len, mul, norm, sub, type Vec3 } from '../math.ts';
import { beanOf, drape, partSculpt, torsoFrame, wornParts, type Frame, type WornPart } from '../shape.ts';
import { cross } from '../solid/sculpt.ts';
import { solidArm, solidHand } from '../solid/limbs.ts';
import { weave, type Cloth } from './solver.ts';

export type Style = '2d' | '3d';
export const handOf = (p: Pose, s: Side, style: Style): Vec3 => (style === '3d' ? solidHand(p, s) : s === 'L' ? p.armL.end : p.armR.end);
export const armOf = (p: Pose, s: Side, style: Style, limb = 1): Vec3[] => (style === '3d' ? solidArm(p, s, limb) : limbPath(s === 'L' ? p.armL : p.armR));

/** A sheet of cloth. Columns run round (or across), rows run from the bottom up. */
export interface Sheet { nu: number; nv: number; loop: boolean; first: number; /** Angle round the body and height of a column and row, for clothes. */ az: number[]; h: number[] }
/** A sleeve or a scarf: a soft tube along a line of points. */
export interface Tube { n: number; first: number; /** Half width and half thickness when it is empty, and radius when something is in it, for every point. */ wide: number[]; flat: number[]; full: number[]; /** Half thickness when worn, if it is not round. */ deep?: number[]; side?: Side; /** How far down the arm it reaches, 0 to 1. */ reach?: number }

export interface Pattern {
  cloth: Cloth;
  sheet?: Sheet;
  tubes: Tube[];
  /** Raised details, tied to the sheet. */
  details?: { part: WornPart; bind: (coarse: boolean) => Bound };
  color: string;
  lining: string;
  /** Colour of the end of a scarf. */
  tip?: string;
}
/** Points of a sculpted detail, each tied to a cell of the sheet with its distance from the cloth. */
export interface Bound { cell: Int16Array; u: Float32Array; v: Float32Array; off: Float32Array }

const COLUMNS = 20;
/** Rows where a body is round at its lower edge. */
export const HEM = [0, 0.035, 0.1];

/** Clothes for the upper body, cut to the size of their wearer. */
export function garment(look: Look, b: Build, art: Art, name: string, open: number, under = 0): Pattern {
  const part = wornParts(look, b).find((w) => w.name === name && w.on === 'body')!;
  const B = beanOf(b);
  const sculpt = partSculpt(part, b, true);
  // Coats reach below the waist. Their tails are part of the same cloth.
  let low = 0;
  if (sculpt?.hangs) { const { pos, pieces } = sculpt.mesh(); for (const p of pieces) if (p.hang) for (let i = p.v0; i < p.v1; i++) low = Math.min(low, pos[i * 3 + 1]); }
  const loop = open < 0.02;
  const nu = loop ? COLUMNS : COLUMNS + 1;
  const tail = low < -0.05 ? Math.max(2, Math.round(-low / 0.075)) : 0;
  const rows = tail ? 8 : 7;
  const tall = B.y1 - B.y0;
  const h = [...Array.from({ length: tail }, (_, i) => (low * (1 - i / tail)) / tall), ...(tail ? [] : HEM), ...Array.from({ length: rows }, (_, i) => lerp(tail ? 0.06 : 0.19, 0.94, i / (rows - 1)))];
  const nv = h.length;
  const az = Array.from({ length: nu }, (_, i) => open + ((Math.PI * 2 - open * 2) * i) / (loop ? nu : nu - 1));
  const sleeves = art.sleeves && art.arms !== false ? art.sleeves : undefined;
  const reach = sleeves ? clamp(sleeves.length ?? 0.9, 0.05, 1) * 0.965 : 0;
  const knots = sleeves ? Math.max(3, Math.round(9 * reach)) : 0;
  const n = nu * nv + (sleeves ? 2 * knots : 0);
  const rest = new Float64Array(n * 3);
  const put = (i: number, p: Vec3) => rest.set(p, i * 3);
  const flare = (y: number) => (y >= 0 ? 0 : 0.075 * Math.min(1, -y / 0.5));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const p = B.spot(az[i], Math.max(tail ? 0.05 : 0.19, h[j]), 0.003);
    const y = lerp(B.y0, B.y1, h[j]);
    const d = Math.hypot(p[0], p[2]) || 1;
    const k = 1 + flare(y) / d;
    put(j * nu + i, [p[0] * k, y, p[2] * k]);
  }
  const grid = (i: number, j: number) => j * nu + i;
  const links = weave(rest, grid, nu, nv, loop);
  // The collar keeps the two front edges together. Further down they may swing open.
  if (!loop) for (let j = tail; j < nv; j++) {
    const [a, c] = [grid(0, j), grid(nu - 1, j)];
    const d = Math.hypot(rest[a * 3] - rest[c * 3], rest[a * 3 + 2] - rest[c * 3 + 2]);
    links.push({ a, b: c, d: d * lerp(2.6, 1.1, clamp((h[j] - 0.1) / 0.6, 0, 1)) + 0.01, k: h[j] > 0.6 ? 1 : 0.3, kind: 1 });
  }
  const layers: Cloth['layers'] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (Math.cos(az[i]) < 0.12) continue;
    // Its partner is straight behind it.
    const back = Math.PI - az[i];
    let best = 0;
    for (let k = 1; k < nu; k++) if (Math.abs(Math.atan2(Math.sin(az[k] - back), Math.cos(az[k] - back))) < Math.abs(Math.atan2(Math.sin(az[best] - back), Math.cos(az[best] - back)))) best = k;
    layers.push({ a: grid(i, j), b: grid(best, j), gap: 0.022 * Math.cos(az[i]) });
  }
  const tubes: Tube[] = [];
  const joins: Cloth['joins'] = [];
  const beside: NonNullable<Cloth['beside']> = [];
  const thick = new Float64Array(n).fill(0.008);
  if (sleeves) for (const [s, side] of (['L', 'R'] as const).entries()) {
    const first = nu * nv + s * knots;
    const k = side === 'L' ? 1 : -1;
    const step = (b.arm * 2 * reach) / (knots - 1);
    const R = SLEEVE * (sleeves.wide ?? 1) * Math.max(1, art.limb ?? 1);
    const full: number[] = [];
    for (let i = 0; i < knots; i++) {
      put(first + i, [k * (b.chest * 0.95 + 0.02 * i), b.shoulder - i * step, 0]);
      // Over the sleeve of a shirt it has to be a little wider.
      full.push(Math.max(R * (0.92 + (0.12 * i) / (knots - 1)), under));
      thick[first + i] = 0.016;
      if (i) links.push({ a: first + i - 1, b: first + i, d: step, k: 1, kind: 0 });
      if (i > 1) links.push({ a: first + i - 2, b: first + i, d: step * 1.8, k: 0.4, kind: 2 });
    }
    tubes.push({ n: knots, first, wide: full.map((r) => r * 1.36), flat: full.map((r) => r * 0.42), full, side, reach });
    // The top of the sleeve is sewn to the cloth round the shoulder.
    const near = Array.from({ length: nu * nv }, (_, i) => i).filter((i) => { const [c, r] = [i % nu, Math.floor(i / nu)]; return Math.abs(Math.atan2(Math.sin(az[c] - (k * Math.PI) / 2), Math.cos(az[c] - (k * Math.PI) / 2))) < 0.45 && h[r] > 0.7 && h[r] < 0.9; });
    if (near.length) joins.push({ a: first, to: near });
    // An empty sleeve hangs outside the garment, not in it.
    let seam = 0;
    for (let i = 1; i < nu; i++) if (Math.abs(wrap(az[i] - (k * Math.PI) / 2)) < Math.abs(wrap(az[seam] - (k * Math.PI) / 2))) seam = i;
    for (let i = 1; i < knots; i++) {
      const y = b.shoulder - i * step;
      let row = 0;
      for (let j = 1; j < nv; j++) if (Math.abs(lerp(B.y0, B.y1, h[j]) - y) < Math.abs(lerp(B.y0, B.y1, h[row]) - y)) row = j;
      beside.push({ a: first + i, b: grid(seam, row), gap: 0.03, way: k });
    }
  }
  const sheet: Sheet = { nu, nv, loop, first: 0, az, h };
  const bound = new Map<boolean, Bound>();
  return {
    cloth: { n, rest, links, layers, joins, beside, thick }, sheet, tubes, color: part.info.color, lining: '',
    details: sculpt && !sculpt.empty ? { part, bind: (coarse) => {
      let v = bound.get(coarse);
      if (!v) bound.set(coarse, (v = tie(partSculpt(part, b, coarse)!.mesh().pos, sheet, rest, B)));
      return v;
    } } : undefined,
  };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Ties loose points to the nearest cell of the sheet. */
function tie(pos: Float32Array, s: Sheet, rest: ArrayLike<number>, B: ReturnType<typeof beanOf>): Bound {
  const n = pos.length / 3;
  const out: Bound = { cell: new Int16Array(n * 2), u: new Float32Array(n), v: new Float32Array(n), off: new Float32Array(n * 3) };
  const span = s.loop ? (Math.PI * 2) / s.nu : (s.az[s.nu - 1] - s.az[0]) / (s.nu - 1);
  for (let i = 0; i < n; i++) {
    const p: Vec3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const [w, d] = B.at(clamp(p[1], B.y0 + 0.03, B.y1 - 0.03));
    let a = wrap(Math.atan2(p[0] / Math.max(0.02, w), p[2] / Math.max(0.02, d)));
    if (a < 0) a += Math.PI * 2;
    // In front of an open jacket: to the nearer edge.
    if (!s.loop && a < s.az[0] / 2) a += 0;
    let u = (a - s.az[0]) / span;
    if (!s.loop && u > s.nu - 1 + (s.az[0] / span)) u -= (Math.PI * 2) / span;
    let ci = Math.floor(u);
    if (!s.loop) ci = clamp(ci, 0, s.nu - 2);
    const y = (p[1] - B.y0) / (B.y1 - B.y0);
    let cj = 0;
    while (cj < s.nv - 2 && s.h[cj + 1] < y) cj++;
    const v = clamp((y - s.h[cj]) / (s.h[cj + 1] - s.h[cj]), 0, 1);
    const fu = s.loop ? u - ci : clamp(u - ci, 0, 1);
    const c = frameOf(rest, s, ((ci % s.nu) + s.nu) % s.nu, cj, fu, v);
    const q = sub(p, c.at);
    out.cell[i * 2] = ((ci % s.nu) + s.nu) % s.nu;
    out.cell[i * 2 + 1] = cj;
    out.u[i] = fu;
    out.v[i] = v;
    out.off.set([dot(q, c.x), dot(q, c.y), dot(q, c.z)], i * 3);
  }
  return out;
}
/** A place on the sheet, with the directions along it and out of it. */
export function frameOf(x: ArrayLike<number>, s: Sheet, i: number, j: number, u: number, v: number): { at: Vec3; x: Vec3; y: Vec3; z: Vec3 } {
  const p = (a: number, b: number): Vec3 => { const k = (s.first + b * s.nu + (a % s.nu)) * 3; return [x[k], x[k + 1], x[k + 2]]; };
  const [a, b, c, d] = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)];
  const at = lerp3(lerp3(a, b, u), lerp3(d, c, u), v);
  const X = norm(lerp3(sub(b, a), sub(c, d), v));
  const Y0 = lerp3(sub(d, a), sub(c, b), u);
  const Z = norm(cross(X, Y0));
  return { at, x: X, y: cross(Z, X), z: Z };
}
/** How sharply the cloth is folded at each cell: 0 smooth, 1 bunched up, as in a fist. */
export function bunched(s: Sheet, x: ArrayLike<number>): Float32Array {
  const { nu, nv } = s;
  const cols = s.loop ? nu : nu - 1;
  const N = new Float32Array(nu * nv * 3);
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < cols; i++) {
    const [a, b, c] = [(s.first + j * nu + i) * 3, (s.first + j * nu + ((i + 1) % nu)) * 3, (s.first + (j + 1) * nu + i) * 3];
    const [ux, uy, uz, vx, vy, vz] = [x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2], x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]];
    const [p, q, r] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(p, q, r) || 1;
    N.set([p / l, q / l, r / l], (j * nu + i) * 3);
  }
  const out = new Float32Array(nu * nv);
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < cols; i++) {
    const a = (j * nu + i) * 3;
    let least = 1;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [p, q] = [s.loop ? (i + di + nu) % nu : i + di, j + dj];
      if (p < 0 || p >= cols || q < 0 || q >= nv - 1) continue;
      const b = (q * nu + p) * 3;
      least = Math.min(least, N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2]);
    }
    out[j * nu + i] = clamp((0.45 - least) / 0.6, 0, 1);
  }
  return out;
}
/** The points of a detail for a state of the cloth. */
export function carried(t: Bound, s: Sheet, x: ArrayLike<number>): { pos: Float32Array; away: Float32Array } {
  const n = t.u.length;
  const out = new Float32Array(n * 3);
  const away = new Float32Array(n * 3);
  let last = -1;
  let f = frameOf(x, s, 0, 0, 0, 0);
  for (let i = 0; i < n; i++) {
    const key = t.cell[i * 2] * 1e6 + t.cell[i * 2 + 1] * 1e4 + t.u[i] * 90 + t.v[i];
    if (key !== last) f = frameOf(x, s, t.cell[i * 2], t.cell[i * 2 + 1], t.u[i], t.v[i]);
    last = key;
    for (let k = 0; k < 3; k++) {
      out[i * 3 + k] = f.at[k] + f.x[k] * t.off[i * 3] + f.y[k] * t.off[i * 3 + 1] + f.z[k] * t.off[i * 3 + 2];
      away[i * 3 + k] = f.z[k];
    }
  }
  return { pos: out, away };
}

/** A rectangle of cloth: a towel, a blanket. */
export function rectangle(w: number, h: number, color: string, lining = color): Pattern {
  const nu = clamp(Math.round(w / 0.05), 6, 22) + 1;
  const nv = clamp(Math.round(h / 0.055), 6, 22) + 1;
  const n = nu * nv;
  const rest = new Float64Array(n * 3);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) rest.set([w * (i / (nu - 1) - 0.5), h * (j / (nv - 1) - 1), 0], (j * nu + i) * 3);
  const links = weave(rest, (i, j) => j * nu + i, nu, nv, false, { across: 0.2, bend: 0.05 });
  return { cloth: { n, rest, links, layers: [], joins: [], thick: new Float64Array(n).fill(0.009) }, sheet: { nu, nv, loop: false, first: 0, az: [], h: [] }, tubes: [], color, lining };
}

/** Where a scarf runs when it is worn: once round the neck and down in front, as in the wardrobe. */
export function scarf(look: Look, b: Build, name: string): Pattern {
  const part = wornParts(look, b).find((w) => w.name === name)!;
  const long = (part.info.options.length as number | undefined) ?? 0.52;
  const B = beanOf(b);
  const line = scarfLine(B, long);
  const n = 30;
  const pts = Array.from({ length: n }, (_, i) => line(i / (n - 1)));
  const rest = new Float64Array(n * 3);
  let y = 0;
  const links: Cloth['links'] = [];
  for (let i = 0; i < n; i++) {
    rest.set([0, y, 0], i * 3);
    if (i < n - 1) { const d = len(sub(pts[i + 1], pts[i])); links.push({ a: i, b: i + 1, d, k: 1, kind: 0 }); y -= d; }
    if (i > 1) links.push({ a: i - 2, b: i, d: 0.052, k: 0.12, kind: 2 });
  }
  const R = 0.032;
  const tubes: Tube[] = [{ n, first: 0, wide: pts.map(() => R * 1.5), flat: pts.map(() => R * 0.42), full: pts.map((_, i) => { const t = i / (n - 1); return t < ROUND ? R : R * (0.85 + 0.3 * ((t - ROUND) / (1 - ROUND))); }), deep: pts.map((_, i) => (i / (n - 1) < ROUND ? R : R * 0.46)) }];
  return { cloth: { n, rest, links, layers: [], joins: [], thick: new Float64Array(n).fill(0.022) }, tubes, color: part.info.color, lining: part.info.color, tip: part.info.accent };
}
const ROUND = 0.62;
export const scarfLine = (B: ReturnType<typeof beanOf>, long: number) => (t: number): Vec3 => {
  const up = 0.021;
  if (t < ROUND) {
    const a = 0.42 + (t / ROUND) * Math.PI * 2;
    return add(B.spot(a, 0.93, up + 0.01), [0, 0.012 * Math.sin(a * 2 + 1), 0]);
  }
  const k = (t - ROUND) / (1 - ROUND);
  return B.spot(0.42 + 0.1 * k, lerp(0.92, 0.92 - long, k), up + 0.022);
};
export const scarfAt = (t: number) => ({ loop: t < ROUND, tip: t > ROUND + (1 - ROUND) * 0.86 });

/** Puts a point given in the space of the body (metres from the hips) where the body is. */
export function onBody(p: Pose, F: Frame = torsoFrame(p)): (q: Vec3) => Vec3 {
  let hang: ReturnType<typeof drape> | undefined;
  return (q) => (q[1] < -0.04 ? (hang ??= drape(p, F))(q).at : [0, 1, 2].map((k) => F.at[k] + F.x[k] * q[0] * F.fat + F.y[k] * q[1] * F.tall + F.z[k] * q[2] * F.fat) as Vec3);
}

/** Keeps cloth out of a body: torso, head, legs, and the arms when it hangs over them. */
export function outOf(p: Pose, o: { arms?: Side[]; style: Style; head?: boolean }): (x: Float64Array, j: number, thick: number) => boolean {
  const F = torsoFrame(p);
  const B = beanOf(p.build);
  const R = p.build.head * (1 + Math.max(0, p.headPop));
  const bars: { a: Vec3; b: Vec3; r: number }[] = [];
  for (const l of [p.legL, p.legR]) { const path = limbPath(l, 4); for (let i = 0; i < 4; i++) bars.push({ a: path[i], b: path[i + 1], r: 0.036 }); }
  for (const s of o.arms ?? []) { const path = armOf(p, s, o.style); const n = path.length - 1; for (let i = 0; i < 5; i++) bars.push({ a: path[Math.round((i * n) / 5)], b: path[Math.round(((i + 1) * n) / 5)], r: ARM + 0.012 }); }
  // Written out in numbers: this runs for every point many times on every frame.
  const [ax, ay, az] = F.at;
  const [X0, X1, X2] = F.x;
  const [Y0, Y1, Y2] = F.y;
  const [Z0, Z1, Z2] = F.z;
  const [hx, hy, hz] = p.headCenter;
  // Half width and depth of the body at 24 heights.
  const cuts = 24;
  const sizes = Array.from({ length: cuts + 1 }, (_, i) => B.at(lerp(B.y0, B.y1, i / cuts)));
  const bar = Float64Array.from(bars.flatMap((b) => { const d = sub(b.b, b.a); return [...b.a, ...d, Math.max(1e-9, dot(d, d)), b.r]; }));
  return (x, j, thick) => {
    let hit = false;
    const d0 = x[j] - ax;
    const d1 = x[j + 1] - ay;
    const d2 = x[j + 2] - az;
    const h = (d0 * Y0 + d1 * Y1 + d2 * Y2) / F.tall;
    if (h > B.y0 - 0.01 && h < B.y1) {
      const u = d0 * X0 + d1 * X1 + d2 * X2;
      const w = d0 * Z0 + d1 * Z1 + d2 * Z2;
      const s = clamp((h - B.y0) / (B.y1 - B.y0), 0, 1) * cuts;
      const i = Math.min(cuts - 1, Math.floor(s));
      const a = lerp(sizes[i][0], sizes[i + 1][0], s - i) * F.fat + thick + 0.004;
      const c = lerp(sizes[i][1], sizes[i + 1][1], s - i) * F.fat + thick + 0.004;
      const k = Math.hypot(u / a, w / c);
      if (k < 1) {
        const q = k < 1e-3 ? 0 : 1 / k - 1;
        const du = k < 1e-3 ? 0 : u * q;
        const dw = k < 1e-3 ? c : w * q;
        x[j] += X0 * du + Z0 * dw;
        x[j + 1] += X1 * du + Z1 * dw;
        x[j + 2] += X2 * du + Z2 * dw;
        hit = true;
      }
    }
    if (o.head !== false) {
      const e0 = x[j] - hx;
      const e1 = x[j + 1] - hy;
      const e2 = x[j + 2] - hz;
      const l = e0 * e0 + e1 * e1 + e2 * e2;
      if (l < (R + thick) ** 2 && l > 1e-9) { const q = (R + thick) / Math.sqrt(l) - 1; x[j] += e0 * q; x[j + 1] += e1 * q; x[j + 2] += e2 * q; hit = true; }
    }
    for (let b = 0; b < bar.length; b += 8) {
      const e0 = x[j] - bar[b];
      const e1 = x[j + 1] - bar[b + 1];
      const e2 = x[j + 2] - bar[b + 2];
      const t = clamp((e0 * bar[b + 3] + e1 * bar[b + 4] + e2 * bar[b + 5]) / bar[b + 6], 0, 1);
      const g0 = e0 - bar[b + 3] * t;
      const g1 = e1 - bar[b + 4] * t;
      const g2 = e2 - bar[b + 5] * t;
      const l = g0 * g0 + g1 * g1 + g2 * g2;
      const r = bar[b + 7] + thick;
      if (l < r * r && l > 1e-12) { const q = r / Math.sqrt(l) - 1; x[j] += g0 * q; x[j + 1] += g1 * q; x[j + 2] += g2 * q; hit = true; }
    }
    return hit;
  };
}
