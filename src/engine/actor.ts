/**
 * Actor: write a performance as a list of commands, then read a full 3D pose
 * for any frame with `pose(frame)`.
 *
 * Rules that keep movement believable:
 *  - Footsteps are planned first. A planted foot never moves; the body travels over it.
 *  - `pose()` is a pure function of the frame number, so Remotion can render frames in any order.
 *  - Eyes move first, the head follows, then the body.
 */
import { drawIt, Gear, holdIt, putBack, type DrawOptions, type Hold } from './carry/gear.ts';
import type { GearState } from './carry/places.ts';
import type { StarThrow } from './carry/throws.ts';
import { backInto, type Ride } from './aboard.ts';
import type { Smoke } from './Smoke.tsx';
import { custom, customNames, nearest } from './custom.ts';
import { DEFAULT_BUILD, designOf, mergeDesign, type DesignChanges } from './design.ts';
import type { Look } from './draw.ts';
import { easeMood, lipsAt, MOODS, moodName, mouthTrack, speech, type TrackOptions, type MouthMood, type MouthShape, type Speech, type TalkLevel } from './mouth.ts';
import {
  add, clamp, dist, dot, flight, forwardOf, lerp, lerp3, monotone, mul, norm, ramp, rightOf, sub, twoBone, wrapPi, EASE,
  type EaseName, type Vec3,
} from './math.ts';

import {
  bedSheet, bedYaw, COVERS, floorBerth, footOnBed, headAngles, headFrame, lapSheet, lying, mixHeads, settled, sideOfHead, sitting, squared, thick, tip, turned, within,
  type Berth, type Blanket, type Cover, type LieOptions, type Lying,
} from './rest.ts';
import { edgeOf, footRound, heelRoom, hipAbove, hipsOut, legRadius, seatedFoot, seatedLeg, slideFor, type Block, type SeatFront } from './seat.ts';
import type { Held } from './held/held.ts';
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

