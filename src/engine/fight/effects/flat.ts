/** Flat drawn shapes that face the camera, all in one mesh: stars, streaks, puffs, flames. Drawn in the order they are added. */
import * as THREE from 'three';
import { add, clamp, cross3, dot, len, mul, norm, sub, type Vec3 } from './vec.ts';

export class Flat {
  private pos: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private cam: Vec3 = [0, 0, 5];
  /** To the right and up on the screen. */
  R: Vec3 = [1, 0, 0];
  U: Vec3 = [0, 1, 0];
  /** Metres by which everything comes toward the viewer, without moving on the screen. */
  private pull = 0;
  private tint = new THREE.Color('#ffffff');
  private colors = new Map<string, THREE.Color>();

  begin(camera: Vec3, look: Vec3, pull: number, tint = '#ffffff'): this {
    this.pos.length = this.col.length = this.idx.length = 0;
    this.cam = camera;
    const f = norm(sub(look, camera));
    this.R = norm(cross3(f, [0, 1, 0]));
    this.U = cross3(this.R, f);
    this.pull = pull;
    this.tint.set(tint);
    this.colors.clear();
    return this;
  }
  get empty(): boolean { return !this.idx.length; }
  private color(c: string): THREE.Color { let v = this.colors.get(c); if (!v) this.colors.set(c, (v = new THREE.Color(c).multiply(this.tint))); return v; }
  private vertex(p: Vec3, c: string, a: number): number {
    const d = sub(p, this.cam);
    const k = Math.max(0.1, 1 - this.pull / Math.max(0.5, len(d)));
    const v = this.color(c);
    this.pos.push(this.cam[0] + d[0] * k, this.cam[1] + d[1] * k, this.cam[2] + d[2] * k);
    this.col.push(v.r, v.g, v.b, a);
    return this.pos.length / 3 - 1;
  }
  /** A point beside `at` on the screen. */
  off(at: Vec3, x: number, y: number): Vec3 { return add(at, add(mul(this.R, x), mul(this.U, y))); }
  /** A filled shape round its middle, as screen points in metres. */
  shape(at: Vec3, pts: [number, number][], color: string, alpha = 1, edge = alpha): this {
    const c = this.vertex(at, color, alpha);
    const ring = pts.map(([x, y]) => this.vertex(this.off(at, x, y), color, edge));
    ring.forEach((v, i) => this.idx.push(c, v, ring[(i + 1) % ring.length]));
    return this;
  }
  disc(at: Vec3, r: number, color: string, alpha = 1, edge = alpha, n = 18): this { return this.shape(at, Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]), color, alpha, edge); }
  /** A star with `n` points of uneven length. */
  star(at: Vec3, r: number, inner: number, n: number, turn: number, color: string, uneven: (i: number) => number = () => 1): this {
    return this.shape(at, Array.from({ length: n * 2 }, (_, i) => { const a = turn + (i / (n * 2)) * Math.PI * 2; const q = i % 2 ? inner * r : r * uneven(i / 2); return [Math.cos(a) * q, Math.sin(a) * q]; }), color);
  }
  /** A streak from a to b, thin at both ends or only at the first. */
  streak(a: Vec3, b: Vec3, w: number, color: string, alpha = 1, blunt = 0): this {
    const d = sub(b, a);
    let side: Vec3 = add(mul(this.U, dot(d, this.R)), mul(this.R, -dot(d, this.U)));
    side = len(side) < 1e-6 ? this.U : norm(side);
    const m = add(a, mul(d, 0.7));
    const [p, q, r, s, t] = [this.vertex(a, color, alpha), this.vertex(add(m, mul(side, w)), color, alpha), this.vertex(add(b, mul(side, w * blunt)), color, alpha), this.vertex(add(b, mul(side, -w * blunt)), color, alpha), this.vertex(add(m, mul(side, -w)), color, alpha)];
    this.idx.push(p, q, t, q, r, t, r, s, t);
    return this;
  }
  /** A band between two lines, with its own alpha at every place. */
  ribbon(a: Vec3[], b: Vec3[], color: string, alpha: (i: number) => number, edge = alpha): this {
    const v = a.map((p, i) => [this.vertex(p, color, clamp(alpha(i), 0, 1)), this.vertex(b[i], color, clamp(edge(i), 0, 1))]);
    for (let i = 1; i < v.length; i++) this.idx.push(v[i - 1][0], v[i - 1][1], v[i][0], v[i - 1][1], v[i][1], v[i][0]);
    return this;
  }
  /** Writes everything into a geometry, which grows when it has to. */
  into(g: THREE.BufferGeometry): THREE.BufferGeometry {
    const n = this.pos.length / 3;
    const had = g.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!had || had.count < n || !g.index || g.index.count < this.idx.length) {
      const room = Math.max(256, Math.ceil(n * 1.5));
      g.dispose();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(Math.max(768, Math.ceil(this.idx.length * 1.5))), 1).setUsage(THREE.DynamicDrawUsage));
    }
    const [p, c, i] = [g.getAttribute('position') as THREE.BufferAttribute, g.getAttribute('color') as THREE.BufferAttribute, g.index!];
    (p.array as Float32Array).set(this.pos);
    (c.array as Float32Array).set(this.col);
    (i.array as Uint32Array).set(this.idx);
    p.needsUpdate = c.needsUpdate = i.needsUpdate = true;
    g.setDrawRange(0, this.idx.length);
    return g;
  }
}
