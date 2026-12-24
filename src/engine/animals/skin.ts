/** Draws an animal from its pose into one mesh: body, face, hair, parts and gear. The same mesh serves the ink and the solid style. */
import * as THREE from 'three';
import { add, clamp, dot, lerp, lerp3, mul, norm, seeded, sub, type Vec3 } from '../math.ts';
import { Sculpt, tone } from '../solid/sculpt.ts';
import { coatColor, ringAt, type AnimalDesign, type AnimalPart, type BoneName } from './design.ts';
import { gearOf, trunkAt } from './gear.ts';
import { COAT_ROWS, COAT_TALL, COAT_WIDE, Loft, type Hoop } from './loft.ts';
import { boneAt, cross, onBone, skinAt, stationAt, turnBone, type AnimalLeg, type AnimalPose, type Bone, type Station } from './pose.ts';

const hoop = (s: Station, t?: number): Hoop => ({ c: s.at, x: mul(s.x, s.half), u: mul(s.y, s.up), d: mul(s.y, s.down), t });
const share = (list: readonly number[], t: number): number => {
  const x = clamp(t, 0, 1) * (list.length - 1);
  const i = Math.min(list.length - 2, Math.floor(x));
  const k = x - i;
  return lerp(list[i], list[i + 1], k * k * (3 - 2 * k));
};
/** A smooth line through points. `n` steps between each two. */
export function smoothLine(p: Vec3[], n: number, tight = 0.5): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    const [m0, m1] = [mul(sub(c, a), tight * 0.8), mul(sub(d, b), tight * 0.8)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const [t2, t3] = [t * t, t * t * t];
      out.push([0, 1, 2].map((j) => (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m0[j] + (3 * t2 - 2 * t3) * c[j] + (t3 - t2) * m1[j]) as Vec3);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}
/**
 * Hoops along a line, with a round or flat section. `side` is the direction of its width. In a sharp bend the inner half is
 * drawn in, so that the rings never cut through each other and the skin does not turn inside out.
 */
function along(line: Vec3[], side: Vec3, wide: (t: number) => number, deep: (t: number) => number): Hoop[] {
  const n = line.length - 1;
  const dirs = line.map((_, i) => norm(sub(line[Math.min(n, i + 1)], line[Math.max(0, i - 1)])));
  let x = side;
  const inner: [number, number][] = [];
  const out = line.map((c, i) => {
    const dir = dirs[i];
    let s = sub(x, mul(dir, dot(x, dir)));
    if (dot(s, s) < 1e-6) s = cross(dir, [0, 1, 0]);
    x = norm(s);
    const y = cross(dir, x);
    const t = i / n;
    const r = deep(t);
    const [p, q] = [Math.max(0, i - 1), Math.min(n, i + 1)];
    const long = Math.max(1e-6, Math.hypot(...sub(line[q], line[p])));
    const bend = dot(sub(dirs[q], dirs[p]), y) / long;
    const room = Math.abs(bend) > 1e-6 ? 0.8 / Math.abs(bend) : Infinity;
    inner.push([bend > 0 ? Math.min(1, room / Math.max(1e-6, r)) : 1, bend < 0 ? Math.min(1, room / Math.max(1e-6, r)) : 1]);
    return { c, x: mul(x, wide(t)), y, r, t };
  });
  // Spread each narrow place over its neighbours, or it would be seen as a notch.
  return out.map(({ c, x: w, y, r, t }, i) => {
    const near = (k: 0 | 1) => Math.min(inner[i][k], 0.5 * (inner[Math.max(0, i - 1)][k] + 1), 0.5 * (inner[Math.min(n, i + 1)][k] + 1));
    return { c, x: w, u: mul(y, r * near(0)), d: mul(y, r * near(1)), t };
  });
}

/** The rings of the head in world space. */
export function headStations(pose: AnimalPose): Station[] {
  const { head: H } = pose;
  const h = pose.build.head;
  const z = pose.size;
  const n = 14;
  const [a, b] = [h.rings[0][0], h.rings[h.rings.length - 1][0]];
  return Array.from({ length: n + 1 }, (_, i) => {
    // Closer together at both ends, where the skull and the nose are round.
    const t = lerp(a, b, 0.5 - 0.5 * Math.cos((Math.PI * i) / n) * (1 - 0.3 * Math.sin((Math.PI * i) / n)));
    const [m, half, up, down] = ringAt(h.rings, t);
    return { at: onBone(H, 0, m * z, t * h.length * z), x: H.x, y: H.y, z: H.z, half: half * z, up: up * z, down: down * z };
  });
}
/** A spot on the head: place along the face and `v` round it. */
export function onHead(pose: AnimalPose, place: number, v: number, off = 0): { at: Vec3; out: Vec3 } {
  const h = pose.build.head;
  const z = pose.size;
  const [m, half, up, down] = ringAt(h.rings, place);
  return skinAt({ at: onBone(pose.head, 0, m * z, place * h.length * z), x: pose.head.x, y: pose.head.y, z: pose.head.z, half: half * z, up: up * z, down: down * z }, v, off);
}
/** The lower jaw, turned open about its hinge. */
export function jawBone(pose: AnimalPose): Bone {
  const h = pose.build.head;
  const z = pose.size;
  const [m, , , down] = ringAt(h.rings, h.jaw[0]);
  return turnBone({ ...pose.head, at: onBone(pose.head, 0, (m - down * 0.55) * z, h.jaw[0] * h.length * z) }, pose.jaw);
}
/** The bone a part sits on. */
export function boneOf(pose: AnimalPose, on: BoneName): Bone {
  if (on === 'head') return pose.head;
  if (on === 'jaw') return jawBone(pose);
  if (on === 'earL' || on === 'earR') return earBone(pose, on === 'earL' ? 1 : -1);
  if (on === 'neck') return stationAt(pose.neck, (pose.neck.length - 1) / 2);
  if (on === 'withers') return pose.withers;
  if (on === 'hips') return pose.hips;
  if (on === 'back') return stationAt(pose.trunk, (pose.trunk.length - 1) / 2);
  if (on === 'tail') return boneAt(pose.tail[0], sub(pose.tail[1], pose.tail[0]), pose.hips.y);
  return pose.legs.find((l) => on === `foot${l.name}`)?.foot ?? pose.hips;
}
function earBone(pose: AnimalPose, k: 1 | -1): Bone {
  const e = pose.build.ears;
  const spot = onHead(pose, e.at[0], 0.5 - k * e.at[1] * 0.25, -0.01 * pose.size);
  const [turn, spread] = k > 0 ? pose.ears.L : pose.ears.R;
  const H = pose.head;
  // `z` runs up along the ear, `y` out of its open side.
  const out = e.out + spread;
  const dir = add(add(mul(H.y, Math.sin(e.up) * Math.cos(out)), mul(H.x, k * Math.sin(out))), mul(H.z, -Math.cos(e.up) * Math.cos(out)));
  // The fan of an elephant hangs beside the head and is open to the front; others open to the nose.
  const open = e.shape === 'fan' ? add(H.y, mul(H.x, k * 0.3)) : add(H.z, mul(H.x, k * 0.55));
  const b = boneAt(spot.at, dir, open);
  return turnBone(b, -turn);
}

/** Rounds the hairpins of a folded leg. Where the line bends little, it stays as it is. */
export function unfold(line: Vec3[]): Vec3[] {
  const n = line.length - 1;
  const sharp = line.map((p, i) => {
    if (i === 0 || i === n) return 0;
    const [a, b] = [norm(sub(p, line[i - 1])), norm(sub(line[i + 1], p))];
    return clamp((Math.acos(clamp(dot(a, b), -1, 1)) - 0.55) / 0.8, 0, 1);
  });
  const near = sharp.map((_, i) => Math.max(...sharp.map((s, k) => s * Math.max(0, 1 - Math.abs(k - i) / 5))));
  if (Math.max(...near) <= 0) return line;
  let out = line;
  for (let pass = 0; pass < 10; pass++) out = out.map((p, i) => (i === 0 || i === n ? p : lerp3(p, lerp3(out[i - 1], out[i + 1], 0.5), 0.6 * near[i])));
  return out;
}
function drawLeg(o: Loft, pose: AnimalPose, d: AnimalDesign, l: AnimalLeg): void {
  const z = pose.size;
  const b = pose.build;
  const hind = l.name[1] === 'H';
  const thick = hind ? b.hindThick : b.foreThick;
  const j = l.joints;
  const start = hind ? j[0] : lerp3(j[0], j[1], 0.45);
  const line = unfold(smoothLine([start, j[1], j[2], j[3]], 5));
  const side = (l.name[0] === 'L' ? pose.hips : pose.withers).x;
  const last = line.length - 1;
  const radius = (t: number) => share(thick, t) * z;
  // The top is a flat muscle on the body, the bones below are round.
  const hoops = along(line, side, (t) => radius(t) * lerp(hind ? 0.62 : 0.66, 1, clamp(t * 2.6, 0, 1)), (t) => radius(t) * lerp(1.12, 1, clamp(t * 2.6, 0, 1)));
  // The joint above the foot bends into it.
  const top = onBone(l.foot, 0, b.foot.high * z * 0.62, 0);
  hoops.push({ c: lerp3(line[last], top, 0.6), x: mul(l.foot.x, thick[3] * z), u: mul(l.foot.z, thick[3] * z), t: 1 });
  hoops.push({ c: top, x: mul(l.foot.x, thick[3] * z * 1.06), u: mul(l.foot.z, thick[3] * z * 1.06), t: 1 });
  o.tube(hoops, 10, { color: d.coat.color, coat: hind ? 'legH' : 'legF' });
  const f = b.foot;
  const s = f.size * z;
  const h = f.high * z;
  const F = l.foot;
  const color = f.color ?? '#3a2d2a';
  const at = (x: number, y: number, q: number) => onBone(F, x, y, q);
  const flat = (y: number, r: number, forward: number): Hoop => ({ c: at(0, y, forward), x: mul(F.x, r), u: mul(F.z, r * 1.12) });
  if (f.kind === 'hoof' || f.kind === 'cloven') {
    o.tube([flat(h * 0.7, s * 0.72, -s * 0.22), flat(h * 0.5, s * 0.82, -s * 0.12), flat(h * 0.12, s * 1.02, 0), flat(0.002 * z, s, 0)], 10, { color });
    // The split of a cow's hoof is a line in front.
    const c = f.kind === 'cloven' ? 1 : 0.001;
    o.tube([{ c: at(0, h * 0.55, s * 0.76), x: mul(F.x, s * 0.05 * c), u: mul(F.z, s * 0.12 * c) }, { c: at(0, h * 0.02, s * 1.08), x: mul(F.x, s * 0.1 * c), u: mul(F.z, s * 0.16 * c) }], 5, { color: 'ink' });
  } else if (f.kind === 'paw') {
    const paw = (q: number, w: number, up: number): Hoop => ({ c: at(0, 0.002 * z, q * s), x: mul(F.x, s * w), u: mul(F.y, h * up), d: mul(F.y, 0.002 * z) });
    o.tube([paw(-0.95, 0.3, 0.4), paw(-0.7, 0.66, 0.78), paw(-0.1, 0.84, 0.86), paw(0.6, 0.95, 0.66), paw(1.05, 0.8, 0.42), paw(1.25, 0.4, 0.2)], 10, { color: f.color ?? d.coat.socks ?? d.coat.color });
    for (const k of [-0.33, 0.33]) o.tube([{ c: at(k * s, h * 0.5, s * 0.72), x: mul(F.x, s * 0.05), u: mul(F.y, s * 0.05) }, { c: at(k * s * 0.95, h * 0.1, s * 1.2), x: mul(F.x, s * 0.05), u: mul(F.y, s * 0.05) }], 5, { color: 'ink' });
  } else if (f.kind === 'pad') {
    o.tube([flat(h * 0.75, s * 0.84, 0), flat(h * 0.35, s * 0.94, 0), flat(h * 0.06, s * 1.04, s * 0.04), flat(0.002 * z, s, s * 0.04)], 12, { color: f.color ?? d.coat.color });
    for (const k of [-0.62, 0, 0.62]) o.ball(boneAt(at(Math.sin(k) * s * 0.98, h * 0.16, Math.cos(k) * s * 1.12), add(mul(F.z, Math.cos(k)), mul(F.x, Math.sin(k))), F.y), s * 0.2, h * 0.17, s * 0.1, { color: '#efe4d2', ink: 0.5 }, 6, 4);
  } else {
    for (const [a, len] of [[0, 1], [0.6, 0.85], [-0.6, 0.85], [Math.PI, 0.6]] as const) {
      const dir = add(mul(F.z, Math.cos(a)), mul(F.x, Math.sin(a)));
      const toe = (q: number, r: number): Hoop => ({ c: add(at(0, r, 0), mul(dir, q * s * len)), x: mul(cross(F.y, dir), r), u: mul(F.y, r) });
      o.tube([toe(0, h * 0.3), toe(0.7, h * 0.26), toe(1, h * 0.1)], 5, { color, ink: 0.5 });
    }
  }
}

const luma = (hex: string): number => { const v = parseInt(hex.slice(1), 16); return (0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)) / 255; };
function drawFace(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  const F = d.face;
  const f = pose.face;
  const z = pose.size;
  const H = pose.head;
  const S = F.eyeSize * z;
  const ink = { color: 'ink' } as const;
  const [a0, a1] = [pose.build.head.rings[0][0], pose.build.head.rings[pose.build.head.rings.length - 1][0]];
  const skin = coatColor(d, 'head', clamp((F.eye[0] - a0) / (a1 - a0), 0, 1), 0.75 - 0.25 * F.eye[1]);
  const dark = luma(skin) < 0.35;
  const shut = f.blink || f.eyes === 'closed' || f.eyes === 'happy';
  const wide = f.eyes === 'wide' && !f.blink;
  const lidded = !shut && (f.eyes === 'squint' || f.eyes === 'angry');
  // White eyes without a lid look startled, so at rest a lid covers their top.
  const calm = !!F.white && !shut && !wide && !lidded;
  for (const k of [1, -1] as const) {
    const wink = f.eyes === 'wink' && k > 0;
    const closed = shut || wink;
    const spot = onHead(pose, F.eye[0], 0.5 - k * 0.25 * (1 - F.eye[1]));
    // Eyes look a little forward, so that both can be seen from the front.
    const E = boneAt(spot.at, add(spot.out, mul(H.z, F.front ?? 0.3)), H.y);
    const on = (x: number, y: number, q: number): Bone => ({ ...E, at: onBone(E, x, y, q) });
    const none = 0.0001;
    const ball = closed ? none : 1;
    const white = wide || (F.white && !closed) ? 1 : none;
    // `x` of the eye runs to the animal's left; forward is on opposite sides for both eyes.
    const [gx, gy] = [f.gazeX * -1, -f.gazeY];
    o.ball(on(0, 0, -S * 0.1), S * 1.12 * white, S * 1.32 * white, S * 0.42 * white, { color: '#ffffff', ink: 0.55 }, 14, 6);
    const pupil = wide ? 0.55 : F.white ? 0.66 : 1;
    const seen = wide || F.white;
    const [px, py] = [gx * S * (seen ? 0.42 : 0.2), gy * S * (seen ? 0.46 : 0.18)];
    o.ball(on(px, py, seen ? S * 0.22 : 0), S * 0.74 * ball * pupil, S * ball * pupil, S * 0.3 * ball, { color: F.eyeColor ?? '#1a1216', ink: 0 }, 10, 5);
    o.ball(on(px + S * 0.2 * pupil, py + S * 0.36 * pupil, S * (seen ? 0.5 : 0.25)), S * 0.2 * ball, S * 0.22 * ball, S * 0.08 * ball, { color: '#ffffff', ink: 0 }, 6, 4);
    // Closed eyes are one line, round upward when happy.
    const bow = f.eyes === 'happy' && !f.blink ? 1 : -0.7;
    const lash = closed ? 1 : none;
    o.tube([-1, -0.5, 0, 0.5, 1].map((x) => ({ c: onBone(E, x * S * 0.95, bow * S * 0.55 * (0.6 - x * x), S * 0.1), x: mul(E.y, S * 0.17 * lash), u: mul(E.z, S * 0.17 * lash) })), 5, ink);
    // On a dark coat a closed eye is a lighter lid under that line, or it would not be seen.
    const cover = closed && dark ? 1 : none;
    o.ball(on(0, 0, -S * 0.12), S * 1.05 * cover, S * 1.15 * cover, S * 0.3 * cover, { color: tone(skin, 0.28), ink: 0 }, 12, 5);
    // A heavy lid for sleepy, sly and angry looks.
    const lid = lidded || (calm && !wink) ? 1 : none;
    const rest = calm ? 0.5 : 0;
    // The lid fills what lies between its edge and the top of the eye, and no more.
    const [edge, crown] = [0.36 + rest, seen ? 1.42 : 1.12];
    // The outer end is at +x on the left eye and at -x on the right. Angry lids fall toward the nose, tired ones toward the cheek;
    // a head that hangs down tips the whole eye, so lids are turned back until they are level in the world.
    const level = clamp((E.x[1] / Math.max(0.25, E.y[1])) * k, -1.1, 1.1);
    const slope = k * ((f.eyes === 'angry' ? -0.45 : f.eyes === 'squint' ? 0.14 : 0.1) + 0.9 * level);
    o.tube([-1, 0, 1].map((x) => ({ c: onBone(E, x * S * 1.02, S * (0.36 + rest * (1 - 0.35 * x * x) + slope * -x), S * (seen ? 0.42 : 0.24)), x: mul(E.y, S * 0.14 * lid), u: mul(E.z, S * 0.14 * lid) })), 5, ink);
    o.ball({ ...on(0, S * (edge + crown) / 2, S * 0.02), x: norm(add(E.x, mul(E.y, -slope))), y: norm(add(E.y, mul(E.x, slope))) }, S * (seen ? 1.2 : 0.98) * lid, S * ((crown - edge) / 2 + 0.05) * lid, S * (seen ? 0.5 : 0.36) * lid, { color: dark ? tone(skin, 0.14) : tone(skin, -0.05), ink: 0 }, 8, 5);
    // Brows carry most of the mood.
    const brow = F.brows === false ? none : 1;
    const up = 1.75 + f.brow * 0.42;
    const h = pose.build.head;
    const [, , tall] = ringAt(h.rings, F.eye[0]);
    // Laid on the skull above the eye. `x` runs toward the nose.
    const beside = (F.front ?? 0.3) < 0.6;
    const [, wideAt] = ringAt(h.rings, F.eye[0]);
    const v = 0.5 - k * 0.25 * (1 - F.eye[1]);
    const [tx, ty] = [Math.cos(2 * Math.PI * v) * wideAt * z * 2 * Math.PI, Math.sin(2 * Math.PI * v) * tall * z * 2 * Math.PI];
    // Eyes that face forward have their brow across the forehead, others along the side of the skull.
    const across = (x: number) => {
      const D = add(mul(E.x, x * S * 0.95), mul(E.y, S * (up * 0.92 + 0.16 * (1 - x * x) + (f.browTilt * 0.5 - 0.75 * level) * x * k)));
      const turn = (dot(D, H.x) * tx + dot(D, H.y) * ty) / (tx * tx + ty * ty);
      return onHead(pose, F.eye[0] + dot(D, H.z) / (h.length * z), k > 0 ? Math.min(0.475, v + turn) : Math.max(0.525, v + turn), S * 0.12);
    };
    const line = [-1, -0.35, 0.35, 1].map((x) => !beside ? across(x) : onHead(pose, F.eye[0] + (x * S * 0.95) / (h.length * z), 0.5 - k * Math.max(0.03, 0.25 * (1 - F.eye[1]) - (S * (up + 0.18 * (1 - x * x) - f.browTilt * 0.5 * x)) / (tall * z * 2 * Math.PI)), S * 0.12));
    o.tube(line.map((q, i) => ({ c: q.at, x: mul(beside ? cross(q.out, H.z) : norm(cross(q.out, E.x)), S * 0.2 * brow * (i === 0 || i === 3 ? 0.62 : 1)), u: mul(q.out, S * 0.2 * brow) })), 5, ink);
    // The mouth is a line along the lip. Its corner says what the eyes say.
    const talk = F.beak || F.mouth === false ? none : 1;
    const mood = f.mouth === 'grin' ? 1 : f.mouth === 'smile' ? 0.8 : f.mouth === 'frown' || f.mouth === 'worry' ? -0.7 : f.mouth === 'grit' ? -0.35 : 0.22;
    const far = lerp(0.93, h.jaw[0] + 0.1, 0.72 + 0.2 * Math.abs(mood));
    const lip = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => onHead(pose, lerp(0.93, far, t), 0.5 - k * (0.345 - 0.05 * t - 0.085 * mood * t * t), S * 0.03));
    o.tube(lip.map((q, i) => ({ c: q.at, x: mul(cross(q.out, H.z), S * 0.15 * talk * (i === 5 ? 0.6 : 1)), u: mul(q.out, S * 0.12 * talk) })), 5, ink);
    if (F.nose) {
      const n = onHead(pose, F.nose[0], 0.5 - k * 0.14, 0);
      const N = boneAt(n.at, n.out, H.y);
      o.ball(N, F.nose[1] * z * 0.62, F.nose[1] * z, F.nose[1] * z * 0.3, { color: F.noseColor ?? '#2a1c1e', ink: 0 }, 7, 4);
    }
  }
  const tip = Math.max(0.0001, (F.tip ?? 0) * z);
  const n = onHead(pose, 0.985, 0.5, 0);
  o.ball({ ...H, at: add(n.at, mul(H.y, -tip * 0.35)) }, tip, tip * 0.68, tip * 0.62, { color: F.noseColor ?? '#2a1c1e', ink: 0.4, shine: 0.4 }, 9, 5);
}

