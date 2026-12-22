/** The character maker, and unnamed background people. No ready-made characters live here: see `presets/`. */
import { character, type CharacterDesign } from './design.ts';
import { seeded } from './math.ts';

export { BUILDS, character, defineBuild, designOf, designProblems, mergeDesign, wearNames } from './design.ts';
export type { ActorClass, BuildName, CharacterDesign, DesignChanges } from './design.ts';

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
