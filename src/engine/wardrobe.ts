/**
 * The wardrobe: ready-made clothes and accessories. Wear them with `wear: [{ style: 'scarf', color: '#c23b32' }]`.
 * Each one is made with the same `defineWearable` you would use, so any of them is a good starting point to copy.
 */
import { customNames, custom, defineWearable, type Slot } from './custom.ts';
import { HATS, OUTFITS } from './draw.ts';
import { lerp, type Vec3 } from './math.ts';
import { curve } from './solid/sculpt.ts';
import { sway } from './tailor.ts';

/** Points for a closed loop: `u` runs from 0 up to, but not including, 1. */
const around = (n: number, fn: (u: number) => [number, number, number]): [number, number, number][] => Array.from({ length: n }, (_, i) => fn(i / n));

const PI = Math.PI;
const GOLD = '#f2c33d';

// ================================================================= torso
defineWearable('tshirt', { slot: 'torso', color: '#e4573f', accent: '#fff3df', tags: ['everyday', 'sport'], about: 'T-shirt. Options: logo, text', make: (t) => {
  t.fill().sleeves(t.color, { length: 0.42, wide: 1.25 }).collar(t.tone(t.color, -0.12), 'stand');
  if (t.options.logo) t.logo(t.option('logo', 'star'), { h: 0.58, size: 0.13 });
  if (t.options.text) t.text(t.option('text', ''), { h: 0.55, size: t.option('size', 0.075) });
} });
defineWearable('jersey', { slot: 'torso', color: '#2c6fd1', accent: '#ffffff', tags: ['sport'], about: 'Team shirt with a number. Option: number', make: (t) => {
  t.fill().band(0.86, 1.1).pinstripes(8, t.tone(t.color, 0.14), 1.2).sleeves(t.color, { length: 0.45, wide: 1.25 }).text(String(t.option('number', 7)), { h: 0.52, size: 0.15 }).text(String(t.option('number', 7)), { h: 0.52, size: 0.19, az: PI });
} });
defineWearable('striped tee', { slot: 'torso', color: '#fdf6ea', accent: '#2c4a86', tags: ['everyday', 'sea'], about: 'Sailor-striped shirt with long sleeves', make: (t) => { t.fill().stripes(6).sleeves(t.color, { length: 0.88 }).collar(t.color, 'stand'); } });
defineWearable('checked shirt', { slot: 'torso', color: '#c94b32', accent: '#7a2418', tags: ['farm', 'everyday'], about: 'Checked shirt with rolled sleeves', make: (t) => {
  t.fill().checks(6).line([[0, 0], [0, 0.86]]).collar(t.tone(t.color, 0.1)).buttons('#fff3df', { az: 0.07 }).sleeves(t.color, { length: 0.6, wide: 1.1 });
} });
defineWearable('school shirt', { slot: 'torso', color: '#ffffff', accent: '#2c4a86', tags: ['school', 'office'], about: 'White shirt and tie', make: (t) => {
  t.fill().line([[0, 0], [0, 0.9]], undefined, 0.6).collar(t.color).pocket(0.62, 0.62, { wide: 0.45, tall: 0.14 }).sleeves(t.color, { length: 0.5, wide: 1.2 });
  t.tie(t.accent);
} });
defineWearable('sweater', { slot: 'torso', color: '#2f7f6b', accent: '#f6e3b8', tags: ['winter', 'everyday'], about: 'Knitted jumper with a patterned band', make: (t) => {
  t.fill().band(0, 0.1, t.tone(t.color, -0.15)).band(0.48, 0.72).sleeves(t.color, { length: 0.93, wide: 1.2 }).collar(t.color, 'turtle');
  for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2 - PI; t.patch([[a, 0.6], [a + 0.22, 0.7], [a + 0.44, 0.6], [a + 0.22, 0.5]], t.tone(t.color, -0.1), 0); }
} });
defineWearable('dress', { slot: 'torso', color: '#e0567f', accent: '#fff0dc', tags: ['party', 'everyday'], about: 'Knee-length dress. Options: length, dots', make: (t) => {
  t.fill();
  if (t.option('dots', true)) t.dots(t.accent, 0.011, 5);
  t.skirt(t.color, { from: 0.28, to: -t.option('length', 0.42), flare: 0.13, pleats: 9, hem: t.accent }).belt(t.accent, { h: 0.27, wide: 0.032, buckle: false }).sleeves(t.color, { length: 0.26, wide: 1.45 }).collar(t.accent, 'stand');
} });
defineWearable('gown', { slot: 'torso', color: '#4b3aa0', accent: '#f2c33d', tags: ['royal', 'fantasy', 'party'], about: 'Floor-length gown with gold trim', make: (t) => {
  t.fill().vneck(t.tone(t.color, 0.35), 0.24, 0.5).skirt(t.color, { from: 0.3, to: -0.98, flare: 0.2, pleats: 11, hem: t.accent }).belt(t.accent, { h: 0.29, wide: 0.035, buckle: false }).sleeves(t.color, { length: 0.9, wide: 1.25 }).collar(t.accent, 'stand');
} });
defineWearable('robe', { slot: 'torso', color: '#6a4bb5', accent: '#f2c33d', tags: ['fantasy', 'monk', 'history'], about: 'Long loose robe with wide sleeves. Option: stars', make: (t) => {
  t.fill().patch([[-0.16, 1.05], [-0.16, -0.05], [0.16, -0.05], [0.16, 1.05]], t.tone(t.color, -0.2), 0.6);
  if (t.option('stars', false)) for (const [a, h] of [[0.7, 0.75], [-0.6, 0.55], [1.5, 0.45], [-1.6, 0.8], [2.6, 0.6], [-2.5, 0.35]]) t.logo('star', { az: a, h, size: 0.075 });
  t.skirt(t.color, { from: 0.2, to: -0.95, flare: 0.12, pleats: 7, hem: t.accent }).belt(t.accent, { h: 0.2, wide: 0.03, buckle: false }).sleeves(t.color, { length: 0.92, wide: 1.6 }).collar(t.accent, 'stand');
} });
defineWearable('long kurta', { slot: 'torso', color: '#f3ead8', accent: '#c2662d', tags: ['india', 'village', 'festival'], about: 'Knee-length kurta with an embroidered front', make: (t) => {
  t.fill().patch([[-0.15, 1.05], [-0.15, 0.5], [0, 0.44], [0.15, 0.5], [0.15, 1.05]], t.tone(t.color, 0.3), 0.6).line([[0, 0.95], [0, 0.55]], t.accent, 0.6);
  t.skirt(t.color, { from: 0.14, to: -0.42, flare: 0.05, hem: t.accent }).buttons(t.accent, { from: 0.6, to: 0.8, count: 3, az: 0 }).collar(t.tone(t.color, -0.06), 'stand').sleeves(t.color, { length: 0.86, wide: 1.2 });
} });
defineWearable('sari', { slot: 'torso', color: '#c2264e', accent: '#f2c33d', tags: ['india', 'festival', 'village'], about: 'Sari: blouse, pleated skirt and a draped end over the shoulder', make: (t) => {
  const blouse = t.option('blouse', t.tone(t.accent, -0.18));
  t.fill(blouse).band(-0.1, 0.42, '#c98a5e').band(-0.1, 0.26, t.color);
  t.sleeves(blouse, { length: 0.34, wide: 1.2 }).skirt(t.color, { from: 0.26, to: -0.98, flare: 0.075, pleats: 14, hem: t.accent }).sash(t.color, { wide: 0.17, side: -1 });
  // The gold edge of the drape, and its loose end down the back.
  let end: (from: number, to: number) => [(u: number, v: number) => Vec3, (u: number, v: number) => Vec3] = () => [() => [0, 0, 0], () => [0, 0, 0]];
  t.cord(around(40, (u) => { const a = u * PI * 2; return [a, 0.52 + 0.36 * Math.sin(a) - 0.17, 0.016]; }), 0.0085, t.accent, { ink: 0.3, loop: true });
  t.solid?.slab(...((): [(u: number, v: number) => Vec3, (u: number, v: number) => Vec3] => {
    // Over the hip it lies on the skirt and goes with it, so that it does not stand out like a board when she bends or sits.
    const f = (off: number, from: number, to: number) => (u: number, v0: number): Vec3 => { const v = lerp(from, to, v0); const p = t.on(PI - 0.35 - u * 0.75, Math.max(0.1, 0.92 - v * 1.0), off + 0.03 * v); return [p[0], p[1] - Math.max(0, v - 0.82) * 1.0, p[2]]; };
    end = (from, to) => [f(0.03, from, to), f(0.018, from, to)];
    return end(0, 0.74);
  })(), { color: t.color, ink: 0.8 }, 10, 8);
  if (t.solid) { t.solid.hang = true; t.solid.slab(...end(0.72, 1.12), { color: t.color, ink: 0.8 }, 10, 5); t.solid.slab(...end(1.1, 1.17), { color: t.accent, ink: 0.7 }, 10, 3); t.solid.hang = false; }
} });
defineWearable('tunic', { slot: 'torso', color: '#5b7a3a', accent: '#8a5a34', tags: ['history', 'fantasy', 'forest'], about: 'Belted tunic with a short skirt', make: (t) => {
  t.fill().vneck('#f1e3b2', 0.2, 0.32).line([[-0.14, 0.92], [0.14, 0.86]], t.accent, 0.8).line([[0.14, 0.92], [-0.14, 0.86]], t.accent, 0.8).skirt(t.color, { from: 0.18, to: -0.26, flare: 0.07, pleats: 8 }).belt(t.accent, { h: 0.2, pouch: t.tone(t.accent, -0.1) }).sleeves(t.tone(t.color, 0.16), { length: 0.84, wide: 1.1 });
} });
defineWearable('toga', { slot: 'torso', color: '#fbf7ee', accent: '#8c2f4f', tags: ['history'], about: 'White toga with a coloured edge', make: (t) => { t.fill().skirt(t.color, { from: 0.2, to: -0.72, flare: 0.08, pleats: 9, hem: t.accent }).sash(t.color, { wide: 0.15 }).cord(around(40, (u) => { const a = u * PI * 2; return [a, 0.52 - 0.36 * Math.sin(a) - 0.15, 0.014]; }), 0.009, t.accent, { ink: 0.3, loop: true }); } });
defineWearable('plate armour', { slot: 'torso', color: '#b9c2d0', accent: '#c9342f', tags: ['history', 'fantasy', 'warrior'], about: 'Shining breastplate, shoulder plates and mail', make: (t) => {
  t.fill(t.color).band(0, 0.24, t.tone(t.color, -0.4)).logo(t.option('logo', 'cross'), { h: 0.62, size: 0.12 });
  t.belt('#6b4a34', { h: 0.24 }).sleeves(t.tone(t.color, -0.3), { length: 0.93, wide: 1.05 }).trousers(t.tone(t.color, -0.3), { length: 0.96 }).shoes(t.tone(t.color, -0.2), 1.35);
  const s = t.solid;
  if (s) for (const k of [-1, 1]) for (let i = 0; i < 3; i++) s.ball(t.on(k * PI * 0.5, 0.88 - i * 0.075, 0.014 + i * 0.01), [0.05, 0.034, 0.072 - i * 0.006], { color: t.color, shine: 0.9, ink: 0.7 }, { roll: -k * 0.55, detail: 18 });
  t.skirt(t.tone(t.color, -0.2), { from: 0.14, to: -0.16, flare: 0.05, pleats: 12 }).collar(t.color, 'stand');
} });
defineWearable('spacesuit', { slot: 'torso', color: '#f4f6fa', accent: '#e8843c', tags: ['space', 'future'], about: 'Padded suit with a control panel', make: (t) => {
  t.fill().band(0.3, 0.36, t.accent).patch([[-0.6, 0.44], [0.6, 0.44], [0.6, 0.74], [-0.6, 0.74]], '#3c4660').logo('circle', { az: 1.3, h: 0.72, size: 0.05 });
  t.buttons('#ff5d5d', { az: -0.35, from: 0.62, count: 1, size: 0.015 }).buttons('#5dff9b', { az: 0, from: 0.62, count: 1, size: 0.015 }).buttons('#ffd23f', { az: 0.35, from: 0.62, count: 1, size: 0.015 });
  t.sleeves(t.color, { length: 0.95, wide: 1.65 }).trousers(t.color, { length: 0.97, wide: 1.6 }).gloves(t.accent, 1.45).boots('#8b93a8', { size: 1.7, tall: 0.125, radius: 0.04, flare: 0.004, shine: 0.3 }).collar('#8b93a8', 'turtle').belt('#8b93a8', { h: 0.12, buckle: false });
} });
defineWearable('hero suit', { slot: 'torso', color: '#2456c9', accent: '#ffd23f', tags: ['hero'], about: 'Hero costume with a badge, briefs and tights. Options: logo, trunks', make: (t) => {
  const trunks = t.option('trunks', '#d8324a');
  t.fill().band(-0.1, 0.17, trunks).patch([[-0.62, 0.86], [0.62, 0.86], [0.36, 0.58], [0, 0.42], [-0.36, 0.58]], t.accent, 0.9).logo(t.option('logo', 'bolt'), { h: 0.7, size: 0.13, color: trunks });
  t.belt(t.accent, { h: 0.18, buckle: '#ffffff' }).sleeves(t.color, { length: 0.97, wide: 0.95 }).trousers(t.color, { length: 0.97, wide: 0.95 }).gloves(trunks, 1.2).shoes(trunks, 1.35);
} });
defineWearable('prison stripes', { slot: 'torso', color: '#f3f1ec', accent: '#2b2a35', tags: ['villain', 'comedy'], about: 'Striped jail clothes with a number', make: (t) => { t.fill().stripes(5).sleeves(t.color, { length: 0.9, wide: 1.15 }).trousers(t.color, { length: 0.94, wide: 1.15 }).panel(0.35, 0.95, 0.58, 0.7, '#ffffff'); } });
defineWearable('scrubs', { slot: 'torso', color: '#4fb3a8', accent: '#ffffff', tags: ['hospital', 'job'], about: 'Medical scrubs', make: (t) => { t.fill().vneck('#fffaf6', 0.17, 0.42).pocket(0.6, 0.55).sleeves(t.color, { length: 0.45, wide: 1.35 }).trousers(t.color, { length: 0.95, wide: 1.2 }); } });
defineWearable('leotard', { slot: 'torso', color: '#ff8fb8', accent: '#ffffff', tags: ['dance', 'stage'], about: 'Ballet top with a tutu', make: (t) => { t.fill().vneck('#fffaf6', 0.16, 0.6).skirt(t.tone(t.color, 0.35), { from: 0.22, to: -0.02, flare: 0.2, pleats: 16 }).skirt(t.color, { from: 0.26, to: 0.06, flare: 0.16, pleats: 14 }).trousers('#ffd9e6', { length: 0.97, wide: 0.9 }); } });

