/**
 * The solid head: egg-shaped skull, hair, hats, glasses, moustache and beard.
 * Everything is placed by azimuth (0 is the nose) and elevation (0 is ear level) on the skull,
 * in units of the head radius, so hats and hair always sit on the head.
 */
import type * as THREE from 'three';
import type { Build } from '../actor.ts';
import { combedLine, combOf, combTop, FRINGE, fringeAt, fringed, faceSpots, INK, PIGTAIL, type Art, type Look } from '../draw.ts';
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import { custom } from '../custom.ts';
import { hatLine } from '../wear.ts';
import { headWarp, skull } from '../shape.ts';
import { cross, curve, LINE_PAINT, Sculpt, smooth, spread, tone } from './sculpt.ts';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Half-width of the square of face that the texture covers, in head radii. */
export const FACE_SPAN = 0.8;

/** Width of the ink line in head radii. */
const LINE = 0.05;

export function buildSkull(b: Build): THREE.BufferGeometry {
  const size = b.head;
  const s = new Sculpt(size, headWarp(b));
  const wide = size * (b.headWide ?? 1);
  const tall = size * (b.headTall ?? 1);
  const rows = 44;
  const rings: Vec3[][] = [];
  for (let j = 0; j <= rows; j++) {
    const el = -Math.PI / 2 + (Math.PI * j) / rows;
    rings.push(Array.from({ length: 64 }, (_, i) => skull((i / 64) * Math.PI * 2, el)));
  }
  s.rings(rings, { color: '#ffffff' });
  const g = s.build();
  // The face is projected straight on from the front. The back unfolds outside the picture, onto plain skin.
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / wide;
    const y = p.getY(i) / tall;
    const d = Math.hypot(x, y);
    const k = p.getZ(i) >= 0 ? 1 : d < 1e-3 ? 0 : (2 - d) / d;
    uv[i * 2] = k ? (x * k) / FACE_SPAN / 2 + 0.5 : 2;
    uv[i * 2 + 1] = k ? (y * k) / FACE_SPAN / 2 + 0.5 : 2;
  }
  g.setAttribute('uv', new (p.constructor as typeof THREE.BufferAttribute)(uv as never, 2));
  return g;
}

/** Lowest edge of each hat, as an elevation on the skull. Hair above it is kept thin. */
const HAT_LINE: Record<string, number | undefined> = {
  cap: 0.5, beanie: 0.4, bowler: 0.5, tophat: 0.55, police: 0.46, turban: 0.42, cowboy: 0.52, hardhat: 0.46, crown: 0.6, chef: 0.52,
};

/** Hair, hat and everything else that is fixed to the head. */
export function buildGear(look: Look, b: Build, art: Art = {}, droop = 0): THREE.BufferGeometry | null {
  const s = new Sculpt(b.head, headWarp(b), art);
  hair(s, look);
  hat(s, look);
  extras(s, look, droop);
  return s.empty ? null : s.build();
}

// ------------------------------------------------------------------ hair