export interface FootPose { ankle: Vec3; toe: Vec3; planted: boolean; /** Height of the ground below. */ floor?: number; /** The floor of a thing that leans, for somebody it carries: a point of it, and which way it looks. */ plane?: { at: Vec3; up: Vec3 } }
export interface LimbPose { a: Vec3; mid: Vec3; end: Vec3 }
export interface Pose {
  frame: number; build: Build; root: Vec3; yaw: number; hips: Vec3; torsoTop: Vec3; torsoYaw: number; squash: number;
  headCenter: Vec3; headYaw: number; headPitch: number; headRoll: number; headPop: number; hairLag: number;
  armL: LimbPose; armR: LimbPose; legL: LimbPose; legR: LimbPose; footL: FootPose; footR: FootPose;
  face: { /** One quiet tear on each cheek, 0..1. */ weep?: number; /** The moustache: 0 tips up, 0.5 level, 1 hanging. */ droop?: number; eyes: Eyes; mouth: Mouth; brow: number; browTilt: number; gazeX: number; gazeY: number; mouthOpen: number; /** True while a line is being spoken. */ talking?: boolean; /** Shape of the mouth while speaking, and the mood it keeps. */ lips?: MouthShape; lipMood?: MouthMood; blink: boolean; sweat: number; tears?: number };
  /** The head is tipped over, because its owner lies on the back. */
  tipped?: boolean;
  /** The whole body is tipped over: somebody flies, rolls or falls. */
  tumbling?: boolean;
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

export interface Give { start: number; take: number; end: number; from: Side; side: Side }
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
export interface Core { root: Vec3; yaw: number; front: Vec3; side: Vec3; rest: { w: number; on: Lying } | null; hips: Vec3; torsoTop: Vec3; torsoYaw: number; squash: number; lean: number; sway: number; axis: Vec3; air: number; relL: number; relR: number; headBase: Vec3 }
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

export type WalkStyle = 'walk' | 'sneak' | 'run' | 'tired' | 'strut' | (string & {});
export interface Gait {
  /** Step length in metres, and frames for each step. */
  step: number; frames: number;
  /** How high the feet lift, forward lean, how low the body sinks, and arm swing (1 is normal). */
  lift: number; lean: number; crouch: number; arms: number;
  /** Distance of each foot from the middle line, and frames off the ground between steps. */
  width: number; air: number;
  /** Body rock from side to side, extra hop, and head bob on every step. */
  sway?: number; bounce?: number; nod?: number;
  /** Arms laid back behind the body, or held out to the sides for balance, in radians. */
  back?: number; out?: number;
}
export const GAITS: Record<string, Gait> = {
  walk: { step: 0.62, frames: 12, lift: 0.075, lean: 0.07, crouch: 0, arms: 1, width: 0.055, air: 0 },
  sneak: { step: 0.44, frames: 17, lift: 0.17, lean: 0.3, crouch: 0.1, arms: 0.25, width: 0.07, air: 0 },
  run: { step: 0.8, frames: 7, lift: 0.2, lean: 0.27, crouch: 0.03, arms: 1.5, width: 0.04, air: 1.6 },
  tired: { step: 0.4, frames: 17, lift: 0.035, lean: 0.24, crouch: 0.05, arms: 0.35, width: 0.08, air: 0 },
  strut: { step: 0.6, frames: 14, lift: 0.11, lean: -0.06, crouch: 0, arms: 1.35, width: 0.03, air: 0 },
};

/** Name your own way of walking. Anything left out is taken from `from` (the normal walk). */
export function defineWalk(name: string, gait: Partial<Gait>, from: WalkStyle = 'walk'): string {
  GAITS[name] = { ...GAITS[from], ...gait };
  return name;
}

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

/** Frame offsets and weights used to smooth the arm swing. */
const PENDULUM: [number, number][] = [[-5, 0.12], [-3.5, 0.2], [-2, 0.24], [-0.5, 0.2], [1, 0.14], [2.5, 0.1]];

interface Key { t: number; v: number; ease: EaseName }
interface Pulse { ch: Channel; t: number; v: number; in: number; hold: number; out: number; ease: EaseName }
interface FootEvent { lift: number; land: number; pos: Vec3; yaw: number; height: number; heel: number }
interface HandMove { t: number; in: number; end: number; out: number; target: Target; ease: EaseName; arc: number; /** It holds the edge of the blanket. */ holds?: boolean }
interface Gaze { t: number; target: Target | null; /** Given in the metres of what carries them, like the goal of a hand. */ aboard?: boolean }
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
  /** What this actor does and when. The scene checker reads it. */
  readonly log: { t: number; kind: string; until: number; /** Of a push: the name of the thing, and where the hands are on it. */ what?: string; at?: (t: number) => Vec3 }[] = [];
  /** Mistakes noticed while directing, in plain words. */
  readonly problems: string[] = [];
  /** The ready role this one was made from, or grew out of: 'ninja'. A fight with levels finds there what such a person can do. */
  readonly role?: string;
  /** Set for crowd members, which the scene checker treats as scenery. */
  background = false;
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
  private armSwing: { t0: number; t1: number; amount: number; back?: number; out?: number }[] = [];
  private ground: (x: number, z: number) => number;
  private berth?: ActorOptions['berth'];
  private seatBelow?: ActorOptions['seat'];
  private beds: { t0: number; t1: number; out: number; back: number; on: Lying }[] = [];
  private flats: { t0: number; t1: number; out: number; back: number; /** Asleep from here to there: then the face looks up. */ sleep?: [number, number] }[] = [];
  private seats: { t0: number; /** Standing again. */ t1: number; height: number; back: number; front?: number; facing?: number; /** Worked out when it is first needed. */ solid?: Block & { slide: number } }[] = [];
  /** Jumps from one height to another: the body flies on its own arc, whatever is below. */
  private leaps: { t0: number; t1: number; y0: number; y1: number; top: number; peak: number }[] = [];
  private carriers: Carrier[] = [];
  private covers: { t: number; in: number; to: number; color?: string }[] = [];
  protected seed: number;
  private flat: boolean;
  private busyUntil = -Infinity;
  private tips: { t0: number; t1: number; side: Side }[] = [];
  private performances: Performance[] = [];
  private coreCache = new Map<number, ReturnType<Actor['computeCore']>>();

