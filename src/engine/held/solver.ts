/**
 * A small cloth solver: points, threads between them, and hands that hold some of the points. It runs from its first
 * frame and keeps every frame, so any frame can be asked for in any order and always looks the same.
 */
import { clamp, type Vec3 } from '../math.ts';

export interface Cloth {
  n: number;
  /** Resting place of every point, three numbers each. Only the distances matter. */
  rest: Float64Array;
  /** Threads: two points, resting length, stiffness 0 to 1, and kind: 0 keeps its length, 1 may be shorter, 2 may be longer. */
  links: { a: number; b: number; d: number; k: number; kind: 0 | 1 | 2 }[];
  /** Front and back of a garment that hangs empty: how far the first stays in front of the second. */
  layers: { a: number; b: number; gap: number }[];
  /** Points that stand for the average of a few others, such as the top of a sleeve in its armhole. */
  joins: { a: number; to: number[] }[];
  /** Keeps the first point to the left (way 1) or right (-1) of the second, by a gap: sleeves beside the body of a jacket. */
  beside?: { a: number; b: number; gap: number; way: number }[];
  /** Thickness of the cloth round a point, for touching a body. */
  thick: Float64Array;
}
/** What the world does to the cloth on one frame. */
export interface Hold {
  /** Where each point is drawn to, and how firmly: 0 is free, 1 is held. */
  to: Float64Array;
  firm: Float64Array;
  /** Pushes a point out of whatever is in the way. Returns nothing and changes `x` in place. */
  push?: (x: Float64Array, i: number, thick: number) => boolean;
  floor?: number;
  /** Direction a garment's front looks to, for its layers. */
  front?: Vec3;
  /** Air, in metres per second. */
  wind?: Vec3;
}

const G = 9.8 / 900;
const STEPS = 6;
const ROUNDS = 5;
/** The most a hand or body draws cloth to itself in one frame, in metres. */
const PULL = 0.1;
/** The fastest free cloth moves in one frame. */
const TOP = 0.17;
const aim = [0, 0, 0];

export class Simulation {
  readonly cloth: Cloth;
  private x: Float64Array;
  private old: Float64Array;
  private frames: Float32Array[] = [];
  private hold: (f: number) => Hold;
  private before: Hold;
  readonly start: number;
  private calm: number;
  private threads: { ends: Int32Array; long: Float64Array; stiff: Float64Array; kind: Uint8Array };

  constructor(cloth: Cloth, start: number, first: Float64Array, hold: (f: number) => Hold, o: { settle?: number; calm?: number } = {}) {
    this.cloth = cloth;
    const L = cloth.links;
    this.threads = { ends: Int32Array.from(L.flatMap((l) => [l.a, l.b])), long: Float64Array.from(L, (l) => l.d), stiff: Float64Array.from(L, (l) => l.k), kind: Uint8Array.from(L, (l) => l.kind) };
    this.start = start;
    this.x = Float64Array.from(first);
    this.old = Float64Array.from(first);
    this.hold = hold;
    this.calm = o.calm ?? 1;
    this.before = copy(hold(start));
    // It has hung there before the first picture.
    for (let i = 0; i < (o.settle ?? 0); i++) this.advance(this.before, i < (o.settle ?? 0) * 0.6 ? 3 : 1);
    this.frames.push(new Float32Array(this.x));
  }
  /** Every point on a frame. */
  at(f: number): Float32Array {
    const k = Math.max(0, f - this.start);
    const i = Math.floor(k);
    while (this.frames.length <= i + (k > i ? 1 : 0)) {
      this.advance(this.hold(this.start + this.frames.length), 1);
      this.frames.push(new Float32Array(this.x));
    }
    if (k === i) return this.frames[i];
    const [a, b] = [this.frames[i], this.frames[i + 1]];
    return a.map((v, j) => v + (b[j] - v) * (k - i));
  }