function drawHead(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  const z = pose.size;
  const h = pose.build.head;
  const rings = headStations(pose);
  const [a, b] = [h.rings[0][0], h.rings[h.rings.length - 1][0]];
  o.tube(rings.map((s) => hoop(s, clamp((dot(sub(s.at, pose.head.at), pose.head.z) / (h.length * z) - a) / (b - a), 0, 1))), 18, { color: d.coat.color, coat: 'head' }, [rings[0].half * 0.18, rings[rings.length - 1].half * 0.3]);
  const J = jawBone(pose);
  const long = (h.jaw[1] - h.jaw[0]) * h.length * z;
  const deep = h.jaw[2] * z;
  const jaw = (t: number, k: number, lift = 0): Hoop => {
    const [, half] = ringAt(h.rings, lerp(h.jaw[0], h.jaw[1], t));
    const w = half * z * k * (1 - 0.25 * t ** 6);
    return { c: onBone(J, 0, lift - deep * 0.06, t * long), x: mul(J.x, w), u: mul(J.y, deep * 0.12), d: mul(J.y, deep * (1 - 0.2 * t)) };
  };
  o.tube([0, 0.2, 0.45, 0.7, 0.9, 1].map((t) => jaw(t, 0.8)), 10, { color: d.coat.muzzle ?? d.coat.color }, [0, deep * 0.35]);
  // Inside of the mouth: seen only when it is open.
  const open = clamp(pose.jaw * 5, 0.001, 1);
  o.tube([0.08, 0.4, 0.75, 0.95].map((t) => { const q = jaw(t, 0.62 * open, deep * 0.1); return { ...q, u: mul(J.y, 0.006 * z * open), d: mul(J.y, 0.004 * z) }; }), 8, { color: '#8e2f38', ink: 0 });
  o.tube([0.25, 0.5, 0.75, 0.92].map((t) => { const q = jaw(t, 0.36 * open * (1 - 0.4 * t ** 3), deep * 0.16); return { ...q, u: mul(J.y, 0.014 * z * open), d: mul(J.y, 0.004 * z) }; }), 8, { color: '#e8808a', ink: 0 });
  drawFace(o, pose, d);
}

