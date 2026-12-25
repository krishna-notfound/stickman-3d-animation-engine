/**
 * The shapes of the marks: holes, dents, splinters, craters, cracks, pits. Made once in units of the hole (radius 1), flat in x and y with
 * the surface looking to +Z and up as +Y, so that the light from above can be painted in. Layers lie in one plane and are drawn in order:
 * nothing floats and nothing flickers. What stands out (a torn rim, splinters) is a real shape on top.
 */
import * as THREE from 'three';
import { clamp, seeded } from '../../math.ts';
import type { How } from './shot.ts';
import type { Stuff } from './stuff.ts';

type P = [number, number];
type Radius = number | ((a: number) => number);
const TAU = Math.PI * 2;
const at = (r: Radius, a: number) => (typeof r === 'number' ? r : r(a));
/** Flat layers with their own see-through at every point. */
export class Layers {
  pos: number[] = []; col: number[] = []; idx: number[] = [];
  private v(x: number, y: number, z: number, c: THREE.Color, a: number): number { this.pos.push(x, y, z); this.col.push(c.r, c.g, c.b, clamp(a, 0, 1)); return this.pos.length / 3 - 1; }
  blob(r: Radius, color: string, alpha = 1, edge = alpha, o: { n?: number; at?: P; wide?: number; tall?: number } = {}): this {
    const c = new THREE.Color(color); const n = o.n ?? 22; const [x, y] = o.at ?? [0, 0];
    const m = this.v(x, y, 0, c, alpha);
    const ring = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; const q = at(r, a); return this.v(x + Math.cos(a) * q * (o.wide ?? 1), y + Math.sin(a) * q * (o.tall ?? 1), 0, c, edge); });
    ring.forEach((p, i) => this.idx.push(m, p, ring[(i + 1) % n]));
    return this;
  }
  /** A ring whose strength can change round the clock: light from above makes the upper inside dark and the lower one bright. */
  band(r0: Radius, r1: Radius, color: string, a0: number | ((a: number) => number), a1: number | ((a: number) => number), o: { n?: number; wide?: number; tall?: number } = {}): this {
    const c = new THREE.Color(color); const n = o.n ?? 28;
    const ring = (r: Radius, k: number | ((a: number) => number)) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; const q = at(r, a); return this.v(Math.cos(a) * q * (o.wide ?? 1), Math.sin(a) * q * (o.tall ?? 1), 0, c, typeof k === 'number' ? k : k(a)); });
    const [p, q] = [ring(r0, a0), ring(r1, a1)];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.idx.push(p[i], q[i], q[j], p[i], q[j], p[j]); }
    return this;
  }
  /** A line that gets thinner to its end. */
  crack(pts: P[], w: number, color: string, alpha = 1, end = alpha * 0.4): this {
    const c = new THREE.Color(color); let last: [number, number] | null = null;
    pts.forEach((p, i) => {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const u = i / (pts.length - 1); const h = w * (1 - u * 0.85) * 0.5;
      const [nx, ny] = [(-(b[1] - a[1]) / l) * h, ((b[0] - a[0]) / l) * h]; const k = alpha + (end - alpha) * u;
      const q: [number, number] = [this.v(p[0] + nx, p[1] + ny, 0, c, k), this.v(p[0] - nx, p[1] - ny, 0, c, k)];
      if (last) this.idx.push(last[0], last[1], q[1], last[0], q[1], q[0]);
      last = q;
    });
    return this;
  }
  /** A shape round its middle, from its corners. */
  fan(pts: P[], color: string, alpha = 1, edge = alpha): this { const c = new THREE.Color(color); const m = this.v(0, 0, 0, c, alpha); const v = pts.map(([x, y]) => this.v(x, y, 0, c, edge)); v.forEach((p, i) => this.idx.push(m, p, v[(i + 1) % v.length])); return this; }
  poly(pts: P[], color: string, alpha = 1): this { const c = new THREE.Color(color); const v = pts.map(([x, y]) => this.v(x, y, 0, c, alpha)); for (let i = 1; i < v.length - 1; i++) this.idx.push(v[0], v[i], v[i + 1]); return this; }
}
export interface Tri { p: [number, number, number][]; color: string }
export interface MarkShape { flat: Layers; /** Real pieces that stand out of the surface. */ relief: Tri[]; /** Loose edges of cloth that flutter: base, base, tip. */ flaps: Tri[]; /** How far it reaches from its middle. */ wide: number; /** One can look through it: size and unevenness of the opening, see `mouth`. */ open?: { r: number; s: number } }

