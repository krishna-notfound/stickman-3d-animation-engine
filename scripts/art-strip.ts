/**
 * Strips of a fight drawn in Node in a second, without a browser: plain figures from the side, with everything they hold. To judge
 * poses, ways and weight while a move is written. The real picture comes from `npm run shot`.
 *
 *   node scripts/art-strip.ts out.png "a dhobi paat > b down" [--from 0] [--to 60] [--n 8] [--stance kushti] [--weapons "staff"] [--build round,tall] [--turn 20] [--style kushti]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import '../src/engine/fight/all.ts';
import { actor, type Actor, type Pose } from '../src/engine/actor.ts';
import { character } from '../src/engine/design.ts';
import { fight } from '../src/engine/fight/script.ts';
import type { Tool } from '../src/engine/fight/blades/tool.ts';
import { add, lerp3, mul, type Vec3 } from '../src/engine/math.ts';
import { headFrame, sideOfHead } from '../src/engine/rest.ts';

type RGB = [number, number, number];
export interface Panel { actors: Actor[]; arms?: Tool[]; frame: number; /** Middle of the picture, metres. */ at: [number, number]; text?: string; mark?: RGB; /** Points to show. */ points?: Vec3[] }
const FONT: Record<string, string> = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000', '.': '000000000000010' };
const CLOTH: RGB[] = [[214, 62, 42], [60, 110, 200], [80, 150, 80], [210, 150, 40], [140, 80, 170], [70, 160, 165], [120, 100, 80]];
/** Rows of panels. `turn` turns the camera round the scene, `up` lifts it, both in degrees. */
export function panels(file: string, list: Panel[], o: { cell?: [number, number]; cols?: number; scale?: number; turn?: number; up?: number } = {}): void {
  const [cw, ch] = o.cell ?? [300, 300];
  const cols = o.cols ?? 4;
  const S = o.scale ?? 118;
  const [W, H] = [cw * cols, ch * Math.ceil(list.length / cols)];
  const img = Buffer.alloc(W * H * 3, 238);
  const [ty, tx] = [((o.turn ?? 0) * Math.PI) / 180, ((o.up ?? 0) * Math.PI) / 180];
  const ink: RGB = [30, 22, 26];
  list.forEach((q, n) => {
    const [ox, oy] = [(n % cols) * cw, Math.floor(n / cols) * ch];
    // Straight from the front (+z), turned to the right by `turn`: sizes stay the same everywhere.
    const px = (p: Vec3): [number, number, number] => { const [x, z] = [p[0] * Math.cos(ty) - p[2] * Math.sin(ty), p[0] * Math.sin(ty) + p[2] * Math.cos(ty)]; const y = p[1] * Math.cos(tx) - z * Math.sin(tx); return [ox + cw / 2 + (x - q.at[0]) * S, oy + ch - 24 - (y - q.at[1]) * S, z * Math.cos(tx) + p[1] * Math.sin(tx)]; };
    const dot = (x: number, y: number, c: RGB, a: number) => { if (x < ox + 1 || x >= ox + cw || y < oy + 1 || y >= oy + ch) return; const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[i + k] = img[i + k] * (1 - a) + c[k] * a; };
    const cap = (p: Vec3, r: Vec3, r0: number, r1: number, c: RGB, grow = 0) => {
      const [a, b] = [px(p), px(r)];
      const [ra, rb] = [r0 * S + grow, r1 * S + grow];
      const m = Math.max(ra, rb) + 1;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const l2 = dx * dx + dy * dy;
      for (let y = Math.floor(Math.min(a[1], b[1]) - m); y <= Math.max(a[1], b[1]) + m; y++) for (let x = Math.floor(Math.min(a[0], b[0]) - m); x <= Math.max(a[0], b[0]) + m; x++) { const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) - (ra + (rb - ra) * t); if (d < 0.5) dot(x, y, c, Math.min(1, 0.5 - d)); }
    };
    for (let y = oy + ch - 24; y < oy + ch; y++) for (let x = ox; x < ox + cw; x++) dot(x, y, [214, 200, 184], 1);
    const jobs: { z: number; go: () => void }[] = [];
    const z = (p: Vec3) => px(p)[2];
    q.actors.forEach((a, i) => {
      const p: Pose = a.pose(q.frame);
      const b = p.build;
      const c = CLOTH[i % CLOTH.length];
      const limb = (l: { a: Vec3; mid: Vec3; end: Vec3 }, w: number, col: RGB) => { const g = lerp3(l.mid, lerp3(l.a, l.end, 0.5), -0.4); let last = l.a; for (let k = 1; k <= 8; k++) { const t = k / 8; const m = add(mul(l.a, (1 - t) ** 2), add(mul(g, 2 * t * (1 - t)), mul(l.end, t * t))); cap(last, m, w, w, col, 0.3); last = m; } };
      // Left limbs lighter, so that sides can be told apart.
      for (const [l, f, col] of [[p.legL, p.footL, [120, 100, 110]], [p.legR, p.footR, ink]] as const) jobs.push({ z: z(l.mid), go: () => { limb(l, 0.021, col as RGB); cap(f.ankle, f.toe, 0.03, 0.024, col as RGB); } });
      jobs.push({ z: z(lerp3(p.hips, p.torsoTop, 0.5)), go: () => { cap(p.hips, p.torsoTop, b.waist * 0.95, b.chest, ink, 1.6); cap(p.hips, p.torsoTop, b.waist * 0.95, b.chest, c); } });
      jobs.push({ z: z(p.headCenter), go: () => { cap(p.headCenter, p.headCenter, b.head, b.head, ink, 1.6); cap(p.headCenter, p.headCenter, b.head, b.head, [255, 250, 244]); const g = headFrame(p.headYaw, p.headPitch, p.headRoll); const X = sideOfHead(g); for (const k of [-1, 1]) { const e = add(p.headCenter, mul(add(mul(g.F, 0.9), add(mul(X, 0.33 * k), mul(g.U, 0.1))), b.head)); if (z(e) > z(p.headCenter) - 0.03) cap(e, e, 0.032, 0.032, ink); } const top = add(p.headCenter, mul(g.U, b.head)); cap(top, top, 0.05, 0.05, c); } });
      for (const [l, col] of [[p.armL, [120, 100, 110]], [p.armR, ink]] as const) jobs.push({ z: z(l.mid) + 0.03, go: () => { limb(l, 0.019, col as RGB); cap(l.end, l.end, 0.036, 0.036, col as RGB); } });
    });
    for (const t of q.arms ?? []) {
      const s = t.at(q.frame);
      if (s.at[1] < -10) continue;
      const w = t.weapon;
      if (t.lash) { const l = t.lash(q.frame); for (let k = 1; k < l.length; k++) jobs.push({ z: z(l[k]), go: () => cap(l[k - 1], l[k], 0.012, 0.012, [150, 160, 175]) }); }
      if (w.as === 'shield') { const x = s.x; const f = [x[1] * s.y[2] - x[2] * s.y[1], x[2] * s.y[0] - x[0] * s.y[2], x[0] * s.y[1] - x[1] * s.y[0]] as Vec3; const mid = add(s.at, mul(f, 0.08)); const R = w.face![0]; jobs.push({ z: z(mid), go: () => { for (let k = 0; k < 24; k++) { const an = (k / 24) * Math.PI * 2; const e = add(mid, add(mul(x, Math.cos(an) * R), mul(s.y, Math.sin(an) * R))); cap(mid, e, 0.02, 0.02, [165, 58, 48]); } } }); continue; }
      const [lo, hi] = [add(s.at, mul(s.y, -w.end)), add(s.at, mul(s.y, w.long))];
      for (let k = 0; k < 8; k++) { const [u, v] = [lerp3(lo, hi, k / 8), lerp3(lo, hi, (k + 1) / 8)]; jobs.push({ z: z(lerp3(u, v, 0.5)) + 0.01, go: () => cap(u, v, 0.013, 0.013, k > 6 ? [230, 60, 40] : [165, 105, 45]) }); }
      const tr = t.trail(q.frame);
      for (let k = 1; k < tr.length; k++) jobs.push({ z: z(tr[k].tip) - 0.02, go: () => cap(tr[k - 1].tip, tr[k].tip, 0.004, 0.004, [120, 170, 220]) });
    }
    jobs.sort((a, b) => a.z - b.z).forEach((j) => j.go());
    for (const p of q.points ?? []) cap(p, p, 0.022, 0.022, [255, 40, 20]);
    if (q.mark) for (let y = 0; y < 6; y++) for (let x = 0; x < cw; x++) dot(ox + x, oy + ch - 1 - y, q.mark, 1);
    for (let y = oy; y < oy + ch; y++) dot(ox + 1, y, [255, 255, 255], 1);
    for (let x = ox; x < ox + cw; x++) dot(x, oy + 1, [255, 255, 255], 1);
    (q.text ?? String(q.frame)).split('').forEach((d, k) => [...(FONT[d] ?? '')].forEach((v, m) => { if (v === '1') for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) dot(ox + 6 + k * 12 + (m % 3) * 3 + a, oy + 6 + Math.floor(m / 3) * 3 + b, [200, 0, 0], 1); }));
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', file], { input: img, encoding: 'buffer' });
  if (r.status) console.error(String(r.stderr));
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('art-strip.ts')) {
  const [file, beats, ...rest] = process.argv.slice(2);
  const opt = (k: string) => { const i = rest.indexOf(`--${k}`); return i < 0 ? undefined : rest[i + 1]; };
  const builds = (opt('build') ?? 'normal,normal').split(',');
  const gap = Number(opt('gap') ?? 1.6);
  const flip = rest.includes('--flip');
  const [xa, xb] = flip ? [gap / 2, -gap / 2] : [-gap / 2, gap / 2];
  const a = actor({ at: [xa, 0], facing: flip ? -Math.PI / 2 : Math.PI / 2, look: character({ build: builds[0] } as never) });
  const b = actor({ at: [xb, 0], facing: flip ? Math.PI / 2 : -Math.PI / 2, look: character({ build: builds[1] ?? builds[0] } as never) });
  if (opt('poses')) {
    // Still pictures of stances, side by side: `--poses "street,kalari lion" [--weapons staff] [--at 60]`.
    const w0 = opt('weapons');
    const list = opt('poses')!.split(',').map((name): Panel => {
      const p = actor({ at: [0, 0], facing: Math.PI / 2, look: character({ build: builds[0] } as never) });
      const q = actor({ at: [1.7, 0], facing: -Math.PI / 2 });
      const f = fight(p, q, { from: 0, beats: beats ? beats.split(';') : ['a waits 3'], stances: [name, 'street'] as never, ...(w0 ? { weapons: [w0, null] as never } : {}) });
      if (w0) { f.a.stance = name; }
      const t = Number(opt('at') ?? 75);
      return { actors: [p], arms: f.arms, frame: t, at: [p.rootAt(t)[0], 0] };
    });
    panels(file, list, { cols: Number(opt('cols') ?? 4), turn: Number(opt('turn') ?? 0), up: Number(opt('up') ?? 0), scale: Number(opt('scale') ?? 150), cell: [Number(opt('w') ?? 340), Number(opt('h') ?? 330)] });
    process.exit(0);
  }
  const w = opt('weapons')?.split('/');
  const st = opt('stance')?.split(',');
  const f = fight(a, b, { from: 0, beats: beats.split(';').map((s) => s.trim()), style: opt('style') as never, ...(st ? { stances: [st[0], st[1] ?? st[0]] as never } : {}), ...(w ? { weapons: [w[0] === '-' ? null : w[0], (w[1] ?? w[0]) === '-' ? null : w[1] ?? w[0]] as never } : {}) });
  for (const q of f.beats) console.log(q.frame, q.end, q.hit ?? '-', q.text);
  const hit = f.beats.find((q) => q.hit)?.hit;
  const n = Number(opt('n') ?? 8);
  const from = Number(opt('from') ?? f.beats[0].frame);
  const to = Number(opt('to') ?? f.end);
  const at = opt('frames')?.split(',').map(Number) ?? Array.from({ length: n }, (_, i) => Math.round(from + ((to - from) * i) / Math.max(1, n - 1)));
  const points = (t: number) => f.hits.filter((h) => h.frame === t).map((h) => h.at);
  const middle = (t: number) => (a.pose(t).hips[0] + b.pose(t).hips[0]) / 2;
  panels(file, at.map((t) => ({ actors: [a, b], arms: f.arms, frame: t, at: [opt('x') ? Number(opt('x')) : middle(t), 0], points: points(t), mark: t === hit ? [220, 40, 30] : undefined })), { cols: Number(opt('cols') ?? 4), turn: Number(opt('turn') ?? 0), up: Number(opt('up') ?? 0), scale: Number(opt('scale') ?? 118), cell: [Number(opt('w') ?? 340), Number(opt('h') ?? 300)] });
  console.log(file);
}