// ================================================================= over the shirt
defineWearable('blazer', { slot: 'over', color: '#26324f', accent: '#f2c33d', tags: ['office', 'rich', 'school'], about: 'Open blazer with lapels and a pocket square', make: (t) => { t.fill(t.color, { open: 0.3 }).collar(t.tone(t.color, 0.12), 'lapels').buttons(t.accent, { az: 0.44, from: 0.3, to: 0.42, count: 2 }).pocket(0.95, 0.2, { wide: 0.6, tall: 0.05 }).panel(0.75, 1.1, 0.66, 0.71, t.accent, 0.012).sleeves(t.color, { length: 0.92, wide: 1.2 }); } });
defineWearable('leather jacket', { slot: 'over', color: '#2b2730', accent: '#c9ccd6', tags: ['cool', 'biker', 'night'], about: 'Biker jacket with a zip', make: (t) => {
  t.fill(t.color, { open: 0.34 }).band(0, 0.08, t.tone(t.color, -0.3)).collar(t.tone(t.color, 0.12), 'lapels').line([[0.75, 0.22], [1.1, 0.4]], t.accent, 1.3).line([[-0.75, 0.22], [-1.1, 0.4]], t.accent, 1.3).sleeves(t.color, { length: 0.94, wide: 1.25 });
  for (const k of [-1, 1]) t.cord([[k * 0.35, 0.02, 0.012], [k * 0.35, 0.3, 0.012], [k * 0.35, 0.58, 0.012]], 0.006, t.accent, { shine: 1, ink: 0.3 });
} });
defineWearable('trench coat', { slot: 'over', color: '#b58a55', accent: '#6b4a34', tags: ['detective', 'winter', 'mystery'], about: 'Long belted coat', make: (t) => { t.fill(t.color, { open: 0.2 }).skirt(t.color, { from: 0.16, to: -0.62, flare: 0.09, open: 0.22 }).collar(t.tone(t.color, 0.1), 'lapels').buttons(t.accent, { az: 0.42, from: 0.32, to: 0.5, count: 2, size: 0.014 }).buttons(t.accent, { az: -0.42, from: 0.32, to: 0.5, count: 2, size: 0.014 }).belt(t.accent, { h: 0.2 }).sleeves(t.color, { length: 0.94, wide: 1.35 }); } });
defineWearable('hi-vis vest', { slot: 'over', color: '#ff8a1f', accent: '#f4f7d0', tags: ['job', 'road', 'building'], about: 'Bright safety vest', make: (t) => { t.fill(t.color, { open: 0.12 }); for (const h of [0.24, 0.5]) for (const k of [-1, 1]) t.patch([[k * 0.12, h - 0.045], [k * PI, h - 0.045], [k * PI, h + 0.045], [k * 0.12, h + 0.045]], t.accent, 0.4); for (const k of [-1, 1]) t.patch([[k * 0.62, 0.5], [k * 0.86, 0.5], [k * 0.86, 1.05], [k * 0.62, 1.05]], t.accent, 0.4); } });
defineWearable('bandhgala', { slot: 'over', color: '#7a3b1e', accent: '#f2c33d', tags: ['india', 'festival', 'politics'], about: 'Sleeveless buttoned jacket with a stand collar', make: (t) => { t.fill().line([[0, 0], [0, 0.95]]).collar(t.color, 'stand').buttons(t.accent, { az: 0.08, from: 0.18, to: 0.86, count: 5 }).pocket(0.65, 0.62, { wide: 0.45, tall: 0.05 }).panel(0.5, 0.78, 0.64, 0.7, '#ffffff', 0.012); } });
defineWearable('cardigan', { slot: 'over', color: '#c98a9e', accent: '#fff3df', tags: ['granny', 'winter', 'everyday'], about: 'Soft open cardigan', make: (t) => { t.fill(t.color, { open: 0.22 }).pocket(0.85, 0.2, { wide: 0.6, tall: 0.18 }).pocket(-0.85, 0.2, { wide: 0.6, tall: 0.18 }).buttons(t.accent, { az: 0.36, from: 0.2, to: 0.7, count: 3, size: 0.014 }).sleeves(t.color, { length: 0.9, wide: 1.4 }); } });
defineWearable('poncho', { slot: 'over', overArms: true, color: '#d9693f', accent: '#f6e3b8', tags: ['travel', 'desert'], about: 'Striped blanket worn over the shoulders', make: (t) => { t.skirt(t.color, { from: 0.94, to: 0.12, flare: 0.1, stripes: t.accent }); } });
defineWearable('shawl', { slot: 'over', overArms: true, color: '#a8343f', accent: '#f2c33d', tags: ['india', 'granny', 'winter', 'village'], about: 'Warm shawl round the shoulders', make: (t) => { t.skirt(t.color, { from: 0.94, to: 0.4, flare: 0.055, open: 0.14, hem: t.accent }); } });

