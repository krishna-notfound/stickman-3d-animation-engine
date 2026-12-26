/**
 * How the street, the ring, the Thai boxer, the self defender and the wrestler stand while nothing happens. Whoever sees only the
 * outline has to know the art, so each one has its own hands, its own feet and its own rhythm.
 */
import { clamp } from '../../math.ts';
import { defineStance } from '../stances.ts';

const TAU = Math.PI * 2;
/** Up and down once within `n` frames, at the beginning of every `every` frames, 0 to 1. */
const beat = (t: number, every: number, n: number, late = 0) => { const u = (((t - late) % every) + every) % every; return u < n ? Math.sin((u / n) * Math.PI) : 0; };
/** Something that comes now and then, not like a clock: the place in the row is moved by the seed. */
const now = (t: number, seed: number, every: number, n: number) => { const k = Math.floor(t / every); const off = Math.abs(Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453) % 1; return beat(t - k * every, every, n, off * (every - n)); };

/** Chest out, chin up, one low fist far in front and the other one cocked behind the ear; he rocks from foot to foot and pants. */
defineStance('brawler', {
  front: [-0.17, 0.19, 0.05, 0], back: [0.18, -0.2, 0.75, 0.1], low: 0.05, turn: 0.55, lean: -0.1, hands: { front: [-0.22, 0.3, 0.42], back: [0.36, 0.5, -0.1] },
  elbows: { front: [0.8, -0.7, -0.2], back: [1, 0.1, -0.7] }, alive: 1,
  idle: (t, s) => { const w = t * 0.3 + s * 2; const b = t * 0.21 + s; const rock = Math.sin(t * 0.13 + s); return { body: { h: 0.008 * Math.sin(b) - 0.008, squash: 0.016 * Math.sin(b), shiftF: 0.03 * rock, sway: 0.05 * Math.sin(t * 0.1 + s), twist: 0.09 * Math.sin(t * 0.13 + s + 0.6), headPitch: -0.14, neckF: 0.12, headRoll: 0.05 * rock }, front: [0.03 * Math.cos(w), 0.05 * Math.sin(w), 0.04 * Math.cos(w)], back: [0.03 * Math.cos(w + 2.6), 0.03 * Math.sin(w + 2.6), 0.03 * Math.cos(w + 2.6)] }; },
  glide: { height: 0.075, dip: 0.035 },
});
/** Both fists before the mouth, chin down, on the balls of the feet. The bounce goes from foot to foot, and the head is never where it was. */
defineStance('pugilist', {
  front: [-0.09, 0.2, 0.3, 0.2], back: [0.12, -0.19, 0.95, 0.72], low: 0.085, turn: 0.62, lean: 0.15, twist: 0.1, hands: { front: [-0.1, 0.6, 0.41], back: [0.09, 0.55, 0.32] },
  elbows: { front: [0.3, -1, -0.05], back: [0.35, -1, -0.05] }, alive: 1,
  idle: (t, s) => { const P = 13; const b = Math.abs(Math.sin((t * Math.PI) / P + s)); const rock = Math.sin((t * Math.PI) / P + s); const slow = t * 0.12 + s * 1.7; const jab = now(t, s, 74, 9); return { body: { h: 0.034 * b - 0.02, shiftF: 0.022 * rock, shiftR: 0.012 * rock, sway: 0.1 * Math.sin(slow), neckR: 0.13 * Math.sin(slow + 0.5), neckF: 0.05 + 0.05 * Math.sin(slow * 1.6), headPitch: 0.1, twist: 0.05 * Math.sin(slow) - 0.08 * jab }, front: [0.012 * Math.cos(slow * 2), 0.018 * rock, 0.018 * Math.sin(slow * 2) + 0.09 * jab], back: [0, -0.014 * rock, 0], feet: { front: [0, 0.26 * b], back: [0, 0.16 * b] } }; },
  glide: { height: 0.032, dip: -0.016 },
});
/** Upright, square, forearms like two posts beside the head. The front foot is light and taps; the hands move with it. */
defineStance('nak muay', {
  front: [-0.11, 0.17, 0.1, 0.42], back: [0.12, -0.14, 0.7, 0], low: 0.025, turn: 0.22, lean: -0.02, hands: { front: [-0.18, 0.66, 0.35], back: [0.19, 0.64, 0.28] },
  elbows: { front: [0.75, -1, 0.25], back: [0.75, -1, 0.25] }, alive: 1,
  idle: (t, s) => { const T = 16; const late = (s * 5) % T; const tap = beat(t, T, 7, late); const w = ((t - late) / T) * Math.PI; return { body: { h: 0.006 * Math.sin(w * 2), sway: 0.05 * Math.sin(w), shiftF: -0.025 * tap - 0.012, twist: 0.05 * Math.sin(w), headRoll: -0.03 * Math.sin(w) }, front: [0, 0.028 * Math.sin(w * 2), 0.012 * tap], back: [0, -0.028 * Math.sin(w * 2), 0], feet: { front: [0.055 * tap, 0.3 * tap] } }; },
  glide: { height: 0.11, dip: -0.012 },
});
/** Looks as if he wanted no trouble: upright, both palms open in front of the chest, and they pat the air: easy, easy. */
defineStance('ready hands', {
  front: [-0.11, 0.13, 0.12, 0], back: [0.13, -0.13, 0.5, 0.1], low: 0.02, turn: 0.18, lean: -0.02, hands: { front: [-0.16, 0.44, 0.4], back: [0.17, 0.41, 0.34] },
  elbows: { front: [0.45, -1, -0.2], back: [0.45, -1, -0.2] }, alive: 1,
  idle: (t, s) => { const k = t % 64; const pat = k < 40 ? Math.sin((k / 20) * TAU) * Math.sin((k / 40) * Math.PI) : 0; return { body: { h: 0.004 * Math.sin(t * 0.14 + s) - 0.004, sway: 0.02 * Math.sin(t * 0.07 + s), headYaw: 0.1 * Math.sin(t * 0.045 + s * 2) }, front: [0, -0.035 * pat, 0.012 * pat], back: [0, -0.035 * pat, 0.012 * pat] }; },
  glide: { height: 0.05, dip: 0 },
});
/** Bent far forward, hands at the height of the knees, always circling with the arms, the eyes up. */
defineStance('wrestler', {
  front: [-0.17, 0.19, 0, 0.15], back: [0.19, -0.16, 0.45, 0.4], low: 0.19, turn: 0.15, lean: 0.72, hands: { front: [-0.2, 0.25, 0.42], back: [0.22, 0.19, 0.37] },
  elbows: { front: [0.8, -0.2, -0.7], back: [0.8, -0.2, -0.7] }, alive: 1,
  idle: (t, s) => { const w = t * 0.17 + s * 2; const grab = now(t, s, 58, 12); return { body: { h: 0.018 * Math.sin(w * 2) - 0.012, sway: 0.09 * Math.sin(w), shiftR: 0.05 * Math.sin(w), lean: 0.04 * Math.sin(w * 1.3), neckF: -0.22, headPitch: -0.2 }, front: [0.03 * Math.cos(w * 1.5), 0.05 * Math.sin(w * 1.5) + 0.06 * grab, 0.05 * Math.sin(w) + 0.09 * grab], back: [0.03 * Math.cos(w * 1.5 + 2), 0.05 * Math.sin(w * 1.5 + 2), -0.05 * Math.sin(w)], feet: { front: [0, 0.2 * clamp(Math.sin(w), 0, 1)], back: [0, 0.2 * clamp(-Math.sin(w), 0, 1)] } }; },
  glide: { height: 0.035, dip: 0.03 },
});
