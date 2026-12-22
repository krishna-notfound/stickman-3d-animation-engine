/** Characters: a ready-made cast, body types, and tools to make new ones. */
import { DEFAULT_BUILD, type Build } from './actor.ts';
import { custom, customNames, nearest } from './custom.ts';
import { HAIRS, HATS, OUTFITS, type Look } from './draw.ts';
import { seeded } from './math.ts';

/** Body types. Pass one as `build` when creating an actor. */
export const BUILDS = {
  normal: {},
  tall: { hip: 0.8, leg: 0.41, torso: 0.56, shoulder: 0.47, arm: 0.3 },
  short: { hip: 0.5, leg: 0.265, torso: 0.44, shoulder: 0.36, arm: 0.235 },
  round: { waist: 0.24, chest: 0.15, depth: 0.15, hip: 0.6, leg: 0.315 },
  thin: { waist: 0.13, chest: 0.098, depth: 0.095 },
  kid: { hip: 0.4, leg: 0.215, torso: 0.36, waist: 0.14, chest: 0.1, shoulder: 0.29, arm: 0.195, head: 0.24, foot: 0.105 },
  boss: { waist: 0.22, chest: 0.17, depth: 0.14, hip: 0.72, leg: 0.37, torso: 0.6, shoulder: 0.5, arm: 0.31, head: 0.28 },
} satisfies Record<string, Partial<Build>>;
export type BuildName = keyof typeof BUILDS | (string & {});
const builds: Record<string, Partial<Build>> = { ...BUILDS };
/** Name your own body proportions. Anything left out stays as in the normal build. */
export const defineBuild = (name: string, sizes: Partial<Build>): string => ((builds[name] = sizes), name);

export type CharacterDesign = Look & { build: Partial<Build> };
const HEX = /^#[0-9a-f]{6}$/i;
const SHAPE = ['headWide', 'headTall', 'headSquare', 'bodySquare'];
const SHAPES = { eyes: ['normal', 'wide', 'happy', 'closed', 'squint', 'wink', 'angry'], mouth: ['flat', 'smile', 'grin', 'open', 'gasp', 'worry', 'grit', 'frown'] };

/**
 * Make a character. Only `outfit` is needed; anything left out gets a sensible default.
 * Mistakes throw an error that says how to fix them.
 */
export function character(c: { build?: BuildName | Partial<Build>; hair?: Look['hair']; hat?: Look['hat']; outfit: Look['outfit'] } & Omit<Partial<Look>, 'hair' | 'hat' | 'outfit'>): CharacterDesign {
  const { build = 'normal', ...rest } = c;
  const bad: string[] = [];
  const one = (part: string, value: string, options: readonly string[], define: string) => {
    if (options.includes(value)) return;
    const near = nearest(value, options);
    bad.push(`${part} "${value}" does not exist.${near ? ` Did you mean "${near}"?` : ''} Use one of: ${options.join(', ')}. Or make your own with ${define}('${value}', ...) before this`);
  };
  const color = (part: string, value?: string) => {
    if (value !== undefined && !HEX.test(value)) bad.push(`${part} "${value}" must be a six-digit colour like "#e4573f"`);
  };
  if (typeof build === 'string') one('build', build, Object.keys(builds), 'defineBuild');
  else for (const [k, v] of Object.entries(build)) {
    if (!(k in DEFAULT_BUILD) && !SHAPE.includes(k)) bad.push(`build.${k} does not exist. Use: ${[...Object.keys(DEFAULT_BUILD), ...SHAPE].join(', ')}`);
    else if (typeof v !== 'number' || !(v >= 0)) bad.push(`build.${k} must be a number of metres`);
  }
  if (c.hair) one('hair.style', c.hair.style, [...HAIRS, ...customNames('hair')], 'defineHair'), color('hair.color', c.hair.color);
  if (c.hat) one('hat.style', c.hat.style, [...HATS, ...customNames('hat')], 'defineHat'), color('hat.color', c.hat.color), color('hat.accent', c.hat.accent);
  one('outfit.style', c.outfit.style, [...OUTFITS, ...customNames('outfit')], 'defineOutfit');
  for (const k of ['color', 'accent', 'pants'] as const) color(`outfit.${k}`, c.outfit[k]);
  color('moustache', c.moustache);
  color('beard', c.beard);
  color('skin', c.skin);
  for (const p of c.parts ?? []) one('parts.style', p.style, customNames('part'), 'definePart'), color(`${p.style}.color`, p.color), color(`${p.style}.accent`, p.accent);
  for (const k of ['inkColor', 'arms', 'legs', 'hands', 'feet'] as const) if (c.art?.[k]) color(`art.${k}`, c.art[k] as string);
  for (const kind of ['eyes', 'mouth'] as const) {
    const v = c.face?.[kind];
    for (const name of typeof v === 'string' ? [v] : Object.values(v ?? {})) if (!custom(kind, name) && !SHAPES[kind].includes(name)) one(`face.${kind}`, name, [...SHAPES[kind], ...customNames(kind)], kind === 'eyes' ? 'defineEyes' : 'defineMouth');
  }
  if (bad.length) throw new Error(`character():\n- ${bad.join('\n- ')}`);
  return {
    ...rest,
    hair: c.hair ?? { style: 'short', color: '#3a2620' },
    hat: c.hat ?? { style: 'none', color: '#000000' },
    build: { ...DEFAULT_BUILD, ...(typeof build === 'string' ? builds[build] : build) },
  };
}

