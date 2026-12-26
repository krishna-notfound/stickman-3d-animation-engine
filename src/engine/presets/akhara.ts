/**
 * Clothes for the Indian fighting arts, each a piece of the wardrobe of its own, and five ready fighters who know their art:
 * `role('pehlwan')`, `role('kalari fighter')`, `role('silambam fighter')`, `role('gatka player')`, `role('mass hero')`.
 */
import { defineWearable } from '../custom.ts';
import { character } from '../design.ts';

const PI = Math.PI;
const SKIN = '#fffaf6';
defineWearable('bare chest', { slot: 'torso', color: SKIN, accent: '#c9a58c', tags: ['india', 'sport', 'summer', 'warrior', 'akhara'], about: 'No shirt: only the skin', make: (t) => {
  // The body has the colour of the piece already: nothing is laid over a loincloth.
  t.line([[0, 0.66], [0, 0.4]], t.accent, 0.8);
} });
defineWearable('langot', { slot: 'legs', color: '#d2392b', accent: '#a92a20', tags: ['india', 'sport', 'akhara', 'wrestling', 'history'], about: 'Wrestler\'s loincloth of the akhara, tied tight round the hips', make: (t) => {
  t.band(-0.45, 0.2, t.color).line([[-PI, 0.2], [PI, 0.2]], t.accent, 1).line([[-0.5, 0.2], [-0.14, -0.04]], t.accent, 0.9).line([[0.5, 0.2], [0.14, -0.04]], t.accent, 0.9).trousers(t.color, { length: 0.2, wide: 1.7 });
} });
defineWearable('tied mundu', { slot: 'legs', color: '#fbf4e4', accent: '#c23b2e', tags: ['india', 'kerala', 'warrior', 'history', 'sport'], about: 'White cloth tied short for the kalari, with a broad red band round the waist', make: (t) => {
  t.band(-0.45, 0.16, t.color).trousers(t.color, { length: 0.42, wide: 1.75 });
  t.belt(t.accent, { h: 0.17, wide: 0.05, buckle: false }).line([[-PI, 0.18], [-0.4, 0.15], [0.7, 0.2]], t.tone(t.accent, -0.25), 0.7);
} });
defineWearable('folded lungi', { slot: 'legs', color: '#f3ead6', accent: '#b98a2e', tags: ['india', 'south', 'village', 'mass', 'action'], about: 'Lungi or mundu folded up to the knee and tucked in at the waist: ready for a fight', make: (t) => {
  t.band(-0.1, 0.15, t.color).trousers(t.color, { length: 0.3, wide: 1.5 }).skirt(t.color, { from: 0.16, to: -0.38, flare: 0.05, stripes: t.accent });
  t.cord([[-0.3, 0.16, 0.024], [0, 0.12, 0.032], [0.3, 0.17, 0.024]], 0.02, t.tone(t.color, -0.1), { ink: 0.7 });
} });
defineWearable('open shirt', { slot: 'torso', color: '#26324a', accent: '#f6f1e6', tags: ['everyday', 'mass', 'action', 'hero', 'modern'], about: 'Shirt worn open over a white vest, sleeves rolled up', make: (t) => {
  t.fill().patch([[-0.42, 1.06], [-0.3, 0.5], [-0.24, 0.0], [0.24, 0.0], [0.3, 0.5], [0.42, 1.06]], t.accent, 0.7).line([[-0.16, 0.98], [0, 0.88], [0.16, 0.98]], t.tone(t.accent, -0.25), 0.7);
  t.collar(t.tone(t.color, 0.1)).sleeves(t.color, { length: 0.46, wide: 1.25 });
} });

/** Ready fighters. They are roles too, and they bring their art and their level along. */
export const AKHARA = {
  pehlwan: character({ build: { waist: 0.2, chest: 0.155, depth: 0.135 }, skin: SKIN, hair: { style: 'short', color: '#241a18' }, moustache: '#17120f', wear: [{ style: 'bare chest' }, { style: 'langot' }], fights: { arts: ['kushti'], level: 'expert' } } as never),
  'kalari fighter': character({ build: { waist: 0.15, chest: 0.122, depth: 0.105 }, skin: SKIN, hair: { style: 'short', color: '#1f1716' }, wear: [{ style: 'bare chest' }, { style: 'tied mundu' }], fights: { arts: ['kalaripayattu'], level: 'expert' } } as never),
  'silambam fighter': character({ build: 'thin', skin: SKIN, hair: { style: 'curly', color: '#1f1716' }, hat: { style: 'headband', color: '#e0962c' }, wear: [{ style: 'bare chest' }, { style: 'dhoti', color: '#f7e3a8', accent: '#c2662d' }, { style: 'sash belt', color: '#b0392e' }], fights: { arts: ['silambam'], level: 'expert' } } as never),
  'gatka player': character({ skin: SKIN, hair: { style: 'short', color: '#241a18' }, wear: [{ style: 'long kurta', color: '#2f62b0', accent: '#f2c33d' }, { style: 'trousers', color: '#fbf7ee', wide: 1.4 }, { style: 'sash belt', color: '#f0a32e' }], fights: { arts: ['gatka'], level: 'expert' } } as never),
  'mass hero': character({ build: { waist: 0.168, chest: 0.14, depth: 0.118 }, hair: { style: 'curly', color: '#17120f' }, sunglasses: true, wear: [{ style: 'open shirt' }, { style: 'folded lungi' }], fights: { arts: ['mass hero'], level: 'master' } } as never),
};
