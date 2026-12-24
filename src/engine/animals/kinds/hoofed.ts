/** Other hoofed animals: goat, sheep, deer, pig and camel. */
import { mergeAnimal, young, type AnimalPart } from '../design.ts';
import { tone } from '../../solid/sculpt.ts';
import { seeded, type Vec3 } from '../../math.ts';
import { HORSE } from './horse.ts';
import { back, belly, layers, patches, socks, spots, whole } from './coats.ts';
import { bothSides, hoop, horns, legs, locks, through } from './bits.ts';

/** A beard under the chin. */
export const beard = (color: string, at: Vec3, long = 0.13, r = 0.026): AnimalPart => ({
  on: 'jaw', color,
  sculpt: (s, i) => locks(s, [[at[0] - r * 0.7, at[1], at[2]], [at[0] + r * 0.7, at[1], at[2]], [at[0], at[1], at[2] + r * 0.4]], () => [0, -long, -long * 0.15], r, i.color, { bend: [0, 0, long * 0.3] }),
});

/** Donkey: a small horse with a large head, long ears, a standing mane, a pale nose and a cross on the back. */
export const DONKEY = mergeAnimal(HORSE, {
  kind: 'donkey', size: 0.8,
  build: {
    trunk: HORSE.build.trunk.map(([p, m, h, u, d]) => [p, m, h * 1.06, u * 0.95, d * 1.08] as const),
    neck: { length: 0.5, angle: 0.72, arch: 0.02 },
    head: { length: 0.56, rings: HORSE.build.head.rings.map(([p, m, h, u, d]) => [p, m, h * 1.14, u * 1.12, d * 1.1] as const) },
    ears: { at: [-0.03, 0.55], length: 0.34, wide: 0.06, up: 1.2, out: 0.36, shape: 'leaf' },
    tail: { length: 0.62, angle: 1.15, curl: 0.3, thick: [0.03, 0.02, 0.016], hair: false, tuft: [0.3, 0.04] },
  },
  coat: { color: '#8f8a8c', belly: '#efe8df', points: null, muzzle: '#f3ece2', mane: '#4a4347', tail: '#4a4347', paint: layers(whole('#8f8a8c', ['tail']), (place, u, v) => { const d = Math.abs(v - 0.5); return (place === 'trunk' && (d < 0.022 || (Math.abs(u - 0.8) < 0.018 && d < 0.2))) ? '#4a4347' : place === 'head' && Math.hypot((u - 0.36) * 1.5, d - 0.17) < 0.1 ? '#f3ece2' : null; }) },
  face: { eyeSize: 0.044, front: 0.6, white: false },
  mane: { kind: 'stand', high: [0.09, 0.12] },
});
export const GOAT = mergeAnimal({
  kind: 'goat', size: 1,
  build: {
    hip: 0.6, withers: 0.58, length: 0.5, track: [0.1, 0.095],
    trunk: [
      [-0.3, 0.02, 0.05, 0.05, 0.08], [-0.21, 0.01, 0.115, 0.11, 0.13], [0, 0.005, 0.145, 0.125, 0.155], [0.3, -0.01, 0.17, 0.125, 0.19],
      [0.62, -0.01, 0.17, 0.125, 0.19], [0.9, 0, 0.14, 0.125, 0.165], [1.12, 0, 0.105, 0.105, 0.13], [1.26, 0, 0.06, 0.065, 0.08],
    ],
    ...legs({ hip: 0.6, withers: 0.58, foot: 0.07, bendF: 0.01, bendH: 0.04 }),
    foreThick: [0.066, 0.036, 0.026, 0.03], hindThick: [0.088, 0.042, 0.027, 0.03],
    foot: { kind: 'cloven', size: 0.042, high: 0.07, color: '#3d3230' },
    neck: { at: [0.05, 0.04], length: 0.3, angle: 0.9, arch: 0.05, rings: [[0, 0, 0.095, 0.1, 0.12], [0.5, 0, 0.07, 0.072, 0.082], [1, 0, 0.06, 0.056, 0.062]] },
    head: {
      length: 0.3, angle: 0.62,
      rings: [[-0.1, 0, 0.04, 0.035, 0.04], [0.03, 0.01, 0.074, 0.062, 0.07], [0.3, 0.01, 0.08, 0.063, 0.076], [0.6, 0, 0.057, 0.045, 0.056], [0.85, 0, 0.052, 0.038, 0.044], [0.99, 0, 0.042, 0.027, 0.032], [1.04, 0, 0.022, 0.015, 0.018]],
      jaw: [0.3, 0.93, 0.034],
    },
    ears: { at: [0.1, 0.55], length: 0.17, wide: 0.04, up: -0.35, out: 1.2, shape: 'hang' },
    tail: { length: 0.13, angle: -0.8, curl: 0.3, thick: [0.03, 0.03, 0.016] },
    reach: 0.2,
  },
  coat: { color: '#fbf6ee', paint: layers(whole('#8a5531', ['neck', 'head']), patches('#8a5531', { seed: 9, amount: 0.22, size: 0.17, on: ['trunk'] })), muzzle: '#fbf6ee', mark: 'blaze', ears: '#8a5531' },
  face: { eye: [0.34, 0.36], eyeSize: 0.031, nose: [0.95, 0.009], front: 0.65, white: true },
  parts: {
    horns: { on: 'head', color: '#a08e78', accent: '#5e5048', sculpt: (s, i) => horns(s, [[0.03, 0.05, 0.035], [0.05, 0.14, 0.01], [0.075, 0.2, -0.07], [0.105, 0.205, -0.15]], 0.021, { color: i.color, tip: i.accent, from: 0.8, rings: 4 }) },
    beard: beard('#fbf6ee', [0, -0.02, 0.15]),
  },
});
export const KID = young(GOAT, 0.12).extend({ kind: 'kid', parts: { horns: null, beard: null } });

