/** Held cloth and hats of the 3D style: real cloth with two sides and an outline, lit like the figure. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Pose } from '../actor';
import type { Art, Look } from '../draw';
import { norm, sub, type Vec3 } from '../math';
import { partSculpt, torsoFrame, wornParts } from '../shape';
import { buildGear } from '../solid/head';
import { normals } from '../solid/limbs';
import { solidMaterial, type SolidMaterial } from '../solid/materials';
import type { Held } from './held';
import { surfaces, type Surface } from './mesh';

/** Triangles with everything the materials need. */
class Mesh {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  ink: number[] = [];
  shine: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  get n(): number { return this.ink.length; }
  add(p: ArrayLike<number>, i: number, n: ArrayLike<number>, c: THREE.Color, ink: number, shine: number, u = 0, v = 0): void {
    this.pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    this.nor.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
    this.col.push(c.r, c.g, c.b);
    this.ink.push(ink);
    this.shine.push(shine);
    this.uv.push(u, v);
  }
  into(g: THREE.BufferGeometry): THREE.BufferGeometry {
    const put = (name: string, a: number[], size: number) => {
      const old = g.getAttribute(name) as THREE.BufferAttribute | undefined;
      if (old && old.array.length === a.length) { (old.array as Float32Array).set(a); old.needsUpdate = true; } else g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
    };
    if (g.getAttribute('position') && g.getAttribute('position').array.length !== this.pos.length) g.dispose();
    put('position', this.pos, 3);
    put('normal', this.nor, 3);
    put('color', this.col, 3);
    put('ink', this.ink, 1);
    put('shine', this.shine, 1);
    put('uv', this.uv, 2);
    if (g.index?.count !== this.idx.length) g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.pos[0], this.pos[1], this.pos[2]), 3);
    return g;
  }
}
const colors = new Map<string, THREE.Color>();
const colorOf = (c: string) => { let v = colors.get(c); if (!v) colors.set(c, (v = new THREE.Color(c))); return v; };
const WHITE = new THREE.Color('#ffffff');
const THICK = 0.006;

