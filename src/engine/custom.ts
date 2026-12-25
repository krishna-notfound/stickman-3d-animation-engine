/**
 * Your own parts, faces, walks and actions. Everything built in is only a starting point:
 * define something once with a name, then use that name anywhere a built-in name works.
 *
 * Nothing here needs the engine to be edited. Call these at the top level of your own file.
 */
import type { ComponentType } from 'react';
import type { Actor, Pose } from './actor.ts';
import type { Look } from './draw.ts';
import type { Vec3 } from './math.ts';
import type { Paint, Sculpt } from './solid/sculpt.ts';
import type { Tailor } from './tailor.ts';

/** What a part is told about itself: the options written in the design, and where things are. */
export interface PartInfo {
  color: string;
  accent: string;
  look: Look;
  /** The part's own entry in the design, with any extra options you put there. */
  options: Record<string, unknown>;
  /**
   * A point on the surface. On the head: azimuth (0 nose, + the character's left), elevation (0 ears, 1.57 top),
   * and distance (1 is the skin). On the body: azimuth, height from waist 0 to neck 1, and metres off the cloth.
   */
  on: (az: number, height: number, off?: number) => Vec3;
}

/** Tools for drawing a part on the 2D figure. Positions use the same angles as `on`. */
export interface Brush {
  ctx: CanvasRenderingContext2D;
  /** Pixels in one head radius (head parts) or one metre (body parts). */
  R: number;
  /** Width of the ink line in pixels. */
  line: number;
  color: string;
  accent: string;
  look: Look;
  pose: Pose;
  options: Record<string, unknown>;
  /** How far the head or body is turned from the viewer: 0 faces us, 3.14 faces away. */
  turn: number;
  /** Loose-hair swing, -0.5 to 0.5. */
  lag: number;
  /** Where a point lands in pixels. `z` above 0 faces the viewer. */
  at: (az: number, height: number, off?: number) => { x: number; y: number; z: number };
  /** Filled, ink-edged shape through surface points `[azimuth, height, off?]`. */
  blob: (points: [number, number, number?][], fill: string, ink?: number) => void;
  /** Filled, ink-edged disc on the surface. */
  disc: (az: number, height: number, radius: number, fill: string, ink?: number, off?: number) => void;
  /** Line through surface points. */
  stroke: (points: [number, number, number?][], color: string, width?: number) => void;
}

export interface SolidProps { frame: number; pose: Pose; part: PartInfo; /** Head radius in metres. */ size: number }

/**
 * One part. Give at least one of `sculpt`, `draw` or `Solid`.
 * - `sculpt` is the easy way: build it from balls and tubes once, and it appears in both styles.
 * - `draw` / `behind` replace the 2D version with your own canvas drawing.
 * - `Solid` replaces the 3D version with any React Three Fiber component (metres, centred on the head or hips).
 */
export interface PartDef {
  sculpt?: (s: Sculpt, p: PartInfo) => void;
  draw?: (b: Brush) => void;
  /** Drawn before the head or body, so it is hidden by it. */
  behind?: (b: Brush) => void;
  Solid?: ComponentType<SolidProps>;
  /** Hats only: how low the hat sits, as an elevation. Built-in hair is flattened above it. */
  line?: number;
  /** Rotation in radians for each frame, around `pivot`: a wagging tail, a spinning propeller. */
  move?: (m: { frame: number; lag: number; pose: Pose }) => Vec3;
  pivot?: (p: PartInfo) => Vec3;
}

/** Paints clothes. One definition works in both styles. Angles go round the body from the front (0), heights from waist (0) to neck (1). */
export interface ClothBrush {
  color: string;
  accent: string;
  options: Record<string, unknown>;
  band: (h0: number, h1: number, color: string) => void;
  patch: (points: [number, number][], color: string, ink?: number) => void;
  line: (points: [number, number][], color?: string, width?: number) => void;
  dot: (az: number, h: number, radius: number, color: string, ink?: number) => void;
  /** Draw anything flat on the cloth: canvas code in a space where 1 is `size` metres, centred, with y down. */
  art: (az: number, h: number, size: number, draw: (ctx: CanvasRenderingContext2D) => void) => void;
}
export interface OutfitDef {
  paint?: (c: ClothBrush) => void;
  /** Raised or flowing parts, in metres: skirts, capes, armour. Appears in both styles. */
  sculpt?: (s: Sculpt, p: PartInfo) => void;
  /** Start from a built-in outfit and add to it. */
  base?: string;
}

/** One eye or the mouth, drawn around `x, y`. `R` is the head radius in pixels, `w` is below 1 when turned away. */
export interface FaceBrush {
  ctx: CanvasRenderingContext2D;
  x: number; y: number; R: number; w: number; line: number; ink: string;
  /** -1 for the eye on the left of the picture, 1 for the right, 0 for the mouth. */
  side: number;
  gazeX: number; gazeY: number;
  /** Mouth opening from talking, 0 to 1. */
  open: number;
  /** True while a line is being spoken: draw a calm resting mouth when `open` is near 0. */
  talking: boolean;
  look: Look;
  /** The built-in shape this replaces, such as `happy` or `wide`. Eyes get `closed` during a blink, so draw something for it. */
  mode: string;
}
export type FaceDraw = (b: FaceBrush) => void;