/** Wool in soft lumps over the whole body. The lumps follow the rings of the trunk. */
const wool = (color: string): AnimalPart => ({
  on: 'back', color,
  sculpt: (s, i) => {
    const b = i.design.build;
    const r = seeded(31);
    // Middle of the trunk list, which is where the bone `back` sits.
    const mid = (b.trunk[0][0] + b.trunk[b.trunk.length - 1][0]) / 2;
    for (let row = 0; row < 7; row++) {
      const t = -0.2 + (row / 6) * 1.32;
      const end = row === 0 || row === 6;
      const n = end ? 6 : 9;
      for (let k = 0; k < n; k++) {
        const a = ((k + (row % 2) * 0.5) / n) * Math.PI * 2;
        const w = end ? 0.095 : 0.165;
        s.ball([Math.sin(a) * w, 0.0 - Math.cos(a) * w * 0.95, (t - mid) * b.length], 0.083 + 0.014 * r(), { color: k % 3 ? i.color : tone(i.color, -0.03), ink: 0.8 }, { detail: 9 });
      }
    }
  },
});
export const SHEEP = GOAT.extend({
  kind: 'sheep', size: 1,
  build: {
    neck: { angle: 0.7, length: 0.25, rings: [[0, 0, 0.12, 0.12, 0.14], [0.5, 0, 0.1, 0.1, 0.11], [1, 0, 0.075, 0.07, 0.075]] },
    ears: { at: [0.12, 0.7], length: 0.115, wide: 0.034, up: -0.1, out: 1.35, shape: 'leaf' },
    tail: { length: 0.12, angle: 1.1, curl: 0.2, thick: [0.045, 0.045, 0.03] },
  },
  coat: { color: '#3f3638', mark: null, muzzle: '#4b4143', ears: '#3f3638', belly: null, paint: layers(whole('#f7f0e2', ['trunk', 'neck', 'tail'])) },
  face: { eyeColor: '#120d10', white: true },
  parts: {
    horns: null, beard: null, wool: wool('#f7f0e2'),
    cap: { on: 'head', color: '#f7f0e2', sculpt: (s, i) => { for (const [x, y, z, r] of [[0, 0.085, 0.02, 0.05], [0.045, 0.07, -0.005, 0.044], [-0.045, 0.07, -0.005, 0.044], [0, 0.06, -0.04, 0.05]]) s.ball([x, y, z], r, { color: i.color, ink: 0.8 }, { detail: 9 }); } },
  },
});
export const RAM = SHEEP.extend({
  kind: 'ram', size: 1.1,
  parts: { horns: { on: 'head', color: '#c9b18a', accent: '#8f7a5c', sculpt: (s, i) => horns(s, [[0.05, 0.07, 0.01], [0.12, 0.11, -0.06], [0.16, 0.02, -0.12], [0.17, -0.09, -0.05], [0.175, -0.08, 0.06], [0.2, 0.0, 0.08]], 0.036, { color: i.color, tip: i.accent, from: 0.85, rings: 6 }) } },
});