  constructor(o: ActorOptions = {}) {
    const design = designOf(new.target);
    // A finished design replaces the look of the class. A list of changes is laid over it.
    const finished = typeof (o.look as { extend?: unknown } | undefined)?.extend === 'function';
    const look = (design && !finished ? mergeDesign(design, o.look, `new ${new.target.name}({ look })`) : o.look) as (Look & { build?: Partial<Build> }) | undefined;
    this.given = o;
    this.build = { ...DEFAULT_BUILD, ...look?.build, ...o.build };
    this.look = look ?? { hair: { style: 'short', color: '#3a2620' }, hat: { style: 'none', color: '#000000' }, outfit: { style: 'plain', color: '#6d7a92' } };
    this.ground = o.ground ?? (() => 0);
    this.flat = !o.ground;
    this.berth = o.berth;
    this.seatBelow = o.seat;
    this.seed = o.seed ?? 1;
    this.style = o.style;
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
  hold(ch: Channel, t: number): this {
    return this.key(ch, t, this.keyed(ch, t));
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
  /** The middle of the body on a frame, without arms, legs and face. */
  middle(t: number): Core { return this.core(t); }
  /** Height of the ground at a place. */
  groundAt(x: number, z: number): number {
    return this.flat ? 0 : this.ground(x, z);
  }
  /** Put a hand on a target. It stays until `releaseHand`, or until another hand move replaces it. */
  hand(side: Side, t: number, target: Target, o: { frames?: number; ease?: EaseName; arc?: number; until?: number; out?: number } = {}): this {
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
   * With somebody as the goal they stop `gap` metres before them, where those are on arrival.
   */
  walkTo(goalOf: Goal, t: number, o: { style?: WalkStyle; turn?: boolean; frames?: number; armSwing?: number; gap?: number } = {}): number {
    const style = o.style ?? this.trait('walkStyle');
    const g = GAITS[style];
    if (!g) throw unknown('walk style', style, Object.keys(GAITS), 'defineWalk');
    const to = isSomebody(goalOf) ? this.upTo(goalOf, t, g, o) : goalOf;
    if (!to) return t;
    const from: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    const goal: Vec3 = [to[0], 0, to[1]];
    const D = dist(from, goal);
    if (D < 0.02) return t;
    if (t < this.busyUntil - 0.5) this.problems.push(`walkTo at frame ${Math.round(t)} starts before the last walk or turn ends at frame ${Math.round(this.busyUntil)}. Start it later.`);
    // Over the edge of a platform nobody walks: they go to it, jump, and walk on.
    const cliff = this.cliff(from, goal, D);
    if (cliff) {
      const at = (d: number): [number, number] => [lerp(from[0], goal[0], d / D), lerp(from[2], goal[2], d / D)];
      const before = Math.max(0, cliff.d - (cliff.up ? 0.3 : 0.13));
      const after = Math.min(D, cliff.d + 0.36);
      const there = before > 0.05 ? this.walkTo(at(before), t, o) : t;
      const down = this.jumpTo(at(after), there);
      return D - after > 0.05 ? this.walkTo(to, down, o) : down;
    }
    const dir = Math.atan2(goal[0] - from[0], goal[2] - from[2]);
    let yaw = this.channel('yaw', t);
    if (o.turn !== false) {
      const delta = wrapPi(dir - yaw);
      if (Math.abs(delta) > 0.02) this.move('yaw', t - 2, t + (g.frames / this.trait('quickness')) * 0.7, yaw + delta);
      yaw += delta;
    }
    // Short legs take shorter steps.
    const strides = Math.max(1, Math.round(D / (g.step * (this.build.leg / DEFAULT_BUILD.leg))));
    const steps = strides + 1;
    const F = o.frames ?? g.frames / this.trait('quickness');
    const at = (d: number) => lerp3(from, goal, d / D);
    // Start with whichever foot is further back.
    const f = forwardOf(dir);
    const behind = (s: Side) => dot(this.lastFoot(s).pos, f);
    let side: Side = behind('L') <= behind('R') ? 'L' : 'R';
    let prev = 0;
    this.pathX.push({ t, v: from[0] });
    this.pathZ.push({ t, v: from[2] });
    for (let k = 1; k <= steps; k++) {
      const last = k === steps;
      const d = Math.min(D, (D * k) / strides);
      const lat = last || k === strides ? 0.09 : g.width;
      const p = add(at(d), mul(rightOf(yaw), side === 'R' ? lat : -lat));
      const t1 = t + k * F;
      const early = g.air && k > 1 ? g.air : 0;
      this.step(side, t1 - F * 0.96 - early, t1 - 0.5, p, last ? this.toeOut(yaw, side) : yaw, g.lift * (last ? 0.6 : 1), last || k === 1 ? 0.6 : 1);
      const body = at((prev + d) / 2);
      this.pathX.push({ t: t1, v: body[0] });
      this.pathZ.push({ t: t1, v: body[2] });
      if (g.air) this.pulse('lift', t1 - F * 0.75, 0.05, F * 0.35, 0, F * 0.4);
      if (g.bounce) this.pulse('lift', t1 - F * 0.7, g.bounce, F * 0.35, 0, F * 0.35);
      if (g.sway) this.pulse('sway', t1 - F * 0.9, side === 'R' ? g.sway : -g.sway, F * 0.5, F * 0.1, F * 0.6);
      if (g.nod) this.pulse('headPitch', t1 - F * 0.5, g.nod, F * 0.4, 0, F * 0.5);
      prev = d;
      side = side === 'L' ? 'R' : 'L';
    }
    const end = t + steps * F;
    // Settle the stance if the closing foot was not the last one to land.
    this.pulse('lean', t - 2, g.lean, 7, end - t - 9, 9);
    if (g.crouch) this.pulse('crouch', t - 2, g.crouch, 9, end - t - 10, 10);
    this.pulse('lean', end - 3, -0.035, 4, 0, 9);
    this.armSwing.push({ t0: t, t1: end, amount: o.armSwing ?? g.arms * this.trait('energy'), back: g.back, out: g.out });
    this.busyUntil = end;
    this.note('walk', t, end);
    return this.touch(), end;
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
    const from: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    const goal: Vec3 = [to[0], 0, to[1]];
    const D = dist(from, goal);
    if (t < this.busyUntil - 0.5) this.problems.push(`jumpTo at frame ${Math.round(t)} starts before the last walk or turn ends at frame ${Math.round(this.busyUntil)}. Start it later.`);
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
    this.pathX.push({ t: t0, v: from[0] }, { t: land, v: goal[0] });
    this.pathZ.push({ t: t0, v: from[2] }, { t: land, v: goal[2] });
    for (const s of ['L', 'R'] as const) this.step(s, t0, land, this.stancePoint(goal, yaw, s), this.toeOut(yaw, s), 0, 0.6);
    const air = land - t0;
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
  private leapAt(t: number): number | null {
    const l = this.leaps.find((q) => t > q.t0 && t < q.t1);
    if (!l) return null;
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

  /** Turn on the spot with real steps. The head leads and the feet follow. Returns the end frame. */
  turnTo(yaw: number, t: number, frames = 10 / this.trait('quickness')): number {
    const now = this.channel('yaw', t);
    const goal = now + wrapPi(yaw - now);
    if (Math.abs(goal - now) < 0.02) return t;
    if (t < this.busyUntil - 0.5) this.problems.push(`turnTo at frame ${Math.round(t)} starts before the last walk or turn ends at frame ${Math.round(this.busyUntil)}. Start it later.`);
    this.busyUntil = t + frames + 1;
    const root: Vec3 = [monotone(this.pathX, t), 0, monotone(this.pathZ, t)];
    this.pulse('headYaw', t - 2, (goal - now) * 0.3, 4, 1, frames * 0.6);
    this.move('yaw', t, t + frames, goal);
    const first: Side = goal > now ? 'L' : 'R';
    const second: Side = first === 'L' ? 'R' : 'L';
    const mid = frames * 0.55;
    this.step(first, t + 1, t + mid, this.stancePoint(root, goal, first), this.toeOut(goal, first), 0.05, 0.3);
    this.step(second, t + mid, t + frames + 1, this.stancePoint(root, goal, second), this.toeOut(goal, second), 0.05, 0.3);
    this.pulse('crouch', t, 0.015, frames / 2, 0, frames / 2);
    return t + frames + 1;
  }

  /** Move one foot by hand: lift at one frame, land at another. */
  step(side: Side, lift: number, land: number, pos: Vec3, yaw = this.channel('yaw', land), height = 0.06, heel = 0.5): this {
    this.feet[side].push({ lift, land, pos: [pos[0], this.ground(pos[0], pos[2]), pos[2]], yaw, height, heel });
    this.feet[side].sort((a, b) => a.land - b.land);
    return this.touch();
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
  lookAt(target: Target | Somebody | null, t: number, o: { aboard?: boolean } = {}): this {
    const tg = isSomebody(target) ? (f: number) => target.headPoint(f) : target;
    this.looks.push({ t, target: tg, aboard: o.aboard });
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
   */
  give(to: Actor, t: number): Give {
    const a = this.rootAt(t);
    const b = to.rootAt(t);
    const gap = dist(a, b);
    if (gap > 1.25) this.problems.push(`give at frame ${Math.round(t)}: the two are ${gap.toFixed(1)} m apart. Bring them within 1.2 m first.`);
    const height = Math.min(this.build.hip + this.build.torso * 0.75, to.build.hip + to.build.torso * 0.9);
    const meet: Vec3 = [(a[0] + b[0]) / 2, height, (a[2] + b[2]) / 2 + 0.06];
    const from = this.nearSide(meet, t);
    const side = to.nearSide(meet, t);
    const take = t + 20;
    this.lookAt(to, t - 2);
    to.lookAt(meet, t + 6);
    this.hand(from, t, meet, { frames: 9, ease: 'back', until: take + 3, out: 11 });
    to.hand(side, t + 11, meet, { frames: 9 });
    to.hand(side, take + 5, { right: side === 'R' ? 0.16 : -0.16, up: to.build.torso * 0.72, forward: 0.3 }, { frames: 11 });
    const lean = clamp((gap - 0.75) * 0.5, 0.03, 0.25);
    this.pulse('lean', t, lean, 9, 12, 10);
    to.pulse('lean', t + 11, lean, 9, 4, 10);
    this.note('give', t, take + 6);
    to.note('take', t + 11, take + 6);
    return { start: t, take, end: take + 16, from, side };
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
   * direction it faces, for somebody who sits on it at an angle. `until`: from then on they stand up. Left out, the place is asked, and else it ends just behind the heels or before the knees.
   */
  sit(t: number, o: { height?: number; back?: number; front?: number; facing?: number; until?: number } = {}): this {
    const { height = 0.45, back = 0.3, front, facing } = o;
    const drop = this.build.hip - height - hipAbove(this.legR, this.build);
    // On a high seat the hips go up first and then back, and off it the other way round.
    const late = drop < 0 ? 5 : 0;
    const h = o.until === undefined ? 1e6 : o.until - t - 12;
    this.seats.push({ t0: t, t1: (o.until ?? Infinity) + 12, height, back, front, facing });
    return this.pulse('crouch', t, drop, 12 - late, h + 2 * late, 12 - late).pulse('shiftF', t + late, -back, 12 - late, h, 12 - late).pulse('lean', t, 0.3, 7, 0, 8);
  }
  private get legR(): number {
    return legRadius(this.look, this.build);
  }
  /** The seat somebody is on, as a solid block in the world, and how far they have come: 0 stands, 1 sits. */
  private seatAt(t: number): (Block & { slide: number; w: number; step: number }) | null {
    const s = this.seats.length && !this.carrierAt(t) ? [...this.seats].reverse().find((q) => t > q.t0 && t < q.t1) : undefined;
    if (!s) return null;
    if (!s.solid) {
      const [f, b, r] = [s.t0 + 12, this.build, this.legR];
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
      s.solid = solid;
    }
    return { ...s.solid, w: ramp(t, s.t0, s.t0 + 12) * (1 - ramp(t, s.t1 - 12, s.t1)), step: ramp(t, s.t0, s.t0 + 6) * (1 - ramp(t, s.t1 - 6, s.t1)) };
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
    const now = this.rootAt(t);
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
    const at = { up: o.up ?? 0.2, forward: o.forward ?? Math.max(0.3, this.build.depth * (this.build.waist / 0.165) + 0.17) };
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

  /** Hug. Stand about half a metre apart and facing each other first. */
  hug(other: Actor, t: number, hold = 40): { close: number; end: number } {
    const gap = dist(this.rootAt(t), other.rootAt(t));
    if (gap > 0.7) this.problems.push(`hug at frame ${Math.round(t)}: the two are ${gap.toFixed(1)} m apart. Walk to within 0.55 m first.`);
    const close = t + 14;
    for (const [me, you, late, hi] of [[this, other, 0, 1], [other, this, 4, 0]] as [Actor, Actor, number, number][]) {
      for (const s of ['L', 'R'] as const) {
        const k = s === 'R' ? 1 : -1;
        // One arm goes over the shoulder and one under the arm, so they do not cross.
        const up = (k > 0 ? 0.42 : 0.24) - hi * 0.03;
        const round = (f: number): Vec3 => {
          const c = you.core(f);
          const back = you.build.depth * (you.build.waist / 0.165) * 0.95 + 0.035;
          return add(add(c.hips, mul(c.axis, up)), add(mul(rightOf(c.torsoYaw), -k * 0.07), mul(forwardOf(c.torsoYaw), -back)));
        };
        me.hand(s, t + late, { right: 0.4 * k, up: 0.42, forward: 0.3 }, { frames: 8, ease: 'out' });
        me.hand(s, t + late + 6, round, { frames: 9, until: t + late + 15 + hold, out: 12 });
      }
      // Heads go to opposite sides.
      me.pulse('sway', t + late, 0.24, 13, hold, 12).pulse('headRoll', t + late, 0.1, 13, hold, 12).pulse('lean', t + late, 0.1, 13, hold, 12);
      me.face('love', t + late + 8, 0.5);
      me.note('hug', t + late, close + hold);
      for (let f = close + 6; f < close + hold - 6; f += 16) me.pulse('sway', f, 0.03, 8, 0, 8);
    }
    return { close, end: close + hold + 16 };
  }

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
      this.step(side, t1 - F * 0.96, t1 - 0.5, add(p, add(lat, mul(f, -0.05 * dir))), yaw, 0.05, 0.4);
      this.pathX.push({ t: t1, v: (prev[0] + p[0]) / 2 });
      this.pathZ.push({ t: t1, v: (prev[2] + p[2]) / 2 });
      prev = p;
      side = side === 'R' ? 'L' : 'R';
    });
    const done = t + spots.length * F;
    this.pathX.push({ t: done + 8, v: end[0] });
    this.pathZ.push({ t: done + 8, v: end[2] });
    this.pulse('lean', t, o.down ? -0.02 : 0.16, 8, done - t - 12, 10);
    this.armSwing.push({ t0: t, t1: done, amount: 0.9 });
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
  /** One arm on a frame, from shoulder to hand, without the face. For things that hold on to a hand while its owner looks at them. */
  arm(t: number, s: Side): LimbPose {
    const b = this.build;
    const c = this.core(t);
    const sh = this.shoulder(t, s);
    const sg = s === 'R' ? 1 : -1;
    const tf = forwardOf(c.torsoYaw);
    const tr = rightOf(c.torsoYaw);
    let pole = add(mul(tr, sg * 0.75), add(mul(tf, -0.6), [0, -0.45, 0]));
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

  /** The full 3D pose at a frame. Pure: the same frame always gives the same pose. */
  pose(t: number): Pose {
    // Who looks at something that needs this same pose asks in a circle: the head waits for the hand, the hand for the head.
    // Fights ask again too, once or twice, and come to an end. Two dozen times the same frame is a circle.
    const before = this.asked.get(t) ?? 0;
    if (before > 24) throw circle(this.constructor.name.replace(/^_/, ''), t);
    this.asked.set(t, before + 1);
    try { return this.poseNow(t); } finally { if (before) this.asked.set(t, before); else this.asked.delete(t); }
  }
  /** Frames whose pose is being worked out right now, and how many times over. */
  private asked = new Map<number, number>();
  private poseNow(t: number): Pose {
    const b = this.build;
    const c = this.core(t);
    const ch = (k: Channel) => this.channel(k, t);
    const fwd = forwardOf(c.yaw);
    const right = rightOf(c.yaw);

    // Loose parts react to acceleration a few frames late.
    let lagF = 0;
    let lagU = 0;
    for (let i = 1; i <= 16; i++) {
      const p0 = this.core(t - i + 1).torsoTop;
      const p1 = this.core(t - i).torsoTop;
      const p2 = this.core(t - i - 1).torsoTop;
      const a = add(sub(p0, p1), sub(p2, p1));
      const w = Math.exp(-0.24 * i) * Math.sin(0.5 * i);
      lagF += dot(a, fwd) * w;
      lagU += a[1] * w;
    }

    const look = this.lookAngles(t, c);
    const headYaw = c.torsoYaw + look.headYaw + ch('headYaw');
    const headPitch = clamp(look.headPitch + ch('headPitch') + c.lean * 0.45 - lagF * 2.2, -0.7, 0.8) + ch('headTilt');
    const up: Vec3 = [0, 1, 0];
    let headCenter = add(c.headBase, add(mul(fwd, Math.sin(headPitch) * b.head * 0.35 - lagF * 0.5), mul(up, -lagU * 0.35)));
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

    const seat = c.rest ? null : this.seatAt(t);
    // The edge of a bed is solid too, until the legs lie on it.
    const on = c.rest?.on;
    const bed = on && on.top - c.root[1] > 0.1 && c.rest!.w < 1 ? edgeOf(on) : null;
    const leg = (s: Side): { limb: LimbPose; foot: FootPose } => {
      let foot = this.foot(t, s, c.air);
      const hip = this.hipJoint(c.hips, c.yaw, s);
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
      return { limb: { a: hip, mid: ik.mid, end: ik.end }, foot };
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
      headCenter, headYaw: head.yaw, headPitch: head.pitch, headRoll: head.roll, headPop: ch('headPop'), hairLag: clamp(lagF * 7, -0.5, 0.5),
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
    if (carrier) pose.carried = { wide: carrier.wide };
    for (const o of this.overrides) if (t >= o.t0 && t <= o.t1) o.fn(pose, t);
    const near = c.rest?.on ?? this.beds.find((b) => t < b.t0)?.on ?? [...this.beds].reverse().find((b) => t > b.out)?.on;
    if (near) pose.bed = near;
    if (this.covers.length) this.spread(pose, t);
    if (this.held.length) pose.held = this.held;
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
    return v;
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
    const heelUp = (e: FootEvent, p: number): Vec3 => add(e.pos, add(mul(forwardOf(e.yaw), L * (1 - Math.cos(p))), [0, L * Math.sin(p), 0]));
    let out: FootPose;
    if (t < cur.land) {
      const prev = list[i - 1] ?? cur;
      const u = clamp((t - cur.lift) / Math.max(1e-6, cur.land - cur.lift), 0, 1);
      const m = u * u * (3 - 2 * u);
      const start = heelUp(prev, cur.heel * 0.85);
      const p = lerp3(start, cur.pos, m);
      // On stairs the foot rises before it moves over the step, and drops only after it has cleared it.
      const rise = cur.pos[1] - prev.pos[1];
      if (Math.abs(rise) > 0.04) p[1] = lerp(start[1], cur.pos[1], rise > 0 ? ramp(u, 0, 0.6) : ramp(u, 0.4, 1));
      p[1] += Math.sin(Math.PI * u) * cur.height;
      const leap = this.leapAt(t);
      if (leap !== null) p[1] = leap + 0.09 * Math.sin(Math.PI * u);
      const pitch = lerp(-cur.heel * 0.85, cur.heel * 0.34, ramp(u, 0.1, 0.85));
      out = place(p, prev.yaw + wrapPi(cur.yaw - prev.yaw) * m, pitch);
      out.toe[1] = Math.max(out.toe[1], this.ground(out.toe[0], out.toe[2]) + 0.022);
      out.planted = false;
    } else {
      const slap = cur.land < -1e5 ? 0 : cur.heel * 0.34 * (1 - ramp(t, cur.land, cur.land + 3));
      const roll = next ? next.heel * 0.85 * ramp(t, next.lift - 5, next.lift, 'in') : 0;
      out = roll > 0.001 ? place(heelUp(cur, roll), cur.yaw, -roll) : place(cur.pos, cur.yaw, slap);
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
    const lean = this.channel('lean', t);
    const sway = this.channel('sway', t);
    const crouch = this.channel('crouch', t);
    const air = this.channel('lift', t);
    // Lowest at the widest stride, highest as the legs pass.
    const spread = Math.hypot(fl.ankle[0] - fr.ankle[0], fl.ankle[2] - fr.ankle[2]);
    const drop = 0.17 * Math.max(0, spread - 0.18) ** 1.5;
    // Shift weight toward the foot that carries it.
    const lat = (f: FootPose) => dot(sub(f.ankle, root), right);
    const load = fl.planted === fr.planted ? 0 : (fl.planted ? lat(fl) : lat(fr)) * 0.35;
    const breathe = Math.sin(t * 0.075 + this.seed * 1.7) * 0.004;
    let hips = add(
      add(root, [0, b.hip - crouch - drop + air, 0]),
      add(mul(fwd, this.channel('shiftF', t) - 0.2 * Math.max(0, lean) * (1 - 0.35 * lean)), mul(right, this.channel('shiftR', t) + load)),
    );
    const seat = bed ? null : this.seatAt(t);
    if (seat) {
      hips = add(hips, mul(seat.n, seat.slide * seat.w));
      // Whatever the body does up there, it does not sink into the seat.
      hips = add(hips, [0, seat.step * hipsOut(seat, hips, hipAbove(this.legR, b, lean, sway)), 0]);
    }
    const squash = this.channel('squash', t) + breathe;
    let axis = this.axis(lean, sway, fwd, right);
    // Shoulders turn against the hips while walking.
    const relL = dot(sub(fl.ankle, root), fwd);
    const relR = dot(sub(fr.ankle, root), fwd);
    let torsoYaw = yaw + this.channel('twist', t) + clamp(relL - relR, -0.7, 0.7) * 0.16;
    let headAxis = this.axis(lean * 0.55, sway * 0.6, fwd, right);
    let front = forwardOf(torsoYaw);
    let side = rightOf(torsoYaw);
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
    return { root, yaw, front, side, rest, hips, torsoTop, torsoYaw, squash, lean, sway, axis, air, relL, relR, headBase };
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

  private handAt(t: number, s: Side): Vec3 {
    const b = this.build;
    const c = this.core(t);
    let amount = 0;
    let [laid, wide] = [0, 0];
    for (const w of this.armSwing) { const on = ramp(t, w.t0, w.t0 + 7) * (1 - ramp(t, w.t1 - 5, w.t1 + 6)); amount += w.amount * on; if (w.back) laid += w.back * on; if (w.out) wide += w.out * on; }
    // Each arm swings with the opposite leg.
    // Averaging nearby frames turns the quick foot swing into a pendulum that trails it slightly.
    let rel = 0;
    if (amount > 0) {
      for (const [d, w] of PENDULUM) {
        const k = this.core(t + d);
        rel += w * clamp((s === 'L' ? k.relR : k.relL) / 0.3, -1.2, 1.2);
      }
      rel *= amount;
    }
    const swing = this.channel(s === 'L' ? 'swingL' : 'swingR', t) + rel * 0.62 + c.lean * 0.15 - laid;
    const bend = Math.max(0.05, this.channel(s === 'L' ? 'bendL' : 'bendR', t) + Math.max(0, rel) * 0.95 + Math.abs(rel) * 0.15);
    const out = this.channel(s === 'L' ? 'outL' : 'outR', t) + wide;
    const f = forwardOf(c.torsoYaw);
    const r = mul(rightOf(c.torsoYaw), s === 'R' ? 1 : -1);
    const seg = (a: number): Vec3 => add(add(mul(f, Math.sin(a) * Math.cos(out)), mul(r, Math.sin(out))), [0, -Math.cos(a) * Math.cos(out), 0]);
    let p = add(this.shoulder(t, s), add(mul(seg(swing), b.arm), mul(seg(swing + bend), b.arm)));
    const rest = this.trait('restHands')[s];
    // Resting hands let go to swing while walking.
    if (rest) p = lerp3(this.resolve(rest, t), p, clamp(amount * 1.5 + laid + wide, 0, 1));
    // A hanging hand stops at the floor when the body is low.
    p[1] = Math.max(p[1], Math.min(c.hips[1], this.level(p[0], p[2]) + 0.035));
    // Beside somebody who sits it lies on the seat.
    const seat = c.rest ? null : this.seatAt(t);
    if (seat) p[1] += seat.step * hipsOut(seat, p, 0.04);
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
  /** Smallest lean and crouch that let the hand touch the target. */
  protected reachFor(target: Vec3, t: number, s: Side, aside = 0): { lean: number; crouch: number } {
    const b = this.build;
    const c = this.core(t);
    const fwd = forwardOf(c.yaw);
    const right = rightOf(c.yaw);
    // Two hands on a box: each needs to reach only its own side of it.
    if (aside) target = add(target, mul(right, aside));
    let best = { lean: 0, crouch: 0 };
    let bestCost = Infinity;
    for (let lean = 0; lean <= 1.25; lean += 0.05) {
      for (let crouch = 0; crouch <= 0.4; crouch += 0.02) {
        const hips = add(add(c.root, [0, b.hip - crouch, 0]), mul(fwd, -0.2 * lean * (1 - 0.35 * lean)));
        const sh = add(add(hips, mul(this.axis(lean, 0, fwd, right), b.shoulder)), mul(right, (s === 'R' ? 1 : -1) * b.chest * 0.92));
        const miss = Math.max(0, dist(sh, target) - b.arm * 1.96);
        const cost = miss * 100 + lean * 0.5 + crouch * 1.3;
        if (cost < bestCost) {
          bestCost = cost;
          best = { lean, crouch };
        }
      }
    }
    return best;
  }

  private lookAngles(t: number, c: ReturnType<Actor['computeCore']>) {
    let hy = 0;
    let hp = 0;
    let ey = 0;
    let ep = 0;
    for (const l of this.looks) {
      if (t < l.t) break;
      let yaw = 0;
      let pitch = 0;
      if (l.target) {
        const d = sub(this.aim(l.target, t, l.aboard), c.headBase);
        yaw = wrapPi(Math.atan2(d[0], d[2]) - c.torsoYaw);
        pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2]));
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
  if (w >= 1) return { ...a, ...b, rest: null, air: 0 };
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const u = a[k as keyof Core];
    if (typeof v === 'number') out[k] = /yaw/i.test(k) ? (u as number) + wrapPi(v - (u as number)) * w : lerp(u as number, v, w);
    else if (Array.isArray(v)) out[k] = ['axis', 'front', 'side'].includes(k) ? norm(lerp3(u as Vec3, v as Vec3, w)) : lerp3(u as Vec3, v as Vec3, w);
  }
  return out as unknown as Core;
}

export const actor = (o?: ActorOptions): Actor => new Actor(o);