export const CAST = {
  raju: character({ hair: { style: 'short', color: '#4a2c1d' }, hat: { style: 'cap', color: '#2c4a86', accent: '#1c3160' }, outfit: { style: 'hoodie', color: '#e4573f', accent: '#fff3df' }, glasses: true }),
  maya: character({ hair: { style: 'bun', color: '#3a221a' }, outfit: { style: 'polo', color: '#1f9d8f', accent: '#f6c945' } }),
  chaiwala: character({ hair: { style: 'short', color: '#2b2226' }, hat: { style: 'turban', color: '#e8952e', accent: '#a85a12' }, outfit: { style: 'apron', color: '#7a4fb0', accent: '#f4e6c8' }, moustache: '#2b2226' }),
  inspector: character({ hair: { style: 'short', color: '#33272a' }, hat: { style: 'police', color: '#33405f', accent: '#1b2236' }, outfit: { style: 'uniform', color: '#c4a36a', accent: '#f2c33d' }, moustache: '#33272a' }),
  seth: character({ build: 'round', hair: { style: 'bald', color: '#9298a5' }, hat: { style: 'tophat', color: '#f6f0e6', accent: '#2a2230' }, outfit: { style: 'suit', color: '#6b2550', accent: '#e2b23c' }, moustache: '#5c5560' }),
  chacha: character({ hair: { style: 'bald', color: '#b9bec9' }, outfit: { style: 'kurta', color: '#f0dfb8', accent: '#a4672b' }, glasses: true, beard: '#d8dbe2' }),
  professor: character({ build: 'thin', hair: { style: 'spiky', color: '#e8e6ee' }, outfit: { style: 'labcoat', color: '#f4f6fa', accent: '#5b86c4' }, glasses: true }),
  samurai: character({ build: 'boss', hair: { style: 'ponytail', color: '#241b22' }, hat: { style: 'headband', color: '#c9342f' }, outfit: { style: 'armor', color: '#a8322d', accent: '#f0c14b' } }),
  cowboy: character({ build: 'tall', hair: { style: 'short', color: '#7a4526' }, hat: { style: 'cowboy', color: '#8a5a34', accent: '#3d2417' }, outfit: { style: 'vest', color: '#c94b32', accent: '#6e2a1f' }, moustache: '#7a4526' }),
  engineer: character({ hair: { style: 'ponytail', color: '#7c3f22' }, hat: { style: 'hardhat', color: '#ffc933', accent: '#e08a12' }, outfit: { style: 'overalls', color: '#3565a8', accent: '#f3ead8' } }),
  king: character({ build: 'round', hair: { style: 'curly', color: '#6b4a34' }, hat: { style: 'crown', color: '#ffcb3d', accent: '#d8324a' }, outfit: { style: 'sash', color: '#5d2f8c', accent: '#f1c44c' }, beard: '#6b4a34' }),
  chef: character({ build: 'round', hair: { style: 'short', color: '#2b2226' }, hat: { style: 'chef', color: '#fbfaf6' }, outfit: { style: 'labcoat', color: '#fbfaf6', accent: '#d8453a' }, moustache: '#2b2226' }),
  thief: character({ build: 'thin', hair: { style: 'short', color: '#2b2226' }, hat: { style: 'beanie', color: '#3c4152', accent: '#272b38' }, outfit: { style: 'stripes', color: '#f1ece2', accent: '#2b2a35' } }),
  pilot: character({ hair: { style: 'short', color: '#5b3a24' }, outfit: { style: 'jacket', color: '#7c4a2c', accent: '#f2e9d8' }, sunglasses: true, headset: true }),
  kid: character({ build: 'kid', hair: { style: 'curly', color: '#5a3320' }, outfit: { style: 'stripes', color: '#ffd23f', accent: '#ef6f3c' }, blush: true }),
  dancer: character({ hair: { style: 'afro', color: '#40261d' }, outfit: { style: 'jacket', color: '#d63f86', accent: '#ffe27a' }, sunglasses: true }),
};
export type CastName = keyof typeof CAST;

/** A different, colour-matched background character for every seed. */
export function extra(seed: number): CharacterDesign {
  const r = seeded(seed * 7919 + 13);
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const [color, accent] = pick([['#e4573f', '#ffe3b0'], ['#1f9d8f', '#f6c945'], ['#5b6fd0', '#f4e9d2'], ['#e8a13a', '#7a3b1e'], ['#8c4f9f', '#f3c6d8'], ['#4f8a4a', '#f1e3b2'], ['#d65a86', '#fff0dc'], ['#6d7a92', '#ffd36b']] as const);
  const hat = r() < 0.42 ? pick(['cap', 'beanie', 'bowler', 'turban', 'cowboy'] as const) : 'none';
  const man = r() < 0.5;
  return character({
    build: pick(['normal', 'normal', 'tall', 'short', 'round', 'thin'] as const),
    hair: { style: man ? pick(['short', 'curly', 'bald', 'spiky'] as const) : pick(['bun', 'long', 'ponytail', 'curly'] as const), color: pick(['#2b2226', '#4a2c1d', '#7c4526', '#a9aeb9', '#c98b3c'] as const) },
    hat: { style: hat, color: pick(['#2c4a86', '#c23b32', '#e8952e', '#3f7f6b', '#5a4636'] as const) },
    outfit: { style: pick(['plain', 'polo', 'shirt', 'stripes', 'hoodie', 'kurta', 'jacket', 'overalls'] as const), color, accent },
    glasses: r() < 0.22,
    moustache: man && r() < 0.35 ? '#33272a' : undefined,
  });
}