function drawEars(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  const e = pose.build.ears;
  const z = pose.size;
  if (e.shape === 'none') return;
  const outline: Record<string, [number, number][]> = {
    leaf: [[0, 0.5], [0.2, 0.86], [0.45, 1], [0.7, 0.8], [0.9, 0.38], [1, 0.08]],
    point: [[0, 1], [0.2, 0.92], [0.45, 0.72], [0.7, 0.45], [0.9, 0.18], [1, 0.05]],
    round: [[0, 0.72], [0.2, 0.94], [0.45, 1.05], [0.7, 0.96], [0.9, 0.62], [1, 0.25]],
    hang: [[0, 0.45], [0.2, 0.72], [0.45, 0.98], [0.7, 1.04], [0.9, 0.7], [1, 0.25]],
    fan: [[0, 0.5], [0.08, 0.74], [0.2, 0.95], [0.34, 1.05], [0.48, 1.06], [0.62, 0.99], [0.76, 0.83], [0.88, 0.58], [0.96, 0.33], [1, 0.12]],
  };
  for (const k of [1, -1] as const) {
    const E = earBone(pose, k);
    const [L, W] = [e.length * z, e.wide * z];
    const droop = e.shape === 'hang' ? 0.5 : e.shape === 'fan' ? 0.12 : 0;
    const flat = e.shape === 'fan' ? 0.1 : 0.26;
    const ring = (t: number, w: number, size: number, front: number): Hoop => ({ c: add(onBone(E, 0, front, t * L), [0, -droop * L * t * t, 0]), x: mul(E.x, W * w * size), u: mul(E.y, W * w * flat * size) });
    o.tube(outline[e.shape].map(([t, w]) => ring(t, w, 1, 0)), 9, { color: d.coat.ears ?? d.coat.color, ink: 0.85 });
    o.tube(outline[e.shape].map(([t, w]) => ring(0.1 + t * 0.76, w, 0.62, W * (flat * 0.55 + 0.02))), 8, { color: tone(d.coat.belly ?? '#e8b7a4', -0.05), ink: 0 });
  }
}

