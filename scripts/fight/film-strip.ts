/** Rows of small pictures through any lens, drawn in Node in a second, without a browser: plain figures, to judge sides, sizes and rhythm. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Actor } from '../../src/engine/actor.ts';
import { add, lerp3, mul, type Vec3 } from '../../src/engine/math.ts';
import { headFrame, sideOfHead } from '../../src/engine/rest.ts';

/** Where the lens stands, what it looks at, its opening in degrees, and how far it is tipped. */
export interface Lens { pos: Vec3; look: Vec3; fov: number; roll: number }
/** Where a point falls in the picture: 0 to 1 across and down, `r` the share of the height one metre takes there, `z` metres away. */
function land(v: Lens, p: Vec3, aspect: number): { x: number; y: number; r: number; z: number } {
  const f = [v.look[0] - v.pos[0], v.look[1] - v.pos[1], v.look[2] - v.pos[2]];
  const n = Math.hypot(f[0], f[1], f[2]) || 1e-6;
  const [dx, dy, dz] = [f[0] / n, f[1] / n, f[2] / n];
  const flat = Math.hypot(dx, dz) || 1e-6;
  const [rx, rz] = [-dz / flat, dx / flat];
  const q = [p[0] - v.pos[0], p[1] - v.pos[1], p[2] - v.pos[2]];
  const z = q[0] * dx + q[1] * dy + q[2] * dz;
  const k = 1 / (Math.max(0.02, z) * 2 * Math.tan((v.fov * Math.PI / 180) / 2));
  return { x: 0.5 + (q[0] * rx + q[2] * rz) * k / aspect, y: 0.5 - (q[0] * -dy * rz + q[1] * flat + q[2] * dy * rx) * k, r: k, z };
}
type RGB = [number, number, number];
export interface FilmStrip { cell?: [number, number]; cols?: number; tempo?: (f: number) => number; /** Text under a picture. */ mark?: (film: number) => RGB | null; points?: (story: number) => Vec3[] }
const FONT = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
export function filmStrip(file: string, actors: Actor[], cam: (film: number, aspect: number) => Lens, films: number[], o: FilmStrip = {}): void {
  const [cw, ch] = o.cell ?? [135, 240]; const cols = o.cols ?? 12; const [W, H] = [cw * cols, ch * Math.ceil(films.length / cols)]; const img = Buffer.alloc(W * H * 3, 232); const cloth: RGB[] = [[214, 62, 42], [60, 110, 200], [80, 150, 80], [210, 150, 40], [140, 80, 170], [70, 160, 165], [120, 100, 80]]; const ink: RGB = [30, 22, 26];
  films.forEach((film, n) => {
    const [ox, oy] = [(n % cols) * cw, Math.floor(n / cols) * ch]; const v = cam(film, cw / ch); const f = o.tempo?.(film) ?? film; const c = Math.cos(v.roll); const s = Math.sin(v.roll);
    const px = (p: Vec3): [number, number, number, number] => { const q = land(v, p, cw / ch); const [x, y] = [(q.x - 0.5) * cw, (q.y - 0.5) * ch]; return [ox + cw / 2 + x * c - y * -s, oy + ch / 2 + y * c - x * s, q.r * ch, q.z]; };
    const dot = (x: number, y: number, col: RGB, a: number) => { if (x < ox + 1 || x >= ox + cw || y < oy + 1 || y >= oy + ch) return; const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[i + k] = img[i + k] * (1 - a) + col[k] * a; };
    const cap = (p: Vec3, q: Vec3, r0: number, col: RGB, grow = 0) => { const [a, b] = [px(p), px(q)]; if (a[3] < 0.15 || b[3] < 0.15) return; const [ra, rb] = [r0 * a[2] + grow, r0 * b[2] + grow]; const r = Math.min(400, Math.max(ra, rb) + 1); const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const l2 = dx * dx + dy * dy; for (let y = Math.max(oy, Math.floor(Math.min(a[1], b[1]) - r)); y <= Math.min(oy + ch, Math.max(a[1], b[1]) + r); y++) for (let x = Math.max(ox, Math.floor(Math.min(a[0], b[0]) - r)); x <= Math.min(ox + cw, Math.max(a[0], b[0]) + r); x++) { const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) - (ra + (rb - ra) * t); if (d < 0.5) dot(x, y, col, Math.min(1, 0.5 - d)); } };
    for (let k = -8; k <= 8; k++) { cap([k, 0, -8], [k, 0, 5], 0.006, [196, 190, 182]); if (k > -8 && k < 6) cap([-8, 0, k], [8, 0, k], 0.006, [196, 190, 182]); } for (const x of [-6, -3, 0, 3, 6]) cap([x, 0, -7], [x, 3.4, -7], 0.05, [180, 184, 200]);
    const jobs: { z: number; go: () => void }[] = [];
    actors.forEach((a, i) => { const p = a.pose(f); const b = p.build; const col = cloth[i % cloth.length]; const z = (q: Vec3) => px(q)[3];
      const limb = (l: { a: Vec3; mid: Vec3; end: Vec3 }, w: number) => { const q = lerp3(l.mid, lerp3(l.a, l.end, 0.5), -0.4); let last = l.a; for (let k = 1; k <= 6; k++) { const t = k / 6; const m = add(mul(l.a, (1 - t) ** 2), add(mul(q, 2 * t * (1 - t)), mul(l.end, t * t))); cap(last, m, w, ink, 0.3); last = m; } };
      for (const [l, ft] of [[p.legL, p.footL], [p.legR, p.footR]] as const) jobs.push({ z: z(l.mid), go: () => { limb(l, 0.021); cap(ft.ankle, ft.toe, 0.03, ink); } });
      jobs.push({ z: z(lerp3(p.hips, p.torsoTop, 0.5)), go: () => { cap(p.hips, p.torsoTop, b.chest, ink, 1.2); cap(p.hips, p.torsoTop, b.chest, col); } });
      jobs.push({ z: z(p.headCenter), go: () => { cap(p.headCenter, p.headCenter, b.head, ink, 1.2); cap(p.headCenter, p.headCenter, b.head, [255, 250, 244]); const q = headFrame(p.headYaw, p.headPitch, p.headRoll); const X = sideOfHead(q); for (const k of [-1, 1]) { const e = add(p.headCenter, mul(add(mul(q.F, 0.9), add(mul(X, 0.33 * k), mul(q.U, 0.1))), b.head)); if (z(e) < z(p.headCenter) + 0.03) cap(e, e, 0.028, ink); } const top = add(p.headCenter, mul(q.U, b.head)); cap(top, top, 0.05, col); } });
      for (const l of [p.armL, p.armR]) jobs.push({ z: z(l.mid) - 0.03, go: () => limb(l, 0.019) }); });
    jobs.sort((a, b) => b.z - a.z).forEach((j) => j.go()); for (const p of o.points?.(f) ?? []) cap(p, p, 0.05, [255, 40, 20], 1);
    for (let y = oy; y < oy + ch; y++) { const i = (y * W + ox) * 3; img[i] = img[i + 1] = img[i + 2] = 255; } for (let x = ox; x < ox + cw; x++) { const i = (oy * W + x) * 3; img[i] = img[i + 1] = img[i + 2] = 255; } const m = o.mark?.(film); if (m) for (let y = 0; y < 5; y++) for (let x = 0; x < cw; x++) dot(ox + x, oy + ch - 1 - y, m, 1);
    String(film).split('').forEach((d, k) => [...FONT[+d]].forEach((v1, q) => { if (v1 === '1') for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) dot(ox + 4 + k * 8 + (q % 3) * 2 + a, oy + 4 + Math.floor(q / 3) * 2 + b, [200, 0, 0], 1); }));
  });
  fs.mkdirSync(path.dirname(file), { recursive: true }); const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '3', file], { input: img, encoding: 'buffer' }); if (r.status) console.error(String(r.stderr));
}
