/** Everything that flies: bullets, sparks, splinters, dust, small fountains, smoke, water that runs out, empty cases. Worked out from the frame alone. */
import { Flat } from '../effects/flat.ts';
import { add, clamp, dot, len, lerp3, mul, norm, ramp, seeded, sub, type Vec3 } from '../../math.ts';
import { cross } from '../space.ts';
import { G } from './gunner.ts';
import { missileOf } from './guns.ts';
import { placeOf, type Landing, type Round, type Shot } from './shot.ts';

type Floor = (x: number, z: number) => number;
const out = (u: number) => 1 - (1 - clamp(u, 0, 1)) ** 3;
export const reflect = (d: Vec3, n: Vec3): Vec3 => norm(sub(d, mul(n, 2 * dot(d, n))));
const sides = (n: Vec3): [Vec3, Vec3] => { const a = norm(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)); return [a, cross(n, a)]; };
/** Thrown up, falls, hops once and lies. */
export function thrown(p: Vec3, v: Vec3, t: number, floor: number, drag = 0, g = G): { at: Vec3; lies: boolean; air: number } {
  const T = drag ? (1 - Math.exp(-drag * t)) / drag : t;
  const y = p[1] + v[1] * T - g * t * t;
  if (y > floor || t <= 0) return { at: [p[0] + v[0] * T, y, p[2] + v[2] * T], lies: false, air: t };
  // The frame on which it is down, by halving.
  let [a, b] = [0, t];
  for (let i = 0; i < 14; i++) { const m = (a + b) / 2; const M = drag ? (1 - Math.exp(-drag * m)) / drag : m; if (p[1] + v[1] * M - g * m * m > floor) a = m; else b = m; }
  const A = drag ? (1 - Math.exp(-drag * a)) / drag : a;
  const u = t - a;
  const hop = 5 + 26 * Math.min(0.16, Math.abs(v[1] - 2 * g * a));
  const s = A + (1 - Math.exp(-u / 4)) * 2.2;
  return { at: [p[0] + v[0] * s, floor + (u < hop ? g * 0.8 * u * (hop - u) : 0), p[2] + v[2] * s], lies: u >= hop, air: a + Math.min(u, hop) };
}

