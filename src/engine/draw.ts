/**
 * Ink renderer: draws a 3D pose as flat 2D art from any camera angle.
 *
 * Joints are projected through the real camera onto the character's card, so feet
 * stay glued to the floor on screen. Faces, hair, hats and clothes are placed by angle
 * around the head and body, so they slide around as the character turns.
 */
import { solidPage } from './page.ts';
import { add, clamp, dot, lerp, lerp3, mul, norm, sub, type Vec3 } from './math.ts';
import { headSeen } from './rest.ts';
import type { Pose } from './actor.ts';
import { drawMouth } from './mouth.ts';
import { clothPainters, dressedArt, wearing } from './wear.ts';
import { tone } from './solid/sculpt.ts';
import { dressLimb, limbPath, trouserRadius, type Band, type Cuff, type Dressed } from './bands.ts';
import { inkGear } from './carry/ink.ts';
import { gearIn, type Carry } from './carry/places.ts';
import type { FightProfile } from './fight/skill/profile.ts';
import { custom, type Brush, type ClothBrush, type PartInfo } from './custom.ts';
import { drawPieces, pictureOf, pieces, type Piece } from './held/ink.ts';
import { surfaces } from './held/mesh.ts';
import { saddleOf, type Trail } from './held/saddle.ts';
import { beanOf, boxy, drape, limbFrame, partSculpt, sketch, torsoFrame, trailOf, turn3, wornParts, type WornPart } from './shape.ts';

/** Where the hair ends at the back of the head, in radians under its middle. */
const NAPE = -0.98;
export const HAIRS = ['none', 'short', 'bun', 'bald', 'curly', 'long', 'spiky', 'afro', 'ponytail', 'pigtails'] as const;
export const HATS = ['none', 'cap', 'beanie', 'bowler', 'tophat', 'police', 'turban', 'cowboy', 'hardhat', 'crown', 'chef', 'headband'] as const;
export const OUTFITS = ['plain', 'hoodie', 'polo', 'shirt', 'suit', 'vest', 'stripes', 'apron', 'kurta', 'labcoat', 'armor', 'uniform', 'overalls', 'jacket', 'sash'] as const;
/** A built-in name, or the name of a part you defined yourself. */
export type Name<T extends string> = T | (string & {});
/** `combed`: parted on one side and combed over the forehead to the other, their own left or right. `tie`: colour of the bands of a ponytail or pigtails. `fringe: true`, for `bald`: hair from ear to ear round the back, down to the nape, instead of three round tufts. */
export type Hair = { style: Name<(typeof HAIRS)[number]>; color: string; combed?: 'left' | 'right'; tie?: string; fringe?: boolean; [option: string]: unknown };
/** Has a bald head the full fringe of hair? Said by the hair itself, else by the page (page.ts). */
export const fringed = (h: Hair): boolean => h.fringe ?? solidPage();
/** Which way hair is combed: 1 to their own left, -1 to the right, 0 not at all. */
export const combOf = (h: Hair): number => (h.combed === 'left' ? 1 : h.combed === 'right' ? -1 : 0);
/** Hairline of combed hair between the temples, as an elevation: high at the parting, low where the lock ends. `az` counts to the side it is combed to; `top` is the highest it goes. */
export const combedLine = (az: number, side: number, top = 0.98): number => {
  if (az >= -0.5) return Math.min(top, lerp(0.98, side, clamp((az + 0.5) / 1.85, 0, 1) ** 1.35));
  return Math.min(top, lerp(0.98, side, clamp((-0.5 - az) / 0.85, 0, 1) ** 0.85));
};
/** Hair of a bald head begins here, right behind the ear. */
export const FRINGE = 1.4;
/** Lower and upper edge of the hair of a bald head, at an angle round it: round at the ear, falling to the nape behind it, open on top. `full` is 0 at its end and 1 where it is thick. */
export const fringeAt = (az: number): { low: number; high: number; full: number } => {
  const d = Math.abs(az) - FRINGE;
  const full = Math.sqrt(Math.max(0, 1 - (1 - clamp(d / 0.4, 0, 1)) ** 2));
  const soft = (t: number) => t * t * (3 - 2 * t);
  const low = lerp(-0.3, NAPE, soft(clamp(d / 0.5, 0, 1)));
  // The bald crown comes down in the middle of the back, and short tufts stand up along the edge: a straight one looked like a mask.
  const high = lerp(0.5, -0.04, soft(clamp(d / (Math.PI - FRINGE), 0, 1))) + 0.06 * Math.abs(Math.sin(az * 10.5));
  return { low: lerp(0.06, low, full), high: lerp(0.06, high, full), full };
};
/** Under a band round the forehead no bare skin shows over it. */
export const combTop = (l: Look): number | undefined => (l.hat.style === 'headband' ? 0.5 : undefined);
/** Where a pigtail leaves the head, just behind and over the ear: angle and height. */
export const PIGTAIL: [number, number] = [1.78, 0.1];
export type Hat = { style: Name<(typeof HATS)[number]>; color: string; accent?: string; [option: string]: unknown };
export type Outfit = { style: Name<(typeof OUTFITS)[number]>; color: string; accent?: string; pants?: string; /** Colour of long sleeves. Without it the arms are bare ink. */ sleeves?: string; [option: string]: unknown };
/** A custom part from `definePart`, on the head (default) or the body. */
export type Worn = { style: string; on?: 'head' | 'body' | 'hand' | 'foot'; color?: string; accent?: string; [option: string]: unknown };

export type LimbCloth = { color: string; length?: number; wide?: number };
/** Something worn, by name: anything in the wardrobe, any built-in hat or outfit, or your own from `defineWearable`. */
export type Wear = { style: string; color?: string; accent?: string; [option: string]: unknown };

/** How the character is drawn. Everything is optional, and works in both styles. */
export interface Art {
  /** Outline width: 1 is normal, 0 is none. */
  ink?: number;
  inkColor?: string;
  /** Strength of the shading: 1 is normal, 0 is flat colour. */
  shading?: number;
  /** Arm and leg thickness: 1 is normal. */
  limb?: number;
  /** Colours of arms and legs. The default is ink. `false` leaves them out, for ghosts and floating robots. */
  arms?: string | false;
  legs?: string | false;
  hands?: string;
  feet?: string;
  /** Cloth over the arms and legs. `length` runs from 0 to 1 (wrist or ankle), and `wide` 1 is close-fitting. */
  sleeves?: LimbCloth;
  trousers?: LimbCloth;
  handSize?: number;
  footSize?: number;
  /** Rings round the end of a limb: boot shafts, glove cuffs, bangles. The tailor's `cuff` and `boots` fill this. */
  cuffs?: Cuff[];
  /** Colour of the soles. */
  sole?: string;
  /** Long trousers go into tall boots. `false` lets them fall over the boot. */
  tuck?: boolean;
  /** 3D only: how much a head seen from the side turns toward the camera, as cartoon faces do. 1 is normal, 0 is off. */
  cheat?: number;
}
/** Where the face sits and which shapes it uses. */
export interface FaceLayout {
  /** Distance between the eyes, eye size, and brow visibility. 1 is normal. */
  gap?: number;
  size?: number;
  brows?: boolean;
  /** Move the eyes or mouth up (positive) or down, in head radii. */
  eyesUp?: number;
  mouthUp?: number;
  /** A shape from `defineEyes` / `defineMouth` for every expression, or only for some: `{ happy: 'hearts' }`. */
  eyes?: string | Record<string, string>;
  mouth?: string | Record<string, string>;
}
export interface Look { skin?: string; hair: Hair; hat: Hat; outfit: Outfit; glasses?: boolean; sunglasses?: boolean; eyepatch?: boolean; headset?: boolean; blush?: boolean; moustache?: string; beard?: string; parts?: Worn[]; /** Weapons worn on the body: `[{ weapon: 'katana', at: 'back' }]`. */ carry?: Carry[]; /** How they fight: level, arts, powers. See `fighter()`. Nothing is drawn from it. */ fights?: FightProfile; wear?: Wear[]; face?: FaceLayout; art?: Art }

export const INK = '#20161a';
const INK_COLOR = INK;
const FAR_INK = '#53423f';

/** The card a character is drawn on, in world space. */
export interface View {
  /** Direction from a point straight to the eye, up and down too. */
  toEye?: (p: Vec3) => Vec3;
  /** Direction from the character toward the viewer, on the ground plane. */
  n: Vec3; u: Vec3; origin: Vec3; yaw: number;
  project: (p: Vec3) => { x: number; y: number; k: number };
}

/** View from a camera. `offset` moves the card toward the camera so feet never sink into the floor. */
export function cameraView(root: Vec3, camera: Vec3, offset = 0.32): View {
  const n = norm([camera[0] - root[0], 0, camera[2] - root[2]]);
  const u: Vec3 = [n[2], 0, -n[0]];
  const origin = add(root, mul(n, offset));
  const top = dot(sub(origin, camera), n);
  return {
    n, u, origin, yaw: Math.atan2(n[0], n[2]),
    toEye: (p) => norm(sub(camera, p)),
    project: (p) => {
      const d = sub(p, camera);
      const k = top / Math.min(-1e-4, dot(d, n));
      const q = sub(add(camera, mul(d, k)), origin);
      return { x: dot(q, u), y: q[1], k };
    },
  };
}

/** Is this arm drawn before the body or behind it? `n` points from the person to the camera. What the hand holds goes with it. */
export function armInFront(pose: Pose, s: 'L' | 'R', n: Vec3): boolean {
  const a = s === 'L' ? pose.armL : pose.armR;
  const depth = (p: Vec3) => dot(sub(p, pose.hips), n);
  if (pose.atHead?.[s]) return depth(a.end) * 0.6 + depth(a.mid) * 0.4 > depth(pose.headCenter) - 0.02;
  return depth(a.end) + depth(a.a) * 0.8 > depth(pose.torsoTop) * 0.7 - 0.015;
}

/** How far before the feet the drawn card stands, in metres toward the camera. */
export const cardOffset = (pose: Pose): number => (pose.blanket ? 0.6 : pose.carried ? 0.1 : 0.32 + (pose.nearer ?? 0));
/**
 * How far before the feet a held thing stands. Behind the card it keeps its true depth where that is deeper, so that a wide box
 * does not come through the back.
 */
export function heldOffset(pose: Pose, camera: Vec3, point: Vec3, behind: boolean): number {
  if (!behind) return pose.blanket ? 0.68 : 0.4 + (pose.nearer ?? 0);
  const n = norm([camera[0] - pose.root[0], 0, camera[2] - pose.root[2]]);
  return Math.min(cardOffset(pose) - 0.14, dot(sub(point, pose.root), n));
}
/** Where a held thing stands: before the card, or behind it when every arm that holds it is behind the body. The one rule for all that people hold. */
export function heldBehind(pose: Pose, sides: ('L' | 'R')[], camera: Vec3): boolean {
  const n = norm([camera[0] - pose.root[0], 0, camera[2] - pose.root[2]]);
  return !pose.blanket && sides.every((s) => !armInFront(pose, s, n));
}

/** View along a light direction, used to cast a true shadow of the 3D pose. */
export function lightView(root: Vec3, toLight: Vec3, offset = 0.4): View {
  const n = norm([toLight[0], 0, toLight[2]]);
  const u: Vec3 = [n[2], 0, -n[0]];
  const origin = add(root, mul(n, offset));
  return {
    n, u, origin, yaw: Math.atan2(n[0], n[2]),
    toEye: () => norm(toLight),
    project: (p) => {
      const s = dot(sub(origin, p), n) / Math.max(0.05, dot(toLight, n));
      const q = sub(add(p, mul(toLight, s)), origin);
      return { x: dot(q, u), y: q[1], k: 1 };
    },
  };
}

/** The part of the card a pose needs, in metres. Drawing only this keeps crowds fast. */
export interface Area { x: number; y: number; w: number; h: number }
export function poseArea(pose: Pose, view: View, look?: Look): Area {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const grow = (p: Vec3, side: number, up: number, down: number) => {
    const q = view.project(p);
    x0 = Math.min(x0, q.x - side * q.k);
    x1 = Math.max(x1, q.x + side * q.k);
    y0 = Math.min(y0, q.y - down * q.k);
    y1 = Math.max(y1, q.y + up * q.k);
  };
  const R = pose.build.head * (1 + Math.max(0, pose.headPop)) * Math.max(pose.build.headWide ?? 1, pose.build.headTall ?? 1);
  // Room for the widest hats, hair and brims.
  grow(pose.headCenter, R * 2, R * 2.35, R * 1.5);
  grow(pose.hips, (pose.build.waist + (pose.build.belly ?? 0)) * 1.5 + 0.05, 0.1, 0.12);
  // Sculpted parts are measured. Parts drawn by hand get a generous margin.
  if (look) {
    const F = torsoFrame(pose);
    for (const w of wornParts(look, pose.build)) {
      const e = partSculpt(w, pose.build, true)?.extent() ?? (w.on === 'head' ? { low: -R * 1.6, high: R * 2.4, wide: R * 2.2, skirt: 0 } : { low: -0.3, high: 0.6, wide: 0.5, skirt: 0 });
      const swing = w.def.move ? 0.12 : 0.02;
      if (w.on === 'head') {
        const tip = Math.sin(Math.min(1.4, Math.abs(pose.headPitch) * 0.85 + Math.abs(pose.headRoll) + swing * 2));
        const tall = Math.max(Math.abs(e.low), Math.abs(e.high));
        const pop = 1 + Math.max(0, pose.headPop);
        grow(pose.headCenter, (e.wide + tall * tip) * pop + 0.03, (Math.max(0, e.high) + e.wide * tip) * pop + 0.03, (Math.max(0, -e.low) + e.wide * tip) * pop + 0.03);
      } else if (w.on === 'body') {
        for (const y of [e.low, e.high]) for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const [u, v] = [Math.sin(a) * e.wide * F.fat, Math.cos(a) * e.wide * F.fat];
          grow([0, 1, 2].map((k) => F.at[k] + F.y[k] * y * F.tall + F.x[k] * u + F.z[k] * v) as Vec3, swing + 0.02, swing + 0.02, swing + 0.02);
        }
        const S = saddleOf(pose);
        if (S && (e.skirt || partSculpt(w, pose.build, true)?.trails)) {
          // Room for cloth that lies over the croup or blows behind the rider.
          const long = Math.max(0.35, 0.3 + (e.high - e.low));
          for (const h of [0.25, -0.35]) grow([0, 1, 2].map((k) => F.at[k] + F.y[k] * h - S.ahead[k] * long) as Vec3, 0.12, 0.12, 0.12);
        }
        if (e.skirt) for (const p of [pose.legL.mid, pose.legR.mid, pose.footL.ankle, pose.footR.ankle]) grow(p, e.skirt + 0.02, 0.1, 0.06);
      } else {
        const r = Math.max(e.wide, e.high, -e.low) + 0.03;
        for (const p of w.on === 'hand' ? [pose.armL.end, pose.armR.end] : [pose.footL.ankle, pose.footR.ankle]) grow(p, r, r, r);
      }
    }
    const big = 0.06 * Math.max(0, (look.art?.limb ?? 1) - 1) + 0.05 * Math.max(0, (look.art?.handSize ?? 1) - 1, (look.art?.footSize ?? 1) - 1);
    if (big) for (const p of [pose.armL.end, pose.armR.end, pose.footL.toe, pose.footR.toe]) grow(p, 0.08 + big, 0.08 + big, 0.08 + big);
  }
  if (look?.carry?.length) for (const { holster: h, spot: s, state } of gearIn(look, pose)) for (const y of [-h.weapon.end - (state.run ?? 0), h.weapon.long * 0.5, h.weapon.long]) for (const x of h.weapon.as === 'bow' ? [-0.15, 0.06] : [0]) grow([0, 1, 2].map((k) => s.at[k] + s.y[k] * y + s.x[k] * x) as Vec3, 0.1, 0.1, 0.1);
  for (const l of [pose.armL, pose.armR, pose.legL, pose.legR]) {
    grow(l.a, 0.09, 0.09, 0.09);
    grow(l.mid, 0.09, 0.09, 0.09);
    grow(l.end, 0.08, 0.08, 0.08);
  }
  grow(pose.footL.toe, 0.05, 0.05, 0.05);
  grow(pose.footR.toe, 0.05, 0.05, 0.05);
  for (const h of pose.held ?? []) {
    if (!h.shows(pose.frame)) continue;
    if (h.kind === 'hat') { grow(h.hatAt(pose.frame, pose).at, R * 2, R * 2.35, R * 1.5); continue; }
    const { x } = h.at(pose.frame, '2d');
    for (let i = 0; i < x.length; i += 6) grow([x[i], x[i + 1], x[i + 2]], 0.07, 0.07, 0.07);
  }
  // Snap to a grid so the size stays the same from frame to frame.
  const g = 0.2;
  const x = Math.floor(x0 / g) * g;
  const y = Math.floor(y0 / g) * g;
  return { x, y, w: Math.ceil(x1 / g) * g - x, h: Math.ceil(y1 / g) * g - y };
}

