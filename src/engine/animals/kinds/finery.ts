/** Finery of fairs and processions, and the yoke. More gear for `wear`, on top of what `../gear.ts` has. */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { tone } from '../../solid/sculpt.ts';
import { defineGear } from '../gear.ts';
import type { Hoop, Loft } from '../loft.ts';
import { boneAt, onBone, skinAt, stationAt, type AnimalPose } from '../pose.ts';
import { onHead } from '../skin.ts';

/** A tassel: a knob and a skirt of threads, hanging straight down and pulled by movement. */
function tassel(o: Loft, pose: AnimalPose, at: Vec3, size: number, color: string, knob: string): void {
  const down = norm(add([0, -1, 0], mul(pose.lag, -1.4)));
  const b = boneAt(at, down, pose.withers.z);
  o.ball(b, size * 0.3, size * 0.3, size * 0.3, { color: knob, ink: 0.5 }, 7, 4);
  const cup = (q: number, r: number): Hoop => ({ c: onBone(b, 0, 0, q * size), x: mul(b.x, r * size), u: mul(b.y, r * size) });
  o.tube([cup(0.2, 0.16), cup(0.45, 0.3), cup(1, 0.4), cup(1.2, 0.36)], 8, { color, ink: 0.65 });
}
/** Beads or flowers round a ring of places. */
function string(o: Loft, at: (v: number) => { at: Vec3; out: Vec3 }, n: number, r: number, colors: string[], side: Vec3, from = 0, to = 1): void {
  for (let i = 0; i < n; i++) {
    const p = at(lerp(from, to, i / n));
    o.ball(boneAt(p.at, p.out, side), r, r, r * 0.8, { color: colors[i % colors.length], ink: 0.5 }, 6, 4);
  }
}

defineGear('forehead ornament', {
  about: 'embroidered band over the brow with a pendant and tassels', color: '#c8303a', accent: '#f2c33d',
  draw: (o, pose, g) => {
    const z = pose.size;
    const eye = g.design.face.eye[0];
    const top = Math.max(0.06, eye - 0.16);
    const w = g.design.build.head.rings[2][2];
    const pts = Array.from({ length: 13 }, (_, i) => onHead(pose, top, lerp(0.2, 0.8, i / 12), 0.006 * z));
    o.tube(pts.map((p) => ({ c: p.at, x: mul(pose.head.z, w * 0.16 * z), u: mul(p.out, 0.007 * z) })), 6, { color: g.color, ink: 0.7 });
    const drop = (place: number, r: number, color: string) => { const p = onHead(pose, place, 0.5, 0.008 * z); o.ball(boneAt(p.at, p.out, pose.head.z), r * w * z, r * w * z * 1.15, r * w * z * 0.3, { color, ink: 0.6, shine: 0.6 }, 10, 4); };
    drop(top + 0.05, 0.3, g.accent);
    drop(top + 0.05, 0.14, g.color);
    drop(top + 0.17, 0.13, g.accent);
    for (const k of [1, -1] as const) tassel(o, pose, onHead(pose, top, 0.5 - k * 0.27, 0.02 * z).at, w * 0.42 * z, g.accent, g.color);
  },
});

defineGear('neck beads', {
  about: 'two rows of large beads round the neck, blue against the evil eye', color: '#2f7fd6', accent: '#fbf3e0',
  draw: (o, pose, g) => {
    const N = pose.neck.length - 1;
    const s = stationAt(pose.neck, N * 0.5);
    for (const [at, r] of [[0.58, 0.085], [0.44, 0.1]] as const) string(o, (v) => skinAt(stationAt(pose.neck, N * at), v, s.half * r * 1.05), 22, s.half * r * 1.25, [g.color, g.color, g.accent], pose.withers.z);
  },
});

defineGear('anklets', {
  about: 'rings of small bells above the feet', color: '#e2b13c', accent: '#c8303a',
  draw: (o, pose, g) => {
    for (const l of pose.legs) {
      const n = l.joints.length;
      const [a, b] = [l.joints[n - 2], l.joints[n - 1]];
      const thick = (l.name[1] === 'H' ? pose.build.hindThick : pose.build.foreThick)[3] * pose.size;
      const B = boneAt(add(b, mul(sub(a, b), 0.12)), sub(a, b), l.foot.z);
      const at = (v: number) => { const out = add(mul(B.x, Math.sin(v * 2 * Math.PI)), mul(B.y, Math.cos(v * 2 * Math.PI))); return { at: add(B.at, mul(out, thick * 1.12)), out }; };
      const band = (q: number): Hoop => ({ c: onBone(B, 0, 0, q * thick), x: mul(B.x, thick * 1.14), u: mul(B.y, thick * 1.14) });
      o.tube([band(0.2), band(0.55)], 9, { color: g.accent, ink: 0.6 });
      string(o, at, 9, thick * 0.26, [g.color], l.foot.y);
    }
  },
});

