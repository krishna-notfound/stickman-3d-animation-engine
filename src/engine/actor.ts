/**
 * Actor: write a performance as a list of commands, then read a full 3D pose
 * for any frame with `pose(frame)`.
 *
 * Rules that keep movement believable:
 *  - Footsteps are planned first. A planted foot never moves; the body travels over it.
 *  - `pose()` is a pure function of the frame number, so Remotion can render frames in any order.
 *  - Eyes move first, the head follows, then the body.
 */
import { away, between, counter, onTop, topOf, type Slab } from './across.ts';
import { hugOf, type HugOptions } from './hug.ts';
import { drawIt, Gear, holdIt, putBack, type DrawOptions, type Hold } from './carry/gear.ts';
import { holstersOf, type GearState } from './carry/places.ts';
import type { StarThrow } from './carry/throws.ts';
import { backInto, through, type Ride } from './aboard.ts';
import type { Smoke } from './Smoke.tsx';
import { widthOf, type Being } from './bodies.ts';
import { bumpInto, type Bump, type BumpOptions } from './bump.ts';
import { curveOf, freeGoal, join, letTouch, lineOf, round, type Company, type Curve, type P2 } from './company.ts';
import { joined, LIFE, personLife, smallLooks, type Extra, type Feeling, type Matter, type Plan } from './life.ts';
import { custom, customNames, nearest } from './custom.ts';
import { DEFAULT_BUILD, designOf, mergeDesign, type DesignChanges } from './design.ts';
import type { Look } from './draw.ts';
import { easeMood, lipsAt, MOODS, moodName, mouthTrack, speech, type TrackOptions, type MouthMood, type MouthShape, type Speech, type TalkLevel } from './mouth.ts';
import {
  add, clamp, dist, dot, flight, forwardOf, lerp, lerp3, monotone, mul, norm, pushed, ramp, rightOf, sub, twoBone, wrapPi, EASE,
  type EaseName, type Vec3,
} from './math.ts';

import {
  bedSheet, bedYaw, COVERS, floorBerth, footOnBed, headAngles, headFrame, lapSheet, lying, mixHeads, settled, sideOfHead, sitting, squared, thick, tip, turned, within,
  type Berth, type Blanket, type Cover, type LieOptions, type Lying,
} from './rest.ts';
import { clothBeside, edgeOf, footRound, heelRoom, hipAbove, hipsOut, legRadius, seatedFoot, seatedLeg, slideFor, type Block, type SeatFront } from './seat.ts';
import type { Held } from './held/held.ts';
import { armOf, footHeight, footOf, GAITS, going, suited, type Gait, type Going, type Stride, type Walker, type WalkStyle } from './walk.ts';
import { draggedBy, type Drag, type DragOptions, type Puller } from './drag.ts';

export type Side = 'L' | 'R';
export type Eyes = 'normal' | 'wide' | 'happy' | 'closed' | 'squint' | 'wink' | 'angry' | 'staring' | 'heavy' | (string & {});
export type Mouth = 'flat' | 'smile' | 'grin' | 'open' | 'gasp' | 'worry' | 'grit' | 'frown' | 'firm' | 'uneasy' | 'parted' | 'call' | 'clench' | 'sob' | (string & {});

/** Body sizes in metres. Change these to get tall, short, wide or thin characters. */
export interface Build {
  hip: number; leg: number; foot: number; torso: number; waist: number; chest: number; depth: number;
  head: number; arm: number; shoulder: number;
  /** Head shape: width and height (1 is round), and 0 to 1 for how boxy it is. */
  headWide?: number; headTall?: number; headSquare?: number;
  /** A round belly: how far it stands out over the waist, in metres, to the sides and ahead. Clothes go over it. 0.1 is fat. */
  belly?: number;
  /** 0 is the usual bean, 1 is a box. */
  bodySquare?: number;
}
export { DEFAULT_BUILD } from './design.ts';

/** Every channel can be keyed directly in code. Angles are radians, distances are metres. */
export const CHANNELS = {
  yaw: 0, lean: 0, sway: 0, twist: 0, crouch: 0, lift: 0, shiftF: 0, shiftR: 0, squash: 1,
  headYaw: 0, headPitch: 0, headRoll: 0, headPop: 0,
  swingL: 0.05, swingR: 0.05, outL: 0.2, outR: 0.2, bendL: 0.3, bendR: 0.3,
  gazeX: 0, gazeY: 0, brow: 0, browTilt: 0, mouthOpen: 0, sweat: 0, tears: 0,
  /** Extra head pitch with no limit, for lying down. */
  headTilt: 0,
  /** On the toes: how far the heels are up, in radians. 0.6 gives about 7 cm. */
  tiptoe: 0,
} as const;
export type Channel = keyof typeof CHANNELS;

/** World point, body-relative point ({right, up, forward} from the hips), or a function of the frame. */
export type Target = Vec3 | { right: number; up: number; forward: number } | ((t: number) => Vec3);

/**
 * Anybody with a head and a place: an actor or an animal. `lookAt`, `turnToward`, `point`, `walkTo` and `standNear` take one of
 * these, and follow it while it moves. `roomFor` says how far from its middle somebody has to stop.
 */
export interface Somebody { headPoint(t: number): Vec3; rootAt(t: number): Vec3; roomFor?(from: Vec3, t: number): number }
export const isSomebody = (v: unknown): v is Somebody => typeof v === 'object' && v !== null && typeof (v as Somebody).headPoint === 'function' && typeof (v as Somebody).rootAt === 'function';

export interface FootPose { ankle: Vec3; toe: Vec3; planted: boolean; /** 0 to 1: how far it is on its way through the air. */ swing?: number; /** Height of the ground below. */ floor?: number; /** The floor of a thing that leans, for somebody it carries: a point of it, and which way it looks. */ plane?: { at: Vec3; up: Vec3 } }
export interface LimbPose { a: Vec3; mid: Vec3; end: Vec3 }
/** Metres a frame by which the speed of a body changes at most, even in a hard fight. More is a jump to another place. */
const SET_DOWN = 0.6;
/** How far the head may give way when the body starts, stops or is hit, in heads. */
const LOOSE = 0.3;
export interface Pose {
  frame: number; build: Build; root: Vec3; yaw: number; hips: Vec3; torsoTop: Vec3; torsoYaw: number; squash: number;
  headCenter: Vec3; headYaw: number; headPitch: number; headRoll: number; headPop: number; hairLag: number; /** While walking: how far loose ends of cloth swing. */ stride?: number;
  armL: LimbPose; armR: LimbPose; legL: LimbPose; legR: LimbPose; footL: FootPose; footR: FootPose;
  face: { /** One quiet tear on each cheek, 0..1. */ weep?: number; /** The moustache: 0 tips up, 0.5 level, 1 hanging. */ droop?: number; eyes: Eyes; mouth: Mouth; brow: number; browTilt: number; gazeX: number; gazeY: number; mouthOpen: number; /** True while a line is being spoken. */ talking?: boolean; /** Shape of the mouth while speaking, and the mood it keeps. */ lips?: MouthShape; lipMood?: MouthMood; blink: boolean; sweat: number; tears?: number };
  /** The head is tipped over, because its owner lies on the back. */
  tipped?: boolean;
  /** The whole body is tipped over: somebody flies, rolls or falls. */
  tumbling?: boolean;
  /** Cloth below the waist that its weight does not hold: water carries it. How far a point of it moves; `down` is 0 at the waist and 1 at the feet. */
  flow?: (at: Vec3, core: Vec3, down: number) => Vec3;
  /** Ink style: this hand is at the own head, so before or behind is measured there and not at the trunk. */
  atHead?: { L?: boolean; R?: boolean };
  /** Ink style: this drawing lies a little nearer to the viewer than the other one, in metres, or further away. */
  nearer?: number;
  /** Carried by an animal or a cart: each leg on its own side of it. */
  carried?: { wide: number };
  /** On a bed: how far they have come to lie there, 0 to 1, and the bed. */
  rest?: { w: number; on: Lying };
  /** The bed they lie on, will lie on or have left: its sling, cushion and blanket stay there. */
  bed?: Lying;
  /** The blanket over them, drawn with the figure. */
  blanket?: Blanket;
  /** Clothes and cloth in the hands, drawn with the figure. */
  held?: Held[];
  /** For every entry of `carry` in the design: is the weapon out, and how does its scabbard hang now? */
  gear?: GearState[];
}

/**
 * A time in which the whole body is moved by something else, such as a fight. It blends in over `in` frames, and after `until` the
 * actor goes on from `end`: where the middle of the body, both heels and the direction are then.
 */
export interface Performance {
  from: number; in: number; until: number; out: number;
  core: (t: number) => Partial<Core>;
  /** Writes arms, legs, feet and head. `w` is how far it has blended in, 0 to 1. */
  pose: (pose: Pose, t: number, w: number) => void;
  end: { at: [number, number]; yaw: number; L: { heel: Vec3; yaw: number }; R: { heel: Vec3; yaw: number } };
}

export interface Give { start: number; take: number; end: number; from: Side; side: Side; /** Set for a thing that both hold with two hands: its width. */ width?: number; /** Where the thing is, the middle of it for a wide one: `things: { tray: { name: 'tray', at: g.at } }`. */ at: (f: number) => Vec3; /** Put down on a counter: it lies there from `put`, has slid over at `slid`, and is taken at `take`. */ laid?: { put: number; slid: number; from: Vec3; to: Vec3 } }
/** An object in flight. `at` gives its position on any frame. */
export interface Throw { start: number; release: number; land: number; side: Side; target: Vec3; at: (f: number, from?: Vec3) => Vec3; /** Set by `receive()`. */ caught?: { by: Actor; side: Side } }
/** A straight flight of stairs. Give `ground` to the actor and the treads to `climb()`. */
export interface Stairs { ground: (x: number, z: number) => number; treads: Vec3[]; facing: number; rise: number; depth: number; top: number }
export function stairs(o: { at: [number, number]; facing?: number; count?: number; rise?: number; depth?: number }): Stairs {
  const facing = o.facing ?? Math.PI / 2;
  const count = o.count ?? 5;
  const rise = o.rise ?? 0.16;
  const depth = o.depth ?? 0.32;
  const f = forwardOf(facing);
  const along = (x: number, z: number) => (x - o.at[0]) * f[0] + (z - o.at[1]) * f[2];
  return {
    facing, rise, depth, top: count * rise,
    ground: (x, z) => clamp(Math.floor(along(x, z) / depth + 1 + 1e-6), 0, count) * rise,
    treads: Array.from({ length: count }, (_, i) => [o.at[0] + f[0] * (i + 0.5) * depth, (i + 1) * rise, o.at[1] + f[2] * (i + 0.5) * depth]),
  };
}
/** The middle of a body: what every limb hangs on. */
export interface Core { root: Vec3; yaw: number; front: Vec3; side: Vec3; rest: { w: number; on: Lying } | null; hips: Vec3; torsoTop: Vec3; torsoYaw: number; squash: number; lean: number; sway: number; axis: Vec3; air: number; relL: number; relR: number; headBase: Vec3; /** What a walk does to the body now. */ going?: Going }
/**
 * Something that carries an actor for a while: a horse, a cart. It changes the actor's own standing pose and is asked on every frame
 * between `from` and `until`. Hands that were given something to do keep doing it.
 */
export interface Carrier {
  from: number; until: number;
  /** Called before anything is read, so that a carrier that was moved later can correct where the actor is set down. */
  settle?: () => void;
  body: (t: number, own: Core) => Core;
  foot: (t: number, side: Side, own: FootPose) => FootPose;
  /** Direction in which the knee points, or null for the usual one. */
  knee: (t: number, side: Side) => Vec3 | null;
  hand: (t: number, side: Side, own: Vec3) => Vec3;
  /** The finished bend of a leg, when it is not the usual one. */
  bend?: (t: number, side: Side, leg: LimbPose) => LimbPose;
  /** How far the near leg stands out from the middle, in metres. The ink style draws each leg on its own side. */
  wide: number;
}
/** Anything an actor can ride. */
export interface Rideable<O, R> { carry: (who: Actor, from: number, until: number, o?: O) => R }
export type Dance = 'bounce' | 'disco' | 'twist' | 'bhangra';
export interface Strike { start: number; hit: number; end: number; side: Side; tool: number }
/** How far a tool leans forward from upright when it lands. */
const TOOL_HIT = 1.3;
/** Forward lean of a tool during a strike: tipped back on the wind-up, whipped forward on the hit. */
export function toolAngle(s: Strike, f: number): number {
  const back = lerp(0.35, -0.75, ramp(f, s.start, s.hit - 6));
  const hit = lerp(back, TOOL_HIT, ramp(f, s.hit - 3, s.hit, 'in'));
  return lerp(hit, 0.35, ramp(f, s.end - 12, s.end));
}

export { defineWalk, GAITS, type Gait, type WalkStyle } from './walk.ts';

/** One face. `sweat` and `tears` are the comic signs, `weep` is one quiet tear on each cheek. `droop` is the moustache: 0 with its tips up, 0.5 level, 1 hanging. */
export interface Face { eyes: Eyes; mouth: Mouth; brow: number; tilt: number; sweat?: number; tears?: number; weep?: number; droop?: number }
export const EXPRESSIONS: Record<string, Face> = {
  neutral: { eyes: 'normal', mouth: 'flat', brow: 0, tilt: 0 },
  happy: { eyes: 'happy', mouth: 'grin', brow: 0.5, tilt: 0 },
  smile: { eyes: 'normal', mouth: 'smile', brow: 0.3, tilt: 0 },
  smug: { eyes: 'squint', mouth: 'smile', brow: 0.35, tilt: 0.12 },
  shock: { eyes: 'wide', mouth: 'gasp', brow: 1, tilt: -0.2 },
  worried: { eyes: 'normal', mouth: 'worry', brow: 0.5, tilt: -0.8, sweat: 1 },
  angry: { eyes: 'angry', mouth: 'grit', brow: -0.5, tilt: 0.9 },
  bored: { eyes: 'squint', mouth: 'flat', brow: -0.1, tilt: 0 },
  sad: { eyes: 'normal', mouth: 'frown', brow: 0.3, tilt: -0.8 },
  curious: { eyes: 'normal', mouth: 'flat', brow: 0.7, tilt: 0.2 },
  laugh: { eyes: 'closed', mouth: 'open', brow: 0.6, tilt: 0 },
  asleep: { eyes: 'closed', mouth: 'flat', brow: -0.1, tilt: -0.1 },
  cry: { eyes: 'closed', mouth: 'frown', brow: 0.5, tilt: -1.1, tears: 1 },
  love: { eyes: 'happy', mouth: 'smile', brow: 0.4, tilt: -0.2 },
  tender: { eyes: 'closed', mouth: 'smile', brow: 0.35, tilt: -0.45 },
  dizzy: { eyes: 'squint', mouth: 'worry', brow: 0.6, tilt: -0.5 },
  effort: { eyes: 'squint', mouth: 'grit', brow: 0, tilt: 0.5, sweat: 0.6 },
  // Serious faces, without any comic sign. For a whole film of them see `tone: 'serious'`.
  grave: { eyes: 'normal', mouth: 'firm', brow: -0.45, tilt: 0.1, droop: 0.55 },
  uneasy: { eyes: 'normal', mouth: 'uneasy', brow: 0.2, tilt: -0.85, droop: 0.65 },
  afraid: { eyes: 'staring', mouth: 'parted', brow: 0.7, tilt: -1.3, droop: 0.75 },
  strained: { eyes: 'squint', mouth: 'clench', brow: -0.55, tilt: 0.85, droop: 0.6 },
  alarmed: { eyes: 'staring', mouth: 'call', brow: 1.05, tilt: -0.2, droop: 0.6 },
  weeping: { eyes: 'heavy', mouth: 'sob', brow: 0.2, tilt: -1.35, weep: 1, droop: 0.95 },
};
const DROOP: Record<string, number> = { frown: 1, worry: 0.75, grit: 0.6, firm: 0.5, uneasy: 0.65, parted: 0.7, call: 0.6, clench: 0.6, sob: 0.95 };
const GLAD = ['smile', 'grin', 'open'];
/** How far the moustache hangs. It follows the mouth, and worried brows alone keep it from looking like a smile. */
export const droopOf = (e: Face): number => e.droop ?? DROOP[e.mouth] ?? (e.tilt <= -0.3 && !GLAD.includes(e.mouth) ? 0.6 : 0);
/** The same moment in a serious film: no drops, no fountains of tears, and no moustache that smiles by itself. */
export function soberly(pose: Pose): Pose {
  const f = pose.face;
  return { ...pose, face: { ...f, sweat: 0, tears: 0, weep: Math.max(f.weep ?? 0, f.tears ?? 0), droop: Math.max(f.droop ?? 0, GLAD.includes(f.mouth) ? 0 : 0.5) } };
}
export type Expression = keyof typeof EXPRESSIONS;
/** Name your own expression. `eyes` and `mouth` may be built-in shapes or ones from `defineEyes` and `defineMouth`. */
export function defineExpression(name: string, e: Partial<Face>): string {
  EXPRESSIONS[name] = { eyes: 'normal', mouth: 'flat', brow: 0, tilt: 0, ...e };
  return name;
}
/** One tread of a stair. */
const CLIMB: Gait = { ...GAITS.walk, step: 0.32, frames: 13, both: 0.25, knee: 1 };
const circle = (who: string, t: number) => {
  const text = `lookAt goes in a circle (${who}, frame ${Math.round(t)}): this person looks at a place that is worked out from the own pose, usually a.lookAt((f) => a.handPoint(f, 'R'), t), or two people look at each other's hands. Use the arm without the face: a.lookAt((f) => a.arm(f, 'R').end, t). For the own body: a.bodyAt(f).`;
  // In the browser React only says "error #520" and keeps the reason to itself.
  if (typeof document !== 'undefined') console.error(text);
  return new Error(text);
};
const unknown = (kind: string, name: string, options: string[], define: string) => {
  const near = nearest(name, options);
  return new Error(`Unknown ${kind} "${name}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${options.join(', ')}. Or make your own with ${define}('${name}', ...).`);
};

interface Key { t: number; v: number; ease: EaseName }
/** A thing that four hands hold: each pair stands so far from its middle, in metres. */
const WIDE = 0.05;
/** Nobody bows deeper than this to give or take something, in radians: rather the two are told to come nearer. */
const BOW = 0.6;
/** A wide thing on a counter is taken at the near part of its sides: so much of its width before the middle. */
const NEAR = 0.25;
/** On the toes, in radians. */
const TOES = 0.7;
/** From the middle of somebody to the front of the body. */
const room = (who: Actor): number => who.build.depth * (who.build.waist / 0.165) * 1.12 + (who.build.belly ?? 0);
/** An arm gives this much more than its length at ease, in lengths of the upper arm (see `twoBone`). */
const STRETCH = 0.22;
interface Pulse { ch: Channel; t: number; v: number; in: number; hold: number; out: number; ease: EaseName }
interface FootEvent { lift: number; land: number; pos: Vec3; yaw: number; height: number; heel: number; /** A step of a walk: how long the heel rolls up before it, how high it is kicked up behind, and carried in front. */ roll?: number; kick?: number; clear?: number; /** How steeply the heel comes down first, as a part of `heel`. */ strike?: number; /** The ground under it rises to the toes, in radians. */ slope?: number }
/** A way with its corners walked round, not turned at. */
function wayOf(points: Vec3[]): { length: number; at: (d: number) => Vec3; dir: (d: number) => number; /** The first `d` metres of it: where they end, and the corners on them. */ part: (d: number) => [Vec3, Vec3[]] } {
  const parts = points.slice(1).map((p, i) => ({ a: points[i], b: p, l: dist(points[i], p) })).filter((q) => q.l > 1e-4);
  const length = parts.reduce((n, q) => n + q.l, 0);
  const on = (d: number): Vec3 => { for (const q of parts) { if (d <= q.l || q === parts[parts.length - 1]) return lerp3(q.a, q.b, d / q.l); d -= q.l; } return points[0]; };
  const at = (d: number): Vec3 => {
    if (parts.length < 2) return on(d);
    const w = Math.max(0, Math.min(0.5, d, length - d));
    return mul([-1, -0.5, 0, 0.5, 1].reduce((sum, k): Vec3 => add(sum, on(d + k * w)), [0, 0, 0] as Vec3), 0.2);
  };
  const part = (d: number): [Vec3, Vec3[]] => { const corners: Vec3[] = []; let far = 0; for (const q of parts) { far += q.l; if (far < d - 0.05) corners.push(q.b); } return [on(d), corners]; };
  return { length, at, part, dir: (d) => { const [p, q] = [at(Math.max(0, d - 0.05)), at(Math.min(length, d + 0.05))]; return Math.atan2(q[0] - p[0], q[2] - p[2]); } };
}
interface HandMove { t: number; in: number; end: number; out: number; target: Target; ease: EaseName; arc: number; /** It holds the edge of the blanket. */ holds?: boolean }
interface Gaze { t: number; target: Target | null; /** Given in the metres of what carries them, like the goal of a hand. */ aboard?: boolean; /** Lets go of what comes behind them, instead of turning the head over to the other shoulder. */ soft?: boolean; /** Only a small look: this much of the way there. */ share?: number }
/** A floor spot, or somebody to walk up to. */
export type Goal = [number, number] | Somebody;

/** Who someone is: how they move, rest, react and speak. Give these to `actor({ ... })`, or set them as fields of a class. */
export interface Personality {
  /** Used by `walkTo` when no style is given. */
  walkStyle: WalkStyle;
  /** The face when nothing else is happening. */
  restFace: Expression;
  /** Body channels at rest, such as `{ lean: 0.1, outL: 0.4 }`, and where the hands rest. */
  restPose: Partial<Record<Channel, number>>;
  restHands: Partial<Record<Side, Target>>;
  /** Size of gestures and arm swing: 0.6 is calm, 1 is normal, 1.4 is lively. */
  energy: number;
  /** Speed of walking and turning. 1 is normal. */
  quickness: number;
  /** Frames before reacting. `react(t)` adds it. */
  reaction: number;
  /** Mouth movement while talking: syllable speed, how wide it opens, and head nods. */
  speech: { speed?: number; open?: number; nods?: boolean };
  /** Plain data for whatever makes the sound, such as `{ name: 'deep', pitch: 0.9 }`. The engine only stores it. */
  voice: Record<string, unknown>;
}

export interface ActorOptions extends Partial<Personality> { /** A design from `character()`, or only the changes to a class or role. */ look?: DesignChanges; at?: [number, number]; facing?: number; build?: Partial<Build>; seed?: number; /** Draw this actor in 2D or 3D, whatever the scene uses. */ style?: '2d' | '3d'; ground?: (x: number, z: number) => number; /** Finds a bed by name for `lieOn(t, 'bed')`: a set that knows its furniture gives this. */ /** Finds the seat under a point, as the place knows it. */ seat?: (hips: Vec3, yaw: number) => SeatFront | undefined; berth?: (name: string, near: Vec3) => Berth }

/** Named directions for `facing` and `turnTo`, as seen by a camera on the +Z side. */
export const FACE = { camera: 0, right: Math.PI / 2, left: -Math.PI / 2, away: Math.PI, cameraRight: 0.75, cameraLeft: -0.75 };

/**
 * Poses that are kept, for checks only: they ask for the same moment again and again. `most`: moments kept
 * for each person. A drawing keeps none: it would gain nothing, and what is drawn may change a body on one frame.
 * `plans` rises with every change of a plan, of people and animals, and then nothing old counts any more: whoever looks at somebody else depends on
 * that one too. Only of those who were there when a scene was planned (`born` up to `cast`): a check may build helpers, and nobody of the scene knows them.
 * `deep`: how many poses are being worked out right now, one inside the other.
 */
export const POSES = { plans: 0, born: 0, cast: 0, most: 0, deep: 0 };
/** Direction for `facing`: from one place toward another, a little open to the viewer. Give floor spots `[x, z]` or points `[x, y, z]`. */
export function towardYaw(from: Vec3 | [number, number], to: Vec3 | [number, number], open = 0.35): number {
  const at = (p: Vec3 | [number, number]) => (p.length === 3 ? [p[0], p[2]] : [p[0], p[1]]);
  const [a, b] = [at(from), at(to)];
  return wrapPi(Math.atan2(b[0] - a[0], b[1] - a[1])) * (1 - clamp(open, 0, 1));
}
export class Actor implements Personality {
  /** What this type looks like. A class lists only what differs from its parent. */
  static design: DesignChanges | undefined = undefined;

  // Personality. Subclasses set these as plain fields. They are read while performing, never in the
  // constructor, because a subclass field does not exist yet when the parent constructor runs.
  walkStyle: WalkStyle = 'walk';
  restFace: Expression = 'neutral';
  restPose: Personality['restPose'] = {};
  restHands: Personality['restHands'] = {};
  energy = 1;
  quickness = 1;
  reaction = 6;
  speech: Personality['speech'] = {};
  voice: Personality['voice'] = {};
  private given: Partial<Personality>;