/** Locks of hair along the neck, a forelock, or the ring of a lion. */
function drawMane(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  if (!d.mane) return;
  const z = pose.size;
  const color = d.coat.mane ?? tone(d.coat.color, -0.5);
  const N = pose.neck;
  const n = N.length - 1;
  const { kind } = d.mane;
  const wind = pose.lag;
  const r = seeded(77);
  if (kind === 'ring') {
    const H = pose.head;
    const R = d.mane.high[0] * z;
    for (let row = 0; row < 2; row++) for (let i = 0; i < 13; i++) {
      const a = ((i + row * 0.5) / 13) * Math.PI * 2;
      const root = onHead(pose, 0.12 - row * 0.14, i / 13 + row * 0.04, -0.02 * z);
      const out = norm(add(root.out, mul(H.z, -0.35 - row * 0.5)));
      const len = R * (0.9 + 0.25 * Math.cos(a) * -1 + 0.2 * r()) * (1 + row * 0.35);
      const tip = add(add(root.at, mul(out, len)), add([0, -len * 0.22, 0], mul(wind, 0.5)));
      const line = [root.at, add(lerp3(root.at, tip, 0.5), mul(out, len * 0.08)), tip];
      o.tube(along(smoothLine(line, 2), cross(out, H.z), (t) => R * 0.36 * (0.75 + t * 0.7 - 1.35 * t ** 4), (t) => R * 0.2 * (1 - 0.8 * t ** 3)), 6, { color: row ? tone(color, -0.18) : color, ink: 0.7 });
    }
    return;
  }
  const high = (t: number) => lerp(d.mane!.high[1], d.mane!.high[0], t) * z;
  // The crest itself, a soft ridge along the top of the neck.
  const crest = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const s = stationAt(N, lerp(0.6, n - 0.3, t));
    const tall = high(t) * (kind === 'stand' ? 0.62 : 0.3) * (0.35 + 0.65 * Math.sin(Math.PI * clamp(t * 0.86 + 0.1, 0, 1))) * (kind === 'stand' ? 1 + 0.12 * (i % 2) : 1);
    return { c: onBone(s, 0, s.up * 0.92, 0), x: mul(s.x, high(t) * 0.17), u: mul(s.y, tall + s.up * 0.08), d: mul(s.y, s.up * 0.2) };
  });
  o.tube(crest, 8, { color, ink: 0.8 });
  // Hair falls to both sides, longer on the left, in locks that lie over each other.
  const locks = kind === 'stand' ? 0 : 12;
  for (let i = 0; i < locks; i++) {
    const k = i % 2 ? -1 : 1;
    const t = (i + 0.7) / locks;
    const s = stationAt(N, lerp(0.35, n - 0.35, t));
    const len = high(t) * (k > 0 ? 1.12 : 0.78) * (0.92 + 0.22 * r());
    const lift = 0.022 * z;
    const root = onBone(s, k * 0.012 * z, s.up + 0.016 * z, 0);
    const turn = len / (2 * Math.PI * s.up);
    const [mid, low] = [skinAt(s, 0.5 - k * turn * 0.5, lift).at, skinAt(s, 0.5 - k * turn, lift * 0.8).at];
    const tip = add(add(low, mul(s.z, -len * 0.22)), wind);
    const w = high(t) * 0.62;
    o.tube(along(smoothLine([root, add(mid, mul(wind, 0.3)), tip], 4), s.z, (q) => w * (0.7 + 0.7 * q - 1.34 * q ** 3), (q) => 0.02 * z * (1 - 0.6 * q * q)), 7, { color: i % 4 < 2 ? color : tone(color, 0.09), ink: 0.7 });
  }
  // The forelock falls between the ears.
  const H = pose.head;
  const root = onHead(pose, -0.02, 0.5, -0.005 * z);
  const brow = onHead(pose, 0.2, 0.52, 0.022 * z);
  const end = onHead(pose, 0.36, 0.545, 0.03 * z);
  const fl = kind === 'stand' ? 0.6 : 1;
  o.tube(along(smoothLine([root.at, brow.at, add(end.at, mul(wind, 0.4))], 3), H.x, (q) => 0.05 * z * fl * (0.7 + 0.6 * q - 1.2 * q ** 3), (q) => 0.022 * z * fl * (1 - 0.6 * q)), 7, { color, ink: 0.7 });
}

