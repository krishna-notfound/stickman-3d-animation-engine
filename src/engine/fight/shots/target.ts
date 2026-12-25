/** A thing that can be hit: what it is made of, where it is on each frame, and where a bullet meets its skin. */
import { add, clamp, dot, len, mul, norm, sub, type Vec3 } from '../../math.ts';
import { cross } from '../space.ts';
import { stuffOf, type Stuff, type StuffName } from './stuff.ts';

export type Turn = [number, number, number, number];
/** A place on a frame. `turn` is the turn about the vertical; `rot` are three angles as in three.js; `q` a quaternion. One of them is enough. */
export interface Placed { at: Vec3; turn?: number; rot?: Vec3; q?: ArrayLike<number> | { x: number; y: number; z: number; w: number } }
export interface TargetOptions {
  stuff?: StuffName;
  /** Its shape, for the place where it is met: a box, a ball, a standing drum [radius, height], or flat ground. Not needed when `<Struck>` draws an own model: then the model itself is measured. */
  box?: Vec3; ball?: number; drum?: [number, number]; ground?: boolean;
  /** Its middle, or with `on` the middle of its underside. */
  at?: Vec3; on?: Vec3; turn?: number; rot?: Vec3;
  /** For things that move: where it is on each frame. The marks go along. */
  move?: (f: number) => Placed;
  /** Shots until a pane falls out, or false for never. */
  holds?: number | false;
  /** What runs out of a barrel or pipe, and for how many frames air or liquid comes. */
  liquid?: string; runs?: number;
  /** The way of the grain of wood: planks lie or stand. */
  grain?: 'across' | 'up';
  /** What is seen through a hole in cloth, usually the bright sky. */
  behind?: string;
  color?: string;
  name?: string;
}
export const turnBy = (q: Turn, v: Vec3): Vec3 => { const u: Vec3 = [q[0], q[1], q[2]]; const t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
export const turnBack = (q: Turn, v: Vec3): Vec3 => turnBy([-q[0], -q[1], -q[2], q[3]], v);
/** The same order of angles as three.js: XYZ. */
export function turnOf(p: Pick<Placed, 'turn' | 'rot' | 'q'>): Turn {
  if (p.q) { const q = p.q as { x: number; y: number; z: number; w: number } & ArrayLike<number>; const v: Turn = typeof q.x === 'number' ? [q.x, q.y, q.z, q.w] : [q[0], q[1], q[2], q[3]]; const l = Math.hypot(...v) || 1; return v.map((x) => x / l) as Turn; }
  const [x, y, z] = p.rot ?? [0, p.turn ?? 0, 0];
  const [a, b, c, d, e, f] = [Math.cos(x / 2), Math.cos(y / 2), Math.cos(z / 2), Math.sin(x / 2), Math.sin(y / 2), Math.sin(z / 2)];
  return [d * b * c + a * e * f, a * e * c - d * b * f, a * b * f + d * e * c, a * b * c - d * e * f];
}
export interface Meet { /** In the space of the thing. */ at: Vec3; normal: Vec3 }

export class Target {
  readonly stuff: Stuff & { name: string };
  readonly o: TargetOptions;
  /** Everything that has hit it, in the order in which it was written. Filled by `shot()` and `hitThing()`. */
  readonly marks: import('./shot.ts').Landing[] = [];
  /** Set by `<Struck>` when it draws the thing itself: only then a hole can really be cut into it. */
  plain = false;
  /** The pane of an own model, as `<Struck>` has found it, and where cracks end. */
  found?: { min: Vec3; max: Vec3 };
  get pane(): { min: Vec3; max: Vec3 } | undefined { const b = this.o.box; return this.found ?? (b && { min: [-b[0] / 2, -b[1] / 2, -b[2] / 2], max: [b[0] / 2, b[1] / 2, b[2] / 2] }); }
  /** So thin that one looks through a hole: cloth, paper, a sheet, a thin board. */
  get thin(): boolean { const b = this.o.box; return !!b && (this.stuff.mark === 'cloth' || Math.min(...b) <= 0.036); }
  /** Set by `<Struck>`, which knows the real model: the place where a line meets it. */
  measured?: (from: Vec3, dir: Vec3) => Meet | null;
  constructor(o: TargetOptions) {
    this.o = o;
    this.stuff = stuffOf(o.stuff ?? (o.ground ? 'earth' : 'wood'));
  }
  get name(): string { return this.o.name ?? this.stuff.name; }
  /** Half height, for `on`. */
  private get half(): number { const { box, ball, drum } = this.o; return box ? box[1] / 2 : drum ? drum[1] / 2 : ball ?? 0; }
  place(f: number): { at: Vec3; q: Turn } {
    const m = this.o.move?.(f);
    if (m) return { at: m.at, q: turnOf(m) };
    return { at: this.o.on ? add(this.o.on, [0, this.half, 0]) : this.o.at ?? [0, 0, 0], q: turnOf(this.o) };
  }
  toWorld(p: Vec3, f: number): Vec3 { const s = this.place(f); return add(s.at, turnBy(s.q, p)); }
  toLocal(p: Vec3, f: number): Vec3 { const s = this.place(f); return turnBack(s.q, sub(p, s.at)); }
  wayToWorld(d: Vec3, f: number): Vec3 { return turnBy(this.place(f).q, d); }
  wayToLocal(d: Vec3, f: number): Vec3 { return turnBack(this.place(f).q, d); }
  /** Whether its shape is known without drawing it. */
  get shaped(): boolean { return !!(this.o.box || this.o.ball || this.o.drum || this.o.ground); }
  /** Where a line first meets its skin, all in its own space, or null when it goes past. */
  meet(from: Vec3, dir: Vec3): Meet | null {
    const { box, ball, drum, ground } = this.o;
    const d = norm(dir);
    if (box) {
      let near = -Infinity, far = Infinity, axis = 0;
      for (let i = 0; i < 3; i++) {
        const h = box[i] / 2;
        if (Math.abs(d[i]) < 1e-9) { if (Math.abs(from[i]) > h) return null; continue; }
        const [a, b] = [(-h - from[i]) / d[i], (h - from[i]) / d[i]];
        if (Math.min(a, b) > near) { near = Math.min(a, b); axis = i; }
        far = Math.min(far, Math.max(a, b));
      }
      if (near > far || far < 0) return null;
      const n: Vec3 = [0, 0, 0];
      n[axis] = -Math.sign(d[axis]) || 1;
      return { at: add(from, mul(d, near)), normal: n };
    }
    if (ball) { const b = dot(from, d); const c = dot(from, from) - ball * ball; const q = b * b - c; if (q < 0) return null; const p = add(from, mul(d, -b - Math.sqrt(q))); return { at: p, normal: norm(p) }; }
    if (drum) {
      const [r, h] = [drum[0], drum[1] / 2];
      const a = d[0] ** 2 + d[2] ** 2; const b = from[0] * d[0] + from[2] * d[2]; const c = from[0] ** 2 + from[2] ** 2 - r * r;
      const q = b * b - a * c;
      if (a > 1e-9 && q >= 0) { const p = add(from, mul(d, (-b - Math.sqrt(q)) / a)); if (Math.abs(p[1]) <= h) return { at: p, normal: norm([p[0], 0, p[2]]) }; }
      if (Math.abs(d[1]) > 1e-9) { const p = add(from, mul(d, (-Math.sign(d[1]) * h - from[1]) / d[1])); if (p[0] ** 2 + p[2] ** 2 <= r * r) return { at: p, normal: [0, -Math.sign(d[1]), 0] }; }
      return null;
    }
    if (ground) { if (d[1] > -1e-6) return null; return { at: add(from, mul(d, -from[1] / d[1])), normal: [0, 1, 0] }; }
    return null;
  }
  /** Metres from a point (in its own space) to its skin. For the check. */
  away(p: Vec3): number {
    const { box, ball, drum, ground } = this.o;
    const skin = (q: number[]) => { const out = Math.hypot(...q.map((v) => Math.max(0, v))); return out > 0 ? out : Math.abs(Math.max(...q)); };
    if (box) return skin(p.map((v, i) => Math.abs(v) - box[i] / 2));
    if (ball) return Math.abs(len(p) - ball);
    if (drum) return skin([Math.hypot(p[0], p[2]) - drum[0], Math.abs(p[1]) - drum[1] / 2]);
    if (ground) return Math.abs(p[1]);
    return 0;
  }
  /** Shots until it falls out of its frame. */
  get holds(): number { const h = this.o.holds ?? this.stuff.holds; return h === false || h === undefined ? Infinity : h; }
  /** The frame on which it falls to pieces, or null. */
  get falls(): number | null {
    const all = this.marks.filter((m) => m.how !== 'cut').sort((a, b) => a.frame - b.frame);
    let n = 0;
    for (const m of all) { n += m.power > 0.9 && m.how === 'bash' ? 9 : 1; if (n >= this.holds) return m.frame; }
    return null;
  }
  /** 1 is full, 0 is empty: the air of a tyre, the water of a barrel. Lower your car or your level with it. */
  left(f: number): number {
    if (!this.stuff.leaks) return 1;
    const first = this.marks.filter((m) => m.how === 'bullet' || m.how === 'stick').map((m) => m.frame).sort((a, b) => a - b);
    if (!first.length) return 1;
    const T = this.o.runs ?? (this.stuff.leaks === 'air' ? 40 : 240);
    const gone = first.reduce((s, t) => s + clamp((f - t) / T, 0, 1), 0);
    return Math.max(0, 1 - gone) ** 1.4;
  }
  /** Light of a lamp: 1 burns, 0 is out, with two last flickers. Multiply the power of your light with it. */
  light(f: number): number {
    const t = this.falls;
    if (t === null || f < t) return 1;
    const u = f - t;
    return u < 1 ? 1.6 : u < 2 ? 0.1 : u < 3 ? 0.55 : u < 5 ? 0 : u < 6 ? 0.25 : 0;
  }
}
/** A thing that can be hit: `const door = target({ stuff: 'metal', box: [1, 2, 0.05], on: [2, 0, 0] })`. Draw it with `<Struck of={door} frame={f}>...</Struck>`. */
export const target = (o: TargetOptions): Target => new Target(o);
