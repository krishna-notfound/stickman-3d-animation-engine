/** Works out what a character is wearing, in layer order, for both renderers. */
import { custom, SLOTS, type ClothBrush, type PartDef, type WearableDef } from './custom.ts';
import type { Art, Look } from './draw.ts';
import { tone } from './solid/sculpt.ts';
import { tailor } from './tailor.ts';

export interface Worn3 { name: string; def: WearableDef; on: 'head' | 'body' | 'hand' | 'foot'; part?: PartDef; options: Record<string, unknown> & { color: string; accent: string } }

const done = new WeakMap<object, Worn3[]>();
/** Pieces in the order they are put on. */
export function wearing(look: Look): Worn3[] {
  if (!look.wear?.length) return [];
  let list = done.get(look.wear);
  if (!list) {
    list = look.wear.flatMap((w) => {
      const def = custom('wear', w.style);
      if (!def) return [];
      const color = w.color ?? def.color ?? '#6d7a92';
      const options = { ...w, color, accent: w.accent ?? def.accent ?? tone(color, -0.35) };
      const layer = def.layer ?? SLOTS[def.slot].layer;
      const part: PartDef = {
        sculpt: def.make && ((s, p) => def.make!(tailor({ solid: s, info: p, look, layer, place: SLOTS[def.slot].on }))),
        draw: def.draw, behind: def.behind, Solid: def.Solid, line: def.line, move: def.move, pivot: def.pivot,
      };
      // Sculpted shapes are cached for each description, so it has to be the same function every time.
      if (def.make) part.sculpt = sculptOf(def, layer);
      return [{ name: w.style, def, on: SLOTS[def.slot].on, part, options, layer }];
    }).sort((a, b) => a.layer - b.layer);
    done.set(look.wear, list);
  }
  return list;
}
const sculpts = new WeakMap<WearableDef, PartDef['sculpt']>();
function sculptOf(def: WearableDef, layer: number): PartDef['sculpt'] {
  let f = sculpts.get(def);
  if (!f) sculpts.set(def, (f = (s, p) => def.make!(tailor({ solid: s, info: p, look: p.look, layer, place: SLOTS[def.slot].on }))));
  return f;
}

/** Everything that is painted on the cloth of the torso. */
export function clothPainters(look: Look): { name: string; paint: (c: ClothBrush) => void; info: { color: string; accent: string; options: Record<string, unknown> } }[] {
  return wearing(look).filter((w) => w.on === 'body' && w.def.make).map((w) => ({
    name: w.name,
    info: { color: w.options.color, accent: w.options.accent, options: w.options },
    paint: (c) => w.def.make!(tailor({ cloth: c, look, layer: 0, place: 'body' })),
  }));
}

const arts = new WeakMap<object, Art>();
/** Drawing settings with sleeves, trousers, shoes and gloves added. The design's own `art` wins. */
export function dressedArt(look: Look, shared?: Art): Art {
  // Sleeves of a built-in outfit, such as the shirt under an apron.
  if (look.outfit?.sleeves) shared = { ...shared, sleeves: { color: look.outfit.sleeves, length: 0.9, wide: 1.1 } };
  if (!look.wear?.length) return { ...shared, ...look.art };
  let art = arts.get(look.wear);
  if (!art) {
    art = {};
    for (const w of wearing(look)) w.def.make?.(tailor({ art, look, layer: 0, place: w.on, info: { ...w.options, options: w.options } }));
    arts.set(look.wear, art);
  }
  return { ...shared, ...art, ...look.art };
}

/** How far round the front is left open by whatever covers the shirt. Undefined when nothing does. */
export function coverOf(look: Look): number | undefined {
  let open: number | undefined;
  for (const w of wearing(look)) if (w.on === 'body') w.def.make?.(tailor({ look, layer: 0, info: { ...w.options, options: w.options }, cover: (o) => (open = Math.min(open ?? 9, o)) }));
  return open;
}
/** How far round the front a piece can still be seen under what is worn over it. Undefined when nothing covers it. */
export function openOver(look: Look, piece: string): number | undefined {
  const list = wearing(look);
  const at = list.findIndex((w) => w.name === piece);
  let open: number | undefined;
  for (const w of list.slice(at + 1)) if (w.on === 'body' && w.def.slot === 'over') w.def.make?.(tailor({ look, layer: 0, info: { ...w.options, options: w.options }, cover: (o) => (open = Math.min(open ?? 9, o)) }));
  return open;
}
/** How low the lowest hat from the wardrobe sits. */
export function hatLine(look: Look): number | undefined {
  const lines = wearing(look).map((w) => (w.def.slot === 'head' ? w.def.line ?? 0.5 : undefined)).filter((v) => v !== undefined);
  return lines.length ? Math.min(...lines) : undefined;
}