function drawTail(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  const t = pose.build.tail;
  const z = pose.size;
  const line = smoothLine(pose.tail, 2);
  const side = pose.hips.x;
  const color = d.coat.tail ?? d.coat.mane ?? tone(d.coat.color, -0.5);
  if (t.fan || t.plume) return drawFeathers(o, pose, d);
  if (t.hair) {
    // A dock with long hair: narrow at the root, full in the middle, ending in a point.
    const full = (q: number) => share([t.thick[0], t.thick[1], t.thick[1] * 1.08, t.thick[2]], q) * z;
    o.tube(along(line, side, (q) => full(q) * 0.85, full), 10, { color });
    for (const k of [1, -1]) {
      const strand = line.map((p, i) => add(p, mul(side, k * full(i / (line.length - 1)) * 0.5)));
      o.tube(along(strand, side, (q) => full(q) * 0.5 * (1 - 0.5 * q), (q) => full(q) * 0.82), 7, { color: tone(color, k > 0 ? 0.1 : -0.12), ink: 0.6 });
    }
    return;
  }
  o.tube(along(line, side, (q) => share(t.thick, q) * z, (q) => share(t.thick, q) * z), 9, { color: d.coat.color, coat: 'tail' }, [0, t.thick[2] * z * 0.8]);
  if (t.tuft) {
    const n = pose.tail.length - 1;
    const end = pose.tail[n];
    const dir = norm(sub(end, pose.tail[n - 1]));
    const len = t.length * t.tuft[0] * z;
    o.tube(along([0, 0.2, 0.5, 0.8, 1].map((q) => add(end, mul(dir, (q - 0.25) * len))), side, (q) => t.tuft![1] * z * (0.45 + 1.7 * q - 2 * q ** 3), (q) => t.tuft![1] * z * (0.45 + 1.7 * q - 2 * q ** 3)), 8, { color, ink: 0.8 });
  }
}