// ================================================================= waist and legs
defineWearable('trousers', { slot: 'legs', color: '#3f4a63', tags: ['everyday', 'office'], about: 'Long trousers. Options: length, wide', make: (t) => { t.band(-0.1, 0.13, t.color).line([[-PI, 0.13], [PI, 0.13]]).trousers(t.color, { length: t.option('length', 0.95), wide: t.option('wide', 1.1) }); } });
defineWearable('shorts', { slot: 'legs', color: '#3565a8', tags: ['kid', 'summer', 'sport', 'school'], about: 'Knee-length shorts', make: (t) => { t.band(-0.1, 0.13, t.color).line([[-PI, 0.13], [PI, 0.13]]).trousers(t.color, { length: 0.46, wide: 1.5 }); } });
defineWearable('skirt', { slot: 'legs', color: '#3565a8', tags: ['school', 'everyday'], about: 'Pleated skirt. Option: length', make: (t) => { t.band(-0.1, 0.16, t.color).skirt(t.color, { from: 0.15, to: -t.option('length', 0.36), flare: 0.1, pleats: 13 }); } });
defineWearable('dhoti', { slot: 'legs', color: '#fbf4e4', accent: '#c2662d', tags: ['india', 'village', 'history'], about: 'Wrapped white cloth, full to the shin', make: (t) => { t.band(-0.1, 0.13, t.color).trousers(t.color, { length: 0.78, wide: 1.9 }).skirt(t.color, { from: 0.12, to: -0.32, flare: 0.045, pleats: 9 }).cord([[0, 0.13, 0.026], [0.05, -0.02, 0.05], [0.02, -0.16, 0.068], [0, -0.3, 0.082]], 0.021, t.tone(t.color, -0.05), { ink: 0.7 }); } });
defineWearable('lungi', { slot: 'legs', color: '#2f7fb0', accent: '#f1ece2', tags: ['india', 'village', 'summer', 'sea'], about: 'Checked cloth wrapped to the ankle', make: (t) => { t.band(-0.1, 0.14, t.color).skirt(t.color, { from: 0.14, to: -0.82, flare: 0.035, stripes: t.accent }); } });
defineWearable('belt', { slot: 'waist', color: '#4a3226', tags: ['everyday'], about: 'Leather belt. Option: buckle', make: (t) => { t.belt(t.color, { buckle: t.option('buckle', GOLD) }); } });
defineWearable('tool belt', { slot: 'waist', color: '#8a5a34', accent: '#c9ccd6', tags: ['job', 'building'], about: 'Belt with a pouch, a hammer and a spanner', make: (t) => {
  t.belt(t.color, { h: 0.12, pouch: t.tone(t.color, 0.12) });
  // A hammer with its head on the belt, and a spanner with its ring.
  t.cord([[-1.0, 0.2, 0.034], [-1.0, -0.17, 0.038]], 0.0135, '#c98b3c', { ink: 0.6 }).ball(-1.0, 0.23, [0.056, 0.022, 0.022], t.accent, { off: 0.036, square: 0.4, shine: 1, ink: 0.6 });
  t.cord([[-1.62, 0.16, 0.03], [-1.62, -0.12, 0.032]], 0.0125, t.accent, { shine: 1, ink: 0.6 }).ball(-1.62, 0.18, [0.028, 0.026, 0.014], t.accent, { off: 0.032, shine: 1, ink: 0.6 });
} });

