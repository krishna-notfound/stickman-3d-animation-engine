/** What each effect looks like on a frame. Everything depends on the frame of the hit and the frame of the picture, on nothing else. */
import type { Bolt } from '../hero.ts';
import type { Hit } from '../moves.ts';
import type { Tool } from '../blades/tool.ts';
import type { Flat } from './flat.ts';
import { add, clamp, cross3, dot, lerp, lerp3, mul, norm, ramp, seeded, type Vec3 } from './vec.ts';

export interface EffectColors { ink: string; dust: string; spark: string; hot: string; star: string; trail: string; energy: string; fire: string }
export const EFFECT_COLORS: EffectColors = { ink: '#20161a', dust: '#ead9bd', spark: '#ffc93c', hot: '#fffbe6', star: '#ffd84a', trail: '#ffffff', energy: '#4fd8ff', fire: '#ff7a1f' };
const INKED = 0.013;
const out = (u: number) => 1 - (1 - clamp(u, 0, 1)) ** 3;
/** Frames that an effect of this strength lives. */
export const lifeOf = (h: Hit): number => ({ clash: 11, block: 9, punch: 8, kick: 8, slam: 12, fall: 17, crash: 26, step: 12, blast: 14, burn: 18, throw: 8, shot: 6, blade: 6 })[h.kind] + (h.power > 0.8 ? 3 : 0);