/** Where a bullet, arrow or star is on a frame, and its way. */
export function roundAt(r: Round, f: number, from = r.from): { at: Vec3; way: Vec3; done: boolean } {
  const end = r.landings[0]?.at ?? r.past ?? add(from, mul(r.way, 60));
  const D = len(sub(end, from));
  const T = r.landings.length ? r.arrive - r.frame : D / r.gun.speed;
  const u = clamp((f - r.frame) / Math.max(1e-6, T), 0, 1);
  const p = lerp3(from, end, u);
  // What is thrown by hand flies in a low arc.
  const sag = r.gun.missile ? (G * 0.7) * T * T * u * (1 - u) : 0;
  return { at: [p[0], p[1] + sag, p[2]], way: norm(add(sub(end, from), [0, r.gun.missile ? G * 0.7 * T * T * (1 - 2 * u) : 0, 0])), done: f >= r.frame + T };
}
/** The thin line of light of a bullet. */
export function tracer(d: Flat, glow: Flat, r: Round, f: number, from: Vec3): void {
  if (r.gun.missile || f < r.frame || f >= r.arrive + (r.past ? 30 : 0.5)) return;
  const ends = r.landings.length ? r.landings.map((l) => l.at) : [r.past!];
  for (const [i, e] of ends.entries()) {
    if (i > 0 && i % 2) continue;
    const D = len(sub(e, from));
    const w = norm(sub(e, from));
    const step = r.landings.length ? D / Math.max(1, r.arrive - r.frame) : r.gun.speed;
    const [a, b] = [Math.max(r.gun.flash * 0.7, (f - r.frame) * step), Math.min(D, (f - r.frame + 0.85) * step)];
    if (b <= a + 0.02) continue;
    const s = Math.max(a, b - Math.min(3.2, D * 0.55));
    const [p, q] = [add(from, mul(w, s)), add(from, mul(w, b))];
    const thick = r.gun.hold === 'mount' ? 0.026 : r.gun.pellets ? 0.0035 : 0.0062;
    glow.streak(p, q, thick * 3, '#ffb347', 0.35, 0.8);
    d.streak(p, q, thick, '#fff3cf', 0.95, 0.8);
  }
}
/** The fire at the end of the barrel, for two frames. */
export function flash(d: Flat, glow: Flat, r: Round, f: number, at: Vec3, way: Vec3): void {
  const t = f - r.frame;
  const L = r.gun.flash;
  if (t < 0 || t >= 2 || !L) return;
  const q = seeded(r.seed * 11 + 3);
  const k = (t < 1 ? 1 : 0.42) * (0.85 + 0.3 * q());
  const [x, y] = [dot(way, d.R), dot(way, d.U)];
  const flat = Math.hypot(x, y);
  const a0 = Math.atan2(y, x);
  // Seen from the side a long tongue, seen from the front a star.
  const long = 0.45 + 0.55 * flat;
  const tongue = (size: number, seed: () => number): [number, number][] => {
    const n = 13;
    return Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2; const c = Math.cos(a); const ray = i % 2 ? 0.34 : 0.6 + 0.5 * seed(); const s = size * L * k * ray * (0.3 + (c > 0 ? 1.75 * c ** 7 * long + 0.08 : 0.0) + 0.34 * Math.abs(Math.sin(a * 2)) ** 4); const ahead = 0.15 * size * L * k * long; const [u, v] = [Math.cos(a) * s + ahead, Math.sin(a) * s]; return [u * Math.cos(a0) - v * Math.sin(a0), u * Math.sin(a0) + v * Math.cos(a0)]; });
  };
  d.shape(at, tongue(1.25, q), t < 1 ? '#ff9b2f' : '#f2682a', 0.95, 0.75);
  d.shape(at, tongue(0.86, q), '#ffd667', 1, 0.95);
  if (t < 1) d.shape(at, tongue(0.52, q), '#fffdf0', 1);
  glow.disc(add(at, mul(way, L * 0.3)), L * 1.75 * k, '#ff8a2a', 0.34, 0, 28).disc(add(at, mul(way, L * 0.25)), L * 0.5 * k, '#ffe2a0', 0.4, 0, 24);
}
/** Light of the flash on the hand and the face of the one who shoots. */
export function lit(glow: Flat, r: Round, f: number, muzzle: Vec3, spots: { at: Vec3; r: number }[]): void {
  const t = f - r.frame;
  if (t < 0 || t >= 2 || !r.gun.flash) return;
  for (const s of spots) { const d = sub(muzzle, s.at); const l = len(d); const k = clamp((r.gun.flash * 4.2) / (0.35 + l), 0, 1) * (t < 1 ? 0.38 : 0.16); glow.disc(add(s.at, mul(norm(d), s.r * 0.55)), s.r * 1.05, '#ffb14a', k, 0, 24); }
}
/** A little smoke that leaves the barrel, rises and dissolves. */
export function gunSmoke(d: Flat, r: Round, f: number, muzzleAt: (f: number) => Vec3, way: Vec3): void {
  if (!r.gun.smoke) return;
  const S = r.gun.smoke;
  const n = Math.round(4 + 6 * S);
  for (let i = 0; i < n; i++) {
    const q = seeded(r.seed * 17 + i * 29);
    const early = i < n * 0.55;
    // First a push out of the barrel, then a thin thread from its end.
    const born = r.frame + (early ? 0.6 + q() * 1.2 : 3 + (i - n * 0.55) * 2.6);
    const age = f - born;
    const life = early ? 15 + 12 * q() : 20 + 10 * q();
    if (age < 0 || age > life) continue;
    const u = age / life;
    const p = muzzleAt(Math.floor(born));
    const go = early ? r.gun.flash * (0.5 + 1.5 * q()) * out(u * 1.6) : 0.01;
    const drift = (q() - 0.5) * 0.12 * u;
    const at = add(p, add(mul(way, go), [drift, (early ? 0.05 : 0.17) * u + 0.05 * u * u, (q() - 0.5) * 0.08 * u]));
    const size = (early ? 0.028 + 0.075 * out(u) : 0.012 + 0.036 * u) * (0.7 + 0.5 * S);
    d.disc(at, size, '#dcd9d6', (early ? 0.55 : 0.46) * (1 - u) ** 1.2 * Math.min(1, age / 1.5), 0, 16);
  }
}
/** Sparks: thin glowing lines that fly off the surface, fall, and jump once on the ground. */
export function sparksOf(d: Flat, glow: Flat, l: Landing, f: number, at: Vec3, n: Vec3, dir: Vec3, floor: Floor, amount = 1): void {
  const t = f - l.frame;
  const count = Math.round(l.stuff.sparks * amount * (0.6 + 0.6 * l.power) * (l.small ? 0.35 : 1));
  if (!count || t > 17) return;
  const q = seeded(l.seed * 23 + 7);
  const back = reflect(dir, n);
  const [a, b] = sides(n);
  // Hair-thin from near, and still to be seen from far.
  const thin = clamp(0.0009 * len(sub(at, d['cam'])), 0.0014, 0.03);
  for (let i = 0; i < count; i++) {
    const w = q() * Math.PI * 2; const open = 0.25 + q() * 0.75; const fast = (0.05 + 0.13 * q() ** 2) * (0.7 + 0.6 * l.power); const life = 5 + 11 * q();
    if (t > life) continue;
    const v = mul(norm(add(mul(back, 0.75), add(mul(n, 0.45), add(mul(a, Math.cos(w) * open), mul(b, Math.sin(w) * open))))), fast);
    const go = (u: number) => thrown(at, v, u, floor(at[0], at[2]) + 0.004, 0.09, 0.0034).at;
    const [p, e] = [go(Math.max(0, t - 0.75)), go(t + 0.75)];
    const k = 1 - (t / life) ** 2;
    glow.streak(p, e, thin * 2.6 * k, '#ff8a2a', 0.4 * k, 0.3);
    d.streak(p, e, thin * (0.55 + 0.45 * k), t < life * 0.45 ? '#fff4c8' : '#ffb545', k, 0.6);
  }
  if (t < 2) { const s = (l.how === 'bullet' ? 0.055 : 0.05) * (0.7 + 0.7 * l.power) * (t < 1 ? 1 : 0.5) * (l.small ? 0.5 : 1); d.star(at, s * 0.8, 0.26, 7, q() * 3, '#fff8dc', (j) => 0.35 + 0.8 * ((j * 0.618 + 0.3) % 1)); glow.disc(at, s * 1.9, '#ff9a3a', 0.3, 0, 24).disc(at, s * 0.7, '#ffe0a0', 0.4, 0, 18); }
}
/** Splinters, chips, shards, leaves and grains. Those that stay lie on the ground until the end. */
export function bitsOf(d: Flat, l: Landing, f: number, at: Vec3, n: Vec3, dir: Vec3, floor: Floor, amount = 1): void {
  const b = l.stuff.bits;
  const t = f - l.frame;
  if (!b || l.how === 'graze') return;
  const leaf = b.kind === 'leaf';
  if (!b.stay && t > (leaf ? 60 : 30)) return;
  const q = seeded(l.seed * 41 + 13);
  const many = Math.round(b.n * amount * (l.small ? 0.3 : 1) * (0.6 + 0.55 * l.power) * (l.how === 'cut' ? 0.6 : 1));
  const [a, c] = sides(n);
  const back = reflect(dir, n);
  for (let i = 0; i < many; i++) {
    const w = q() * Math.PI * 2; const open = l.stuff.ground ? 0.1 + q() * 0.4 : 0.2 + q() * 0.8; const fast = (0.028 + 0.055 * q()) * (b.fast ?? 1) * (0.75 + 0.5 * l.power);
    const v = mul(norm(add(mul(back, l.stuff.ground ? 0.3 : 0.25), add(mul(n, 0.95), add(mul(a, Math.cos(w) * open), mul(c, Math.sin(w) * open))))), fast * (l.stuff.ground ? 1.35 : 1));
    if (!l.stuff.ground) v[1] += 0.012;
    const size = b.size * (0.55 + 0.8 * q()); const spin = (q() - 0.5) * 1.3; const turn = q() * 6; const color = b.colors[i % b.colors.length];
    const s = thrown(at, v, t, floor(at[0] + v[0] * 14, at[2] + v[2] * 14) + size * 0.16, leaf ? 0.11 : 0.02, leaf ? 0.0011 : G);
    const sway = leaf && !s.lies ? Math.sin(t * 0.33 + i) * 0.02 * Math.min(1, t / 8) : 0;
    const p: Vec3 = [s.at[0] + sway, s.at[1], s.at[2]];
    const g = turn + spin * s.air;
    const thin = leaf ? 0.25 + 0.75 * Math.abs(Math.cos(s.air * 0.35 + i)) : 1;
    const low = s.lies ? 0.45 : 1;
    const base: [number, number][] = b.kind === 'splinter' ? [[1.5, 0.08], [0.3, 0.2], [-1.4, 0.13], [-1.2, -0.12], [0.5, -0.18]] : b.kind === 'chip' ? [[1, 0.2], [0.25, 0.85], [-0.85, 0.5], [-0.8, -0.55], [0.35, -0.8]] : b.kind === 'shard' ? [[1.4, 0.1], [-0.4, 0.75], [-0.9, -0.5]] : leaf ? [[1.1, 0], [0.4, 0.4], [-0.6, 0.35], [-1.1, 0], [-0.5, -0.36], [0.45, -0.38]] : [[0.8, 0], [0, 0.8], [-0.8, 0], [0, -0.8]];
    const gone = b.stay ? 1 : 1 - ramp(t, leaf ? 42 : 18, leaf ? 60 : 30);
    if (gone <= 0) continue;
    const pts = (k: number): [number, number][] => base.map(([x, y]) => { const [X, Y] = [x * size * k, y * size * k * thin]; return [X * Math.cos(g) - Y * Math.sin(g), (X * Math.sin(g) + Y * Math.cos(g)) * low]; });
    if (b.kind === 'grain') { d.shape(p, pts(1), color, 0.95 * gone); continue; }
    d.shape(p, pts(1.28), b.kind === 'shard' ? '#6f8794' : '#2a1d18', (b.kind === 'shard' ? 0.5 : 0.6) * gone).shape(p, pts(1), color, (b.kind === 'shard' ? 0.85 : 1) * gone);
  }
}
/** A puff at a wall, or a thin fountain out of the ground. */
export function dustOf(d: Flat, l: Landing, f: number, at: Vec3, n: Vec3, dir: Vec3, amount = 1): void {
  const c = l.stuff.dust;
  const t = f - l.frame;
  if (!c || t > 46) return;
  const q = seeded(l.seed * 53 + 19);
  const many = Math.max(1, Math.round(c.n * amount * (l.small ? 0.35 : 1) * (l.how === 'cut' ? 0.5 : 1)));
  const [a, b] = sides(n);
  const S = c.size * (0.75 + 0.5 * l.power);
  const back = reflect(dir, n);
  for (let i = 0; i < many; i++) {
    const w = q() * Math.PI * 2; const life = (c.up > 0.5 ? 22 : 17) + 20 * q(); const u = t / life;
    if (u >= 1) continue;
    const high = (i + 0.3) / many;
    const go = c.up > 0.5 ? (0.1 + 0.42 * high * c.up) * (0.8 + 0.5 * l.power) * out(u * 2.1) : (0.05 + 0.2 * high) * out(u * 1.6);
    const wide = (c.up > 0.5 ? 0.035 + 0.09 * u : 0.05 + 0.1 * u) * (0.4 + q());
    const p = add(at, add(mul(n, go), add(mul(back, go * 0.18), add(mul(a, Math.cos(w) * wide), mul(b, Math.sin(w) * wide)))));
    p[1] += c.up > 0.5 ? -0.2 * u * u * high : 0.05 * u;
    const size = S * (0.45 + 1.15 * out(u * 1.3)) * (c.up > 0.5 ? 1 - 0.35 * high : 1);
    d.disc(p, size, c.color, (c.up > 0.5 ? 0.85 : 0.68) * (1 - u) ** 1.1 * Math.min(1, 0.55 + t * 0.4), 0, 18);
  }
}
const lying = (d: Flat, c: Vec3, r0: number, r1: number, color: string, a0: number, a1: number, n = 30): void => { const ring = (r: number): Vec3[] => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r]; }); d.ribbon(ring(r0), ring(r1), color, () => a0, () => a1); };
/** Water: a thin fountain that falls back, drops, and rings that run out. */
export function waterOf(d: Flat, l: Landing, f: number, at: Vec3): void {
  const t = f - l.frame;
  const S = 0.75 + 0.6 * l.power;
  if (t < 17) {
    const H = 0.62 * S * Math.max(0, (4 * (t + 1.2) * (17 - t)) / (18.2 ** 2));
    const q = seeded(l.seed * 3 + 1);
    for (let i = 0; i < 5; i++) { const x = (q() - 0.5) * 0.05; const h = H * (0.45 + 0.6 * q()); const lean = (q() - 0.5) * 0.22 * h; const [p, e] = [d.off(at, x, 0), add(d.off(at, x + lean, 0), [0, h, 0])]; d.streak(e, p, 0.017 * S * (1 - t / 24), i % 2 ? '#f4fcff' : '#bfe4f5', 0.85, 0.75); }
    lying(d, [at[0], at[1] + 0.003, at[2]], 0, 0.05 * S + 0.006 * t, '#ffffff', 0.85 * (1 - t / 18), 0);
  }
  for (let i = 0; i < 4; i++) { const u = (t - i * 6) / 34; if (u <= 0 || u >= 1) continue; const r = 0.04 + 0.62 * S * out(u * 0.9); const w = 0.012 + 0.012 * u; lying(d, [at[0], at[1] + 0.004, at[2]], r - w, r, '#ffffff', 0, 0.75 * (1 - u) ** 1.4); lying(d, [at[0], at[1] + 0.004, at[2]], r, r + w * 1.5, '#2f7ba6', 0.45 * (1 - u) ** 1.4, 0); }
}
/** Air that hisses out, or liquid in a stream that gets weaker, with a puddle below. */
export function leakOf(d: Flat, l: Landing, f: number, at: Vec3, n: Vec3, floor: Floor): void {
  const t = f - l.frame;
  if (!l.stuff.leaks || t < 1 || l.how === 'cut') return;
  const left = l.on ? l.on.left(f) : clamp(1 - t / (l.stuff.leaks === 'air' ? 40 : 240), 0, 1);
  if (l.stuff.leaks === 'air') {
    if (left <= 0.02) return;
    const q = seeded(l.seed + Math.floor(f) * 7);
    const [a, b] = sides(n);
    for (let i = 0; i < 6; i++) { const w = add(n, add(mul(a, (q() - 0.5) * 0.5), mul(b, (q() - 0.5) * 0.5))); const L = (0.12 + 0.24 * q()) * left; d.streak(add(at, mul(w, L)), add(at, mul(w, 0.012)), 0.007 + 0.01 * q(), '#f4f6f8', 0.5 * left, 0.4); }
    return;
  }
  const color = l.on?.o.liquid ?? '#7cc3e8';
  const y0 = floor(at[0] + n[0] * 0.3, at[2] + n[2] * 0.3) + 0.006;
  const total = t - 6;
  if (total > 0) { const r = 0.42 * Math.sqrt(clamp(total / 130, 0, 1)) * Math.min(1, 1.2 - left * 0.4); const reach0 = 0.05 * Math.sqrt(Math.max(0, at[1] - y0) / G); const c: Vec3 = [at[0] + n[0] * reach0 * 0.7, y0, at[2] + n[2] * reach0 * 0.7]; if (r > 0.01) { lying(d, c, 0, r * 0.86, color, 0.72, 0.62); lying(d, c, r * 0.86, r, shade(color), 0.62, 0.15); } }
  if (left <= 0.03) return;
  const speed = 0.05 * Math.sqrt(left);
  const pts: Vec3[] = [];
  for (let i = 0; i <= 16; i++) { const u = Math.min(t, (i / 16) * 60); const y = at[1] + n[1] * speed * u - G * u * u; pts.push([at[0] + n[0] * speed * u, Math.max(y0, y), at[2] + n[2] * speed * u]); if (y <= y0 || u >= t) break; }
  if (pts.length < 2) return;
  const w = 0.016 * (0.55 + 0.45 * left);
  const wob = (i: number) => w * (0.8 + 0.35 * Math.sin(i * 1.7 - f * 1.9)) * (1 + i * 0.05);
  d.ribbon(pts.map((p, i) => d.off(p, 0, wob(i))), pts.map((p, i) => d.off(p, 0, -wob(i))), color, () => 0.9);
  d.ribbon(pts.map((p, i) => d.off(p, 0, wob(i) * 0.6)), pts.map((p, i) => d.off(p, 0, wob(i) * 0.05)), '#ffffff', () => 0.55);
}
const shade = (hex: string): string => { const v = parseInt(hex.slice(1), 16); return `#${[v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(x * 0.72).toString(16).padStart(2, '0')).join('')}`; };
/** The bullet that flies off from something hard. */
export function ricochet(d: Flat, l: Landing, f: number, at: Vec3, n: Vec3, dir: Vec3): void {
  const t = f - l.frame;
  if (!l.stuff.bounces || l.how !== 'bullet' || l.small || t < 0 || t > 2.5) return;
  const q = seeded(l.seed * 5 + 2);
  const w = norm(add(reflect(dir, n), [(q() - 0.5) * 0.5, 0.25 + 0.4 * q(), (q() - 0.5) * 0.5]));
  d.streak(add(at, mul(w, 0.15 + t * 2.2)), add(at, mul(w, 0.8 + t * 2.6)), 0.005, '#fff0c0', 0.8 * (1 - t / 3), 0.5);
}
/** A person who is hit: only dust from the clothes and a few threads. */
export function clothPuff(d: Flat, l: Landing, f: number, at: Vec3): void {
  const n = mul(l.dir, -1);
  dustOf(d, l, f, at, n, l.dir);
  bitsOf(d, l, f, at, n, l.dir, () => -100);
}
export interface Case { at: Vec3; turn: Vec3; r: number; long: number; color: string }
/** Every empty case of a shot on a frame: it jumps out, turns, hops, rolls a little and stays there. */
export function casesOf(s: Shot, f: number, gunAt: (r: Round, f: number) => { at: Vec3; x: Vec3; y: Vec3 } | null, most = 60): Case[] {
  const list: Case[] = [];
  for (const r of s.rounds.slice(-most)) {
    const c = r.gun.out;
    if (!c) continue;
    const born = r.frame + c.late;
    if (f < born) continue;
    const g = gunAt(r, born);
    if (!g) continue;
    const z = cross(g.x, g.y);
    const p = add(g.at, add(mul(g.x, c.at[0]), add(mul(g.y, c.at[1]), mul(z, c.at[2]))));
    const q = seeded(r.seed * 61 + 5);
    // Up and to the right side of the gun, a little back.
    const v = add(mul(z, 0.026 + 0.018 * q()), add(mul(g.x, -0.008 - 0.012 * q()), [0, 0.045 + 0.02 * q(), 0]));
    const floor = s.floor(p[0] + v[0] * 22, p[2] + v[2] * 22) + c.r;
    const m = thrown(p, v, f - born, floor);
    const roll = q() * 6.28;
    list.push({ at: m.at, turn: m.lies ? [0, roll, 0] : [m.air * (0.5 + q() * 0.4), roll, m.air * (0.7 + q() * 0.5)], r: c.r, long: c.long, color: c.color });
  }
  return list;
}
/** Where an arrow, star, knife or stone is after it has arrived: stuck and trembling, or fallen to the ground. */
export function missileAt(r: Round, f: number, floor: Floor, from = r.from): { at: Vec3; way: Vec3; roll: number } {
  const m = r.gunner?.missile ?? missileOf(r.gun.missile!);
  const l = r.landings[0];
  if (f < r.arrive || !l) { const p = roundAt(r, f, from); const spin = (r.gun.spin ?? 0) * (r.arrive - f); return { at: p.at, way: p.way, roll: l && !l.stuff.sticks ? spin : spin * (1 - ramp(f, r.arrive - 1.2, r.arrive)) }; }
  const t = f - l.frame;
  if (l.stuff.sticks && r.gun.missile !== 'stone' && !l.who) {
    const p = placeOf(l, f);
    const [a, b] = sides(p.dir);
    const k = 0.13 * Math.exp(-t / 5.5);
    const way = norm(add(p.dir, add(mul(b, k * Math.sin(t * 2.3)), mul(a, k * 0.4 * Math.sin(t * 1.7)))));
    return { at: add(p.at, mul(p.dir, m.deep)), way, roll: 0 };
  }
  const q = seeded(l.seed * 9 + 4);
  const p = placeOf(l, l.frame);
  const v = add(mul(norm(add(reflect(p.dir, p.normal), mul(p.normal, 0.4))), 0.03 + 0.02 * q()), [0, 0.022, 0]);
  const s = thrown(p.at, v, t, floor(p.at[0] + v[0] * 20, p.at[2] + v[2] * 20) + 0.014);
  const flat = norm([p.dir[0] + (q() - 0.5) * 1.2, 0, p.dir[2] + (q() - 0.5) * 1.2]);
  const w = ramp(t, 0, Math.max(6, s.air), 'linear');
  return { at: s.at, way: norm(lerp3(p.dir, flat, s.lies ? 1 : w)), roll: s.lies ? 0 : s.air * 0.5 };
}