/** Wings, folded on the back or spread, in two layers of feathers. */
function drawWings(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  const w = pose.build.wings;
  if (!w || !pose.wings) return;
  const z = pose.size;
  const point = w.point ?? 0.3;
  const { fold } = pose.wings;
  const color = d.coat.wing ?? tone(d.coat.color, -0.12);
  const feather = d.coat.feather ?? tone(color, -0.3);
  for (const k of [1, -1] as const) {
    const joints = smoothLine(pose.wings[k > 0 ? 'L' : 'R'], 5);
    const n = joints.length - 1;
    const B = pose.withers;
    // Feathers hang back from an open wing, and down from a folded one.
    const back = norm(lerp3(mul(B.z, -1), add(mul(B.y, -0.72), mul(B.z, -0.55)), fold));
    const line = (u: number): Vec3 => { const x = clamp(u, 0, 1) * n; const i = Math.min(n - 1, Math.floor(x)); return lerp3(joints[i], joints[i + 1], x - i); };
    const deep = (u: number) => w.chord * z * (0.82 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.25))) * (1 - (0.35 + 0.6 * point) * Math.max(0, u - 0.45) ** 1.3 * 1.9) * (1 - 0.3 * fold);
    const layer = (v0: number, v1: number, lift: number, thick: number, cut: number) => (off: number) => (u: number, v: number): Vec3 => {
      const uu = 0.02 + u * 0.98;
      const along_ = norm(sub(line(Math.min(1, uu + 0.05)), line(Math.max(0, uu - 0.05))));
      const out = mul(norm(cross(along_, back)), k);
      // The hem of long feathers has notches, deeper toward the tip.
      const notch = v > 0.9 ? 1 - cut * (0.35 + 0.65 * u) * Math.abs(Math.sin(u * Math.PI * 7)) : 1;
      const q = lerp(v0, v1, v) * notch;
      const sweep = (1 - fold) * u * u * 0.12 * w.span * z * point;
      const open = add(add(line(uu), add(mul(back, deep(uu) * q + sweep), mul(along_, v1 > 0.8 ? 0.16 * w.chord * z * q * u : 0))), mul(out, (lift + off * thick) * z * w.chord));
      if (fold <= 0) return open;
      // Folded, a wing lies on the side of the body and ends in a point above the tail.
      const s = trunkAt(pose, lerp(0.98, -1.25, uu));
      const shut = skinAt(s, 0.5 - k * lerp(0.075 + 0.02 * uu, lerp(0.29, 0.13, uu ** 1.5), q), (0.012 + lift * 0.06 + off * thick * 0.12) * z).at;
      return fold >= 1 ? shut : lerp3(open, shut, fold);
    };
    const [f, c] = [layer(0.18, 1.12, -0.02, 0.05, 0.16), layer(0, 0.62, 0.02, 0.06, 0.05)];
    o.sheet(f(1), f(0), 28, 4, { color: feather, ink: 0.7 });
    o.sheet(c(1), c(0), 14, 3, { color, ink: 0.7 });
  }
}
function drawBeak(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  const b = d.face.beak;
  if (!b) return;
  const z = pose.size;
  const h = pose.build.head;
  const hook = b.hook ?? 0.2;
  const half = (B: Bone, up: number, down: number, long: number, bend: number, from: Vec3): Hoop[] => [0, 0.3, 0.6, 0.85, 1].map((t) => {
    const fat = Math.sqrt(Math.max(0.004, 1 - t ** 1.8));
    return { c: add(from, add(mul(B.z, long * z * t * (1 - 0.18 * bend * t * t)), mul(B.y, -bend * long * z * 0.75 * t ** 2.4))), x: mul(B.x, b.high * z * (b.wide ?? 0.72) * fat), u: mul(B.y, up * b.high * z * fat), d: mul(B.y, down * b.high * z * fat) };
  });
  const root = onBone(pose.head, 0, (ringAt(h.rings, 0.86)[0] - b.high * 0.15) * z, 0.86 * h.length * z);
  o.tube(half(pose.head, 1, 0.16, b.long, hook, root), 9, { color: b.color, ink: 0.7 });
  const low = turnBone({ ...pose.head, at: root }, pose.jaw * 0.8);
  o.tube(half(low, 0.1, 0.55, b.long * (0.86 - 0.3 * hook), hook * 0.25, root), 8, { color: tone(b.color, -0.14), ink: 0.6 });
}
/** The feathers of a tail: a fan, or the long curved ones of a rooster. */
function drawFeathers(o: Loft, pose: AnimalPose, d: AnimalDesign): void {
  const t = pose.build.tail;
  const z = pose.size;
  const [root, end] = [pose.tail[0], pose.tail[pose.tail.length - 1]];
  const dir = norm(sub(end, root));
  const B = boneAt(root, dir, pose.hips.y);
  const long = t.length * z;
  const color = d.coat.tail ?? d.coat.feather ?? tone(d.coat.color, -0.35);
  if (t.fan) {
    const at = (off: number) => (u: number, v: number): Vec3 => {
      const x = (u - 0.5) * 2;
      const wide = lerp(t.thick[0], t.fan!, v) * z;
      return onBone(B, x * wide, off - 0.1 * wide * x * x, v * long * (1 - 0.14 * x * x - (v > 0.9 ? 0.07 * Math.abs(Math.sin(u * Math.PI * 5)) : 0)));
    };
    o.sheet(at(0.012 * z), at(-0.004 * z), 15, 4, { color, ink: 0.7 });
  }
  const n = t.plume ?? 0;
  for (let i = 0; i < n; i++) {
    const a = n > 1 ? i / (n - 1) - 0.5 : 0;
    const len = long * (1.15 - 0.5 * Math.abs(a));
    const line = [0, 0.33, 0.66, 1].map((q) => add(onBone(B, a * 0.32 * len * q, len * (0.62 * Math.sin(q * 2.1) - 0.2 * q * q - 0.35 * Math.abs(a) * q), len * 0.74 * q), mul(pose.lag, 0.4 * q * q)));
    o.tube(along(smoothLine(line, 3), B.x, (q) => long * 0.05 * (0.6 + 1.2 * q - 1.6 * q ** 4), (q) => long * 0.1 * (0.6 + 1.2 * q - 1.7 * q ** 4)), 6, { color: i % 2 ? tone(color, 0.14) : color, ink: 0.6 });
  }
}