// ================================================================= neck and chest
defineWearable('scarf', { slot: 'neck', color: '#c23b32', accent: '#fff3df', tags: ['winter', 'everyday'], about: 'Knotted scarf. Options: ends, length', make: (t) => { t.scarf(t.color, { ends: t.option('ends', 1), length: t.option('length', 0.52) }); } });
defineWearable('tie', { slot: 'neck', color: '#c23b32', tags: ['office', 'school'], about: 'Neck tie', make: (t) => { t.tie(t.color); } });
defineWearable('bow tie', { slot: 'neck', color: '#20161a', tags: ['party', 'stage', 'rich'], about: 'Bow tie', make: (t) => { for (const k of [-1, 1]) t.ball(k * 0.36, 0.83, [0.044, 0.032, 0.016], t.color, { off: 0.018, ink: 0.6 }); t.ball(0, 0.83, 0.018, t.tone(t.color, 0.2), { off: 0.018, ink: 0.5 }); } });
defineWearable('necklace', { slot: 'neck', color: '#f2c33d', accent: '#d8324a', tags: ['party', 'royal', 'jewellery'], about: 'Gold necklace with a stone', make: (t) => { t.cord(curve(14, (u) => { const a = lerp(-1.5, 1.5, u); return [a, 0.92 - 0.2 * Math.cos(a) ** 2, 0.008]; }) as [number, number, number][], 0.008, t.color, { shine: 1, ink: 0.4 }).ball(0, 0.69, [0.02, 0.025, 0.012], t.accent, { off: 0.014, shine: 1, ink: 0.5 }); } });
defineWearable('pearls', { slot: 'neck', color: '#fff8ee', tags: ['rich', 'granny', 'jewellery'], about: 'String of pearls', make: (t) => { for (let i = 0; i < 13; i++) { const a = lerp(-1.6, 1.6, i / 12); t.ball(a, 0.92 - 0.12 * Math.cos(a) ** 2, 0.0165, t.color, { off: 0.012, shine: 0.9, ink: 0.4 }); } } });
defineWearable('garland', { slot: 'neck', color: '#ff9a1f', accent: '#ffd23f', tags: ['india', 'festival', 'wedding'], about: 'Marigold garland', make: (t) => { for (let i = 0; i < 25; i++) { const a = lerp(-1.75, 1.75, i / 24); t.ball(a, 0.94 - 0.52 * Math.max(0, Math.cos(a * 0.88)) ** 1.4, 0.026, i % 4 === 0 ? t.accent : t.color, { off: 0.018, ink: 0.55 }); } } });
defineWearable('medal', { slot: 'neck', color: '#f2c33d', accent: '#2456c9', tags: ['sport', 'winner'], about: 'Medal on a ribbon', make: (t) => { for (const k of [-1, 1]) t.cord([[k * 0.8, 0.95, 0.008], [k * 0.4, 0.75, 0.01], [k * 0.05, 0.52, 0.012]], 0.0115, t.accent, { ink: 0.4 }); t.ball(0, 0.46, [0.042, 0.042, 0.012], t.color, { off: 0.014, shine: 1, ink: 0.6 }); } });
defineWearable('stethoscope', { slot: 'neck', color: '#4c6396', accent: '#dfe5ee', tags: ['hospital', 'job'], about: 'Stethoscope round the neck', make: (t) => { t.cord([[-0.62, 0.55, 0.014], [-0.7, 0.75, 0.014], [-1.2, 0.93, 0.014], [-PI, 0.95, 0.016], [-PI * 2 + 1.2, 0.93, 0.014], [-PI * 2 + 0.66, 0.7, 0.014], [-PI * 2 + 0.5, 0.42, 0.014]], 0.0135, t.color, { ink: 0.5 }).ball(0.5, 0.39, [0.034, 0.034, 0.014], t.accent, { off: 0.018, shine: 1, ink: 0.6 }); } });
defineWearable('neckerchief', { slot: 'neck', color: '#d8324a', tags: ['farm', 'scout', 'desert'], about: 'Small triangle of cloth tied at the neck', make: (t) => { t.patch([[-0.75, 1.02], [0, 0.66], [0.75, 1.02]], t.color, 0.9).collar(t.color, 'stand').ball(0, 0.86, 0.018, t.tone(t.color, -0.2), { off: 0.012, ink: 0.5 }); } });
defineWearable('star badge', { slot: 'chest', color: '#f2c33d', tags: ['police', 'desert', 'job'], about: 'Metal star', make: (t) => { t.badge(0.6, 0.68, t.color, 'star', 0.034); } });
defineWearable('flower', { slot: 'chest', color: '#ff6f9c', tags: ['party', 'wedding'], about: 'Flower in the buttonhole', make: (t) => { t.badge(0.62, 0.74, t.color, 'flower', 0.032); } });
defineWearable('name badge', { slot: 'chest', color: '#ffffff', accent: '#2456c9', tags: ['shop', 'office', 'job'], about: 'Name tag', make: (t) => { t.panel(0.38, 0.86, 0.6, 0.71, t.color, 0.009).panel(0.38, 0.86, 0.67, 0.71, t.accent, 0.011); } });