  readonly build: Build;
  readonly look: Look;
  readonly style?: '2d' | '3d';
  /** Frames on which a camera is nearer than an arm: then a drawn figure is drawn solid, because a flat card has no inside. Set by whoever leads the camera there. */
  closeAt?: (f: number) => boolean;
  /** What this actor does and when. The scene checker reads it. */
  readonly log: { t: number; kind: string; until: number; /** Of a push: the name of the thing, and where the hands are on it. */ what?: string; at?: (t: number) => Vec3 }[] = [];
  /** Mistakes noticed while directing, in plain words. */
  readonly problems: string[] = [];
  /** The ready role this one was made from, or grew out of: 'ninja'. A fight with levels finds there what such a person can do. */
  readonly role?: string;
  /** Set for crowd members, which the scene checker treats as scenery. */
  background = false;
  /** Everybody who was made in the same `together()`. Null for whoever was made alone: see company.ts. */
  readonly company: Company | null;
  /** Clothes and cloth to hold, put on and take off: made with `held()`. */
  readonly held: Held[] = [];
  private keys: Partial<Record<Channel, Key[]>> = {};
  private pulses: Pulse[] = [];
  private feet: Record<Side, FootEvent[]>;
  private pathX: { t: number; v: number }[];
  private pathZ: { t: number; v: number }[];
  private hands: Record<Side, HandMove[]> = { L: [], R: [] };
  private looks: Gaze[] = [];
  private faces: { t: number; e: Expression }[] = [];
  private lines: Speech[] = [];
  private overrides: { t0: number; t1: number; fn: (p: Pose, t: number) => void }[] = [];
  private strides: Stride[] = [];
  private ground: (x: number, z: number) => number;
  private berth?: ActorOptions['berth'];
  private seatBelow?: ActorOptions['seat'];
  private beds: { t0: number; t1: number; out: number; back: number; on: Lying }[] = [];
  private flats: { t0: number; t1: number; out: number; back: number; /** Asleep from here to there: then the face looks up. */ sleep?: [number, number] }[] = [];
  private seats: { t0: number; /** Standing again. */ t1: number; height: number; back: number; front?: number; facing?: number; still?: boolean; close?: boolean; /** Frames of sitting down and of getting up. */ down: number; up: number; /** A frame on which they surely sit still there. */ calm?: number; /** Worked out when it is first needed. */ solid?: Block & { slide: number; lift?: Partial<Record<Side, number>> } }[] = [];
  /** Jumps from one height to another: the body flies on its own arc, whatever is below. */
  private leaps: { t0: number; t1: number; y0: number; y1: number; top: number; peak: number; /** How far the legs part on the way, 0 to 1: a leap out of a run. */ split?: number }[] = [];
  private carriers: Carrier[] = [];
  private covers: { t: number; in: number; to: number; color?: string }[] = [];
  protected seed: number;
  private flat: boolean;
  private busyUntil = -Infinity;
  private tips: { t0: number; t1: number; side: Side }[] = [];
  private performances: Performance[] = [];
  private coreCache = new Map<number, ReturnType<Actor['computeCore']>>();
  /** Poses held on purpose. */
  private stays: [number, number][] = [];
  /** What the body adds by itself, for those made in `together()`. */
  private life?: { edits: number; plan: Plan; of: Map<number, Extra> };
  private alive = false;

  constructor(o: ActorOptions = {}) {
    const design = designOf(new.target);
    // A finished design replaces the look of the class. A list of changes is laid over it.
    const finished = typeof (o.look as { extend?: unknown } | undefined)?.extend === 'function';
    const look = (design && !finished ? mergeDesign(design, o.look, `new ${new.target.name}({ look })`) : o.look) as (Look & { build?: Partial<Build> }) | undefined;
    this.given = o;
    this.build = { ...DEFAULT_BUILD, ...look?.build, ...o.build };
    this.look = look ?? { hair: { style: 'short', color: '#3a2620' }, hat: { style: 'none', color: '#000000' }, outfit: { style: 'plain', color: '#6d7a92' } };
    // `{ ...ROLES.student, hat: undefined }` means: no hat.
    if (!this.look.hat || !this.look.outfit || !this.look.hair) this.look = { ...this.look, hair: this.look.hair ?? { style: 'none', color: '#000000' }, hat: this.look.hat ?? { style: 'none', color: '#000000' }, outfit: this.look.outfit ?? { style: 'plain', color: '#6d7a92' } };
    this.ground = o.ground ?? (() => 0);
    this.flat = !o.ground;
    this.berth = o.berth;
    this.seatBelow = o.seat;
    this.seed = o.seed ?? 1;
    this.style = o.style;
    this.company = join(this);
    if (this.company && o.ground) this.ground = this.company.on(o.ground);
    const [x, z] = o.at ?? [0, 0];
    const yaw = o.facing ?? 0;
    this.keys.yaw = [{ t: -1e6, v: yaw, ease: 'inOut' }];
    this.pathX = [{ t: -1e6, v: x }];
    this.pathZ = [{ t: -1e6, v: z }];
    const plant = (s: Side): FootEvent => ({ lift: -1e6, land: -1e6, pos: this.stancePoint([x, 0, z], yaw, s), yaw: this.toeOut(yaw, s), height: 0, heel: 0 });
    this.feet = { L: [plant('L')], R: [plant('R')] };
  }

  // ---------------------------------------------------------------- low level

  /** A personality value: what this one actor was given, or else what its class says. */
  trait<K extends keyof Personality>(name: K): Personality[K] {
    return (this.given[name] ?? this[name]) as Personality[K];
  }
  /** The frame this character reacts on, for something that happens at `t`. */
  react(t: number): number {
    return t + this.trait('reaction');
  }
  private base(ch: Channel): number {
    return this.trait('restPose')[ch] ?? CHANNELS[ch];
  }

  /** Reach value `v` on a channel at frame `t`, easing from the previous key. */
  key(ch: Channel, t: number, v: number, ease: EaseName = 'inOut'): this {
    const list = (this.keys[ch] ??= [{ t: -1e6, v: this.base(ch), ease: 'inOut' }]);
    list.push({ t, v, ease });
    list.sort((a, b) => a.t - b.t);
    return this.touch();
  }
  /** Hold the current value until `t`, so the next key starts moving from there. */
  hold(ch: Channel, t: number): this;
  /** Stay in this pose on purpose from `t` until `until`: only the breath goes on. It matters for those made in `together()`: they never quite stand still (life.ts). */
  hold(t: number, until?: number): this;
  hold(a: Channel | number, b = Infinity): this {
    if (typeof a === 'number') { this.stays.push([a, b]); return this.touch(); }
    return this.key(a, b, this.keyed(a, b));
  }
  /** Move a channel from its current value to `v` between two frames. */
  move(ch: Channel, from: number, to: number, v: number, ease: EaseName = 'inOut'): this {
    return this.hold(ch, from).key(ch, to, v, ease);
  }
  /** Add `v` to a channel for a moment: `in` frames up, `hold`, `out` frames back. Pulses stack. */
  pulse(ch: Channel, t: number, v: number, inF = 5, hold = 0, out = 8, ease: EaseName = 'inOut'): this {
    this.pulses.push({ ch, t, v, in: inF, hold, out, ease });
    return this.touch();
  }
  /** Change any part of the finished pose directly between two frames. */
  override(t0: number, t1: number, fn: (pose: Pose, t: number) => void): this {
    this.overrides.push({ t0, t1, fn });
    return this;
  }
  /** Hand the whole body over for a time. Face, eyes, mouth and voice stay with the actor. See `fight/`. */
  perform(p: Performance): this {
    if (p.from < this.busyUntil - 0.5) this.problems.push(`a fight at frame ${Math.round(p.from)} starts before the last walk or turn ends at frame ${Math.round(this.busyUntil)}. Start it later.`);
    const [x, z] = [monotone(this.pathX, p.from), monotone(this.pathZ, p.from)];
    this.pathX.push({ t: p.from, v: x }, { t: p.until - 0.02, v: x }, { t: p.until, v: p.end.at[0] });
    this.pathZ.push({ t: p.from, v: z }, { t: p.until - 0.02, v: z }, { t: p.until, v: p.end.at[1] });
    const now = this.channel('yaw', p.until);
    this.move('yaw', p.until - 0.02, p.until, now + wrapPi(p.end.yaw - now));
    for (const s of ['L', 'R'] as const) this.step(s, p.until - 0.02, p.until - 0.01, p.end[s].heel, p.end[s].yaw, 0, 0);
    this.performances.push(p);
    this.busyUntil = Math.max(this.busyUntil, p.until);
    return this.touch();
  }
  private performed(t: number): { p: Performance; w: number } | null {
    const p = this.performances.find((q) => t > q.from && t < q.until + q.out);
    return p ? { p, w: ramp(t, p.from, p.from + p.in) * (1 - ramp(t, p.until, p.until + p.out)) } : null;
  }
  /** A foot in the own metres: those of the vehicle for somebody it carries. `pose` gives it in the world. */
  footAt(t: number, s: Side): FootPose { return this.foot(t, s, this.core(t).air); }
  /** The middle of the body on a frame, without arms, legs and face. */
  middle(t: number): Core { return this.core(t); }
  /** There is a floor up here that the place does not know: a truck, a roof, the end of a ladder. They stand on it as far as `room` metres round. */
  floorAt(p: Vec3, room: number): this {
    const below = this.ground;
    if (room <= 0 || Math.abs(below(p[0], p[2]) - p[1]) < 0.02) return this;
    this.ground = (x, z) => (Math.abs(x - p[0]) <= room && Math.abs(z - p[2]) <= room ? p[1] : below(x, z));
    this.flat = false;
    return this.touch();
  }
  /** Height of the ground at a place. */
  groundAt(x: number, z: number): number {
    return this.flat ? 0 : this.ground(x, z);
  }
  /** Put a hand on a target. It stays until `releaseHand`, or until another hand move replaces it. The body does not bend for it: that does `reachTo`. */
  hand(side: Side, t: number, target: Target, o: { frames?: number; ease?: EaseName; arc?: number; until?: number; out?: number } = {}): this {
    const inF = o.frames ?? 8;
    const list = this.hands[side];
    const last = list[list.length - 1];
    if (LIFE.on && this.justWalked(t) && !(last && last.t > t - 5)) return this.leads(side, t - 5, target, { ...o, frames: inF + 5 });
    return this.leads(side, t, target, o);
  }
  private leads(side: Side, t: number, target: Target, o: { frames?: number; ease?: EaseName; arc?: number; until?: number; out?: number }): this {
    const inF = o.frames ?? 8;
    const list = this.hands[side];
    const last = list[list.length - 1];
    if (last && t < last.t) this.problems.push(`hand ${side}: a move at frame ${Math.round(t)} was added after one at frame ${Math.round(last.t)}. Give commands in time order.`);
    if (last && last.end > t + inF) {
      last.end = t + inF;
      last.out = 1;
    }
    list.push({ t, in: inF, end: o.until ?? Infinity, out: o.out ?? 10, target, ease: o.ease ?? 'inOut', arc: o.arc ?? 0 });
    return this.touch();
  }
  /** Where to stand to be `by` metres nearer to a point, as [x, z] in words. */
  private nearer(p: Vec3, t: number, by: number): string {
    const r = this.core(t).root;
    const d = Math.max(1e-4, Math.hypot(p[0] - r[0], p[2] - r[2]));
    const k = Math.min(1, (by + 0.05) / d);
    return `[${lerp(r[0], p[0], k).toFixed(2)}, ${lerp(r[2], p[2], k).toFixed(2)}]`;
  }
  /** Where a hand has been since before the first picture, until something moves it. */
  handFrom(side: Side, target: Target): this {
    this.hands[side].unshift({ t: -1e6, in: 1, end: Infinity, out: 10, target, ease: 'inOut', arc: 0 });
    return this.touch();
  }
  releaseHand(side: Side, t: number, frames = 10): this {
    const last = this.hands[side][this.hands[side].length - 1];
    if (last) {
      last.end = Math.min(last.end, t);
      last.out = frames;
    }
    return this.touch();
  }

  // ---------------------------------------------------------------- locomotion

  /**
   * Walk to [x, z], or up to a person or an animal, starting at `t`. Returns the frame of arrival.
   * With somebody as the goal they stop `gap` metres before them, where those are on arrival. `turn: false` walks without turning: backwards,
   * or aside. Several people: `inStep` and `ownRhythm` of rhythm.ts. Made in `together()` they go round people and things that stand in
   * the way, in the same time; `past: b` brushes past b instead, at a finger's width.
   */
  walkTo(goalOf: Goal, t: number, o: { style?: WalkStyle; turn?: boolean; frames?: number; armSwing?: number; gap?: number; /** Corners on the way: walked round without a stop. */ via?: [number, number][]; /** Set by itself: two runs that became one. */ joined?: boolean; /** Set by itself: the run ends in a jump, without a closing step. */ open?: boolean; /** For people in step: how many steps, and which foot goes first. */ steps?: number; first?: Side; /** Close past this one, on purpose. */ past?: Somebody; /** A finished curve, walked as it is. */ curve?: P2[] } = {}): number {
    this.early('walkTo', t);
    const style = o.style ?? this.trait('walkStyle');
    const on = this.goesOn(goalOf, t, style, o); if (on !== null) return on;
    const down = this.landsRunning(goalOf, t, style, o); t = down ?? t;
    if (!GAITS[style]) throw unknown('walk style', style, Object.keys(GAITS), 'defineWalk');
    const g = suited(GAITS[style], this.walker(t));
    let to = isSomebody(goalOf) ? this.upTo(goalOf, t, g, o) : goalOf;
    if (!to) return t;
    const from: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    const free = this.freeWay(from, to, t, g, o, goalOf);
    if (free) to = free.to;
    const goal: Vec3 = [to[0], 0, to[1]];
    const curve = o.curve ? lineOf([[from[0], from[2]], ...o.curve]) : free?.curve;
    const way = curve ?? wayOf([from, ...(o.via ?? []).map(([x, z]): Vec3 => [x, 0, z]), goal]);
    const D = way.length;
    if (D < 0.02) return t;
    // Over the edge of a platform nobody walks: they go to it, jump, and walk on.
    const cliff = o.via || curve ? null : this.cliff(from, goal, D);
    if (cliff) {
      const at = (d: number): [number, number] => [lerp(from[0], goal[0], d / D), lerp(from[2], goal[2], d / D)];
      const before = Math.max(0, cliff.d - (cliff.up ? 0.3 : 0.13));
      const after = Math.min(D, cliff.d + 0.36);
      const there = before > 0.05 ? this.walkTo(at(before), t, o) : t;
      const down = this.jumpTo(at(after), there);
      return D - after > 0.05 ? this.walkTo(to, down, o) : down;
    }
    const done = this.begin();
    const dir = way.dir(0);
    let yaw = this.channel('yaw', t);
    if (o.turn !== false) {
      const delta = wrapPi(dir - yaw);
      if (Math.abs(delta) > 0.02) this.move('yaw', t - 2, t + (g.frames / this.trait('quickness')) * 0.7, yaw + delta);
      yaw += delta;
    }
    // Short legs take shorter steps.
    // Who keeps looking one way while going round corners goes aside or backwards on the whole.
    const along = Math.cos(wrapPi((o.turn === false ? Math.atan2(goal[0] - from[0], goal[2] - from[2]) : dir) - yaw));
    // Aside one foot steps out and the other one follows it; they never cross.
    const aside = Math.abs(along) < 0.35;
    const legs = this.build.leg / DEFAULT_BUILD.leg;
    // Round somebody they take the steps of the straight way, each a little longer: who counts on their arrival is not kept waiting.
    const usual = o.steps ?? Math.max(1, Math.round((free && D < free.straight * 1.15 ? free.straight : D) / (g.step * legs)));
    // The time is that of the usual steps, whatever the feet do in it.
    const time = aside && style !== 'sidle' ? (usual + 1) * (o.frames ?? g.frames / this.trait('quickness')) : 0;
    const strides = !aside || (o.steps && !time) ? usual : clamp(Math.round(D / (Math.min(0.34, g.step * 0.6) * legs)), 1, time ? Math.max(1, Math.floor(time / 10)) : 1e3);
    const steps = aside ? strides * 2 : strides + (o.open ? 0 : 1);
    const F = time ? time / steps : o.frames ?? g.frames / this.trait('quickness');
    const at = way.at;
    // Start with whichever foot is further back.
    const f = forwardOf(dir);
    const behind = (s: Side) => dot(this.lastFoot(s).pos, f);
    const apart = behind('L') - behind('R');
    let side: Side = aside ? (dot(sub(goal, from), rightOf(yaw)) > 0 ? 'R' : 'L') : o.first ?? (Math.abs(apart) < 0.03 && !g.strict ? (this.seed % 2 ? 'L' : 'R') : apart <= 0 ? 'L' : 'R');
    const starts = side;
    let prev = 0;
    // Out of a jump the body goes on as it lands: a second mark at the same place would stop it.
    if (down === null) { this.pathX.push({ t, v: from[0] }); this.pathZ.push({ t, v: from[2] }); }
    for (let k = 1; k <= steps; k++) {
      const last = k === steps;
      const d = Math.min(D, (D * (aside ? Math.ceil(k / 2) : k)) / strides);
      if ((o.via || curve) && o.turn !== false && k > 1) { const next = yaw + wrapPi(way.dir(d) - yaw); if (Math.abs(next - yaw) > 0.01) this.move('yaw', t + (k - 1) * F, t + k * F, (yaw = next), 'linear'); }
      const lat = aside || last || k === strides ? 0.09 : g.width;
      const p = add(at(d), mul(rightOf(yaw), side === 'R' ? lat : -lat));
      const t1 = t + k * F;
      const f = footOf({ F, g, along, aside }, t1);
      const size = (last || k === 1 ? 0.6 : 1) * Math.min(1, D / strides / 0.3);
      this.step(side, k === 1 ? t + F * 0.12 : f.lift, f.land, p, last ? this.toeOut(yaw, side) : yaw + (side === 'R' ? -1 : 1) * (g.toes ?? 0.1), 0, f.heel * (last || k === 1 ? 0.6 : 1));
      Object.assign(this.lastFoot(side), { roll: f.roll, kick: f.kick * size, clear: f.clear * size, strike: f.strike });
      const body = at(aside && k % 2 === 0 ? d : (prev + d) / 2);
      this.pathX.push({ t: t1, v: body[0] });
      this.pathZ.push({ t: t1, v: body[2] });
      prev = d;
      side = side === 'L' ? 'R' : 'L';
    }
    const end = t + steps * F;
    // Settle the stance if the closing foot was not the last one to land.
    this.pulse('lean', t - 2, g.lean, 7, end - t - 9, 9);
    if (g.crouch) this.pulse('crouch', t - 2, g.crouch, 9, end - t - 10, 10);
    this.pulse('lean', end - 3, -0.035, 4, 0, 9);
    this.strides.push({ t0: t, F, steps, first: starts === 'R' ? 1 : -1, g, S: aside ? 0.1 : D / strides, leg: this.build.leg * 2, hip: this.build.hip, along, arms: o.armSwing ?? g.arms * this.trait('energy') });
    this.busyUntil = end;
    this.note('walk', t, end);
    // Cut short it is the same walk with fewer steps: whatever was before the cut stays as it was.
    done(t, end, F, (k) => {
      if (aside) k = Math.ceil(k / 2);
      const [stop, corners] = way.part((D * k) / strides);
      return this.walkTo([stop[0], stop[2]], t, { ...o, style: time ? 'sidle' : style, frames: F, steps: k, first: starts, ...(curve ? { curve: [...corners, stop].map(([x, , z]): P2 => [x, z]) } : { via: o.via && corners.map(([x, , z]): [number, number] => [x, z]) }) });
    });
    return this.touch(), end;
  }

  /** The whole body is moved by something else on this frame, a fight. */
  isPerformed(t: number): boolean { return this.performed(t) !== null; }
  /** Ink style: metres the drawing steps back, behind an animal or a thing that is before them. Set by the scene. */
  behind?: (t: number) => number;
  /** Somebody or something carries them: an animal, a cart, a person. */
  isCarried(t: number): boolean { return !!this.carrierAt(t); }
  /** Where they really go when others are there: not into anybody, and round whoever stands in the way. Null when the straight way is free. */
  private freeWay(from: Vec3, to: [number, number], t: number, g: Gait, o: { via?: P2[]; joined?: boolean; turn?: boolean; frames?: number; steps?: number; past?: Somebody; curve?: P2[] }, goal: Goal): { to: [number, number]; straight: number; curve?: Curve } | null {
    const c = this.company;
    // Whoever gives corners, a number of steps or a way sideways has looked for the room already. Two runs that became one have a corner nobody chose.
    const corners = o.joined ? o.via ?? [] : [];
    if (!c || (o.via && !o.joined) || o.curve || o.steps || o.turn === false || this.rides.length || this.isCarried(t)) return null;
    const skip = [o.past, isSomebody(goal) ? goal : null];
    const F = o.frames ?? g.frames / this.trait('quickness');
    const pace = g.step * (this.build.leg / DEFAULT_BUILD.leg);
    const time = (d: number) => (Math.max(1, Math.round(d / pace)) + 1) * F;
    const start: P2 = [from[0], from[2]];
    const far = (p: P2) => Math.hypot(p[0] - start[0], p[1] - start[1]);
    if (far(to) < 0.02) return null;
    const long = (goal: P2) => [...corners, goal].reduce(([d, a], b): [number, P2] => [d + Math.hypot(b[0] - a[0], b[1] - a[1]), b], [0, start] as [number, P2])[0];
    const end = freeGoal(this, c, corners.at(-1) ?? start, to, t + time(long(to)), skip);
    const straight = long(end);
    const at = (points: P2[]) => { const w = curveOf([start, ...points]); const n = time(w.length < straight * 1.15 ? straight : w.length); return { from: t, until: t + n, at: (f: number): P2 => { const p = w.at(((f - t) / n) * w.length); return [p[0], p[2]]; } }; };
    const way = straight < 0.3 ? null : round(this, c, [...corners, end], at, skip);
    if (o.past) this.brush(o.past, t, t + time(straight));
    if (!way && end[0] === to[0] && end[1] === to[1]) return null;
    return { to: end, straight, ...(way ? { curve: curveOf([start, ...way]) } : {}) };
  }
  /** The first frame on which nothing is planned for them any more. */
  get freeFrom(): number { return Number.isFinite(this.busyUntil) ? this.busyUntil : 0; }
  /** Are they on their way at this moment? */
  goesAt(t: number): boolean { return this.strides.some((s) => t > s.t0 && t < s.t0 + s.steps * s.F); }
  /** Length of a step and frames for it, in a style. */
  paceOf(style: WalkStyle = this.trait('walkStyle')): { stride: number; frames: number } { const g = suited(GAITS[style], this.walker(0)); return { stride: g.step * (this.build.leg / DEFAULT_BUILD.leg), frames: g.frames / this.trait('quickness') }; }
  /** A soft curve from a place through some points, for `walkTo({ curve })`. */
  bent(from: Vec3, points: P2[]): P2[] { return curveOf([[from[0], from[2]], ...points]).line.slice(1); }
  /** Remembers what is planned until now. The function that comes back forgets everything that was added since. */
  mark(): () => void {
    const lists = this.lists();
    const [was, busy, moves, said] = [lists.map((l) => [...l]), this.busyUntil, this.moves.length, this.problems.length];
    return () => { lists.forEach((l, i) => { l.splice(0, l.length, ...was[i]); }); this.busyUntil = busy; this.moves.length = moves; this.problems.length = said; this.touch(); };
  }
  /**
   * Runs or walks into somebody, so that they touch exactly on frame `t`, and both feel it: the other one gives way, by weight and by where it was hit.
   * `a.bumps(b, 60, { on: [4, 0], style: 'run' })`. Give the other one the own commands first. Frame, place and direction of the touch come back, for whatever shall fall.
   */
  bumps(who: Being, t: number, o?: BumpOptions): Bump { const hit = bumpInto(this, who, t, o); this.note('bumps', t, t + 12); return hit; }
  /** Loses the balance toward `way` and finds it again `far` metres on: `step` two steps after the body, `hop` both feet leave the ground one after the other. Returns the frame when they stand. */
  staggers(way: Vec3, far: number, t: number, how: 'step' | 'hop' = 'step'): number {
    const root = this.core(t).root;
    const yaw = this.channel('yaw', t);
    let to: P2 = [root[0] + way[0] * far, root[2] + way[2] * far];
    if (this.company) to = freeGoal(this, this.company, [root[0], root[2]], to, t + 10, []);
    // The foot on the side of the push goes first, or the legs would cross.
    const first: Side = dot(way, rightOf(yaw)) >= 0 ? 'R' : 'L';
    const late: Side = first === 'R' ? 'L' : 'R';
    const goal: Vec3 = [to[0], 0, to[1]];
    const over = add(goal, mul(way, how === 'step' ? far * 0.22 : 0.02));
    const [a, b] = how === 'step' ? [[1, 8], [7, 15]] : [[0, 7], [5, 12]];
    const high = how === 'step' ? 0.07 : 0.13;
    this.step(first, t + a[0], t + a[1], this.stancePoint(over, yaw, first), this.toeOut(yaw, first), high, 0.4);
    this.step(late, t + b[0], t + b[1], this.stancePoint(goal, yaw, late), this.toeOut(yaw, late), high, 0.4);
    // The body comes a little too far and back, and then the first foot is put right.
    this.step(first, t + 18, t + 25, this.stancePoint(goal, yaw, first), this.toeOut(yaw, first), 0.035, 0.3);
    this.glideTo([over[0], over[2]], t, t + 11);
    this.glideTo(to, t + 13, t + 24);
    this.busyUntil = Math.max(this.busyUntil, t + 26);
    this.note('staggers', t, t + 26);
    return this.touch(), t + 26;
  }
  /** They touch somebody on purpose, on their way. */
  brush(who: Somebody, from: number, until: number): this { letTouch(this, who as Actor, from, until); return this; }
  /** The last walk as it was asked for. */
  private wayAsked: { goal: Goal; t: number; style: WalkStyle; o: NonNullable<Parameters<Actor['walkTo']>[2]>; moves: number } | null = null;
  /** A way that begins where the last one ends is one way with a corner in it: nobody stops there. Null: this one begins from standing. */
  private goesOn(goal: Goal, t: number, style: WalkStyle, o: NonNullable<Parameters<Actor['walkTo']>[2]>): number | null {
    const was = this.wayAsked, last = this.moves[this.moves.length - 1];
    this.wayAsked = { goal, t, style, o, moves: this.moves.length };
    if (!LIFE.on || !was || !last?.F || this.moves.length !== was.moves + 1 || Math.abs(t - last.end) > 3 || was.style !== style || !Array.isArray(was.goal) || !Array.isArray(goal)) return null;
    if ([o, was.o].some((q) => q.turn === false || q.steps || q.frames || q.first)) return null;
    const a = this.rootAt(was.t), [bx, bz] = was.o.via?.at(-1) ?? [a[0], a[2]]; const c = o.via?.[0] ?? goal;
    const bend = wrapPi(Math.atan2(c[0] - was.goal[0], c[1] - was.goal[1]) - Math.atan2(was.goal[0] - bx, was.goal[1] - bz));
    if (Math.abs(bend) > 1.75 || Math.hypot(c[0] - was.goal[0], c[1] - was.goal[1]) < 0.3) return null;
    this.undo(); this.wayAsked = null;
    return this.walkTo(goal, was.t, { ...was.o, ...o, style, via: [...(was.o.via ?? []), was.goal, ...(o.via ?? [])], joined: !was.o.via && !o.via || !!was.o.joined });
  }
  /** Do they come running to where they jump off, and jump on the same way? Then the run goes over into the jump: no closing step, no stop, the knees bend in the last stride. The frame of the take-off. */
  private runsInto(to: P2, t: number): number | null {
    const last = this.moves[this.moves.length - 1], was = this.wayAsked, w = this.strides[this.strides.length - 1];
    if (!LIFE.on || !this.company || !last?.F || !was || !w || this.moves.length !== was.moves + 1 || Math.abs(t - last.end) > 3 || w.S / w.F < 0.05 || w.steps < 3 || !Array.isArray(was.goal) || was.o.turn === false || was.o.steps) return null;
    const [a, b] = [this.rootAt(last.end - w.F * 2), this.rootAt(last.end)];
    if (Math.hypot(to[0] - b[0], to[1] - b[2]) < 0.3 || Math.abs(wrapPi(Math.atan2(to[0] - b[0], to[1] - b[2]) - Math.atan2(b[0] - a[0], b[2] - a[2]))) > 0.6) return null;
    this.undo(); const end = this.walkTo(was.goal, was.t, { ...was.o, style: was.style, open: true }); this.wayAsked = null;
    return end;
  }
  /** Who lands and runs on the same way does not stand up first: the run begins as the feet come down. The frame of the landing. */
  private landsRunning(goal: Goal, t: number, style: WalkStyle, o: NonNullable<Parameters<Actor['walkTo']>[2]>): number | null {
    const s = this.leaps[this.leaps.length - 1];
    if (!LIFE.on || !this.company || !s || t < s.t1 || t > s.t1 + 8 || o.turn === false || o.steps || !Array.isArray(goal) || this.pathX[this.pathX.length - 1]?.t !== s.t1 || this.paceOf(style).stride / this.paceOf(style).frames < 0.05) return null;
    const [a, b] = [this.rootAt(s.t1 - 6), this.rootAt(s.t1)]; const c = o.via?.[0] ?? goal;
    return Math.abs(wrapPi(Math.atan2(c[0] - b[0], c[1] - b[2]) - Math.atan2(b[0] - a[0], b[2] - a[2]))) > 0.8 ? null : s.t1;
  }
  /** Did a walk end just now? Then what comes next begins while the last step still lands. */
  private justWalked(t: number): boolean { const w = this.strides[this.strides.length - 1]; return !!w && Math.abs(w.t0 + w.steps * w.F - t) < 1.6; }
  /**
   * Keep going until this frame: the last walk or run gets slower steps, or quicker ones, so that it arrives then and nobody waits in the middle of a chase.
   * `girl.walkTo([4, 0], 10, { style: 'run' }); girl.goesUntil(80);` Too short a way for so long a time is said: give it a farther goal.
   */
  goesUntil(until: number): number {
    const last = this.moves[this.moves.length - 1], was = this.wayAsked; const w = this.strides[this.strides.length - 1];
    if (!last?.F || !w || Math.abs(until - last.end) < 0.5) return last?.end ?? until;
    const F = (until - w.t0) / w.steps; const k = F / last.F;
    if (k > 1.35) this.problems.push(`the way up to frame ${Math.round(last.end)} is too short to go on until frame ${Math.round(until)}: it would look like slow motion. Give it a goal ${(((until - w.t0) / last.F - w.steps) * w.S).toFixed(1)} m farther.`);
    else if (k < 0.75) this.problems.push(`the way up to frame ${Math.round(last.end)} is too long to be there at frame ${Math.round(until)}. Let it begin ${Math.round(last.end - until)} frames earlier, or give it a nearer goal.`);
    const from = last.t0, style = was?.style, o = was?.o, goal = was?.goal; if (!goal || !o || was!.moves !== this.moves.length - 1) return last.end;
    const on = LIFE.on; LIFE.on = false; this.undo(); const end = this.walkTo(goal, from, { ...o, style, frames: last.F * clamp(k, 0.75, 1.35) }); LIFE.on = on; this.wayAsked = null;
    return end;
  }