/** A number for a function or an object, so that two of them with the same text are still told apart. */
const ids = new WeakMap<object, number>();
let lastId = 0;
const idOf = (o: object): number => {
  let n = ids.get(o);
  if (!n) ids.set(o, (n = ++lastId));
  return n;
};
const partShapes = new WeakMap<AnimalPart, Map<string, Sculpt>>();
function drawPart(o: Loft, pose: AnimalPose, d: AnimalDesign, p: AnimalPart): void {
  const color = p.color ?? d.coat.color;
  const accent = p.accent ?? tone(color, -0.35);
  // A part may read the sizes of the body, so a calf has its own.
  const key = `${color}|${accent}|${idOf(d.coat)}|${idOf(d.build)}|${o.detail}`;
  let m = partShapes.get(p);
  if (!m) partShapes.set(p, (m = new Map()));
  let s = m.get(key);
  if (!s) {
    s = new Sculpt(1);
    s.detail = Math.max(0.6, o.detail * 0.8);
    p.sculpt(s, { ...p, design: d, color, accent });
    m.set(key, s);
  }
  let b = boneOf(pose, p.on);
  let size = 1;
  if (p.move) {
    const [x, y, q, k] = p.move({ frame: pose.frame, lag: pose.lag });
    b = turnBone(b, x, y, q);
    size = Math.max(0.001, k ?? 1);
  }
  o.solid(s, b, pose.size * size);
}

