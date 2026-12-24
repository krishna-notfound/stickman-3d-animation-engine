/**
 * Cattle: the spotted cow of the West, the humped cow of India, bull, buffalo and calf.
 * All grow out of COW; each lists only what makes it different.
 */
import { mergeAnimal, young, type AnimalChanges, type AnimalPart } from '../design.ts';
import { belly, layers, patches, whole } from './coats.ts';
import { bothSides, horns, legs, locks, through } from './bits.ts';
import type { Vec3 } from '../../math.ts';

/** Horns from the top of the skull. The path is that of the left horn, in metres from the poll. */
export const cattleHorns = (path: Vec3[], r: number, color = '#e9dcc0', end = '#4b3d38'): AnimalPart => ({
  on: 'head', color, accent: end,
  sculpt: (s, i) => {
    horns(s, path, r, { color: i.color, tip: i.accent, from: i.tassel ? 0.5 : 0.62 });
    if (!i.tassel) return;
    // Brass knobs with tassels on the tips, and rings of brass.
    bothSides((m) => {
      const end = m(path[path.length - 1]);
      s.ball(end, r * 0.62, { color: '#e9b93f', shine: 1 }, { detail: 9 });
      s.tube([[end[0], end[1] - r * 0.5, end[2]], [end[0], end[1] - r * 1.6, end[2]], [end[0], end[1] - r * 3.4, end[2]]], (t) => r * (0.32 + 0.38 * t), { color: String(i.tassel), ink: 0.7 }, { sides: 8 });
    });
  },
});
/** Painted horns with tassels, as at an Indian cattle fair: `animal('ox', { look: paintedHorns('#e4573f', '#f2c33d') })`. */
export const paintedHorns = (color = '#e4573f', tip = '#2f9e6b', tassel = '#c8303a'): AnimalChanges => ({ parts: { horns: { color, accent: tip, tassel } as Partial<AnimalPart> } });
/** Curly hair between the horns. */
export const forelock = (color: string, wide = 0.05, long = 0.11): AnimalPart => ({
  on: 'head', color,
  sculpt: (s, i) => locks(s, [-1, -0.33, 0.33, 1].map((x): Vec3 => [x * wide, 0.085, 0.05]), (_, t) => [(t - 0.5) * 0.05, -0.01, long], 0.03, i.color, { bend: [0, -0.035, 0] }),
});
/** The milk bag of a cow, between the hind legs. */
export const udder = (color = '#f0b3a6', size = 1): AnimalPart => ({
  on: 'hips', color,
  sculpt: (s, i) => {
    s.ball([0, -0.36 * size ** 0.3, 0.1], [0.13 * size, 0.1 * size, 0.15 * size], { color: i.color });
    for (const x of [-0.055, 0.055]) for (const z of [0.05, 0.15]) s.tube([[x * size, -0.44, z], [x * size * 1.1, -0.485, z]], 0.017 * size, { color: i.color, ink: 0.6 }, { sides: 7 });
  },
});
/** The hump over the withers of Indian cattle. */
export const hump = (color: string, size = 1): AnimalPart => ({
  on: 'withers', color,
  sculpt: (s, i) => {
    // Steep behind, sloping into the neck, and rooted deep in the back.
    s.lathe([[0.001, 0.31], [0.07, 0.295], [0.125, 0.24], [0.165, 0.15], [0.2, 0.04], [0.23, -0.06], [0.1, -0.1], [0.001, -0.1]].map(([r, y]): [number, number] => [r * size, y * size]), { color: i.color }, { sides: 20, warp: ([x, y, z]) => [x * 0.62, 0.2 + y, z * 1.25 - 0.02 - 0.16 * Math.max(0, y)] });
  },
});
/** Loose skin that hangs from throat to chest. */
export const dewlap = (color: string, size = 1): AnimalPart => ({
  on: 'neck', color,
  sculpt: (s, i) => {
    s.tube(through([[0, -0.2, -0.22], [0, -0.25 * size, -0.1], [0, -0.21 * size, 0.03], [0, -0.13, 0.16]], 12), (t) => 0.03 + 0.045 * Math.sin(t * Math.PI), { color: i.color, ink: 0.8 }, { sides: 9 });
  },
});

