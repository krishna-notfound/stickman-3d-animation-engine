/**
 * Quick strips of a movement, drawn without a browser: 60 pictures in about a second. Plain figures, for judging poses, timing
 * and contact while working on a fight. `strip(file, actors, frames, { view })`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Actor, Pose } from '../src/engine/actor.ts';
import { add, lerp3, mul, type Vec3 } from '../src/engine/math.ts';
import { headFrame, sideOfHead } from '../src/engine/rest.ts';
import { torsoFrame } from '../src/engine/shape.ts';

import type { Tool } from '../src/engine/fight/blades/tool.ts';

export interface StripOptions { /** Turn of the camera round the scene, 0 is from the front (+Z). */ view?: number; cell?: [number, number]; cols?: number; /** Metres seen across one cell. */ span?: number; /** Middle of the picture; without it the camera follows. */ center?: [number, number]; marks?: { frame: number; at: Vec3 }[]; lines?: (f: number) => { a: Vec3; b: Vec3; color?: [number, number, number]; r?: number }[]; up?: number }
type RGB = [number, number, number];
const FONT: Record<string, string[]> = { 0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'], 6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111'] };

export function strip(file: string, actors: Actor[], frames: number[], o: StripOptions = {}): void {
  const [cw, ch] = o.cell ?? [220, 200];
  const cols = o.cols ?? 8;
  const rows = Math.ceil(frames.length / cols);
  const [W, H] = [cw * cols, ch * rows];
  const img = Buffer.alloc(W * H * 3, 236);
  const view = o.view ?? 0;
  const [c, s] = [Math.cos(view), Math.sin(view)];
  const M = cw / (o.span ?? 2.9);
  const ink: RGB = [32, 22, 26];
  const cloth: RGB[] = [[214, 82, 62], [70, 120, 190], [90, 160, 90], [200, 150, 50], [140, 90, 170], [90, 170, 170]];
  frames.forEach((f, n) => {
    const [ox, oy] = [(n % cols) * cw, Math.floor(n / cols) * ch];
    const poses = actors.map((a) => a.pose(f));
    const mid = o.center ?? [poses.reduce((x, p) => x + p.hips[0], 0) / poses.length, poses.reduce((x, p) => x + p.hips[2], 0) / poses.length];
    const px = (p: Vec3): Vec3 => {
      const [x, z] = [p[0] - mid[0], p[2] - mid[1]];
      const depth = x * s + z * c;
      return [ox + cw / 2 + (x * c - z * s) * M, oy + ch - 16 - (p[1] + 0.12 * (o.up ?? 1) * -depth) * M, depth];
    };
    const dot = (x: number, y: number, col: RGB, a: number) => {
      if (x < ox || x >= ox + cw || y < oy || y >= oy + ch) return;
      const i = (y * W + x) * 3;
      for (let k = 0; k < 3; k++) img[i + k] = img[i + k] * (1 - a) + col[k] * a;
    };
    const cap = (a: Vec3, b: Vec3, ra: number, rb: number, col: RGB) => {
      const r = Math.max(ra, rb) + 1;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const l2 = dx * dx + dy * dy;
      for (let y = Math.floor(Math.min(a[1], b[1]) - r); y <= Math.max(a[1], b[1]) + r; y++) for (let x = Math.floor(Math.min(a[0], b[0]) - r); x <= Math.max(a[0], b[0]) + r; x++) {
        const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
        const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) - (ra + (rb - ra) * t);
        if (d < 0.5) dot(x, y, col, Math.min(1, 0.5 - d));
      }
    };
    for (let y = oy; y < oy + ch; y++) { dot(ox, y, [255, 255, 255], 1); }
    for (let x = ox; x < ox + cw; x++) { dot(x, oy, [255, 255, 255], 1); }
    // Half metres on the ground, to see feet slide.
    for (let g = -20; g <= 20; g++) { const p = px([g * 0.5, 0, 0]); const q = px([g * 0.5, 0, 0.14]); cap(p, q, 0.8, 0.8, [170, 170, 170]); }
    cap(px([-20, 0, 0]), px([20, 0, 0]), 0.4, 0.4, [190, 190, 190]);
    const jobs: { z: number; go: () => void }[] = [];
    poses.forEach((p: Pose, i) => {
      const b = p.build;
      const color = cloth[i % cloth.length];
      const F = torsoFrame(p);
      const curve = (l: { a: Vec3; mid: Vec3; end: Vec3 }, w: number, col: RGB) => {
        const q = lerp3(l.mid, lerp3(l.a, l.end, 0.5), -0.4);
        let last = px(l.a);
        for (let k = 1; k <= 8; k++) { const t = k / 8; const v = px(add(mul(l.a, (1 - t) ** 2), add(mul(q, 2 * t * (1 - t)), mul(l.end, t * t)))); cap(last, v, w * M, w * M, col); last = v; }
      };
      const hip = px(p.hips);
      const deep = (v: Vec3) => px(v)[2] - hip[2];
      const tone = (d: number): RGB => (d < -0.02 ? [120, 105, 108] : ink);
      for (const [l, ft] of [[p.legL, p.footL], [p.legR, p.footR]] as const) jobs.push({ z: hip[2] + deep(l.mid) * 0.3 - 0.02, go: () => { const col = tone(deep(l.a) * 1.4 + deep(ft.ankle) * 0.25); curve(l, 0.021, col); cap(px(ft.ankle), px(ft.toe), 0.025 * M, 0.03 * M, col); if (ft.planted) cap(px(ft.toe), px(ft.toe), 1.6, 1.6, [60, 200, 90]); } });
      jobs.push({ z: hip[2], go: () => { const [h, t] = [px(p.hips), px(p.torsoTop)]; cap(h, t, b.waist * 0.85 * M + 1.5, b.chest * M + 1.5, ink); cap(h, t, b.waist * 0.85 * M, b.chest * M, color); const chest = add(add(p.hips, mul(F.y, b.torso * 0.62)), mul(F.z, 0.1)); if (deep(add(p.hips, F.z)) > -0.15) cap(px(add(chest, mul(F.x, -0.05))), px(add(chest, mul(F.x, 0.05))), 1.3, 1.3, [255, 240, 200]); } });
      jobs.push({ z: px(p.headCenter)[2] + 0.02, go: () => {
        const h = px(p.headCenter);
        const R = b.head * M;
        cap(h, h, R, R, ink);
        cap(h, h, R - 2, R - 2, [255, 250, 246]);
        const q = headFrame(p.headYaw, p.headPitch, p.headRoll);
        const X = sideOfHead(q);
        for (const k of [-1, 1]) { const d = add(mul(q.F, 0.9), add(mul(X, 0.33 * k), mul(q.U, 0.1))); const e = px(add(p.headCenter, mul(d, b.head))); if (e[2] > h[2] - 0.05) cap(e, e, 2.6, 2.6, ink); }
        const [m0, m1] = [-0.18, 0.18].map((k) => px(add(p.headCenter, mul(add(mul(q.F, 0.92), add(mul(X, k), mul(q.U, -0.35))), b.head))));
        if (m0[2] > h[2] - 0.05) cap(m0, m1, 1, 1, ink);
        const top = px(add(p.headCenter, mul(q.U, b.head)));
        cap(top, top, 3.5, 3.5, color);
      } });
      for (const l of [p.armL, p.armR]) jobs.push({ z: px(p.headCenter)[2] + (deep(l.end) + deep(l.a) * 0.8 > deep(p.torsoTop) * 0.7 - 0.015 ? 0.1 : -0.3) + deep(l.end) * 0.1, go: () => { const col = tone(deep(l.a) - 0.02); curve(l, 0.02, col); const e = px(l.end); cap(e, e, 0.04 * M, 0.04 * M, col); } });
    });
    for (const l of o.lines?.(f) ?? []) jobs.push({ z: (px(l.a)[2] + px(l.b)[2]) / 2, go: () => cap(px(l.a), px(l.b), (l.r ?? 0.015) * M, (l.r ?? 0.015) * M, l.color ?? [90, 100, 130]) });
    jobs.sort((a, b) => a.z - b.z).forEach((j) => j.go());
    for (const k of o.marks ?? []) if (k.frame === f) { const p = px(k.at); for (let i = 0; i < 4; i++) { const v: Vec3 = [Math.cos(i * 0.785) * 9, Math.sin(i * 0.785) * 9, 0]; cap([p[0] - v[0], p[1] - v[1], 0], [p[0] + v[0], p[1] + v[1], 0], 1, 1, [255, 150, 0]); } }
    String(f).split('').forEach((d, k) => FONT[d]?.forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) dot(ox + 5 + k * 8 + x * 2 + i, oy + 5 + y * 2 + j, [200, 30, 30], 1); })));
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '3', file], { input: img, encoding: 'buffer' });
  if (r.status) console.error(String(r.stderr));
}
export const span = (from: number, to: number, step = 1): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
/** Weapons as lines, with sheaths, strings and the way of the tip. */
type Line = { a: Vec3; b: Vec3; color?: [number, number, number]; r?: number };
export const weaponLines = (tools: Tool[]) => (f: number): Line[] => tools.flatMap((w): Line[] => {
  const s = w.at(f);
  const out: Line[] = [];
  const at = (y: number, x = 0): Vec3 => add(s.at, add(mul(s.y, y), mul(s.x, x)));
  if (w.weapon.face) { const [x, y] = w.weapon.face; for (const k of [-1, 1]) out.push({ a: at(-y, k * x * 0.7), b: at(y, k * x * 0.7), color: [180, 60, 50] }); out.push({ a: at(0, -x), b: at(0, x), color: [180, 60, 50] }); return out; }
  if (w.whereAt(f).kind === 'gone') return out;
  if (w.weapon.as === 'bow') { const n = -0.11 - 0.44 * w.pull(f); out.push({ a: at(0.55, -0.1), b: at(0, n), color: [120, 120, 120], r: 0.004 }, { a: at(-0.55, -0.1), b: at(0, n), color: [120, 120, 120], r: 0.004 }, { a: at(0.55, -0.1), b: at(0.05), color: [138, 75, 40] }, { a: at(-0.55, -0.1), b: at(-0.05), color: [138, 75, 40] }); return out; }
  if (w.lash) { const l = w.lash(f); for (let i = 1; i < l.length; i++) out.push({ a: l[i - 1], b: l[i], color: [138, 90, 54], r: 0.008 }); }
  out.push({ a: at(-w.weapon.end), b: at(0.05), color: [230, 170, 40], r: 0.018 }, { a: at(0.05), b: at(w.weapon.long), color: w.weapon.blunt ? [150, 95, 50] : [95, 125, 165], r: 0.013 });
  if (w.worn) { const q = w.sheathAt(f); out.push({ a: add(q.at, mul(q.y, 0.06)), b: add(q.at, mul(q.y, w.weapon.long)), color: [110, 45, 40], r: 0.02 }); }
  const t = w.trail(f);
  for (let i = 1; i < t.length; i++) out.push({ a: t[i - 1].tip, b: t[i].tip, color: [150, 200, 240], r: 0.006 });
  return out;
});