// ================================================================= back
defineWearable('cape', { slot: 'back', color: '#d8324a', accent: '#ffd23f', tags: ['hero', 'royal', 'fantasy', 'villain'], about: 'Cape that swings. Options: length, lining', make: (t) => { t.cape(t.color, { to: -t.option('length', 0.62), lining: t.options.lining as string | undefined }).cord(curve(16, (u) => [lerp(-1.75, 1.75, u), 0.94, 0.012]) as [number, number, number][], 0.017, t.color, { ink: 0.6 }).ball(0, 0.92, [0.026, 0.026, 0.013], t.accent, { off: 0.02, shine: 0.9, ink: 0.5 }); }, move: sway(), pivot: (p) => p.on(PI, 0.93) });
defineWearable('school bag', { slot: 'back', color: '#3f7fd0', accent: '#ffd23f', tags: ['school', 'kid', 'travel'], about: 'Backpack with a pocket', make: (t) => {
  const s = t.solid;
  if (!s) return;
  const c = t.on(PI, 0.54, 0.06);
  s.ball(c, [0.12, 0.155, 0.072], { color: t.color, ink: 0.9 }, { square: 0.5, detail: 26 });
  s.ball([c[0], c[1] - 0.05, c[2] - 0.062], [0.08, 0.06, 0.03], { color: t.accent, ink: 0.7 }, { square: 0.45, detail: 18 });
  s.ball([c[0], c[1] + 0.095, c[2] - 0.016], [0.125, 0.055, 0.072], { color: t.tone(t.color, -0.18), ink: 0.8 }, { square: 0.4, detail: 22 });
  for (const k of [-1, 1]) t.cord([[k * 2.75, 0.24, 0.012], [k * 2.1, 0.27, 0.01], [k * 1.25, 0.33, 0.008], [k * 0.78, 0.46, 0.006], [k * 0.7, 0.8, 0.008], [k * 1.1, 0.97, 0.01], [k * 2.3, 0.95, 0.012], [k * 2.7, 0.7, 0.012]], 0.0145, t.tone(t.color, -0.18), { ink: 0.6 });
} });
defineWearable('quiver', { slot: 'back', color: '#8a5a34', accent: '#d8324a', tags: ['fantasy', 'forest', 'history', 'warrior'], about: 'Quiver of arrows with a chest strap', make: (t) => {
  const s = t.solid;
  if (!s) return;
  // It leans to the right shoulder so far that the arrows stand beside the head, where the hand finds them.
  const w = t.on(PI / 2, 0.45)[0];
  const [p, q] = [t.on(PI, 0.12, 0.05), t.on(PI, 0.6, 0.06)];
  const a: Vec3 = [w * 0.3, p[1], p[2]];
  const b: Vec3 = [-0.2, t.on(0, 1)[1], Math.min(t.on(PI, 0.8, 0.06)[2], q[2] + 0.02)];
  const at = (u: number, x = 0, z = 0): Vec3 => [lerp(a[0], b[0], u) + x, lerp(a[1], b[1], u), lerp(a[2], b[2], u) + z];
  s.tube([at(0), at(0.5), at(0.95)], (u) => 0.042 + 0.012 * u, { color: t.color, shine: 0.3 }, { sides: 14 });
  for (const [x, z] of [[-0.02, 0], [0.02, 0.012], [0.004, -0.022]]) { s.tube([at(0.95, x, z), at(1.3, x * 1.6, z)], 0.0065, { color: '#e8d3a8', ink: 0.4 }, { sides: 6 }); s.ball(at(1.27, x * 1.6, z), [0.017, 0.04, 0.007], { color: t.accent, ink: 0.5 }, { detail: 10 }); }
  t.cord([[-0.75, 0.96, 0.008], [0, 0.55, 0.009], [0.9, 0.2, 0.009]], 0.0135, t.tone(t.color, -0.2), { ink: 0.5 });
} });
defineWearable('jetpack', { slot: 'back', color: '#c9ccd6', accent: '#e4573f', tags: ['space', 'future', 'hero'], about: 'Twin rockets. They burn when the feet leave the ground', make: (t) => {
  const s = t.solid;
  if (!s) return;
  for (const k of [-1, 1]) {
    const p = t.on(PI, 0.5, 0.055);
    const x = k * 0.062;
    s.lathe([[0.004, 0.18], [0.03, 0.14], [0.05, 0.07], [0.052, -0.1], [0.036, -0.13], [0.046, -0.17], [0.02, -0.165]], { color: t.color, shine: 0.8 }, { sides: 20, warp: (q) => [q[0] + x, q[1] + p[1], q[2] + p[2]] });
    s.lathe([[0.051, 0.04], [0.056, 0.03], [0.056, 0.0], [0.051, -0.01]], { color: t.accent, ink: 0.4 }, { sides: 20, loop: true, warp: (q) => [q[0] + x, q[1] + p[1], q[2] + p[2] - 0.002] });
    t.cord([[k * 2.7, 0.26, 0.012], [k * 2.1, 0.28, 0.01], [k * 1.25, 0.33, 0.008], [k * 0.78, 0.45, 0.006], [k * 0.75, 0.82, 0.008], [k * 1.3, 0.97, 0.01], [k * 2.4, 0.9, 0.012]], 0.012, '#3c4660', { ink: 0.5 });
  }
} });