function hair(s: Sculpt, look: Look): void {
  const H = look.hair;
  if (H.style === 'none' || custom('hair', H.style)) return;
  const own = custom('hat', look.hat.style);
  const line = Math.min(hatLine(look) ?? 9, own ? own.line ?? 0.5 : HAT_LINE[look.hat.style] ?? 9);
  const paint = { color: H.color };
  const covered = line < 2;

  if (H.style === 'bald' && !fringed(H)) {
    // Without `fringe` it keeps this simple shape.
    const a0 = 1.32;
    const f = (r: number) => (u: number, v: number) => {
      const az = lerp(a0, Math.PI * 2 - a0, u);
      const end = Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.35;
      const mid = lerp(0.06, -0.12, Math.sin(Math.PI * u));
      const el = mid + lerp(-0.33, 0.3, v) * (0.35 + 0.65 * end);
      const puff = Math.sin(Math.PI * v) ** 0.5 * end * (0.1 + 0.018 * Math.sin(az * 14));
      return skull(az, el, r > 1 ? 1 + puff : 0.97);
    };
    s.slab(f(2), f(0), paint, 48, 8);
    const w = LINE * s.inkScale;
    const under = (r: number) => (u: number, v: number) => {
      const end = Math.sin(Math.PI * u) ** 0.35;
      return skull(lerp(a0 - w, Math.PI * 2 - a0 + w, u), lerp(0.06, -0.12, Math.sin(Math.PI * u)) + lerp(-0.33, 0.3, v) * (0.35 + 0.65 * end) + (v < 0.5 ? -w : w), r);
    };
    s.slab(under(1.008), under(0.98), LINE_PAINT, 48, 3);
    return;
  }
  if (H.style === 'bald') {
    // A horseshoe of hair from ear to ear round the back, where it goes down to the nape: the same shape as in ink.
    const w = LINE * s.inkScale;
    const round = (r: number, more: number) => (u: number, v: number) => {
      const az = lerp(FRINGE - more, Math.PI * 2 - FRINGE + more, u);
      // The line goes round the whole edge, so it is the same shape a little larger.
      const e = fringeAt(Math.abs(wrap(az)) + more);
      const puff = Math.sin(Math.PI * v) ** 0.5 * e.full * (0.1 + 0.014 * Math.sin(az * 14));
      return skull(az, lerp(e.low - more, e.high + more, v), r > 1.5 ? 1 + puff : r);
    };
    s.slab(round(2, 0), round(0.97, 0), paint, 96, 10);
    s.slab(round(1.008, w), round(0.98, w), LINE_PAINT, 96, 3);
    return;
  }

  const low = H.style === 'long' ? -0.5 : -0.14;
  const nape = H.style === 'long' ? -0.62 : -0.56;
  const comb = combOf(H);
  /** The hairline, all the way round. */
  const edge = (az: number) => {
    const a = Math.abs(az);
    if (comb && a < 1.35) return combedLine(az * comb, low, combTop(look));
    const front = 0.6 + 0.05 * Math.cos(az * 2.2 + 0.6);
    return a < 0.7 ? front : a < 1.3 ? lerp(front, low, smooth(a, 0.7, 1.3)) : lerp(low, nape, smooth(a, 1.4, 2.1));
  };
  const thick = H.style === 'afro' ? 0.05 : H.style === 'curly' ? 0.05 : H.style === 'long' ? 0.085 : 0.08;
  const tuftAt = (az: number) => (H.style === 'short' || H.style === 'spiky' ? 0.045 * Math.abs(Math.sin(az * 5.5 + 0.7)) : 0.02 * Math.sin(az * 9)) * (Math.abs(az) > 1.35 ? 0.7 : comb ? 0 : 1);
  const skirt = (u: number, v: number, r: number) => {
    const az = wrap(u * Math.PI * 2);
    return skull(az, edge(az) - tuftAt(az) + lerp(0.1, -LINE * s.inkScale, v), r);
  };
  const shell = (outer: boolean) => (u: number, v: number) => {
    const az = wrap(u * Math.PI * 2);
    const bottom = edge(az) - tuftAt(az);
    const el = lerp(Math.PI / 2, bottom, v);
    if (!outer) return skull(az, el, 0.97);
    // Combed grooves, and a rounded lip where the hair ends.
    // Combed hair has its grooves along the hairline, and stands a little higher beside the parting.
    const groove = comb && Math.abs(az) < 1.35 ? 0.016 * Math.sin((el - bottom) * 26) * smooth(v, 0.15, 0.6) + 0.035 * smooth(az * comb, -0.62, -0.42) * (1 - smooth(az * comb, -0.3, 0.9)) : 0.014 * Math.sin(az * 11 + el * 3) * smooth(v, 0.15, 0.6);
    const lip = 1 - 0.72 * smooth(v, 0.86, 1);
    let t = (thick + groove + (H.style === 'short' ? 0.05 * smooth(el, 0.4, 1.1) * smooth(Math.cos(az), -0.6, 0.8) : 0)) * lip;
    if (el > line - 0.12) t = Math.min(t, 0.03);
    return skull(az, el, 1 + t);
  };
  s.slab(shell(true), shell(false), paint, 88, 18);
  // Ink on the skin along the hairline. An outline alone would leave a gap where hair lies flat on the head.
  s.slab((u, v) => skirt(u, v, 1.008), (u, v) => skirt(u, v, 0.98), LINE_PAINT, 88, 2);

  if (H.style === 'curly' || H.style === 'afro') {
    const big = H.style === 'afro';
    if (big && !covered) {
      // One large ball behind the face, covered in bumps. The face comes out through the front of it.
      const c: Vec3 = [0, 0.2, -0.33];
      s.ball(c, [1.24, 1.2, 1.18], paint, { detail: 32 });
      for (const d of spread(120)) {
        const p = add(c, [d[0] * 1.2, d[1] * 1.16, d[2] * 1.14]);
        if (p[2] > 0.72 || (p[2] > 0.42 && p[1] < 0.62 && Math.abs(p[0]) < 0.75) || (p[1] < -0.55 && p[2] > 0)) continue;
        s.ball(p, 0.2, { color: H.color, ink: 0.8 }, { detail: 12 });
      }
    } else {
      for (const d of spread(big ? 130 : 105)) {
        const az = Math.atan2(d[0], d[2]);
        const el = Math.asin(d[1]);
        if (el < edge(az) + 0.02 || el > line - 0.2) continue;
        const wob = 0.02 * Math.sin(az * 7 + el * 11);
        s.ball(skull(az, el, big ? 1.12 : 1.05 + wob), big ? 0.24 : 0.185 + wob, { color: H.color, ink: 0.8 }, { detail: 12 });
      }
    }
  }
  if (H.style === 'bun') {
    const el = covered ? 0.1 : 0.98;
    s.ball(skull(Math.PI, el, 1.24), [0.31, 0.29, 0.31], paint, { detail: 20 });
    s.tube(curve(20, (t) => add(skull(Math.PI, el, 1.05), ringAround(skull(Math.PI, el), t, 0.17))), 0.05, { color: tone(H.color, -0.35), ink: 0.5 }, { loop: true, sides: 8 });
  }
  if (H.style === 'long') {
    // A curtain that hangs from the back of the head down over the shoulders.
    const f = (outer: boolean) => (u: number, v: number): Vec3 => {
      const az = lerp(1.12, Math.PI * 2 - 1.12, u);
      const side = Math.abs(u - 0.5) * 2;
      const y = lerp(0.35, -1.42 + 0.22 * side ** 2 + 0.05 * Math.sin(u * 30), v);
      const flare = lerp(0.0, 0.05, v) + 0.1 * Math.sin(v * Math.PI) * 0.4;
      const w = Math.cos(Math.asin(clamp(y, -0.25, 0.9)));
      const groove = 0.018 * Math.sin(u * 46) * smooth(v, 0.1, 0.4);
      // It grows out from under the hair above it, so no seam shows.
      const t = 0.1 * (1 - smooth(side, 0.8, 1) * 0.75) * (1 - 0.6 * smooth(v, 0.9, 1)) * smooth(v, -0.02, 0.24);
      const r = w * (outer ? 1 + t + flare + groove : 0.985 + flare - (v > 0.5 ? 0.03 : 0));
      return [Math.sin(az) * r * (1 - 0.12 * v), y, Math.cos(az) * r * (1 - 0.18 * v) - 0.04 * v];
    };
    s.slab(f(true), f(false), paint, 60, 16);
  }
  if (H.style === 'spiky') {
    const rows: [number, number][] = [[0.8, 9], [0.42, 8], [0.05, 7], [1.2, 5], [1.55, 1]];
    for (const [el0, n] of rows) for (let i = 0; i < n; i++) {
      const front = el0 > 0.6;
      const az = front ? ((i + (el0 > 1 ? 0.3 : 0)) / n) * Math.PI * 2 : lerp(1.45, Math.PI * 2 - 1.45, (i + 0.5) / n);
      if (el0 > line - 0.25) continue;
      const from = skull(az, el0, 0.98);
      const out = norm(add(skull(az, el0 + 0.12), [0, 0.18, 0]));
      const len = 0.5 + 0.07 * Math.sin(i * 2.7 + el0 * 9);
      const side = norm(cross(out, [0.2, 1, 0.1]));
      s.tube(curve(7, (t) => add(from, add(mul(out, t * len), mul(side, 0.07 * t * t * (i % 2 ? 1 : -1))))), (t) => 0.2 * (1 - t) ** 0.85 + 0.008, paint, { sides: 9 });
    }
  }
}