/** Where something is worn. A new piece replaces what was in its slot. */
export type Slot = 'head' | 'eyes' | 'ears' | 'face' | 'neck' | 'torso' | 'over' | 'chest' | 'waist' | 'legs' | 'back' | 'hands' | 'wrist' | 'feet';
/**
 * Clothes, shoes, jewellery, bags: one description that appears in both styles and fits every body.
 * `make` is given a tailor with ready tools. `draw`, `behind` and `Solid` can replace either style by hand.
 */
export interface WearableDef {
  slot: Slot;
  make?: (t: Tailor) => void;
  /** Colours used when the wearer gives none. */
  color?: string;
  accent?: string;
  /** Higher numbers are worn on top. The slot sets a sensible default. */
  layer?: number;
  /** For searching the wardrobe. */
  tags?: string[];
  about?: string;
  /** A blanket or cloak that covers the arms too: they come out under its hem. */
  overArms?: boolean;
  line?: PartDef['line'];
  move?: PartDef['move'];
  pivot?: PartDef['pivot'];
  draw?: PartDef['draw'];
  behind?: PartDef['behind'];
  Solid?: PartDef['Solid'];
}

/** `run` gives commands to the actor starting at frame `t`, and returns the frame when it ends. */
export type ActionDef<O = Record<string, unknown>> = (a: Actor, t: number, options: O) => number;

const tables = { hair: new Map<string, PartDef>(), hat: new Map<string, PartDef>(), part: new Map<string, PartDef>(), outfit: new Map<string, OutfitDef>(), eyes: new Map<string, FaceDraw>(), mouth: new Map<string, FaceDraw>(), action: new Map<string, ActionDef<never>>(), wear: new Map<string, WearableDef>() };
type Tables = typeof tables;
type Def<K extends keyof Tables> = Tables[K] extends Map<string, infer D> ? D : never;

export const custom = <K extends keyof Tables>(kind: K, name: string | undefined): Def<K> | undefined => (name === undefined ? undefined : tables[kind].get(name) as Def<K> | undefined);
export const customNames = (kind: keyof Tables): string[] => [...tables[kind].keys()];

function part(kind: 'hair' | 'hat' | 'part', name: string, def: PartDef): string {
  if (!def.sculpt && !def.draw && !def.behind && !def.Solid) throw new Error(`${kind} "${name}" has nothing to show. Give it a sculpt, draw or Solid.`);
  tables[kind].set(name, def);
  return name;
}
export const defineHair = (name: string, def: PartDef): string => part('hair', name, def);
export const defineHat = (name: string, def: PartDef): string => part('hat', name, def);
/** Anything else worn on the head or body: ears, horns, wings, a tail, a backpack. Used in `parts: [{ style: name }]`. */
export const definePart = (name: string, def: PartDef): string => part('part', name, def);
export const defineOutfit = (name: string, def: OutfitDef): string => (tables.outfit.set(name, def), name);
export const defineEyes = (name: string, draw: FaceDraw): string => (tables.eyes.set(name, draw), name);
export const defineMouth = (name: string, draw: FaceDraw): string => (tables.mouth.set(name, draw), name);
/** Add something to the wardrobe. Wear it with `wear: [{ style: name }]`. */
export function defineWearable(name: string, def: WearableDef): string {
  if (!def.make && !def.draw && !def.Solid && !def.behind) throw new Error(`wearable "${name}" has nothing to show. Give it make: (t) => { ... }`);
  if (!(def.slot in SLOTS)) throw new Error(`wearable "${name}": slot "${def.slot}" does not exist. Use one of: ${Object.keys(SLOTS).join(', ')}`);
  tables.wear.set(name, def);
  return name;
}
/** Slots with their usual layer, and the part of the figure they move with. */
export const SLOTS: Record<Slot, { layer: number; on: 'head' | 'body' | 'hand' | 'foot' }> = {
  legs: { layer: 0, on: 'body' }, torso: { layer: 1, on: 'body' }, waist: { layer: 2, on: 'body' }, over: { layer: 3, on: 'body' }, chest: { layer: 4, on: 'body' }, back: { layer: 5, on: 'body' }, neck: { layer: 6, on: 'body' },
  face: { layer: 1, on: 'head' }, eyes: { layer: 2, on: 'head' }, ears: { layer: 3, on: 'head' }, head: { layer: 4, on: 'head' },
  hands: { layer: 1, on: 'hand' }, wrist: { layer: 2, on: 'hand' }, feet: { layer: 1, on: 'foot' },
};

/** Name a move once and play it on any actor with `actor.act(name, t, options)`. */
export const defineAction = <O = Record<string, unknown>>(name: string, run: ActionDef<O>): string => (tables.action.set(name, run as ActionDef<never>), name);

/** The closest valid name, for helpful errors. */
export function nearest(value: string, options: readonly string[]): string | undefined {
  const d = (a: string, b: string) => {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const t = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = t;
      }
    }
    return row[b.length];
  };
  const best = options.map((o) => ({ o, n: d(value.toLowerCase(), o.toLowerCase()) })).sort((a, b) => a.n - b.n)[0];
  return best && best.n <= Math.max(2, value.length * 0.4) ? best.o : undefined;
}
export type { Paint };