/** The other cards of a rider in ink: each leg on its own side of the animal, and before both the cloth that lies nearer to us, over the croup. */
export interface RiderCard { only: 'L' | 'R' | 'croup'; view: View; area: Area; /** Cloth nearer than this belongs on the card, in metres before the hips. */ beyond?: number }
export function riderCards(pose: Pose, camera: Vec3, look: Look): RiderCard[] {
  const n = cameraView(pose.root, camera, 0).n;
  const deep = (p: Vec3) => (p[0] - pose.root[0]) * n[0] + (p[2] - pose.root[2]) * n[2];
  const S = saddleOf(pose);
  const loose = !!S && wornParts(look, pose.build).some((w) => { const s = w.on === 'body' ? partSculpt(w, pose.build, true) : null; return s?.hangs || s?.trails; });
  let near = -Infinity;
  const cards: RiderCard[] = (['L', 'R'] as const).map((s) => {
    const [l, foot] = s === 'L' ? [pose.legL, pose.footL] : [pose.legR, pose.footR];
    const [a, b] = [deep(l.mid), deep(foot.ankle)];
    // Cloth over the leg lies over the stirrup too.
    const at = a + b > 0 ? Math.max(a, b) + (loose ? 0.08 : 0.05) : Math.min(a, b) + 0.02;
    near = Math.max(near, at);
    const view = cameraView(pose.root, camera, at);
    return { only: s, view, area: poseArea(pose, view, look) };
  });
  if (S && loose) {
    let most = near + 0.01;
    for (const a of [-0.55, -0.4, -0.2, 0, 0.2]) for (const c of [-0.35, -0.15, 0.15, 0.35]) most = Math.max(most, deep(S.skin(Math.max(a, -S.back), c).at) + 0.08);
    const view = cameraView(pose.root, camera, most);
    cards.push({ only: 'croup', view, area: poseArea(pose, view, look), beyond: near - deep(pose.hips) - 0.03 });
  }
  return cards;
}

/** Azimuth and elevation of each eye, and the height of the mouth. */
export const faceSpots = (look: Look) => ({
  eye: 0.33 * (look.face?.gap ?? 1),
  eyeUp: 0.06 + (look.face?.eyesUp ?? 0),
  mouth: (look.beard ? -0.33 : -0.4) + (look.face?.mouthUp ?? 0),
});

