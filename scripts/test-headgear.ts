/** Whatever covers a part of the head hides the face there: every hat, helmet, hood, mask, visor and hair, in both styles, turned in steps of 15 degrees. node scripts/test-headgear.ts */
import fs from 'node:fs';
import * as THREE from 'three';
import type { Vec3 } from '../src/engine/math.ts';

let failed = 0; const check = (name: string, ok: boolean, more: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more === '' ? '' : `: ${more}`}`); };
const dir = 'build/test-headgear'; fs.mkdirSync(dir, { recursive: true });
await (await import('esbuild')).build({ stdin: { contents: ["export * from './src/engine/index';", "export { buildGear, buildSkull } from './src/engine/solid/head';", "export { partSculpt, wornParts, boxy, skull as onSkull } from './src/engine/shape';", "export { cameraView, drawCharacter, poseArea, faceSpots } from './src/engine/draw';", "export { wearNames } from './src/engine/design';", "export { defineEyes, customNames, custom } from './src/engine/custom';"].join('\n'), resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', packages: 'external', outfile: `${dir}/m.mjs`, logLevel: 'error' });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A: any = await import(new URL(`../${dir}/m.mjs`, import.meta.url).href);

const b = { ...A.DEFAULT_BUILD, ...A.BUILDS.normal }; const R = b.head;
type Tri = Float32Array; const tris = (g: { pos: ArrayLike<number>; idx: ArrayLike<number> }): Tri => Float32Array.from({ length: g.idx.length * 3 }, (_, i) => g.pos[g.idx[Math.floor(i / 3)] * 3 + (i % 3)]);
const ofGeometry = (g: THREE.BufferGeometry | null): Tri => (g ? tris({ pos: g.getAttribute('position').array, idx: g.index!.array }) : new Float32Array());
/** Along a line from `p`: where it meets the surface, in head radii. */
function hits(t: Tri, p: Vec3, d: Vec3): number[] {
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 9) {
    const [ax, ay, az] = [t[i], t[i + 1], t[i + 2]]; const [ux, uy, uz, vx, vy, vz] = [t[i + 3] - ax, t[i + 4] - ay, t[i + 5] - az, t[i + 6] - ax, t[i + 7] - ay, t[i + 8] - az];
    const [hx, hy, hz] = [d[1] * vz - d[2] * vy, d[2] * vx - d[0] * vz, d[0] * vy - d[1] * vx]; const det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-14) continue;
    const [sx, sy, sz] = [p[0] - ax, p[1] - ay, p[2] - az]; const u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
    const [qx, qy, qz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux]; const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue; out.push((vx * qx + vy * qy + vz * qz) / det / R);
  }
  return out;
}
/** The places of eyes, brows and mouth on the skull. */
const spots = A.faceSpots({}); const FACE: Record<string, Vec3[]> = { eye: [], brow: [], mouth: [] };
for (const s of [-1, 1]) { for (const [x, y] of [[0, 0], [0.09, 0], [-0.09, 0], [0, 0.11], [0, -0.11]]) FACE.eye.push(A.onSkull(s * spots.eye + x, spots.eyeUp + y, R)); for (const x of [-0.12, 0, 0.12]) FACE.brow.push(A.onSkull(s * spots.eye + x, spots.eyeUp + 0.3, R)); }
for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) FACE.mouth.push(A.onSkull(x, spots.mouth, R));
const DIRS = Array.from({ length: 24 }, (_, i): Vec3 => { const a = (i * 15 * Math.PI) / 180; return [Math.sin(a) * 0.98, 0.2, Math.cos(a) * 0.98]; });

const heads: [string, object][] = [...new Set<string>(A.wearNames())].map((n): [string, object] => [n, { wear: [{ style: n }] }]); heads.push(['headset', { headset: true }], ...['long', 'curly', 'bun', 'ponytail', 'spiky'].map((h): [string, object] => [`hair ${h}`, { hair: { style: h, color: '#7a4a2a' } }]));
const plain = A.character({ build: 'normal', hair: { style: 'bald', color: '#333333' } });
let [covered, looked, solids] = [0, 0, 0]; const through: string[] = []; const names: string[] = [];
for (const [name, more] of heads) {
  const look = A.character({ build: 'normal', ...('hair' in more ? {} : { hair: { style: 'bald', color: '#333333' } }), ...more }); const parts = A.wornParts(look, b).filter((w: { on: string }) => w.on === 'head');
  if (!parts.length && !A.HATS.includes(name) && !('headset' in more) && !('hair' in more)) continue;
  const list: Tri[] = [ofGeometry(A.buildGear(look, b))]; for (const w of parts) { const s = A.partSculpt(w, b); if (s) list.push(tris(s.mesh())); } const n = list.reduce((k, t) => k + t.length, 0); if (!n) continue;
  const all = new Float32Array(n); let at = 0; for (const t of list) { all.set(t, at); at += t.length; } solids++; const seen = new Map<string, number>();
  for (const [part, points] of Object.entries(FACE)) for (const p of points) {
    // Square to the skin: the gear must lie over it, not just under it.
    const out: Vec3 = [p[0] / R, p[1] / R, p[2] / R]; const own = hits(all, p, out).filter((t) => t > -0.12 && t < 0.6); if (own.length && !own.some((t) => t > 0.002)) seen.set(part, Math.min(seen.get(part) ?? 0, Math.max(...own)));
    for (const d of DIRS) { if (out[0] * d[0] + out[1] * d[1] + out[2] * d[2] < 0.05) continue; looked++; if (hits(all, p, d).some((t) => t > 0.002)) covered++; }
  }
  if (seen.size) through.push(`${name}: ${[...seen].map(([k, v]) => `${k} ${(-v * R * 1000).toFixed(0)} mm`).join(', ')}`); names.push(name);
}
check(`solid: ${solids} kinds of head gear and hair lie over the face where they cover it, never just under the skin`, !through.length && solids > 25, through.join('; ') || `${covered} of ${looked} looks at eyes, brows and mouth are covered`);

// ---- flat: the face is painted first, everything that covers it afterwards
const log: string[] = []; A.defineEyes('noted', () => { log.push('EYE'); });
const paint = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k === 'canvas' ? { width: 600, height: 900 } : k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : /^create|^getTransform/.test(k) ? () => ({ addColorStop: () => {}, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) : (...a: unknown[]) => { if (['fill', 'stroke', 'fillRect', 'drawImage'].includes(k)) log.push(k); void a; }), set: (o, k: string, v) => { o[k] = v; return true; } });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => paint }) };
/** Strokes of the brush before and after the eyes. */
const order = (look: { face?: object }, facing: number): [number, number] | null => { const a = new A.Actor({ look: { ...look, face: { ...look.face, eyes: 'noted' } }, at: [0, 0], facing, style: '2d' }); const pose = a.pose(10); const view = A.cameraView(pose.root, [0, 1.3, 5]); log.length = 0; A.drawCharacter(paint, pose, a.look, view, A.poseArea(pose, view, a.look), {}); const i = log.lastIndexOf('EYE'); return i < 0 ? null : [i, log.length - i]; };
const late: string[] = []; let turned = 0;
for (const [name, more] of heads) for (let i = 0; i < 24; i++) {
  const look = A.character({ build: 'normal', hair: { style: 'bald', color: '#333333' }, ...more }); if (!A.wornParts(look, b).some((w: { on: string }) => w.on === 'head') && !A.HATS.includes(name) && !('headset' in more) && !('hair' in more)) break;
  const f = (i * 15 * Math.PI) / 180; const [q, p] = [order(look, f), order(plain, f)]; if (!q || !p) continue; turned++; const more2 = q[0] + q[1] - p[0] - p[1]; if (more2 > 0 && q[1] <= p[1] && Math.abs(Math.sin(f / 2)) < 0.6) late.push(`${name} ${i * 15}°`);
}
check('flat: whatever covers the face is painted after it', !late.length && turned > 300, late.slice(0, 8).join(', ') || `${turned} heads`);
if (failed) { console.log(`${failed} failed`); process.exit(1); } process.exit(0);
