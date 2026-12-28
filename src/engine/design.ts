/**
 * Designs: what a character looks like, and how one design grows out of another.
 * A change lists only what differs. Everything else comes from the design or class it extends.
 */
import type { Actor, Build } from './actor.ts';
import { custom, customNames, nearest } from './custom.ts';
import { carryProblems } from './carry/places.ts';
import { fightProblems, mergeFights, type FightChanges } from './fight/skill/profile.ts';
// Loaded for what they define: `character()` alone must know every ready-made part and piece of clothing, also in the short bundle of one scene.
import './parts.ts';
import './wardrobe.ts';
import { HAIRS, HATS, OUTFITS, type Look, type Wear, type Worn } from './draw.ts';

/** Body types. Pass one as `build`. */
export const BUILDS = {
  normal: {},
  tall: { hip: 0.8, leg: 0.41, torso: 0.56, shoulder: 0.47, arm: 0.3 },
  short: { hip: 0.5, leg: 0.265, torso: 0.44, shoulder: 0.36, arm: 0.235 },
  round: { waist: 0.24, chest: 0.15, depth: 0.15, hip: 0.6, leg: 0.315 },
  fat: { waist: 0.264, chest: 0.2, depth: 0.14, belly: 0.11, hip: 0.62, leg: 0.325 },
  thin: { waist: 0.13, chest: 0.098, depth: 0.095 },
  kid: { hip: 0.4, leg: 0.215, torso: 0.36, waist: 0.14, chest: 0.1, shoulder: 0.29, arm: 0.195, head: 0.24, foot: 0.105 },
  boss: { waist: 0.22, chest: 0.17, depth: 0.14, hip: 0.72, leg: 0.37, torso: 0.6, shoulder: 0.5, arm: 0.31, head: 0.28 },
} satisfies Record<string, Partial<Build>>;
export type BuildName = keyof typeof BUILDS | (string & {});
const builds: Record<string, Partial<Build>> = { ...BUILDS };
/** Name your own body proportions. Anything left out stays as in the normal build. */
export const defineBuild = (name: string, sizes: Partial<Build>): string => ((builds[name] = sizes), name);
export const DEFAULT_BUILD: Build = { hip: 0.67, leg: 0.345, foot: 0.125, torso: 0.5, waist: 0.165, chest: 0.115, depth: 0.115, head: 0.265, arm: 0.265, shoulder: 0.42 };

type Change<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: Change<T[K]> | null } : T;
/**
 * A partial design. Nested parts merge, so `{ hat: { color: '#c23b32' } }` keeps the rest of the hat.
 * `null` removes something. `parts` merge by style; `{ style: 'bag', remove: true }` takes one off.
 */
export type DesignChanges = { [K in Exclude<keyof Look, 'parts' | 'wear' | 'fights'>]?: Change<Look[K]> | null } & {
  build?: BuildName | Partial<Build>;
  parts?: (Worn & { remove?: boolean })[];
  /** Clothes and accessories by name. A new piece takes the place of whatever was in its slot; `remove: true` takes one off. */
  wear?: (Wear & { remove?: boolean })[];
  /** How they fight. Arts and powers add up, see `mergeFights`: `extend(fighter('boxing', 'expert'))`. */
  fights?: FightChanges | null;
};
/** A finished design. Give it to `actor({ look })`, or grow another from it with `extend`. */
export type CharacterDesign = Look & {
  build: Partial<Build>;
  /** A new design with some things changed. The original stays as it is. */
  extend: (changes: DesignChanges) => CharacterDesign;
};

const HEX = /^#[0-9a-f]{6}$/i;
const SHAPE = ['headWide', 'headTall', 'headSquare', 'bodySquare', 'belly'];
const SHAPES = { eyes: ['normal', 'wide', 'happy', 'closed', 'squint', 'wink', 'angry'], mouth: ['flat', 'smile', 'grin', 'open', 'gasp', 'worry', 'grit', 'frown'] };
const KEYS = ['build', 'skin', 'hair', 'hat', 'outfit', 'glasses', 'sunglasses', 'eyepatch', 'headset', 'blush', 'moustache', 'beard', 'parts', 'wear', 'carry', 'fights', 'face', 'art'];
const EYEWEAR = ['glasses', 'sunglasses', 'eyepatch', 'headset'] as const;
const builtInWear = (): string[] => [...HATS.filter((h) => h !== 'none'), ...OUTFITS, ...EYEWEAR, ...customNames('hat'), ...customNames('outfit')];
/** Everything that can be named in `wear`. */
export const wearNames = (): string[] => [...customNames('wear'), ...builtInWear()];