/** Sparks where metal meets metal: a white flash, and glowing splinters that fly in an arc and fall. */
export function sparks(d: Flat, h: Hit, f: number, c: EffectColors, amount = 1): void {
  const t = f - h.frame;
  const r = seeded(h.frame * 131 + 7);
  const n = Math.round((7 + 13 * h.power) * amount);
  const life = lifeOf(h);
  const side = norm(cross3(Math.abs(h.dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], h.dir));
  const up = cross3(h.dir, side);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const [wide, fast, late] = [0.4 + r() * 0.9, (0.045 + r() * 0.1) * (0.6 + h.power * 0.7), r()];
    const v = mul(norm(add(mul(h.dir, 0.55), add(mul(side, Math.cos(a) * wide), mul(up, Math.sin(a) * wide + 0.25)))), fast);
    const end = life * (0.55 + 0.45 * late);
    if (t > end) continue;
    const at = (q: number): Vec3 => { const s = 7 * (1 - Math.exp(-q / 7)); return [h.at[0] + v[0] * s, h.at[1] + v[1] * s - 0.0036 * q * q, h.at[2] + v[2] * s]; };
    const w = 0.011 * (1 - (t / end) ** 2) * (0.7 + 0.6 * late);
    const [p, q] = [at(Math.max(0, t - 1.6)), at(t + 0.4)];
    d.streak(p, q, w + INKED * 0.55, c.ink, 1, 0.5).streak(p, q, w, i % 3 ? c.spark : c.hot, 1, 0.5);
  }
  if (t < 3.5) {
    const s = (0.13 + 0.17 * h.power) * [1, 0.8, 0.45, 0.2][Math.floor(t)] * amount;
    const turn = r() * 1.5;
    d.star(h.at, s + INKED, 0.2 + INKED / s / 2, 4, turn, c.ink).star(h.at, s, 0.2, 4, turn, c.hot);
  }
}
/** A blow on a body: a jagged star, and lines that shoot away from it. */
export function impact(d: Flat, h: Hit, f: number, c: EffectColors, amount = 1): void {
  const t = f - h.frame;
  const r = seeded(h.frame * 71 + 3);
  const size = (0.09 + 0.2 * h.power) * amount;
  const life = lifeOf(h);
  if (t < 5) {
    const n = 7 + Math.round(h.power * 4);
    const long = Array.from({ length: n + 1 }, () => 0.72 + r() * 0.5);
    const turn = r() * 6;
    const k = [0.8, 1.12, 1, 0.8, 0.45][Math.floor(t)];
    const at = add(h.at, mul(h.dir, -0.03));
    d.star(at, size * k + INKED * 1.3, 0.56, n, turn, c.ink, (i) => long[i]).star(at, size * k, 0.52, n, turn, c.star, (i) => long[i]);
    if (t < 3) d.star(at, size * k * 0.55, 0.5, n, turn + 0.2, c.hot, (i) => long[i]);
  }
  const lines = 5 + Math.round(h.power * 6);
  for (let i = 0; i < lines; i++) {
    const a = ((i + r() * 0.7) / lines) * Math.PI * 2;
    const far = size * (1.15 + 1.5 * out(t / life)) * (0.8 + r() * 0.5);
    const len = size * 0.75 * (1 - t / life);
    if (len <= 0.01) continue;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    const [p, q] = [d.off(h.at, x * (far + len), y * (far + len)), d.off(h.at, x * far, y * far)];
    d.streak(p, q, 0.0125 * (0.5 + h.power), c.ink, 1, 0.3);
  }
}
/** Round puffs that roll away over the ground, grow, and shrink to nothing. */
export function dust(d: Flat, h: Hit, f: number, c: EffectColors, amount = 1, floor = 0): void {
  const t = f - h.frame;
  const r = seeded(h.frame * 37 + 11);
  const small = h.kind === 'step' || h.kind === 'block';
  const n = Math.max(3, Math.round((small ? 3 : h.kind === 'crash' ? 15 : 9) * (0.5 + 0.6 * h.power) * amount));
  const life = lifeOf(h) * (small ? 1.2 : 1);
  const puffs: { at: Vec3; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + r() * 0.8) / n) * Math.PI * 2;
    const [q, big, late] = [r(), 0.55 + r() * 0.65, 0.7 + r() * 0.3];
    const u = t / (life * late);
    if (u >= 1) continue;
    const go = (0.12 + 0.55 * h.power * (0.5 + q)) * (0.25 + 0.75 * out(u)) * (small ? 0.55 : 1);
    const size = (small ? 0.045 : 0.075 + 0.1 * h.power) * big * (u < 0.22 ? 0.45 + 0.55 * (u / 0.22) : (1 - (u - 0.22) / 0.78) ** 0.7);
    // Flat and wide, more along the way of the fall.
    puffs.push({ at: [h.at[0] + Math.cos(a) * go + h.dir[0] * go * 0.5, floor + size * 0.75 + (0.1 + 0.26 * q) * h.power * out(u) * (small ? 0.4 : 1), h.at[2] + Math.sin(a) * go * 0.7 + h.dir[2] * go * 0.5], r: size });
  }
  puffs.sort((p, q) => dot(p.at, cross3(d.U, d.R)) - dot(q.at, cross3(d.U, d.R)));
  for (const p of puffs) d.disc(p.at, p.r + INKED * Math.min(1, p.r / 0.04), c.ink);
  for (const p of puffs) d.disc(p.at, p.r, shade(c.dust, -0.13));
  for (const p of puffs) d.disc(d.off(p.at, -p.r * 0.13, p.r * 0.15), p.r * 0.82, c.dust);
}
/** Splinters and stones of something that breaks. */
export function chips(d: Flat, h: Hit, f: number, c: EffectColors, amount = 1, floor = 0): void {
  const t = f - h.frame;
  const r = seeded(h.frame * 53 + 29);
  for (let i = 0; i < Math.round(9 * h.power * amount); i++) {
    const a = r() * Math.PI * 2;
    const [fast, up, spin, size] = [0.02 + r() * 0.05, 0.06 + r() * 0.08, (r() - 0.5) * 1.4, 0.018 + r() * 0.026];
    const y = h.at[1] + up * t - 0.0052 * t * t;
    const land = Math.max(0, y - floor);
    if (t > 24) continue;
    const p: Vec3 = [h.at[0] + Math.cos(a) * fast * Math.min(t, (up / 0.0052)), floor + land + size * 0.5, h.at[2] + Math.sin(a) * fast * Math.min(t, up / 0.0052)];
    const k = 1 - ramp(t, 17, 24);
    const q = (s: number): [number, number][] => [[1.5, 0.3], [0.2, 0.9], [-1.4, 0.2], [-0.3, -0.8]].map(([x, z]) => { const b = land > 0 ? spin * t : spin * 9; return [(x * Math.cos(b) - z * Math.sin(b)) * s, (x * Math.sin(b) + z * Math.cos(b)) * s]; });
    d.shape(p, q(size * k + INKED * 0.8 * k), c.ink).shape(p, q(size * k), i % 2 ? '#a9835a' : '#c9a777');
  }
}
/** The white swoosh behind a blade: widest at the tip, gone at its end. */
export function trail(d: Flat, tool: Tool, f: number, c: EffectColors, amount = 1): void {
  const p = tool.trail(f, { frames: 3.6, steps: 8 }).map((q) => ({ ...q, tip: tool.out(q.tip, f), mid: tool.out(q.mid, f) }));
  if (p.length < 3) return;
  const quick = (i: number) => ramp(p[i].speed, 0.1, 0.42) * (1 - p[i].age) * amount;
  const thin = tool.weapon.as === 'arrow' || tool.weapon.as === 'spear';
  const inner = p.map((q) => lerp3(q.tip, q.mid, (thin ? 0.12 : 0.72) * (1 - q.age) ** 0.8));
  d.ribbon(p.map((q) => q.tip), inner, c.trail, (i) => 0.92 * quick(i), (i) => 0.06 * quick(i));
  // A dark line along the outer side, as if drawn with a pen.
  const pen = p.map((q, i) => { const o = norm([q.tip[0] - q.mid[0], q.tip[1] - q.mid[1], q.tip[2] - q.mid[2]]); return add(q.tip, mul(o, 0.011 * (1 - q.age) * (quick(i) > 0 ? 1 : 0))); });
  d.ribbon(p.map((q) => q.tip), pen, c.ink, (i) => 0.9 * quick(i));
}
interface Fire { at: Vec3; size: number; way: Vec3; seed: number; f: number }
/** Tongues of fire that lean away from where they go. Several of them melt into one flame with one line round it. */
export function flames(d: Flat, list: Fire[], c: EffectColors): void {
  const n = 7;
  const live = list.filter((q) => q.size > 0.012);
  const layer = (grow: number, plus: number, k: number, color: string) => {
    for (const q of live) {
      const noise = (i: number) => 0.5 + 0.5 * Math.sin(q.f * (0.5 + 0.11 * k) + i * 2.4 + q.seed * 1.7 + k * 1.1);
      const tail = add([0, 0.85, 0], mul(q.way, -1.5));
      const [tx, ty] = [dot(tail, d.R), dot(tail, d.U)];
      const s = q.size * grow + plus;
      d.shape(q.at, Array.from({ length: n * 4 }, (_, i): [number, number] => {
        const a = (i / (n * 4)) * Math.PI * 2;
        const [x, y] = [Math.cos(a), Math.sin(a)];
        const lean = Math.max(0, x * tx + y * ty);
        // Soft valleys, sharp tips.
        const tip = [1, 0.35, 0, 0.35][i % 4];
        const e = 0.84 + tip * (0.1 + (0.3 + 0.7 * noise(i >> 2)) * (0.12 + 0.62 * lean));
        return [x * s * e + tx * s * 0.2 * lean * tip, y * s * e + ty * s * 0.2 * lean * tip];
      }), color);
    }
  };
  layer(1, INKED, 0, c.ink);
  layer(1, 0, 0, c.fire);
  layer(0.7, 0, 1, '#ffb52e');
  layer(0.4, 0, 2, c.hot);
}
export const flame = (d: Flat, at: Vec3, size: number, way: Vec3, f: number, c: EffectColors, seed = 1): void => flames(d, [{ at, size, way, seed, f }], c);
/** A ball of light with rings and small lightning round it. */
export function orb(d: Flat, at: Vec3, size: number, f: number, c: EffectColors, seed = 1): void {
  if (size < 0.012) return;
  const beat = 1 + 0.07 * Math.sin(f * 1.3 + seed);
  d.disc(at, size * beat + INKED, c.ink).disc(at, size * beat, c.energy).disc(at, size * 0.74 * beat, shade(c.energy, 0.5)).disc(at, size * 0.46, '#ffffff');
  const r = seeded(Math.floor(f / 2) * 97 + seed * 13);
  for (let i = 0; i < 4; i++) {
    let a = r() * Math.PI * 2;
    let q = size * 0.85;
    let p = d.off(at, Math.cos(a) * q, Math.sin(a) * q);
    for (let k = 0; k < 3; k++) { a += (r() - 0.5) * 1.1; q += size * (0.25 + 0.3 * r()); const n = d.off(at, Math.cos(a) * q, Math.sin(a) * q); d.streak(p, n, 0.008, k % 2 ? '#ffffff' : c.energy, 1, 0.8); p = n; }
  }
}
/** Energy or fire from the hands to where it arrives, with a tail behind it. */
export function bolt(d: Flat, b: Bolt, f: number, c: EffectColors): void {
  if (f < b.charge[0] || f > b.arrive + (b.beam ? 8 : 0)) return;
  const size = (0.05 + 0.11 * b.power) * (f <= b.release ? b.size(f) : 1);
  const seed = b.release;
  if (f <= b.release) {
    // Light is drawn in from all sides.
    const r = seeded(seed * 19);
    for (let i = 0; i < 9; i++) { const a = r() * Math.PI * 2; const u = (((f - b.charge[0]) / 9 + r()) % 1 + 1) % 1; const q = lerp(0.42, size * 0.8, u); const at = b.at(f); if (b.size(f) > 0.05) d.streak(d.off(at, Math.cos(a) * (q + 0.09 * (1 - u)), Math.sin(a) * (q + 0.09 * (1 - u))), d.off(at, Math.cos(a) * q, Math.sin(a) * q), 0.007, b.kind === 'fire' ? c.fire : c.energy, 1, 0.4); }
    if (b.kind === 'fire') flame(d, b.at(f), size, [0, 0, 0], f, c, seed); else orb(d, b.at(f), size, f, c, seed);
    return;
  }
  if (b.beam) {
    // From the hands to its head.
    const [p, q] = [b.at(b.release), b.at(Math.min(f, b.arrive))];
    const k = 1 - ramp(f, b.arrive + 2, b.arrive + 8);
    const n = 9;
    const line = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); const w = 0.025 * Math.sin(u * 9 - f * 1.4 + seed); return add(lerp3(p, q, u), [0, w, 0]); });
    if (b.kind === 'fire') { flames(d, line.map((at, i) => ({ at, size: (0.045 + 0.13 * (i / n)) * k * (0.8 + b.power * 0.4), way: b.dir, f: f + i * 1.7, seed: i })), c); return; }
    const band = (w: number, color: string) => d.ribbon(line.map((v) => d.off(v, 0, w * k)), line.map((v) => d.off(v, 0, -w * k)), color, () => 1);
    band(size * 0.62 + INKED, c.ink); band(size * 0.62, c.energy); band(size * 0.34, '#ffffff');
    orb(d, q, size * 1.25 * k, f, c, seed);
    return;
  }
  if (b.kind === 'fire') { flames(d, [5, 4, 3, 2, 1, 0].map((i) => ({ at: b.at(Math.max(b.release, f - i * 0.7)), size: size * 1.1 * (1 - i / 6.5), way: b.dir, f: f - i * 0.7, seed: seed + i })), c); return; }
  for (let i = 5; i >= 1; i--) { const g = f - i * 0.7; if (g <= b.release) continue; const s = size * (1 - i / 6.5); d.disc(b.at(g), s, shade(c.energy, 0.12 * i), 0.8, 0.5); }
  orb(d, b.at(f), size, f, c, seed);
}
/** A ring that runs out from a blow of energy, or over the ground from a fist in it. */
export function ring(d: Flat, h: Hit, f: number, color: string, c: EffectColors, amount = 1): void {
  const u = (f - h.frame) / lifeOf(h);
  if (u < 0 || u >= 1) return;
  const r = (0.12 + 0.75 * h.power * out(u)) * amount;
  const w = 0.055 * (1 - u) ** 1.3;
  const n = 30;
  const ground = h.dir[1] < -0.6 || h.kind === 'crash';
  const at = (q: number, i: number): Vec3 => { const a = (i / n) * Math.PI * 2; return ground ? [h.at[0] + Math.cos(a) * q * 1.4, h.at[1] + 0.015, h.at[2] + Math.sin(a) * q * 1.4] : d.off(h.at, Math.cos(a) * q, Math.sin(a) * q); };
  const band = (a: number, b: number, col: string) => d.ribbon(Array.from({ length: n + 1 }, (_, i) => at(a, i)), Array.from({ length: n + 1 }, (_, i) => at(b, i)), col, () => 1);
  band(r - w - INKED, r + w + INKED, c.ink);
  band(r - w, r + w, color);
}
/** Lighter (above 0) or darker. */
export function shade(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16);
  return `#${[v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(clamp(k < 0 ? x * (1 + k) : x + (255 - x) * k, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
}

export interface EffectList { hits?: Hit[]; bolts?: Bolt[]; arms?: Tool[] }
/** Draws everything that lives on frame `f`. */
export function drawEffects(d: Flat, e: EffectList, f: number, c: EffectColors, amount = 1, floor: (x: number, z: number) => number = () => 0, serious = false): void {
  for (const t of e.arms ?? []) trail(d, t, f, c, amount);
  for (const h of e.hits ?? []) {
    const t = f - h.frame;
    if (t < 0 || t > 40 || (h.missed && h.kind !== 'burn')) continue;
    const y = floor(h.at[0], h.at[2]);
    const low = h.at[1] < y + 0.16;
    if (h.kind === 'fall' || h.kind === 'step' || (h.kind === 'block' && low)) dust(d, h, f, c, amount, y);
    else if (h.kind === 'crash') { if (low) ring(d, h, f, shade(c.dust, 0.3), c, amount); dust(d, { ...h, power: Math.max(0.7, h.power) }, f, c, amount, low ? y : h.at[1] - 0.2); chips(d, h, f, c, amount, y); }
    else if (h.kind === 'clash') { if (t <= lifeOf(h)) sparks(d, h, f, c, amount); }
    else if (h.kind === 'block') { if (!serious && t <= lifeOf(h)) impact(d, { ...h, power: h.power * 0.35 }, f, { ...c, star: c.hot }, amount); }
    else if (h.kind === 'blast' && low) { ring(d, { ...h, kind: 'crash' }, f, c.energy, c, amount * 1.5); dust(d, { ...h, kind: 'crash' }, f, c, amount, y); chips(d, h, f, c, amount, y); }
    else if (h.kind === 'blast') { ring(d, h, f, c.energy, c, amount); if (!serious && t < 9) impact(d, h, f, { ...c, star: shade(c.energy, 0.4) }, amount * 1.2); }
    else if (h.kind === 'burn') { const r = seeded(h.frame * 11); flames(d, Array.from({ length: 5 }, (_, i) => ({ size: Math.max(0, (0.1 + 0.08 * h.power) * (1 - t / lifeOf(h)) * (0.6 + 0.7 * r())) * amount, at: add(h.at, [(r() - 0.5) * 0.25, t * 0.012 + (r() - 0.4) * 0.2, 0]), way: [0, 0, 0] as Vec3, f: f + i * 3, seed: i })), c); }
    else if (h.kind === 'punch' || h.kind === 'kick' || h.kind === 'slam') { if (!serious && t <= lifeOf(h)) impact(d, h, f, c, amount); }
  }
  for (const b of e.bolts ?? []) bolt(d, b, f, c);
}
