/**
 * Loft: builds one mesh out of rings of points. The first run lays out triangles and colours; every later run of the same
 * drawing only rewrites the points, so an animal costs one mesh and no new memory per frame. Runs without a browser.
 */
import * as THREE from 'three';
import type { Vec3 } from '../math.ts';
import { Sculpt, type Paint } from '../solid/sculpt.ts';
import type { CoatPlace } from './design.ts';
import type { Bone } from './pose.ts';

/** Rows of the coat picture. Every part of the body has its own, and `plain` is white for everything with a colour of its own. */
export const COAT_ROWS: [CoatPlace | 'plain', number][] = [['trunk', 256], ['neck', 128], ['head', 128], ['legF', 64], ['legH', 64], ['tail', 32], ['plain', 16]];
export const COAT_WIDE = 512;
export const COAT_TALL = COAT_ROWS.reduce((s, r) => s + r[1], 0);
const rowOf = (() => {
  const m = new Map<string, [number, number]>();
  let y = 0;
  for (const [name, h] of COAT_ROWS) {
    m.set(name, [(y + 1.5) / COAT_TALL, (h - 3) / COAT_TALL]);
    y += h;
  }
  return (name: string) => m.get(name)!;
})();

/** One ring: its middle, and how far it reaches to the left, up and down. */
export interface Hoop { c: Vec3; x: Vec3; u: Vec3; d?: Vec3; /** Place along the part for the coat, 0 to 1. */ t?: number }
export type LoftPaint = Paint & { coat?: CoatPlace };

const circles = new Map<number, [number[], number[]]>();
const circle = (n: number) => {
  let v = circles.get(n);
  if (!v) circles.set(n, (v = [Array.from({ length: n + 1 }, (_, i) => Math.sin((i / n) * 2 * Math.PI)), Array.from({ length: n + 1 }, (_, i) => -Math.cos((i / n) * 2 * Math.PI))]));
  return v;
};
const solids = new WeakMap<Sculpt, { pos: Float32Array; nor: Float32Array; col: Float32Array; ink: Float32Array; shine: Float32Array; idx: ArrayLike<number> }>();
const solidOf = (s: Sculpt) => {
  let v = solids.get(s);
  if (!v) {
    const g = s.build();
    const a = (k: string) => g.getAttribute(k).array as Float32Array;
    solids.set(s, (v = { pos: a('position'), nor: a('normal'), col: a('color'), ink: a('ink'), shine: a('shine'), idx: g.index!.array }));
  }
  return v;
};

export class Loft {
  /** Share of the full number of sides. */
  detail = 1;
  inkColor = '#20161a';
  pos = new Float32Array(0);
  nor = new Float32Array(0);
  /** Number of points written in this run. */
  count = 0;
  private col: number[] = [];
  private uv: number[] = [];
  private ink: number[] = [];
  private shine: number[] = [];
  private idx: number[] = [];
  private index: Uint32Array | null = null;
  /** Rings whose points share one normal, and seams whose two ends do. */
  private poles: [from: number, n: number][] = [];
  private seams: [number, number][] = [];
  private fixed: [from: number, to: number][] = [];
  private first = true;
  private tint = new THREE.Color();

  /** Start a run. */
  begin(): this {
    this.count = 0;
    return this;
  }
  private room(n: number): void {
    const need = (this.count + n) * 3;
    if (this.pos.length >= need) return;
    if (!this.first) throw new Error('An animal changed its number of points between two frames. Draw the same rings on every frame, shrink a part instead of leaving it out.');
    const size = Math.max(need, this.pos.length * 2, 6000);
    const [p, q] = [new Float32Array(size), new Float32Array(size)];
    p.set(this.pos);
    q.set(this.nor);
    this.pos = p;
    this.nor = q;
  }
  private put(i: number, x: number, y: number, z: number): void {
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
  }