/** Everything wrong with a design or a change to one, in plain words. */
export function designProblems(c: DesignChanges): string[] {
  const bad: string[] = [];
  const one = (part: string, value: unknown, options: readonly string[], define: string) => {
    if (value === undefined || value === null || options.includes(value as string)) return;
    if (custom('wear', String(value))) {
      bad.push(`${part} "${value}" is something to wear. Write it as wear: [{ style: "${value}" }]`);
      return;
    }
    const near = nearest(String(value), options);
    bad.push(`${part} "${value}" does not exist.${near ? ` Did you mean "${near}"?` : ''} Use one of: ${options.join(', ')}. Or make your own with ${define}('${value}', ...) before this`);
  };
  const color = (part: string, value: unknown) => {
    if (value !== undefined && value !== null && !(typeof value === 'string' && HEX.test(value))) bad.push(`${part} "${value}" must be a six-digit colour like "#e4573f"`);
  };
  for (const k of Object.keys(c)) if (!KEYS.includes(k) && k !== 'extend') {
    const near = nearest(k, KEYS);
    bad.push(`"${k}" is not part of a design.${near ? ` Did you mean "${near}"?` : ''} Use: ${KEYS.join(', ')}`);
  }
  if (typeof c.build === 'string') one('build', c.build, Object.keys(builds), 'defineBuild');
  else for (const [k, v] of Object.entries(c.build ?? {})) {
    if (!(k in DEFAULT_BUILD) && !SHAPE.includes(k)) bad.push(`build.${k} does not exist. Use: ${[...Object.keys(DEFAULT_BUILD), ...SHAPE].join(', ')}`);
    else if (typeof v !== 'number' || !(v >= 0)) bad.push(`build.${k} must be a number of metres`);
  }
  if (c.hair) one('hair.style', c.hair.style, [...HAIRS, ...customNames('hair')], 'defineHair'), color('hair.color', c.hair.color);
  if (c.hat) one('hat.style', c.hat.style, [...HATS, ...customNames('hat')], 'defineHat'), color('hat.color', c.hat.color), color('hat.accent', c.hat.accent);
  if (c.outfit) {
    one('outfit.style', c.outfit.style, [...OUTFITS, ...customNames('outfit')], 'defineOutfit');
    for (const k of ['color', 'accent', 'pants', 'sleeves'] as const) color(`outfit.${k}`, c.outfit[k]);
  }
  bad.push(...carryProblems(c.carry), ...fightProblems(c.fights));
  color('moustache', c.moustache);
  color('beard', c.beard);
  color('skin', c.skin);
  for (const p of c.parts ?? []) one('parts.style', p.style, customNames('part'), 'definePart'), color(`${p.style}.color`, p.color), color(`${p.style}.accent`, p.accent);
  for (const p of c.wear ?? []) if (typeof p !== 'object') bad.push(`wear "${p}" is only a name. Write it as wear: [{ style: "${p}" }]`); else one('wear.style', p.style, wearNames(), 'defineWearable'), color(`${p.style}.color`, p.color), color(`${p.style}.accent`, p.accent);
  for (const k of ['inkColor', 'arms', 'legs', 'hands', 'feet'] as const) if (c.art?.[k]) color(`art.${k}`, c.art[k]);
  for (const kind of ['eyes', 'mouth'] as const) {
    const v = c.face?.[kind];
    for (const name of typeof v === 'string' ? [v] : Object.values(v ?? {})) if (!custom(kind, name as string)) one(`face.${kind}`, name, [...SHAPES[kind], ...customNames(kind)], kind === 'eyes' ? 'defineEyes' : 'defineMouth');
  }
  return bad;
}
const insist = (who: string, bad: string[]) => {
  if (bad.length) throw new Error(`${who}:\n- ${bad.join('\n- ')}`);
};

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);
function deep(a: Plain, b: Plain): Plain {
  const out: Plain = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (v === undefined) continue;
    if (v === null) delete out[k];
    else if (isPlain(v)) out[k] = deep(isPlain(out[k]) ? (out[k] as Plain) : {}, v);
    else out[k] = v;
  }
  return out;
}
const mergeParts = (a: Worn[] = [], b: DesignChanges['parts'] = []): Worn[] => {
  const out = [...a];
  for (const { remove, ...p } of b) {
    const i = out.findIndex((q) => q.style === p.style);
    if (remove) i >= 0 && out.splice(i, 1);
    else if (i >= 0) out[i] = { ...out[i], ...p };
    else out.push(p as Worn);
  }
  return out;
};