/** A small circle around a direction, for hair ties and knots. */
function ringAround(dir: Vec3, t: number, r: number): Vec3 {
  const d = norm(dir);
  const a = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const b = cross(d, a);
  return add(mul(a, Math.cos(t * Math.PI * 2) * r), mul(b, Math.sin(t * Math.PI * 2) * r));
}

/** Where loose hair and headband ends hang from. They swing around this point. */
export const TAIL_AT = skull(Math.PI, 0.45, 1.02);
/** Where the lock of a pigtail hangs from, 1 the own left and -1 the right. */
export const pigtailAt = (k: number): Vec3 => skull(k * PIGTAIL[0], PIGTAIL[1], 1.06);
/** One pigtail with its band, a piece of its own that swings. */
export function buildPigtail(look: Look, b: Build, k: number): THREE.BufferGeometry | null {
  if (look.hair.style !== 'pigtails') return null;
  const s = new Sculpt(b.head);
  const path = curve(16, (t) => [k * (0.1 + 0.36 * Math.sin(t * 2.3)), 0.1 * Math.sin(t * 3) - 1.05 * t ** 1.35, -0.06 * Math.sin(t * 3)]);
  s.tube(path, (t) => 0.09 + 0.17 * Math.sin(Math.PI * clamp(t * 0.93 + 0.03, 0, 1)) ** 0.8 - 0.05 * t, { color: look.hair.color }, { sides: 14 });
  s.tube(curve(18, (t) => add([k * 0.1, 0, 0], ringAround([k, 0.25, 0], t, 0.1))), 0.055, { color: look.hair.tie ?? look.outfit.accent ?? tone(look.outfit.color, 0.05), ink: 0.5 }, { loop: true, sides: 8 });
  return s.build();
}
/** Ponytail and headband ends, as a separate piece that swings. Null when the character has neither. */
export function buildTail(look: Look, b: Build): THREE.BufferGeometry | null {
  const s = new Sculpt(b.head);
  if (look.hair.style === 'ponytail') {
    const root = sub(skull(Math.PI, 0.42, 1.0), TAIL_AT);
    const path = curve(16, (t) => add(root, [0.03 * Math.sin(t * 5), 0.16 * Math.sin(t * 2.4) - 1.12 * t ** 1.5, -0.1 - 0.52 * Math.sin(t * 2.3) + 0.12 * t]));
    s.tube(path, (t) => 0.1 + 0.15 * Math.sin(Math.PI * clamp(t * 0.92 + 0.02, 0, 1)) ** 0.8 - 0.06 * t, { color: look.hair.color }, { sides: 14 });
    s.tube(curve(18, (t) => add(add(root, [0, 0.03, -0.12]), ringAround([0, 0.35, -1], t, 0.12))), 0.05, { color: look.hair.tie ?? tone(look.outfit.color, 0.05), ink: 0.5 }, { loop: true, sides: 8 });
  }
  if (look.hat.style === 'headband') {
    const at = sub(skull(Math.PI, 0.47, 1.1), TAIL_AT);
    s.ball(at, [0.12, 0.1, 0.09], { color: look.hat.color }, { detail: 12 });
    for (const k of [-1, 1]) {
      const path = curve(10, (t) => add(at, [k * (0.04 + 0.3 * t), 0.05 * Math.sin(t * 3) - (0.5 + 0.12 * k) * t ** 1.3, -0.2 * Math.sin(t * 2.4)]));
      s.tube(path, (t) => 0.05 + 0.05 * t, { color: look.hat.color, ink: 0.8 }, { sides: 10, flat: 0.32, up: [0, 0.35, -1] });
    }
  }
  return s.empty ? null : s.build();
}

