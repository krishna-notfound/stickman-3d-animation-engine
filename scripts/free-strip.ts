/**
 * Large pictures of people who run, climb and roll, with the walls, blocks and rails of the place, drawn in Node in a second without a
 * browser. Left arm and leg are blue, right ones red, so that crossed limbs are seen. For the tests of arts/ninjutsu, parkour, capoeira.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Pose } from '../src/engine/actor.ts';
import { add, lerp3, mul, type Vec3 } from '../src/engine/math.ts';
import { headFrame, sideOfHead } from '../src/engine/rest.ts';
import type { Place } from '../src/engine/fight/rig.ts';
import { blocksOf } from '../src/engine/fight/arts/free-kit.ts';

type RGB = [number, number, number];
export interface StripOptions { cell?: [number, number]; cols?: number; /** Metres that are seen from side to side. */ wide?: number; /** Middle of the picture, for each frame. */ look?: (f: number) => Vec3; /** Degrees the camera goes round, and up. */ turn?: number; up?: number; place?: Place; ground?: (x: number, z: number) => number; marks?: (f: number) => Vec3[]; hidden?: (i: number, f: number) => boolean }
const FONT = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
export function strip(file: string, people: { pose: (f: number) => Pose }[], frames: number[], o: StripOptions = {}): void {
  const [cw, ch] = o.cell ?? [300, 260];
  const cols = o.cols ?? 6;
  const [W, H] = [cw * cols, ch * Math.ceil(frames.length / cols)];
  const img = Buffer.alloc(W * H * 3, 240);
  const S = cw / (o.wide ?? 3.4);
  const [t, u] = [((o.turn ?? 0) * Math.PI) / 180, ((o.up ?? 6) * Math.PI) / 180];
  const R: Vec3 = [Math.cos(t), 0, -Math.sin(t)];
  const F: Vec3 = [-Math.sin(t) * Math.cos(u), -Math.sin(u), -Math.cos(t) * Math.cos(u)];
  const U: Vec3 = [-Math.sin(t) * Math.sin(u), Math.cos(u), -Math.cos(t) * Math.sin(u)];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const g = o.ground ?? (() => 0);
  const cloth: RGB[] = [[225, 150, 60], [110, 170, 110], [170, 120, 190], [120, 160, 200]];
  frames.forEach((f, n) => {
    const [ox, oy] = [(n % cols) * cw, Math.floor(n / cols) * ch];
    const c = o.look?.(f) ?? [0, 0.75, 0];
    const px = (p: Vec3): [number, number, number] => { const q: Vec3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return [ox + cw / 2 + dot(q, R) * S, oy + ch / 2 - dot(q, U) * S, dot(q, F)]; };
    const put = (x: number, y: number, col: RGB, a: number) => { if (x < ox + 1 || x >= ox + cw || y < oy + 1 || y >= oy + ch) return; const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[i + k] = img[i + k] * (1 - a) + col[k] * a; };
    const cap = (p: Vec3, q: Vec3, r0: number, col: RGB, grow = 0, a = 1) => {
      const [A, B] = [px(p), px(q)]; const r = r0 * S + grow; const [dx, dy] = [B[0] - A[0], B[1] - A[1]]; const l2 = dx * dx + dy * dy;
      for (let y = Math.max(oy, Math.floor(Math.min(A[1], B[1]) - r - 1)); y <= Math.min(oy + ch, Math.max(A[1], B[1]) + r + 1); y++) for (let x = Math.max(ox, Math.floor(Math.min(A[0], B[0]) - r - 1)); x <= Math.min(ox + cw, Math.max(A[0], B[0]) + r + 1); x++) { const w = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / l2)); const d = Math.hypot(x - A[0] - dx * w, y - A[1] - dy * w) - r; if (d < 0.5) put(x, y, col, Math.min(1, 0.5 - d) * a); }
    };
    for (let x = Math.floor(c[0] - 4); x <= c[0] + 4; x += 0.5) cap([x, g(x, 0), 0], [x + 0.5, g(x + 0.5, 0), 0], 0.004, x % 1 ? [200, 192, 184] : [150, 140, 130], 0.3);
    const jobs: { z: number; go: () => void }[] = [];
    const line = (a: Vec3, b: Vec3, col: RGB, r = 0.008, z = 9) => jobs.push({ z, go: () => cap(a, b, r, col, 0.4) });
    for (const b of o.place ? blocksOf(o.place) : []) {
      const [w, h, d] = b.size; const [cs, sn] = [Math.cos(b.turn), Math.sin(b.turn)];
      const at = (x: number, y: number, z: number): Vec3 => [b.at[0] + x * cs + z * sn, b.at[1] + y, b.at[2] - x * sn + z * cs];
      const P = [-1, 1].flatMap((i) => [-1, 1].map((j) => [i * w / 2, j * d / 2] as const));
      for (const y of [0, h]) for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) line(at(P[i][0], y, P[i][1]), at(P[j][0], y, P[j][1]), [130, 90, 60], 0.008, P[i][1] + P[j][1] > 0 ? -9 : 9);
      for (const [x, z] of P) line(at(x, 0, z), at(x, h, z), [130, 90, 60], 0.008, z > 0 ? -9 : 9);
    }
    for (const w of o.place?.walls ?? []) { const v: Vec3 = [w.facing[2], 0, -w.facing[0]]; const s = (w.wide ?? 4) / 2; const hi = w.high ?? 2.4; for (const k of [-1, -0.5, 0, 0.5, 1]) line(add(w.at, mul(v, k * s)), add(add(w.at, mul(v, k * s)), [0, hi, 0]), [120, 120, 140]); for (const y of [0, hi]) line(add(add(w.at, mul(v, -s)), [0, y, 0]), add(add(w.at, mul(v, s)), [0, y, 0]), [120, 120, 140]); }
    for (const r of o.place?.rails ?? []) { line(r.from, r.to, [90, 90, 90], 0.02, 1); for (const p of [r.from, r.to]) line(p, [p[0], g(p[0], p[2]), p[2]], [90, 90, 90], 0.012, 1); }
    people.forEach((a, i) => {
      if (o.hidden?.(i, f)) return;
      const p = a.pose(f); const b = p.build; const col = cloth[i % cloth.length]; const z = (q: Vec3) => px(q)[2] - (p.nearer ?? 0) * 0.5; const ink: RGB = [30, 22, 26]; const [bl, rd]: RGB[] = [[40, 90, 210], [215, 50, 40]];
      const limb = (l: { a: Vec3; mid: Vec3; end: Vec3 }, w: number, c1: RGB) => { const q = lerp3(l.mid, lerp3(l.a, l.end, 0.5), -0.4); let last = l.a; for (let k = 1; k <= 8; k++) { const s = k / 8; const m = add(mul(l.a, (1 - s) ** 2), add(mul(q, 2 * s * (1 - s)), mul(l.end, s * s))); cap(last, m, w, c1, 0.3); last = m; } };
      for (const [l, ft, c1] of [[p.legL, p.footL, bl], [p.legR, p.footR, rd]] as const) jobs.push({ z: z(l.mid), go: () => { limb(l, 0.022, c1); cap(ft.ankle, ft.toe, 0.03, c1); } });
      jobs.push({ z: z(lerp3(p.hips, p.torsoTop, 0.5)), go: () => { cap(p.hips, p.torsoTop, b.chest, ink, 1.2); cap(p.hips, p.torsoTop, b.chest, col); const f3 = p.torsoYaw; void f3; } });
      jobs.push({ z: z(p.headCenter), go: () => { cap(p.headCenter, p.headCenter, b.head, ink, 1.2); cap(p.headCenter, p.headCenter, b.head, [255, 250, 244]); const q = headFrame(p.headYaw, p.headPitch, p.headRoll); const X = sideOfHead(q); for (const k of [-1, 1]) { const e = add(p.headCenter, mul(add(mul(q.F, 0.9), add(mul(X, 0.33 * k), mul(q.U, 0.1))), b.head)); if (z(e) < z(p.headCenter) + 0.03) cap(e, e, 0.03, ink); } const top = add(p.headCenter, mul(q.U, b.head)); cap(top, top, 0.05, col); } });
      for (const [l, c1] of [[p.armL, bl], [p.armR, rd]] as const) jobs.push({ z: z(l.mid) - 0.03, go: () => { limb(l, 0.019, c1); cap(l.end, l.end, 0.034, c1); } });
    });
    jobs.sort((a, b) => b.z - a.z).forEach((j) => j.go());
    for (const p of o.marks?.(f) ?? []) cap(p, p, 0.03, [255, 0, 200], 0.5);
    for (let y = oy; y < oy + ch; y++) for (let k = 0; k < 3; k++) img[(y * W + ox) * 3 + k] = 255;
    for (let x = ox; x < ox + cw; x++) for (let k = 0; k < 3; k++) img[(oy * W + x) * 3 + k] = 255;
    String(Math.round(f)).split('').forEach((d, k) => [...(FONT[+d] ?? '000000111000000')].forEach((v1, q) => { if (v1 === '1') for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) put(ox + 5 + k * 12 + (q % 3) * 3 + a, oy + 5 + Math.floor(q / 3) * 3 + b, [200, 0, 0], 1); }));
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '3', file], { input: img, encoding: 'buffer' });
  if (r.status) console.error(String(r.stderr));
}