// ================================================================= head
defineWearable('wizard hat', { slot: 'head', line: 0.5, color: '#4b3aa0', accent: '#f2c33d', tags: ['fantasy', 'magic'], about: 'Tall bent hat with stars', make: (t) => {
  const s = t.solid;
  if (!s) return;
  s.lathe([[0.02, 2.35], [0.14, 2.1], [0.42, 1.45], [0.74, 0.85], [0.93, 0.5], [0.6, 0.46]], { color: t.color }, { sides: 40, warp: ([x, y, z]) => { const k = Math.max(0, y - 1) ** 1.6; return [x + 0.3 * k, y - 0.12 * k, z - 0.32 * k]; } });
  t.brim(t.color, { low: 0.48, wide: 1.6, dip: 0.08, curl: 0.06 });
  // The band lies on the cone, whose sides are steeper than a head.
  s.lathe([[0.8, 0.49], [0.985, 0.5], [0.955, 0.6], [0.915, 0.7], [0.75, 0.7]], { color: t.accent, ink: 0.7 }, { loop: true, sides: 48 });
  for (const [x, y, z] of [[0.1, 1.0, 0.72], [-0.38, 1.25, 0.42], [0.5, 1.2, 0.3], [-0.6, 0.95, -0.1]]) s.ball([x, y, z], [0.075, 0.075, 0.05], { color: t.accent, ink: 0.5 }, { detail: 10 });
} });
defineWearable('pirate hat', { slot: 'head', line: 0.5, color: '#2b2430', accent: '#f4efe2', tags: ['sea', 'villain', 'history'], about: 'Hat with a turned-up brim and a skull', make: (t) => {
  t.dome(t.color, { low: 0.5, size: 1.1 });
  const s = t.solid;
  if (!s) return;
  // The brim is folded up at the front and back, into two points at the sides.
  for (const k of [1, -1]) {
    const f = (r: number) => (u: number, v: number): Vec3 => { const a = lerp(-1.45, 1.45, u); const y = 0.44 + v * (0.34 + 0.5 * Math.cos(a) ** 1.5); return [Math.sin(a) * (1.0 + 0.5 * Math.abs(Math.sin(a)) ** 3) * (r + 0.1 * v), y + 0.12 * Math.abs(Math.sin(a)) ** 4, k * Math.cos(a) * (r + 0.12 * v)]; };
    s.slab(f(1.08), f(1.0), { color: t.color }, 34, 6);
    const edge = (u: number): Vec3 => { const p = f(1.05)(u, 1); return [p[0], p[1], p[2]]; };
    s.tube(curve(34, edge), 0.035, { color: t.accent, ink: 0.5 }, { sides: 8 });
  }
  s.ball([0, 0.9, 1.2], [0.15, 0.14, 0.05], { color: t.accent, ink: 0.5 }, { detail: 16 });
  s.ball([0, 0.78, 1.18], [0.08, 0.07, 0.05], { color: t.accent, ink: 0.3 }, { square: 0.4, detail: 12 });
  for (const k of [-1, 1]) s.ball([k * 0.055, 0.9, 1.245], [0.038, 0.042, 0.02], { color: '#20161a', ink: 0 }, { detail: 10 });
} });
defineWearable('viking helmet', { slot: 'head', line: 0.48, color: '#a9b0bd', accent: '#f4ead2', tags: ['history', 'warrior'], about: 'Iron helmet with horns', make: (t) => {
  t.dome(t.color, { low: 0.48, size: 1.13, shine: 0.8 }).ring('#8a5a34', { from: 0.4, to: 0.6, size: 1.16 });
  const s = t.solid;
  if (!s) return;
  for (const k of [-1, 1]) s.tube(curve(12, (u) => [k * (1.0 + 0.55 * Math.sin(u * 1.5)), 0.62 + 0.85 * u ** 1.5, 0]), (u) => 0.2 * (1 - u) ** 0.8 + 0.015, { color: t.accent }, { sides: 14 });
  s.tube(curve(12, (u) => { const a = lerp(0.6, PI - 0.6, u); return [0, Math.sin(a) * 1.15, Math.cos(a) * 1.15]; }), 0.06, { color: '#8a5a34', ink: 0.6 });
  for (let i = 0; i < 8; i++) t.ball((i / 8) * PI * 2 + 0.2, 0.5, 0.045, GOLD, { off: 1.17, shine: 1, ink: 0.3 });
} });
defineWearable('knight helmet', { slot: 'head', line: 0.2, color: '#b9c2d0', accent: '#c9342f', tags: ['history', 'fantasy', 'warrior'], about: 'Helmet with a raised visor and a plume', make: (t) => {
  t.dome(t.color, { low: 0.42, size: 1.15, shine: 0.9 });
  const s = t.solid;
  if (!s) return;
  const f = (r: number) => (u: number, v: number): Vec3 => t.on(lerp(1.05, PI * 2 - 1.05, u), lerp(0.44, -0.75, v), r);
  s.slab(f(1.15), f(1.04), { color: t.color, shine: 0.9 }, 40, 8);
  const visor = (r: number) => (u: number, v: number): Vec3 => t.on(lerp(-1.2, 1.2, u), lerp(0.5, 0.95, v), r + 0.05 * Math.sin(PI * v));
  s.slab(visor(1.24), visor(1.16), { color: t.tone(t.color, -0.12), shine: 0.9 }, 26, 6);
  for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) t.ball(a, 0.72, [0.03, 0.09, 0.02], '#20161a', { off: 1.29, ink: 0 });
  s.tube(curve(16, (u) => [0, 1.15 + 0.4 * Math.sin(u * 2.4), 0.25 - 1.5 * u]), (u) => 0.1 + 0.13 * Math.sin(PI * u), { color: t.accent }, { sides: 12 });
} });
defineWearable('space helmet', { slot: 'head', line: 9, color: '#f4f6fa', accent: '#e8843c', tags: ['space', 'future'], about: 'Round helmet with an open visor and an aerial', make: (t) => {
  const s = t.solid;
  if (!s) return;
  const f = (r: number) => (u: number, v: number): Vec3 => t.on(lerp(1.0, PI * 2 - 1.0, u), lerp(1.45, -1.0, v), r);
  s.slab(f(1.3), f(1.17), { color: t.color, shine: 0.6 }, 44, 16);
  const top = (r: number) => (u: number, v: number): Vec3 => t.on(lerp(-1.02, 1.02, u), lerp(1.5, 0.72, v), r);
  s.slab(top(1.3), top(1.17), { color: t.color, shine: 0.6 }, 24, 8);
  s.tube(curve(47, (u) => { const a = (u * PI * 2 * 47) / 48; return t.on(1.02 * Math.cos(a), 0.0 + 0.78 * Math.sin(a), 1.25); }), 0.07, { color: t.accent, ink: 0.7 }, { loop: true });
  for (const k of [-1, 1]) s.ball([k * 1.3, 0.05, 0], [0.12, 0.24, 0.24], { color: t.accent }, { square: 0.3 });
  s.tube([[1.3, 0.2, 0], [1.38, 0.85, 0]], 0.03, { color: '#3c4660' }, { sides: 8 });
  s.ball([1.39, 0.92, 0], 0.08, { color: '#ff5d5d' }, { detail: 12 });
} });
defineWearable('straw hat', { slot: 'head', line: 0.5, color: '#e8c46a', accent: '#c23b32', tags: ['farm', 'summer', 'village'], about: 'Wide straw hat with a ribbon', make: (t) => { t.dome(t.color, { low: 0.5, size: 1.1, tall: 1.05 }).ring(t.accent, { from: 0.5, to: 0.7, size: 1.12 }).brim(t.color, { low: 0.48, wide: 1.72, dip: 0.07, curl: 0.05 }); } });
defineWearable('beret', { slot: 'head', line: 0.62, color: '#c23b32', tags: ['artist', 'france'], about: 'Artist beret, worn to one side', make: (t) => { const s = t.solid; if (!s) return; s.ball([0.2, 0.86, -0.05], [1.02, 0.34, 0.98], { color: t.color }, { roll: -0.2, detail: 30 }); s.tube([[0.26, 1.18, -0.05], [0.28, 1.34, -0.05]], 0.045, { color: t.color }, { sides: 8 }); t.ring(t.tone(t.color, -0.2), { from: 0.56, to: 0.72, size: 1.08 }); } });
defineWearable('boat cap', { slot: 'head', line: 0.55, color: '#fbf7ee', tags: ['india', 'politics', 'village'], about: 'White boat-shaped cap', make: (t) => { t.solid?.lathe([[0.02, 0.98], [0.34, 1.12], [0.42, 1.12], [0.8, 0.8], [0.94, 0.5], [0.6, 0.48]], { color: t.color }, { sides: 44, warp: ([x, y, z]) => [x * (1 - 0.42 * Math.max(0, y - 0.5)), y + 0.13 * z * z * (y > 0.9 ? 1 : 0), z * 1.06] }); t.ring(t.tone(t.color, -0.07), { from: 0.48, to: 0.72, size: 1.09 }); } });
defineWearable('graduation cap', { slot: 'head', line: 0.55, color: '#262a3d', accent: '#f2c33d', tags: ['school', 'winner'], about: 'Square cap with a tassel', make: (t) => {
  t.dome(t.color, { low: 0.5, size: 1.08 });
  const s = t.solid;
  if (!s) return;
  s.ball([0, 1.12, 0], [1.12, 0.055, 1.12], { color: t.color }, { square: 0.86, yaw: 0.6, detail: 36 });
  s.ball([0, 1.19, 0], 0.07, { color: t.accent, ink: 0.6 }, { detail: 10 });
  s.tube([[0, 1.2, 0], [0.5, 1.21, 0.35], [0.88, 1.16, 0.6], [0.94, 0.85, 0.64], [0.94, 0.62, 0.64]], 0.028, { color: t.accent, ink: 0.5 }, { sides: 6 });
  s.tube([[0.94, 0.62, 0.64], [0.94, 0.38, 0.64]], (u) => 0.05 + 0.03 * u, { color: t.accent, ink: 0.6 }, { sides: 10 });
} });
defineWearable('party hat', { slot: 'head', line: 0.8, color: '#ff5d9e', accent: '#ffe14d', tags: ['party', 'kid', 'comedy'], about: 'Paper cone with a pompom', make: (t) => { const s = t.solid; if (!s) return; s.lathe([[0.02, 2.0], [0.5, 0.84], [0.42, 0.8]], { color: t.color }, { sides: 30 }); for (const [y, r] of [[1.12, 0.41], [1.48, 0.25]]) s.tube(curve(23, (u) => [Math.sin((u * PI * 2 * 23) / 24) * r, y, Math.cos((u * PI * 2 * 23) / 24) * r]), 0.045, { color: t.accent, ink: 0.3 }, { loop: true, sides: 8 }); s.ball([0, 2.04, 0], 0.14, { color: t.accent }, { detail: 14 }); } });
defineWearable('flower crown', { slot: 'head', line: 9, color: '#ff7fa8', accent: '#ffd23f', tags: ['fantasy', 'festival', 'forest'], about: 'Ring of flowers', make: (t) => { t.ring('#5f9a4a', { from: 0.5, to: 0.62, size: 1.12 }); const hues = [t.color, '#ffffff', t.accent]; for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; t.ball(a, 0.57, [0.15, 0.15, 0.09], hues[i % 3], { off: 1.15, ink: 0.7 }).ball(a, 0.57, 0.055, i % 3 === 2 ? '#c2662d' : '#ffd23f', { off: 1.25, ink: 0.3 }); } } });
defineWearable('tiara', { slot: 'head', line: 9, color: '#f2c33d', accent: '#5fc3ff', tags: ['royal', 'party', 'fantasy'], about: 'Small crown with a stone', make: (t) => { for (let i = -4; i <= 4; i++) { const h = 0.34 - Math.abs(i) * 0.06; t.cord([[i * 0.2, 0.62, 1.12], [i * 0.2, 0.62 + h * 0.6, 1.14], [i * 0.18, 0.62 + h, 1.13]], 0.04, t.color, { shine: 1, ink: 0.5 }).ball(i * 0.18, 0.62 + h, i ? 0.05 : 0.085, i ? t.color : t.accent, { off: 1.135, shine: 1, ink: 0.5 }); } t.cord(curve(12, (u) => [lerp(-1.3, 1.3, u), 0.6, 1.12]) as [number, number, number][], 0.045, t.color, { shine: 1, ink: 0.5 }); } });
defineWearable('headscarf', { slot: 'head', line: -0.6, color: '#3f8f8a', accent: '#f6e3b8', tags: ['everyday', 'village', 'faith'], about: 'Scarf that covers the hair and neck', make: (t) => {
  const s = t.solid;
  if (!s) return;
  const edge = (a: number) => { const k = Math.min(1, Math.abs(a) / 1.05); return lerp(0.68, -0.75, k ** 1.7); };
  const f = (r: number) => (u: number, v: number): Vec3 => { const a = lerp(-PI, PI, u); return t.on(a, lerp(1.55, Math.abs(a) > 1.05 ? lerp(-0.75, -1.15, Math.min(1, (Math.abs(a) - 1.05) * 1.5)) : edge(a), v), r + (r > 1 ? 0.012 * Math.sin(a * 6 + v * 3) - 0.04 * Math.max(0, v - 0.85) * 6 : 0)); };
  s.slab(f(1.12), f(0.99), { color: t.color }, 70, 16);
  s.tube(curve(40, (u) => { const a = lerp(-2.6, 2.6, u); return [Math.sin(a) * 0.62, -0.92 - 0.1 * Math.cos(a), Math.cos(a) * 0.62]; }), 0.2, { color: t.color }, { sides: 12 });
  s.tube(curve(8, (u) => [0.3 + 0.1 * u, -0.98 - 0.6 * u, 0.66 - 0.05 * u]), (u) => 0.12 + 0.05 * u, { color: t.accent }, { sides: 12, flat: 0.5, up: [0, 0, 1] });
} });
defineWearable('chef toque', { slot: 'head', line: 0.55, color: '#fbfaf6', tags: ['food', 'job'], about: 'Tall pleated chef hat', make: (t) => { t.solid?.lathe([[0.02, 1.62], [0.6, 1.64], [0.98, 1.5], [1.0, 1.3], [0.84, 1.0], [0.92, 0.5], [0.6, 0.48]], { color: t.color }, { sides: 80, warp: ([x, y, z], a) => { const k = 1 + 0.035 * Math.sin(a * 16) * (y > 0.8 ? 1 : 0.3); return [x * k, y, z * k]; } }); } });