export const COW = mergeAnimal({
  kind: 'cow', size: 1,
  build: {
    hip: 1.0, withers: 0.96, length: 0.96, track: [0.17, 0.16],
    trunk: [
      [-0.32, 0.1, 0.1, 0.1, 0.16], [-0.25, 0.05, 0.22, 0.23, 0.26], [-0.04, 0.02, 0.285, 0.28, 0.33], [0.25, -0.02, 0.33, 0.29, 0.4],
      [0.55, -0.02, 0.345, 0.29, 0.41], [0.85, 0, 0.29, 0.29, 0.37], [1.08, 0.01, 0.23, 0.25, 0.32], [1.24, 0.0, 0.13, 0.15, 0.2],
    ],
    ...legs({ hip: 1.0, withers: 0.96, foot: 0.12, bendF: 0.01, bendH: 0.03 }),
    foreThick: [0.115, 0.062, 0.046, 0.05], hindThick: [0.15, 0.072, 0.05, 0.052],
    foot: { kind: 'cloven', size: 0.075, high: 0.12, color: '#4b3d38' },
    neck: { at: [0.08, 0.05], length: 0.48, angle: 0.62, arch: -0.05, rings: [[0, 0, 0.2, 0.22, 0.27], [0.4, 0, 0.145, 0.16, 0.19], [0.8, 0, 0.115, 0.12, 0.135], [1, 0, 0.1, 0.1, 0.11]] },
    head: {
      length: 0.52, angle: 0.55,
      rings: [[-0.06, 0, 0.06, 0.05, 0.06], [0.06, 0.02, 0.125, 0.085, 0.12], [0.32, 0.01, 0.135, 0.095, 0.135], [0.6, 0, 0.1, 0.08, 0.105], [0.82, 0, 0.115, 0.08, 0.09], [0.97, 0, 0.105, 0.065, 0.07], [1.03, 0, 0.055, 0.035, 0.04]],
      jaw: [0.3, 0.93, 0.06],
    },
    ears: { at: [0.1, 0.3], length: 0.2, wide: 0.065, up: 0.05, out: 1.25, shape: 'leaf' },
    tail: { length: 0.85, angle: 1.15, curl: 0.35, thick: [0.032, 0.02, 0.016], tuft: [0.22, 0.05] },
    reach: 0.32,
  },
  coat: {
    color: '#fbf6ee', muzzle: '#f0b3a6', tail: '#2f282c',
    paint: layers(whole('#fbf6ee', ['tail']), patches('#2f282c', { seed: 4, amount: 0.5, size: 0.17, on: ['trunk', 'neck'] }), (place, u, v) => (place === 'head' && u < 0.6 && Math.abs(v - 0.5) > 0.07 && v > 0.12 && v < 0.88 ? '#2f282c' : null)),
  },
  face: { eye: [0.34, 0.42], eyeSize: 0.05, white: true, front: 0.6, nose: [0.95, 0.017], noseColor: '#8a4c48' },
  parts: { horns: cattleHorns([[0.075, 0.07, 0.02], [0.16, 0.1, 0.02], [0.2, 0.19, 0.04]], 0.03), udder: udder() },
});

/** The white cow of India: hump, dewlap, long hanging ears and lyre horns. */
export const ZEBU = COW.extend({
  kind: 'zebu',
  build: { ears: { length: 0.26, wide: 0.07, up: -0.55, out: 1.15, shape: 'hang' }, neck: { angle: 0.68 }, trunk: COW.build.trunk.map(([p, m, h, u, d]) => [p, m, h * 0.9, u, d * 0.92] as const) },
  coat: { color: '#f3ead9', muzzle: '#5a4a48', tail: '#3a2f30', paint: layers(whole('#f3ead9', ['tail']), belly('#fffaf0', { wide: 0.28 })) },
  face: { noseColor: '#2b2226' },
  parts: { horns: cattleHorns([[0.065, 0.075, 0.0], [0.13, 0.2, -0.02], [0.14, 0.33, 0.0], [0.09, 0.44, 0.03]], 0.034, '#8d7c70', '#3a2f30'), hump: hump('#f3ead9'), dewlap: dewlap('#efe4d0'), udder: udder('#eec3b4', 0.85) },
});

