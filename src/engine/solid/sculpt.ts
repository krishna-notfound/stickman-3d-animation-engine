/**
 * Sculpting helpers: build smooth, closed cartoon shapes and merge them into one mesh.
 * Every vertex has a colour and an `ink` value, which scales its outline (0 is no outline).
 */
import * as THREE from 'three';
import type { Trail } from '../held/saddle.ts';
import { add, clamp, dot, mul, norm, sub, type Vec3 } from '../math.ts';

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const smooth = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Lighter (positive) or darker (negative) version of a hex colour. */
export const tone = (hex: string, f: number): string => {
  const v = parseInt(hex.slice(1), 16);
  const c = [v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(clamp(f < 0 ? x * (1 + f) : x + (255 - x) * f, 0, 255)));
  return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
};

/** `ink` scales the outline of a piece: 1 normal, 0 none. */
export type Paint = { color: string; ink?: number; /** 0 is cloth, 0.5 leather, 1 polished metal. */ shine?: number };
/** Paint for lines drawn on a surface. They take the character's own ink colour, and vanish with it. */
export const LINE_PAINT: Paint = { color: 'ink', ink: 0 };
type P2 = [number, number];

export class Sculpt {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private ink: number[] = [];
  private shine: number[] = [];
  /** Scales the number of segments in every shape. */
  detail = 1;
  /** True while the shape is made for the 2D figure. */
  sketch = false;
  /** Set while adding cloth that hangs below the waist: it follows the legs instead of the torso. */
  hang = false;
  /** Set while adding a cape or the end of a scarf: how it falls and blows on a rider. On everybody else it changes nothing. */
  trail?: Trail;
  /** Pieces whose middle fails this test are left out. */
  keep?: (middle: Vec3) => boolean;
  private idx: number[] = [];
  private pieces: { from: number; to: number; color: string; ink: number; shine: number; hang?: boolean; trail?: Trail; v0: number; v1: number }[] = [];
  private scale: number;
  private warp?: (p: Vec3) => Vec3;
  /** Outline settings of the character this is for. */
  inkColor = '#20161a';
  inkScale = 1;
  /** Shapes are written in units of `scale` metres. `warp` bends every point, to follow an unusual head. */
  constructor(scale = 1, warp?: (p: Vec3) => Vec3, ink?: { ink?: number; inkColor?: string }) {
    this.scale = scale;
    this.warp = warp;
    this.inkScale = ink?.ink ?? 1;
    this.inkColor = ink?.inkColor ?? this.inkColor;
  }
  get empty(): boolean {
    return this.idx.length === 0;
  }