/** Put clothes on: built-in hats and outfits go to their own fields, everything else into `wear`, one piece to a slot. */
function dress(d: Plain, base: Wear[], changes: DesignChanges['wear']): void {
  const list = [...base];
  const NONE = { style: 'none', color: '#000000' };
  const slotOf = (style: string) => custom('wear', style)?.slot;
  const clear = (slot: string) => {
    for (let i = list.length - 1; i >= 0; i--) if (slotOf(list[i].style) === slot) list.splice(i, 1);
  };
  for (const { remove, ...p } of changes ?? []) {
    const slot = slotOf(p.style);
    if (slot) {
      const i = list.findIndex((q) => q.style === p.style);
      if (remove) { if (i >= 0) list.splice(i, 1); continue; }
      if (i >= 0) { list[i] = { ...list[i], ...p }; continue; }
      clear(slot);
      if (slot === 'head') d.hat = NONE;
      if (slot === 'eyes') for (const e of EYEWEAR.slice(0, 3)) delete d[e];
      if (slot === 'torso') d.outfit = { style: 'plain', color: p.color ?? custom('wear', p.style)!.color ?? '#6d7a92' };
      list.push(p);
      continue;
    }
    const field = (EYEWEAR as readonly string[]).includes(p.style) ? 'eyes' : (HATS as readonly string[]).includes(p.style) || custom('hat', p.style) ? 'hat' : 'outfit';
    const now = d[field] as Plain | undefined;
    if (field === 'eyes') {
      if (p.style !== 'headset') { clear('eyes'); for (const e of EYEWEAR.slice(0, 3)) delete d[e]; }
      if (remove) delete d[p.style];
      else d[p.style] = true;
    } else if (remove) {
      if (now?.style === p.style) d[field] = field === 'hat' ? NONE : { style: 'plain', color: now.color };
    } else {
      clear(field === 'hat' ? 'head' : 'torso');
      d[field] = { color: '#6d7a92', ...(now?.style === p.style ? now : {}), ...p };
    }
  }
  if (list.length) d.wear = list;
  else delete d.wear;
}

const withExtend = (d: Plain): CharacterDesign => {
  // Hidden from loops and copies, so a design stays plain data.
  Object.defineProperty(d, 'extend', { value: (changes: DesignChanges) => mergeDesign(d as unknown as CharacterDesign, changes, 'extend()'), enumerable: false });
  return d as unknown as CharacterDesign;
};

/** Apply changes to a design. `who` is named in errors. Works on copies made with `{ ...design }` too. */
export function mergeDesign(base: Look & { build?: Partial<Build> }, changes: DesignChanges | undefined, who = 'mergeDesign()'): CharacterDesign {
  if (!changes) return withExtend({ ...base });
  insist(who, designProblems(changes));
  const { build, parts, wear, fights, ...rest } = changes;
  const out = deep(base as unknown as Plain, rest as Plain);
  // Taking off hair or a hat leaves "none", which the renderers understand.
  if (!out.hair) out.hair = { style: 'none', color: '#000000' };
  if (!out.hat) out.hat = { style: 'none', color: '#000000' };
  if (parts || base.parts) out.parts = mergeParts(base.parts, parts);
  if (wear || base.wear) dress(out, base.wear ?? [], wear);
  if (fights !== undefined) { const f = mergeFights(base.fights, fights); if (f) out.fights = f; else delete out.fights; }
  // A build name is a whole new body; an object changes only those sizes.
  if (build) out.build = typeof build === 'string' ? { ...DEFAULT_BUILD, ...builds[build] } : { ...DEFAULT_BUILD, ...base.build, ...build };
  return withExtend(out);
}

/**
 * Make a character. Give an `outfit` or some `wear`; anything left out gets a sensible default.
 * Mistakes throw an error that says how to fix them.
 */
export function character(c: { build?: BuildName | Partial<Build>; hair?: Look['hair']; hat?: Look['hat']; outfit?: Look['outfit'] } & Omit<Partial<Look>, 'hair' | 'hat' | 'outfit'>): CharacterDesign {
  const { build = 'normal', wear, ...rest } = c;
  insist('character()', designProblems(c as DesignChanges));
  const d: Plain = {
    outfit: { style: 'plain', color: '#6d7a92' },
    ...rest,
    hair: c.hair ?? { style: 'short', color: '#3a2620' },
    hat: c.hat ?? { style: 'none', color: '#000000' },
    build: { ...DEFAULT_BUILD, ...(typeof build === 'string' ? builds[build] : build) },
  };
  if (wear) dress(d, [], wear);
  return withExtend(d);
}

/** Any actor class, for traits and `designOf`. */
export type ActorClass<T extends Actor = Actor> = (new (...args: any[]) => T) & { design?: DesignChanges };

/**
 * The full design of a class: its parents' designs first, then its own changes on top.
 * Worked out afresh each time, so a change to a parent always reaches its children.
 */
export function designOf(type: { name: string; design?: DesignChanges }): CharacterDesign | undefined {
  const chain: { name: string; design: DesignChanges }[] = [];
  for (let c = type as { name: string; design?: DesignChanges } | null; c && c !== Function.prototype; c = Object.getPrototypeOf(c)) {
    if (Object.hasOwn(c, 'design') && c.design) chain.unshift({ name: c.name || 'a trait', design: c.design });
  }
  if (!chain.length) return undefined;
  let d: CharacterDesign = character({ outfit: { style: 'plain', color: '#6d7a92' } });
  for (const c of chain) d = mergeDesign(d, c.design, `${c.name}.design${c.name === type.name ? '' : ` (parent of ${type.name})`}`);
  return d;
}