/** Antlers of a stag, in metres from the poll. */
export const antlers = (color = '#a67c52', size = 1): AnimalPart => ({
  on: 'head', color,
  sculpt: (s, i) => bothSides((m) => {
    const p = (x: number, y: number, z: number): Vec3 => m([x * size, y * size, z * size]);
    const tine = (a: Vec3[], r: number) => s.tube(through(a, 9), (t) => r * size * (1 - 0.72 * t), { color: i.color }, { sides: 7 });
    tine([p(0.035, 0.055, 0.02), p(0.11, 0.2, -0.05), p(0.2, 0.36, -0.06), p(0.21, 0.56, 0.02)], 0.023);
    tine([p(0.055, 0.11, 0), p(0.075, 0.16, 0.09), p(0.08, 0.25, 0.14)], 0.017);
    tine([p(0.155, 0.28, -0.06), p(0.2, 0.34, 0.04), p(0.2, 0.44, 0.1)], 0.016);
    tine([p(0.2, 0.38, -0.05), p(0.28, 0.45, -0.09), p(0.32, 0.55, -0.08)], 0.016);
  }),
});
export const DEER = GOAT.extend({
  kind: 'deer', size: 1,
  build: {
    hip: 0.86, withers: 0.84, length: 0.66, track: [0.11, 0.1],
    trunk: [
      [-0.28, 0.02, 0.05, 0.05, 0.08], [-0.2, 0.01, 0.125, 0.12, 0.14], [0, 0.005, 0.155, 0.13, 0.16], [0.32, -0.005, 0.17, 0.13, 0.18],
      [0.64, -0.01, 0.175, 0.135, 0.2], [0.9, 0, 0.15, 0.135, 0.185], [1.1, 0, 0.115, 0.115, 0.145], [1.22, 0, 0.065, 0.07, 0.085],
    ],
    ...legs({ hip: 0.86, withers: 0.84, foot: 0.07, bendF: 0.008, bendH: 0.045 }),
    foreThick: [0.07, 0.035, 0.024, 0.029], hindThick: [0.105, 0.044, 0.026, 0.029],
    neck: { at: [0.05, 0.05], length: 0.46, angle: 1.0, arch: 0.08, rings: [[0, 0, 0.1, 0.105, 0.125], [0.5, 0, 0.072, 0.075, 0.085], [1, 0, 0.06, 0.056, 0.062]] },
    head: { length: 0.31, angle: 0.55 },
    ears: { at: [0.06, 0.5], length: 0.17, wide: 0.05, up: 0.45, out: 1.05, shape: 'leaf' },
    tail: { length: 0.15, angle: 0.7, curl: 0.2, thick: [0.03, 0.034, 0.016] }, reach: 0.25,
  },
  coat: { color: '#c57b3e', belly: '#fff3e0', muzzle: '#fff3e0', mark: null, ears: '#b06a32', tail: '#fff3e0', paint: layers((place, u) => (place === 'trunk' && (u < 0.06 || u > 0.9) ? '#c57b3e' : null), spots('#fff3e0', { rows: 13, size: 0.24, reach: 0.6, long: 0.7, on: ['trunk'] })) },
  face: { eye: [0.36, 0.34], eyeSize: 0.036, tip: 0.02, white: false, brows: false },
  parts: { horns: antlers(), beard: null },
});
export const DOE = DEER.extend({ kind: 'doe', size: 0.92, parts: { horns: null } });
export const FAWN = young(DOE, 0.1).extend({ kind: 'fawn' });