  /** Add one closed piece. Normals are smoothed inside the piece, and it is turned the right way out. */
  piece(points: Vec3[], tris: number[], paint: Paint): this {
    if (paint.color === 'ink') {
      if (this.inkScale <= 0) return this;
      paint = { ...paint, color: this.inkColor };
    }
    const verts = this.warp ? points.map(this.warp) : points;
    if (this.keep && !this.keep(mul(verts.reduce((s, p) => add(s, p), [0, 0, 0] as Vec3), 1 / verts.length))) return this;
    this.pieces.push({ from: this.idx.length, to: this.idx.length + tris.length, color: paint.color, ink: paint.ink ?? 1, shine: paint.shine ?? 0, hang: this.hang, trail: this.trail, v0: this.pos.length / 3, v1: this.pos.length / 3 + verts.length });
    let volume = 0;
    for (let i = 0; i < tris.length; i += 3) volume += dot(verts[tris[i]], cross(verts[tris[i + 1]], verts[tris[i + 2]]));
    const n: Vec3[] = verts.map(() => [0, 0, 0]);
    // Points that sit in the same place (poles, seams) must share one normal, or the outline splits there.
    const key = (v: Vec3) => `${Math.round(v[0] * 1e4)},${Math.round(v[1] * 1e4)},${Math.round(v[2] * 1e4)}`;
    const first = new Map<string, number>();
    const owner = verts.map((v, i) => {
      const k = key(v);
      if (!first.has(k)) first.set(k, i);
      return first.get(k)!;
    });
    const base = this.pos.length / 3;
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = volume < 0 ? [tris[i], tris[i + 2], tris[i + 1]] : [tris[i], tris[i + 1], tris[i + 2]];
      const f = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a]));
      for (const v of [a, b, c]) n[owner[v]] = add(n[owner[v]], f);
      this.idx.push(base + a, base + b, base + c);
    }
    const c = new THREE.Color(paint.color);
    verts.forEach((v, i) => {
      const m = norm(n[owner[i]]);
      this.pos.push(v[0] * this.scale, v[1] * this.scale, v[2] * this.scale);
      this.nor.push(m[0], m[1], m[2]);
      this.col.push(c.r, c.g, c.b);
      this.ink.push(paint.ink ?? 1);
      this.shine.push(paint.shine ?? 0);
    });
    return this;
  }

  /** A closed skin from rings of points, each ring going all the way round. Ends are filled. */
  rings(rings: Vec3[][], paint: Paint, loop = false): this {
    const n = rings[0].length;
    const verts = rings.flat();
    const tris: number[] = [];
    const last = loop ? rings.length : rings.length - 1;
    for (let r = 0; r < last; r++) {
      const q = (r + 1) % rings.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        tris.push(r * n + i, r * n + j, q * n + i, r * n + j, q * n + j, q * n + i);
      }
    }
    if (!loop) {
      for (const r of [0, rings.length - 1]) {
        const mid = verts.length;
        verts.push(mul(rings[r].reduce((s, p) => add(s, p), [0, 0, 0] as Vec3), 1 / n));
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          if (r === 0) tris.push(mid, r * n + j, r * n + i);
          else tris.push(mid, r * n + i, r * n + j);
        }
      }
    }
    return this.piece(verts, tris, paint);
  }

  /** Spin a profile of [radius, height] points around the vertical axis. `warp` can bend the result. */
  lathe(profile: P2[], paint: Paint, o: { sides?: number; warp?: (p: Vec3, az: number) => Vec3; loop?: boolean } = {}): this {
    const n = Math.max(8, Math.round((o.sides ?? 40) * this.detail));
    const ring = ([r, y]: P2): Vec3[] => Array.from({ length: n }, (_, i) => {
      const az = (i / n) * Math.PI * 2;
      const p: Vec3 = [Math.sin(az) * r, y, Math.cos(az) * r];
      return o.warp ? o.warp(p, az) : p;
    });
    return this.rings(profile.map(ring), paint, o.loop);
  }

  /** Round tube through points. Ends are rounded unless it is a loop. */
  tube(path: Vec3[], radius: number | ((t: number) => number), paint: Paint, o: { sides?: number; loop?: boolean; flat?: number; up?: Vec3 } = {}): this {
    const n = Math.max(6, Math.round((o.sides ?? 10) * this.detail));
    const R = typeof radius === 'number' ? () => radius : radius;
    const L = path.length;
    let side: Vec3 | null = null;
    const rings: Vec3[][] = [];
    const ring = (c: Vec3, r: number, dir: Vec3) => {
      let s: Vec3 = o.up ? cross(o.up, dir) : side ? sub(side, mul(dir, dot(side, dir))) : cross(Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], dir);
      s = norm(s);
      side = s;
      const u = cross(dir, s);
      return Array.from({ length: n }, (_, i): Vec3 => {
        const a = (i / n) * Math.PI * 2;
        return add(c, add(mul(s, Math.cos(a) * r), mul(u, Math.sin(a) * r * (o.flat ?? 1))));
      });
    };
    const dirAt = (i: number): Vec3 => norm(o.loop ? sub(path[(i + 1) % L], path[(i - 1 + L) % L]) : sub(path[Math.min(L - 1, i + 1)], path[Math.max(0, i - 1)]));
    const cap = (c: Vec3, r: number, dir: Vec3, end: boolean) => {
      const steps = end ? [0.5, 0.85, 0.98] : [0.98, 0.85, 0.5];
      for (const k of steps) rings.push(ring(add(c, mul(dir, (end ? 1 : -1) * r * k)), r * Math.sqrt(1 - k * k), dir));
    };
    if (!o.loop) cap(path[0], R(0), dirAt(0), false);
    path.forEach((p, i) => rings.push(ring(p, R(i / (L - 1)), dirAt(i))));
    if (!o.loop) cap(path[L - 1], R(1), dirAt(L - 1), true);
    return this.rings(rings, paint, o.loop);
  }

  /** Ball, egg, or rounded box when `square` is above 0. `yaw` turns it to face outward. */
  ball(at: Vec3, r: number | Vec3, paint: Paint, o: { square?: number; yaw?: number; pitch?: number; roll?: number; detail?: number } = {}): this {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    const e = 1 - (o.square ?? 0);
    const pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
    const n = Math.max(7, Math.round((o.detail ?? 16) * this.detail));
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ'));
    const v = new THREE.Vector3();
    const rows = Math.max(6, Math.round(n * 0.65));
    const rings: Vec3[][] = [];
    for (let j = 1; j < rows; j++) {
      const b = -Math.PI / 2 + (Math.PI * j) / rows;
      rings.push(Array.from({ length: n }, (_, i): Vec3 => {
        const a = ((i + 0.5) / n) * Math.PI * 2;
        v.set(rx * pw(Math.cos(b)) * pw(Math.sin(a)), ry * pw(Math.sin(b)), rz * pw(Math.cos(b)) * pw(Math.cos(a))).applyMatrix4(m);
        return [at[0] + v.x, at[1] + v.y, at[2] + v.z];
      }));
    }
    const top = v.set(0, ry, 0).applyMatrix4(m).toArray() as Vec3;
    rings.unshift(rings[0].map(() => sub(at, top)));
    rings.push(rings[0].map(() => add(at, top)));
    return this.rings(rings, paint);
  }

  /** A thick patch: `out` is its outer face and `inn` its inner face, for u and v from 0 to 1. */
  slab(out: (u: number, v: number) => Vec3, inn: (u: number, v: number) => Vec3, paint: Paint, nu = 16, nv = 6): this {
    nu = Math.max(3, Math.round(nu * this.detail));
    nv = Math.max(2, Math.round(nv * this.detail));
    const verts: Vec3[] = [];
    const tris: number[] = [];
    const at = (face: number, i: number, j: number) => face * (nu + 1) * (nv + 1) + j * (nu + 1) + i;
    for (const fn of [out, inn]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) verts.push(fn(i / nu, j / nv));
    const quad = (a: number, b: number, c: number, d: number) => tris.push(a, b, c, a, c, d);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      quad(at(0, i, j), at(0, i + 1, j), at(0, i + 1, j + 1), at(0, i, j + 1));
      quad(at(1, i, j), at(1, i, j + 1), at(1, i + 1, j + 1), at(1, i + 1, j));
    }
    for (let i = 0; i < nu; i++) {
      quad(at(1, i, 0), at(1, i + 1, 0), at(0, i + 1, 0), at(0, i, 0));
      quad(at(0, i, nv), at(0, i + 1, nv), at(1, i + 1, nv), at(1, i, nv));
    }
    for (let j = 0; j < nv; j++) {
      quad(at(0, 0, j), at(0, 0, j + 1), at(1, 0, j + 1), at(1, 0, j));
      quad(at(1, nu, j), at(1, nu, j + 1), at(0, nu, j + 1), at(0, nu, j));
    }
    return this.piece(verts, tris, paint);
  }

  private flat: { pos: Float32Array; idx: Uint32Array; pieces: { from: number; to: number; color: string; ink: number; shine: number; hang?: boolean; trail?: Trail; v0: number; v1: number }[]; edges: Int32Array[] } | null = null;
  /** The raw shape in metres, for drawing it as 2D ink. */
  mesh() {
    return (this.flat ??= { pos: new Float32Array(this.pos), idx: new Uint32Array(this.idx), pieces: this.pieces, edges: this.pieces.map((p) => this.edgesOf(p)) });
  }
  /** Each edge of a piece with the two triangles it joins, as [from, to, triangle, triangle]. Outlines run where only one of them faces us. */
  private edgesOf(p: { from: number; to: number; v0: number; v1: number }): Int32Array {
    const same = new Map<string, number>();
    const id = Array.from({ length: p.v1 - p.v0 }, (_, k) => {
      const i = (p.v0 + k) * 3;
      const key = `${Math.round(this.pos[i] * 2e4)},${Math.round(this.pos[i + 1] * 2e4)},${Math.round(this.pos[i + 2] * 2e4)}`;
      if (!same.has(key)) same.set(key, p.v0 + k);
      return same.get(key)!;
    });
    const seen = new Map<number, number>();
    const out: number[] = [];
    for (let i = p.from; i < p.to; i += 3) {
      const t = [id[this.idx[i] - p.v0], id[this.idx[i + 1] - p.v0], id[this.idx[i + 2] - p.v0]];
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
      for (let k = 0; k < 3; k++) {
        const [a, b] = [Math.min(t[k], t[(k + 1) % 3]), Math.max(t[k], t[(k + 1) % 3])];
        const key = a * 1e6 + b;
        const at = seen.get(key);
        if (at === undefined) {
          seen.set(key, out.length);
          out.push(a, b, i, -1);
        } else out[at + 3] = i;
      }
    }
    return new Int32Array(out);
  }

  private rounds: boolean[] | null = null;
  /** Which pieces go all the way round the wearer, such as a brim, a belt or a poncho. */
  get round(): boolean[] {
    return (this.rounds ??= this.pieces.map((p) => {
      const [x, z] = [[Infinity, -Infinity], [Infinity, -Infinity]];
      for (let i = p.v0; i < p.v1; i++) for (const [m, k] of [[x, 0], [z, 2]] as const) { m[0] = Math.min(m[0], this.pos[i * 3 + k]); m[1] = Math.max(m[1], this.pos[i * 3 + k]); }
      return [x, z].every(([a, b]) => a < 0 && b > 0 && Math.min(-a, b) > 0.45 * Math.max(-a, b));
    }));
  }

  private size: { low: number; high: number; wide: number; skirt: number } | null = null;
  /** Has it loose pieces that blow back on a rider? */
  get trails(): boolean {
    return this.pieces.some((p) => p.trail);
  }
  get hangs(): boolean {
    return this.pieces.some((p) => p.hang);
  }
  /** Size in metres, for fitting the 2D card: height range, and how far it sticks out sideways. Hanging cloth is measured apart. */
  extent(): { low: number; high: number; wide: number; skirt: number } {
    if (this.size) return this.size;
    const e = { low: Infinity, high: -Infinity, wide: 0, skirt: 0 };
    for (const p of this.pieces) for (let i = p.v0; i < p.v1; i++) {
      const [x, y, z] = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
      if (p.hang && y < 0) e.skirt = Math.max(e.skirt, Math.hypot(x, z));
      else {
        e.low = Math.min(e.low, y);
        e.high = Math.max(e.high, y);
        e.wide = Math.max(e.wide, Math.hypot(x, z));
      }
    }
    if (e.low > e.high) e.low = e.high = 0;
    return (this.size = e);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('ink', new THREE.Float32BufferAttribute(this.ink, 1));
    g.setAttribute('shine', new THREE.Float32BufferAttribute(this.shine, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** Points along a curve. */
export const curve = (n: number, fn: (t: number) => Vec3): Vec3[] => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
/** Evenly spread directions on a sphere. */
export const spread = (n: number): Vec3[] => Array.from({ length: n }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / n;
  const a = i * 2.399963;
  const r = Math.sqrt(1 - y * y);
  return [Math.sin(a) * r, y, Math.cos(a) * r];
});