/** A sheet becomes a thin shell: the outer face goes to `out`, the inner face and the rim to `rest`. The outline needs both in one. */
function shell(s: Surface, shape: { out: Mesh; rest: Mesh; line: Mesh }, painted: boolean, shade: (v: number) => number): void {
  const n = s.pos.length / 3;
  const N = new Float32Array(n * 3);
  normals(s.pos as Float32Array, N, s.idx);
  // At its border the outline has to stand out sideways too.
  const side = new Float32Array(n * 3);
  for (let e = 0; e < s.edges.length; e += 4) if (s.edges[e + 3] < 0) {
    const [a, b, t] = [s.edges[e], s.edges[e + 1], s.edges[e + 2]];
    const c = [s.idx[t], s.idx[t + 1], s.idx[t + 2]].find((i) => i !== a && i !== b)!;
    const P = (i: number): Vec3 => [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]];
    const along = norm(sub(P(b), P(a)));
    const d = sub(P(a), P(c));
    const k = d[0] * along[0] + d[1] * along[1] + d[2] * along[2];
    const out = norm([d[0] - along[0] * k, d[1] - along[1] * k, d[2] - along[2] * k]);
    for (const i of [a, b]) for (let j = 0; j < 3; j++) side[i * 3 + j] += out[j];
  }
  const lining = colorOf(s.lining);
  const skin = colorOf(s.skins[0].color);
  const inner = new Float32Array(n * 3);
  const back = new Float32Array(n * 3);
  const edge = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = norm([side[i * 3], side[i * 3 + 1], side[i * 3 + 2]]);
    const M: Vec3 = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
    const [f, b] = d[0] || d[1] || d[2] ? [norm([M[0] + d[0], M[1] + d[1], M[2] + d[2]]), norm([d[0] - M[0], d[1] - M[1], d[2] - M[2]])] : [M, [-M[0], -M[1], -M[2]] as Vec3];
    for (let k = 0; k < 3; k++) { inner[i * 3 + k] = s.pos[i * 3 + k] - M[k] * THICK; back[i * 3 + k] = -M[k]; side[i * 3 + k] = f[k]; edge[i * 3 + k] = b[k]; }
  }
  const o0 = shape.out.n;
  const r0 = shape.rest.n;
  const l0 = shape.line.n;
  const tint = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const v = s.uv ? s.uv[i * 2 + 1] : 1;
    tint.copy(painted ? WHITE : skin).multiplyScalar(shade(v));
    shape.out.add(s.pos, i, N, tint, 1, 0, s.uv ? s.uv[i * 2] + 0.5 : 0, v);
  }
  for (let i = 0; i < n; i++) shape.rest.add(inner, i, back, lining, 1, 0);
  for (let i = 0; i < n; i++) shape.line.add(s.pos, i, side, WHITE, 1, 0);
  for (let i = 0; i < n; i++) shape.line.add(inner, i, edge, WHITE, 1, 0);
  for (let t = 0; t < s.idx.length; t += 3) {
    const [a, b, c] = [s.idx[t], s.idx[t + 1], s.idx[t + 2]];
    shape.out.idx.push(o0 + a, o0 + b, o0 + c);
    shape.rest.idx.push(r0 + a, r0 + c, r0 + b);
    shape.line.idx.push(l0 + a, l0 + b, l0 + c, l0 + n + a, l0 + n + c, l0 + n + b);
  }
  for (let e = 0; e < s.edges.length; e += 4) if (s.edges[e + 3] < 0) {
    const [a, b] = [s.edges[e], s.edges[e + 1]];
    shape.line.idx.push(l0 + b, l0 + a, l0 + n + a, l0 + b, l0 + n + a, l0 + n + b);
  }
}
/** Sleeves, scarves and sculpted details are closed shapes already. An empty sleeve is dark inside. */
function solid(s: Surface, shape: { rest: Mesh; line: Mesh }): void {
  const n = s.pos.length / 3;
  const N = new Float32Array(n * 3);
  normals(s.pos as Float32Array, N, s.idx);
  const of = new Uint8Array(n);
  for (let t = 0; t < s.skin.length; t++) for (let k = 0; k < 3; k++) of[s.idx[t * 3 + k]] = s.skin[t];
  for (const m of [shape.rest, shape.line]) {
    const at = m.n;
    for (let i = 0; i < n; i++) { const k = s.skins[of[i]]; m.add(s.pos, i, N, colorOf(k.color), k.ink, k.shine); }
    for (const i of s.idx) m.idx.push(at + i);
  }
  if (s.kind !== 'tube') return;
  // Both ends are closed a little way inside, in the colour of the lining.
  const ring = 12;
  const last = n / ring - 1;
  for (const [r, q] of [[0, 1], [last, last - 1]]) {
    const at = shape.rest.n;
    const c: Vec3 = [0, 0, 0];
    const p = new Float32Array(ring * 3);
    for (let i = 0; i < ring; i++) for (let k = 0; k < 3; k++) { p[i * 3 + k] = s.pos[(r * ring + i) * 3 + k] * 0.86 + s.pos[(q * ring + i) * 3 + k] * 0.14; c[k] += p[i * 3 + k] / ring; }
    const mid = new Float32Array(c);
    const out = norm([0, 1, 2].map((k) => { let v = 0; for (let i = 0; i < ring; i++) v += s.pos[(r * ring + i) * 3 + k] - s.pos[(q * ring + i) * 3 + k]; return v; }) as Vec3);
    const dir = Float32Array.from({ length: ring * 3 }, (_, i) => out[i % 3]);
    for (let i = 0; i < ring; i++) shape.rest.add(p, i, dir, colorOf(s.lining), 0, 0);
    shape.rest.add(mid, 0, dir, colorOf(s.lining), 0, 0);
    for (let i = 0; i < ring; i++) { const j = (i + 1) % ring; if (r) shape.rest.idx.push(at + i, at + ring, at + j); else shape.rest.idx.push(at + i, at + j, at + ring); }
  }
}