export const PIG = mergeAnimal({
  kind: 'pig', size: 1,
  build: {
    hip: 0.48, withers: 0.46, length: 0.62, track: [0.12, 0.12],
    trunk: [
      [-0.28, 0.02, 0.07, 0.07, 0.1], [-0.2, 0.02, 0.17, 0.17, 0.17], [0, 0.03, 0.225, 0.215, 0.21], [0.32, 0.02, 0.25, 0.23, 0.25],
      [0.66, 0.01, 0.245, 0.225, 0.25], [0.95, 0.01, 0.21, 0.2, 0.21], [1.13, 0.01, 0.16, 0.16, 0.17], [1.25, 0.01, 0.1, 0.1, 0.11],
    ],
    ...legs({ hip: 0.48, withers: 0.46, foot: 0.07, bendF: 0.01, bendH: 0.035 }),
    foreThick: [0.1, 0.058, 0.043, 0.045], hindThick: [0.13, 0.062, 0.045, 0.046],
    foot: { kind: 'cloven', size: 0.05, high: 0.07, color: '#8d5a5c' },
    neck: { at: [-0.04, 0.02], length: 0.29, angle: 0.14, arch: 0, rings: [[0, 0, 0.2, 0.2, 0.205], [0.45, 0, 0.19, 0.19, 0.195], [0.75, 0, 0.168, 0.166, 0.17], [1, 0, 0.15, 0.145, 0.15]] },
    head: {
      length: 0.33, angle: 0.28,
      rings: [[-0.16, 0.01, 0.09, 0.085, 0.09], [0.02, 0.015, 0.15, 0.135, 0.14], [0.3, 0.01, 0.15, 0.125, 0.14], [0.58, 0, 0.1, 0.085, 0.1], [0.8, 0.002, 0.07, 0.062, 0.066], [0.94, 0.004, 0.068, 0.06, 0.062], [1, 0.004, 0.066, 0.058, 0.06]],
      jaw: [0.34, 0.84, 0.05],
    },
    ears: { at: [0.08, 0.45], length: 0.14, wide: 0.065, up: 0.75, out: 0.7, shape: 'point' },
    tail: { length: 0.03, angle: -0.2, curl: 0, thick: [0.014, 0.014, 0.012] },
    reach: 0.16,
  },
  coat: { color: '#f4aeb0', muzzle: '#f4aeb0', ears: '#ea9296' },
  face: { eye: [0.38, 0.42], eyeSize: 0.03, front: 0.8, white: true },
  parts: {
    snout: { on: 'head', color: '#e98a90', accent: '#8f454c', sculpt: (s, i) => { s.ball([0, 0.004, 0.335], [0.076, 0.068, 0.022], { color: i.color }); bothSides((m) => s.ball(m([0.028, 0.008, 0.355]), [0.012, 0.02, 0.006], { color: i.accent, ink: 0 }, { detail: 8 })); } },
    curl: { on: 'hips', color: '#ea9296', sculpt: (s, i) => { const L = i.design.build.length; s.tube(Array.from({ length: 21 }, (_, k): Vec3 => { const t = k / 20; const a = t * Math.PI * 3.2; return [Math.sin(a) * 0.036, 0.07 + Math.cos(a) * 0.036, -L * 0.27 - t * 0.1]; }), (t) => 0.014 * (1 - 0.45 * t), { color: i.color }, { sides: 7 }); } },
  },
});
export const PIGLET = young(PIG, 0.05).extend({ kind: 'piglet' });
export const BOAR = PIG.extend({
  kind: 'boar', size: 1.08,
  coat: { color: '#5e4a40', muzzle: '#4a3931', ears: '#4a3931' }, face: { brows: true },
  build: { neck: { rings: [[0, 0.02, 0.2, 0.22, 0.205], [0.45, 0.02, 0.19, 0.215, 0.195], [0.75, 0.01, 0.17, 0.185, 0.17], [1, 0, 0.152, 0.15, 0.15]] } },
  mane: { high: [0.1, 0.12], kind: 'stand' },
  parts: { snout: { color: '#6d4f45', accent: '#2a1d1b' }, curl: { color: '#4a3931' }, tusks: { on: 'head', color: '#f7efd9', sculpt: (s, i) => horns(s, [[0.06, -0.05, 0.25], [0.095, -0.02, 0.28], [0.1, 0.05, 0.285]], 0.015, { color: i.color }) } },
});