  /** The one who walks, as far as it changes the walk. */
  private walker(t: number): Walker {
    const face = EXPRESSIONS[this.expression(t)] ?? EXPRESSIONS.neutral;
    const mood = face.mouth === 'grin' ? 1 : face.mouth === 'smile' && face.tilt <= 0 ? 0.4 : face.tilt < -0.5 && ['frown', 'sob', 'uneasy'].includes(face.mouth) ? -1 : 0;
    // People without a seed of their own are told apart by where they began.
    const place = this.seed === 1 ? this.pathX[0].v * 7.71 + this.pathZ[0].v * 3.37 : 0;
    const own = Math.abs(Math.sin(this.seed * 12.9898 + place) * 43758.5453) % 1;
    const beside = Math.asin(clamp((clothBeside(this.look, this.build) + 0.03 - this.build.chest * 0.92) / (2 * this.build.arm), 0, 0.9));
    const room = Math.max(0, beside - CHANNELS.outL);
    return { build: this.build, energy: this.trait('energy'), quickness: this.trait('quickness'), mood, own, room };
  }
  /** The spot before somebody who may be on the move, or null for one who is there already. */
  private upTo(who: Somebody, t: number, g: Gait, o: { frames?: number; gap?: number }): [number, number] | null {
    const from: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    const F = o.frames ?? g.frames / this.trait('quickness');
    let there = t;
    let to: [number, number] = [from[0], from[2]];
    let D = 0;
    for (let i = 0; i < 6; i++) {
      const p = who.rootAt(there);
      const d = Math.hypot(from[0] - p[0], from[2] - p[2]);
      const stop = (who.roomFor?.(from, there) ?? 0.3) + (o.gap ?? 0.5);
      D = d - stop;
      if (D < 0.02) return null;
      to = [p[0] + ((from[0] - p[0]) / d) * stop, p[2] + ((from[2] - p[2]) / d) * stop];
      there = t + (D / (g.step * (this.build.leg / DEFAULT_BUILD.leg)) + 1) * F;
    }
    return to;
  }
  /** The first place on a way where the floor drops or rises too much for a step. */
  private cliff(from: Vec3, goal: Vec3, D: number): { d: number; up: boolean } | null {
    if (this.flat) return null;
    const n = Math.max(1, Math.ceil(D / 0.08));
    let y = this.ground(from[0], from[2]);
    for (let i = 1; i <= n; i++) {
      const p = lerp3(from, goal, i / n);
      const h = this.ground(p[0], p[2]);
      if (Math.abs(h - y) > 0.34) return { d: (D * (i - 0.5)) / n, up: h > y };
      y = h;
    }
    return null;
  }
  /**
   * Jump to another place, higher or lower, with both feet: off a platform, over a puddle, onto a stage. The heights are
   * those of the ground there. Returns the frame when they stand again. `walkTo` does this by itself at an edge.
   */
  jumpTo(to: [number, number], t: number, o: { height?: number; /** Lands without a sound: deep in the knees, one hand on the ground. */ quiet?: boolean } = {}): number {
    this.early('jumpTo', t);
    const off = this.runsInto(to, t); if (off !== null) t = off - 7;
    const from: Vec3 = [monotone(this.pathX, off ?? t), 0, monotone(this.pathZ, off ?? t)];
    // Nobody lands in somebody.
    if (this.company && !this.rides.length && Math.hypot(to[0] - from[0], to[1] - from[2]) > 0.05) to = freeGoal(this, this.company, [from[0], from[2]], to, t + 20);
    const goal: Vec3 = [to[0], 0, to[1]];
    const D = dist(from, goal);
    const now = this.channel('yaw', t);
    const yaw = D < 0.05 ? now : now + wrapPi(Math.atan2(goal[0] - from[0], goal[2] - from[2]) - now);
    if (Math.abs(yaw - now) > 0.02) this.move('yaw', t, t + 6, yaw);
    const [y0, y1] = [this.ground(from[0], from[2]), this.ground(goal[0], goal[2])];
    const top = Math.max(y0, y1) + (o.height ?? 0.14 + Math.min(0.2, D * 0.08));
    // A little lighter than real, so that it can be read.
    const g = (9.8 / 900) * 0.8;
    const t0 = t + 7;
    const peak = t0 + Math.sqrt((2 * (top - y0)) / g);
    const land = Math.round(peak + Math.sqrt((2 * (top - y1)) / g));
    this.leaps.push({ t0, t1: land, y0, y1, top, peak });
    if (off === null) { this.pathX.push({ t: t0, v: from[0] }); this.pathZ.push({ t: t0, v: from[2] }); }
    this.pathX.push({ t: land, v: goal[0] });
    this.pathZ.push({ t: land, v: goal[2] });
    for (const s of ['L', 'R'] as const) this.step(s, t0, land, this.stancePoint(goal, yaw, s), this.toeOut(yaw, s), 0, 0.6);
    const air = land - t0;
    if (this.company && !o.quiet) {
      this.springs(t, t0, land, D, top - y1);
      this.leaps[this.leaps.length - 1].split = D < 0.6 ? 0 : clamp(D / 1.8, 0.35, 1) * (off !== null || this.strides.some((s) => Math.abs(s.t0 + s.steps * s.F - t) < 3) ? 1 : 0.35);
      this.note('jump', t, land + 8);
      this.busyUntil = land + 6;
      return this.touch(), land + 6;
    }
    this.pulse('crouch', t, 0.16, 6, 1, 3).pulse('lean', t, 0.2, 6, 1, 5);
    this.pulse('crouch', land - 1, 0.08 + 0.12 * Math.min(1, top - y1), 3, 2, 9).pulse('lean', land - 2, 0.16, 4, 2, 9);
    for (const s of ['L', 'R'] as const) this.pulse(`out${s}`, t0 - 3, 0.5, 9, Math.max(0, air - 9), 12).pulse(`swing${s}`, t0 - 3, 1.3, 9, Math.max(0, air - 9), 12);
    if (o.quiet) {
      // The knees take the whole fall, and the fingers of one hand touch the ground.
      const low = 0.3 * (this.build.hip / 0.67);
      this.pulse('crouch', land - 2, low, 5, 7, 16).pulse('lean', land - 2, 0.34, 5, 7, 14);
      this.hand('R', land - 3, (f) => { const p = this.bodyPoint(f, 0.16, 0, 0.3); return [p[0], this.level(p[0], p[2]) + 0.05, p[2]]; }, { frames: 6, until: land + 8, out: 12 });
      this.note('quiet jump', t, land + 20);
      this.busyUntil = land + 16;
      return this.touch(), land + 16;
    }
    this.note('jump', t, land + 8);
    this.busyUntil = land + 6;
    return this.touch(), land + 6;
  }
  /** The body of a jump with weight: deep into the knees, arms back; long out of them, arms up; gathered in the air; the knees take the fall and the rest follows. */
  private springs(t: number, t0: number, land: number, D: number, fall: number): void {
    const air = land - t0;
    const legs = this.build.leg / DEFAULT_BUILD.leg;
    // As deep as the speed of the fall asks for.
    const v = Math.sqrt(2 * (9.8 / 900) * 0.8 * Math.max(0.02, fall));
    const hard = clamp(v / 0.09, 0.6, 1.35);
    this.pulse('crouch', t, 0.2 * legs, 5.5, 0, 4).pulse('lean', t, 0.3, 5.5, 0.5, 4).pulse('headPitch', t, -0.15, 5, 1, 4);
    this.pulse('squash', t0 - 2, 0.07, 3, 1, air * 0.4).pulse('lean', t0, -0.1, 4, air * 0.2, air * 0.4).pulse('lean', t0 + air * 0.5, 0.2, air * 0.4, 0, 6);
    for (const s of ['L', 'R'] as const) this.pulse(`swing${s}`, t, -0.7, 5, 0, 6).pulse(`swing${s}`, t0 - 4, 1.35, 10, air * 0.15, air * 0.6).pulse(`out${s}`, t0 - 2, 0.5, 7, Math.max(0, air * 0.55), 9).pulse(`bend${s}`, t0, 0.35, 6, air * 0.4, 8);
    // Down: first the knees, then the trunk, then the head and the arms, and a little too far up again.
    this.pulse('crouch', land, clamp(v * 2.1, 0.05, 0.27 * legs), 6, 0, 11, 'out').pulse('crouch', land + 14, -0.012, 4, 0, 6).pulse('squash', land, -0.06 * hard, 3, 0, 8);
    this.pulse('lean', land, 0.2 * hard, 4, 1, 10).pulse('lean', land + 12, -0.05, 5, 0, 8).pulse('headPitch', land + 2, 0.22 * hard, 3, 0, 9);
    for (const s of ['L', 'R'] as const) this.pulse(`swing${s}`, land + 1, -0.5 * hard, 5, 0, 10).pulse(`out${s}`, land + 1, 0.25, 4, 1, 12);
    if (D > 0.6) this.pulse('shiftF', land, 0.05 * hard, 4, 0, 10);
  }
  private leapAt(t: number): number | null {
    if (this.company) { const s = this.leaps.find((q) => t > q.t0 - 4 && t < q.t1); if (s) return pushed((q) => this.arcOf(s, clamp(q, s.t0, s.t1)), s.t0, s.t1, t, 4, 0); }
    const l = this.leaps.find((q) => t > q.t0 && t < q.t1);
    return l ? this.arcOf(l, t) : null;
  }
  private arcOf(l: Actor['leaps'][number], t: number): number {
    const [from, k] = t < l.peak ? [l.y0, (l.peak - t) / (l.peak - l.t0)] : [l.y1, (t - l.peak) / Math.max(1, l.t1 - l.peak)];
    return l.top - (l.top - from) * k * k;
  }

  /** Ride an animal, or sit on whatever carries people: `hero.ride(horse, 0, 200)`. Give the animal its moves first. */
  ride<O, R>(animal: Rideable<O, R>, from: number, until = Infinity, o?: O): R {
    return animal.carry(this, from, until, o);
  }
  /**
   * Hold a rope and be dragged behind an animal, a person or a moving point: big steps, heels dug in, then on the belly, and up again.
   * Give the one who pulls its way first: `ox.gallopTo([14, 0], 40); const d = farmer.draggedBy(ox, 30, 170);`. Draw `<Rope points={d.rope(f)} />`.
   */
  draggedBy(puller: Puller, from: number, until: number, o?: DragOptions): Drag {
    return draggedBy(this, puller, from, until, o);
  }
  /** The moving things that carry this one, noted by `ridesIn` of aboard.ts. */
  readonly rides: Ride[] = [];
  /** A point of the world in the metres this one lives in: those of the vehicle that carries them, or the same point. */
  mine(p: Vec3, t: number): Vec3 {
    for (let i = this.rides.length - 1; i >= 0; i--) if (this.rides[i].on(t)) p = backInto(this.rides[i].where(t), p);
    return p;
  }
  /** The other way: a point of their own metres in the world. */
  world(p: Vec3, t: number): Vec3 {
    for (const r of this.rides) if (r.on(t)) p = through(r.where(t), p);
    return p;
  }
  /** Where they look or point, in their own metres. */
  private aim(target: Target, t: number, aboard = false): Vec3 {
    const p = this.resolve(target, t);
    return aboard || (typeof target === 'object' && !Array.isArray(target)) ? p : this.mine(p, t);
  }
  /** For whatever carries people: take over the body between two frames. */
  carriedBy(c: Carrier): this {
    this.carriers.push(c);
    return this.touch();
  }
  private carrierAt(t: number): Carrier | undefined {
    return this.carriers.find((c) => t >= c.from && t <= c.until);
  }
  /** Be somewhere else from a frame on, without walking there: after a ride, or out of a car. Returns a function that corrects the place later. */
  placeFrom(t: number, at: [number, number], yaw: number): (at: [number, number], yaw: number) => void {
    const before = t - 0.01;
    const now = { x: monotone(this.pathX, before), z: monotone(this.pathZ, before), yaw: this.channel('yaw', before) };
    const [x, z] = [{ t, v: at[0] }, { t, v: at[1] }];
    this.pathX.push({ t: before, v: now.x }, x);
    this.pathZ.push({ t: before, v: now.z }, z);
    this.key('yaw', before, now.yaw).key('yaw', t, yaw);
    const turn = this.keys.yaw!.find((k) => k.t === t)!;
    for (const s of ['L', 'R'] as const) this.step(s, before, t, this.stancePoint([at[0], 0, at[1]], yaw, s), this.toeOut(yaw, s), 0, 0);
    this.busyUntil = Math.max(this.busyUntil, t);
    return (p, y) => {
      // The steps of the landing itself, such as those of a fall, go along.
      const turned = y - turn.v;
      const [c, n] = [Math.cos(turned), Math.sin(turned)];
      for (const s of ['L', 'R'] as const) for (const f of this.feet[s]) if (f.land >= t && f.land < t + 40) {
        const [dx, dz] = [f.pos[0] - x.v, f.pos[2] - z.v];
        const [nx, nz] = [p[0] + dx * c + dz * n, p[1] + dz * c - dx * n];
        [f.pos, f.yaw] = [[nx, this.ground(nx, nz), nz], f.yaw + turned];
      }
      [x.v, z.v, turn.v] = [p[0], p[1], y];
      this.touch();
    };
  }

  /**
   * Turn on the spot with real steps: two, or up to four small ones for a half turn when `frames` leaves time for them (`turnRound` of
   * moves.ts gives it). The head leads and the feet follow. Returns the end frame.
   */
  turnTo(yaw: number, t: number, frames = 10 / this.trait('quickness')): number {
    this.early('turnTo', t);
    const now = this.channel('yaw', t);
    const goal = now + wrapPi(yaw - now);
    const angle = Math.abs(goal - now);
    if (angle < 0.02) return t;
    const most = angle < 1.8 ? 2 : Math.ceil(angle / 0.8);
    const n = clamp(Math.round(frames / 5), 2, most);
    const F = frames;
    const done = this.begin();
    const root: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    this.pulse('headYaw', t - 2, clamp((goal - now) * 0.3, -0.5, 0.5), 4, 1, F * 0.6);
    this.move('yaw', t, t + F, goal);
    let side: Side = goal > now ? 'L' : 'R';
    for (let k = 0; k < n; k++) {
      const at = now + (goal - now) * Math.min(1, (k + 1.5) / (n - 0.5));
      const [a, b] = n === 2 ? (k ? [F * 0.55, F + 1] : [1, F * 0.55]) : [(k * (F + 1)) / n + 0.6, ((k + 1) * (F + 1)) / n];
      this.step(side, t + a, t + b, this.stancePoint(root, at, side), this.toeOut(at, side), n === 2 ? 0.05 : 0.04, 0.3);
      side = side === 'L' ? 'R' : 'L';
    }
    this.pulse('crouch', t, 0.015, F / 2, 0, F / 2);
    this.busyUntil = t + F + 1;
    done(t, t + F + 1);
    return t + F + 1;
  }

  /** Stands with the legs apart for a moment, on the toes, so that something small runs through between them. `room`: half its width. */
  partLegs(from: number, until: number, room = 0.1): this {
    const root = this.core(from).root;
    const yaw = this.channel('yaw', from);
    const wide = clamp(room + widthOf(this).leg + 0.03, 0.12, 0.3);
    if (widthOf(this).hem) this.problems.push(`at frame ${Math.round(from)} something runs between the legs, but there hangs a skirt or a long cloth. Let it run past instead: { past: ... }, or bump into them: bumps(...).`);
    for (const [i, s] of (['L', 'R'] as const).entries()) {
      const at = add(root, mul(rightOf(yaw), s === 'R' ? wide : -wide));
      this.step(s, from + i * 2.5, from + 5 + i * 2.5, at, this.toeOut(yaw, s), 0.07, 0.3);
      this.step(s, until + i * 5, until + 7 + i * 5, this.stancePoint(root, yaw, s), this.toeOut(yaw, s), 0.05, 0.3);
    }
    const stay = Math.max(1, until - from - 6);
    this.pulse('tiptoe', from + 6, 0.5, 4, Math.max(0, stay - 6), 6).pulse('outL', from, 0.55, 5, stay, 10).pulse('outR', from, 0.55, 5, stay, 10).pulse('headPitch', from, 0.25, 5, stay, 8);
    this.note('parts the legs', from, until);
    return this.touch();
  }

  // ---------------------------------------------------------------- cut short

  /** Everything that a walk or a turn has written into the plan, so that it can be taken out again. */
  private moves: { t0: number; end: number; F?: number; added: Set<unknown>; again?: (steps: number) => number; busy: number; back?: () => void }[] = [];
  private lists(): unknown[][] {
    return [this.pathX, this.pathZ, this.feet.L, this.feet.R, (this.keys.yaw ??= []), this.pulses, this.strides, this.log, this.carriers, this.seats, this.hands.L, this.hands.R, this.looks];
  }
  /** Notes what is planned from here until the returned function is called, so that `cutAt` knows it and can take it out again. For movements that are written outside of this class. */
  begin(): (t0: number, end: number, F?: number, again?: (steps: number) => number, back?: () => void, busy?: boolean) => void {
    const before = this.lists().map((l) => new Set(l));
    const busy = this.busyUntil;
    return (t0, end, F, again, back, holds = true) => { if (holds) this.busyUntil = Math.max(this.busyUntil, end); this.moves.push({ t0, end, F, again, busy, back, added: new Set(this.lists().flatMap((l, i) => l.filter((x) => !before[i].has(x)))) }); };
  }
  private undo(): void {
    const { added, busy, back } = this.moves.pop()!;
    back?.();
    this.busyUntil = busy;
    for (const l of this.lists()) for (let i = l.length - 1; i >= 0; i--) if (added.has(l[i])) l.splice(i, 1);
    this.touch();
  }
  /**
   * End what is going on at frame `t`, so that something else can begin: a walk stops with the step it is in, a turn is finished, somebody
   * who sits stays seated. What was planned for later is taken out. Returns the first frame on which they are free, a few frames after `t`.
   */
  cutAt(t: number): number {
    while (this.moves.length && this.moves[this.moves.length - 1].t0 > t - 0.5) this.undo();
    const last = this.moves[this.moves.length - 1];
    let free = Math.max(t, last?.end ?? t);
    if (last && last.end > t + 0.5 && last.again && last.F) {
      const steps = Math.max(1, Math.ceil((t - last.t0) / last.F - 0.4));
      if (last.t0 + (steps + 1) * last.F < last.end - 0.5) { this.undo(); free = last.again(steps); }
    }
    this.busyUntil = free;
    return free;
  }
  /** Two movements at once look broken. Old films keep their frames all the same, so this is only said. */
  private early(what: string, t: number): void {
    if (t < this.busyUntil - 0.5) this.problems.push(`${what} at frame ${Math.round(t)} starts before the last walk or turn ends at frame ${Math.round(this.busyUntil)}. Start it later, or end the first one: t = a.cutAt(${Math.round(t)}).`);
  }
  /** Where something new can begin that was asked for at `t`: at once, or after what is cut short for it. The movements of moves.ts ask this. */
  freeAt(t: number): number {
    if (t < this.busyUntil - 0.5) {
      if (this.moves.length && this.moves[this.moves.length - 1].end >= this.busyUntil - 0.5) return this.cutAt(t);
      this.problems.push(`something at frame ${Math.round(t)} starts before the last movement ends at frame ${Math.round(this.busyUntil)}. Start it later.`);
    }
    return t;
  }

  /** Move one foot by hand: lift at one frame, land at another. */
  step(side: Side, lift: number, land: number, pos: Vec3, yaw = this.channel('yaw', land), height = 0.06, heel = 0.5): this {
    const at: Vec3 = [pos[0], this.ground(pos[0], pos[2]), pos[2]];
    this.feet[side].push({ lift, land, pos: at, yaw, height, heel, slope: this.slopeAt(at, yaw) });
    this.feet[side].sort((a, b) => a.land - b.land);
    return this.touch();
  }

  /** How the ground rises under a foot, in radians. The edge of a step is no slope. */
  private slopeAt(p: Vec3, yaw: number): number {
    if (this.flat) return 0;
    const f = mul(forwardOf(yaw), this.build.foot);
    const rise = this.ground(p[0] + f[0], p[2] + f[2]) - this.ground(p[0], p[2]);
    return Math.abs(rise) < this.build.foot * 0.75 ? Math.asin(rise / this.build.foot) : 0;
  }

  // ---------------------------------------------------------------- attention and face