// ================================================================= face, ears and eyes
defineWearable('goggles', { slot: 'eyes', color: '#8a5a34', accent: '#8fd4ff', tags: ['pilot', 'science', 'snow'], about: 'Round goggles pushed up on the forehead', make: (t) => { for (const k of [-1, 1]) t.ball(k * 0.34, 0.74, [0.25, 0.22, 0.1], '#c9a13a', { off: 1.17, shine: 0.9 }).ball(k * 0.34, 0.74, [0.18, 0.155, 0.08], t.accent, { off: 1.24, shine: 0.9, ink: 0.3 }); t.cord(curve(24, (u) => [lerp(0.62, PI * 2 - 0.62, u), lerp(0.72, 0.42, Math.sin(u * PI)), 1.15]) as [number, number, number][], 0.055, t.color, { ink: 0.6 }); } });
defineWearable('monocle', { slot: 'eyes', color: '#f2c33d', tags: ['rich', 'villain', 'history'], about: 'Gold monocle on a chain', make: (t) => { t.cord(around(16, (u) => { const a = u * PI * 2; return [0.33 + Math.cos(a) * 0.25, 0.06 + Math.sin(a) * 0.235, 1.05]; }), 0.03, t.color, { loop: true, shine: 1, ink: 0.3 }).cord([[0.5, -0.12, 1.06], [0.75, -0.45, 1.05], [0.8, -0.8, 1.05]], 0.014, t.color, { shine: 1, ink: 0.3 }); } });
defineWearable('eye mask', { slot: 'eyes', layer: 1, color: '#20161a', tags: ['hero', 'thief', 'villain', 'party'], about: 'Mask round the eyes', draw: (b) => {
  const { ctx, R } = b;
  ctx.fillStyle = b.color;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) { const a = (i / 60) * PI * 2; const p = b.at(Math.cos(a) * 1.05, 0.08 + Math.sin(a) * (0.27 + 0.06 * Math.abs(Math.cos(a)))); if (p.z > 0) ctx.lineTo(p.x, p.y); }
  ctx.closePath();
  for (const k of [-1, 1]) { const p = b.at(k * 0.33, 0.06); if (p.z > 0.1) { ctx.moveTo(p.x + R * 0.2 * p.z, p.y); ctx.ellipse(p.x, p.y, R * 0.2 * p.z, R * 0.19, 0, 0, PI * 2, true); } }
  ctx.fill('evenodd');
}, make: (t) => {
  // A thin shell with two round holes, so the painted eyes show through.
  const s = t.solid;
  if (!s) return;
  for (const k of [-1, 1]) {
    const f = (r: number) => (u: number, v: number): Vec3 => {
      const a = u * PI * 2;
      const [ex, ey] = [0.33 + Math.cos(a) * 0.205, 0.06 + Math.sin(a) * 0.195];
      const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
      const [ox, oy] = [0.5 + 0.52 * sq(Math.cos(a), 0.45), 0.08 + 0.29 * sq(Math.sin(a), 0.6) + 0.05 * Math.cos(a)];
      return t.on(k * Math.max(0, lerp(ex, ox, v)), lerp(ey, oy, v), r);
    };
    s.slab(f(1.03), f(0.985), { color: t.color, ink: 0 }, 36, 4);
  }
} });
defineWearable('clown nose', { slot: 'face', color: '#e4352b', tags: ['comedy', 'party'], about: 'Round red nose', make: (t) => { t.ball(0, -0.14, 0.16, t.color, { off: 1.08, shine: 0.6 }); } });
defineWearable('face mask', { slot: 'face', color: '#8fd4e8', tags: ['hospital'], about: 'Medical mask over the mouth', make: (t) => { const s = t.solid; if (!s) return; const f = (r: number) => (u: number, v: number): Vec3 => t.on(lerp(-0.72, 0.72, u), lerp(-0.12, -0.78, v), r + 0.05 * Math.sin(PI * v) * Math.sin(PI * u)); s.slab(f(1.07), f(1.0), { color: t.color, ink: 0.8 }, 20, 8); for (const k of [-1, 1]) t.cord([[k * 0.7, -0.2, 1.04], [k * 1.2, 0.0, 1.03], [k * 1.6, 0.05, 1.03]], 0.02, '#ffffff', { ink: 0.3 }); } });
defineWearable('bindi', { slot: 'face', color: '#d8243f', tags: ['india', 'festival'], about: 'Red dot on the forehead', make: (t) => { t.ball(0, 0.36, [0.05, 0.05, 0.02], t.color, { off: 1.0, ink: 0 }); } });
defineWearable('earrings', { slot: 'ears', color: '#f2c33d', tags: ['jewellery', 'party', 'india'], about: 'Gold hoops', make: (t) => { for (const k of [-1, 1]) t.solid?.tube(curve(15, (u) => { const a = u * PI * 2 * (15 / 16); const p = t.on(k * 1.45, -0.32, 1.06); return [p[0] + 0.02 * k, p[1] - 0.1 + Math.cos(a) * 0.12, p[2] + Math.sin(a) * 0.12]; }), 0.028, { color: t.color, shine: 1, ink: 0.5 }, { loop: true, sides: 8 }); } });