/** Draw the whole animal. `hands` hold its reins. */
export function drawAnimal(o: Loft, pose: AnimalPose, d: AnimalDesign, extra: { hands?: { L: Vec3; R: Vec3 } | null } = {}): Loft {
  o.begin();
  const z = pose.size;
  const n = pose.trunk.length - 1;
  o.tube(pose.trunk.map((s, i) => hoop(s, i / n)), 22, { color: d.coat.color, coat: 'trunk' }, [pose.trunk[0].half * 0.3, pose.trunk[n].half * 0.3]);
  const m = pose.neck.length - 1;
  // The root of the neck is drawn in, so that it grows out of the body without an edge.
  o.tube(pose.neck.map((s, i) => { const k = i < 2 ? [0.7, 0.93][i] : 1; return hoop({ ...s, half: s.half * k, up: s.up * k, down: s.down * k }, i / m); }), 16, { color: d.coat.color, coat: 'neck' });
  drawHead(o, pose, d);
  drawBeak(o, pose, d);
  drawEars(o, pose, d);
  drawMane(o, pose, d);
  drawWings(o, pose, d);
  for (const l of pose.legs) drawLeg(o, pose, d, l);
  if (pose.tail.length > 1) drawTail(o, pose, d);
  if (pose.nose && pose.build.nose) {
    const t = pose.build.nose.thick;
    o.tube(along(smoothLine(pose.nose, 3), pose.head.x, (q) => lerp(t[0], t[1], q) * z, (q) => lerp(t[0], t[1], q) * z), 11, { color: d.coat.color });
  }
  for (const p of Object.values(d.parts ?? {})) drawPart(o, pose, d, p);
  for (const g of d.wear ?? []) gearOf(g.style).draw(o, pose, { ...g, ...extra, design: d, color: g.color ?? gearOf(g.style).color, accent: g.accent ?? gearOf(g.style).accent });
  return o.end();
}

/** The coat as a picture, for the whole body in one. Made of numbers, so it needs no canvas. */
export function coatPixels(d: AnimalDesign): Uint8Array {
  const out = new Uint8Array(COAT_WIDE * COAT_TALL * 4);
  const colors = new Map<string, [number, number, number]>();
  const rgb = (hex: string) => {
    let c = colors.get(hex);
    if (!c) {
      const v = parseInt(hex.slice(1), 16);
      colors.set(hex, (c = [v >> 16, (v >> 8) & 255, v & 255]));
    }
    return c;
  };
  let y0 = 0;
  for (const [name, h] of COAT_ROWS) {
    for (let y = 0; y < h; y++) for (let x = 0; x < COAT_WIDE; x++) {
      const i = ((y0 + y) * COAT_WIDE + x) * 4;
      const c = name === 'plain' ? [255, 255, 255] : rgb(coatColor(d, name, x / (COAT_WIDE - 1), clamp((y - 1.5) / (h - 3), 0, 1)));
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
      out[i + 3] = 255;
    }
    y0 += h;
  }
  return out;
}
const coats = new Map<string, THREE.DataTexture>();
/** The picture of a coat, shared by all animals that look the same. */
export function coatTexture(d: AnimalDesign): THREE.DataTexture {
  const key = `${JSON.stringify(d.coat)}|${d.coat.paint ? `${d.kind}|${idOf(d.coat.paint)}` : ''}`;
  let t = coats.get(key);
  if (!t) {
    t = new THREE.DataTexture(coatPixels(d), COAT_WIDE, COAT_TALL);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    coats.set(key, t);
  }
  return t;
}