  /**
   * Turn toward the person, animal or thing you talk to, body and eyes, but stay a little open to the viewer, so the face can be read.
   * `open` 0 faces them fully, 1 faces the viewer. Someone behind you is turned to over the nearer shoulder. Returns the end frame.
   */
  turnToward(target: Vec3 | ((t: number) => Vec3) | Somebody, t: number, o: { open?: number; frames?: number } = {}): number {
    this.lookAt(target, t - 2);
    const yaw = towardYaw(this.rootAt(t), isSomebody(target) ? target.rootAt(t) : typeof target === 'function' ? target(t) : target, o.open);
    const [a, b] = [this.mine([0, 0, 0], t), this.mine(forwardOf(yaw), t)];
    return this.turnTo(this.rides.length ? Math.atan2(b[0] - a[0], b[2] - a[2]) : yaw, t, o.frames);
  }
  /**
   * Look at a point of the world, the head of a person or an animal, or `null` to look ahead again. From inside a vehicle too: the head
   * turns with the vehicle and stays on what it looks at. `{ aboard: true }`: the point is in the metres of the vehicle, a dial or the wheel.
   */
  lookAt(target: Target | Somebody | null, t: number, o: { aboard?: boolean; soft?: boolean } = {}): this {
    const tg = isSomebody(target) ? (f: number) => target.headPoint(f) : target;
    this.looks.push({ t, target: tg, aboard: o.aboard, soft: o.soft });
    this.looks.sort((a, b) => a.t - b.t);
    return this.touch();
  }
  /** True when a scene has said where this one looks. Who has no order may follow what happens: see gaze.ts. */
  get looksAround(): boolean { return this.looks.length > 0; }
  /** Change expression on one exact frame, with a small head accent. */
  face(e: Expression, t: number, accent = 1): this {
    if (!EXPRESSIONS[e]) throw unknown('expression', e, Object.keys(EXPRESSIONS), 'defineExpression');
    this.faces.push({ t, e });
    if (accent) this.note(`face "${e}"`, t, t + 8);
    this.faces.sort((a, b) => a.t - b.t);
    if (accent) this.pulse('headPop', t - 1, 0.05 * accent, 2, 0, 6);
    return this.touch();
  }
  /**
   * Lip-sync. `level(frame)` returns loudness 0..1, or a mouth shape by name such as 'oo'.
   * `level.mouth(frame)` gives exact shapes beside the loudness. Without a level, calm speech-like shapes are generated.
   */
  talk(t0: number, t1: number, level?: TalkLevel): this {
    const s = this.seed;
    const style = this.trait('speech');
    const auto = (t: number) => {
      // About five syllables a second, each one opening and closing, with a short rest between phrases.
      const L = 6 / (style.speed ?? 1);
      const syllable = Math.floor(t / L);
      const r = Math.abs(Math.sin(syllable * 12.9898 + s * 78.233) * 43758.5453) % 1;
      return syllable % 6 === 5 ? 0 : clamp((0.4 + 0.6 * r) * Math.sin((Math.PI * (t - syllable * L + 0.5)) / L) * (style.open ?? 1), 0, 1);
    };
    this.lines.push(speech(t0, t1, level, auto, s));
    this.note('talk', t0, t1);
    if (style.nods !== false) for (let t = t0 + 2; t < t1 - 8; t += 19) this.pulse('headPitch', t, 0.07, 4, 0, 8);
    return this;
  }

  /**
   * Speak words with matching mouth shapes, without a sound file. Longer words take more of the time.
   * Reads English, Hindi and Hindi in Roman letters. With a recording, use `talk` and its real word times.
   */
  say(text: string, t0: number, t1: number, o?: TrackOptions): this {
    const words = text.trim().split(/\s+/);
    const size = (w: string) => w.length + 2 + (/[.,!?;:\u0964]$/.test(w) ? 3 : 0);
    const total = words.reduce((n, w) => n + size(w), 0);
    let at = 0;
    const timed = words.map((w) => {
      const from = at;
      at += ((t1 - t0) * size(w)) / total;
      return { text: w, from, to: from + ((t1 - t0) * (w.length + 1.6)) / total };
    });
    const track = mouthTrack({ frames: t1 - t0, words: timed }, o);
    return this.talk(t0, t1, Object.assign((t: number) => track.at(t - t0).jaw, { mouth: (t: number) => track.at(t - t0) }));
  }

  /** Back to the resting face and hands. */
  relax(t: number): this {
    return this.releaseHand('L', t).releaseHand('R', t + 1).face(this.trait('restFace'), t, 0);
  }
  /**
   * One small habit while waiting. Override it to give a type its own idle behaviour.
   * `n` counts the habits, and `pick` is a fixed random number from 0 to 1. Returns the end frame.
   */
  habit(t: number, n: number, pick: number): number {
    const side = n % 2 ? 1 : -1;
    const E = this.trait('energy');
    if (pick < 0.45) this.pulse('sway', t, 0.05 * side * E, 10, 24, 12).pulse('shiftR', t, 0.03 * side * E, 10, 24, 12);
    else if (pick < 0.8) this.pulse('headYaw', t, 0.45 * side, 7, 18, 8).pulse('gazeX', t - 2, 0.6 * side, 3, 20, 6);
    else this.pulse('squash', t, 0.05 * E, 12, 2, 14).pulse('headPitch', t + 14, 0.1, 8, 4, 10);
    return t + 48;
  }
  /** Fill waiting time with habits, so nobody stands frozen. */
  idle(t: number, until: number): this {
    const r = (n: number) => Math.abs(Math.sin(n * 12.9898 + this.seed * 78.233) * 43758.5453) % 1;
    for (let n = 0, f = t + r(99) * 20; f < until - 40; n++) f = this.habit(f, n, r(n)) + (18 + r(n + 50) * 40) / this.trait('energy');
    return this;
  }

  /**
   * Work that goes on while nothing else happens: `cook.keeps('stir', 0, { at: [1.2, 1, 0.3] })`. It has its own rhythm with short rests, and ends with the
   * next thing this hand does, or at `until`. Say it again after that: work goes on when the talk is over.
   */
  keeps(what: 'stir' | 'wipe' | 'knead' | 'tap' | 'stroke' | 'fan', t: number, o: { at: Vec3 | ((f: number) => Vec3); side?: Side; until?: number; size?: number }): this {
    const at = typeof o.at === 'function' ? o.at : () => o.at as Vec3; const side = o.side ?? this.nearSide(this.mine(at(t), t), t);
    const k = (o.size ?? 1) * (what === 'stir' ? 0.075 : what === 'wipe' ? 0.13 : what === 'tap' ? 0.05 : 0.08); const q = clamp(this.trait('energy'), 0.7, 1.4); const s = this.seed * 2.1;
    const goes = (f: number): Vec3 => {
      // Not a machine: the circle breathes in width, and now and then the hand rests a moment. The clock itself never jumps.
      const a = f * 0.2 * q + s + 1.6 * Math.sin(f * 0.031 + s); const r = k * (0.8 + 0.2 * Math.sin(f * 0.047 + s)); const [c, i] = [Math.cos(a), Math.sin(a)];
      const d: Vec3 = what === 'stir' ? [r * c, 0.012 * i, r * 0.7 * i] : what === 'wipe' ? [r * c, 0, r * 0.45 * Math.sin(2 * a)] : what === 'knead' ? [0, -0.05 * Math.max(0, i), r * 0.8 * i] : what === 'tap' ? [0, r * Math.max(0, i) ** 2, 0] : what === 'stroke' ? [r * c, 0.02 * Math.max(0, i), 0] : [r * 0.4 * c, r * i, 0];
      return add(at(f), d);
    };
    this.note(`keeps: ${what}`, t, Number.isFinite(o.until ?? Infinity) ? o.until! : t + 30);
    return this.hand(side, t, goes, { frames: 12, until: o.until, out: 14 });
  }

  /** Play an action made with `defineAction`. Returns the frame when it ends. */
  act(name: string, t: number, options: object = {}): number {
    const run = custom('action', name);
    if (!run) throw unknown('action', name, customNames('action'), 'defineAction');
    const end = run(this, t, options as never);
    this.note(name, t, end);
    return end;
  }

  // ---------------------------------------------------------------- action presets

  /**
   * Draw a weapon that is worn (`carry` in the design): hand to the grip, the other one on the scabbard, the blade out along its line. Also while
   * walking or running. `draws(20, { speed: 'fast', hold: 'low' })`. The figure draws the weapon by itself.
   */
  draws(t: number, o?: DrawOptions): { grab: number; free: number; end: number } { const r = drawIt(this, t, o); this.note('draws', t, r.end); return r; }
  /** Put it back the same way: `sheathes(90)` with a short look, `{ as: 'master' }` without one and the last piece slowly. */
  sheathes(t: number, o?: DrawOptions): { found: number; in: number; end: number } { const r = putBack(this, t, o); this.note('sheathes', t, r.end); return r; }
  /** Throwing stars out of the pouch, in a flat spinning flight: they stick in the target, a point of the world. The figure draws them. */
  throwsStars(target: Vec3 | ((n: number) => Vec3), t: number, o?: { count?: number; gap?: number; side?: Side; speed?: number; stick?: boolean }): StarThrow[] { return this.wears().stars(target, t, o); }
  /** Puffs of smoke that belong to this actor, and when nobody is to be seen. The figure draws them. */
  readonly smokes: Smoke[] = [];
  private away: { t: number; gone: boolean }[] = [];
  /** Gone in a ball of smoke: an arm goes up, something bursts at the feet, and when the smoke is gone nobody is there. Returns the frame of the burst. */
  vanishes(t: number, o: { color?: string; size?: number } = {}): number {
    const side: Side = 'R';
    this.hand(side, t, { right: 0.42, up: this.build.torso * 1.62, forward: 0.1 }, { frames: 6, ease: 'out' }).hand(side, t + 7, { right: 0.24, up: -0.04, forward: 0.24 }, { frames: 3, ease: 'in', until: t + 30 });
    this.pulse('crouch', t + 6, 0.12, 4, 12, 8);
    const burst = t + 10;
    this.smokes.push({ t: burst, at: this.rootAt(burst), color: o.color, size: (o.size ?? 1) * clamp((this.build.hip + this.build.torso) / 1.17, 0.6, 1.2), seed: this.seed + this.smokes.length });
    this.away.push({ t: burst + 7, gone: true });
    this.note('vanishes', t, burst + 40);
    return this.touch(), burst;
  }
  /** The other way round: a burst of smoke, and out of it somebody stands there. Before it nobody was to be seen. */
  appears(t: number, o: { color?: string; size?: number } = {}): number {
    if (!this.away.length) this.away.push({ t: -Infinity, gone: true });
    this.smokes.push({ t, at: this.rootAt(t), color: o.color, size: (o.size ?? 1) * clamp((this.build.hip + this.build.torso) / 1.17, 0.6, 1.2), seed: this.seed + this.smokes.length });
    this.away.push({ t: t + 7, gone: false });
    this.pulse('crouch', t, 0.2, 1, 12, 14);
    this.note('appears', t, t + 30);
    return this.touch(), t + 26;
  }
  /** Smoke and gone, or out of the smoke and there, without a movement of the arms: for a fight that moves the body itself. In order of time. `at` null: no smoke. */
  puff(t: number, at: Vec3 | null, gone?: boolean, o: { color?: string; size?: number } = {}): this {
    if (at) this.smokes.push({ t, at, color: o.color, size: (o.size ?? 1) * clamp((this.build.hip + this.build.torso) / 1.17, 0.6, 1.2), seed: this.seed + this.smokes.length });
    if (gone !== undefined) this.away.push({ t: t + 7, gone });
    return this.touch();
  }
  /** Is nobody to be seen on this frame? */
  hidden(t: number): boolean { let gone = false; for (const a of this.away) if (t >= a.t) gone = a.gone; return gone; }
  /** Hold what is drawn in another way: `ready`, `low`, `high`, `out` or `back`. */
  wields(t: number, hold: Hold, o?: { weapon?: string | number; frames?: number }): number { return holdIt(this, t, hold, o); }

  /** Bend down as far as needed, grab `target`, and stand up. Returns the grab and end frames. */
  pickUp(target: Vec3, t: number, o: { side?: Side; hold?: Target; frames?: number } = {}): { grab: number; end: number; side: Side } {
    const side = o.side ?? this.nearSide(target, t);
    const F = o.frames ?? 14;
    const need = this.reachFor(target, t, side);
    const grab = t + F;
    this.note('pickUp', t, grab + 4);
    this.lookAt(target, t - 6, { aboard: true });
    this.pulse('lean', t - 3, -0.05, 3, 0, 4);
    this.pulse('lean', t, need.lean, F - 1, 4, 14);
    this.pulse('crouch', t, need.crouch, F - 1, 4, 14);
    this.hand(side, t + 1, target, { frames: F - 1, arc: 0.04 });
    this.hand(side, grab + 4, o.hold ?? { right: side === 'R' ? 0.24 : -0.24, up: 0.4, forward: 0.3 }, { frames: 13, arc: 0.03 });
    const other: Side = side === 'R' ? 'L' : 'R';
    this.pulse(other === 'R' ? 'swingR' : 'swingL', t, -0.75, F, 3, 14);
    return { grab, end: grab + 18, side };
  }

  /**
   * Wind up, hit `target` on an exact frame, hold, recover.
   * Set `tool` to the length of a held tool, and its tip lands on the target instead of the hand.
   * Pass the result to <HeldTool> to draw the tool.
   */
  strike(target: Vec3, t: number, o: { side?: Side; windup?: number; hold?: number; tool?: number } = {}): Strike {
    const side = o.side ?? this.nearSide(target, t);
    const w = o.windup ?? 14;
    const hit = t + w + 3;
    this.note('strike', t, hit + 4);
    const s = side === 'R' ? 1 : -1;
    const tool = o.tool ?? 0;
    const face = forwardOf(this.channel('yaw', t));
    const goal = target;
    // The hand stops short of the target by the length of the tool.
    if (tool) target = add(target, add(mul(face, -Math.sin(TOOL_HIT) * tool), [0, -Math.cos(TOOL_HIT) * tool, 0]));
    const need = this.reachFor(target, t, side);
    this.lookAt(goal, t - 3, { aboard: true });
    this.hand(side, t, { right: 0.2 * s, up: 0.8, forward: -0.24 }, { frames: w - 6, ease: 'out' });
    this.hand(side, hit - 3, target, { frames: 3, ease: 'in' });
    this.pulse('lean', t, -0.2, w - 6, 6, 3);
    this.pulse('twist', t, -0.35 * s, w - 6, 6, 3);
    this.pulse('lean', hit - 3, Math.max(0.24, need.lean), 3, o.hold ?? 8, 12, 'in');
    this.pulse('crouch', hit - 3, Math.max(0.05, need.crouch), 3, o.hold ?? 8, 12, 'in');
    this.pulse('headPitch', hit, 0.16, 2, 3, 9);
    const end = hit + (o.hold ?? 8);
    this.releaseHand(side, end, 12);
    return { start: t, hit, end: end + 12, side, tool };
  }

  /**
   * Hand something to another actor. Both hands meet on the `take` frame, then the taker keeps it.
   * Draw the object with <Handed>, which moves it from one hand to the other.
   * A tray, a bowl, a box: `{ width: 0.4 }`, or `{ both: true }` for one of 0.34 m. Two hands bring it, for a moment four hold it, two take it away.
   * With a counter between them nobody bends into it: they meet over it, or the giver puts the thing down, it slides over and the other one
   * takes it. Counters of the place are seen by themselves; otherwise say how high it is: `{ over: 0.9 }`, or give the box `{ at, size }`.
   */
  give(to: Actor, t: number, o: { width?: number; both?: boolean; over?: number | Slab } = {}): Give {
    const width = o.width ?? (o.both ? 0.34 : undefined);
    // Between the hips: who sits is further back than the feet.
    const [a, b] = [this.core(t).hips, to.core(t).hips].map((h, i): Vec3 => [h[0], [this, to][i].core(t).root[1], h[2]]);
    const place = (this as { company?: { blocks(): readonly Slab[] } | null }).company;
    const slab = typeof o.over === 'number' ? counter(a, b, o.over) : o.over ?? (place ? between(place.blocks(), a, b) : null);
    const g = slab ? this.givesOver(to, t, slab, width) : width ? this.givesWide(to, t, width) : this.givesHand(to, t);
    return { ...g, at: (f) => this.givenAt(to, g, f) };
  }
  private givenAt(to: Actor, g: Omit<Give, 'at'>, f: number): Vec3 {
    const [mine, laid] = [f < g.take, g.laid];
    if (laid && mine && f >= laid.put) return lerp3(laid.from, laid.to, ramp(f, laid.put, laid.slid));
    const who = mine ? this : to;
    if (!g.width) return who.handPoint(f, mine ? g.from : g.side);
    // The hands of each stand on his own side of the middle, as soon as he brings it and until he has it before the chest.
    const way = sub((mine ? to : this).rootAt(g.take), who.rootAt(g.take));
    const near = laid ? (mine ? ramp(f, g.start, laid.put) : 1 - ramp(f, g.take + 2, g.take + 16)) * g.width * NEAR : (mine ? ramp(f, g.start, g.start + 14) : 1 - ramp(f, g.take + 6, g.take + 20)) * WIDE;
    return add(lerp3(who.handPoint(f, 'L'), who.handPoint(f, 'R'), 0.5), mul([way[0], 0, way[2]], near / Math.max(1e-4, Math.hypot(way[0], way[2]))));
  }
  private givesHand(to: Actor, t: number, slab: Slab | null = null): Omit<Give, 'at'> {
    // In the own metres: two who sit in one train both count in those of the train.
    const a = this.core(t).root;
    const b = to.core(t).root;
    const gap = dist(a, b);
    const height = Math.min(this.build.hip + this.build.torso * 0.75, to.build.hip + to.build.torso * 0.9);
    let meet: Vec3 = [(a[0] + b[0]) / 2, height, (a[2] + b[2]) / 2 + 0.06];
    const from = this.nearSide(meet, t);
    const side = to.nearSide(meet, t);
    const take = t + 20;
    const lean = clamp((gap - 0.75) * 0.5, 0.03, 0.25);
    let bow = [lean, lean];
    // Between a child and a tall one a small bow in the middle is not enough: the hands meet where both get to.
    if (slab || this.lacks(meet, take, from, lean) + to.lacks(meet, take, side, lean) > 0.01) {
      const { p, m, y, missing } = this.meeting(to, take, slab, (who, q) => [[q, who === this ? from : side]]);
      [meet, bow] = [p, [m, y]];
      if (missing > 0.02) this.problems.push(`give at frame ${Math.round(t)}: the two are ${gap.toFixed(2)} m apart, ${Math.round(missing * 100)} cm too far for their arms. The giver stands at ${this.nearer(b, take, missing)} first, or both come nearer.`);
    }
    this.lookAt(to, t - 2);
    to.lookAt(meet, t + 6);
    this.hand(from, t, meet, { frames: 9, until: take + 3, out: 11 });
    to.hand(side, t + 11, meet, { frames: 9 });
    to.hand(side, take + 5, { right: side === 'R' ? 0.16 : -0.16, up: to.build.torso * 0.72, forward: 0.3 }, { frames: 11 });
    this.pulse('lean', t, bow[0], 9, 12, 10);
    to.pulse('lean', t + 11, bow[1], 9, 4, 10);
    this.note('give', t, take + 6);
    to.note('take', t + 11, take + 6);
    return { start: t, take, end: take + 16, from, side };
  }
  /** Where two get to with the smallest bows, and what is still missing between them. `sides`: the hands of one of them for a thing at a place. */
  private meeting(to: Actor, t: number, slab: Slab | null, sides: (who: Actor, p: Vec3) => [Vec3, Side][], width = 0): { p: Vec3; m: number; y: number; missing: number } {
    const [a, b] = [this.core(t), to.core(t)];
    const chest = (c: Core, who: Actor) => c.hips[1] + who.build.torso * (width ? 0.5 : 0.75);
    const [low, high] = [Math.min(chest(a, this), chest(b, to)), Math.max(chest(a, this), chest(b, to))];
    const gap = Math.hypot(b.hips[0] - a.hips[0], b.hips[2] - a.hips[2]);
    const most = [this, to].map((who) => (slab ? who.clearBow(slab, t) : BOW));
    let best = { cost: Infinity, p: a.hips, m: 0, y: 0, missing: 0 };
    for (let k = 0.2; k <= 0.801; k += 0.05) for (let i = 0; i <= 4; i++) {
      const p: Vec3 = [lerp(a.hips[0], b.hips[0], k), lerp(low, high, i / 4), lerp(a.hips[2], b.hips[2], k) + (width ? 0 : 0.06)];
      if (slab) p[1] = Math.max(p[1], topOf(slab) + 0.07);
      const [m, y] = [this, to].map((who, n) => sides(who, p).map(([q, s]) => who.bowTo(q, t, s, most[n])).reduce((x, z) => (z.miss + z.lean > x.miss + x.lean ? z : x)));
      // Never through a belly or a lap: a wide thing keeps its own room before each of the two.
      const near = width ? [k * gap - room(this), (1 - k) * gap - room(to)].reduce((sum, v) => sum + Math.max(0, width / 2 - v), 0) : 0;
      // Two who bow a little look better than one who bends double, and nothing is held before a face.
      const cost = (m.miss + y.miss) * 100 + near * 4 + (width ? 2 : 0.5) * (p[1] - low) + m.lean ** 4 + y.lean ** 4 + 0.2 * (m.lean + y.lean);
      if (cost < best.cost) best = { cost, p, m: m.lean, y: y.lean, missing: m.miss + y.miss };
    }
    return best;
  }
  /** How far somebody bows before a counter so that head and chest stay clear above it, in radians. */
  clearBow(slab: Slab, t: number): number {
    const c = this.core(t);
    const [fwd, right] = [forwardOf(c.yaw), rightOf(c.yaw)];
    const b = this.build;
    let free = 0;
    for (let lean = 0.05; lean <= BOW + 0.001; lean += 0.05) {
      const hips = add(c.hips, mul(fwd, -0.2 * lean * (1 - 0.35 * lean)));
      const up = this.axis(lean, 0, fwd, right);
      if (away(slab, add(hips, mul(up, b.torso + b.head * 0.84))) < b.head + 0.03 || [0.5, 0.75, 1].some((k) => away(slab, add(hips, mul(up, b.torso * k))) < b.depth * 0.7)) break;
      free = lean;
    }
    return free;
  }
  /** `give` over a counter: from hand to hand when both get there with their heads clear, else the thing is put down and slides over. */
  private givesOver(to: Actor, t: number, slab: Slab, width = 0): Omit<Give, 'at'> {
    const [a, b] = [this.core(t).hips, to.core(t).hips];
    const gap = Math.max(1e-4, Math.hypot(b[0] - a[0], b[2] - a[2]));
    const across: Vec3 = [(b[2] - a[2]) / gap, 0, -(b[0] - a[0]) / gap];
    const w = width ? width / 2 + 0.03 : 0;
    const mid = lerp3(a, b, 0.5);
    const one = [this.nearSide(mid, t), to.nearSide(mid, t)];
    const way: Vec3 = [-across[2], 0, across[0]];
    const hands = (who: Actor, p: Vec3): [Vec3, Side][] => (width ? (['L', 'R'] as const).map((s): [Vec3, Side] => [add(add(p, mul(way, (who === this ? -1 : 1) * width * NEAR)), mul(across, (dot(rightOf(who.core(t).yaw), across) >= 0 ? 1 : -1) * (s === 'R' ? w : -w))), s]) : [[p, one[who === this ? 0 : 1]]]);
    if (this.meeting(to, t + 20, slab, hands, width).missing < 0.02) return width ? this.givesWide(to, t, width, slab) : this.givesHand(to, t, slab);
    // How far each gets over the top, on the straight way to the other.
    const lift: Vec3 = [0, 0.035, 0];
    const reach = (who: Actor, from: Vec3, goal: Vec3): { p: Vec3; lean: number; toes: number; ok: boolean } => {
      const most = who.clearBow(slab, t);
      let best = { p: onTop(slab, from, 0.04 + width * NEAR), lean: 0, toes: 0, ok: false };
      // A child goes on tiptoe for a high counter.
      const rise = who.sitsAt(t) ? 0 : who.build.foot * Math.sin(TOES) * 0.85;
      for (let k = 0.05; k <= 0.95; k += 0.025) {
        const p = lerp3(from, goal, k);
        if (away(slab, [p[0], topOf(slab), p[2]]) > 0.001) continue;
        const q = onTop(slab, p, 0.04 + width * NEAR);
        const need = (up: number) => hands(who, add(q, [0, lift[1] - up, 0])).map(([h, s]) => who.bowTo(h, t, s, most)).reduce((x, y) => (y.miss + y.lean > x.miss + x.lean ? y : x));
        const [flat, high] = [need(0), need(rise)];
        if (flat.miss < 0.01) best = { p: q, lean: flat.lean, toes: 0, ok: true };
        else if (high.miss < 0.01) best = { p: q, lean: high.lean, toes: TOES, ok: true };
        else if (best.ok) break;
      }
      return best;
    };
    let mine = reach(this, a, b);
    const theirs = reach(to, b, a);
    // Not further than the other one needs it.
    if (mine.ok && theirs.ok && dot(sub(mine.p, theirs.p), sub(b, a)) > 0) mine = { ...mine, p: theirs.p };
    const slide = Math.hypot(theirs.p[0] - mine.p[0], theirs.p[2] - mine.p[2]);
    const name = slab.name ?? 'the counter';
    if (!mine.ok || !theirs.ok) this.problems.push(`give at frame ${Math.round(t)}: ${mine.ok ? 'the taker' : 'the giver'} does not get to the top of ${name}. Let them stand close before its edge, or on something.`);
    else if (slide > 0.8) this.problems.push(`give at frame ${Math.round(t)}: over ${name} ${Math.round((slide - 0.8) * 100)} cm are still missing. Let them stand right across from each other, close to its edges.`);
    const put = t + 14;
    const slid = put + (slide > 0.02 ? Math.round(clamp(slide * 20, 5, 16)) : 2);
    const take = slid + 4;
    this.lookAt(add(mine.p, lift), t - 2).lookAt(to, put + 6);
    to.lookAt((f) => add(lerp3(mine.p, theirs.p, ramp(f, put, slid)), lift), t + 4);
    for (const [h, s] of hands(this, add(mine.p, lift))) this.hand(s, t, h, { frames: 13, arc: 0.1, until: put + 4, out: 12 });
    for (const [h, s] of hands(to, add(theirs.p, lift))) to.hand(s, Math.max(t + 2, slid - 11), h, { frames: 12, arc: 0.1 });
    this.pulse('lean', t, mine.lean, 13, 5, 12);
    to.pulse('lean', slid - 11, theirs.lean, 12, 5, 12);
    if (mine.toes) this.pulse('tiptoe', t, mine.toes, 12, 6, 11);
    if (theirs.toes) to.pulse('tiptoe', slid - 11, theirs.toes, 11, 6, 11);
    if (width) to.carry(take + 2, { width, frames: 14 });
    else to.hand(one[1], take + 2, { right: one[1] === 'R' ? 0.16 : -0.16, up: to.build.torso * 0.72, forward: 0.3 }, { frames: 12, arc: 0.06 });
    this.note('give', t, put + 4);
    to.note('take', slid - 11, take + 6);
    return { start: t, take, end: take + 16, from: one[0], side: one[1], ...(width ? { width } : {}), laid: { put, slid, from: mine.p, to: theirs.p } };
  }