const maps = new WeakMap<Held, THREE.CanvasTexture>();
function mapOf(h: Held, art: Art): THREE.CanvasTexture {
  let t = maps.get(h);
  if (t) return t;
  const c = document.createElement('canvas');
  [c.width, c.height] = [1024, 640];
  h.paint(c.getContext('2d')!, art);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  maps.set(h, t);
  return t;
}
/** Darker under the chin, as on every worn shirt. */
const under = (h: number) => { const v = 1 - h; return v < 0.12 ? 0.5 - (0.2 * v) / 0.12 : v < 0.3 ? 0.3 * (1 - (v - 0.12) / 0.18) : v > 0.8 ? (0.16 * (v - 0.8)) / 0.2 : 0; };

interface Props { held: Held; pose: Pose; look: Look; art: Art; line: THREE.Material; setup: (m: SolidMaterial) => void; shadow: boolean; /** Where the drawn head looks. */ headYaw: number }
export const HeldSolid: React.FC<Props> = (p) => (p.held.kind === 'hat' ? <SolidHat {...p} /> : <SolidCloth {...p} />);

const SolidCloth: React.FC<Props> = ({ held: h, pose, art, line, setup, shadow }) => {
  const painted = h.kind === 'clothes';
  const own = useMemo(() => ({
    outer: solidMaterial({ shine: true, vertexColors: true, map: painted ? mapOf(h, art) : undefined, gloss: 0.05, rim: 0.05 }),
    rest: solidMaterial({ shine: true, vertexColors: true, gloss: 0.06, rim: 0.05 }),
    g: [new THREE.BufferGeometry(), new THREE.BufferGeometry(), new THREE.BufferGeometry()],
  }), [h]);
  useEffect(() => () => { own.outer.material.dispose(); own.rest.material.dispose(); for (const g of own.g) g.dispose(); }, [own]);
  own.outer.material.alphaTest = painted ? 0.5 : 0;
  setup(own.outer);
  setup(own.rest);
  const shape = { out: new Mesh(), rest: new Mesh(), line: new Mesh() };
  const on = h.at(pose.frame, '3d').worn;
  const shade = (v: number) => 1 - (painted ? under(v) * on * (art.shading ?? 1) : 0);
  for (const s of surfaces(h, pose.frame, '3d', torsoFrame(pose).z)) if (s.kind === 'sheet') shell(s, shape, painted, shade); else solid(s, shape);
  const [a, b, c] = [shape.out.into(own.g[0]), shape.rest.into(own.g[1]), shape.line.into(own.g[2])];
  return (
    <>
      {shape.out.n > 0 && <mesh geometry={a} material={own.outer.material} castShadow={shadow} receiveShadow />}
      <mesh geometry={b} material={own.rest.material} castShadow={shadow} receiveShadow />
      {(art.ink ?? 1) > 0 && <mesh geometry={c} material={line} />}
    </>
  );
};

const SolidHat: React.FC<Props> = ({ held: h, pose, look, art, line, setup, shadow, headYaw }) => {
  const b = pose.build;
  const own = useMemo(() => {
    const with0 = h.dressOf(look, pose.frame, true);
    const part = wornParts(with0, b).find((w) => w.name === h.name);
    // A built-in hat comes out of the same workshop as the rest of the head.
    const g = part ? partSculpt(part, b)?.build() : buildGear({ hair: { style: 'none', color: '#000000' }, hat: with0.hat, outfit: with0.outfit }, b, art);
    return { g: g ?? new THREE.BufferGeometry(), m: solidMaterial({ shine: true, vertexColors: true, gloss: 0.1, rim: 0.05 }) };
  }, [h]);
  useEffect(() => () => { own.g.dispose(); own.m.material.dispose(); }, [own]);
  setup(own.m);
  const at = h.hatAt(pose.frame, pose);
  return (
    <group position={at.at} rotation={new THREE.Euler(pose.headPitch * at.on + at.turn[0], headYaw, pose.headRoll * at.on + at.turn[2], 'YXZ')}>
      <mesh geometry={own.g} material={own.m.material} castShadow={shadow} receiveShadow />
      {(art.ink ?? 1) > 0 && <mesh geometry={own.g} material={line} />}
    </group>
  );
};