// ------------------------------------------------------------------ hats

type P2 = [number, number];
/** Profile of a cap that follows the skull from the crown down to `el`, at `r` times its size. */
function domeProfile(el: number, r: number, inner = 0.99, top = 1): P2[] {
  const p: P2[] = [];
  for (let i = 0; i <= 16; i++) {
    const e = lerp(Math.PI / 2 - 0.02, el, i / 16);
    const q = skull(0, e, r);
    p.push([q[2], q[1] * lerp(top, 1, i / 16)]);
  }
  for (const e of [el - 0.015, el]) {
    const q = skull(0, e, e < el ? (r + inner) / 2 : inner);
    p.push([q[2], q[1]]);
  }
  return p;
}
/** A ring that hugs the head between two elevations. */
function bandProfile(e0: number, e1: number, r: number, inner = 0.98): P2[] {
  const a = (e: number, k: number): P2 => { const q = skull(0, e, k); return [q[2], q[1]]; };
  const m = (e1 - e0) * 0.12;
  return [a(e0, inner), a(e0, r - 0.015), a(e0 + m, r), a((e0 + e1) / 2, r + 0.01), a(e1 - m, r), a(e1, r - 0.015), a(e1, inner)];
}

function hat(s: Sculpt, look: Look): void {
  const T = look.hat;
  if (T.style === 'none' || custom('hat', T.style)) return;
  // Ink under the edge of the hat, where it meets the forehead and hair.
  const low = HAT_LINE[T.style] ?? (T.style === 'headband' ? 0.36 : undefined);
  if (low !== undefined) {
    const e = T.style === 'beanie' ? 0.34 : T.style === 'police' ? 0.42 : T.style === 'crown' ? 0.47 : T.style === 'chef' ? 0.47 : T.style === 'turban' ? undefined : low;
    if (e !== undefined) s.lathe(bandProfile(e - LINE * 0.85 * s.inkScale, e + 0.05, 1.036, 0.97), LINE_PAINT, { loop: true, sides: 48 });
  }
  const accent = T.accent ?? tone(T.color, -0.35);
  const main = { color: T.color };
  const band = (e0: number, e1: number, r: number, color: string, ink = 0.7) => s.lathe(bandProfile(e0, e1, r), { color, ink }, { loop: true, sides: 48 });

  if (T.style === 'cap') {
    s.lathe(domeProfile(0.46, 1.11), main, {
      sides: 72,
      // Six stitched panels.
      warp: (p, az) => mul(p, 1 - 0.012 * Math.exp(-((Math.abs(wrap(az * 6)) / 0.28) ** 2)) * smooth(Math.hypot(p[0], p[2]), 0.05, 0.3)),
    });
    s.ball([0, 1.12, 0], [0.07, 0.04, 0.07], { color: accent, ink: 0.6 }, { detail: 12 });
    const visor = (top: boolean) => (u: number, v: number): Vec3 => {
      const a = lerp(-1.02, 1.02, u);
      const p = skull(a, 0.46, 1.03);
      const reach = v * (0.1 + 0.52 * Math.cos(a * 1.4));
      const arch = 0.1 * Math.cos(a * 1.5);
      const t = 0.035 * (1 - 0.6 * smooth(v, 0.85, 1));
      return [p[0] * (1 + reach * 0.35), p[1] + 0.02 + arch * v - 0.05 * v + (top ? t : -t), p[2] + reach * 1.05];
    };
    s.slab(visor(true), visor(false), { color: accent }, 28, 8);
  } else if (T.style === 'beanie') {
    s.lathe(domeProfile(0.42, 1.13, 0.99, 1.06), main, { sides: 96, warp: (p, az) => mul(p, 1 + 0.016 * Math.sin(az * 18) * smooth(Math.hypot(p[0], p[2]), 0.1, 0.5)) });
    s.lathe(bandProfile(0.34, 0.64, 1.2, 1.0), { color: tone(T.color, 0.12) }, { loop: true, sides: 96, warp: (p, az) => { const k = 1 + 0.012 * Math.sin(az * 24); return [p[0] * k, p[1], p[2] * k]; } });
  } else if (T.style === 'bowler') {
    s.lathe(domeProfile(0.5, 1.15, 0.98, 1.05), main, { sides: 48 });
    band(0.48, 0.66, 1.17, accent);
    brim(s, 0.47, 1.34, T.color, (az) => 0.09 * Math.abs(Math.sin(az)) ** 2);
  } else if (T.style === 'tophat') {
    const y = 0.5;
    s.lathe([[0.02, y + 1.06], [0.7, y + 1.08], [0.8, y + 1.075], [0.83, y + 1.04], [0.82, y + 0.98], [0.8, y + 0.6], [0.8, y + 0.2], [0.86, y], [0.8, y - 0.02], [0.4, y]], main, { sides: 48 });
    s.lathe([[0.79, y + 0.02], [0.9, y + 0.03], [0.905, y + 0.05], [0.87, y + 0.26], [0.86, y + 0.28], [0.79, y + 0.28]], { color: accent, ink: 0.6 }, { sides: 48, loop: true });
    brim(s, 0.5, 1.36, accent, (az) => 0.1 * Math.sin(az) ** 2);
  } else if (T.style === 'police') {
    band(0.42, 0.72, 1.09, accent);
    s.lathe([[0.02, 1.02], [0.6, 1.02], [1.0, 0.98], [1.15, 0.92], [1.2, 0.86], [1.17, 0.8], [0.98, 0.66], [0.86, 0.6], [0.5, 0.6]], main, { sides: 48, warp: (p) => [p[0], p[1] + 0.2 * p[2] * smooth(p[1], 0.62, 0.95) * 0.75, p[2] * 1.02] });
    const visor = (top: boolean) => (u: number, v: number): Vec3 => {
      const a = lerp(-0.95, 0.95, u);
      const p = skull(a, 0.44, 1.06);
      const reach = v * 0.34 * Math.cos(a * 1.5);
      return [p[0] * (1 + reach * 0.25), p[1] - 0.16 * v * Math.cos(a * 1.3) + (top ? 0.03 : -0.03), p[2] + reach];
    };
    s.slab(visor(true), visor(false), { color: INK }, 24, 6);
    const b = skull(0, 0.62, 1.14);
    s.ball(b, [0.15, 0.16, 0.06], { color: '#f2c33d', ink: 0.7 }, { pitch: -0.25, square: 0.15 });
    s.ball(add(b, [0, 0.0, 0.06]), [0.06, 0.06, 0.03], { color: '#fff2b8', ink: 0.3 }, { pitch: -0.25 });
    s.tube(curve(20, (t) => skull(lerp(-1.1, 1.1, t), 0.49, 1.12)), 0.022, { color: '#f2c33d', ink: 0.3 }, { sides: 6 });
  } else if (T.style === 'turban') {
    s.lathe(domeProfile(0.44, 1.14), { color: tone(T.color, -0.12) }, { sides: 40 });
    // Cloth wound round in crossing, tilted loops.
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) {
      const el = 0.46 + i * 0.23;
      const path = curve(47, (t) => {
        const az = (t * Math.PI * 2 * 47) / 48;
        const e = el + 0.13 * Math.cos(az) + k * 0.13 * Math.sin(az) * (1 - i * 0.12);
        return skull(az, Math.min(1.5, e), 1.12 + 0.02 * k * Math.sin(az + i));
      });
      s.tube(path, 0.135 - i * 0.008, { color: k > 0 ? T.color : tone(T.color, 0.1), ink: 0.75 }, { loop: true, sides: 10 });
    }
    s.ball([0, 1.16, -0.05], [0.3, 0.12, 0.3], main);
    s.ball(skull(0, 0.68, 1.27), [0.1, 0.12, 0.05], { color: accent, ink: 0.6 }, { pitch: -0.5 });
  } else if (T.style === 'cowboy') {
    const y = 0.47;
    s.lathe([[0.02, y + 0.8], [0.3, y + 0.86], [0.55, y + 0.88], [0.68, y + 0.8], [0.76, y + 0.6], [0.84, y + 0.25], [0.93, y], [0.6, y - 0.02]], main, {
      sides: 56,
      // Pinched at the front, with a crease along the top.
      warp: (p) => {
        const up = smooth(p[1], y + 0.25, y + 0.85);
        const front = smooth(p[2], -0.5, 0.75);
        return [p[0] * (1 - 0.32 * up * front), p[1] - 0.2 * up * Math.exp(-((p[0] / 0.2) ** 2)) + 0.03 * up * front, p[2] * (1 + 0.06 * up)];
      },
    });
    s.lathe([[0.8, y + 0.02], [0.955, y + 0.04], [0.925, y + 0.2], [0.8, y + 0.2]], { color: accent, ink: 0.6 }, { sides: 48, loop: true });
    brim(s, y, 1.55, T.color, (az) => 0.42 * Math.abs(Math.sin(az)) ** 2.6 - 0.1 * Math.abs(Math.cos(az)) ** 3, (az) => 1 - 0.1 * Math.abs(Math.cos(az)));
  } else if (T.style === 'hardhat') {
    s.lathe(domeProfile(0.46, 1.17), main, { sides: 48 });
    for (const x of [-0.26, 0, 0.26]) s.tube(curve(18, (t) => {
      const a = lerp(0.62, Math.PI - 0.62, t);
      const k = Math.sqrt(1 - x * x) * 1.17;
      return [x * 1.15, Math.sin(a) * k, Math.cos(a) * k];
    }), x ? 0.045 : 0.075, { color: x ? tone(T.color, -0.06) : accent, ink: 0.55 }, { sides: 10 });
    brim(s, 0.43, 1.27, T.color, () => 0, (az) => 1 + 0.16 * smooth(Math.cos(az), 0.2, 1), 0.05);
  } else if (T.style === 'crown') {
    const n = 7;
    const zig = (az: number) => 0.24 + 0.36 * Math.abs(wrap((az * n) / 1)) / Math.PI;
    const wall = (r: number) => (u: number, v: number): Vec3 => {
      const az = u * Math.PI * 2;
      const h = v * zig(az);
      const k = r + 0.2 * h;
      return [Math.sin(az) * k, 0.5 + h, Math.cos(az) * k];
    };
    s.slab(wall(0.95), wall(0.86), main, n * 14, 6);
    s.lathe([[0.86, 0.46], [0.98, 0.46], [1.0, 0.5], [0.99, 0.57], [0.86, 0.57]], { color: tone(T.color, -0.12), ink: 0.7 }, { loop: true, sides: 48 });
    for (let i = 0; i < n; i++) {
      const az = ((i + 0.5) / n) * Math.PI * 2;
      s.ball([Math.sin(az) * 1.03, 1.13, Math.cos(az) * 1.03], 0.065, { color: tone(T.color, 0.3), ink: 0.7 }, { detail: 12 });
      const a = (i / n) * Math.PI * 2;
      s.ball([Math.sin(a) * 1.0, 0.64, Math.cos(a) * 1.0], [0.075, 0.085, 0.05], { color: accent, ink: 0.6 }, { detail: 12, yaw: a });
    }
  } else if (T.style === 'chef') {
    s.lathe([[0.7, 0.46], [0.95, 0.46], [0.97, 0.5], [0.95, 0.95], [0.7, 0.98]], { color: tone(T.color, -0.05) }, { loop: true, sides: 72, warp: (p, az) => { const k = 1 + 0.01 * Math.sin(az * 26); return [p[0] * k, p[1], p[2] * k]; } });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      s.ball([Math.sin(a) * 0.64, 1.2, Math.cos(a) * 0.64], [0.54, 0.42, 0.54], main, { detail: 20 });
    }
    s.ball([0, 1.42, 0], [0.62, 0.4, 0.62], main, { detail: 20 });
  } else if (T.style === 'headband') {
    band(0.36, 0.6, 1.13, T.color, 0.9);
  }
}