  /** `give` with both hands. The thing is where the four hands are, so it never jumps. */
  private givesWide(to: Actor, t: number, width: number, slab: Slab | null = null): Omit<Give, 'at'> {
    const [a, b] = [this.core(t).hips, to.core(t).hips];
    const gap = Math.max(1e-4, Math.hypot(b[0] - a[0], b[2] - a[2]));
    const way: Vec3 = [(b[0] - a[0]) / gap, 0, (b[2] - a[2]) / gap];
    const across = [way[2], 0, -way[0]] as Vec3;
    const w = width / 2 + 0.03;
    const take = t + 20;
    // Each takes the sides that are next to him: his hands stand a little on his side of the middle.
    const hands = (who: Actor, p: Vec3): [Vec3, Side][] => (['L', 'R'] as const).map((s) => [add(p, add(mul(across, (dot(rightOf(who.core(take).yaw), across) >= 0 ? 1 : -1) * (s === 'R' ? w : -w)), mul(way, who === this ? -WIDE : WIDE))), s]);
    const { p, m, y, missing } = this.meeting(to, take, slab, hands, width);
    if (missing > 0.02) this.problems.push(`give at frame ${Math.round(t)}: the two are ${gap.toFixed(2)} m apart, too far for a thing in both hands. The giver stands at ${this.nearer(b, take, missing)} first, or both come nearer.`);
    this.lookAt(to, t - 2);
    to.lookAt(p, t + 6);
    for (const [h, s] of hands(this, p)) this.hand(s, t, h, { frames: 14, until: take + 5, out: 11 });
    for (const [h, s] of hands(to, p)) to.hand(s, t + 6, h, { frames: 14 });
    this.pulse('lean', t, m, 14, 11, 12);
    to.pulse('lean', t + 6, y, 14, 5, 14);
    // The weight changes hands: the taker goes down with it a little and looks at it.
    to.pulse('crouch', take + 2, to.sitsAt(take) ? 0 : 0.022, 5, 0, 9).pulse('headPitch', take + 2, 0.1, 5, 3, 10);
    to.carry(take + 6, { width, frames: 14 });
    this.note('give', t, take + 6);
    to.note('take', t + 6, take + 6);
    return { start: t, take, end: take + 20, from: 'R', side: 'R', width };
  }

  /** Drink from something held in `side`. The object tips by itself, beside the face so it stays visible. */
  drink(t: number, side: Side, frames = 26): { sip: number; end: number } {
    const s = side === 'R' ? 1 : -1;
    const sip = t + 10;
    const mouth = (f: number): Vec3 => {
      const c = this.core(f);
      const fwd = forwardOf(c.torsoYaw);
      return add(add(c.headBase, mul(fwd, this.build.head + 0.2)), [0, -this.build.head * 0.42, 0]);
    };
    this.hand(side, t, mouth, { frames: 10, arc: 0.05 });
    this.hand(side, sip + frames, { right: 0.18 * s, up: 0.34, forward: 0.28 }, { frames: 11 });
    this.pulse('headPitch', t + 5, -0.3, 7, frames - 4, 8);
    this.pulse('lean', t + 5, -0.1, 7, frames - 4, 8);
    this.tips.push({ t0: t + 5, t1: sip + frames, side });
    this.note('drink', t, sip + frames);
    return { sip, end: sip + frames + 11 };
  }
  /** How far a held object is tipped toward the face, 0 to 1. */
  tipAt(f: number, side: Side): number {
    let k = 0;
    for (const p of this.tips) if (p.side === side) k = Math.max(k, ramp(f, p.t0, p.t0 + 7) * (1 - ramp(f, p.t1, p.t1 + 7)));
    return k;
  }

  /** Point at something, or at a person or an animal, and hold. */
  point(target: Target | Somebody, t: number, hold = 24, side?: Side): this {
    if (isSomebody(target)) {
      const who = target;
      target = (f: number) => who.headPoint(f);
    }
    const goal = target;
    this.note('point', t, t + 6 + hold);
    const s = side ?? this.nearSide(this.aim(goal, t), t);
    const aim = (f: number): Vec3 => {
      const sh = this.shoulder(f, s);
      const d = sub(this.aim(goal, f), sh);
      return add(sh, mul(d, (this.build.arm * 1.92) / Math.max(0.01, dist([0, 0, 0], d))));
    };
    this.hand(s, t, aim, { frames: 6, ease: 'back', until: t + 6 + hold });
    this.pulse('lean', t, 0.07, 6, hold, 10);
    return this;
  }

  wave(t: number, waves = 3, side: Side = 'R'): this {
    this.note('wave', t, t + 18 + waves * 8);
    const s = side === 'R' ? 1 : -1;
    const E = this.trait('energy');
    const end = t + 8 + waves * 8;
    const path = (f: number): Vec3 => this.bodyPoint(f, 0.4 * s + Math.sin(((f - t - 8) / 8) * Math.PI * 2) * 0.09 * E, 0.82, 0.12);
    return this.hand(side, t, path, { frames: 8, ease: 'out', until: end }).pulse('sway', t, -0.05 * s, 8, end - t - 8, 10);
  }

  handsOnHips(t: number, until = Infinity): this {
    const o = { frames: 9, until };
    return this.hand('L', t, { right: -0.17, up: 0.12, forward: 0.06 }, o).hand('R', t + 1, { right: 0.17, up: 0.12, forward: 0.06 }, o);
  }

  /** One hand on the chin, the other supporting it. */
  think(t: number, until = Infinity, side: Side = 'R'): this {
    const s = side === 'R' ? 1 : -1;
    this.hand(side, t, { right: 0.06 * s, up: 0.5, forward: 0.23 }, { frames: 9, until });
    this.hand(side === 'R' ? 'L' : 'R', t + 2, { right: 0.08 * s, up: 0.2, forward: 0.2 }, { frames: 9, until });
    const h = Number.isFinite(until) ? until - t - 9 : 1e6;
    return this.pulse('headRoll', t + 2, 0.12 * s, 9, h, 10);
  }

  nod(t: number, times = 2): this {
    this.note('nod', t, t + times * 9);
    for (let i = 0; i < times; i++) this.pulse('headPitch', t + i * 9, 0.22 * this.trait('energy'), 4, 0, 5);
    return this;
  }
  shakeHead(t: number, times = 2): this {
    this.note('shakeHead', t, t + times * 10);
    const E = this.trait('energy');
    for (let i = 0; i < times; i++) this.pulse('headYaw', t + i * 10, 0.35 * E, 3, 0, 3).pulse('headYaw', t + i * 10 + 5, -0.35 * E, 3, 0, 3);
    return this;
  }
  shrug(t: number): this {
    this.note('shrug', t, t + 24);
    const o = { frames: 6, until: t + 16, ease: 'back' as EaseName };
    this.hand('L', t, { right: -0.36, up: 0.36, forward: 0.16 }, o).hand('R', t, { right: 0.36, up: 0.36, forward: 0.16 }, o);
    return this.pulse('squash', t, 0.05, 5, 8, 8).pulse('headRoll', t, 0.12, 5, 8, 8);
  }

  /** Jump back in surprise, with a shocked face. */
  startle(t: number): this {
    this.note('startle', t, t + 24);
    const E = this.trait('energy');
    this.face('shock', t, 1.6 * E);
    this.pulse('crouch', t - 2, 0.06 * E, 2, 0, 3).pulse('lift', t, 0.1 * E, 3, 0, 4, 'out').pulse('lean', t, -0.24 * E, 3, 7, 12, 'out').pulse('crouch', t + 7, 0.07, 2, 0, 8);
    const o = { frames: 4, until: t + 16, ease: 'out' as EaseName };
    return this.hand('L', t, { right: -0.38, up: 0.5, forward: 0.16 }, o).hand('R', t, { right: 0.38, up: 0.5, forward: 0.16 }, o);
  }

  laugh(t: number, frames = 36): this {
    this.note('laugh', t, t + frames);
    const E = this.trait('energy');
    this.face('laugh', t);
    this.pulse('lean', t, -0.13 * E, 6, frames - 12, 8);
    for (let i = 0; i < frames - 6; i += 7) this.pulse('squash', t + i, 0.035 * E, 3, 0, 4).pulse('mouthOpen', t + i, 0.7, 2, 1, 4);
    return this.hand('L', t, { right: -0.08, up: 0.2, forward: 0.17 }, { until: t + frames }).hand('R', t + 1, { right: 0.08, up: 0.17, forward: 0.17 }, { until: t + frames });
  }

  jump(t: number, height = 0.35 * this.trait('energy')): this {
    this.note('jump', t, t + 30);
    const air = Math.round(9 + height * 14);
    this.pulse('crouch', t, 0.16, 6, 1, 3).pulse('lean', t, 0.16, 6, 1, 4);
    this.pulse('lift', t + 8, height, air / 2, 0, air / 2, 'out');
    this.pulse('crouch', t + 7 + air, 0.14, 3, 1, 9);
    this.pulse('outL', t + 7, 0.55, 5, air - 8, 8).pulse('outR', t + 7, 0.55, 5, air - 8, 8);
    return this.pulse('swingL', t + 7, 2.2, 5, air - 8, 8).pulse('swingR', t + 7, 2.2, 5, air - 8, 8);
  }

  /**
   * Sit on something whose top is `height` metres high, with the hips `back` metres behind the feet. The seat is solid: thighs lie
   * on it, knees and shins are in front of it. `front` is how far it goes on in front of the hips, in metres, and `facing` the
   * direction it faces, for somebody who sits on it at an angle. `still`: they lean on a back rest and do not slide forward, so the feet of a child hang. `close`: neighbours on both sides, arms and hands stay before the own body. `until`: from then on they stand up. Left out, the place is asked, and else it ends just behind the heels or before the knees.
   */
  sit(t: number, o: { height?: number; back?: number; front?: number; facing?: number; until?: number; still?: boolean; close?: boolean; frames?: number } = {}): this {
    const { height = 0.45, back = 0.3, front, facing, still, close } = o;
    const drop = this.build.hip - height - hipAbove(this.legR, this.build);
    // Twelve frames, as every film before counts on; between neighbours, and with `frames`, more slowly.
    const D = o.frames ?? (close ? 18 : 12);
    const U = o.frames ?? (close ? 18 : 12);
    // Whoever is told to get up before they sit sits down first.
    const t1 = o.until === undefined ? Infinity : Math.max(o.until, t + D - 2) + 12;
    const done = this.begin();
    const seat = { t0: t, t1, height, back, front, facing, still, close, down: D, up: U };
    this.seats.push(seat);
    // The chest goes forward, the hips back and down behind it. On a high seat they go up first and then back.
    // How much of a high seat it is for these legs: 0 a chair for grown legs, 1 a seat they have to get up to.
    const high = clamp(1 - drop / 0.16, 0, 1);
    const [low, away] = [lerp(D * 0.22, 0, high), lerp(D * 0.06, D / 3, high)];
    const [down, gone] = [D * 0.95, D * 0.84];
    const stay = (from: number, late: number) => (t1 === Infinity ? 1e6 : Math.max(0, t1 - U - t - from) + U * late);
    this.pulse('crouch', t + low, drop, down - low, stay(down, lerp(0.22, 0.27, high)), U * 0.73).pulse('shiftF', t + away, -back, gone - away, stay(gone, lerp(0.28, 0.05, high)), U * 0.61);
    this.bowOver(t, D, close);
    if (close) this.pulse('outL', t - 6, -0.17, 8, t1 === Infinity ? 1e6 : t1 - t - 2, 10).pulse('outR', t - 6, -0.17, 8, t1 === Infinity ? 1e6 : t1 - t - 2, 10);
    if (t1 !== Infinity) this.bowOver(t1 - U - 1, U, close);
    done(t, t + D, undefined, undefined, undefined, false);
    return this.touch();
  }
  /** The chest comes forward over the feet while the hips go down or up, and the arms come along. */
  private bowOver(t: number, n: number, close = false): void {
    this.pulse('lean', t, close ? 0.3 : 0.42, n * 0.5, 0, n * 0.62);
    for (const k of ['swingL', 'swingR'] as const) this.pulse(k, t, close ? 0.5 : 0.35, n * 0.5, 0, n * 0.6);
  }
  /** Do they sit, or are they on their way down or up? */
  sitsAt(t: number): boolean { return this.seats.some((q) => t > q.t0 && t < q.t1); }
  /**
   * Where they sit on a frame: the top of the seat under the hips, the way the bench itself looks (they may be turned on it), and how far the hips are
   * behind the feet. `room(k)`: metres of seat from their middle to its end, to the right of the bench (1) or to the left (-1); Infinity when nobody knows.
   */
  seatOf(t: number): { at: Vec3; facing: number; back: number; room: (k: number) => number } | null {
    const s = [...this.seats].reverse().find((q) => t > q.t0 && t < q.t1 || t >= 1e6 && q.t1 === Infinity) ?? null;
    if (!s) return null;
    const f = s.t0 + s.down;
    const [x, z, yaw] = [monotone(this.pathX, f), monotone(this.pathZ, f), this.channel('yaw', f)];
    const at = add([x, this.level(x, z) + s.height, z], mul(forwardOf(yaw), -s.back));
    const known = this.seatBelow?.(at, yaw);
    // Who sits open to the viewer is turned on the bench. A bench nobody described stands straight in the room.
    const facing = s.facing ?? known?.facing ?? Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
    const r = rightOf(facing);
    const wood = known ? (p: Vec3) => !!this.seatBelow!(p, facing) : this.company?.seat?.(...at) ? (p: Vec3) => this.company!.seat!(...p) : null;
    const room = (k: number): number => { if (!wood) return Infinity; let d = 0; while (d < 6 && wood(add(at, mul(r, k * (d + 0.02))))) d += 0.02; return d; };
    return { at, facing, back: s.back, room };
  }
  /** Gets up from a seat that was taken without `until`. Returns the frame when they stand; `t` when nobody sits. */
  standUp(t: number): number {
    t = this.freeAt(t);
    const s = [...this.seats].reverse().find((q) => q.t0 < t + 0.5 && q.t1 === Infinity);
    if (!s) return t;
    t = Math.max(t, s.t0 + s.down - 2);
    const drop = this.build.hip - s.height - hipAbove(this.legR, this.build);
    const done = this.begin();
    s.t1 = t + s.up;
    this.busyUntil = Math.max(this.busyUntil, s.t1);
    const high = clamp(1 - drop / 0.16, 0, 1);
    this.pulse('crouch', t + s.up * lerp(0.22, 0.27, high), -drop, s.up * 0.73, 1e6, 12).pulse('shiftF', t + s.up * lerp(0.28, 0.05, high), s.back, s.up * 0.61, 1e6, 12);
    if (s.close) this.pulse('outL', s.t1 - 2, 0.17, 10, 1e6, 1).pulse('outR', s.t1 - 2, 0.17, 10, 1e6, 1);
    this.bowOver(t - 1, s.up, s.close);
    done(t, s.t1, undefined, undefined, () => { s.t1 = Infinity; });
    return this.touch(), s.t1;
  }
  /** The body goes to another place between two frames without steps: along a bench, on a seat that moves. The feet are moved with `step`. */
  glideTo(to: [number, number], from: number, until: number): this {
    const at = [monotone(this.pathX, from), monotone(this.pathZ, from)];
    this.pathX.push({ t: from, v: at[0] }, { t: until, v: to[0] });
    this.pathZ.push({ t: from, v: at[1] }, { t: until, v: to[1] });
    return this.touch();
  }
  /** From frame `t` on they sit another way, without getting up: turned on the seat. What the body does meanwhile is given by a carrier. See `legsIn` of moves.ts. */
  sitsAnew(t: number, at: [number, number], yaw: number, o: { height?: number; back?: number; front?: number; still?: boolean; /** A frame on which that is over. */ calm?: number } = {}): this {
    const old = [...this.seats].reverse().find((q) => q.t0 < t && q.t1 > t);
    if (!old) return this;
    const e = 0.01;
    const drop = (h: number) => this.build.hip - h - hipAbove(this.legR, this.build);
    const now = { height: o.height ?? old.height, back: o.back ?? old.back, front: o.front, still: o.still ?? old.still, close: old.close };
    old.t1 = t;
    old.up = e;
    this.pulse('crouch', t - e, drop(now.height) - drop(old.height), e, 1e6, 1).pulse('shiftF', t - e, old.back - now.back, e, 1e6, 1);
    this.placeFrom(t, at, yaw);
    this.seats.push({ t0: t - e, t1: Infinity, ...now, facing: undefined, down: e, up: 12, calm: o.calm });
    return this.touch();
  }
  private get legR(): number {
    return legRadius(this.look, this.build);
  }
  /** The seat somebody is on, as a solid block in the world, and how far they have come: 0 stands, 1 sits. */
  private seatAt(t: number): (Block & { slide: number; w: number; step: number }) | null {
    const s = this.seats.length && !this.carrierAt(t) ? [...this.seats].reverse().find((q) => t > q.t0 && t < q.t1) : undefined;
    if (!s) return null;
    if (!s.solid) {
      const [f, b, r] = [s.calm ?? s.t0 + s.down, this.build, this.legR];
      const [x, z, yaw] = [monotone(this.pathX, f), monotone(this.pathZ, f), this.channel('yaw', f)];
      const top = this.level(x, z) + s.height;
      const hips = add([x, top + hipAbove(r, b), z], mul(forwardOf(yaw), -s.back));
      const known = s.front === undefined ? this.seatBelow?.(hips, yaw) : undefined;
      const n = forwardOf(s.facing ?? known?.facing ?? yaw);
      const solid = { n, top, edge: dot(n, hips) + (s.front ?? known?.front ?? clamp(s.back - heelRoom(r), 0, b.leg * 0.85)), slide: 0 };
      for (let i = 0; i < 4; i++) for (const k of ['L', 'R'] as const) {
        const hip = this.hipJoint(add(hips, mul(n, solid.slide)), yaw, k);
        solid.slide += slideFor(solid, hip, seatedFoot(solid, hip, this.foot(f, k, 0), r, 9, 1).ankle, r, b.leg, solid.slide);
      }
      // Who leans on a rest gives a centimetre, no more: the legs of somebody small would grow else.
      if (s.still) solid.slide = Math.min(solid.slide, 0.006);
      s.solid = solid;
    }
    return { ...s.solid, w: ramp(t, s.t0, s.t0 + s.down) * (1 - ramp(t, s.t1 - s.up, s.t1)), step: ramp(t, s.t0, s.t0 + s.down * 0.6) * (1 - ramp(t, s.t1 - s.up * 0.6, s.t1)) };
  }
  private hipJoint(hips: Vec3, yaw: number, s: Side): Vec3 {
    return add(hips, mul(rightOf(yaw), (s === 'R' ? 1 : -1) * this.build.waist * 0.45));
  }

  /** Lean into an object and push it with both hands. Combine with `walkTo`. `what` names the thing in the log: 'cart'. */
  push(target: (t: number) => Vec3, t: number, until: number, what?: string): this {
    this.log.push({ t, kind: 'push', until, what, at: target });
    const at = (s: number) => (f: number): Vec3 => add(target(f), mul(rightOf(this.channel('yaw', f)), 0.13 * s));
    this.hand('L', t, at(-1), { frames: 7, until }).hand('R', t, at(1), { frames: 7, until });
    return this.pulse('lean', t, 0.34, 8, until - t - 8, 10).pulse('crouch', t, 0.05, 8, until - t - 8, 10);
  }