// ================================================================= hands and feet
defineWearable('gloves', { slot: 'hands', color: '#ffffff', tags: ['stage', 'winter'], about: 'Gloves with a cuff', make: (t) => { t.gloves(t.color, 1.3).cuff(t.color, { from: 0.03, to: 0.06, radius: 0.031 }); } });
defineWearable('boxing gloves', { slot: 'hands', color: '#d8243a', accent: '#ffffff', tags: ['sport', 'fight'], about: 'Big padded gloves with a white cuff', make: (t) => { t.gloves(t.color, 2.7).cuff(t.accent, { from: 0.055, to: 0.095, radius: 0.043 }); } });
defineWearable('watch', { slot: 'wrist', color: '#4a3226', accent: '#f2c33d', tags: ['office', 'rich'], about: 'Wrist watch', make: (t) => { t.cuff(t.color, { from: 0.045, to: 0.07, radius: 0.029, flare: 0 }); t.solid?.ball([0, 0.058, 0.03], [0.02, 0.02, 0.009], { color: t.accent, shine: 1, ink: 0.4 }, { detail: 14 }); } });
defineWearable('bangles', { slot: 'wrist', color: '#d8324a', accent: '#f2c33d', tags: ['india', 'jewellery', 'festival'], about: 'Stack of bangles', make: (t) => { for (let i = 0; i < 3; i++) t.cuff(i % 2 ? t.accent : t.color, { from: 0.045 + i * 0.02, to: 0.059 + i * 0.02, radius: 0.034, flare: 0, shine: 0.9, gap: 0.013 }); } });
defineWearable('sneakers', { slot: 'feet', color: '#e4573f', accent: '#ffffff', tags: ['everyday', 'sport', 'kid'], about: 'Trainers with a white sole', make: (t) => { t.shoes(t.color, 1.45).cuff(t.accent, { from: 0.02, to: 0.055, radius: 0.034 }).sole(t.accent); } });
defineWearable('boots', { slot: 'feet', color: '#5a3a28', tags: ['farm', 'warrior', 'desert', 'winter'], about: 'Tall boots. Options: tall, sole, tuck (false lets trousers fall over them)', make: (t) => { t.boots(t.color, { tall: t.option('tall', 0.165), sole: t.options.sole as string | undefined, tuck: t.options.tuck as boolean | undefined }); } });
defineWearable('sandals', { slot: 'feet', color: '#8a5a34', tags: ['india', 'summer', 'village', 'history'], about: 'Open sandals with two straps', make: (t) => { const s = t.solid; if (!s) return; s.ball([0, -0.016, 0.06], [0.05, 0.011, 0.098], { color: t.color, ink: 0.6 }, { square: 0.2, detail: 18 }); for (const z of [0.05, 0.1]) s.tube(curve(8, (u) => [lerp(-0.042, 0.042, u), 0.005 + 0.03 * Math.sin(u * PI), z]), 0.0105, { color: t.color, ink: 0.4 }, { sides: 8 }); } });
defineWearable('curly shoes', { slot: 'feet', color: '#d9a13a', tags: ['india', 'fantasy', 'royal'], about: 'Embroidered shoes with curled toes', make: (t) => { t.shoes(t.color, 1.3); t.solid?.tube(curve(12, (u) => [0, 0.004 + 0.06 * Math.sin(u * 2.9), 0.135 + 0.055 * Math.sin(u * 3.6)]), (u) => 0.019 * (1 - u) + 0.006, { color: t.color, ink: 0.7 }, { sides: 10 }); } });

// ================================================================= the list
export interface CatalogueItem { id: string; slot: Slot; tags: string[]; about: string }
/** Everything that can be worn, for searching: the wardrobe, your own pieces, and the built-in hats and outfits. */
export function wardrobeList(): CatalogueItem[] {
  return [
    ...customNames('wear').map((id) => { const d = custom('wear', id)!; return { id, slot: d.slot, tags: d.tags ?? [], about: d.about ?? '' }; }),
    ...HATS.filter((h) => h !== 'none').map((id) => ({ id, slot: 'head' as Slot, tags: ['built-in'], about: 'Built-in hat' })),
    ...OUTFITS.map((id) => ({ id, slot: 'torso' as Slot, tags: ['built-in'], about: 'Built-in outfit' })),
    ...['glasses', 'sunglasses', 'eyepatch'].map((id) => ({ id, slot: 'eyes' as Slot, tags: ['built-in'], about: 'Built-in eyewear' })),
    { id: 'headset', slot: 'ears', tags: ['built-in', 'office', 'pilot'], about: 'Built-in headset' },
  ];
}