/** Heavy in front, small eyes under a curly forelock, wide horns. */
export const BULL = COW.extend({
  kind: 'bull', size: 1.08,
  build: {
    trunk: [
      [-0.3, 0.08, 0.1, 0.1, 0.16], [-0.23, 0.04, 0.21, 0.2, 0.25], [-0.02, 0, 0.27, 0.27, 0.3], [0.25, -0.01, 0.31, 0.29, 0.35],
      [0.55, 0.01, 0.35, 0.33, 0.4], [0.85, 0.04, 0.36, 0.38, 0.42], [1.1, 0.03, 0.29, 0.33, 0.38], [1.28, 0.0, 0.16, 0.2, 0.24],
    ],
    neck: { angle: 0.42, length: 0.44, rings: [[0, 0.03, 0.26, 0.3, 0.32], [0.4, 0.03, 0.21, 0.24, 0.25], [0.8, 0.01, 0.15, 0.17, 0.18], [1, 0, 0.12, 0.12, 0.13]] },
    foreThick: [0.14, 0.075, 0.053, 0.057], hindThick: [0.17, 0.08, 0.054, 0.056], track: [0.17, 0.19],
  },
  coat: { color: '#5b3327', muzzle: '#caa48c', tail: '#2b1a18', paint: whole('#5b3327', ['tail']) },
  face: { eyeSize: 0.042, brows: true },
  parts: { udder: null, horns: cattleHorns([[0.09, 0.06, 0.02], [0.24, 0.07, 0.03], [0.34, 0.15, 0.08], [0.36, 0.27, 0.12]], 0.043), forelock: forelock('#2b1a18', 0.055, 0.12) },
});

/** The bull with a hump that pulls carts and ploughs in India. */
export const OX = ZEBU.extend({
  kind: 'ox', size: 1.05,
  parts: { udder: null, hump: hump('#f3ead9', 1.2), horns: cattleHorns([[0.07, 0.075, 0], [0.17, 0.2, -0.03], [0.2, 0.38, 0], [0.13, 0.55, 0.05]], 0.04, '#8d7c70', '#3a2f30') },
});

/** Water buffalo: slate grey, broad and low, with horns swept back like a sickle. */
export const BUFFALO = COW.extend({
  kind: 'buffalo', size: 1.02,
  build: {
    trunk: [
      [-0.32, 0.06, 0.1, 0.1, 0.16], [-0.25, 0.02, 0.24, 0.23, 0.26], [-0.03, 0, 0.32, 0.29, 0.34], [0.25, -0.03, 0.39, 0.31, 0.44],
      [0.55, -0.03, 0.4, 0.31, 0.45], [0.85, 0, 0.33, 0.3, 0.41], [1.08, 0, 0.25, 0.26, 0.34], [1.24, 0, 0.14, 0.15, 0.2],
    ],
    neck: { angle: 0.3, length: 0.46 }, head: { angle: 0.45 },
    ears: { at: [0.13, 0.12], length: 0.21, wide: 0.07, up: -0.3, out: 1.3, shape: 'hang' },
    foreThick: [0.125, 0.072, 0.056, 0.06], hindThick: [0.165, 0.082, 0.06, 0.062], track: [0.19, 0.18],
  },
  coat: { color: '#4a4650', muzzle: '#2f2b34', tail: '#221e25', socks: '#6b6570', belly: '#5a5561', paint: whole('#4a4650', ['tail']) },
  face: { eyeSize: 0.046, noseColor: '#151217' },
  parts: { horns: cattleHorns([[0.085, 0.065, 0.02], [0.24, 0.07, -0.07], [0.33, 0.13, -0.24], [0.26, 0.24, -0.36]], 0.052, '#6d6468', '#2b262b'), udder: udder('#6f6169', 0.9), forelock: forelock('#2b262b', 0.045, 0.08) },
});

export const CALF = young(COW, 0.15).extend({ kind: 'calf', parts: { horns: null, udder: null } });
export const ZEBU_CALF = young(ZEBU, 0.15).extend({ kind: 'zebu calf', parts: { horns: null, udder: null, dewlap: null, hump: hump('#dccfba', 0.55) } });