  /**
   * Fall flat and stay down. With `until`, get up again from that frame.
   * Returns the frame of the hit, and the frame when standing again.
   */
  fallOver(t: number, o: { way?: 'back' | 'forward'; until?: number } = {}): { hit: number; end: number } {
    const back = (o.way ?? 'back') === 'back';
    this.face('shock', t, 1.2);
    this.note('fallOver', t, t + 14);
    const arms = (f: number, s: number): Vec3 => {
      const c = this.core(f);
      return add(add(c.hips, mul(c.axis, back ? 0.62 : 0.72)), add(mul(rightOf(c.yaw), s * (back ? 0.5 : 0.36)), [0, 0.03 - c.hips[1] + this.level(c.hips[0], c.hips[2]), 0]));
    };
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1;
      // Arms fly up on the way down, then flop on the floor.
      this.hand(s, t, { right: 0.42 * k, up: 0.62, forward: back ? 0.25 : 0.3 }, { frames: 6, ease: 'out' });
      this.hand(s, t + 9, (f) => arms(f, k), { frames: 8, until: o.until });
    }
    const end = this.lay(t, 14, back, o.until, 'fall');
    this.pulse('squash', t + 14, -0.09, 2, 1, 7).pulse('headPop', t + 14, 0.07, 1, 0, 7);
    this.pulse('crouch', t + 16, -0.05, 3, 0, 4);
    return { hit: t + 14, end };
  }
  /** Lie down on the back without hurry. Returns the frame when lying, and when standing again. */
  lieDown(t: number, o: { until?: number } = {}): { down: number; end: number } {
    this.note('lieDown', t, t + 34);
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1;
      this.hand(s, t + 6, (f) => { const p = this.bodyPoint(f, 0.3 * k, 0.1, 0); return [p[0], this.level(p[0], p[2]) + 0.04, p[2]]; }, { frames: 16, until: t + 26, out: 8 });
      this.hand(s, t + 28, (f) => { const p = this.bodyPoint(f, 0.06 * k, 0.24, 0); return [p[0], p[1] + 0.17, p[2]]; }, { frames: 10, until: o.until });
    }
    return { down: t + 34, end: this.lay(t, 34, true, o.until, 'inOut') };
  }
  /**
   * Lie in a bed, on a sofa, a bench or the ground, the face toward the viewer. At `t` 0 or less they lie there from the first
   * picture. Later, they walk to it, sit on its edge and lie down. `bed` is a name the set knows ('bed', 'sofa'), 'ground',
   * a berth of your own, or the middle of a flat top [x, y, z]. Hands, face, eyes and voice work as always.
   * Returns the frame when lying, and the frame when standing beside it again (with `until`).
   */
  lieOn(t: number, bed: Berth | Vec3 | 'ground' | (string & {}), o: LieOptions = {}): { down: number; end: number } {
    const now = this.mine(this.rootAt(t), t);
    const at: Vec3 = [now[0], this.level(now[0], now[2]), now[2]];
    const toward = o.toward ?? 0;
    const across = rightOf(toward);
    let berth: Berth;
    if (bed === 'ground') berth = floorBerth(at, across.map((v) => (o.head === 'right' ? v : -v)) as Vec3);
    else if (typeof bed === 'string') {
      if (!this.berth) throw new Error(`lieOn(${t}, '${bed}'): this actor does not know the furniture. Create it with the actor() of the place, or give the place itself: lieOn(${t}, [x, height of the top, z]).`);
      berth = this.berth(bed, at);
    } else if (Array.isArray(bed)) berth = { head: add(bed, mul(across, 0.92)), foot: add(bed, mul(across, -0.92)), width: 0.8, either: true, hang: 0.12 };
    else berth = bed;
    const on = lying(this.build, berth, o, at);
    const right = mul(across, -1);
    const side = dot(sub(on.head, on.hips), right);
    if (o.head && Math.abs(side) > 0.2 && side > 0 !== (o.head === 'right')) this.problems.push(`lieOn at frame ${Math.round(t)}: the pillow of this bed is on the ${side > 0 ? 'right' : 'left'}, so the head lies there. Turn the bed by Math.PI to change it.`);
    const still = t <= 0;
    let go = t;
    if (still) {
      // They have always been here: whatever place they were given does not matter.
      this.pathX = [{ t: -1e6, v: on.stand[0] }];
      this.pathZ = [{ t: -1e6, v: on.stand[2] }];
      this.keys.yaw = [{ t: -1e6, v: on.yawStand, ease: 'inOut' }];
      for (const s of ['L', 'R'] as const) this.feet[s] = [{ lift: -1e6, land: -1e6, pos: this.stancePoint(on.stand, on.yawStand, s), yaw: this.toeOut(on.yawStand, s), height: 0, heel: 0 }];
      this.touch();
    } else {
      go = this.walkTo([on.stand[0], on.stand[2]], t);
      go = this.turnTo(on.yawStand, go > t ? go + 3 : go);
    }
    const down = still ? t : go + 40;
    const back = 40;
    const out = o.until === undefined ? Infinity : Math.max(o.until, down);
    this.beds.push({ t0: still ? -Infinity : go, t1: still ? -Infinity : down, out, back, on });
    if (still) this.note('lieOn', t, t + 1);
    else this.note('lieOn', t, down);
    const end = Number.isFinite(out) ? out + back : down;
    if (Number.isFinite(out)) {
      this.note('getUp', out, end);
      if (this.coverAt(out).edge > COVERS.off) this.covers.push({ t: out - 6, in: 14, to: COVERS.off });
    }
    this.busyUntil = Math.max(this.busyUntil, end);
    return this.touch(), { down, end };
  }
  /**
   * A blanket over somebody who lies or sits. The first call puts it there; later calls pull it with both hands:
   * `off knees waist chest chin nose over`, where `over` is over the face. It is drawn with the figure.
   */
  blanket(to: Cover | 'face' | 'head' | 'feet', t: number, o: { frames?: number; color?: string } = {}): this {
    const edge = COVERS[(to === 'face' || to === 'head' ? 'over' : to === 'feet' ? 'off' : to) as Cover];
    if (edge === undefined) throw unknown('blanket place', String(to), Object.keys(COVERS), 'COVERS');
    const first = !this.covers.length;
    const before = this.coverAt(t).edge;
    if (first || t <= 0) {
      this.covers.push({ t: first ? -1e6 : t, in: 0, to: edge, color: o.color });
      return this.touch();
    }
    const n = o.frames ?? 20;
    const grab = t + 9;
    this.note('blanket', t, grab + n);
    this.covers.push({ t: grab, in: n, to: edge, color: o.color });
    this.covers.sort((a, b) => a.t - b.t);
    // Both hands take the edge, then pull. Where it is out of reach they take the cloth nearer to them.
    for (const s of ['L', 'R'] as const) this.hand(s, t, (f) => this.onBlanket(f, s), { frames: 9, until: edge <= COVERS.waist ? grab + n : undefined, out: 12 });
    for (const s of ['L', 'R'] as const) this.hands[s][this.hands[s].length - 1].holds = true;
    if (Math.abs(edge - before) < 0.01) this.problems.push(`blanket('${to}') at frame ${Math.round(t)}: it is there already.`);
    return this.touch();
  }
  private coverAt(t: number): { edge: number; moving: number; color?: string } {
    let edge: number = COVERS.off;
    let moving = 0;
    let color: string | undefined;
    for (const c of this.covers) {
      if (t < c.t) break;
      const w = c.in ? ramp(t, c.t, c.t + c.in) : 1;
      moving = c.in ? Math.sin(Math.PI * w) : 0;
      edge = lerp(edge, c.to, w);
      color = c.color ?? color;
    }
    return { edge, moving, color };
  }
  /** Where a hand holds the edge of the blanket. */
  private onBlanket(t: number, s: Side): Vec3 {
    const c = this.core(t);
    const edge = this.coverAt(t).edge;
    const out = (s === 'R' ? 1 : -1) * 0.17;
    // In front of the face the arms are too short for the far edge.
    const at = clamp(edge - 0.015, -0.02, this.build.torso + this.build.head * 0.95);
    if (!c.rest) return this.bodyPoint(t, out, clamp(at, 0.12, 0.8), this.build.depth + 0.07 + (at > 0.45 ? this.build.head * 0.8 : 0));
    const l = c.rest.on;
    return bedSheet(this.build, l, { ...this.sheetFor(t, c.rest.w), edge }).at(at, out * (dot(rightOf(l.yawLie), l.V) > 0 ? 1 : -1));
  }
  private sheetFor(t: number, w: number) {
    const { edge, moving, color } = this.coverAt(t);
    return { edge, moving, color, w, seed: this.seed, breath: Math.sin(t * 0.075 + this.seed * 1.7) * 0.05 };
  }
  private restAt(t: number): { p: number; on: Lying } | null {
    let found: { p: number; on: Lying } | null = null;
    for (const b of this.beds) {
      if (t < b.t0) break;
      const p = t < b.t1 ? (t - b.t0) / (b.t1 - b.t0) : t <= b.out ? 1 : 1 - (t - b.out) / b.back;
      found = p > 0 ? { p, on: b.on } : null;
    }
    return found;
  }
  /** Shared by falls and lying down: takes the hips to the floor and the legs out straight. */
  private lay(t: number, F: number, back: boolean, until: number | undefined, ease: EaseName): number {
    const b = this.build;
    const up = 26;
    const stay = until === undefined ? 1e6 : until - t - F;
    const floor = Math.max(0.1, (back ? b.depth * (b.waist / 0.165) * 1.12 : b.depth * (b.waist / 0.165) * 1.12) - 0.01);
    this.pulse('crouch', t, b.hip - floor, F, stay, up, ease);
    this.pulse('lean', t, back ? -1.5 : 1.5, F, stay, up, ease);
    // Hips land where the legs can lie straight.
    const reach = b.leg * 1.8;
    this.pulse('shiftF', t, back ? -reach * 0.62 : reach * 0.9 + 0.14, F, stay, up);
    this.pulse('headTilt', t, back ? -0.72 : 0.35, F, stay, up, ease);
    const yaw = this.channel('yaw', t);
    const root = this.core(t).root;
    const fwd = forwardOf(yaw);
    if (back) this.flats.push({ t0: t + F * 0.45, t1: t + F, out: until ?? Infinity, back: up * 0.6 });
    if (back) for (const [i, s] of (['L', 'R'] as const).entries()) {
      const home = this.stancePoint(root, yaw, s);
      const out = add(home, mul(fwd, reach * 0.36));
      this.step(s, t + F * 0.1 + i, t + F + 1 + i, out, yaw, Math.min(0.3, 3.4 / F), 0.2);
      if (until !== undefined) this.step(s, until + 3 + i * 7, until + 13 + i * 7, home, this.toeOut(yaw, s), 0.08, 0.3);
    }
    // Lying feet point up (on the back) or stand on the toes (on the front).
    this.override(t, until === undefined ? Infinity : until + 14, (p, f) => {
      const w = ramp(f, t + F * 0.4, t + F) * (until === undefined ? 1 : 1 - ramp(f, until, until + 13));
      for (const foot of [p.footL, p.footR]) {
        const d = sub(foot.toe, foot.ankle);
        const l = dist(foot.toe, foot.ankle);
        const to: Vec3 = back ? [d[0] * 0.25, l * 0.97, d[2] * 0.25] : [d[0] * 0.2, -l * 0.9, d[2] * 0.2];
        if (!back) foot.ankle = add(foot.ankle, [0, l * 0.9 * w, 0]);
        foot.toe = add(foot.ankle, lerp3(d, to, w));
      }
      for (const [leg, foot] of [[p.legL, p.footL], [p.legR, p.footR]] as const) {
        const ik = twoBone(leg.a, foot.ankle, b.leg, b.leg, back ? add([0, 1, 0], mul(fwd, 0.3)) : add([0, -0.6, 0], fwd), 1.2);
        // Knees may bend up, never into the floor.
        leg.mid = lerp3(leg.mid, ik.mid, w);
        leg.mid[1] = Math.max(leg.mid[1], this.level(leg.mid[0], leg.mid[2]) + 0.03);
        leg.end = foot.ankle;
      }
    });
    const end = until === undefined ? t + F : until + up + 2;
    this.busyUntil = Math.max(this.busyUntil, end);
    return end;
  }

  /** Go to sleep. Standing or sitting, the head sinks; after `lieDown` it keeps lying. */
  sleep(t: number, until = Infinity): this {
    this.note('sleep', t, Number.isFinite(until) ? until : t + 40);
    const lying = Math.abs(this.channel('lean', t + 1)) > 1;
    const n = Number.isFinite(until) ? until - t : 1e6;
    this.face('asleep', t, 0);
    const flat = [...this.flats].reverse().find((q) => t > q.t0 && t < q.out);
    if (flat) flat.sleep = [t, until];
    if (!lying) this.pulse('headPitch', t, 0.42, 26, n - 30, 5).pulse('lean', t, 0.09, 26, n - 30, 5);
    // Slow, deep breaths, and a head that nearly drops and catches itself.
    for (let f = t; f < t + Math.min(n - 10, 900); f += 58) {
      this.pulse('squash', f, 0.04, 26, 2, 28);
      if (!lying) this.pulse('headPitch', f + 30, 0.13, 22, 0, 4);
    }
    if (Number.isFinite(until)) this.face('shock', until, 1);
    return this;
  }

  /** Sob with running tears. */
  cry(t: number, until: number): this {
    this.note('cry', t, until);
    this.face('cry', t, 0.6);
    this.pulse('headPitch', t, 0.14, 8, until - t - 8, 10).pulse('lean', t, 0.08, 8, until - t - 8, 10);
    for (let f = t + 4; f < until - 8; f += 11) this.pulse('squash', f, 0.05, 3, 0, 6).pulse('mouthOpen', f, 0.75, 3, 2, 5).pulse('headPitch', f, -0.09, 3, 0, 6);
    // One hand wipes the cheek.
    const wipe = (f: number): Vec3 => {
      const c = this.core(f);
      const fwd = forwardOf(c.torsoYaw);
      const r = this.build.head;
      return add(c.headBase, add(mul(fwd, r * 0.86), add(mul(rightOf(c.torsoYaw), r * (0.62 + 0.1 * Math.sin(f * 0.5))), [0, -r * (0.42 + 0.12 * Math.sin(f * 0.5 + 1)), 0])));
    };
    return this.hand('R', t + 8, wipe, { frames: 9, until });
  }

  /** Dance on the spot. `beat` is the number of frames in one beat. */
  dance(t: number, until: number, o: { style?: Dance; beat?: number } = {}): this {
    const style = o.style ?? 'bounce';
    const B = o.beat ?? 14;
    this.note('dance', t, until);
    const yaw = this.channel('yaw', t);
    const root = this.core(t).root;
    const home = (s: Side) => this.stancePoint(root, yaw, s);
    const n = Math.max(1, Math.floor((until - t) / B));
    const E = this.trait('energy');
    const wave = (f: number, k = 1) => Math.sin(((f - t) / B) * Math.PI * k);
    for (let i = 0; i < n; i++) {
      const f = t + i * B;
      const side: Side = i % 2 ? 'L' : 'R';
      const k = side === 'R' ? 1 : -1;
      this.pulse('crouch', f, (style === 'twist' ? 0.1 : 0.055) * E, B * 0.4, 0, B * 0.55);
      this.pulse('headPitch', f, 0.1 * E, B * 0.4, 0, B * 0.5);
      if (style === 'bounce' || style === 'disco') {
        // Step out to one side, and close.
        const out = add(home(side), mul(rightOf(yaw), 0.13 * k));
        this.step(side, f + 1, f + B * 0.45, out, this.toeOut(yaw, side), 0.07, 0.2).step(side, f + B * 0.55, f + B * 0.98, home(side), this.toeOut(yaw, side), 0.04, 0.2);
        this.pulse('shiftR', f, 0.06 * k, B * 0.45, 0, B * 0.55).pulse('sway', f, -0.13 * k * E, B * 0.45, 0, B * 0.55);
      }
      if (style === 'bhangra') {
        this.step(side, f + 1, f + B * 0.9, home(side), this.toeOut(yaw, side), 0.26, 0.2);
        this.pulse('lift', f + B * 0.15, 0.05, B * 0.3, 0, B * 0.35).pulse('sway', f, -0.1 * k * E, B * 0.45, 0, B * 0.5);
      }
      if (style === 'twist') this.pulse('twist', f, 0.5 * k, B * 0.5, 0, B * 0.5).pulse('shiftR', f, 0.05 * k, B * 0.5, 0, B * 0.5);
      if (style === 'disco') this.pulse('twist', f, 0.22 * k, B * 0.4, 0, B * 0.55);
    }
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1;
      const path = (f: number): Vec3 => {
        const w = wave(f);
        if (style === 'bounce') return this.bodyPoint(f, 0.27 * k, 0.33 + 0.13 * w * k, 0.2 + 0.05 * w * k);
        if (style === 'twist') return this.bodyPoint(f, 0.24 * k, 0.28, 0.22 + 0.12 * w * k);
        if (style === 'bhangra') return this.bodyPoint(f, (0.4 + 0.04 * wave(f, 2)) * k, 0.86 + 0.07 * wave(f, 2), 0.08);
        // Disco: one hand up to the sky, then down across the body. The other rests on the hip.
        const u = 0.5 + 0.5 * Math.cos(((f - t) / B) * Math.PI);
        return s === 'R' ? this.bodyPoint(f, lerp(0.42, -0.16, u), lerp(0.95, 0.06, u), 0.12 + 0.12 * Math.sin(u * Math.PI)) : this.bodyPoint(f, -0.19, 0.12, 0.05);
      };
      this.hand(s, t, path, { frames: 7, until });
    }
    this.busyUntil = Math.max(this.busyUntil, t + n * B);
    return this;
  }

  /** Hold something in front with both hands. Draw it with `<Carried>`. Works while walking. */
  carry(t: number, o: { width?: number; up?: number; forward?: number; until?: number; frames?: number } = {}): this {
    const w = (o.width ?? 0.34) / 2 + 0.03;
    const at = { up: o.up ?? 0.2, forward: o.forward ?? Math.max(0.3, this.build.depth * (this.build.waist / 0.165) + (this.build.belly ?? 0) + 0.17) };
    const h = { frames: o.frames ?? 12, until: o.until };
    this.hand('L', t, { right: -w, ...at }, h).hand('R', t, { right: w, ...at }, h);
    const n = o.until === undefined ? 1e6 : o.until - t - 10;
    return this.pulse('lean', t, -0.1, 10, n, 10);
  }
  /** Bend, take a box with both hands, and stand up holding it. `target` is the centre of the box. */
  liftUp(target: Vec3, t: number, o: { width?: number; frames?: number } = {}): { grab: number; end: number } {
    const F = o.frames ?? 16;
    const w = (o.width ?? 0.34) / 2 + 0.03;
    const need = this.reachFor(target, t, 'R', w - this.build.chest * 0.92);
    const right = rightOf(this.channel('yaw', t));
    const grab = t + F;
    this.note('liftUp', t, grab + 6);
    this.lookAt(target, t - 5, { aboard: true });
    this.pulse('lean', t, need.lean, F - 1, 5, 16).pulse('crouch', t, need.crouch, F - 1, 5, 16);
    for (const s of ['L', 'R'] as const) this.hand(s, t + 1, add(target, mul(right, s === 'R' ? w : -w)), { frames: F - 1 });
    this.carry(grab + 5, { width: o.width, frames: 15 });
    this.lookAt(null, grab + 12);
    return { grab, end: grab + 21 };
  }
  /** Put down what `liftUp` picked up. The object rests at `target` from the `release` frame. */
  putDown(target: Vec3, t: number, o: { width?: number; frames?: number } = {}): { release: number; end: number } {
    const F = o.frames ?? 16;
    const w = (o.width ?? 0.34) / 2 + 0.03;
    const need = this.reachFor(target, t, 'R', w - this.build.chest * 0.92);
    const right = rightOf(this.channel('yaw', t));
    this.note('putDown', t, t + F);
    this.lookAt(target, t - 4, { aboard: true });
    this.pulse('lean', t, need.lean + 0.1, F - 1, 4, 14).pulse('crouch', t, need.crouch, F - 1, 4, 14);
    for (const s of ['L', 'R'] as const) this.hand(s, t, add(target, mul(right, s === 'R' ? w : -w)), { frames: F, until: t + F + 2, out: 14 });
    // End the backward balance of carrying.
    this.pulse('lean', t + F + 4, 0.1, 14, 1e6, 1);
    this.lookAt(null, t + F + 10);
    return { release: t + F, end: t + F + 18 };
  }

  /** Throw something at a point or an actor. Draw the object with `<Thrown>`. */
  throwAt(target: Vec3 | Actor, t: number, o: { side?: Side; speed?: number } = {}): Throw {
    const release = t + 17;
    const from = this.core(t).root;
    const aim: Vec3 = target instanceof Actor
      ? add(add(target.rootAt(release), [0, target.build.hip + target.build.torso * 0.62, 0]), mul(sub(from, target.rootAt(release)), 0.32 / Math.max(0.3, dist(from, target.rootAt(release)))))
      : target;
    const side = o.side ?? this.nearSide(aim, t);
    const k = side === 'R' ? 1 : -1;
    this.lookAt(target instanceof Actor ? target : aim, t - 3);
    this.hand(side, t, { right: 0.26 * k, up: 0.74, forward: -0.26 }, { frames: 11, ease: 'out' });
    this.hand(side, release - 4, { right: 0.12 * k, up: 0.8, forward: 0.4 }, { frames: 4, ease: 'in' });
    this.hand(side, release, { right: -0.06 * k, up: 0.22, forward: 0.36 }, { frames: 7, ease: 'out', until: release + 10, out: 12 });
    this.pulse('lean', t, -0.2, 11, 2, 4).pulse('twist', t, -0.45 * k, 11, 2, 4);
    this.pulse('lean', release - 4, 0.28, 4, 5, 13).pulse('twist', release - 4, 0.4 * k, 4, 4, 13).pulse('crouch', release - 3, 0.05, 4, 4, 12);
    const flat = Math.hypot(aim[0] - from[0], aim[2] - from[2]);
    const land = release + Math.max(9, Math.round(flat / (o.speed ?? 0.17)));
    const start = this.handPoint(release, side);
    this.note('throwAt', t, release + 6);
    const at = (f: number, a: Vec3 = start): Vec3 => flight(a, aim, release, land)(f);
    return { start: t, release, land, side, target: aim, at };
  }
  /** Catch a throw made at this actor. `<Thrown>` then keeps the object in this hand. */
  receive(toss: Throw): { catch: number; side: Side; end: number } {
    const side = this.nearSide(toss.target, toss.land);
    const k = side === 'R' ? 1 : -1;
    this.lookAt((f) => toss.at(f), toss.release + 2);
    this.hand(side, toss.land - 9, toss.target, { frames: 8, ease: 'back' });
    this.hand(side, toss.land + 3, { right: 0.16 * k, up: this.build.torso * 0.64, forward: 0.3 }, { frames: 9 });
    this.pulse('lean', toss.land, -0.12, 3, 2, 10).pulse('crouch', toss.land, 0.04, 3, 1, 9);
    this.note('receive', toss.land - 9, toss.land + 6);
    toss.caught = { by: this, side };
    return { catch: toss.land, side, end: toss.land + 12 };
  }

  /** Slap raised hands together. Both hands meet on the `hit` frame. Stand 0.7 to 1.1 m apart. */
  highFive(other: Actor, t: number): { hit: number; end: number; at: Vec3 } {
    const a = this.rootAt(t);
    const b = other.rootAt(t);
    const gap = Math.hypot(a[0] - b[0], a[2] - b[2]);
    if (gap > 1.2) this.problems.push(`highFive at frame ${Math.round(t)}: the two are ${gap.toFixed(1)} m apart. Bring them within 1.1 m first.`);
    // Meet nearer to whoever has the shorter arms, as high as both can reach.
    const share = this.build.arm / (this.build.arm + other.build.arm);
    const top = (x: Actor, k: number) => x.build.hip + x.build.shoulder + Math.sqrt(Math.max(0, (x.build.arm * 1.75) ** 2 - Math.max(0, gap * k - 0.05) ** 2)) * 0.9;
    const mid = lerp3(a, b, share);
    const at: Vec3 = [mid[0], Math.min(top(this, share), top(other, 1 - share)), mid[2] + 0.05];
    const hit = t + 14;
    for (const [x, d] of [[this, 0], [other, 2]] as [Actor, number][]) {
      const s = x.nearSide(at, t);
      const k = s === 'R' ? 1 : -1;
      x.lookAt(at, t + d);
      x.hand(s, t + d, { right: 0.3 * k, up: 0.82, forward: 0.02 }, { frames: 8 - d, ease: 'out' });
      x.hand(s, hit - 4, at, { frames: 4, ease: 'in', until: hit + 3, out: 12 });
      x.pulse('lean', hit - 4, clamp((gap - 0.6) * 0.3, 0.04, 0.2), 4, 3, 11).pulse('lift', hit - 4, 0.03, 4, 0, 6);
      x.note('highFive', t + d, hit + 6);
    }
    return { hit, end: hit + 15, at };
  }

  /** Hug. Stand about half a metre apart and facing each other first. Then a hand stays on the shoulder: `{ stays: false }` for none, `{ viewer }` when the camera is not at +z. */
  hug(other: Actor, t: number, hold = 40, o?: HugOptions): { close: number; end: number } { return hugOf(this, other, t, hold, o); }

  /** Tap on a keyboard. `at` is its centre; without it, the hands work in the air in front. */
  type(t: number, until: number, o: { at?: Vec3 } = {}): this {
    this.note('type', t, until);
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1;
      const key = (f: number): Vec3 => {
        const n = Math.floor((f - t) / 4) + (s === 'R' ? 0 : 50);
        const r = Math.abs(Math.sin(n * 12.9898 + this.seed * 78.233) * 43758.5453) % 1;
        const tap = Math.abs(Math.sin(((f - t) / 4) * Math.PI + (s === 'R' ? 0 : Math.PI / 2)));
        const x = 0.075 * k + (r - 0.5) * 0.05;
        const p = o.at ? add(o.at, mul(rightOf(this.channel('yaw', f)), x)) : this.bodyPoint(f, x, 0.16, 0.36);
        return add(p, [0, 0.03 + 0.03 * tap, 0]);
      };
      this.hand(s, t + (k > 0 ? 0 : 2), key, { frames: 9, until });
    }
    const n = until - t - 12;
    this.pulse('lean', t, 0.08, 10, n, 10);
    for (let f = t + 20; f < until - 20; f += 47) this.pulse('headPitch', f, 0.16, 5, 8, 6);
    return this;
  }

  /** Walk up (or down) a flight of stairs, one foot on each tread. Create the actor with `ground: stairs.ground`. */
  climb(s: Stairs, t: number, o: { down?: boolean; frames?: number } = {}): number {
    const F = o.frames ?? 13;
    const f = forwardOf(s.facing);
    const dir = o.down ? -1 : 1;
    const yaw0 = this.channel('yaw', t);
    const yaw = yaw0 + wrapPi((o.down ? s.facing + Math.PI : s.facing) - yaw0);
    const start = this.core(t).root;
    if (Math.abs(yaw - yaw0) > 0.02) this.move('yaw', t - 2, t + F * 0.7, yaw);
    const first = o.down ? [...s.treads].reverse().slice(1) : s.treads;
    const end = o.down ? add(s.treads[0], mul(f, -s.depth * 1.1)) : add(s.treads[s.treads.length - 1], mul(f, 0.02));
    const spots = [...first, end];
    if (o.down) spots.push(end);
    this.pathX.push({ t, v: start[0] });
    this.pathZ.push({ t, v: start[2] });
    let side: Side = 'R';
    let prev: Vec3 = start;
    spots.forEach((p, i) => {
      const t1 = t + (i + 1) * F;
      const lat = mul(rightOf(yaw), side === 'R' ? 0.075 : -0.075);
      const move = footOf({ F, g: CLIMB, along: 1 }, t1);
      this.step(side, i ? move.lift : t + 1, move.land, add(p, add(lat, mul(f, -0.05 * dir))), yaw, 0, o.down ? 0.45 : 0.6);
      Object.assign(this.lastFoot(side), { roll: move.roll, kick: o.down ? 0.02 : 0.03, clear: 0.045, strike: 0 });
      this.pathX.push({ t: t1, v: (prev[0] + p[0]) / 2 });
      this.pathZ.push({ t: t1, v: (prev[2] + p[2]) / 2 });
      prev = p;
      side = side === 'R' ? 'L' : 'R';
    });
    const done = t + spots.length * F;
    this.pathX.push({ t: done + 8, v: end[0] });
    this.pathZ.push({ t: done + 8, v: end[2] });
    this.pulse('lean', t, o.down ? -0.02 : 0.16, 8, done - t - 12, 10);
    this.strides.push({ t0: t, F, steps: spots.length, first: 1, g: CLIMB, S: s.depth, leg: this.build.leg * 2, hip: this.build.hip, along: 1, arms: 0.9 * this.trait('energy') });
    this.busyUntil = done + 8;
    this.note('climb', t, done);
    return this.touch(), done + 8;
  }

  /** Clap in front of the chest. */
  clap(t: number, times = 4): this {
    this.note('clap', t, t + times * 7 + 10);
    const end = t + 8 + times * 7;
    for (const s of ['L', 'R'] as const) {
      const k = s === 'R' ? 1 : -1;
      this.hand(s, t, (f) => this.bodyPoint(f, k * (0.034 + 0.11 * Math.abs(Math.sin(((f - t - 8) / 7) * Math.PI))), 0.42, 0.29), { frames: 8, until: end });
    }
    return this;
  }
  /** Bow with the palms together. */
  bow(t: number, hold = 14): this {
    this.note('bow', t, t + 24 + hold);
    for (const s of ['L', 'R'] as const) this.hand(s, t, (f) => this.bodyPoint(f, s === 'R' ? 0.03 : -0.03, 0.4, 0.25), { frames: 9, until: t + hold + 24 });
    return this.pulse('lean', t + 8, 0.42, 9, hold, 11).pulse('headPitch', t + 8, 0.2, 9, hold, 11);
  }

  /**
   * Hold the palms together before the chest: a greeting, a thank you, a prayer. `begging: true` shakes them and leans in,
   * for somebody who asks for something with all their heart. Stays so until `until`.
   */
  foldHands(t: number, o: { until?: number; begging?: boolean } = {}): this {
    const until = o.until ?? t + 45;
    this.note(o.begging ? 'beg' : 'fold hands', t, until);
    const beat = (f: number) => (o.begging ? 0.022 * Math.sin((f - t) * 0.75) * clamp((f - t - 8) / 6, 0, 1) * clamp((until - f) / 6, 0, 1) : 0);
    for (const s of ['L', 'R'] as const) this.hand(s, t, (f) => this.bodyPoint(f, s === 'R' ? 0.026 : -0.026, 0.37 + beat(f), 0.28), { frames: 9, until });
    this.pulse('headPitch', t + 4, o.begging ? 0.05 : 0.14, 8, Math.max(0, until - t - 20), 10);
    if (o.begging) this.pulse('lean', t + 4, 0.16, 8, Math.max(0, until - t - 20), 10).pulse('crouch', t + 4, 0.05, 8, Math.max(0, until - t - 20), 10);
    return this;
  }

  // ---------------------------------------------------------------- helpers for staging

  /** Bend just as far as a hand needs to reach a point, and stay so until `until`. The hand itself is moved with `hand()`. */
  bendTo(target: Vec3, t: number, until: number, o: { side?: Side; frames?: number; out?: number } = {}): this {
    const need = this.reachFor(target, t, o.side ?? this.nearSide(target, t));
    const [n, stay] = [o.frames ?? 14, Math.max(0, until - t - (o.frames ?? 14))];
    return this.pulse('lean', t, need.lean, n, stay, o.out ?? 14).pulse('crouch', t, need.crouch, n, stay, o.out ?? 14);
  }

  /** Where to stand so `target` is comfortably in reach, coming from the current side. */
  standNear(target: Vec3 | Somebody, t: number, gap = 0.34): [number, number] {
    const from: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    const near = isSomebody(target);
    const p = near ? target.rootAt(t) : target;
    if (near) gap += target.roomFor?.(from, t) ?? 0.3;
    const flat: Vec3 = [p[0], 0, p[2]];
    const d = sub(from, flat);
    const l = Math.max(1e-4, dist(from, flat));
    return [flat[0] + (d[0] / l) * gap, flat[2] + (d[2] / l) * gap];
  }
  /** World position of a hand, for attaching props. */
  handPoint(t: number, side: Side): Vec3 {
    const p = this.pose(t);
    return side === 'L' ? p.armL.end : p.armR.end;
  }
  private elbows: { side: Side; t: number; in: number; until: number; out: number; way: { right: number; up: number; forward: number } }[] = [];
  /** Which way an elbow points for a while, as seen from the body, `right` is outwards on both sides: `{ right: 0.3, up: -1, forward: 0.2 }` hangs down, as when somebody drinks. Without it the engine chooses. */
  elbow(side: Side, t: number, way: { right?: number; up?: number; forward?: number }, o: { frames?: number; until?: number; out?: number } = {}): this { this.elbows.push({ side, t, in: o.frames ?? 10, until: o.until ?? Infinity, out: o.out ?? 12, way: { right: 0, up: 0, forward: 0, ...way } }); return this.touch(); }
  /** One arm on a frame, from shoulder to hand, without the face. For things that hold on to a hand while its owner looks at them. */
  arm(t: number, s: Side): LimbPose {
    const b = this.build;
    const c = this.core(t);
    const sh = this.shoulder(t, s);
    const sg = s === 'R' ? 1 : -1;
    const tf = forwardOf(c.torsoYaw);
    const tr = rightOf(c.torsoYaw);
    let pole = add(mul(tr, sg * 0.75), add(mul(tf, -0.6), [0, -0.45, 0]));
    for (const e of this.elbows) if (e.side === s) pole = lerp3(pole, add(add(mul(tr, sg * e.way.right), mul(tf, e.way.forward)), [0, e.way.up, 0]), ramp(t, e.t, e.t + e.in) * (1 - ramp(t, e.until, e.until + e.out)));
    if (c.rest) pole = lerp3(pole, add(mul(c.side, sg), add(mul(c.front, this.covers.length ? 0.35 : -0.12), mul(c.axis, -0.3))), c.rest.w);
    const ik = twoBone(sh, this.handAt(t, s), b.arm, b.arm, pole, 1.15);
    return { a: sh, mid: ik.mid, end: ik.end };
  }
  /** The middle of the body on a frame: hips, back and shoulders, without hands and face. */
  bodyAt(t: number): Core {
    return this.core(t);
  }
  rootAt(t: number): Vec3 {
    return this.core(t).root;
  }
  headPoint(t: number): Vec3 {
    return this.core(t).headBase;
  }
  /** Direction of the chest. */
  chestYaw(t: number): number {
    return this.core(t).torsoYaw;
  }

  // ---------------------------------------------------------------- evaluation

  /** The plan of this one is complete (whoever checks a scene says so): from now on its poses may be kept, see `POSES`. */
  planned(): this {
    // Behind a stand-in, for example of a scene with its own tempo, stands the real one, who is asked in the end.
    const model = Object.getPrototypeOf(this) as Actor;
    if (Object.hasOwn(model, 'asked')) model.planned();
    POSES.cast = POSES.born;
    this.kept = { plans: POSES.plans, of: new Map() };
    return this;
  }
  private readonly born = ++POSES.born;
  private kept?: { plans: number; of: Map<number, Pose> };
  /** The full 3D pose at a frame. Pure: the same frame always gives the same pose. Nobody writes into it: others get the same one. */
  pose(t: number): Pose {
    // A stand-in made with Object.create() has the plan of its model, but moves in another way.
    const kept = Object.hasOwn(this, 'kept') ? this.kept : undefined;
    // While one pose is worked out, others are asked for that are not finished: who rides in a car asks where the head is before the roof (inside.ts).
    if (!kept || !POSES.most || POSES.deep) return this.poseAsked(t);
    if (kept.plans !== POSES.plans) { kept.plans = POSES.plans; kept.of.clear(); }
    let p = kept.of.get(t);
    if (!p) { p = this.poseAsked(t); if (kept.of.size >= POSES.most) kept.of.clear(); kept.of.set(t, p); }
    return p;
  }
  private poseAsked(t: number): Pose {
    // Who looks at something that needs this same pose asks in a circle: the head waits for the hand, the hand for the head.
    // Fights ask again too, once or twice, and come to an end. Two dozen times the same frame is a circle.
    const before = this.asked.get(t) ?? 0;
    if (before > 24) throw circle(this.constructor.name.replace(/^_/, ''), t);
    this.asked.set(t, before + 1);
    POSES.deep++;
    try { return this.poseNow(t); } finally { POSES.deep--; if (before) this.asked.set(t, before); else this.asked.delete(t); }
  }
  /** Frames whose pose is being worked out right now, and how many times over. */
  private asked = new Map<number, number>();
  /**
   * Where the head is on a frame and how it is turned, worked out without the arms: so a hand, a cup or a telephone may go to it, and the head never
   * waits for the hand.
   */
  headAt(t: number): { at: Vec3; yaw: number; pitch: number; roll: number } { const { headCenter, head } = this.headNow(t, this.core(t)); return { at: headCenter, ...head }; }
  private headNow(t: number, c: Core) {
    const b = this.build;
    const ch = (k: Channel) => this.channel(k, t);
    const fwd = forwardOf(c.yaw);
    // Loose parts react to acceleration a few frames late.
    let lagF = 0;
    let lagU = 0;
    for (let i = 1; i <= 16; i++) {
      const p0 = this.core(t - i + 1).torsoTop;
      const p1 = this.core(t - i).torsoTop;
      const p2 = this.core(t - i - 1).torsoTop;
      const a = add(sub(p0, p1), sub(p2, p1));
      // Nobody is thrown like that: they were put to another place, at a cut. What was before it pulls at nothing.
      if (Math.hypot(...a) > SET_DOWN) continue;
      const w = Math.exp(-0.24 * i) * Math.sin(0.5 * i);
      lagF += dot(a, fwd) * w;
      lagU += a[1] * w;
    }

    const look = this.lookAngles(t, c);
    const headYaw = c.torsoYaw + look.headYaw + ch('headYaw');
    const headPitch = clamp(look.headPitch + ch('headPitch') + (c.going?.nod ?? 0) + c.lean * 0.45 - lagF * 2.2, -0.7, 0.8) + ch('headTilt');
    const up: Vec3 = [0, 1, 0];
    // The head gives way, but it stays on its neck, whatever happens to the body.
    const most = b.head * LOOSE;
    // Who nods moves the head to the front. For somebody who lies, that way leads along the neck and off the trunk.
    const trunk = sub(c.torsoTop, c.hips); const lying = Math.abs(dot(trunk, fwd)) / (Math.hypot(...trunk) || 1); const upright = 1 - clamp((lying - 0.65) / 0.3, 0, 1);
    let headCenter = add(c.headBase, add(mul(fwd, (Math.sin(headPitch) * b.head * 0.35 - clamp(lagF * 0.5, -most, most)) * upright), mul(up, -clamp(lagU * 0.35, -most, most))));
    let head = { yaw: headYaw, pitch: headPitch, roll: ch('headRoll') + c.sway * 0.6 };
    let eyes = { x: look.eyeX, y: look.eyeY };
    if (c.rest) {
      const { w, on } = c.rest;
      const lies = this.lyingHead(t, on, c);
      const own = turned(lies.head, ch('headYaw'), ch('headPitch'), ch('headRoll'));
      head = w >= 1 ? headAngles(own) : headAngles(mixHeads(headFrame(head.yaw, head.pitch, head.roll), own, w));
      headCenter = lerp3(headCenter, c.headBase, w);
      eyes = { x: lerp(eyes.x, lies.x, w), y: lerp(eyes.y, lies.y, w) };
    }

    // Flat on the back, the face turns to the viewer: seen from the side of the chin nobody could read it.
    const flat = c.rest ? undefined : [...this.flats].reverse().find((q) => t > q.t0 && t < q.out + q.back);
    if (flat) {
      const asleep = flat.sleep ? ramp(t, flat.sleep[0], flat.sleep[0] + 24) * (Number.isFinite(flat.sleep[1]) ? 1 - ramp(t, flat.sleep[1], flat.sleep[1] + 8) : 1) : 0;
      const w = ramp(t, flat.t0, flat.t1) * (1 - ramp(t, flat.out, flat.out + flat.back)) * (1 - asleep);
      const lies = this.lyingHead(t, { face: norm([0, 0.42, 0.86]), axis: norm(add(c.axis, [0, 0.12, 0])) }, c);
      const { yaw, pitch, roll } = headAngles(mixHeads(headFrame(head.yaw, head.pitch, head.roll), turned(lies.head, ch('headYaw'), ch('headPitch'), ch('headRoll')), w));
      head = { yaw, pitch, roll };
      eyes = { x: lerp(eyes.x, lies.x, w), y: lerp(eyes.y, lies.y, w) };
    }
    return { lagF, up, headCenter, head, eyes, flat };
  }
  private poseNow(t: number): Pose {
    const b = this.build;
    const c = this.core(t);
    const ch = (k: Channel) => this.channel(k, t);
    const fwd = forwardOf(c.yaw);
    const right = rightOf(c.yaw);

    const { lagF, up, headCenter, head, eyes, flat } = this.headNow(t, c);

    const seat = c.rest ? null : this.seatAt(t);
    // The edge of a bed is solid too, until the legs lie on it.
    const on = c.rest?.on;
    const bed = on && on.top - c.root[1] > 0.1 && c.rest!.w < 1 ? edgeOf(on) : null;
    const leg = (s: Side): { limb: LimbPose; foot: FootPose } => {
      let foot = this.foot(t, s, c.air);
      const go = c.going;
      const hip = add(this.hipJoint(c.hips, c.yaw + (go?.hips ?? 0), s), [0, (go?.drop ?? 0) * (s === 'R' ? 1 : -1) * b.waist * 0.45, 0]);
      let k = add(mul(fwd, 1), mul(right, (s === 'R' ? 1 : -1) * 0.22));
      k = this.carrierAt(t)?.knee(t, s) ?? k;
      if (c.rest) k = lerp3(k, add(up, mul(right, (s === 'R' ? 1 : -1) * 0.2)), Math.min(1, c.rest.w * 1.6));
      if (seat) {
        foot = seatedFoot(seat, hip, foot, this.legR, b.leg, seat.step);
        return { limb: seatedLeg(seat, hip, foot.ankle, k, this.legR, b.leg), foot };
      }
      if (bed) {
        foot = footRound(bed, seatedFoot(bed, hip, foot, this.legR, b.leg, 0), this.legR * (1 - c.rest!.w));
        return { limb: seatedLeg(bed, hip, foot.ankle, k, this.legR, b.leg, 1 - ramp(c.rest!.w, 0.6, 1)), foot };
      }
      const ik = twoBone(hip, foot.ankle, b.leg, b.leg, k, 1.2);
      const limb = { a: hip, mid: ik.mid, end: ik.end };
      return { limb: this.carrierAt(t)?.bend?.(t, s, limb) ?? limb, foot };
    };
    const L = leg('L');
    const R = leg('R');
    const e = EXPRESSIONS[this.expression(t)];
    let open = ch('mouthOpen');
    let talking = false;
    for (const s of this.lines) {
      if (t < s.t0 || t >= s.t1) continue;
      talking = true;
      // A jaw has weight: blend neighbouring frames so it glides instead of flickering.
      // It also opens and closes softly at the ends of the line, wherever the sound is cut.
      const at = (f: number) => (f < s.t0 || f >= s.t1 ? 0 : s.level(f) * Math.min(1, (f - s.t0 + 1) / 3, (s.t1 - f) / 4));
      open = Math.max(open, at(t - 1) * 0.25 + at(t) * 0.5 + at(t + 1) * 0.25);
    }
    const eased = (pick: (x: (typeof EXPRESSIONS)[string]) => number) => {
      const i = this.faceIndex(t);
      const rest = EXPRESSIONS[this.trait('restFace')] ?? EXPRESSIONS.neutral;
      const cur = i < 0 ? rest : EXPRESSIONS[this.faces[i].e];
      const prev = i < 1 ? rest : EXPRESSIONS[this.faces[i - 1].e];
      return i < 0 ? pick(cur) : lerp(pick(prev), pick(cur), ramp(t, this.faces[i].t - 1, this.faces[i].t + 2, 'out'));
    };
    const pose: Pose = {
      frame: t, build: b, root: c.root, yaw: c.yaw, hips: c.hips, torsoTop: c.torsoTop, torsoYaw: c.torsoYaw, squash: c.squash,
      headCenter, headYaw: head.yaw, headPitch: head.pitch, headRoll: head.roll, headPop: ch('headPop'), hairLag: clamp(lagF * 7 + (c.going?.trail ?? 0), -0.5, 0.5), ...(c.going ? { stride: c.going.trail } : {}),
      armL: this.arm(t, 'L'), armR: this.arm(t, 'R'), legL: L.limb, legR: R.limb, footL: L.foot, footR: R.foot,
      face: {
        eyes: e.eyes, mouth: e.mouth, brow: eased((x) => x.brow) + ch('brow'), browTilt: eased((x) => x.tilt) + ch('browTilt'),
        gazeX: clamp(eyes.x + ch('gazeX'), -1, 1), gazeY: clamp(eyes.y + ch('gazeY'), -1, 1),
        mouthOpen: clamp(open, 0, 1), talking, blink: this.blink(t), sweat: Math.max(e.sweat ?? 0, ch('sweat')), tears: Math.max(e.tears ?? 0, ch('tears')),
        weep: eased((x) => x.weep ?? 0), droop: eased(droopOf),
      },
    };
    const lips = lipsAt(this.lines, t, e.mouth);
    if (lips) {
      pose.face.lips = lips;
      pose.face.lipMood = easeMood((pick) => eased((x) => pick(MOODS[moodName(x.mouth, x.eyes)])));
    }
    if (c.rest || flat) pose.tipped = true;
    if (c.rest) pose.rest = { w: c.rest.w, on: c.rest.on };
    const own = this.performed(t);
    if (own && own.w > 0) own.p.pose(pose, t, own.w);
    const carrier = this.carrierAt(t);
    if (carrier?.wide) pose.carried = { wide: carrier.wide };
    for (const o of this.overrides) if (t >= o.t0 && t <= o.t1) o.fn(pose, t);
    const near = c.rest?.on ?? this.beds.find((b) => t < b.t0)?.on ?? [...this.beds].reverse().find((b) => t > b.out)?.on;
    if (near) pose.bed = near;
    if (this.covers.length) this.spread(pose, t);
    if (this.held.length) pose.held = this.held;
    const back = this.behind?.(t); if (back) pose.nearer = (pose.nearer ?? 0) - back;
    if (this.look.carry?.length) { this.wears().after(pose, t, (s) => !this.hands[s].some((h) => t > h.t && t < h.end + h.out)); pose.gear = this.wears().states(t); }
    return pose;
  }

  /** Lays the blanket over the finished pose. */
  private spread(pose: Pose, t: number): void {
    const { edge, moving, color } = this.coverAt(t);
    // The blanket stays on the bed, also before somebody comes and after they have left.
    const on = pose.bed;
    const sits = !on && this.seats.some((s) => t > s.t0 + 10 && t < s.t1 - 12);
    if (!on && !sits) return;
    const w = on ? pose.rest?.w ?? 0 : 1;
    const sheet = on ? bedSheet(this.build, on, this.sheetFor(t, w)) : lapSheet(pose, { edge, moving, seed: this.seed, color: color ?? '#5b7fb8' });
    // Arms lie on the blanket. Once it reaches the shoulders they are under it, except a hand that holds or shows something.
    const shoulders = edge > this.build.shoulder - 0.02 && w > 0.5;
    const arm = (s: Side): boolean | 'fist' => {
      const h = [...this.hands[s]].reverse().find((q) => t > q.t + q.in * 0.4 && t < q.end + q.out * 0.6);
      return !h ? true : h.holds ? 'fist' : false;
    };
    pose.blanket = { color: color ?? on?.color ?? '#5b7fb8', edge, hides: w > 0.9 && edge > this.build.torso + this.build.head * 1.72, under: { L: shoulders && arm('L'), R: shoulders && arm('R') }, sheet };
  }
  /** The head on the pillow: the face to the viewer, or as far toward what it looks at as a neck allows. */
  private lyingHead(t: number, on: Pick<Lying, 'face' | 'axis'>, c: ReturnType<Actor['computeCore']>): { head: { F: Vec3; U: Vec3 }; x: number; y: number } {
    const home = squared(on.face, on.axis).F;
    let [face, eyes] = [home, home];
    for (const l of this.looks) {
      if (t < l.t) break;
      let d = home;
      if (l.target) {
        const q = sub(this.aim(l.target, t, l.aboard), c.headBase);
        const n = Math.max(1e-6, Math.hypot(...q));
        d = within(home, mul(q, 1 / n), 1);
      }
      eyes = lerp3(eyes, d, ramp(t, l.t, l.t + 2, 'out'));
      face = lerp3(face, lerp3(home, d, 0.5), ramp(t, l.t + 2, l.t + 10));
    }
    const head = squared(face, on.axis);
    return { head, x: clamp(dot(eyes, sideOfHead(head)) / 0.5, -1, 1), y: clamp(-dot(eyes, head.U) / 0.5, -1, 1) };
  }

  /** Value of a channel at a frame, including pulses. */
  channel(ch: Channel, t: number): number {
    let v = this.keyed(ch, t);
    for (const p of this.pulses) {
      if (p.ch !== ch || t <= p.t || t >= p.t + p.in + p.hold + p.out) continue;
      v += p.v * ramp(t, p.t, p.t + p.in, p.ease) * (1 - ramp(t, p.t + p.in + p.hold, p.t + p.in + p.hold + p.out));
    }
    return this.alive ? v + (this.ownLife(t)[ch] ?? 0) : v;
  }
  /** From now on the body lives between its acts (life.ts). `together()` asks for it when all is planned. */
  lives(o: { matters: Matter[]; near: { who: unknown; at: (f: number) => Vec3 }[]; until: number } = { matters: [], near: [], until: 0 }): this {
    const own = [...this.looks]; const me = { seed: this.lifeSeed(), here: (f: number) => ({ at: this.core(f).headBase, yaw: this.core(f).torsoYaw }), talks: (f: number) => this.lines.some((q) => f > q.t0 - 10 && f < q.t1 + 6) || this.stays.some(([a, b]) => f > a && f < b) };
    const matters = o.matters.filter((m) => m.who !== this), near = o.near.filter((n) => n.who !== this);
    const until = Math.min(o.until, (own[0]?.t ?? Infinity) - 14);
    if (until > 20) for (const l of smallLooks(me, matters, near, until)) this.looks.push({ t: l.t, target: l.at, share: 0.62 });
    // Who looks at one still place for long glances up from it now and then, and goes back to it.
    own.forEach((l, i) => { const end = Math.min(o.until, (own[i + 1]?.t ?? Infinity) - 34); if (Array.isArray(l.target) && end - Math.max(0, l.t) > 70) for (const q of smallLooks(me, matters, near, end, Math.max(0, l.t), true)) this.looks.push(q.at ? { t: q.t, target: q.at, share: 0.75 } : { ...l, t: q.t }); });
    this.looks.sort((a, b) => a.t - b.t);
    this.alive = true;
    return this.touch();
  }
  /** Who has no seed of their own is told apart by where they began. */
  private lifeSeed(): number { return this.seed === 1 ? 1 + (Math.abs(this.pathX[0].v * 7.71 + this.pathZ[0].v * 3.37) % 9) : this.seed; }
  private ownLife(t: number): Extra {
    let l = this.life;
    if (!l || l.edits !== this.edits) this.life = l = { edits: this.edits, plan: this.lifePlan(), of: new Map() };
    let e = l.of.get(t);
    if (!e) { if (l.of.size > 400) l.of.clear(); l.of.set(t, (e = personLife(l.plan, t))); }
    return e;
  }
  private lifePlan(): Plan {
    const busy: Plan['busy'] = [], ends: Plan['ends'] = []; const put = (from: number, to: number, much: number) => { if (from > -1e5 && much > 0) busy.push({ from, to, much }); };
    const body = new Set<Channel>(['yaw', 'lean', 'sway', 'twist', 'crouch', 'lift', 'shiftF', 'shiftR', 'squash', 'tiptoe']); const share = (v: number) => clamp((Math.abs(v) - 0.03) / 0.12, 0, 0.9);
    for (const p of this.pulses) if (body.has(p.ch)) { const much = Math.round(share(p.v) * 5) / 5; put(p.t, p.t + p.in, much); put(p.t + p.in + p.hold, p.t + p.in + p.hold + p.out, much); }
    const goes = this.strides.map((q) => [q.t0, q.t0 + q.steps * q.F] as const);
    for (const [ch, list] of Object.entries(this.keys)) if (body.has(ch as Channel)) for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]]; const d = b.v - a.v; if (Math.abs(d) < 0.02 || a.t < -1e5) continue; put(a.t, b.t, Math.round(share(d) * 5) / 5);
      if (ch === 'yaw' && Math.abs(d) > 0.3 && !goes.some(([p, q]) => b.t > p - 1 && b.t < q + 1)) ends.push({ t: b.t, speed: 0, turn: d });
    }
    for (const q of this.strides) { const end = q.t0 + q.steps * q.F; put(q.t0, end, 1); if (!goes.some(([p]) => p > q.t0 && p < end + 4)) ends.push({ t: end - 2, speed: q.S / q.F, turn: 0, ran: end - q.t0 }); }
    for (const s of ['L', 'R'] as const) {
      for (const e of this.feet[s]) put(e.lift, e.land, 0.9);
      for (const h of this.hands[s]) { put(h.t, h.t + h.in, 0.6); put(h.t + h.in, h.end, Array.isArray(h.target) ? 0.35 : typeof h.target === 'function' ? 0.3 : 0); if (Number.isFinite(h.end)) { put(h.end, h.end + h.out, 0.4); ends.push({ t: h.end + h.out - 2, speed: 0, turn: 0, hand: s }); } }
    }
    for (const p of this.performances) put(p.from, p.until + p.out, 1);
    for (const l of this.leaps) put(l.t0, l.t1, 1);
    for (const c of this.carriers) put(Math.max(c.from, -1e4), c.until, 1);
    // Whoever writes a finished pose by hand has the last word.
    for (const o of this.overrides) if (Number.isFinite(o.t0) && o.t0 > -1e5) put(o.t0, o.t1, 1);
    const feels = (e: Expression): Feeling => { const x = EXPRESSIONS[e] ?? EXPRESSIONS.neutral; return x.tilt < -0.5 && DROOP[x.mouth] ? 'sad' : ['wide', 'staring', 'angry'].includes(x.eyes) || x.mouth === 'grit' ? 'tense' : GLAD.includes(x.mouth) ? 'glad' : 'calm'; };
    return {
      seed: this.lifeSeed(), energy: this.trait('energy'), child: this.build.hip + this.build.torso < 0.93, busy: joined(busy), ends, holds: this.stays,
      sits: this.seats.map((q): [number, number] => [q.t0, q.t1]), lies: [...this.beds, ...this.flats].map((b): [number, number] => [b.t0, b.out + b.back]),
      moods: [{ t: -1e6, is: feels(this.trait('restFace')) }, ...this.faces.map((q) => ({ t: q.t, is: feels(q.e) }))],
    };
  }

  // ---------------------------------------------------------------- internals

  note(kind: string, t: number, until: number): void {
    this.log.push({ t, kind, until });
  }
  /** How far a hand misses the world point it was sent to, or null when it has none. */
  handMiss(t: number, side: Side): number | null {
    for (let i = this.hands[side].length - 1; i >= 0; i--) {
      const h = this.hands[side][i];
      if (t <= h.t) continue;
      // Still travelling, or already released: nothing to measure.
      if (t < h.t + h.in || t > h.end || !Array.isArray(h.target)) return null;
      return dist(this.mine(this.handPoint(t, side), t), h.target);
    }
    return null;
  }

  private worn?: Gear;
  /** Counts every change of the plan. */
  edits = 0;
  /** What hangs on this one, from `carry` in the design. */
  wears(): Gear { return (this.worn ??= new Gear(this)); }
  /** Something that belongs to this actor was changed from outside. */
  changed(): this { return this.touch(); }
  private touch(): this {
    this.edits++;
    if (this.born <= POSES.cast) POSES.plans++;
    this.coreCache.clear();
    for (const s of this.seats) s.solid = undefined;
    return this;
  }
  private keyed(ch: Channel, t: number): number {
    const list = this.keys[ch];
    if (!list) return this.base(ch);
    let i = 0;
    while (i < list.length - 1 && list[i + 1].t <= t) i++;
    if (i === list.length - 1) return list[i].v;
    const a = list[i];
    const b = list[i + 1];
    return a.t < -1e5 ? lerp(a.v, b.v, t >= b.t ? 1 : 0) : lerp(a.v, b.v, EASE[b.ease](clamp((t - a.t) / (b.t - a.t), 0, 1)));
  }
  protected toeOut(yaw: number, s: Side): number {
    return yaw + (s === 'R' ? -0.35 : 0.35);
  }
  protected stancePoint(root: Vec3, yaw: number, s: Side): Vec3 {
    const p = add(root, mul(rightOf(yaw), s === 'R' ? 0.09 : -0.09));
    return [p[0], this.ground(p[0], p[2]), p[2]];
  }
  private lastFoot(s: Side): FootEvent {
    return this.feet[s][this.feet[s].length - 1];
  }

  /** The foot that stands further ahead when a leap begins: it goes first. */
  private lead(t: number): Side { const w = this.strides.filter((s) => s.t0 < t).at(-1); return (w ? w.first * (w.steps % 2 ? 1 : -1) : this.seed % 2 ? 1 : -1) > 0 ? 'R' : 'L'; }
  private foot(t: number, s: Side, air: number): FootPose {
    const list = this.feet[s];
    const L = this.build.foot;
    let i = 0;
    while (i < list.length - 1 && list[i + 1].lift <= t) i++;
    const cur = list[i];
    const next = list[i + 1];
    const place = (heel: Vec3, yaw: number, pitch: number): FootPose => ({
      ankle: [heel[0], heel[1] + 0.022, heel[2]],
      toe: add([heel[0], heel[1] + 0.022, heel[2]], add(mul(forwardOf(yaw), L * Math.cos(pitch)), [0, L * Math.sin(pitch), 0])),
      planted: true,
    });
    /** Heel raised while the toe stays exactly where it was. */
    const heelUp = (e: FootEvent, p: number): Vec3 => { const h = e.slope ?? 0; return add(e.pos, add(mul(forwardOf(e.yaw), L * (Math.cos(h) - Math.cos(p - h))), [0, L * (Math.sin(h) + Math.sin(p - h)), 0])); };
    /** Frames until the whole foot is down. */
    const slapped = (e: FootEvent) => ((e.strike ?? 0.34) > 0 ? Math.min(3, (e.roll ?? 9) * 0.85) : 0);
    /** How far the heel has come up when a foot leaves: less, when it has only just landed. */
    const top = (e: FootEvent, n: FootEvent) => n.heel * 0.85 * clamp((n.lift - e.land - slapped(e)) / (n.roll ?? 5), 0, 1);
    let out: FootPose;
    if (t < cur.land) {
      const prev = list[i - 1] ?? cur;
      const u = clamp((t - cur.lift) / Math.max(1e-6, cur.land - cur.lift), 0, 1);
      const m = u * u * (3 - 2 * u);
      const start = heelUp(prev, top(prev, cur));
      const p = lerp3(start, cur.pos, m);
      // On stairs the foot rises before it moves over the step, and drops only after it has cleared it.
      const rise = cur.pos[1] - prev.pos[1];
      if (Math.abs(rise) > 0.04) p[1] = lerp(start[1], cur.pos[1], rise > 0 ? ramp(u, 0, 0.6) : ramp(u, 0.4, 1));
      p[1] += cur.kick === undefined ? Math.sin(Math.PI * u) * cur.height : footHeight(u, cur.kick, cur.clear!);
      const leap = this.leapAt(t);
      if (leap !== null) {
        const wave = Math.sin(Math.PI * u);
        p[1] = leap + 0.09 * wave;
        const own = this.leaps.find((q) => t > q.t0 && t < q.t1)?.split;
        if (own !== undefined) {
          // The first leg reaches out before the body, the other one trails, and both come together for the landing.
          const go = norm([cur.pos[0] - prev.pos[0], 0, cur.pos[2] - prev.pos[2]]);
          const k = this.lead(cur.lift) === s ? 1 : -1;
          p[0] += go[0] * k * 0.24 * own * wave * this.build.leg / DEFAULT_BUILD.leg;
          p[2] += go[2] * k * 0.24 * own * wave * this.build.leg / DEFAULT_BUILD.leg;
          p[1] += (k > 0 ? 0.13 : 0.07) * wave * (this.build.leg / DEFAULT_BUILD.leg);
        }
      }
      const pitch = lerp((prev.slope ?? 0) - top(prev, cur), (cur.slope ?? 0) + cur.heel * (cur.strike ?? 0.34), ramp(u, 0.1, 0.85));
      out = place(p, prev.yaw + wrapPi(cur.yaw - prev.yaw) * m, pitch);
      out.toe[1] = Math.max(out.toe[1], this.ground(out.toe[0], out.toe[2]) + 0.022);
      out.planted = false;
      out.swing = u;
    } else {
      const slap = cur.land < -1e5 ? 0 : cur.heel * (cur.strike ?? 0.34) * (1 - ramp(t, cur.land, cur.land + slapped(cur)));
      const roll = next ? top(cur, next) * ramp(t, Math.max(cur.land + slapped(cur), next.lift - (next.roll ?? 5)), next.lift, next.roll ? 'fall' : 'in') : 0;
      const toes = this.keys.tiptoe || this.pulses.some((q) => q.ch === 'tiptoe') ? Math.max(0, this.channel('tiptoe', t)) : 0;
      out = roll + toes > 0.001 ? place(heelUp(cur, roll + toes), cur.yaw, (cur.slope ?? 0) - roll - toes) : place(cur.pos, cur.yaw, (cur.slope ?? 0) + slap);
    }
    out.floor = this.ground(out.ankle[0], out.ankle[2]);
    const rest = this.restAt(t);
    if (rest && rest.p > 0.4) {
      Object.assign(out, footOnBed(rest.on, s, out, rest.p, L));
      out.planted = rest.p >= 1;
    }
    if (air > 0) {
      out.ankle = add(out.ankle, [0, air, 0]);
      out.toe = add(out.toe, [0, air - Math.min(0.05, air * 0.3), 0]);
      out.planted = false;
    }
    return this.carrierAt(t)?.foot(t, s, out) ?? out;
  }

  protected core(t: number): Core {
    const k = Math.round(t * 100);
    for (const c of this.carriers) c.settle?.();
    let c = this.coreCache.get(k);
    if (!c) {
      c = this.computeCore(t);
      const own = this.performed(t);
      if (own) c = mixCore(c, own.p.core(t), own.w);
      c = this.carrierAt(t)?.body(t, c) ?? c;
      this.coreCache.set(k, c);
    }
    return c;
  }
  private computeCore(t: number): Core {
    const b = this.build;
    const bed = this.restAt(t);
    const yaw = bed ? bedYaw(bed.on, bed.p) : this.channel('yaw', t);
    const fwd = forwardOf(yaw);
    const right = rightOf(yaw);
    // The middle of somebody who lies is on the bed, not beside it.
    const x = bed ? lerp(monotone(this.pathX, t), bed.on.hips[0], settled(bed.p)) : monotone(this.pathX, t);
    const z = bed ? lerp(monotone(this.pathZ, t), bed.on.hips[2], settled(bed.p)) : monotone(this.pathZ, t);
    const fl = this.foot(t, 'L', 0);
    const fr = this.foot(t, 'R', 0);
    const gy = this.leapAt(t) ?? (bed ? this.level(x, z) : lerp(this.level(x, z), (fl.ankle[1] + fr.ankle[1]) / 2 - 0.022, 0.15));
    const root: Vec3 = [x, gy, z];
    const go = bed ? undefined : this.goingAt(t);
    const own = 1 - (go?.w ?? 0);
    const lean = this.channel('lean', t) + (go?.lean ?? 0);
    const sway = this.channel('sway', t) + (go?.sway ?? 0);
    const crouch = this.channel('crouch', t);
    const air = this.channel('lift', t);
    // Lowest at the widest stride, highest as the legs pass.
    const spread = Math.hypot(fl.ankle[0] - fr.ankle[0], fl.ankle[2] - fr.ankle[2]);
    const drop = 0.17 * Math.max(0, spread - 0.18) ** 1.5;
    // Shift weight toward the foot that carries it.
    const lat = (f: FootPose) => dot(sub(f.ankle, root), right);
    // Softly: it goes over while the other foot is on its way, and is back in the middle when that one lands.
    const alone = (f: FootPose) => (f.swing === undefined ? 0 : ramp(f.swing, 0, 0.3) * (1 - ramp(f.swing, 0.75, 1)));
    const load = own * 0.35 * (lat(fl) * alone(fr) * (1 - alone(fl)) + lat(fr) * alone(fl) * (1 - alone(fr)));
    const toes = this.keys.tiptoe || this.pulses.some((q) => q.ch === 'tiptoe') ? this.channel('tiptoe', t) : 0;
    const breathe = Math.sin(t * 0.075 + this.seed * 1.7) * 0.004;
    let hips = add(
      add(root, [0, b.hip - crouch - drop * own + (go?.up ?? 0) + air + (toes > 0 ? b.foot * Math.sin(toes) * 0.85 : 0), 0]),
      add(mul(fwd, this.channel('shiftF', t) - 0.2 * Math.max(0, lean) * (1 - 0.35 * lean) + (go?.forward ?? 0)), mul(right, this.channel('shiftR', t) + load + (go?.right ?? 0))),
    );
    const seat = bed ? null : this.seatAt(t);
    if (seat) {
      hips = add(hips, mul(seat.n, seat.slide * seat.w));
      // Whatever the body does up there, it does not sink into the seat.
      hips = add(hips, [0, seat.step * hipsOut(seat, hips, hipAbove(this.legR, b, lean, sway)), 0]);
    }
    const squash = this.channel('squash', t) + breathe + (go?.squash ?? 0);
    let axis = this.axis(lean, sway, fwd, right);
    // Shoulders turn against the hips while walking.
    const relL = dot(sub(fl.ankle, root), fwd);
    const relR = dot(sub(fr.ankle, root), fwd);
    let torsoYaw = yaw + this.channel('twist', t) + clamp(relL - relR, -0.7, 0.7) * 0.16 * own + (go?.chest ?? 0);
    let headAxis = this.axis(lean * 0.55, sway * 0.6, fwd, right);
    let front = forwardOf(torsoYaw);
    let side = go ? norm(add(rightOf(torsoYaw), [0, -go.tilt, 0])) : rightOf(torsoYaw);
    let rest: { w: number; on: Lying } | null = null;
    if (bed) {
      const { on, p } = bed;
      const w = settled(p);
      const s = sitting(p);
      rest = { w, on };
      const stands = add([monotone(this.pathX, t), 0, monotone(this.pathZ, t)], [0, hips[1], 0]);
      hips = lerp3(lerp3(stands, on.edge, s), on.hips, w);
      if (on.top - gy > 0.1) hips = add(hips, [0, hipsOut(edgeOf(on), hips, hipAbove(this.legR, b)), 0]);
      // Bends forward to sit down, then leans back.
      const bow = this.axis(lean + 0.34 * Math.sin(Math.PI * s) + 0.1 * s, sway, fwd, right);
      axis = norm(lerp3(bow, on.back, w));
      headAxis = norm(lerp3(headAxis, on.axis, w));
      torsoYaw = yaw + this.channel('twist', t) + on.roll * w;
      front = lerp3(front, tip(axis, forwardOf(torsoYaw)), w);
      side = lerp3(side, tip(axis, rightOf(torsoYaw)), w);
    }
    const torsoTop = add(hips, mul(axis, b.torso * squash));
    const headBase = add(torsoTop, rest ? lerp3(mul(headAxis, b.head * 0.84), rest.on.neck, rest.w) : mul(headAxis, b.head * 0.84));
    if (go) headBase[1] += go.late;
    return { root, yaw, front, side, rest, hips, torsoTop, torsoYaw, squash, lean, sway, axis, air, relL, relR, headBase, going: go };
  }
  /** What the walks of this moment do to the body. Two that follow each other overlap for a few frames. */
  private goingAt(t: number): Going | undefined {
    let sum: Going | undefined;
    for (const s of this.strides) {
      const g = going(s, t);
      if (g) sum = sum ? (Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v + sum![k as keyof Going]])) as unknown as Going) : g;
    }
    if (!sum) return sum;
    if (!this.flat) {
      // Uphill they lean into it, downhill they lean back and take the weight on bent knees.
      const f = mul(forwardOf(this.channel('yaw', t)), 0.35);
      const [x, z] = [monotone(this.pathX, t), monotone(this.pathZ, t)];
      const rise = clamp((this.level(x + f[0], z + f[2]) - this.level(x - f[0], z - f[2])) / 0.7, -0.6, 0.6);
      if (Math.abs(rise) > 0.02) sum = { ...sum, lean: sum.lean + rise * (rise > 0 ? 0.42 : 0.3) * sum.w, up: sum.up - Math.abs(rise) * 0.06 * sum.w };
    }
    // With something in both hands the shoulders keep still.
    const full = (s: Side) => this.hands[s].reduce((n, h) => Math.max(n, t > h.t ? ramp(t, h.t, h.t + h.in) * (Number.isFinite(h.end) ? 1 - ramp(t, h.end, h.end + h.out) : 1) : 0), 0);
    const still = 1 - 0.6 * Math.min(full('L'), full('R'));
    return still === 1 ? sum : { ...sum, chest: sum.chest * still, tilt: sum.tilt * still };
  }
  /** Ground height under the body, smoothed so stairs do not make it jump. */
  protected level(x: number, z: number): number {
    if (this.flat) return 0;
    const here = this.ground(x, z);
    let sum = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const h = this.ground(x + i * 0.11, z + j * 0.11);
      // Beside the edge of a platform the body stays up there.
      sum += Math.abs(h - here) > 0.34 ? here : h;
    }
    return sum / 25;
  }
  private axis(lean: number, sway: number, fwd: Vec3, right: Vec3): Vec3 {
    const cl = Math.cos(lean);
    return add(add(mul(fwd, Math.sin(lean)), mul(right, Math.sin(sway) * cl)), [0, cl * Math.cos(sway), 0]);
  }
  protected shoulder(t: number, s: Side): Vec3 {
    const c = this.core(t);
    return add(add(c.hips, mul(c.axis, this.build.shoulder * c.squash)), mul(c.side, (s === 'R' ? 1 : -1) * this.build.chest * 0.92));
  }
  /** A place measured from the hips along the body: right, up and forward, in metres. */
  bodyPoint(t: number, right: number, up: number, forward: number): Vec3 {
    const c = this.core(t);
    return add(add(c.hips, mul(c.axis, up)), add(mul(c.side, right), mul(c.front, forward)));
  }
  protected resolve(target: Target, t: number): Vec3 {
    if (typeof target === 'function') return target(t);
    return Array.isArray(target) ? target : this.bodyPoint(t, target.right, target.up, target.forward);
  }

  private handAt(t: number, s: Side, measured = true): Vec3 {
    const b = this.build;
    const c = this.core(t);
    let [amount, swings, bends, laid, wide] = [0, 0, 0, 0, 0];
    const hung = this.strides.length > 0 && !!this.look.carry?.length && holstersOf(this.look, this.build).some((h) => !['back', 'low back', 'boot'].includes(h.place) && h.at[0] * (s === 'L' ? 1 : -1) > 0.06);
    for (const q of this.strides) {
      const a = armOf(q, t, s === 'R' ? 1 : -1);
      if (!a || !q.arms) continue;
      // The arm beside a sword or a holster swings little, before it, and does not run into it.
      const near = hung && !q.g.back;
      amount += a.w; swings += a.w * (near ? 0.6 + 0.3 * a.swing : a.swing); bends += a.w * (near ? 0.35 + 0.3 * a.bend : a.bend); laid += a.w * (q.g.back ?? 0); wide += a.w * (q.g.out ?? 0);
    }
    const still = Math.max(0, 1 - amount);
    const swing = this.channel(s === 'L' ? 'swingL' : 'swingR', t) + swings + c.lean * 0.15 - laid;
    const [own, usual] = [this.channel(s === 'L' ? 'bendL' : 'bendR', t), CHANNELS.bendL];
    const bend = Math.max(amount ? 0.03 : 0.05, amount ? usual * still + bends + own - usual : own);
    const out = this.channel(s === 'L' ? 'outL' : 'outR', t) + wide;
    const f = forwardOf(c.torsoYaw);
    const r = mul(rightOf(c.torsoYaw), s === 'R' ? 1 : -1);
    const seg = (a: number): Vec3 => add(add(mul(f, Math.sin(a) * Math.cos(out)), mul(r, Math.sin(out))), [0, -Math.cos(a) * Math.cos(out), 0]);
    let p = add(this.shoulder(t, s), add(mul(seg(swing), b.arm), mul(seg(swing + bend), b.arm)));
    const rest = this.trait('restHands')[s];
    // Resting hands let go to swing while walking.
    if (rest) p = lerp3(this.resolve(rest, t), p, clamp(amount * 1.5, 0, 1));
    // A hanging hand stops at the floor when the body is low.
    p[1] = Math.max(p[1], Math.min(c.hips[1], this.level(p[0], p[2]) + 0.035));
    // Beside somebody who sits it lies on the seat.
    const seat = c.rest ? null : this.seatAt(t);
    if (seat && measured) {
      // How far it has to rise at the end is known from the beginning, so it comes up evenly and does not catch the edge on the way.
      const s0 = this.seats.find((q) => q.solid?.edge === seat.edge && q.solid.top === seat.top)!;
      // Between neighbours the hands lie on the own thighs.
      const over = s0.close ? 2 * this.legR + 0.035 : 0.04;
      const lift = ((s0.solid!.lift ??= {})[s] ??= hipsOut(seat, this.handAt(s0.calm ?? Math.min(s0.t0 + s0.down + 12, Math.max(s0.t0 + s0.down, s0.t1 - s0.up - 1)), s, false), over));
      p[1] = Math.max(p[1] + seat.w * lift, lerp(p[1], seat.top + over, seat.w));
    }
    if (!measured) return p;
    if (c.rest) {
      // The hand on the side of the viewer lies on the belly, the other one beside the body.
      const near = (s === 'R') === dot(c.side, c.rest.on.V) > 0;
      const k = s === 'R' ? 1 : -1;
      // On the blanket, when there is one.
      const over = this.covers.length && this.coverAt(t).edge > 0.2 ? 0.055 : 0;
      const lies = near ? this.bodyPoint(t, 0.05 * k, 0.17, thick(b) + 0.06 + over) : this.bodyPoint(t, 0.24 * k, 0.03, 0);
      if (!near) lies[1] = c.rest.on.top + 0.05;
      p = lerp3(p, lies, c.rest.w);
    }
    p = this.carrierAt(t)?.hand(t, s, p) ?? p;
    for (const h of this.hands[s]) {
      if (t <= h.t) continue;
      const w = ramp(t, h.t, h.t + h.in, h.ease);
      const gone = Number.isFinite(h.end) ? ramp(t, h.end, h.end + h.out) : 0;
      if (gone >= 1) continue;
      const q = lerp3(p, this.resolve(h.target, t), w * (1 - gone));
      const travel = Math.sin(Math.PI * clamp(w, 0, 1));
      // Keep a moving hand in front of the body instead of passing through it.
      p = add(q, add([0, h.arc * travel, 0], mul(c.front, 0.05 * travel)));
    }
    return p;
  }
  nearSide(target: Vec3, t: number): Side {
    const c = this.core(t);
    return dot(sub(target, c.root), rightOf(c.yaw)) >= -0.001 ? 'R' : 'L';
  }
  /** Metres that a hand lacks to a point when the body leans this far. */
  lacks(target: Vec3, t: number, s: Side, lean: number): number {
    const c = this.core(t);
    const [fwd, right] = [forwardOf(c.yaw), rightOf(c.yaw)];
    const hips = add(c.hips, mul(fwd, -0.2 * lean * (1 - 0.35 * lean)));
    return Math.max(0, dist(add(add(hips, mul(this.axis(lean, 0, fwd, right), this.build.shoulder)), mul(right, (s === 'R' ? 1 : -1) * this.build.chest * 0.92)), target) - this.build.arm * (1.96 + STRETCH));
  }
  /** The smallest bow with which a hand gets to a point: first the arm is stretched, then the back bends. Nobody bows deeper than `most`. `miss` is what is still missing. */
  bowTo(target: Vec3, t: number, s: Side, most: number): { lean: number; miss: number } {
    for (let lean = 0; lean <= most; lean += 0.05) if (this.lacks(target, t, s, lean) < 0.004) return { lean, miss: 0 };
    return { lean: most, miss: this.lacks(target, t, s, most) };
  }
  /** Smallest lean and crouch that let the hand touch the target. */
  reachFor(target: Vec3, t: number, s: Side, aside = 0, knees = true): { lean: number; crouch: number; /** Metres that are still missing. */ miss: number } {
    const b = this.build;
    const c = this.core(t);
    const fwd = forwardOf(c.yaw);
    const right = rightOf(c.yaw);
    // Two hands on a box: each needs to reach only its own side of it.
    if (aside) target = add(target, mul(right, aside));
    let best = { lean: 0, crouch: 0, miss: Infinity };
    let bestCost = Infinity;
    for (let lean = 0; lean <= 1.25; lean += 0.05) {
      for (let crouch = 0; crouch <= (knees ? Math.min(0.4, b.leg * 1.16) : 0); crouch += 0.02) {
        const hips = add(knees ? add(c.root, [0, b.hip - crouch, 0]) : c.hips, mul(fwd, -0.2 * lean * (1 - 0.35 * lean)));
        const sh = add(add(hips, mul(this.axis(lean, 0, fwd, right), b.shoulder)), mul(right, (s === 'R' ? 1 : -1) * b.chest * 0.92));
        const miss = Math.max(0, dist(sh, target) - b.arm * 1.96);
        const cost = miss * 100 + lean * 0.5 + crouch * 1.3;
        if (cost < bestCost) {
          bestCost = cost;
          best = { lean, crouch, miss };
        }
      }
    }
    return best;
  }

  private lookAngles(t: number, c: ReturnType<Actor['computeCore']>) {
    // The shoulders turn with every step, the face does not.
    const ahead = -0.85 * (c.going?.chest ?? 0);
    let hy = ahead;
    let hp = 0;
    let ey = ahead;
    let ep = 0;
    for (const l of this.looks) {
      if (t < l.t) break;
      let yaw = ahead;
      let pitch = 0;
      if (l.target) {
        const d = sub(this.aim(l.target, t, l.aboard), c.headBase);
        yaw = wrapPi(Math.atan2(d[0], d[2]) - c.torsoYaw);
        // Right behind them there is no nearer side: the head comes back to the middle instead of flying from one shoulder to the other.
        if (l.soft) yaw *= 1 - ramp(Math.abs(yaw), 2.6, 3.1);
        pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2]));
        if (l.share) { yaw = lerp(ahead, yaw, l.share); pitch *= l.share; }
      }
      const e = ramp(t, l.t, l.t + 2, 'out');
      const h = ramp(t, l.t + 2, l.t + 10);
      ey = lerp(ey, clamp(yaw, -1.5, 1.5), e);
      ep = lerp(ep, clamp(pitch, -0.9, 0.9), e);
      hy = lerp(hy, clamp(yaw, -1.2, 1.2) * 0.82, h);
      hp = lerp(hp, clamp(pitch, -0.6, 0.7) * 0.6, h);
    }
    return { headYaw: hy, headPitch: hp, eyeX: clamp((ey - hy) / 0.55, -1, 1), eyeY: clamp((ep - hp) / 0.5, -1, 1) };
  }
  private faceIndex(t: number): number {
    let i = -1;
    while (i < this.faces.length - 1 && this.faces[i + 1].t <= t) i++;
    return i;
  }
  private expression(t: number): Expression {
    const i = this.faceIndex(t);
    if (i >= 0) return this.faces[i].e;
    const rest = this.trait('restFace');
    if (!EXPRESSIONS[rest]) throw unknown(`${this.constructor.name}.restFace`, rest, Object.keys(EXPRESSIONS), 'defineExpression');
    return rest;
  }
  private blink(t: number): boolean {
    // Eyes torn open in shock stay open for a while. A blink in that moment reads as calm, or even as a smile.
    const i = this.faceIndex(t);
    if (i >= 0 && ['wide', 'staring'].includes(EXPRESSIONS[this.faces[i].e].eyes) && t < this.faces[i].t + 45) return false;
    for (const l of this.looks) if (t >= l.t && t < l.t + 2) return true;
    const period = 83 + ((this.seed * 17) % 31);
    return (t + this.seed * 37) % period < 3;
  }
}

/** From one body to another: points and numbers between, directions kept at length 1. */
function mixCore(a: Core, b: Partial<Core>, w: number): Core {
  if (w >= 1) return { ...a, ...b, rest: null, air: 0, going: undefined };
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const u = a[k as keyof Core];
    if (typeof v === 'number') out[k] = /yaw/i.test(k) ? (u as number) + wrapPi(v - (u as number)) * w : lerp(u as number, v, w);
    else if (Array.isArray(v)) out[k] = ['axis', 'front', 'side'].includes(k) ? norm(lerp3(u as Vec3, v as Vec3, w)) : lerp3(u as Vec3, v as Vec3, w);
  }
  return out as unknown as Core;
}

export const actor = (o?: ActorOptions): Actor => new Actor(o);