/** Flat brim with an edge that can rise and widen around the head. */
function brim(s: Sculpt, y: number, r: number, color: string, rise: (az: number) => number, wide: (az: number) => number = () => 1, t = 0.032): void {
  const p: P2[] = [[0.8, y - t], [1.0, y - t], [r - 0.06, y - t], [r, y - t * 0.4], [r, y + t * 0.4], [r - 0.06, y + t], [1.0, y + t], [0.8, y + t]];
  s.lathe(p, { color }, {
    loop: true, sides: 64,
    warp: (q, az) => {
      const k = smooth(Math.hypot(q[0], q[2]), 0.9, r);
      const w = lerp(1, wide(az), k);
      return [q[0] * w, q[1] + rise(az) * k * k, q[2] * w];
    },
  });
}

/** `droop` 0: the tips point up. 0.5: level. 1: they hang beside the mouth. */
function moustache(s: Sculpt, look: Look, droop: number): void {
  const el = faceSpots(look).mouth + 0.137;
  for (const k of [-1, 1]) {
    const path = (r: number) => curve(14, (t) => skull(k * lerp(0.015, 0.47, t), el - 0.055 * Math.sin(t * Math.PI * 0.95) * (1 - droop) + (0.12 - 0.05 * droop) * smooth(t, 0.65, 1) * (1 - droop) - 0.26 * droop * t * t, r));
    const wide = (t: number) => 0.055 + 0.045 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12)) - 0.045 * smooth(t, 0.55, 1);
    s.tube(path(1.035), wide, { color: look.moustache!, ink: 0.35 }, { sides: 12 });
    s.tube(path(1.012), (t) => wide(t) + 0.036 * s.inkScale, LINE_PAINT, { sides: 12, flat: 0.25, up: [0, 0, 1] });
  }
}
// ------------------------------------------------------------------ glasses, moustache, beard, headset