/** Camel humps: a rounded cone of fur on the back. */
const camelHump = (color: string, at: number, size = 1): AnimalPart => ({
  on: 'back', color,
  sculpt: (s, i) => {
    s.lathe([[0.001, 0.4], [0.07, 0.39], [0.14, 0.345], [0.21, 0.255], [0.29, 0.12], [0.38, -0.03], [0.34, -0.1], [0.001, -0.12]].map(([r, y]): [number, number] => [r * size, y * size]), { color: i.color }, { sides: 22, warp: ([x, y, z]) => [x * 0.68, 0.22 + y, at + z * 1.25 - 0.05 * y] });
    locks(s, [-0.06, 0, 0.06].map((z): Vec3 => [0, 0.22 + 0.385 * size, at - 0.02 + z]), (k) => [0, 0.08, (k - 1) * 0.06 - 0.03], 0.028, tone(i.color, -0.3), { ink: 0.7 });
  },
});
export const CAMEL = mergeAnimal({
  kind: 'camel', size: 1,
  build: {
    hip: 1.36, withers: 1.4, length: 0.98, track: [0.15, 0.16],
    trunk: [
      [-0.29, 0, 0.08, 0.08, 0.12], [-0.21, -0.01, 0.17, 0.17, 0.2], [0, 0, 0.225, 0.23, 0.25], [0.3, 0.02, 0.29, 0.27, 0.32],
      [0.6, 0, 0.31, 0.27, 0.36], [0.87, -0.02, 0.275, 0.25, 0.38], [1.07, -0.03, 0.2, 0.2, 0.31], [1.19, -0.04, 0.11, 0.12, 0.18],
    ],
    ...legs({ hip: 1.36, withers: 1.4, foot: 0.12, bendF: 0.006, bendH: 0.03 }),
    foreThick: [0.12, 0.07, 0.052, 0.062], hindThick: [0.16, 0.078, 0.054, 0.062],
    foot: { kind: 'cloven', size: 0.1, high: 0.12, color: '#8c6b48' },
    neck: { at: [0.13, -0.08], length: 0.98, angle: 0.72, arch: -0.75, rings: [[0, 0, 0.15, 0.17, 0.22], [0.3, 0, 0.12, 0.13, 0.16], [0.7, 0, 0.1, 0.105, 0.115], [1, 0, 0.095, 0.095, 0.1]] },
    head: {
      length: 0.46, angle: 0.12,
      rings: [[-0.24, -0.02, 0.065, 0.065, 0.075], [-0.12, -0.01, 0.1, 0.092, 0.11], [0.06, 0.005, 0.115, 0.1, 0.12], [0.27, 0.01, 0.106, 0.086, 0.1], [0.5, -0.008, 0.076, 0.056, 0.07], [0.72, -0.008, 0.078, 0.056, 0.066], [0.92, -0.012, 0.074, 0.05, 0.064], [1.02, -0.018, 0.04, 0.03, 0.04]],
      jaw: [0.3, 0.95, 0.05],
    },
    ears: { at: [0.02, 0.5], length: 0.1, wide: 0.035, up: 0.9, out: 0.9, shape: 'round' },
    tail: { length: 0.5, angle: 1.3, curl: 0.15, thick: [0.03, 0.02, 0.016], tuft: [0.26, 0.04] },
    reach: 0.42,
  },
  coat: { color: '#d8a566', muzzle: '#ecd0a2', tail: '#8c6238', ears: '#c08f52', belly: '#e6bf87' },
  face: { eye: [0.3, 0.45], eyeSize: 0.044, nose: [0.94, 0.012], brows: true, white: true, front: 0.7 },
  parts: {
    hump: camelHump('#d8a566', 0.0),
    crown: { on: 'head', color: '#8c6238', sculpt: (s, i) => locks(s, [-0.04, 0, 0.04].map((x): Vec3 => [x, 0.075, 0.03]), (k) => [(k - 1) * 0.03, 0.05, -0.05], 0.034, i.color) },
  },
});
export const BACTRIAN = CAMEL.extend({
  kind: 'bactrian camel', coat: { color: '#a8713e', muzzle: '#d0a070', belly: '#94602f', ears: '#8c5a2d', tail: '#5e3b1f' },
  parts: { hump: camelHump('#94602f', 0.27, 0.8), hump2: camelHump('#94602f', -0.27, 0.8), crown: { color: '#5e3b1f' } },
});