defineGear('head cloth', {
  about: 'golden cloth over the brow of a festival elephant', color: '#e9b93f', accent: '#c8303a',
  draw: (o, pose, g) => {
    const z = pose.size;
    const skin = (inset: number, off: number) => (u: number, v: number): Vec3 => {
      // A shield: wide at the top, ending in a point on the trunk.
      const place = lerp(-0.12 + inset * 0.5, 0.92 - inset, u);
      const half = 0.2 * (1 - inset * 1.6) * (1 - clamp((u - 0.35) / 0.65, 0, 1) ** 1.7 * 0.86);
      return onHead(pose, place, 0.5 + (v - 0.5) * 2 * half, off * z).at;
    };
    o.sheet(skin(0, 0.022), skin(0, 0.006), 12, 8, { color: g.accent });
    o.sheet(skin(0.055, 0.034), skin(0.055, 0.02), 12, 8, { color: g.color, ink: 0.35, shine: 0.5 });
    for (let row = 0; row < 4; row++) for (let i = 0; i <= 3 - Math.floor(row / 2); i++) {
      const n = 3 - Math.floor(row / 2);
      const p = onHead(pose, 0.02 + row * 0.17, 0.5 + (n ? i / n - 0.5 : 0) * (0.24 - row * 0.045), 0.034 * z);
      o.ball(boneAt(p.at, p.out, pose.head.y), 0.03 * z, 0.03 * z, 0.014 * z, { color: row % 2 ? '#2f9e6b' : g.accent, ink: 0.4, shine: 0.6 }, 7, 4);
    }
  },
});

/** The yoke lies on the neck in front of the hump. `reach` is how far it goes to each side, in metres at size 1. */
defineGear('yoke', {
  about: 'wooden beam over the neck for ploughs and bullock carts; `side: 1` or `-1` reaches over to a second animal', color: '#a5713f', accent: '#d8c39a',
  draw: (o, pose, g) => {
    const z = pose.size;
    const s = stationAt(pose.neck, 0.9);
    const top = onBone(s, 0, s.up + 0.055 * z, 0);
    const x: Vec3 = norm([s.x[0], 0, s.x[2]]);
    const side = (g.side as number | undefined) ?? 0;
    const near = 0.42 * z;
    const far = ((g.reach as number | undefined) ?? 1.05) * z;
    const [l, r] = [side > 0 ? far : near, side < 0 ? far : near];
    const beam = (q: number, k: number): Hoop => ({ c: add(top, mul(x, q)), x: mul(s.z, 0.05 * z * k), u: mul(s.y, 0.052 * z * k) });
    o.tube([beam(-r, 0.8), beam(-r * 0.7, 1), beam(0, 1.15), beam(l * 0.7, 1), beam(l, 0.8)], 10, { color: g.color });
    // Pins and the rope below the throat keep it in place.
    for (const k of [1, -1]) {
      const out = s.half + 0.05 * z;
      const pin = (t: number): Vec3 => add(add(top, mul(x, k * out)), mul(s.y, (0.09 - t * 0.42) * z));
      o.tube([0, 0.5, 1].map((t) => ({ c: pin(t), x: mul(x, 0.017 * z), u: mul(s.z, 0.017 * z) })), 6, { color: tone(g.color, -0.2), ink: 0.7 });
    }
    const rope = Array.from({ length: 11 }, (_, i) => { const p = skinAt(s, lerp(0.27, -0.27, i / 10), 0.014 * z); return { c: p.at, x: mul(s.z, 0.014 * z), u: mul(p.out, 0.011 * z) }; });
    o.tube(rope, 6, { color: g.accent, ink: 0.6 });
  },
});
/** Where the pole of a cart or a plough is tied to the yoke. */
export const yokeAt = (pose: AnimalPose): Vec3 => { const s = stationAt(pose.neck, 0.9); return onBone(s, 0, s.up + 0.055 * pose.size, 0); };