function extras(s: Sculpt, look: Look, droop: number): void {
  const wire = { color: INK, ink: 0 };
  const spots = faceSpots(look);
  const EYE_AZ = spots.eye;
  const EYE_EL = spots.eyeUp;
  /** Glasses grow with the eyes. */
  const Z = look.face?.size ?? 1;
  const inner = Math.max(0.03, Math.sin(EYE_AZ) - 0.22 * Z);
  const temples = (r: number, y: number) => {
    for (const k of [-1, 1]) s.tube(curve(12, (t) => add(skull(k * lerp(EYE_AZ + 0.27 * Z, 1.62, t), lerp(EYE_EL + y, 0.12, t), lerp(1.07, 1.025, smooth(t, 0, 0.6))), [0, 0, 0])), r, wire, { sides: 6 });
  };
  if (look.glasses && !look.sunglasses) {
    for (const k of [-1, 1]) {
      const c = skull(k * EYE_AZ, EYE_EL, 1.045);
      const yaw = k * 0.26;
      s.tube(curve(31, (t) => {
        const a = (t * Math.PI * 2 * 31) / 32;
        const x = Math.cos(a) * 0.228 * Z;
        return [c[0] + x * Math.cos(yaw), c[1] + Math.sin(a) * 0.22 * Z, c[2] - x * Math.sin(yaw)];
      }), 0.024, wire, { loop: true, sides: 8 });
    }
    s.tube(curve(6, (t) => [lerp(-inner, inner, t), EYE_EL + 0.02 + 0.035 * Math.sin(Math.PI * t), 1.045]), 0.022, wire, { sides: 6 });
    temples(0.02, 0.03);
  }
  if (look.sunglasses) {
    for (const k of [-1, 1]) {
      s.ball(skull(k * (EYE_AZ + 0.005), EYE_EL - 0.015, 1.05), [0.245 * Z, 0.155 * Z, 0.055], { color: '#17131c', ink: 0.45 }, { square: 0.45, yaw: k * 0.3, detail: 28 });
      // A painted streak of light on each lens.
      s.ball(skull(k * (EYE_AZ + 0.005) - 0.07, EYE_EL + 0.05, 1.105), [0.075, 0.018, 0.008], { color: '#8d8a99', ink: 0 }, { yaw: k * 0.3 - 0.05, roll: 0.45, detail: 10 });
    }
    s.tube(curve(6, (t) => [lerp(-inner - 0.01, inner + 0.01, t), EYE_EL + 0.07, 1.06]), 0.03, wire, { sides: 6 });
    temples(0.028, 0.05);
  }
  if (look.eyepatch) {
    s.ball(skull(EYE_AZ, EYE_EL, 1.03), [0.25 * Z, 0.22 * Z, 0.06], { color: '#17131c', ink: 0.4 }, { square: 0.2, yaw: 0.33, detail: 20 });
    const over = look.hair.style === 'none' || look.hair.style === 'bald' ? 1.02 : 1.13;
    s.tube(curve(47, (t) => {
      const az = (t * Math.PI * 2 * 47) / 48;
      const face = smooth(Math.cos(az), -0.2, 0.5);
      return skull(az, 0.12 - 0.42 * Math.sin(az - EYE_AZ) * 0.9, lerp(over, 1.02, face));
    }), 0.03, wire, { loop: true, sides: 6 });
  }
  if (look.headset) {
    const r = HAT_LINE[look.hat.style] ? 1.24 : look.hair.style === 'afro' ? 1.42 : 1.15;
    s.tube(curve(24, (t) => {
      const a = lerp(0.05, Math.PI - 0.05, t);
      return [Math.cos(a) * r, Math.sin(a) * (r + 0.02) + 0.02, 0];
    }), 0.05, { color: '#2a2f42', ink: 0.7 }, { sides: 10, flat: 1.5 });
    for (const k of [-1, 1]) {
      s.ball([k * 1.1, 0.02, 0], [0.13, 0.25, 0.22], { color: '#3c4660' }, { square: 0.3, detail: 20 });
      s.ball([k * 1.0, 0.02, 0], [0.12, 0.28, 0.25], { color: INK, ink: 0.4 }, { square: 0.2, detail: 18 });
    }
    s.tube(curve(14, (t) => skull(lerp(1.42, 0.38, t), lerp(-0.08, -0.52, smooth(t, 0, 1)), lerp(1.12, 1.1, t))), 0.022, wire, { sides: 6 });
    s.ball(skull(0.36, -0.53, 1.1), [0.075, 0.055, 0.055], { color: INK, ink: 0.3 }, { detail: 12 });
  }
  if (look.moustache) moustache(s, look, droop);
  if (look.beard) {
    const A = 1.42;
    const f = (outer: boolean) => (u: number, v: number): Vec3 => {
      const az = lerp(-A, A, u);
      const a = Math.abs(az) / A;
      const top = lerp(-0.6, 0.02, smooth(a, 0.3, 1)) + 0.02 * Math.sin(u * 40);
      const bottom = lerp(-1.3, -0.45, smooth(a, 0.35, 1));
      const el = lerp(top, bottom, v);
      const t = (0.07 + 0.2 * (1 - smooth(a, 0, 0.8)) * smooth(v, 0, 0.7)) * (1 - 0.6 * smooth(v, 0.88, 1)) * (0.45 + 0.55 * smooth(v, 0, 0.16));
      const lump = 0.018 * Math.sin(u * 40) * smooth(v, 0.1, 0.4);
      const p = skull(az, el, outer ? 1 + t + lump : 0.97);
      // The chin of the beard hangs down and forward.
      const hang = (1 - smooth(a, 0, 0.55)) * smooth(v, 0.35, 1);
      return outer ? [p[0], p[1] - 0.16 * hang, p[2] + 0.1 * hang] : p;
    };
    s.slab(f(true), f(false), { color: look.beard }, 60, 14);
    const line = (r: number) => (u: number, v: number) => {
      const a = Math.abs(lerp(-1, 1, u));
      return skull(lerp(-A - 0.05, A + 0.05, u), lerp(-0.6, 0.02, smooth(a, 0.3, 1)) + 0.02 * Math.sin(u * 40) + lerp(LINE * s.inkScale, -0.12, v), r);
    };
    s.slab(line(1.008), line(0.98), LINE_PAINT, 60, 2);
  }
}