/** The edge of an opening at an angle. The same line in the shaders: `MOUTH`. */
export const mouth = (a: number, r: number, s: number): number => r * (1 + 0.13 * Math.sin(3 * a + s) + 0.07 * Math.sin(5 * a + 2 * s));
export const MOUTH = /* glsl */ `
float mouthAt(vec2 p, float r, float s) { float a = atan(p.y, p.x); return r * (1.0 + 0.13 * sin(3.0 * a + s) + 0.07 * sin(5.0 * a + 2.0 * s)); }`;
/** What is painted at a point of a mark: the topmost layer that can be seen there, or null where nothing is, as in an opening. For the checks. */
export function paintAt(m: MarkShape, x: number, y: number): { alpha: number; light: number } | null {
  if (m.open && Math.hypot(x, y) < mouth(Math.atan2(y, x), m.open.r, m.open.s)) return null;
  const { pos, col, idx } = m.flat;
  let seen: { alpha: number; light: number } | null = null;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    const [ax, ay, bx, by, cx, cy] = [pos[a * 3], pos[a * 3 + 1], pos[b * 3], pos[b * 3 + 1], pos[c * 3], pos[c * 3 + 1]];
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d; const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; const w = 1 - u - v;
    if (u < 0 || v < 0 || w < 0) continue;
    const at = (k: number) => col[a * 4 + k] * u + col[b * 4 + k] * v + col[c * 4 + k] * w;
    const alpha = at(3);
    if (alpha > 0.02) seen = { alpha, light: at(0) * 0.3 + at(1) * 0.59 + at(2) * 0.11 };
  }
  return seen;
}

/** An uneven round outline. */
const rough = (r: () => number, k: number, by: number, waves = 5): ((a: number) => number) => { const w = Array.from({ length: waves }, (_, i) => [i + 2, r() * TAU, (r() - 0.5) * 2] as const); return (a) => k * (1 + by * w.reduce((s, [n, p, q]) => s + (Math.sin(a * n + p) * q) / waves, 0) * 1.7); };
const jag = (r: () => number, k: number, by: number, n: number): ((a: number) => number) => { const w = Array.from({ length: n }, () => 1 + (r() - 0.5) * 2 * by); return (a) => { const u = (((a / TAU) % 1) + 1) % 1 * n; const i = Math.floor(u) % n; const f = u - Math.floor(u); return k * (w[i] * (1 - f) + w[(i + 1) % n] * f); }; };
const topDark = (k: number) => (a: number) => k * clamp(0.35 + 0.65 * Math.sin(a), 0, 1);
const lowLight = (k: number) => (a: number) => k * clamp(0.25 - 0.85 * Math.sin(a), 0, 1);
const wander = (r: () => number, a: number, from: number, to: number, n: number, by: number): P[] => { const pts: P[] = []; let d = a; let [x, y] = [Math.cos(a) * from, Math.sin(a) * from]; pts.push([x, y]); for (let i = 1; i <= n; i++) { d += (r() - 0.5) * by; d += (a - d) * 0.35; const s = (to - from) / n; x += Math.cos(d) * s; y += Math.sin(d) * s; pts.push([x, y]); } return pts; };