  /** A closed skin over hoops. Both ends are filled and rounded a little by `round` metres. */
  tube(hoops: Hoop[], sides: number, paint: LoftPaint, round: [number, number] = [0, 0]): this {
    const n = Math.max(5, Math.round(sides * (sides > 8 ? this.detail : 1)));
    const [S, C] = circle(n);
    const rows = hoops.length + 2;
    const base = this.count;
    this.room(rows * (n + 1));
    const L = hoops.length;
    const endDir = (a: Hoop, b: Hoop): Vec3 => {
      const v: Vec3 = [a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]];
      const l = Math.hypot(...v) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    };
    const [d0, d1] = [endDir(hoops[0], hoops[1]), endDir(hoops[L - 1], hoops[L - 2])];
    let i = base;
    for (let r = 0; r < rows; r++) {
      const pole = r === 0 || r === rows - 1;
      const h = hoops[pole ? (r ? L - 1 : 0) : r - 1];
      const [cx, cy, cz] = pole ? [0, 1, 2].map((k) => h.c[k] + (r ? d1[k] * round[1] : d0[k] * round[0])) : h.c;
      const D = h.d ?? h.u;
      for (let k = 0; k <= n; k++, i++) {
        if (pole) this.put(i, cx, cy, cz);
        else {
          const up = C[k] > 0 ? h.u : D;
          this.put(i, cx + h.x[0] * S[k] + up[0] * C[k], cy + h.x[1] * S[k] + up[1] * C[k], cz + h.x[2] * S[k] + up[2] * C[k]);
        }
      }
    }
    this.count = i;
    if (this.first) {
      this.paint(rows * (n + 1), paint);
      const [v0, vh] = rowOf(paint.coat ?? 'plain');
      for (let r = 0; r < rows; r++) {
        const t = paint.coat ? hoops[r === 0 ? 0 : r === rows - 1 ? L - 1 : r - 1].t ?? clampShare((r - 1) / (L - 1)) : 0.5;
        for (let k = 0; k <= n; k++) this.uv.push((0.5 + Math.min(1, Math.max(0, t)) * (COAT_WIDE - 1)) / COAT_WIDE, v0 + vh * (paint.coat ? k / n : 0.5));
      }
      // The rings may run either way along the part: turn the skin right side out.
      const m = hoops[L >> 1];
      const flip = turns(m.x, m.u, [hoops[L - 1].c[0] - hoops[0].c[0], hoops[L - 1].c[1] - hoops[0].c[1], hoops[L - 1].c[2] - hoops[0].c[2]]) < 0;
      for (let r = 0; r < rows - 1; r++) for (let k = 0; k < n; k++) {
        const a = base + r * (n + 1) + k;
        const b = a + n + 1;
        if (r > 0) this.tri(a, a + 1, b, flip);
        if (r < rows - 2) this.tri(a + 1, b + 1, b, flip);
      }
      this.poles.push([base, n + 1], [base + (rows - 1) * (n + 1), n + 1]);
      for (let r = 1; r < rows - 1; r++) this.seams.push([base + r * (n + 1), base + r * (n + 1) + n]);
    }
    return this;
  }

  /** An egg in the frame of a bone. A size of 0 hides it. */
  ball(b: Bone, rx: number, ry: number, rz: number, paint: LoftPaint, sides = 8, rows = 5): this {
    const hoops: Hoop[] = [];
    for (let i = 0; i < rows; i++) {
      const a = -Math.cos((Math.PI * (i + 0.7)) / (rows + 0.4));
      const k = Math.sqrt(1 - a * a);
      hoops.push({ c: [b.at[0] + b.z[0] * rz * a, b.at[1] + b.z[1] * rz * a, b.at[2] + b.z[2] * rz * a], x: [b.x[0] * rx * k, b.x[1] * rx * k, b.x[2] * rx * k], u: [b.y[0] * ry * k, b.y[1] * ry * k, b.y[2] * ry * k] });
    }
    const end = rz * (1 - Math.cos((Math.PI * 0.7) / (rows + 0.4)));
    return this.tube(hoops, sides, paint, [end, end]);
  }

  /** A sheet of cloth or leather with a thickness: `at(u, v)` is a point on its outer face and `inn` the same place on the inner one. */
  sheet(at: (u: number, v: number) => Vec3, inn: (u: number, v: number) => Vec3, nu: number, nv: number, paint: LoftPaint): this {
    const base = this.count;
    const ring = 2 * (nu + 1);
    this.room((nv + 1) * (ring + 1) + 2 * (ring + 1));
    let i = base;
    // Rows go round: along the outer face, then back along the inner one. The first and last row are closed by a flat strip.
    const row = (v: number, shut: boolean) => {
      for (let k = 0; k <= ring; k++, i++) {
        const j = k % ring;
        const outer = j <= nu;
        const u = outer ? j / nu : (ring - 1 - j) / nu;
        let p = outer ? at(u, v) : inn(u, v);
        if (shut) {
          const q = outer ? inn(u, v) : at(u, v);
          p = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
        }
        this.put(i, p[0], p[1], p[2]);
      }
    };
    row(0, true);
    for (let r = 0; r <= nv; r++) row(r / nv, false);
    row(1, true);
    this.count = i;
    if (this.first) {
      const rows = nv + 3;
      this.paint(rows * (ring + 1), paint);
      const [v0, vh] = rowOf('plain');
      for (let k = 0; k < rows * (ring + 1); k++) this.uv.push(0.5, v0 + vh / 2);
      const [m, mu, mv, mi] = [at(0.5, 0.5), at(0.55, 0.5), at(0.5, 0.55), inn(0.5, 0.5)];
      const d = (q: Vec3): Vec3 => [q[0] - m[0], q[1] - m[1], q[2] - m[2]];
      const flip = turns(d(mu), d(mv), d(mi)) > 0;
      for (let r = 0; r < rows - 1; r++) for (let k = 0; k < ring; k++) {
        const a = base + r * (ring + 1) + k;
        const b = a + ring + 1;
        this.tri(a, a + 1, b, flip);
        this.tri(a + 1, b + 1, b, flip);
      }
      for (let r = 0; r < rows; r++) this.seams.push([base + r * (ring + 1), base + r * (ring + 1) + ring]);
    }
    return this;
  }

  /** A shape made with `Sculpt`, carried by a bone. */
  solid(s: Sculpt, b: Bone, size = 1): this {
    const m = solidOf(s);
    const n = m.pos.length / 3;
    const base = this.count;
    this.room(n);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [m.pos[i * 3] * size, m.pos[i * 3 + 1] * size, m.pos[i * 3 + 2] * size];
      const [a, c, d] = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]];
      const o = (base + i) * 3;
      for (let k = 0; k < 3; k++) {
        this.pos[o + k] = b.at[k] + b.x[k] * x + b.y[k] * y + b.z[k] * z;
        this.nor[o + k] = b.x[k] * a + b.y[k] * c + b.z[k] * d;
      }
    }
    this.count = base + n;
    if (this.first) {
      const [v0, vh] = rowOf('plain');
      for (let i = 0; i < n; i++) {
        this.col.push(m.col[i * 3], m.col[i * 3 + 1], m.col[i * 3 + 2]);
        this.ink.push(m.ink[i]);
        this.shine.push(m.shine[i]);
        this.uv.push(0.5, v0 + vh / 2);
      }
      for (let i = 0; i < m.idx.length; i++) this.idx.push(base + m.idx[i]);
      this.fixed.push([base, base + n]);
    }
    return this;
  }

  private tri(a: number, b: number, c: number, flip: boolean): void {
    if (flip) this.idx.push(a, c, b);
    else this.idx.push(a, b, c);
  }
  private paint(n: number, p: LoftPaint): void {
    this.tint.set(p.coat ? '#ffffff' : p.color === 'ink' ? this.inkColor : p.color);
    for (let i = 0; i < n; i++) {
      this.col.push(this.tint.r, this.tint.g, this.tint.b);
      this.ink.push(p.color === 'ink' ? 0 : p.ink ?? 1);
      this.shine.push(p.shine ?? 0);
    }
  }

  /** Finish a run: works out which way every point faces. */
  end(): this {
    if (this.first) {
      this.index = new Uint32Array(this.idx);
      this.first = false;
      this.pos = this.pos.slice(0, this.count * 3);
      this.nor = this.nor.slice(0, this.count * 3);
    } else if (this.count * 3 !== this.pos.length) throw new Error('An animal changed its number of points between two frames. Draw the same rings on every frame, shrink a part instead of leaving it out.');
    const { pos: p, nor: n } = this;
    const idx = this.index!;
    const kept = this.fixed.map(([a, b]) => n.slice(a * 3, b * 3));
    n.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3;
      const b = idx[i + 1] * 3;
      const c = idx[i + 2] * 3;
      const ux = p[b] - p[a];
      const uy = p[b + 1] - p[a + 1];
      const uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a];
      const vy = p[c + 1] - p[a + 1];
      const vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy;
      const y = uz * vx - ux * vz;
      const z = ux * vy - uy * vx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z;
      n[b] += x; n[b + 1] += y; n[b + 2] += z;
      n[c] += x; n[c + 1] += y; n[c + 2] += z;
    }
    for (const [a, b] of this.seams) for (let k = 0; k < 3; k++) n[a * 3 + k] = n[b * 3 + k] = n[a * 3 + k] + n[b * 3 + k];
    for (const [from, len] of this.poles) for (let k = 0; k < 3; k++) {
      let s = 0;
      for (let i = 0; i < len; i++) s += n[(from + i) * 3 + k];
      for (let i = 0; i < len; i++) n[(from + i) * 3 + k] = s;
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l;
      n[i + 1] /= l;
      n[i + 2] /= l;
    }
    this.fixed.forEach(([a], i) => n.set(kept[i], a * 3));
    return this;
  }

  /** The mesh for three.js. Its points are those of this loft: after another run, mark `position` and `normal` as changed. */
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('ink', new THREE.Float32BufferAttribute(this.ink, 1));
    g.setAttribute('shine', new THREE.Float32BufferAttribute(this.shine, 1));
    g.setIndex(new THREE.BufferAttribute(this.index!, 1));
    g.boundingSphere = new THREE.Sphere();
    return g;
  }
  get triangles(): number {
    return (this.index?.length ?? 0) / 3;
  }
}
const turns = (a: Vec3, b: Vec3, c: Vec3): number => (a[1] * b[2] - a[2] * b[1]) * c[0] + (a[2] * b[0] - a[0] * b[2]) * c[1] + (a[0] * b[1] - a[1] * b[0]) * c[2];
const clampShare = (x: number) => Math.min(1, Math.max(0, x));