  private advance(next: Hold, drag: number): void {
    const { cloth: c, x, old } = this;
    const was = this.before;
    const N = c.n;
    const to = next.to;
    const dt2 = G / (STEPS * STEPS);
    const keep = 1 - (0.02 * this.calm * drag * 6) / STEPS;
    const most = 0.2 / STEPS;
    for (let s = 1; s <= STEPS; s++) {
      const u = s / STEPS;
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        const w = next.wind;
        for (let k = 0; k < 3; k++) {
          let v = (x[j + k] - old[j + k]) * keep;
          if (w) v += (w[k] / (30 * STEPS) - v) * 0.03;
          old[j + k] = x[j + k];
          x[j + k] += clamp(v, -most, most) - (k === 1 ? dt2 : 0);
        }
      }
      for (let r = 0; r < ROUNDS; r++) {
        const { ends, long, stiff, kind } = this.threads;
        const firm = next.firm;
        for (let l = 0, e = kind.length; l < e; l++) {
          const [pa, pb] = [ends[l * 2], ends[l * 2 + 1]];
          const a = pa * 3;
          const b = pb * 3;
          const X = x[b] - x[a];
          const Y = x[b + 1] - x[a + 1];
          const Z = x[b + 2] - x[a + 2];
          const d2 = X * X + Y * Y + Z * Z;
          const want = long[l];
          const t = kind[l];
          if (t && (t === 1 ? d2 <= want * want : d2 >= want * want)) continue;
          const d = Math.sqrt(d2) || 1e-6;
          const fa = 1 - firm[pa];
          const fb = 1 - firm[pb];
          const sum = fa + fb;
          if (sum < 1e-6) continue;
          const q = ((d - want) / d) * (stiff[l] / sum);
          const qa = q * fa;
          const qb = q * fb;
          x[a] += X * qa; x[a + 1] += Y * qa; x[a + 2] += Z * qa;
          x[b] -= X * qb; x[b + 1] -= Y * qb; x[b + 2] -= Z * qb;
        }
        if (next.front) for (const l of c.layers) {
          const [a, b] = [l.a * 3, l.b * 3];
          const n = next.front;
          const gap = (x[a] - x[b]) * n[0] + (x[a + 1] - x[b + 1]) * n[1] + (x[a + 2] - x[b + 2]) * n[2];
          const [fa, fb] = [1 - next.firm[l.a], 1 - next.firm[l.b]];
          if (gap >= l.gap || fa + fb < 1e-6) continue;
          const q = ((l.gap - gap) * 0.5) / (fa + fb);
          for (let k = 0; k < 3; k++) { x[a + k] += n[k] * q * fa; x[b + k] -= n[k] * q * fb; }
        }
        if (next.front && c.beside) for (const l of c.beside) {
          const [a, b] = [l.a * 3, l.b * 3];
          // The left of the garment, across its front.
          const [sx, sz] = [next.front[2] * l.way, -next.front[0] * l.way];
          const gap = (x[a] - x[b]) * sx + (x[a + 2] - x[b + 2]) * sz;
          const [fa, fb] = [1 - next.firm[l.a], 1 - next.firm[l.b]];
          if (gap >= l.gap || fa + fb < 1e-6) continue;
          const q = ((l.gap - gap) * 0.35) / (fa + fb);
          x[a] += sx * q * fa; x[a + 2] += sz * q * fa;
          x[b] -= sx * q * fb; x[b + 2] -= sz * q * fb;
        }
        for (const l of c.joins) {
          const a = l.a * 3;
          const fa = 1 - next.firm[l.a] * 0.98;
          for (let k = 0; k < 3; k++) {
            let m = 0;
            for (const i of l.to) m += x[i * 3 + k];
            m /= l.to.length;
            const d = m - x[a + k];
            x[a + k] += d * 0.5 * fa;
            for (const i of l.to) x[i * 3 + k] -= d * (1 - 0.5 * fa) * (1 - next.firm[i]);
          }
        }
        // Hands and the body it is put on. The pull is spread over the steps, so nothing jerks.
        for (let i = 0; i < N; i++) {
          const w = next.firm[i];
          if (w <= 0) continue;
          const j = i * 3;
          const q = w >= 0.999 ? 1 : 1 - (1 - w) ** (1.6 / ROUNDS);
          // Where a point was not held before there is nothing to travel from.
          const go = was.firm[i] > 0;
          let far = 0;
          let own = 0;
          for (let k = 0; k < 3; k++) {
            const t = go ? was.to[j + k] + (to[j + k] - was.to[j + k]) * u : to[j + k];
            aim[k] = (t - x[j + k]) * q;
            far += aim[k] * aim[k];
            if (go && w >= 0.999 && was.firm[i] >= 0.999) own += (to[j + k] - was.to[j + k]) ** 2;
          }
          // What is far from its place comes there quickly, but never in one jump.
          const reach = (PULL + Math.sqrt(own) * 1.3) / STEPS / (ROUNDS * 0.6);
          const cut = far > reach * reach ? reach / Math.sqrt(far) : 1;
          for (let k = 0; k < 3; k++) x[j + k] += aim[k] * cut;
        }
      }
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        // A thread that was pulled tight and let go does not shoot off.
        const d = Math.hypot(x[j] - old[j], x[j + 1] - old[j + 1], x[j + 2] - old[j + 2]);
        const cap = (next.firm[i] >= 0.999 && was.firm[i] >= 0.999 ? 9 : TOP + 0.08 * next.firm[i]) / STEPS;
        if (d > cap) for (let k = 0; k < 3; k++) x[j + k] = old[j + k] + ((x[j + k] - old[j + k]) * cap) / d;
        if (next.push && next.firm[i] < 0.6 && next.push(x, j, c.thick[i])) {
          // Cloth that touches something slides slowly.
          for (let k = 0; k < 3; k++) old[j + k] += (x[j + k] - old[j + k]) * 0.35;
        }
        if (next.floor !== undefined && x[j + 1] < next.floor + c.thick[i]) {
          x[j + 1] = next.floor + c.thick[i];
          for (let k = 0; k < 3; k++) old[j + k] += (x[j + k] - old[j + k]) * 0.6;
        }
      }
    }
    this.before = copy(next);
  }
}
const copy = (h: Hold): Hold => ({ ...h, to: Float64Array.from(h.to), firm: Float64Array.from(h.firm) });

/** Collects the threads of a sheet: along both sides, across, and two apart against sharp creases. */
export function weave(rest: Float64Array, grid: (i: number, j: number) => number, nu: number, nv: number, loop: boolean, o: { across?: number; bend?: number } = {}): Cloth['links'] {
  const links: Cloth['links'] = [];
  const at = (i: number, j: number) => (j < 0 || j >= nv || (!loop && (i < 0 || i >= nu)) ? -1 : grid((i + nu) % nu, j));
  const add = (a: number, b: number, k: number, kind: 0 | 1 | 2 = 0) => {
    if (a < 0 || b < 0 || a === b) return;
    links.push({ a, b, d: Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2]), k, kind });
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const p = at(i, j);
    add(p, at(i + 1, j), 1);
    add(p, at(i, j + 1), 1);
    add(p, at(i + 1, j + 1), o.across ?? 0.35);
    add(p, at(i - 1, j + 1), o.across ?? 0.35);
    // Two apart: it may fold, but not into a needle.
    for (const q of [at(i + 2, j), at(i, j + 2)]) {
      if (q < 0) continue;
      add(p, q, o.bend ?? 0.12, 2);
      links[links.length - 1].d *= 0.86;
    }
  }
  return links;
}