export interface MarkOptions { grain?: 'across' | 'up'; behind?: string; /** Way of a cut against the surface. */ slant?: number; /** Length of a cut against its width. */ long?: number; /** What it is in is so thin that one looks through the hole. Glass always is. */ open?: boolean }
export function markShape(stuff: Stuff, how: How, seed: number, o: MarkOptions = {}): MarkShape {
  const r = seeded(seed * 7919 + 17);
  const f = new Layers();
  const s: MarkShape = { flat: f, relief: [], flaps: [], wide: 3 };
  const kind = stuff.mark;
  if (how === 'graze') { f.crack(wander(r, 0.2, 0, 3.4, 5, 0.3), 0.8, stuff.dark, 0.9); return s; }
  if (kind === 'none' || kind === 'rings') { s.wide = 0; return s; }
  if (how === 'bash' && (kind === 'cloth' || stuff.leaks === 'air')) { s.wide = 0; return s; }
  if (how === 'cut' || how === 'notch') return cut(s, stuff, how, r, o);
  if (how === 'bash') return bash(s, stuff, r, o);
  const tight = how === 'stick';
  if (!tight && (o.open || kind === 'glass')) s.open = { r: kind === 'glass' ? 1.12 : kind === 'cloth' ? 1.08 : 0.84, s: seed * 1.7 };
  switch (kind) {
    case 'hole': {
      // The sheet is pressed in, the paint has jumped off in a ring, the rim is torn and bright.
      s.wide = 3.6;
      f.band(1.6, 3.6, '#000000', topDark(0.34), 0).band(1.6, 3.4, '#ffffff', lowLight(0.42), 0);
      if (!tight) { const bare = jag(r, 2.15, 0.2, 13); f.blob(bare, stuff.color, 1, 1, { n: 26 }).band(1.2, bare, '#4f5259', topDark(0.45), topDark(0.1), { n: 26 }).band((a) => bare(a) * 0.93, (a) => bare(a) * 1.04, '#24252a', 0.6, 0.3, { n: 26 }); }
      else f.blob(jag(r, 1.5, 0.15, 11), stuff.color);
      f.blob(jag(r, 1.02, 0.1, 9), stuff.dark).band(0.55, 1, '#7d8189', 0, lowLight(0.7));
      const n = tight ? 5 : 8;
      for (let i = 0; i < n; i++) { const a = ((i + r() * 0.6) / n) * TAU; const w = (TAU / n) * 0.42; const [h, l] = [0.3 + r() * 0.55, 1.35 + r() * 0.35]; const e = (q: number, k: number, z: number): [number, number, number] => [Math.cos(q) * k, Math.sin(q) * k, z]; const lit = Math.sin(a) < 0.1; s.relief.push({ p: [e(a - w, 0.98, 0.02), e(a + w, 0.98, 0.02), e(a + (r() - 0.5) * w, l, h)], color: lit ? stuff.light : stuff.color }); }
      break;
    }
    case 'splash': {
      // Lead smeared over steel: a grey star, and a bright scratch where it left.
      s.wide = 4;
      const star = jag(r, 1.9, 0.42, 17);
      f.blob((a) => star(a) * 1.5, '#1d1e22', 0.3, 0, { n: 34 }).blob(star, stuff.color, 1, 0.95, { n: 34 }).blob((a) => star(a) * 0.62, stuff.light, 0.95, 0.5, { n: 34 }).blob(rough(r, 0.7, 0.3), stuff.dark, 0.75, 0.2);
      for (let i = 0; i < 7; i++) { const a = r() * TAU; f.crack([[Math.cos(a) * 1.7, Math.sin(a) * 1.7], [Math.cos(a) * (2.4 + r() * 1.5), Math.sin(a) * (2.4 + r() * 1.5)]], 0.26, stuff.color, 0.9, 0.1); }
      break;
    }
    case 'wood': {
      // Torn along the grain: bright fresh wood, a dark hole, splinters that stand out.
      s.wide = 5;
      const up = o.grain === 'up';
      // Fibres of uneven length at both ends, nearly straight at the sides.
      const teeth = tight ? 4 : 6;
      const ends = [1, -1].map(() => Array.from({ length: teeth + 1 }, () => [0.35 + 0.95 * r() ** 1.4, 0.12 + 0.2 * r(), (r() - 0.5) * 0.18]));
      const torn = (k: number, long: number): P[] => [1, -1].flatMap((m, e) => ends[e].flatMap(([tip, notch, off], i): P[] => { const y = (i / teeth) * 2 - 1; const mid = 1 - 0.55 * Math.abs(y); return [[m * k * (0.75 + long * tip * mid), m * k * (y * 0.92 + off * 0.5)], [m * k * (0.72 + long * notch * mid), m * k * Math.min(1, y * 0.92 + 0.9 / teeth)]]; })).map(([x, y]) => (up ? [-y, x] : [x, y]));
      f.fan(torn(1.9, 1.7), '#3a2414', 0.4, 0).fan(torn(1.4, tight ? 1.1 : 1.9), stuff.color).fan(torn(1.05, tight ? 0.8 : 1.4), stuff.light, 0.95, 0.75);
      f.band(0.9, 1.5, '#4a2d18', topDark(0.6), 0).blob(jag(r, 0.98, 0.12, 9), stuff.dark);
      for (let i = 0; i < (tight ? 3 : 4); i++) { const q = (r() - 0.5) * 1.5; const m = i % 2 ? 1 : -1; const pts: P[] = [[m * 1.5, q], [m * 3, q + (r() - 0.5) * 0.4], [m * (3.8 + r() * 1.6), q + (r() - 0.5) * 0.5]]; f.crack(up ? pts.map(([x, y]) => [y, x] as P) : pts, 0.26, '#3a2414', 0.8, 0.2); }
      for (let i = 0; i < (tight ? 4 : 9); i++) { const m = i % 2 ? 1 : -1; const q = (r() - 0.5) * 1.7; const [l, h, b] = [1.5 + r() * 1.5, 0.5 + r() * 1.1, 0.13 + r() * 0.13]; const p: [number, number, number][] = [[m * 0.75, q - b, 0.02], [m * 0.75, q + b, 0.02], [m * l, q + (r() - 0.5) * 0.7, h]]; s.relief.push({ p: up ? p.map(([x, y, z]) => [y, x, z] as [number, number, number]) : p, color: i % 3 ? stuff.light : stuff.color }); }
      break;
    }
    case 'crater': {
      // A shallow bowl of fresh stone: dark above, bright below, cracks, a small deep middle.
      s.wide = 5;
      const e = jag(r, 3, 0.24, 11);
      f.blob((a) => e(a) * 1.35, stuff.color, 0.35, 0, { n: 33 }).blob(e, stuff.color, 1, 1, { n: 33 }).band(1.1, (a) => e(a) * 0.97, stuff.dark, topDark(0.35), topDark(0.85), { n: 33 }).band(1.1, (a) => e(a) * 0.97, stuff.light, lowLight(0.4), lowLight(0.95), { n: 33 });
      f.blob(rough(r, 1.5, 0.3), stuff.dark, 0.55, 0.05).blob(jag(r, 0.92, 0.2, 7), '#1f1a18', 0.95, 0.75);
      if (!tight) for (let i = 0; i < 4; i++) f.crack(wander(r, r() * TAU, 2.7, 4 + r() * 2.4, 4, 0.9), 0.24, stuff.dark, 0.85, 0.15);
      break;
    }
    case 'glass': {
      // A hole with a white crushed ring, long cracks, and pieces of rings between them.
      s.wide = 24;
      const n = 9 + Math.floor(r() * 4);
      const rays = Array.from({ length: n }, (_, i) => wander(r, ((i + (r() - 0.5) * 0.7) / n) * TAU, 1.4, 9 + r() * 15, 6, 0.4));
      f.blob(7, '#ffffff', 0.26, 0);
      for (const q of rays) f.crack(q.map(([x, y]) => [x + 0.12, y - 0.14] as P), 0.3, stuff.dark, 0.6, 0.12);
      for (const q of rays) f.crack(q, 0.3, '#ffffff', 1, 0.4);
      rays.forEach((q, i) => { const m = rays[(i + 1) % n]; for (const k of [1, 2, 3]) if (r() < 0.52) { const [a, b] = [q[k], m[k]]; f.crack([a, [(a[0] + b[0]) / 2 * 1.03, (a[1] + b[1]) / 2 * 1.03], b], 0.18, '#ffffff', 0.85, 0.7); } });
      // Inside it nothing at all: what lies behind is seen. Its edge is as thick as the pane.
      f.blob(jag(r, 2.1, 0.32, 17), '#ffffff', 0.9, 0.75, { n: 34 });
      if (s.open) f.band((a) => mouth(a, 1.1, s.open!.s), (a) => mouth(a, 1.24, s.open!.s), stuff.dark, 0.55, 0.05, { n: 40 });
      break;
    }
    case 'pit': {
      // Soft ground: a small funnel with a wall of loose earth round it.
      s.wide = 8;
      const e = rough(r, 4.6, 0.3);
      f.blob((a) => e(a) * 1.6, stuff.color, 0.6, 0).blob(e, stuff.color, 1, 0.85).band(2.1, e, stuff.light, lowLight(0.6), lowLight(0.9)).band(2.1, e, stuff.dark, topDark(0.25), topDark(0.35));
      f.blob(rough(r, 2.4, 0.25), stuff.dark, 1, 0.25).blob(rough(r, 1.2, 0.2), stuff.dark, 1, 0.8);
      for (let i = 0; i < 15; i++) { const a = r() * TAU; const q = 2.9 + r() * 3.6; const z = 0.5 + r() * 0.75; const b = 0.4 + r() * 0.5; const [x, y] = [Math.cos(a) * q, Math.sin(a) * q]; const c = i % 3 ? stuff.color : stuff.light; const base: [number, number, number][] = [0, 1, 2].map((j) => { const g = a + (j / 3) * TAU; return [x + Math.cos(g) * b, y + Math.sin(g) * b, 0.02]; }); const tip: [number, number, number] = [x, y, z * b * 1.5]; for (let j = 0; j < 3; j++) s.relief.push({ p: [base[j], base[(j + 1) % 3], tip], color: j === 1 ? stuff.dark : c }); }
      break;
    }
    case 'cloth': {
      // Light falls through it, the edge is torn, threads and corners move in the wind.
      s.wide = 3.4;
      const e = jag(r, 1.3, 0.34, 9);
      f.blob((a) => e(a) * 2.2, stuff.light, 0.28, 0).blob((a) => e(a) * 1.18, stuff.dark, 0.85, 0.7, { n: 27 }).blob(e, s.open ? stuff.dark : o.behind ?? stuff.color, 1, 1, { n: 27 });
      for (let i = 0; i < 3; i++) f.crack(wander(r, r() * TAU, 1.1, 2.4 + r() * 1.2, 3, 0.5), 0.3, stuff.dark, 0.8, 0.2);
      for (let i = 0; i < 6; i++) { const a = ((i + r() * 0.5) / 6) * TAU; const w = 0.36; const k = e(a) * 1.08; s.flaps.push({ p: [[Math.cos(a - w) * k, Math.sin(a - w) * k, 0.02], [Math.cos(a + w) * k, Math.sin(a + w) * k, 0.02], [Math.cos(a) * k * (0.35 + r() * 0.3), Math.sin(a) * k * (0.35 + r() * 0.3), 0.3]], color: i % 2 ? '#d9ccb2' : '#efe5d0' }); }
      break;
    }
    default: {
      s.wide = 2.2;
      f.blob(rough(r, 1.9, 0.3), stuff.color, 0.8, 0).blob(jag(r, 1, 0.24, 9), stuff.dark, 1, 0.9);
      for (let i = 0; i < 3; i++) f.crack(wander(r, r() * TAU, 0.8, 1.7 + r() * 0.9, 2, 0.6), 0.34, stuff.dark, 0.95, 0.3);
    }
  }
  return s;
}
/** A blade: a thin line on metal, a groove in wood, a notch from an axe. x runs along the cut. */
function cut(s: MarkShape, stuff: Stuff, how: How, r: () => number, o: MarkOptions): MarkShape {
  const L = (o.long ?? 16) / 2;
  const w = stuff.mark === 'wood' || stuff.mark === 'cloth' ? 0.62 : 0.34;
  const a = o.slant ?? 0.5;
  const turn = (x: number, y: number): P => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const lens = (k: number, long = 1, dy = 0): P[] => { const n = 12; const top = Array.from({ length: n + 1 }, (_, i) => { const u = (i / n) * 2 - 1; return turn(u * L * long, dy + k * w * (1 - u * u) ** 0.7 * (0.9 + 0.2 * r())); }); const low = Array.from({ length: n + 1 }, (_, i) => { const u = 1 - (i / n) * 2; return turn(u * L * long, dy - k * w * (1 - u * u) ** 0.7 * (0.9 + 0.2 * r())); }); return [...top, ...low]; };
  const f = s.flat;
  s.wide = L + 1;
  const metal = stuff.mark === 'hole' || stuff.mark === 'splash';
  if (how === 'notch') {
    // An axe goes in on a slant: a straight deep edge above, one broad fresh face below it, chips torn off at the lower end.
    const n = 9;
    const deep = metal ? 0.55 : 1.15;
    const top = Array.from({ length: n + 1 }, (_, i): P => { const u = (i / n) * 2 - 1; return [u * L, 0.1 * (1 - u * u) + (r() - 0.5) * 0.05]; });
    const low = (k: number, by: number) => Array.from({ length: n + 1 }, (_, i): P => { const u = 1 - (i / n) * 2; return [u * L * (0.94 + 0.06 * k), -deep * k * (1 - Math.abs(u) ** 3) * (1 - by + 2 * by * r())]; });
    const put = (list: P[]) => list.map(([x, y]) => turn(x, y));
    f.poly(put([...top, ...low(1, 0.13)]), metal ? stuff.color : stuff.color).poly(put([...top, ...low(0.72, 0.08)]), stuff.light, 0.8).poly(put([...top, ...low(0.3, 0.1)]), stuff.dark, 0.95);
    if (stuff.mark === 'wood') for (let i = 0; i < 4; i++) { const x = (r() * 2 - 1) * L * 0.6; const [p, q, e] = [turn(x - 0.3, -deep * 0.75), turn(x + 0.2, -deep * 0.85), turn(x + 0.5 + r() * 0.8, -deep * (1.02 + r() * 0.25))]; s.relief.push({ p: [[p[0], p[1], 0.02], [q[0], q[1], 0.02], [e[0], e[1], 0.3 + r() * 0.5]], color: i % 2 ? stuff.light : stuff.color }); }
    return s;
  }
  if (metal) f.poly(lens(2, 1.02), '#1d1e22', 0.4).poly(lens(1), stuff.light).poly(lens(0.4, 0.86, -0.05), stuff.color);
  else if (stuff.mark === 'glass') f.poly(lens(1), '#ffffff', 0.9);
  else {
    f.poly(lens(1.7, 1.03), stuff.dark, 0.4).poly(lens(1.35), stuff.color).poly(lens(0.72, 0.96, w * 0.3), stuff.dark, 0.92).poly(lens(0.45, 0.9, -w * 0.62), stuff.light, 0.95);
    if (stuff.mark === 'wood') for (let i = 0; i < 6; i++) { const u = (r() * 2 - 1) * L * 0.8; const m = i % 2 ? 1 : -1; const y = m * w * 0.9; const [p, q, t] = [turn(u - 0.3, y), turn(u + 0.3, y), turn(u + (r() - 0.5) * 1.6, y + m * (0.5 + r() * 0.7))]; s.relief.push({ p: [[p[0], p[1], 0.02], [q[0], q[1], 0.02], [t[0], t[1], 0.35 + r() * 0.6]], color: i % 3 ? stuff.light : stuff.color }); }
    if (stuff.mark === 'cloth') s.flaps.push({ p: [[...turn(-L * 0.5, w), 0.02], [...turn(L * 0.3, w), 0.02], [...turn(0, w - 1.1), 0.5]] as Tri['p'], color: '#efe5d0' });
  }
  return s;
}
/** Something blunt: a soft dent in metal, a crushed place with cracks in wood, a crater in stone. */
function bash(s: MarkShape, stuff: Stuff, r: () => number, o: MarkOptions): MarkShape {
  const f = s.flat;
  s.wide = 2;
  if (stuff.mark === 'glass') return markShape(stuff, 'bullet', 3 + Math.floor(r() * 5), o);
  if (stuff.mark === 'hole' || stuff.mark === 'splash') {
    const e = rough(r, 1, 0.16, 4);
    f.blob((a) => e(a) * 1.45, '#000000', 0.16, 0).band((a) => e(a) * 0.25, e, '#0d0e12', topDark(0.3), topDark(0.5)).band((a) => e(a) * 0.25, e, '#ffffff', lowLight(0.18), lowLight(0.55)).band(e, (a) => e(a) * 1.12, '#ffffff', topDark(0.5), 0).band(e, (a) => e(a) * 1.16, '#000000', lowLight(0.3), 0);
    f.crack([[-0.3 + r() * 0.2, 0.1], [0.1, 0.02], [0.4 + r() * 0.2, -0.12]], 0.07, stuff.light, 0.9, 0.4);
    return s;
  }
  if (stuff.mark === 'wood') {
    const e = rough(r, 1, 0.2, 4);
    f.blob((a) => e(a) * 1.3, stuff.dark, 0.25, 0).blob(e, '#6d4527', 0.55, 0.4).band(0.3, e, '#1d110a', topDark(0.35), topDark(0.7)).band(0.3, e, stuff.light, lowLight(0.2), lowLight(0.7));
    for (let i = 0; i < 5; i++) { const m = i % 2 ? 1 : -1; const q = (r() - 0.5) * 1.3; const pts: P[] = [[m * 0.3, q], [m * 1, q + (r() - 0.5) * 0.2], [m * (1.4 + r()), q + (r() - 0.5) * 0.3]]; f.crack(o.grain === 'up' ? pts.map(([x, y]) => [y, x] as P) : pts, 0.09, stuff.dark, 0.9, 0.2).crack((o.grain === 'up' ? pts.map(([x, y]) => [y + 0.05, x] as P) : pts.map(([x, y]) => [x, y - 0.06] as P)), 0.05, stuff.light, 0.8, 0.1); }
    for (let i = 0; i < 4; i++) { const a = r() * TAU; s.relief.push({ p: [[Math.cos(a) * 0.7, Math.sin(a) * 0.7 - 0.06, 0.01], [Math.cos(a) * 0.7, Math.sin(a) * 0.7 + 0.06, 0.01], [Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.16 + r() * 0.2]], color: stuff.color }); }
    return s;
  }
  // Everything else like a hit, only wider and without the deep hole.
  const e = jag(r, 1, 0.22, 9);
  f.blob((a) => e(a) * 1.4, stuff.color, 0.4, 0).blob(e, stuff.color, 1, 1, { n: 27 }).band(0.2, e, stuff.dark, topDark(0.3), topDark(0.8), { n: 27 }).band(0.2, e, stuff.light, lowLight(0.3), lowLight(0.9), { n: 27 });
  if (stuff.mark === 'crater') for (let i = 0; i < 5; i++) f.crack(wander(r, r() * TAU, 0.9, 1.6 + r() * 1.3, 4, 0.9), 0.08, stuff.dark, 0.9, 0.2);
  return s;
}
/** Triangles of the standing pieces. `flutter` moves the tips of loose cloth. */
export function reliefArrays(list: Tri[], flutter?: (i: number) => [number, number, number]): { pos: Float32Array; col: Float32Array } {
  const pos = new Float32Array(list.length * 9); const col = new Float32Array(list.length * 9); const c = new THREE.Color();
  list.forEach((t, i) => { c.set(t.color); t.p.forEach((p, k) => { const m = k === 2 && flutter ? flutter(i) : [0, 0, 0]; pos.set([p[0] + m[0], p[1] + m[1], Math.max(0, p[2] + m[2])], i * 9 + k * 3); col.set([c.r, c.g, c.b], i * 9 + k * 3); }); });
  return { pos, col };
}