const shade = (hex: string, f: number): string => {
  const v = parseInt(hex.slice(1), 16);
  const c = [v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(clamp(f < 0 ? x * (1 + f) : x + (255 - x) * f, 0, 255)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
/** A lighter colour, as seen near or far. */
const tone2 = (hex: string, f: number, far: boolean): string => tone(tone(hex, f), far ? -0.18 : 0);
const NOTHING: Dressed = { bands: [] };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

type P2 = { x: number; y: number };

type Trailed = (t: Trail) => (p: Vec3) => { x: number; y: number; z: number };
type At = (az: number, el: number, r?: number) => { x: number; y: number; z: number };

/**
 * The mouth, and nothing else: every shape, resting or speaking, for both styles. The 2D figure calls it with
 * a place on the drawn head, and the 3D figure with a place on the face picture that covers its real head.
 *
 * `x, y` is the middle of the mouth in pixels, `R` the head radius in pixels, `w` is below 1 on a face turned
 * away, and `shape` is the name to draw: a built-in mouth, or one from `defineMouth`.
 */
export function paintMouth(ctx: CanvasRenderingContext2D, o: { x: number; y: number; R: number; w: number; line: number; face: Pose['face']; look: Look; shape: string; /** How far the mouth is turned from the viewer, in radians. Leave out on a flat texture that is wrapped around a head. */ turn?: number }): void {
  const { R, w, line, look, shape, face: f } = o;
  const m = { x: o.x, y: o.y };
  const open = f.mouthOpen;
  const ink = (k: number) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * k;
  };
  const hole = (rw: number, rh: number, y = 0) => {
    // Kept as its own shape: the tongue below starts a new path, and the outline must follow the mouth.
    const lips = new Path2D();
    lips.ellipse(m.x, m.y + y, R * rw * w, R * rh, 0, 0, Math.PI * 2);
    ctx.save();
    ctx.fillStyle = '#4a1420';
    ctx.fill(lips);
    ctx.save();
    ctx.clip(lips);
    ctx.fillStyle = '#e0566a';
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + y + R * rh * 0.85, R * rw * 0.8 * w, R * rh * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(m.x - R * rw * w, m.y + y - R * rh, R * rw * 2 * w, R * rh * 0.42);
    ctx.restore();
    ink(0.6);
    ctx.stroke(lips);
    ctx.restore();
  };
  /**
   * A speaking mouth. It keeps the mood of the face (corners up, level or down) while the jaw
   * opens and closes, and rests as a small line between words instead of snapping to a full grin.
   */
  const speak = (o: number) => {
    const up = ({ grin: 0.075, smile: 0.06, open: 0.06, frown: -0.055, worry: -0.035, grit: -0.03, gasp: 0, flat: 0.012, firm: -0.02, uneasy: -0.03, parted: -0.04, call: -0.02, clench: -0.03, sob: -0.06 } as Record<string, number>)[shape] ?? 0;
    const x = m.x * 0.94;
    const jaw = clamp((o - 0.1) / 0.75, 0, 1);
    const half = R * (0.15 + Math.max(0, up) * 0.6 + jaw * 0.035) * w;
    const y0 = m.y - R * up;
    if (jaw <= 0.02) {
      ink(0.72);
      ctx.beginPath();
      ctx.moveTo(x - half * 0.85, y0);
      ctx.quadraticCurveTo(x, y0 + R * up * 1.7, x + half * 0.85, y0);
      ctx.stroke();
      return;
    }
    const drop = R * (0.05 + jaw * 0.2);
    const sag = R * up * 1.1;
    const lips = new Path2D();
    lips.moveTo(x - half, y0);
    lips.quadraticCurveTo(x, y0 + sag, x + half, y0);
    lips.bezierCurveTo(x + half * 0.98, y0 + drop * 1.12 + sag * 0.5, x + half * 0.42, y0 + drop * 1.36 + sag * 0.5, x, y0 + drop * 1.36 + sag * 0.5);
    lips.bezierCurveTo(x - half * 0.42, y0 + drop * 1.36 + sag * 0.5, x - half * 0.98, y0 + drop * 1.12 + sag * 0.5, x - half, y0);
    lips.closePath();
    ctx.save();
    ctx.fillStyle = '#4a1420';
    ctx.fill(lips);
    ctx.clip(lips);
    if (jaw > 0.3) {
      ctx.fillStyle = '#e0566a';
      ctx.beginPath();
      ctx.ellipse(x, y0 + drop * 1.45 + sag * 0.5, half * 0.72, drop * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Upper teeth follow the curve of the lip.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = R * (0.05 + jaw * 0.07);
    ctx.beginPath();
    ctx.moveTo(x - half, y0);
    ctx.quadraticCurveTo(x, y0 + sag, x + half, y0);
    ctx.stroke();
    ctx.restore();
    ink(0.62);
    ctx.stroke(lips);
  };
  const curve = (bend: number, half = 0.16) => {
    ink(0.75);
    ctx.beginPath();
    ctx.moveTo(m.x - R * half * w, m.y - R * bend * 0.5);
    ctx.quadraticCurveTo(m.x, m.y + R * bend, m.x + R * half * w, m.y - R * bend * 0.5);
    ctx.stroke();
  };
  const teeth = (half: number, h: number, smile: number) => {
    ctx.beginPath();
    ctx.moveTo(m.x - R * half * w, m.y - R * h * smile);
    ctx.quadraticCurveTo(m.x, m.y - R * h * (1 - smile), m.x + R * half * w, m.y - R * h * smile);
    ctx.quadraticCurveTo(m.x + R * half * 0.8 * w, m.y + R * h, m.x, m.y + R * h * (1 + smile * 0.4));
    ctx.quadraticCurveTo(m.x - R * half * 0.8 * w, m.y + R * h, m.x - R * half * w, m.y - R * h * smile);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ink(0.6);
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ink(0.24);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(m.x + i * R * half * 0.36 * w, m.y - R);
      ctx.lineTo(m.x + i * R * half * 0.36 * w, m.y + R);
      ctx.stroke();
    }
    ctx.restore();
  };
  /** A serious open mouth: the corners hang `low`, the upper lip rises by `up`, the lower one falls by `down`. */
  const lip = (half: number, low: number, up: number, down: number, fill = '#4a1420', inside?: () => void) => {
    const p = new Path2D();
    const [x, c] = [R * half * w, m.y + R * low];
    p.moveTo(m.x - x, c);
    p.bezierCurveTo(m.x - x * 0.5, m.y - R * up, m.x + x * 0.5, m.y - R * up, m.x + x, c);
    p.bezierCurveTo(m.x + x * 0.8, m.y + R * down, m.x - x * 0.8, m.y + R * down, m.x - x, c);
    p.closePath();
    ctx.fillStyle = fill;
    ctx.fill(p);
    if (inside) { ctx.save(); ctx.clip(p); inside(); ctx.restore(); }
    ink(0.62);
    ctx.stroke(p);
  };
  const mine = custom('mouth', shape);
  if (mine) {
    ctx.save();
    mine({ ctx, x: m.x, y: m.y, R, w, line, ink: INK, side: 0, gazeX: f.gazeX, gazeY: f.gazeY, open, talking: !!f.talking, look, mode: f.mouth });
    ctx.restore();
  } else if (f.lips) {
    // A moustache keeps its place, so the mouth moves a little lower and stays under it.
    drawMouth(ctx, f.lips, { x: m.x, y: m.y + (look.moustache ? R * 0.045 : 0), size: R, line, turn: o.turn, inset: look.moustache ? 0.35 : 1, mood: f.lipMood });
  } else if (f.talking || (open > 0.12 && !['gasp', 'open', 'parted', 'call', 'sob'].includes(shape))) speak(open);
  else if (shape === 'grin') teeth(0.3, 0.12, 0.9);
  else if (shape === 'grit') teeth(0.2, 0.1, 0.12);
  else if (shape === 'gasp') hole(0.12, 0.17, R * 0.04);
  else if (shape === 'open') hole(0.24, 0.2, R * 0.02);
  else if (shape === 'smile') curve(0.14, 0.18);
  else if (shape === 'frown') curve(-0.13, 0.14);
  else if (shape === 'firm') curve(-0.06, 0.17);
  else if (shape === 'uneasy') {
    ink(0.78);
    ctx.beginPath();
    ctx.moveTo(m.x - R * 0.15 * w, m.y + R * 0.055);
    ctx.quadraticCurveTo(m.x - R * 0.02 * w, m.y - R * 0.075, m.x + R * 0.16 * w, m.y + R * 0.02);
    ctx.stroke();
  } else if (shape === 'parted') lip(0.15, 0.06, 0.1, 0.17);
  else if (shape === 'call') lip(0.15, 0.03, 0.13, 0.33);
  else if (shape === 'sob') lip(0.18, 0.1, 0.13, 0.07);
  else if (shape === 'clench') {
    // Teeth pressed together: corners down, one line between the rows.
    lip(0.2, 0.05, 0.1, 0.18, '#ffffff', () => {
      ink(0.32);
      ctx.beginPath();
      ctx.moveTo(m.x - R * 0.2 * w, m.y + R * 0.06);
      ctx.quadraticCurveTo(m.x, m.y - R * 0.01, m.x + R * 0.2 * w, m.y + R * 0.06);
      for (const x of [-0.08, 0, 0.08]) { ctx.moveTo(m.x + x * R * w, m.y - R); ctx.lineTo(m.x + x * R * w, m.y + R); }
      ctx.stroke();
    });
  } else if (shape === 'worry') {
    ink(0.7);
    ctx.beginPath();
    ctx.moveTo(m.x - R * 0.15 * w, m.y + R * 0.03);
    ctx.bezierCurveTo(m.x - R * 0.07 * w, m.y - R * 0.12, m.x + R * 0.03 * w, m.y + R * 0.13, m.x + R * 0.15 * w, m.y - R * 0.03);
    ctx.stroke();
  } else curve(0.012, 0.085);
}

/**
 * Eyes, brows, mouth, blush and tears, with glasses, beard and moustache in 2D.
 * `at` places a spot on the head in pixels. The 3D style paints the same face on a real head,
 * and passes `bare` because it builds glasses, beard and moustache as solid shapes.
 */
export function paintFace(ctx: CanvasRenderingContext2D, o: { face: Pose['face']; look: Look; at: At; R: number; line: number; lit: number; bare?: boolean; frame?: number }): void {
  const L = o.look.face ?? {};
  const spots = faceSpots(o.look);
  /** Eye size. */
  const S = o.R * (L.size ?? 1);
  const chosen = (m: string | Record<string, string> | undefined, k: string) => (typeof m === 'string' ? m : m?.[k] ?? k);
  const { face: f, at, R, line, lit } = o;
  const look: Look = o.bare ? { hair: o.look.hair, hat: o.look.hat, outfit: o.look.outfit, blush: o.look.blush } : o.look;
  const gx = f.gazeX;
  const gy = f.gazeY;
  const eyes = [-spots.eye, spots.eye].map((az) => ({ az, ...at(az, spots.eyeUp) })).filter((e) => e.z > 0.12);
  const ink = (w: number) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * w;
  };
  if (eyes.length) {
    for (const e of eyes) {
      const w = clamp(e.z * 1.15, 0.4, 1);
      const sgn = Math.sign(e.az);
      const arc = (up: boolean) => {
        ink(0.72);
        ctx.beginPath();
        ctx.moveTo(e.x - S * 0.15 * w, e.y + (up ? S * 0.05 : -S * 0.02));
        ctx.quadraticCurveTo(e.x, e.y + (up ? -S * 0.13 : S * 0.08), e.x + S * 0.15 * w, e.y + (up ? S * 0.05 : -S * 0.02));
        ctx.stroke();
      };
      const mode = f.eyes === 'wink' ? (sgn > 0 ? 'happy' : 'wide') : f.eyes;
      const shape = chosen(L.eyes, mode);
      const mine = custom('eyes', shape);
      if (mine) {
        ctx.save();
        mine({ ctx, x: e.x, y: e.y, R: S, w, line, ink: INK, side: sgn, gazeX: gx, gazeY: gy, open: f.mouthOpen, talking: !!f.talking, look: o.look, mode: f.blink && mode !== 'happy' ? 'closed' : mode });
        ctx.restore();
      } else if (mode === 'happy') arc(true);
      else if (mode === 'closed' || f.blink) arc(false);
      else if (mode === 'wide') {
        ctx.fillStyle = '#ffffff';
        ink(0.6);
        ctx.beginPath();
        ctx.ellipse(e.x, e.y - S * 0.03, S * 0.2 * w, S * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(e.x + gx * S * 0.09 * w, e.y - S * 0.03 + gy * S * 0.1, S * 0.052, 0, Math.PI * 2);
        ctx.fill();
      } else if (mode === 'staring') {
        // Open and tense, with a pupil of natural size. The tiny one of `wide` is a joke.
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, S * 0.16 * w, S * 0.13, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(e.x + gx * S * 0.075 * w, e.y + gy * S * 0.06, S * 0.082, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(e.x + gx * S * 0.075 * w + lit * S * 0.034, e.y + gy * S * 0.06 - S * 0.036, S * 0.017, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ink(0.45);
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, S * 0.16 * w, S * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ink(0.85);
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, S * 0.16 * w, S * 0.13, 0, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      } else {
        // Dot eye with a lid. The lid lowers for squint and angry looks.
        const lid = mode === 'squint' ? 0.02 : mode === 'angry' ? 0.035 : mode === 'heavy' ? 0.03 : 0.085;
        const cx = e.x + gx * S * 0.075 * w;
        const cy = e.y + gy * S * 0.07;
        ctx.save();
        ctx.beginPath();
        ctx.rect(e.x - S, e.y - S * lid + gy * S * 0.03, S * 2, S);
        ctx.clip();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.ellipse(cx, cy, S * 0.078 * w, S * 0.115, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(cx + lit * S * 0.028, cy - S * 0.03, S * 0.022, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (mode === 'heavy') {
          // The lid hangs toward the outside.
          ink(0.7);
          ctx.beginPath();
          ctx.moveTo(e.x - sgn * S * 0.13 * w, e.y - S * 0.065 + gy * S * 0.03);
          ctx.quadraticCurveTo(e.x, e.y - S * 0.055 + gy * S * 0.03, e.x + sgn * S * 0.16 * w, e.y + S * 0.045 + gy * S * 0.03);
          ctx.stroke();
        } else if (mode !== 'normal') {
          ink(0.5);
          const slope = mode === 'angry' ? S * 0.05 * sgn : 0;
          ctx.beginPath();
          ctx.moveTo(e.x - S * 0.15 * w, e.y - S * lid + gy * S * 0.03 - (sgn < 0 ? slope : -slope) * -1);
          ctx.lineTo(e.x + S * 0.15 * w, e.y - S * lid + gy * S * 0.03);
          ctx.stroke();
        }
      }
      if (L.brows === false) continue;
      // Brow
      const by = e.y - S * (0.27 + f.brow * 0.1);
      const inner = e.x - sgn * S * 0.13 * w;
      const outer = e.x + sgn * S * 0.15 * w;
      ink(0.95);
      ctx.beginPath();
      ctx.moveTo(inner, by + f.browTilt * S * 0.08);
      ctx.quadraticCurveTo(e.x, by - S * 0.045, outer, by - f.browTilt * S * 0.06);
      ctx.stroke();
    }
    const weep = clamp(f.weep ?? 0, 0, 1);
    if (weep > 0.05) {
      for (const e of eyes) {
        // A wet track, and one tear that runs down it slowly.
        const w = clamp(e.z * 1.15, 0.4, 1);
        const sgn = Math.sign(e.az);
        const track = (u: number): [number, number] => [e.x + sgn * S * (0.03 + 0.07 * u) * w, e.y + S * (0.12 + 0.44 * u * weep)];
        const line2 = (color: string, k: number) => { ctx.strokeStyle = color; ctx.lineWidth = line * k; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(...track(i / 8)); ctx.stroke(); };
        line2('#7fa6bf', 0.62);
        line2('#d3ecf9', 0.3);
        const u = (((o.frame ?? 0) + (sgn > 0 ? 23 : 0)) % 60) / 60;
        const [x, y] = track(0.15 + 0.85 * u * u);
        ctx.beginPath();
        ctx.ellipse(x, y, S * 0.036 * w, S * 0.052, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#b5dcf3';
        ctx.fill();
        ctx.strokeStyle = '#4f7488';
        ctx.lineWidth = line * 0.35;
        ctx.stroke();
      }
    }
    const tears = clamp(f.tears ?? 0, 0, 1);
    if (tears > 0.05) {
      for (const e of eyes) {
        // Two running streams, with drops that fall off the cheek.
        const w = clamp(e.z * 1.15, 0.4, 1);
        const top = e.y + S * 0.1;
        const end = top + S * 0.62 * tears;
        const x = e.x + Math.sign(e.az) * S * 0.04;
        const wob = (y: number) => Math.sin(y / (S * 0.09) - (o.frame ?? 0) * 0.55) * S * 0.014;
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) { const y = lerp(top, end, i / 12); ctx.lineTo(x - S * (0.055 + 0.025 * (i / 12)) * w + wob(y), y); }
        for (let i = 12; i >= 0; i--) { const y = lerp(top, end, i / 12); ctx.lineTo(x + S * (0.055 + 0.025 * (i / 12)) * w + wob(y), y); }
        ctx.closePath();
        ctx.fillStyle = '#8fd4ff';
        ctx.fill();
        ink(0.32);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(x - S * 0.02 * w, top + S * 0.06, S * 0.022 * w, (end - top) * 0.55);
      }
    }
    if (look.blush) {
      ctx.fillStyle = 'rgba(240,110,120,0.3)';
      for (const az of [-0.62, 0.62]) {
        const p = at(az, -0.2);
        if (p.z < 0.15) continue;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, S * 0.13 * p.z, S * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (look.sunglasses || look.eyepatch) {
      ink(0.6);
      for (const e of eyes) {
        if (look.eyepatch && e.az < 0) continue;
        ctx.beginPath();
        ctx.roundRect(e.x - S * 0.24 * clamp(e.z * 1.1, 0.45, 1), e.y - S * 0.13, S * 0.48 * clamp(e.z * 1.1, 0.45, 1), S * 0.29, S * 0.1);
        ctx.fillStyle = '#17131c';
        ctx.fill();
        ctx.stroke();
        if (look.sunglasses) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.ellipse(e.x + lit * S * 0.08, e.y - S * 0.05, S * 0.075, S * 0.03, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const l = at(-1.45, 0.16);
      const r = at(1.45, 0.16);
      const m = at(0, 0.12);
      ctx.beginPath();
      if (l.z > 0) ctx.moveTo(l.x, l.y);
      else ctx.moveTo(eyes[0].x, m.y);
      ctx.quadraticCurveTo(m.x, m.y - S * 0.05, r.z > 0 ? r.x : eyes[eyes.length - 1].x, r.z > 0 ? r.y : m.y);
      ctx.stroke();
    }
    if (look.glasses) {
      ink(0.5);
      for (const e of eyes) {
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, S * 0.225 * clamp(e.z * 1.1, 0.45, 1), S * 0.215, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (eyes.length === 2) {
        ctx.beginPath();
        ctx.moveTo(eyes[0].x + S * 0.225 * clamp(eyes[0].z * 1.1, 0.45, 1), eyes[0].y);
        ctx.lineTo(eyes[1].x - S * 0.225 * clamp(eyes[1].z * 1.1, 0.45, 1), eyes[1].y);
        ctx.stroke();
      }
      for (const s of [-1, 1]) {
        const p = at(s * 0.62, 0.07);
        const q = at(s * 1.45, 0.1);
        if (q.z < 0.02) continue;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }
  }
  if (look.beard) {
    const p = at(0, -0.78);
    if (p.z > -0.1) {
      ctx.fillStyle = look.beard;
      ctx.beginPath();
      ctx.ellipse(p.x * 1.05, p.y + R * 0.2, R * 0.62, R * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ink(0.6);
      ctx.stroke();
    }
  }
  const m = at(0, spots.mouth);
  if (m.z > 0.02) {
    const w = clamp(m.z * 1.15, 0.45, 1);
    // `x` is in pixels and `z` runs from 0 to 1, so scale before taking the angle.
    paintMouth(ctx, { x: m.x, y: m.y, R, w, line, face: f, look: o.look, shape: chosen(L.mouth, f.mouth), turn: o.bare ? undefined : Math.atan2(m.x / R, m.z) });
    if (look.moustache) {
      const y = m.y - R * 0.13;
      ctx.fillStyle = look.moustache;
      ctx.beginPath();
      // Its tips and its lower edge follow the mood: up as always, level, or hanging beside the mouth.
      const d = clamp(f.droop ?? 0, 0, 1) * R;
      ctx.moveTo(m.x, y - R * 0.05);
      for (const k of [1, -1]) {
        const X = (v: number) => m.x + k * R * v * w;
        const tip: [number, number] = [X(0.4), y - R * 0.07 + d * 0.25];
        if (k > 0) {
          ctx.bezierCurveTo(X(0.14), y - R * 0.13, X(0.28), y + R * 0.02 - d * 0.06, ...tip);
          ctx.bezierCurveTo(X(0.34), y + R * 0.14, X(0.1), y + R * 0.13 - d * 0.09, m.x, y + R * 0.04);
        } else {
          ctx.bezierCurveTo(X(0.1), y + R * 0.13 - d * 0.09, X(0.34), y + R * 0.14, ...tip);
          ctx.bezierCurveTo(X(0.28), y + R * 0.02 - d * 0.06, X(0.14), y - R * 0.13, m.x, y - R * 0.05);
        }
      }
      ctx.fill();
      ink(0.4);
      ctx.stroke();
    }
  }
}

/** Cartoon faces stay turned a little toward the viewer, so both eyes read for longer. */
export function towardViewer(real: number): number {
  const mag = Math.abs(real);
  return Math.sign(real) * (mag < 1.9 ? mag * 0.7 : 1.33 + ((mag - 1.9) * (Math.PI - 1.33)) / (Math.PI - 1.9));
}

/** The drawing tools handed to a custom part. */
export function brushFor(ctx: CanvasRenderingContext2D, w: { info: PartInfo }, o: { R: number; line: number; ink: string; pose: Pose; look: Look; turn: number; at: (az: number, h: number, off?: number) => { x: number; y: number; z: number } }): Brush {
  const edge = (k: number) => {
    if (k <= 0) return;
    ctx.strokeStyle = o.ink;
    ctx.lineWidth = o.line * k;
    ctx.stroke();
  };
  const path = (pts: [number, number, number?][]) => {
    ctx.beginPath();
    for (const p of pts) {
      const q = o.at(...p);
      ctx.lineTo(q.x, q.y);
    }
  };
  return {
    ctx, R: o.R, line: o.line, color: w.info.color, accent: w.info.accent, look: o.look, pose: o.pose, options: w.info.options, turn: o.turn, lag: o.pose.hairLag, at: o.at,
    blob: (pts, fill, k = 0.85) => {
      path(pts);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      edge(k);
    },
    disc: (az, h, r, fill, k = 0.7, off) => {
      const q = o.at(az, h, off);
      ctx.beginPath();
      ctx.arc(q.x, q.y, r * o.R, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      edge(k);
    },
    stroke: (pts, color, k = 1) => {
      path(pts);
      ctx.strokeStyle = color;
      ctx.lineWidth = o.line * k;
      ctx.stroke();
    },
  };
}

export function drawCharacter(ctx: CanvasRenderingContext2D, pose: Pose, look: Look, view: View, area: Area, o: { lightFrom?: number; art?: Art; /** Only the outline matters: for shadows. */ shadow?: boolean; /** One leg alone, or everything but the legs: for riders, whose legs hang on both sides of the animal. */ only?: 'L' | 'R' | 'body' | 'croup'; /** For `croup`: cloth nearer than this, in metres before the hips. */ beyond?: number } = {}): void {
  const art = dressedArt(look, o.art);
  const INK = art.inkColor ?? INK_COLOR;
  const FAR = art.inkColor ? shade(art.inkColor, 0.25) : FAR_INK;
  const shading = clamp(art.shading ?? 1, 0, 1);
  const thick = art.limb ?? 1;
  const H0 = ctx.canvas.height;
  const M = ctx.canvas.width / area.w; // pixels per metre
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, H0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const px = (p: Vec3): P2 & { k: number } => {
    const q = view.project(p);
    return { x: (q.x - area.x) * M, y: H0 - (q.y - area.y) * M, k: q.k };
  };
  const b = pose.build;
  const skin = look.skin ?? '#fffaf6';
  const lit = (o.lightFrom ?? -1) < 0 ? -1 : 1;
  const depth = (p: Vec3) => dot(sub(p, pose.hips), view.n);
  const inkFor = (d: number) => (d < -0.035 ? FAR : INK);
  // A width of 0 would be ignored by canvas, so "no outline" is a line too thin to see.
  const line = Math.max(1e-4, 0.0225 * M * (art.ink ?? 1));
  const faceLine = 0.0225 * M;
  const worn = wornParts(look, b);
  const scale = px(pose.torsoTop).k;

  /** A limb is one smooth curve through its joint, ending exactly on the hand or foot. */
  const limb = (a: Vec3, mid: Vec3, end: Vec3, width: number, color: string) => {
    const A = px(a);
    const B = px(mid);
    const C = px(end);
    const cx = B.x * 1.4 - (A.x + C.x) * 0.2;
    const cy = B.y * 1.4 - (A.y + C.y) * 0.2;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * M * B.k;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.quadraticCurveTo(cx, cy, C.x, C.y);
    return C;
  };

  /** The upper part of a limb only, with a straight end. */
  const partly = (l: { a: Vec3; mid: Vec3; end: Vec3 }, cut: number, width: number, color: string, outlined: boolean) => {
    const path = limbPath(l, 22).map(px);
    const n = cut * 22;
    const i = Math.min(21, Math.floor(n));
    // The colour goes a little further than its outline, so that no line is left where it stops.
    const pts = [...path.slice(0, i + 1), { x: lerp(path[i].x, path[i + 1].x, n - i), y: lerp(path[i].y, path[i + 1].y, n - i) }];
    ctx.save();
    ctx.lineCap = 'butt';
    for (const edge of outlined ? [true, false] : [false]) {
      ctx.beginPath();
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = edge ? INK : color;
      ctx.lineWidth = (width + (edge ? (line / M) * 1.6 : 0)) * M * px(l.mid).k;
      ctx.stroke();
    }
    ctx.restore();
  };

  /** Cloth over the upper part of a limb, following the same curve. */
  const sleeve = (l: { a: Vec3; mid: Vec3; end: Vec3 }, c: LimbCloth, w: number, far: boolean, edge: number, on?: Dressed, cut?: number) => {
    const [A, B, C] = [px(l.a), px(l.mid), px(l.end)];
    const cx = B.x * 1.4 - (A.x + C.x) * 0.2;
    const cy = B.y * 1.4 - (A.y + C.y) * 0.2;
    const to = Math.min(clamp(c.length ?? 0.9, 0.05, 1) * 0.97, on?.stop ?? 1);
    const bell = on?.bell ? on.bell * 2 * M * C.k : 0;
    ctx.lineCap = 'butt';
    for (const ink of [true, false]) {
      ctx.beginPath();
      const end = cut !== undefined && cut < to ? cut + (ink ? 0 : 0.01) : ink ? Math.min(1, to + 0.02) : to;
      for (let i = 0; i <= 14; i++) {
        const t = (end * i) / 14;
        // The last bit is straight: at a sharp elbow the end of a short sleeve would be cut askew.
        if (i < 14 && end < 0.85 && t > end - 0.13) continue;
        ctx.lineTo((1 - t) ** 2 * A.x + 2 * t * (1 - t) * cx + t * t * C.x, (1 - t) ** 2 * A.y + 2 * t * (1 - t) * cy + t * t * C.y);
      }
      ctx.strokeStyle = ink ? INK : far ? shade(c.color, -0.2) : c.color;
      ctx.lineWidth = w * (c.wide ?? 1) * Math.max(1, thick) * M * B.k + (ink ? edge * 1.5 : 0);
      ctx.stroke();
      // Trousers that fall over a boot get wider toward it. Bunched ones end round.
      if (bell && cut === undefined) {
        const [w0, w1] = [ctx.lineWidth / 2, Math.max(ctx.lineWidth, bell + (ink ? edge * 1.5 : 0)) / 2];
        const sides: [number, number][][] = [[], []];
        for (let i = 0; i <= 16; i++) {
          const t = end * lerp(0.45, 1, i / 16);
          const [x, y] = [(1 - t) ** 2 * A.x + 2 * t * (1 - t) * cx + t * t * C.x, (1 - t) ** 2 * A.y + 2 * t * (1 - t) * cy + t * t * C.y];
          const [dx, dy] = [(1 - t) * (cx - A.x) + t * (C.x - cx), (1 - t) * (cy - A.y) + t * (C.y - cy)];
          const k = lerp(w0, w1, (i / 16) ** 2 * (3 - i / 8)) / Math.max(1e-6, Math.hypot(dx, dy));
          sides[0].push([x - dy * k, y + dx * k]);
          sides[1].unshift([x + dy * k, y - dx * k]);
        }
        ctx.beginPath();
        for (const [x, y] of sides.flat()) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      }
      if (on?.stop && cut === undefined) {
        const t = to - 0.012;
        ctx.beginPath();
        ctx.arc((1 - t) ** 2 * A.x + 2 * t * (1 - t) * cx + t * t * C.x, (1 - t) ** 2 * A.y + 2 * t * (1 - t) * cy + t * t * C.y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      }
      // Round at the shoulder or hip, straight at the cuff.
      ctx.beginPath();
      ctx.arc(A.x, A.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
    }
    ctx.lineCap = 'round';
  };

  /** A plaster cast: thick and white from the knee to the toes, with the turns of the bandage. */
  const plaster = (l: { a: Vec3; mid: Vec3; end: Vec3 }, f: { ankle: Vec3; toe: Vec3 }) => {
    const [B, C, T] = [px(lerp3(l.a, l.mid, 0.86)), px(f.ankle), px(f.toe)];
    const w = 0.115 * M * C.k;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.042 * M * C.k;
    ctx.beginPath();
    ctx.moveTo(lerp(C.x, T.x, 0.7), lerp(C.y, T.y, 0.7));
    ctx.lineTo(lerp(C.x, T.x, 1.25), lerp(C.y, T.y, 1.25));
    ctx.stroke();
    for (const [color, wide] of [[INK, w + line * 2], ['#fbf7ee', w]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(B.x, B.y);
      ctx.lineTo(C.x, C.y);
      ctx.lineTo(lerp(C.x, T.x, 0.72), lerp(C.y, T.y, 0.72));
      ctx.stroke();
    }
    const [dx, dy] = [C.x - B.x, C.y - B.y];
    const n = Math.max(1, Math.hypot(dx, dy));
    ctx.strokeStyle = '#b9b2c4';
    ctx.lineWidth = line * 0.5;
    for (const k of [0.12, 0.34, 0.56, 0.78]) {
      const [x, y] = [B.x + dx * k, B.y + dy * k];
      ctx.beginPath();
      ctx.moveTo(x - (dy / n) * w * 0.45, y + (dx / n) * w * 0.45);
      ctx.lineTo(x + (dy / n) * w * 0.45 + (dx / n) * w * 0.3, y - (dx / n) * w * 0.45 + (dy / n) * w * 0.3);
      ctx.stroke();
    }
  };
  const cloths = new Set(worn.map((w) => w.on));
  const drawLeg = (s: 'L' | 'R') => {
    const l = s === 'L' ? pose.legL : pose.legR;
    const f = s === 'L' ? pose.footL : pose.footR;
    const color = inkFor(depth(l.a) * 1.4 + depth(f.ankle) * 0.25);
    if (art.legs === false) return;
    const far = color !== INK;
    const paints = (fill: string | undefined, w: number, foot: boolean) => {
      if (!fill) return;
      // Coloured limbs get their own outline; ink limbs are the outline.
      for (const edge of [true, false]) {
        ctx.beginPath();
        const c = edge ? INK : far ? shade(fill, -0.18) : fill;
        const W = w + (edge ? line / M * 1.6 : 0);
        if (foot) {
          const a = px(f.ankle);
          ctx.strokeStyle = c;
          ctx.lineWidth = W * M * a.k;
          ctx.moveTo(a.x, a.y);
          const t = px(f.toe);
          ctx.lineTo(t.x, t.y);
        } else limb(l.a, l.mid, l.end, W, c);
        ctx.stroke();
      }
    };
    const cast = !!pose.rest?.on.cast && pose.rest.on.up === s;
    const worn: Dressed = art.cuffs && !cast ? dressLimb(limbPath(l), 'foot', art) : NOTHING;
    const bareLeg = (foot: boolean, cut?: number) => {
      if (cut !== undefined) partly(l, cut, 0.042 * thick, art.legs ? (far ? shade(art.legs, -0.18) : art.legs) : color, !!art.legs);
      else if (!art.legs) {
        limb(l.a, l.mid, l.end, 0.042 * thick, color);
        const t = px(f.toe);
        if (foot) ctx.lineTo(t.x, t.y);
        ctx.stroke();
      } else {
        paints(art.legs, 0.042 * thick, false);
        if (foot) paints(art.legs, 0.042 * thick, true);
      }
    };
    const trousers = (cut?: number) => { if (art.trousers) sleeve(l, art.trousers, 0.058, far, line, worn, cut); };
    /** The sole lies under the shoe: a strip along its lower edge from the side, all of it from below, nothing from above. */
    const sole = () => {
      if (!art.sole || o.shadow) return;
      const [a, t] = [px(f.ankle), px(f.toe)];
      const L = limbFrame(pose, 'foot', s);
      const r = 0.025 * (art.footSize ?? 1) * Math.max(1, thick * 0.8) * M * a.k;
      const up = px(add(f.ankle, mul(L.y, 0.05)));
      const sin = dot(L.y, eyeFrom(f.ankle));
      const long = Math.hypot(t.x - a.x, t.y - a.y);
      const [ex, ey] = long > 1e-3 ? [(t.x - a.x) / long, (t.y - a.y) / long] : [0, 0];
      let [nx, ny] = [up.x - a.x, up.y - a.y];
      const side = (nx * ex + ny * ey) * Math.min(1, long / (pose.build.foot * M * a.k)) ** 2;
      [nx, ny] = [nx - ex * side, ny - ey * side];
      const n = Math.hypot(nx, ny) || 1;
      [nx, ny] = [nx / n, ny / n];
      const cut = -(0.3 * Math.sqrt(Math.max(0, 1 - sin * sin)) + sin) * r;
      if (cut <= -r) return;
      ctx.save();
      const turn = Math.atan2(ey, ex);
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, turn + Math.PI / 2, turn + Math.PI * 1.5);
      ctx.arc(t.x, t.y, r, turn - Math.PI / 2, turn + Math.PI / 2);
      ctx.closePath();
      ctx.clip();
      const [mx, my] = [(a.x + t.x) / 2 + nx * cut, (a.y + t.y) / 2 + ny * cut];
      const big = long + r * 4;
      ctx.beginPath();
      for (const [u, v] of [[-big, 0], [big, 0], [big, big], [-big, big]]) ctx.lineTo(mx - ny * u - nx * v, my + nx * u - ny * v);
      ctx.closePath();
      ctx.fillStyle = far ? shade(art.sole, -0.18) : art.sole;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * 0.5;
      ctx.stroke();
      ctx.restore();
    };
    const shoe = () => { if (art.feet || (art.footSize ?? 1) !== 1) paints(art.feet ?? color, 0.05 * (art.footSize ?? 1) * Math.max(1, thick * 0.8), true); };
    bareLeg(true);
    if (cast) {
      trousers();
      plaster(l, f);
      return;
    }
    // Soles and buckles on the far side of the foot go behind it.
    const middle = lerp3(f.ankle, f.toe, 0.5);
    if (!worn.bands.length) {
      trousers();
      if (cloths.has('foot')) {
        limbParts('foot', s, 'behind', middle);
        // The foot stands on its sole.
        const [a, t] = [px(f.ankle), px(f.toe)];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(t.x, t.y);
        ctx.strokeStyle = art.legs ? (far ? shade(art.legs, -0.18) : art.legs) : color;
        ctx.lineWidth = 0.042 * thick * M * a.k;
        ctx.stroke();
      }
      shoe();
      sole();
      limbParts('foot', s, 'front', middle);
      return;
    }
    const under = worn.bands[0].under;
    if (!under) trousers();
    limbParts('foot', s, 'behind', middle);
    // Which is nearer to us, the foot or the shaft? From the side neither: then they are one shape without a line between them.
    const eye = eyeFrom(f.ankle);
    const near = dot(norm(sub(f.toe, f.ankle)), eye) - dot(norm(sub(l.mid, f.ankle)), eye);
    rings(worn.bands, {
      far, front: near > 0, sole, seam: clamp((Math.abs(near) - 0.25) / 0.5, 0, 1),
      edge: art.feet ? () => {
        const [a, t] = [px(f.ankle), px(f.toe)];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(t.x, t.y);
        return 0.05 * (art.footSize ?? 1) * Math.max(1, thick * 0.8) * M * a.k;
      } : undefined,
      fill: art.feet && (far ? shade(art.feet, -0.18) : art.feet),
      again: (cut) => { bareLeg(false, cut); if (!under) trousers(cut); },
    });
    if (under) trousers();
    limbParts('foot', s, 'front', middle);
  };
  const eyeFrom = (p: Vec3): Vec3 => view.toEye?.(p) ?? view.n;

  /**
   * Rings round the end of a limb, drawn as real round pieces from any side: boot shafts with their rim, glove cuffs, bangles.
   * The opening is seen only when it looks at us, and then the limb comes out of it. `edge` traces a shoe that makes one shape with them.
   */
  const o0 = o;
  const rings = (bands: Band[], o: { far: boolean; shape?: () => void; /** Drawn on the shoe. */ sole?: () => void; front: boolean; seam: number; edge?: () => number; fill?: string; /** Draws the limb once more, as far as `cut` (0 to 1) or whole. */ again: (cut?: number) => void }) => {
    type Ring = { x: number; y: number; r: number; flat: number; turn: number };
    const shapes = bands.map((b) => {
      const n = b.at.length - 1;
      const p = b.at.map(px);
      return { b, rings: p.map((q, i): Ring => {
        const [u, v] = [Math.max(0, i - 1), Math.min(n, i + 1)];
        const along = norm(sub(b.at[v], b.at[u]));
        return { x: q.x, y: q.y, r: b.r[i] * M * q.k, flat: Math.abs(dot(along, eyeFrom(b.at[i]))), turn: Math.atan2(p[v].y - p[u].y, p[v].x - p[u].x) };
      }) };
    });
    const last = bands[bands.length - 1];
    const m = last.at.length - 1;
    const open = dot(norm(sub(last.at[m], last.at[0])), eyeFrom(last.at[m]));
    /** Adds the outline of one piece to the path. `round` closes its lower end with a ball: the heel of a boot. */
    const trace = (list: Ring[], grow: number, round: boolean, k = 1, dx = 0, dy = 0) => {
      list.forEach((q, i) => {
        const r = q.r * k + grow;
        ctx.moveTo(q.x + dx + Math.cos(q.turn) * r * (round && i === 0 ? 1 : q.flat), q.y + dy + Math.sin(q.turn) * r * (round && i === 0 ? 1 : q.flat));
        ctx.ellipse(q.x + dx, q.y + dy, Math.max(0.01, round && i === 0 ? r : q.r * k * q.flat + grow), r, q.turn, 0, Math.PI * 2);
        const w = list[i + 1];
        if (!w) return;
        const s = w.r * k + grow;
        const pts = [[q.x - Math.sin(q.turn) * r, q.y + Math.cos(q.turn) * r], [w.x - Math.sin(w.turn) * s, w.y + Math.cos(w.turn) * s], [w.x + Math.sin(w.turn) * s, w.y - Math.cos(w.turn) * s], [q.x + Math.sin(q.turn) * r, q.y - Math.cos(q.turn) * r]];
        // Always the same way round as the ellipses, so that together they are one filled area.
        let area = 0;
        for (let j = 0; j < 4; j++) { const [a, c] = [pts[j], pts[(j + 1) % 4]]; area += a[0] * c[1] - c[0] * a[1]; }
        if (area < 0) pts.reverse();
        pts.forEach(([x, y], j) => (j ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
        ctx.closePath();
      });
    };
    const edge = line * 0.8;
    const boot = !!o.edge;
    const shoe = (grow: number, color: string) => {
      if (!o.edge) return;
      const w = o.edge();
      ctx.lineWidth = w + grow * 2;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    // Everything in ink first, a little larger: one clean outline for shoe and shaft together.
    ctx.fillStyle = INK;
    ctx.beginPath();
    shapes.forEach((s, i) => trace(s.rings, edge, boot && i === 0));
    ctx.fill();
    shoe(edge, INK);
    const paint = (s: (typeof shapes)[number], i: number, seam: number) => {
      const round = boot && i === 0;
      if (seam > 0) {
        ctx.beginPath();
        trace(s.rings, edge * seam, round);
        ctx.fillStyle = INK;
        ctx.fill();
      }
      const flat = o0.shadow || shading < 0.05;
      const base = tone2(s.b.color, flat ? 0 : -0.2 * shading, o.far);
      ctx.beginPath();
      trace(s.rings, 0, round);
      ctx.fillStyle = base;
      ctx.fill();
      if (flat) return;
      // A soft dark side and a light one, as on the body.
      ctx.save();
      ctx.clip();
      const q = s.rings[0];
      const reach = Math.max(...s.rings.map((v) => v.r));
      for (const [k, color, off] of [[0.86, tone2(s.b.color, 0, o.far), 0.3], [0.1, tone2(s.b.color, 0.08 + s.b.shine * 0.3, o.far), 0.5]] as const) {
        ctx.globalAlpha = shading;
        ctx.beginPath();
        trace(s.rings, 0, round, k, lit * reach * off * Math.abs(Math.sin(q.turn)), -reach * off * Math.abs(Math.cos(q.turn)));
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.restore();
    };
    const order = shapes.map((s, i) => ({ s, i }));
    if (open < 0) order.reverse();
    if (o.front) {
      order.forEach(({ s, i }, k) => paint(s, i, k ? 0.8 : 0));
      if (o.edge) {
        if (o.seam > 0) shoe(edge * o.seam, INK);
        shoe(0, o.fill!);
        o.sole?.();
      } else o.shape?.();
    } else {
      if (o.edge) shoe(0, o.fill!), o.sole?.();
      else if (o.shape) {
        o.shape();
        ctx.fillStyle = INK;
        ctx.beginPath();
        shapes.forEach((s) => trace(s.rings, edge, false));
        ctx.fill();
      }
      order.forEach(({ s, i }, k) => paint(s, i, k ? 0.8 : boot ? o.seam : 0));
    }
    if (open <= 0.02 || o0.shadow) return;
    // We look into it: a dark ring, and the limb that comes out of it.
    const top = shapes[shapes.length - 1].rings[m];
    const lip = (grow: number) => { ctx.beginPath(); ctx.ellipse(top.x, top.y, Math.max(0.01, (top.r + grow) * top.flat), Math.max(0.01, top.r + grow), top.turn, 0, Math.PI * 2); };
    lip(-edge * 0.55);
    ctx.fillStyle = shade(last.color, -0.62);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = edge;
    ctx.stroke();
    // Below the edge only what the opening shows, above it the whole limb, in front of the boot.
    ctx.save();
    lip(-edge * 0.4);
    ctx.clip();
    o.again();
    ctx.restore();
    o.again(last.top);
  };
  const handFront = (s: 'L' | 'R') => armInFront(pose, s, view.n);
  /** The sleeve of a garment that is being put on, drawn on its arm. */
  const sleeveOn = (s: 'L' | 'R', far = false) => {
    const a = s === 'L' ? pose.armL : pose.armR;
    for (const h of loose) {
      const go = h.kind === 'clothes' ? h.at(pose.frame, '2d').inside[s] : 0;
      const own = h.sleeve;
      if (go <= 0.02 || !own) continue;
      if (go > 0.97) sleeve(a, own, 0.054, far, line);
      else {
        drawPieces(ctx, cloth.filter((c) => c.arm === s && c.of === h));
      }
    }
  };
  const fistOf = (s: 'L' | 'R') => {
    const h = px((s === 'L' ? pose.armL : pose.armR).end);
    const hand = art.hands ?? (art.arms || undefined);
    ctx.beginPath();
    ctx.arc(h.x, h.y, 0.036 * M * h.k * (art.handSize ?? 1) * Math.max(1, thick * 0.85), 0, Math.PI * 2);
    ctx.fillStyle = hand ?? INK;
    ctx.fill();
    if (!hand) return;
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 0.8;
    ctx.stroke();
    // Closed fingers.
    const r = 0.036 * M * h.k * (art.handSize ?? 1) * Math.max(1, thick * 0.85);
    ctx.lineWidth = line * 0.4;
    ctx.beginPath();
    for (const k of [-0.42, 0, 0.42]) ctx.moveTo(h.x + k * r, h.y - r * 0.05), ctx.lineTo(h.x + k * r * 0.92, h.y + r * 0.62);
    ctx.stroke();
  };
  const drawArm = (s: 'L' | 'R') => {
    const a = s === 'L' ? pose.armL : pose.armR;
    const color = handFront(s) ? INK : inkFor(depth(a.a) - 0.02);
    if (art.arms === false) return;
    const far = color !== INK;
    const w = 0.04 * thick;
    if (art.arms) {
      limb(a.a, a.mid, a.end, w + (line / M) * 1.6, INK);
      ctx.stroke();
    }
    const bare = (cut?: number) => {
      if (cut !== undefined) return partly(a, cut, w, art.arms ? (far ? shade(art.arms, -0.18) : art.arms) : color, !!art.arms);
      limb(a.a, a.mid, a.end, w, art.arms ? (far ? shade(art.arms, -0.18) : art.arms) : color);
      ctx.stroke();
    };
    bare();
    const worn: Dressed = art.cuffs ? dressLimb(limbPath(a), 'hand', art) : NOTHING;
    const cloth = (cut?: number) => { if (art.sleeves) sleeve(a, art.sleeves, 0.054, far, line, worn, cut); };
    const h = px(a.end);
    const fist = () => {
      const hand = art.hands ?? (art.arms || undefined);
      ctx.fillStyle = hand ? (far ? shade(hand, -0.18) : hand) : color;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 0.036 * M * h.k * (art.handSize ?? 1) * Math.max(1, thick * 0.85), 0, Math.PI * 2);
      ctx.fill();
      if (hand) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = line * 0.8;
        ctx.stroke();
      }
    };
    if (!worn.bands.length) {
      cloth();
      sleeveOn(s, far);
      fist();
      limbParts('hand', s, 'front', a.end, true);
      return;
    }
    const under = worn.bands[0].under;
    if (!under) cloth();
    sleeveOn(s, far);
    // The hand is in front when it reaches toward us, and behind its cuff when the arm comes from our side.
    const front = dot(sub(a.end, worn.bands[0].at[0]), eyeFrom(a.end)) > 0;
    rings(worn.bands, { far, front, seam: 0, shape: fist, again: (cut) => { bare(cut); if (!under) cloth(cut); } });
    if (under) cloth();
    limbParts('hand', s, 'front', a.end, true);
  };

  /** Shoes, gloves and watches: placed by the end of the limb they are on. */
  const limbParts = (on: 'hand' | 'foot', s: 'L' | 'R', half: 'behind' | 'front', middle: Vec3, all = false) => {
    for (const w of worn) {
      if (w.on !== on) continue;
      const L = limbFrame(pose, on, s);
      const eye = eyeFrom(middle);
      const project = (p: Vec3) => {
        const q = add(L.at, add(mul(L.x, p[0]), add(mul(L.y, p[1]), mul(L.z, p[2]))));
        const t = px(q);
        return { x: t.x, y: t.y, z: dot(sub(q, middle), eye) * M };
      };
      const brush = brushFor(ctx, w, { R: M, line, ink: INK, pose, look, turn: 0, at: (az, h, off) => project(w.info.on(az, h, off)) });
      const solid = !w.def.draw && !w.def.behind && partSculpt(w, b, true);
      if (solid) sketch(ctx, solid, { half, eps: all ? Infinity : 0.009 * M, solid: o.shadow, line, ink: INK, lit, flat: shading < 0.05, project });
      else if (w.def.draw && half === 'front') w.def.draw(brush);
    }
  };
  /** One custom part: its own 2D drawing if it has one, or else its solid shape drawn as ink. */
  const drawWorn = (w: WornPart, half: 'behind' | 'front', brush: Brush, project: (p: Vec3) => { x: number; y: number; z: number }, hang?: typeof project, trail?: Trailed | null, side?: 1 | -1 | 0, beyond?: number) => {
    ctx.save();
    if (w.def.draw || w.def.behind) (half === 'behind' ? w.def.behind : w.def.draw)?.(brush);
    else {
      const s = partSculpt(w, b, true);
      if (s && !s.empty) {
        const size = w.on === 'head' ? b.head : 1;
        // The cape of a rider falls and blows by itself.
        const spin = trail && s.trails ? undefined : w.def.move?.({ frame: pose.frame, lag: pose.hairLag, pose });
        const c = spin && mul(w.def.pivot?.(w.info) ?? [0, 0, 0], size);
        sketch(ctx, s, { half, eps: 0.02 * M, near: half === 'front', around: w.on === 'head' ? b.head * M * scale * 0.4 : 0.12 * M, hang, trail: trail ?? undefined, side, beyond, solid: o.shadow, line, ink: INK, lit, flat: shading < 0.05, project: spin && c ? (p) => project(add(c, turn3(sub(p, c), spin))) : project });
      }
    }
    ctx.restore();
  };

  // ------------------------------------------------------------ torso
  const hip = px(pose.hips);
  const top = px(pose.torsoTop);
  /** With `veil`, only the light and shade of the body, laid over a garment that is nearly on. */
  const drawTorso = (veil?: number) => {
    const phi = wrap(pose.torsoYaw - view.yaw);
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    const fat = 1 / Math.sqrt(pose.squash);
    const wide = (w: number, d: number) => Math.hypot(w * c, d * s) * M * scale * fat;
    const wb = wide(b.waist + (b.belly ?? 0), b.depth * (b.waist / 0.165) * 1.12 + (b.belly ?? 0));
    const wt = wide(b.chest, b.depth * 0.86);
    const H = Math.max(0.12 * M, Math.hypot(top.x - hip.x, top.y - hip.y));
    ctx.save();
    ctx.translate(hip.x, hip.y);
    ctx.rotate(Math.atan2(top.x - hip.x, hip.y - top.y));
    const y0 = 0.035 * M;
    const y1 = -H - 0.02 * M;
    const box = clamp(b.bodySquare ?? 0, 0, 1);
    const soft = 1 - box * 0.7;
    // A belly is no straight line from the hips to the neck: its outline is that of the solid body, as one sees it from here.
    const round = b.belly ? beanOf(b) : null;
    const path = () => {
      if (round) {
        const up = (y: number) => y0 + ((y1 - y0) * (y - round.y0)) / (round.y1 - round.y0);
        const row = round.outline.map(([k0, k1, y]): [number, number, number] => {
          const [w, d] = [k0 * round.wide[0] + k1 * round.wide[1] + round.bulge(y), k0 * round.deep[0] + k1 * round.deep[1] + round.ahead(y)];
          return [s * round.ahead(y) * M * scale * fat, wide(w, d), up(y)];
        });
        ctx.beginPath();
        for (const [x, w, y] of row) ctx.lineTo(x + w, y);
        for (const [x, w, y] of [...row].reverse()) ctx.lineTo(x - w, y);
        return ctx.closePath();
      }
      const r = Math.min(wb * 0.62 * (1 - box * 0.75), H * 0.45);
      ctx.beginPath();
      ctx.moveTo(-wt, y1 + wt * 0.6 * soft);
      ctx.quadraticCurveTo(-wt * lerp(0.95, 1, box), y1, -wt * box * 0.7, y1);
      if (box) ctx.lineTo(wt * box * 0.7, y1);
      ctx.quadraticCurveTo(wt * lerp(0.95, 1, box), y1, wt, y1 + wt * 0.6 * soft);
      ctx.bezierCurveTo(wb * 0.92, y1 + H * 0.5, wb, -H * 0.3, wb, y0 - r);
      ctx.quadraticCurveTo(wb, y0, wb - r, y0);
      ctx.lineTo(-wb + r, y0);
      ctx.quadraticCurveTo(-wb, y0, -wb, y0 - r);
      ctx.bezierCurveTo(-wb, -H * 0.3, -wb * 0.92, y1 + H * 0.5, -wt, y1 + wt * 0.6 * soft);
      ctx.closePath();
    };
    /** A spot on the clothing: angle around the body, and height from waist (0) to neck (1). */
    const at = (az: number, h: number) => {
      if (round) {
        const p = round.spot(az, h);
        return { x: (p[0] * c + p[2] * s) * M * scale * fat * 0.98, y: y0 + (y1 - y0) * h, z: Math.cos(phi + az) };
      }
      const w = lerp(wb, wt, Math.max(0, h) ** 1.3) * 0.98;
      return { x: w * Math.sin(phi + az), y: y0 + (y1 - y0) * h, z: Math.cos(phi + az) };
    };
    const strip = (az0: number, az1: number, h0: number, h1: number) => {
      const p0 = at(az0, h0);
      const p1 = at(az1, h0);
      if (Math.max(p0.z, p1.z, at((az0 + az1) / 2, h0).z) <= 0.02) return false;
      const q0 = at(az0, h1);
      const q1 = at(az1, h1);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      // Over a belly the edges of a piece of cloth are round too.
      if (round) for (let i = 1; i < 8; i++) { const p = at(az1, lerp(h0, h1, i / 8)); ctx.lineTo(p.x, p.y); }
      ctx.lineTo(q1.x, q1.y);
      ctx.lineTo(q0.x, q0.y);
      if (round) for (let i = 7; i > 0; i--) { const p = at(az0, lerp(h0, h1, i / 8)); ctx.lineTo(p.x, p.y); }
      ctx.closePath();
      return true;
    };
    const bodyShade = () => {
      const g = ctx.createLinearGradient(-wb * lit * -1, 0, wb * lit * -1, 0);
      // Light side first, shaded side last.
      g.addColorStop(0, 'rgba(20,10,50,0.42)');
      g.addColorStop(0.34, 'rgba(20,10,50,0.2)');
      g.addColorStop(0.5, 'rgba(20,10,50,0)');
      g.addColorStop(0.8, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,248,225,0.4)');
      return g;
    };
    if (veil !== undefined) {
      path();
      ctx.clip();
      ctx.globalAlpha = shading * veil;
      ctx.fillStyle = bodyShade();
      ctx.fillRect(-wb * 1.3, y1 - 20, wb * 2.6, H * 1.3);
      ctx.fillStyle = 'rgba(15,8,30,0.26)';
      ctx.beginPath();
      ctx.ellipse(0, y1 + 0.015 * M, wt * 1.2, 0.06 * M, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    const mine = custom('outfit', look.outfit.style);
    const O = mine ? { ...look.outfit, style: mine.base ?? 'none' } : look.outfit;
    const base = O.color;
    const accent = O.accent ?? shade(base, -0.4);
    path();
    ctx.fillStyle = base;
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (O.pants) {
      ctx.fillStyle = O.pants;
      ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * 0.17, wb * 2.4, H);
    }
    const g = bodyShade();
    ctx.lineWidth = line * 0.5;
    ctx.strokeStyle = INK;
    const dotAt = (az: number, h: number, r: number, col: string) => {
      const p = at(az, h);
      if (p.z < 0.1) return;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * M * Math.max(0.35, p.z), r * M, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const vee = (depthH: number, w: number, fill: string) => {
      const a = at(-w, 1.03);
      const z = at(0, 1 - depthH);
      const e = at(w, 1.03);
      if (z.z < -0.15) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(z.x, z.y);
      ctx.lineTo(e.x, e.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    const seam = (az: number, h0: number, h1: number) => {
      const p = at(az, h0);
      const q = at(az, h1);
      if (p.z < 0.05) return;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    };
    if (O.style === 'stripes' || O.style === 'vest') {
      ctx.fillStyle = accent;
      const bands = O.style === 'vest' ? [0.34, 0.6] : [0.2, 0.4, 0.6, 0.8];
      for (const h of bands) ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * h - 0.02 * M, wb * 2.4, 0.045 * M);
      if (O.style === 'vest') seam(0, 0, 1);
    }
    if (O.style === 'hoodie') {
      if (strip(-0.75, 0.75, 0.16, 0.42)) {
        ctx.fillStyle = shade(base, -0.12);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 0.62;
      seam(-0.22, 0.98, 0.7);
      seam(0.22, 0.98, 0.74);
    }
    if (O.style === 'polo') {
      vee(0.12, 0.6, accent);
      seam(0, 0.9, 0.74);
      dotAt(0, 0.8, 0.011, '#ffffff');
    }
    if (O.style === 'shirt' || O.style === 'kurta') {
      vee(0.16, 0.55, '#ffffff');
      seam(0, 0.84, O.style === 'kurta' ? 0.5 : 0);
      for (const h of [0.7, 0.56, 0.42]) dotAt(0.12, h, 0.012, accent);
    }
    if (O.style === 'suit') {
      vee(0.42, 0.75, '#ffffff');
      const t = at(0, 0.97);
      const e = at(0, 0.62);
      if (t.z > 0.05) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = line * 0.95;
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(e.x, e.y);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = line * 0.5;
      }
      for (const h of [0.46, 0.3]) dotAt(0.16, h, 0.015, INK);
    }
    if (O.style === 'labcoat' || O.style === 'jacket') {
      // Open front showing the shirt underneath.
      if (strip(-0.3, 0.3, -0.05, 1.05)) {
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.stroke();
      }
      for (const s of [-1, 1]) {
        const a = at(s * 0.3, 1);
        const m = at(s * 0.78, 0.8);
        const e = at(s * 0.3, 0.62);
        if (m.z < 0.05) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(m.x, m.y);
        ctx.lineTo(e.x, e.y);
        ctx.closePath();
        ctx.fillStyle = shade(base, O.style === 'jacket' ? 0.12 : -0.08);
        ctx.fill();
        ctx.stroke();
      }
      if (O.style === 'labcoat' && strip(0.6, 1.05, 0.4, 0.56)) ctx.stroke();
    }
    if (O.style === 'armor') {
      for (const h of [0.08, 0.28, 0.48, 0.68]) {
        ctx.fillStyle = shade(base, h * 0.25);
        ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * (h + 0.17), wb * 2.4, 0.075 * M);
        ctx.beginPath();
        ctx.moveTo(-wb * 1.2, y0 + (y1 - y0) * h);
        ctx.lineTo(wb * 1.2, y0 + (y1 - y0) * h);
        ctx.stroke();
        for (let i = 0; i < 12; i++) dotAt((i / 12) * Math.PI * 2, h + 0.09, 0.011, accent);
      }
    }
    if (O.style === 'uniform') {
      seam(0, 0.2, 1);
      vee(0.12, 0.6, shade(base, -0.25));
      ctx.fillStyle = INK;
      ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * 0.24, wb * 2.4, 0.045 * M);
      for (const h of [0.78, 0.62, 0.46]) dotAt(0.1, h, 0.011, accent);
      dotAt(0.62, 0.72, 0.026, accent);
      if (strip(-0.85, -0.4, 0.58, 0.7)) ctx.stroke();
    }
    if (O.style === 'overalls') {
      ctx.fillStyle = accent;
      ctx.fillRect(-wb * 1.2, y1 - 4, wb * 2.4, (y0 - y1) * 0.64 + 4);
      ctx.strokeRect(-wb * 1.3, y1 - 40, wb * 2.6, (y0 - y1) * 0.64 + 40);
      if (strip(-0.6, 0.6, 0.34, 0.72)) {
        ctx.fillStyle = base;
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = base;
      ctx.lineWidth = line * 1.6;
      for (const az of [-0.5, 0.5, Math.PI - 0.5, Math.PI + 0.5]) seam(az, 0.36, 1.02);
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * 0.5;
      dotAt(-0.5, 0.7, 0.014, '#f2c33d');
      dotAt(0.5, 0.7, 0.014, '#f2c33d');
    }
    if (O.style === 'sash') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      const s = Math.cos(phi) >= 0 ? 1 : -1;
      ctx.moveTo(-wb * s, y1 + H * 0.08);
      ctx.lineTo(-wb * s, y1 + H * 0.26);
      ctx.lineTo(wb * s, y0 - H * 0.08);
      ctx.lineTo(wb * s, y0 - H * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (O.style === 'apron') {
      if (strip(-0.95, 0.95, -0.02, 0.72)) {
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.stroke();
      }
      seam(-0.8, 0.72, 1);
      seam(0.8, 0.72, 1);
      if (strip(-0.42, 0.42, 0.18, 0.4)) ctx.stroke();
    }
    const painters = clothPainters(look);
    if (mine?.paint || painters.length) {
      /** Walk round the body in small steps, and stop at the edge of what can be seen. */
      const walk = (pts: [number, number][]) => {
        const out: { x: number; y: number; z: number }[] = [];
        pts.forEach((p, i) => {
          const q = pts[i - 1];
          const n = q ? Math.max(1, Math.ceil(Math.abs(p[0] - q[0]) / 0.12)) : 1;
          for (let k = q ? 1 : n; k <= n; k++) out.push(q ? at(lerp(q[0], p[0], k / n), lerp(q[1], p[1], k / n)) : at(p[0], p[1]));
        });
        return out;
      };
      const cloth: ClothBrush = {
        color: base, accent, options: look.outfit,
        band: (h0, h1, color) => {
          ctx.fillStyle = color;
          ctx.fillRect(-wb * 1.3, y0 + (y1 - y0) * h1, wb * 2.6, (y1 - y0) * (h0 - h1));
        },
        patch: (pts, color, w = 0.8) => {
          const ring = walk([...pts, pts[0]]);
          if (!ring.some((p) => p.z > 0.02)) return;
          ctx.beginPath();
          // Points round the back are pushed out to the side.
          // The edge where the cloth comes into sight again: that of the nearest point one can see.
          const edgeOf = (i: number) => {
            for (let k = 1; k < ring.length; k++) for (const j of [i + k, i - k]) { const p = ring[(j + ring.length * 2) % ring.length]; if (p.z >= 0) return Math.sign(p.x || 1); }
            return Math.sign(ring[i].x || 1);
          };
          ring.forEach((p, i) => ctx.lineTo(p.z >= 0 ? p.x : edgeOf(i) * wb * 1.25, p.y));
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = line * 0.62 * w || 1e-4;
          ctx.stroke();
        },
        line: (pts, color = INK, w = 0.8) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = line * 0.62 * w || 1e-4;
          ctx.beginPath();
          let on = false;
          for (const p of walk(pts)) {
            if (p.z < 0) { on = false; continue; }
            if (on) ctx.lineTo(p.x, p.y);
            else ctx.moveTo(p.x, p.y);
            on = true;
          }
          ctx.stroke();
        },
        dot: (az, h, r, color, w = 0) => {
          dotAt(az, h, r, color);
          if (w > 0 && at(az, h).z >= 0.1) ctx.strokeStyle = INK, ctx.lineWidth = line * 0.62 * w, ctx.stroke();
        },
        art: (az, h, size, draw) => {
          const p = at(az, h);
          if (p.z < 0.08) return;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.scale(size * M * p.z, size * M);
          draw(ctx);
          ctx.restore();
        },
      };
      mine?.paint?.(cloth);
      for (const p of painters) p.paint({ ...cloth, ...p.info });
    }
    ctx.globalAlpha = shading;
    ctx.fillStyle = g;
    ctx.fillRect(-wb * 1.3, y1 - 20, wb * 2.6, H * 1.3);
    ctx.fillStyle = 'rgba(15,8,30,0.26)';
    ctx.beginPath();
    ctx.ellipse(0, y1 + 0.015 * M, wt * 1.2, 0.06 * M, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    path();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
    ctx.restore();
  };

  // ------------------------------------------------------------ head
  /** With `only`, nothing but a hat, wherever it is. */
  const drawHead = (only?: { at: Vec3; turn: Vec3; look: Look; name: string; half?: 'behind' }) => {
    const c0 = px(only?.at ?? pose.headCenter);
    // A lying head is tipped over in the picture, so its angles are measured as the viewer sees them.
    const lies = pose.tipped ? headSeen(pose.headYaw, pose.headPitch, pose.headRoll, view.yaw) : null;
    const real = lies ? lies.turn : wrap(pose.headYaw - view.yaw);
    const phi = towardViewer(real);
    const pop = 1 + pose.headPop;
    const R = b.head * M * scale * pop;
    const wideR = b.headWide ?? 1;
    const tallR = b.headTall ?? 1;
    const square = clamp(b.headSquare ?? 0, 0, 1);
    const rx = R * 0.985;
    const ry = R;
    // The drawn face stays readable from the side of the feet and from behind the pillow, as it does when somebody turns.
    const pitch = (lies ? lies.nod * 0.55 : pose.headPitch) + (only?.turn[0] ?? 0);
    ctx.save();
    ctx.translate(c0.x, c0.y);
    // A hat that turns over in the air: seen from the side it turns less, but a whole turn is a whole turn from everywhere.
    const rolled = only?.turn[2] ? Math.atan2(Math.sin(only.turn[2]) * Math.cos(real), Math.cos(only.turn[2])) : 0;
    ctx.rotate(lies ? -lies.tip : Math.sin(real) * pitch * 0.75 - pose.headRoll * Math.cos(real) - rolled);
    const nod = pitch * Math.cos(real) * 0.8;
    /** A spot on the head: azimuth from the nose, elevation from the ears. */
    const at = (az: number, el: number, r = 1) => {
      const a = phi + az;
      const e = el - nod * Math.cos(az);
      const k = square ? r * boxy([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], square) : r;
      return { x: rx * k * Math.cos(e) * Math.sin(a), y: -ry * k * Math.sin(e), z: Math.cos(e) * Math.cos(a) };
    };
    // A boxy head looks wider when seen from its corner.
    let W = rx;
    if (square) for (let i = 0; i < 48; i++) W = Math.max(W, at((i / 48) * Math.PI * 2, 0).x);
    const bow = 1 - square * 0.82;
    const rim = (t: number, r = 1): P2 => {
      const [c, s] = [Math.cos(t), Math.sin(t)];
      return { x: Math.sign(c) * Math.abs(c) ** bow * W * r, y: Math.sign(s) * Math.abs(s) ** bow * ry * r };
    };
    const oval = () => {
      ctx.beginPath();
      if (!square) return ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      for (let i = 0; i < 72; i++) {
        const p = rim((i / 72) * Math.PI * 2);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
    };
    /** Built-in hair and hats are drawn on a round head, then stretched to this one. */
    const stretch = (on: boolean) => {
      if (wideR !== 1 || tallR !== 1) ctx.scale(on ? wideR : 1 / wideR, on ? tallR : 1 / tallR);
    };
    const own = (only ? wornParts(only.look, b).filter((w) => w.name === only.name) : worn).filter((w) => w.on === 'head').map((w) => ({
      w,
      brush: brushFor(ctx, w, { R, line, ink: INK, pose, look, turn: phi, at: (az, el, r = 1) => { const p = at(az, el, r); return { x: p.x * wideR, y: p.y * tallR, z: p.z }; } }),
      project: (p: Vec3) => {
        const n = turn3(turn3(p, [nod, 0, 0]), [0, phi, 0]);
        return { x: (n[0] / b.head) * R, y: (-n[1] / b.head) * R, z: (n[2] / b.head) * R };
      },
    }));
    const drawOwn = (half: 'behind' | 'front', hair: boolean) => {
      for (const o of own) if ((o.w.info.options === look.hair) === hair) drawWorn(o.w, half, o.brush, o.project);
    };
    /** Everything above a line around the head, as the viewer sees it. */
    const above = (edge: (az: number) => number, r: number, wobble?: (i: number) => number, fine = 1) => {
      ctx.beginPath();
      const n = 36 * fine;
      let first: P2 | null = null;
      let last: P2 = { x: 0, y: 0 };
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / n;
        const p = at(wrap(a - phi), edge(wrap(a - phi)) + (wobble ? wobble(i / fine) : 0), r);
        if (first) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y), (first = p);
        last = p;
      }
      const a1 = Math.atan2(last.y / ry, last.x / rx);
      const a0 = Math.atan2(first!.y / ry, first!.x / rx);
      if (!square) ctx.ellipse(0, 0, rx * r, ry * r, 0, a1, a0 <= a1 ? a0 : a0 - Math.PI * 2, true);
      else {
        const un = (p: P2) => Math.atan2(Math.sign(p.y) * Math.abs(p.y / ry) ** (1 / bow), Math.sign(p.x) * Math.abs(p.x / W) ** (1 / bow));
        const [t1, t0] = [un(last), un(first!)];
        const end = t0 <= t1 ? t0 : t0 - Math.PI * 2;
        for (let i = 0; i <= 30; i++) {
          const p = rim(lerp(t1, end, i / 30), r);
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.closePath();
    };
    const inked = (fill: string, w = 0.85) => {
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * w;
      ctx.stroke();
    };
    const H = look.hair;
    const back = Math.cos(phi) < 0;
    if (only) {
      drawOwn(only.half ?? 'front', false);
      if (!only.half && only.look.hat.style === only.name && !custom('hat', only.name)) stretch(true), drawHat(at, above, inked, R, phi, only.look.hat);
      ctx.restore();
      return;
    }

    drawOwn('behind', false);
    drawOwn('behind', true);
    stretch(true);
    // Hair and hat parts behind the head
    if (H.style === 'afro') {
      ctx.beginPath();
      for (let i = 0; i <= 44; i++) {
        const a = (i / 44) * Math.PI * 2;
        const r = R * (1.3 + 0.05 * Math.sin(i * 2.9));
        ctx.lineTo(Math.cos(a) * r, -R * 0.22 + Math.sin(a) * r * 0.95);
      }
      ctx.closePath();
      inked(H.color);
    }
    if (H.style === 'ponytail' && !back) drawTail(at, R, H.color, inked);
    // Pigtails on the far side of the head come first, those on the near side last.
    const pigtails = (near: boolean) => { if (H.style === 'pigtails') for (const k of [-1, 1]) if (at(k * PIGTAIL[0], PIGTAIL[1]).z > 0 === near) drawPigtail(at, R, H, k, phi, inked); };
    pigtails(false);
    if (H.style === 'bun' || H.style === 'long') {
      const p = at(Math.PI, H.style === 'bun' ? 1.0 : -0.35, H.style === 'bun' ? 1.2 : 1);
      if (!back) {
        ctx.beginPath();
        if (H.style === 'bun') ctx.arc(p.x + pose.hairLag * R * 0.15, p.y, R * 0.3, 0, Math.PI * 2);
        else ctx.ellipse(p.x * 0.45, R * 0.42, R * 0.92, R * 0.95, 0, 0, Math.PI * 2);
        inked(H.color);
      }
    }

    oval();
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const g = ctx.createRadialGradient(lit * R * 0.32, -R * 0.3, R * 0.5, lit * R * 0.1, -R * 0.08, R * 1.22);
    g.addColorStop(0, 'rgba(150,120,170,0)');
    g.addColorStop(0.66, 'rgba(160,125,165,0.07)');
    g.addColorStop(1, 'rgba(110,80,140,0.5)');
    ctx.fillStyle = g;
    ctx.globalAlpha = shading;
    ctx.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
    ctx.globalAlpha = 1;
    stretch(false);
    paintFace(ctx, { face: pose.face, look, R, line: faceLine, lit, frame: pose.frame, at: (az, el, r) => { const p = at(az, el, r); return { x: p.x * wideR, y: p.y * tallR, z: p.z }; } });
    stretch(true);
    if (H.style !== 'none' && H.style !== 'bald' && !custom('hair', H.style)) {
      const wave = H.style === 'curly' ? (i: number) => Math.sin(i * 1.9) * 0.09 : (i: number) => Math.sin(i * 1.3) * 0.025;
      const front = 0.62;
      const comb = combOf(H);
      const edge = (az: number) => {
        const a = Math.abs(az);
        // Long hair frames the face in a curve and falls behind the cheek. As a straight line from the forehead to the jaw it cut the head in two.
        if (H.style === 'long') { const u = clamp((a - 0.88) / 0.46, 0, 1); return lerp(front, -1.25, u * u * (3 - 2 * u)); }
        const side = -0.12;
        if (comb && a < 1.35) return combedLine(az * comb, side, combTop(look));
        // Behind the ears it goes down to the nape. Higher up, the back of a head was half white and looked like a helmet.
        return a < 0.75 ? front : a < 1.35 ? lerp(front, side, (a - 0.75) / 0.6) : lerp(side, NAPE, clamp((a - 1.35) / 0.75, 0, 1));
      };
      above(edge, 1, wave, H.style === 'long' ? 3 : 1);
      inked(H.color, 0.6);
      ctx.strokeStyle = shade(H.color, 0.22);
      ctx.lineWidth = line * 0.35;
      if (comb) for (const h of [0.2, 0.42, 0.64]) {
        // The strokes of the comb run from the parting over to the side.
        ctx.beginPath();
        let on = false;
        for (let i = 0; i <= 10; i++) {
          const az = lerp(-0.4, 1.15, i / 10);
          const p = at(az * comb, combedLine(az, -0.12) + h * (0.62 - 0.02 * i) + 0.05);
          if (p.z <= 0) continue;
          if (on) ctx.lineTo(p.x, p.y);
          else ctx.moveTo(p.x, p.y);
          on = true;
        }
        ctx.stroke();
      }
      else for (const az of [-0.7, -0.2, 0.35]) {
        const p = at(az, 0.95);
        const q = at(az + 0.12, 0.74);
        if (p.z < 0) continue;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }
    if (H.style === 'bald' && !fringed(H)) {
      // Without `fringe` it stays at three round tufts.
      ctx.fillStyle = H.color;
      for (const az of [-1.75, 1.75, Math.PI]) {
        const p = at(az, 0.02);
        if (p.z < -0.35) continue;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, R * (az === Math.PI ? 0.8 : 0.24), R * 0.3, 0, 0, Math.PI * 2);
        inked(H.color, 0.6);
      }
    }
    ctx.restore();
    oval();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 1.12;
    ctx.stroke();
    if (H.style === 'bald' && fringed(H)) {
      // It stands out a little from the head. What one sees of it is worked out from where one looks, so it turns with the head and never jumps.
      const [from, to] = [wrap(phi) - FRINGE, wrap(phi) + FRINGE];
      const parts = [[-Math.PI / 2, Math.min(from, Math.PI / 2)], [Math.max(to, -Math.PI / 2), Math.PI / 2]].filter(([a0, a1]) => a1 - a0 > 0.01);
      for (const [a0, a1] of parts) {
        const n = 90;
        const edge = (k: number) => { const az = wrap(lerp(a0, a1, k / n) - phi); return { az, ...fringeAt(az) }; };
        const side = (e: ReturnType<typeof edge>, up: boolean) => { for (let q = 1; q < 12; q++) { const v = up ? q / 12 : 1 - q / 12; const p = at(e.az, lerp(e.low, e.high, v), 1 + 0.1 * e.full * Math.sin(Math.PI * v) ** 0.6); ctx.lineTo(p.x, p.y); } };
        ctx.beginPath();
        for (let k = 0; k <= n; k++) { const e = edge(k); const p = at(e.az, e.high, 1.01); ctx.lineTo(p.x, p.y); }
        side(edge(n), false);
        for (let k = n; k >= 0; k--) { const e = edge(k); const p = at(e.az, e.low + 0.03 * Math.sin(e.az * 13) * e.full, 1.01); ctx.lineTo(p.x, p.y); }
        side(edge(0), true);
        ctx.closePath();
        inked(H.color, 0.85);
      }
      ctx.strokeStyle = shade(H.color, 0.22);
      ctx.lineWidth = line * 0.35;
      for (const az of [-2.75, -2.3, -1.95, 1.95, 2.3, 2.75]) {
        const e = fringeAt(az);
        const [p, q] = [at(az, lerp(e.low, e.high, 0.84)), at(az * 1.03, lerp(e.low, e.high, 0.42))];
        if (p.z < 0.15) continue;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }
    if (H.style === 'bun' && back) {
      const p = at(Math.PI, 0.8, 1.05);
      ctx.beginPath();
      ctx.arc(p.x, p.y, R * 0.3, 0, Math.PI * 2);
      inked(H.color);
    }
    if (H.style === 'spiky') {
      ctx.beginPath();
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI * (0.08 + (0.84 * i) / n);
        ctx.lineTo(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98);
        if (i === n) break;
        const m = a - (Math.PI * 0.42) / n;
        ctx.lineTo(Math.cos(m + 0.06) * R * 1.3, Math.sin(m + 0.06) * R * 1.3);
      }
      const inner = Math.PI * 0.08;
      ctx.ellipse(0, 0, R * 0.9, R * 0.78, 0, -Math.PI + inner, -inner, false);
      ctx.closePath();
      inked(H.color, 0.8);
    }
    if (H.style === 'ponytail' && back) drawTail(at, R, H.color, inked);
    pigtails(true);
    if (own.length) {
      stretch(false);
      drawOwn('front', true);
      stretch(true);
    }
    if (!custom('hat', look.hat.style)) drawHat(at, above, inked, R, phi);
    if (look.headset) {
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.05, R * 1.07, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * 2;
      ctx.stroke();
      for (const s of [-1, 1]) {
        const p = at(s * 1.5, 0.02, 1.02);
        if (p.z < -0.25) continue;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, R * 0.13, R * 0.22, 0, 0, Math.PI * 2);
        inked('#3c4660', 0.8);
      }
    }
    drawSweat(R);
    stretch(false);
    drawOwn('front', false);
    ctx.restore();
  };

  const drawTail = (at: At, R: number, color: string, inked: (fill: string, w?: number) => void) => {
    const p = at(Math.PI, 0.35, 1.02);
    const swing = p.x + Math.sign(p.x || 1) * R * 0.22 + pose.hairLag * R * 0.5;
    ctx.beginPath();
    ctx.moveTo(p.x - R * 0.1, p.y - R * 0.12);
    ctx.quadraticCurveTo(swing + R * 0.3 * Math.sign(p.x || 1), p.y + R * 0.1, swing, p.y + R * 1.05);
    ctx.quadraticCurveTo(swing - R * 0.32 * Math.sign(p.x || 1), p.y + R * 0.5, p.x - R * 0.12 * Math.sign(p.x || 1), p.y + R * 0.16);
    ctx.closePath();
    inked(color, 0.85);
  };

  /** One of two: a coloured band at the head, then a full lock that swings out and hangs to the shoulder. */
  const drawPigtail = (at: At, R: number, H: Hair, k: number, phi: number, inked: (fill: string, w?: number) => void) => {
    const p = at(k * PIGTAIL[0], PIGTAIL[1], 1.04);
    // Out to the side as the viewer sees it; one that points at the viewer hangs straight.
    const out = Math.sin(phi + k * PIGTAIL[0]);
    const sway = pose.hairLag * R * 0.35;
    const [x, y] = [p.x + out * R * 0.12, p.y];
    const w = R * 0.27;
    const mid = x + out * R * 0.34 + sway * 0.5;
    const tip = x + out * R * 0.2 + sway;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.35, y);
    ctx.bezierCurveTo(mid - w * 1.15, y + R * 0.05, mid - w * 1.1, y + R * 0.62, tip, y + R * 0.98);
    ctx.bezierCurveTo(mid + w * 1.1, y + R * 0.72, mid + w * 1.25, y + R * 0.02, x + w * 0.35, y - R * 0.02);
    ctx.closePath();
    inked(H.color, 0.85);
    ctx.beginPath();
    ctx.ellipse(x, y + R * 0.02, R * 0.13, R * 0.12, 0, 0, Math.PI * 2);
    inked(H.tie ?? look.outfit.accent ?? shade(look.outfit.color, 0.1), 0.7);
  };

  const drawHat = (
    at: At,
    above: (edge: (az: number) => number, r: number, wobble?: (i: number) => number) => void,
    inked: (fill: string, w?: number) => void,
    R: number,
    phi: number,
    T: Hat = look.hat,
  ) => {
    if (T.style === 'none') return;
    const accent = T.accent ?? shade(T.color, -0.35);
    const tilt = pose.hairLag * 0.12;
    ctx.save();
    ctx.rotate(tilt);
    const band = (el0: number, el1: number, r: number, fill: string) => {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const p = at(wrap(-Math.PI / 2 + (Math.PI * i) / 24 - phi), el0, r);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      for (let i = 24; i >= 0; i--) {
        const p = at(wrap(-Math.PI / 2 + (Math.PI * i) / 24 - phi), el1, r);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      inked(fill, 0.75);
    };
    /** A flat brim seen slightly from above. */
    const brim = (el: number, r: number, fill: string) => {
      const y = at(0, el, 1).y * 0.5 + at(Math.PI, el, 1).y * 0.5;
      ctx.beginPath();
      ctx.ellipse(0, y, R * r, R * 0.17, 0, 0, Math.PI * 2);
      inked(fill, 0.9);
      return y;
    };
    const sheen = () => {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.ellipse(lit * R * 0.5, -R * 0.95, R * 0.26, R * 0.42, lit * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(10,5,30,0.24)';
      ctx.fillRect(lit < 0 ? R * 0.35 : -R * 1.5, -R * 2, R * 1.15, R * 3);
      ctx.restore();
    };
    if (T.style === 'cap') {
      const visor = () => {
        ctx.beginPath();
        const n = 14;
        for (let i = 0; i <= n; i++) {
          const p = at(-0.95 + (1.9 * i) / n, 0.56, 1.03);
          if (i) ctx.lineTo(p.x, p.y);
          else ctx.moveTo(p.x, p.y);
        }
        for (let i = n; i >= 0; i--) {
          const a = -0.95 + (1.9 * i) / n;
          const p = at(a, 0.45, 1.1 + 0.52 * Math.cos(a * 1.35));
          ctx.lineTo(p.x, p.y + Math.max(0, p.z) * R * 0.02);
        }
        ctx.closePath();
        inked(accent, 0.9);
      };
      if (Math.cos(phi) < 0) visor();
      above(() => 0.56, 1.05);
      inked(T.color, 1);
      above(() => 0.56, 1.05);
      sheen();
      if (Math.cos(phi) >= 0) visor();
    } else if (T.style === 'beanie') {
      above(() => 0.45, 1.06);
      inked(T.color, 1);
      ctx.save();
      above(() => 0.45, 1.06);
      ctx.clip();
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 0.35;
      for (let i = 0; i < 16; i++) {
        const az = (i / 16) * Math.PI * 2;
        const p = at(az, 0.45, 1.06);
        if (p.z < 0) continue;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x * 0.8, -R * 0.95, 0, -R * 1.08);
        ctx.stroke();
      }
      ctx.restore();
      band(0.36, 0.6, 1.08, shade(T.color, 0.1));
    } else if (T.style === 'bowler') {
      above(() => 0.52, 1.14);
      inked(T.color, 1);
      above(() => 0.52, 1.14);
      sheen();
      band(0.5, 0.66, 1.13, accent);
      brim(0.5, 1.32, T.color);
    } else if (T.style === 'tophat') {
      const y = brim(0.55, 1.3, accent);
      ctx.beginPath();
      ctx.moveTo(-R * 0.74, y - R * 0.02);
      ctx.lineTo(-R * 0.8, y - R * 0.98);
      ctx.quadraticCurveTo(0, y - R * 1.12, R * 0.8, y - R * 0.98);
      ctx.lineTo(R * 0.74, y - R * 0.02);
      ctx.quadraticCurveTo(0, y + R * 0.14, -R * 0.74, y - R * 0.02);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      ctx.beginPath();
      ctx.moveTo(-R * 0.745, y - R * 0.04);
      ctx.quadraticCurveTo(0, y + R * 0.12, R * 0.745, y - R * 0.04);
      ctx.lineTo(R * 0.76, y - R * 0.24);
      ctx.quadraticCurveTo(0, y - R * 0.08, -R * 0.76, y - R * 0.24);
      ctx.closePath();
      inked(accent, 0.7);
    } else if (T.style === 'police') {
      // The dark peak over the eyes.
      const peak = () => {
        ctx.beginPath();
        for (let i = 0; i <= 28; i++) { const j = i <= 14 ? i : 28 - i; const a = -0.85 + (1.7 * j) / 14; const p = i <= 14 ? at(a, 0.46, 1.04) : at(a, 0.33, 1.08 + 0.2 * Math.cos(a * 1.5)); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
        ctx.closePath();
        inked('#262a38', 0.9);
      };
      if (Math.cos(phi) < 0) peak();
      above(() => 0.5, 1.02);
      inked(accent, 0.9);
      const y = at(0, 0.62, 1).y;
      ctx.beginPath();
      ctx.moveTo(-R * 0.86, y);
      ctx.quadraticCurveTo(-R * 1.24, y - R * 0.3, -R * 1.02, y - R * 0.46);
      ctx.quadraticCurveTo(0, y - R * 0.78, R * 1.02, y - R * 0.46);
      ctx.quadraticCurveTo(R * 1.24, y - R * 0.3, R * 0.86, y);
      ctx.quadraticCurveTo(0, y + R * 0.16, -R * 0.86, y);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      band(0.42, 0.56, 1.03, accent);
      const p = at(0, 0.82, 1.04);
      if (p.z > -0.1) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, R * 0.12, 0, Math.PI * 2);
        inked('#f2c33d', 0.6);
      }
      if (Math.cos(phi) >= 0) peak();
    } else if (T.style === 'cowboy') {
      const y = at(0, 0.55, 1).y * 0.5 + at(Math.PI, 0.55, 1).y * 0.5;
      ctx.beginPath();
      ctx.moveTo(-R * 1.55, y - R * 0.2);
      ctx.quadraticCurveTo(0, y + R * 0.42, R * 1.55, y - R * 0.2);
      ctx.quadraticCurveTo(R * 0.9, y - R * 0.12, 0, y - R * 0.12);
      ctx.quadraticCurveTo(-R * 0.9, y - R * 0.12, -R * 1.55, y - R * 0.2);
      ctx.closePath();
      inked(T.color, 1);
      ctx.beginPath();
      ctx.moveTo(-R * 0.82, y + R * 0.02);
      ctx.bezierCurveTo(-R * 0.86, y - R * 0.7, -R * 0.5, y - R * 0.86, 0, y - R * 0.62);
      ctx.bezierCurveTo(R * 0.5, y - R * 0.86, R * 0.86, y - R * 0.7, R * 0.82, y + R * 0.02);
      ctx.quadraticCurveTo(0, y + R * 0.2, -R * 0.82, y + R * 0.02);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      ctx.beginPath();
      ctx.moveTo(-R * 0.82, y);
      ctx.quadraticCurveTo(0, y + R * 0.18, R * 0.82, y);
      ctx.lineTo(R * 0.83, y - R * 0.16);
      ctx.quadraticCurveTo(0, y + R * 0.02, -R * 0.83, y - R * 0.16);
      ctx.closePath();
      inked(accent, 0.6);
    } else if (T.style === 'hardhat') {
      above(() => 0.46, 1.12);
      inked(T.color, 1);
      above(() => 0.46, 1.12);
      sheen();
      const p = at(0, 0.5, 1.12);
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 2.2;
      ctx.beginPath();
      ctx.moveTo(p.x * 0.6, p.y - R * 0.12);
      ctx.quadraticCurveTo(p.x * 0.4, -R * 1.1, 0, -R * 1.1);
      ctx.stroke();
      brim(0.44, 1.2, T.color);
    } else if (T.style === 'crown') {
      ctx.beginPath();
      const y = at(0, 0.62, 1).y;
      ctx.moveTo(-R * 0.76, y);
      for (let i = 0; i <= 4; i++) {
        ctx.lineTo(-R * 0.84 + i * R * 0.42, y - R * 0.66);
        if (i < 4) ctx.lineTo(-R * 0.63 + i * R * 0.42, y - R * 0.34);
      }
      ctx.lineTo(R * 0.76, y);
      ctx.quadraticCurveTo(0, y + R * 0.2, -R * 0.76, y);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      for (const az of [-0.7, 0, 0.7]) {
        const p = at(az, 0.72, 1);
        if (p.z < 0.05) continue;
        ctx.beginPath();
        ctx.arc(p.x, y - R * 0.1, R * 0.075, 0, Math.PI * 2);
        inked(accent, 0.5);
      }
    } else if (T.style === 'chef') {
      const y = at(0, 0.6, 1).y;
      ctx.beginPath();
      ctx.moveTo(-R * 0.76, y - R * 0.2);
      ctx.bezierCurveTo(-R * 1.5, y - R * 0.5, -R * 0.95, y - R * 1.15, -R * 0.42, y - R * 0.95);
      ctx.bezierCurveTo(-R * 0.2, y - R * 1.35, R * 0.2, y - R * 1.35, R * 0.42, y - R * 0.95);
      ctx.bezierCurveTo(R * 0.95, y - R * 1.15, R * 1.5, y - R * 0.5, R * 0.76, y - R * 0.2);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      band(0.5, 0.82, 1.02, shade(T.color, -0.06));
    } else if (T.style === 'headband') {
      band(0.42, 0.62, 1.03, T.color);
      const p = at(Math.PI, 0.5, 1.03);
      if (Math.abs(p.x) > R * 0.25 || p.z > 0) {
        const s = Math.sign(p.x || 1);
        for (const k of [0.15, 0.42]) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo(p.x + s * R * 0.3, p.y + R * k * 0.4, p.x + s * R * (0.55 + pose.hairLag * 0.3), p.y + R * k);
          ctx.lineTo(p.x + s * R * 0.42, p.y + R * (k + 0.13));
          ctx.closePath();
          inked(T.color, 0.6);
        }
      }
    } else if (T.style === 'turban') {
      above((az) => 0.4 + 0.12 * Math.cos(az), 1.13);
      inked(T.color, 1);
      ctx.save();
      above((az) => 0.4 + 0.12 * Math.cos(az), 1.13);
      ctx.clip();
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 0.45;
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const p = at(s * 1.4, 0.45 + i * 0.2, 1.12);
          const q = at(0, 0.75 + i * 0.22, 1.12);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo((p.x + q.x) / 2, Math.min(p.y, q.y) - R * 0.1, q.x, q.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  };

  const drawSweat = (R: number) => {
    const s = clamp(pose.face.sweat, 0, 1);
    if (s < 0.05) return;
    const x = lit * R * 0.74;
    const y = -R * 0.2 + ((pose.frame * 0.012) % 0.3) * R;
    ctx.beginPath();
    ctx.moveTo(x, y - R * 0.17 * s);
    ctx.quadraticCurveTo(x + R * 0.12 * s, y + R * 0.02, x, y + R * 0.1 * s);
    ctx.quadraticCurveTo(x - R * 0.12 * s, y + R * 0.02, x, y - R * 0.17 * s);
    ctx.fillStyle = '#8fd4ff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 0.5;
    ctx.stroke();
  };

  // ------------------------------------------------------------ back to front
  const legs: ('L' | 'R')[] = depth(pose.legL.a) + depth(pose.footL.ankle) * 0.2 < depth(pose.legR.a) + depth(pose.footR.ankle) * 0.2 ? ['L', 'R'] : ['R', 'L'];
  const arms: ('L' | 'R')[] = depth(pose.armL.end) < depth(pose.armR.end) ? ['L', 'R'] : ['R', 'L'];
  const F = torsoFrame(pose);
  const bodyPoint = (p: Vec3): Vec3 => add(F.at, add(mul(F.x, p[0] * F.fat), add(mul(F.y, p[1] * F.tall), mul(F.z, p[2] * F.fat))));
  let hanging: ReturnType<typeof drape> | null = null;
  const hang = (p: Vec3) => {
    const q = (hanging ??= drape(pose, F, trouserRadius(art)))(p);
    const s = px(q.at);
    return { x: s.x, y: s.y, z: (depth(q.at) - depth(q.core)) * M, deep: depth(q.at) * M, core: depth(q.core) * M };
  };
  const loosely = trailOf(pose, F);
  /** Capes and scarf ends of a rider. */
  const trail: Trailed | null = loosely && ((t) => {
    const put = loosely(t);
    return (p) => { const q = put(p); const s = px(q); return { x: s.x, y: s.y, z: depth(q) * M }; };
  });
  const bodyParts = (half: 'behind' | 'front') => {
    for (const w of worn) {
      if (w.on !== 'body') continue;
      const project = (p: Vec3) => {
        const q = bodyPoint(p);
        const s = px(q);
        return { x: s.x, y: s.y, z: depth(q) * M };
      };
      drawWorn(w, half, brushFor(ctx, w, { R: M * scale, line, ink: INK, pose, look, turn: wrap(pose.torsoYaw - view.yaw), at: (az, h, off) => project(w.info.on(az, h, off)) }), project, hang, trail);
    }
  };
  /** The loose cloth of a rider, on a card of its own before the animal. */
  const clothBefore = (side?: 1 | -1, beyond?: number) => {
    for (const w of worn) if (w.on === 'body' && !w.def.draw && !w.def.behind) {
      const s = partSculpt(w, b, true);
      if (s?.hangs || s?.trails) drawWorn(w, 'front', undefined as never, (p) => ({ ...px(bodyPoint(p)), z: 0 }), hang, trail, side ?? 0, beyond);
    }
  };
  if (o.only === 'croup') {
    if (saddleOf(pose)) clothBefore(undefined, (o.beyond ?? 0) * M);
    return;
  }
  if (o.only === 'L' || o.only === 'R') {
    // The leg comes out from under the clothes: nothing of it is drawn above their hem.
    const cloth = worn.some((w) => w.on === 'body' && partSculpt(w, b, true)?.hangs) ? 0.07 : 0.03;
    const down = px(add(pose.hips, mul(F.y, -cloth)));
    const [t0, t1] = [px(pose.hips), px(pose.torsoTop)];
    const long = Math.max(1, Math.hypot(t1.x - t0.x, t1.y - t0.y));
    const [ux, uy] = [(t1.x - t0.x) / long, (t1.y - t0.y) / long];
    const far = ctx.canvas.width + H0;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(down.x - uy * far, down.y + ux * far);
    ctx.lineTo(down.x + uy * far, down.y - ux * far);
    ctx.lineTo(down.x + uy * far - ux * far, down.y - ux * far - uy * far);
    ctx.lineTo(down.x - uy * far - ux * far, down.y + ux * far - uy * far);
    ctx.closePath();
    ctx.clip();
    drawLeg(o.only);
    ctx.restore();
    // On an animal the clothes fall over the leg on this side, before its flank.
    if (saddleOf(pose)) {
      ctx.save();
      ctx.beginPath();
      // From the top edge of the saddle down: the body behind this card is hidden there.
      const low = px(pose.hips).y - 0.035 * M;
      ctx.rect(-far, low, far * 3, far * 3);
      ctx.clip();
      clothBefore(o.only === 'L' ? 1 : -1);
      ctx.restore();
    }
    return;
  }
  // Cloth in the hands, or half put on, goes between the parts of the body by its distance from us.
  const loose = (pose.held ?? []).filter((h) => h.shows(pose.frame));
  const eye0 = eyeFrom(pose.hips);
  const cloth: (Piece & { of: unknown })[] = loose.filter((h) => h.kind !== 'hat').flatMap((h) => {
    const on = h.at(pose.frame, '2d').worn;
    return pieces(ctx, surfaces(h, pose.frame, '2d', F.z, M > 300), {
      project: (p) => { const t = px(p); return { x: t.x, y: t.y, z: dot(sub(p, pose.hips), eye0) * M }; },
      nearer: (d) => dot(d, eye0) > 0,
      m: M, line: line, ink: INK, lit, shade: shading, soft: 1 - 0.75 * on, shadow: o.shadow,
      picture: h.kind === 'clothes' ? (s) => pictureOf(s, (c) => h.paint(c, { ...art, shading: 0 })) : undefined,
    }).map((c) => ({ ...c, of: h }));
  });
  const hats = loose.filter((h) => h.kind === 'hat').map((h) => ({ ...h.hatAt(pose.frame, pose), look: h.dressOf(look, pose.frame, true), name: h.name, fists: h.fistsAt(pose.frame) }));
  const holds = new Set([...loose.filter((h) => h.kind !== 'hat').flatMap((h) => h.at(pose.frame, '2d').fists), ...hats.flatMap((h) => h.fists)].filter((s) => dot(sub((s === 'L' ? pose.armL : pose.armR).end, pose.hips), eye0) > -0.02));
  const faceAt = dot(sub(pose.headCenter, pose.hips), eye0) + b.head * 0.5;
  cloth.sort((p, q) => p.z - q.z);
  const drape0 = (from: number, to: number, raised?: boolean) => drawPieces(ctx, cloth.filter((c) => !c.arm && c.z >= from && c.z < to && (raised === undefined || raised === !!c.raised)));
  drape0(-Infinity, 0);
  const gear = look.carry?.length ? gearIn(look, pose) : [];
  const worn2 = (layer: 'behind' | 'middle' | 'over') => { if (gear.length) inkGear({ ctx, pose, items: gear, n: view.n, px, M, line, ink: INK, lit, flat: shading < 0.05, shadow: o.shadow }, layer); };
  worn2('behind');
  bodyParts('behind');
  for (const s of arms) if (!handFront(s)) drawArm(s);
  if (!o.only) for (const s of legs) drawLeg(s);
  drawTorso();
  // Under a poncho or a shawl the near arms are covered too, down to its hem. A hand that reaches out is drawn in its place, from the elbow on.
  const cloak = wearing(look).some((w) => w.def.overArms);
  if (cloak) for (const s of arms) if (handFront(s)) drawArm(s);
  bodyParts('front');
  const nearArm = (s: 'L' | 'R') => {
    if (!cloak) return drawArm(s);
    const a = s === 'L' ? pose.armL : pose.armR;
    const out = sub(a.end, pose.hips);
    const up = dot(out, F.y);
    if (Math.hypot(...sub(out, mul(F.y, up))) < 0.27 && up < b.torso) return;
    const [p, q] = [px(a.mid), px(a.end)];
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const [ux, uy] = [(q.x - p.x) / l, (q.y - p.y) / l];
    const [cx, cy, D] = [p.x + (q.x - p.x) * 0.25, p.y + (q.y - p.y) * 0.25, 3 * M];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - uy * D, cy + ux * D); ctx.lineTo(cx + uy * D, cy - ux * D); ctx.lineTo(cx + uy * D + ux * D, cy - ux * D + uy * D); ctx.lineTo(cx - uy * D + ux * D, cy + ux * D + uy * D);
    ctx.closePath();
    ctx.clip();
    drawArm(s);
    ctx.restore();
  };
  const over = pose.blanket;
  if (!over) {
    const veil = Math.max(0, ...loose.filter((h) => h.kind === 'clothes').map((h) => h.at(pose.frame, '2d').worn));
    // On a body the light and shade lie on the cloth, and collars and belts on top, as on worn clothes.
    if (veil > 0 && !o.shadow) {
      drape0(0, faceAt, false);
      drawTorso(veil);
      drape0(0, faceAt, true);
    } else drape0(0, faceAt);
    for (const h of hats) if (h.on > 0.01) drawHead({ ...h, half: 'behind' });
    drawHead();
    worn2('middle');
    if (!cloth.length && !hats.length) {
      for (const s of arms) if (handFront(s)) nearArm(s);
      worn2('over');
      return;
    }
    // What the hands hold covers the arms behind it. The fists close round its edge, in front.
    for (const s of arms) if (handFront(s) && holds.has(s)) drawArm(s);
    drape0(faceAt, Infinity);
    for (const h of hats) {
      // Away from the head one sees its far side too, and into it.
      if (h.on <= 0.01) drawHead({ ...h, half: 'behind' });
      drawHead(h);
    }
    for (const s of arms) if (holds.has(s)) fistOf(s);
    for (const s of arms) if (handFront(s) && !holds.has(s)) drawArm(s);
    worn2('over');
    return;
  }
  if (!over.hides) drawHead();
  // The blanket is a real cloth behind this card. Whatever lies under it is taken away here, and what lies on it is drawn after.
  if (!o.shadow) {
    const { pos, idx, core } = over.sheet;
    const cols = over.sheet.cols;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = line * 1.5;
    ctx.beginPath();
    for (let i = 0; i < idx.length; i += 3) {
      const row = core[Math.floor(idx[i] / cols)];
      const p = [0, 1, 2].map((k): Vec3 => [pos[idx[i + k] * 3], pos[idx[i + k] * 3 + 1], pos[idx[i + k] * 3 + 2]]);
      const middle = mul(add(p[0], add(p[1], p[2])), 1 / 3);
      if (!over.hides && dot(sub(middle, row), view.n) < -0.05) continue;
      const q = p.map(px);
      // All pieces run the same way round, so that together they are one area.
      const turn = (q[1].x - q[0].x) * (q[2].y - q[0].y) - (q[1].y - q[0].y) * (q[2].x - q[0].x);
      if (turn < 0) q.reverse();
      ctx.moveTo(q[0].x, q[0].y);
      ctx.lineTo(q[1].x, q[1].y);
      ctx.lineTo(q[2].x, q[2].y);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // A leg in the air is not under the blanket.
    const up = pose.rest?.on.hold && pose.rest.w > 0.5 ? pose.rest.on.up : undefined;
    if (up) {
      const l = up === 'L' ? pose.legL : pose.legR;
      const bare = px(lerp3(l.a, l.end, 0.2));
      const tip = px(l.end);
      const [dx, dy] = [tip.x - bare.x, tip.y - bare.y];
      ctx.save();
      // Only the part beyond the blanket.
      ctx.beginPath();
      const far = 4;
      ctx.moveTo(bare.x - dy * far, bare.y + dx * far);
      ctx.lineTo(bare.x + dy * far, bare.y - dx * far);
      ctx.lineTo(bare.x + dy * far + dx * far, bare.y - dx * far + dy * far);
      ctx.lineTo(bare.x - dy * far + dx * far, bare.y + dx * far + dy * far);
      ctx.closePath();
      ctx.clip();
      drawLeg(up);
      ctx.restore();
    }
  }
  for (const s of arms) {
    if (!over.under[s]) drawArm(s);
    if (over.under[s] !== 'fist' || o.shadow || art.arms === false) continue;
    // Only the fist is seen, with its fingers round the edge.
    const h = px((s === 'L' ? pose.armL : pose.armR).end);
    const r = 0.037 * M * h.k * (art.handSize ?? 1);
    const skin = art.hands ?? (art.arms || INK);
    ctx.beginPath();
    ctx.arc(h.x, h.y, r, 0, Math.PI * 2);
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 0.7;
    ctx.stroke();
  }
}
