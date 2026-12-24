/** What animals wear: saddle, bridle, bell, garland, blanket, harness, howdah. Gear is laid on the skin of the pose, so it follows every movement. */
import { nearest } from '../custom.ts';
import { add, lerp, lerp3, mul, norm, sub, type Vec3 } from '../math.ts';
import { tone } from '../solid/sculpt.ts';
import type { Creature } from './creature.ts';
import type { AnimalDesign } from './design.ts';
import type { Hoop, Loft, LoftPaint } from './loft.ts';
import { boneAt, cross, onBone, skinAt, stationAt, type AnimalPose, type Bone, type Station } from './pose.ts';
import { onHead } from './skin.ts';

export interface GearInfo { design: AnimalDesign; color: string; accent: string; /** Hands that hold the reins, in world metres. */ hands?: { L: Vec3; R: Vec3 } | null; [option: string]: unknown }
export interface GearDef {
  /** In a few words, for the list of gear. */
  about: string;
  color: string; accent: string;
  /** How far above the back somebody sits on it, in metres at size 1, and where: 0 at the hips, 1 at the withers. */
  seat?: { high: number; place: number; /** It has a floor: they sit with folded legs instead of astride. */ floor?: boolean };
  stirrups?: boolean;
  draw: (o: Loft, pose: AnimalPose, g: GearInfo) => void;
}
const GEAR: Record<string, GearDef> = {};
/** Add your own gear. `draw` gets the mesh and the pose: use `sheetOn` and `strapOn` to lay things on the skin. */
export function defineGear(name: string, def: GearDef): string {
  GEAR[name] = def;
  return name;
}
export const gearNames = (): string[] => Object.keys(GEAR);
export function gearOf(name: string): GearDef {
  const g = GEAR[name];
  if (g) return g;
  const near = nearest(name, gearNames());
  throw new Error(`Unknown gear "${name}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${gearNames().join(', ')}. Or make your own with defineGear('${name}', ...).`);
}

/** The ring of the trunk at a place: 0 at the hips, 1 at the withers. */
export function trunkAt(pose: AnimalPose, place: number): Station {
  const t = pose.build.trunk;
  const [a, b] = [t[0][0], t[t.length - 1][0]];
  return stationAt(pose.trunk, ((place - a) / (b - a)) * (pose.trunk.length - 1));
}
/** Cloth or leather on the trunk, from one place to another and from one side of the ring to the other. `off` and `thick` in metres at size 1. */
export function sheetOn(o: Loft, pose: AnimalPose, at: { from: number; to: number; v0: number; v1: number; off?: number; thick?: number; /** Moves the hem, in metres: for waves. */ hem?: (u: number, v: number) => number }, paint: LoftPaint, nu = 10, nv = 14): void {
  const z = pose.size;
  const [off, thick] = [(at.off ?? 0.008) * z, (at.thick ?? 0.012) * z];
  const rings = new Map<number, Station>();
  const ring = (u: number) => {
    let s = rings.get(u);
    if (!s) rings.set(u, (s = trunkAt(pose, lerp(at.from, at.to, u))));
    return s;
  };
  const point = (lift: number) => (u: number, v: number): Vec3 => skinAt(ring(u), lerp(at.v0, at.v1, v), lift + (at.hem?.(u, v) ?? 0) * z).at;
  o.sheet(point(off + thick), point(off), nu, nv, paint);
}
/** A strap right round the trunk or the neck. */
export function strapOn(o: Loft, ring: (k: number) => Station, wide: number, off: number, paint: LoftPaint, from = 0, to = 1): void {
  const n = 20;
  const hoops: Hoop[] = [];
  const [a, b] = [ring(-1), ring(1)];
  for (let i = 0; i <= n; i++) {
    const v = lerp(from, to, i / n);
    const [p, q] = [skinAt(a, v, off), skinAt(b, v, off)];
    const mid = lerp3(p.at, q.at, 0.5);
    const across = sub(q.at, p.at);
    const l = Math.hypot(...across) || 1;
    hoops.push({ c: mid, x: mul(across, wide / l), u: mul(norm(add(p.out, q.out)), 0.007) });
  }
  o.tube(hoops, 6, paint);
}
/** A round strap about the head. */
function strapHead(o: Loft, pose: AnimalPose, place: number, paint: LoftPaint, r = 0.008, lean = 0): void {
  const pts = Array.from({ length: 19 }, (_, i) => onHead(pose, place + lean * Math.cos((i / 18) * 2 * Math.PI), i / 18, r * 0.5 * pose.size));
  o.tube(pts.map((p) => ({ c: p.at, x: mul(pose.head.z, r * 1.5 * pose.size), u: mul(p.out, r * pose.size) })), 6, paint);
}
/** Where the reins meet the bit. */
export const bitAt = (pose: AnimalPose, k: 1 | -1): Vec3 => onHead(pose, 0.8, 0.5 - k * 0.3, 0.012 * pose.size).at;
/** Where a foot rests beside this animal: the stirrup of a saddle. */
export function stirrupAt(pose: AnimalPose, k: 1 | -1, long = 0.4): Vec3 {
  const s = trunkAt(pose, 0.6);
  const top = skinAt(s, 0.5 - k * 0.13, 0.02 * pose.size).at;
  const wide = add(s.at, mul(s.x, k * (s.half + 0.045 * pose.size)));
  const down: Vec3 = [0, -1, 0];
  const base = add(top, add(mul(down, long * pose.size), mul(pose.lag, -0.15)));
  // It hangs beside the widest part of the body, never in it.
  const inside = (base[0] - wide[0]) * s.x[0] * k + (base[1] - wide[1]) * s.x[1] * k + (base[2] - wide[2]) * s.x[2] * k;
  return inside < 0 ? add(base, mul(s.x, -inside * k)) : base;
}

defineGear('saddle', {
  about: 'leather saddle with girth and stirrups, on a cloth', color: '#7a4424', accent: '#c8473a', seat: { high: 0.05, place: 0.52 }, stirrups: true,
  draw: (o, pose, g) => {
    const z = pose.size;
    const leather = { color: g.color, shine: 0.45 };
    sheetOn(o, pose, { from: 0.2, to: 0.86, v0: 0.27, v1: 0.73, off: 0.004, thick: 0.014 }, { color: g.accent }, 8, 16);
    for (const k of [1, -1] as const) sheetOn(o, pose, { from: 0.4, to: 0.76, v0: 0.5 - k * 0.05, v1: 0.5 - k * 0.2, off: 0.02, thick: 0.016 }, leather, 6, 6);
    const st = (q: number) => (k: number) => trunkAt(pose, q + k * 0.02);
    strapOn(o, st(0.64), 0.026 * z, 0.012 * z, { color: tone(g.color, -0.25) }, 0.68, 1.32);
    // The seat: high in front, low in the middle, highest at the back.
    const seat = [[0.27, 0.07, 0.068, 0.03], [0.31, 0.118, 0.105, 0.03], [0.37, 0.132, 0.07, 0.03], [0.46, 0.124, 0.052, 0.03], [0.56, 0.1, 0.05, 0.03], [0.65, 0.074, 0.062, 0.03], [0.72, 0.058, 0.108, 0.03], [0.755, 0.042, 0.112, 0.03]];
    o.tube(seat.map(([q, w, h, d]) => { const s = trunkAt(pose, q); return { c: onBone(s, 0, s.up, 0), x: mul(s.x, w * z), u: mul(s.y, h * z), d: mul(s.y, d * z) }; }), 12, { ...leather, color: tone(g.color, 0.08) }, [0.012 * z, 0.012 * z]);
    for (const k of [1, -1] as const) {
      const top = skinAt(trunkAt(pose, 0.6), 0.5 - k * 0.13, 0.04 * z).at;
      const end = stirrupAt(pose, k);
      const s = trunkAt(pose, 0.6);
      const iron = (a: number): Vec3 => add(end, add(mul(s.z, 0), add(mul(s.x, Math.sin(a) * 0.052 * z), [0, (0.045 - Math.cos(a) * 0.055) * z, 0])));
      o.tube([0, 0.33, 0.66, 1].map((t) => ({ c: lerp3(top, iron(Math.PI), t), x: mul(s.z, 0.014 * z), u: mul(s.x, 0.006 * z) })), 5, { color: tone(g.color, -0.3), ink: 0.6 });
      const loop = Array.from({ length: 13 }, (_, i) => iron((i / 12) * Math.PI * 2));
      o.tube(loop.map((c, i) => ({ c, x: mul(s.z, 0.016 * z), u: mul(norm(sub(c, iron(0) as Vec3).every((v) => Math.abs(v) < 1e-9) ? s.x : sub(c, lerp3(iron(0), iron(Math.PI), 0.5))), 0.007 * z), t: i / 12 })), 5, { color: '#c3c8d2', ink: 0.6, shine: 0.8 });
    }
  },
});

defineGear('bridle', {
  about: 'head straps with a bit, and reins', color: '#4a2a1c', accent: '#d9b25a',
  draw: (o, pose, g) => {
    const z = pose.size;
    const strap = { color: g.color, ink: 0.55 };
    const eye = g.design.face.eye[0];
    strapHead(o, pose, 0.68, strap);
    strapHead(o, pose, Math.max(0.03, eye - 0.17), strap, 0.008, 0.02);
    for (const k of [1, -1] as const) {
      const line = [0, 0.25, 0.5, 0.75, 1].map((t) => onHead(pose, lerp(Math.max(0.03, eye - 0.17), 0.8, t), 0.5 - k * lerp(0.26, 0.3, t), 0.005 * z));
      o.tube(line.map((p) => ({ c: p.at, x: mul(cross(p.out, pose.head.z), 0.011 * z), u: mul(p.out, 0.007 * z) })), 6, strap);
      const bit = bitAt(pose, k);
      const B = boneAt(bit, mul(pose.head.x, k), pose.head.y);
      o.tube(Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI * 2; const out = add(mul(B.x, Math.cos(a)), mul(B.y, Math.sin(a))); return { c: add(bit, mul(out, 0.022 * z)), x: mul(out, 0.007 * z), u: mul(B.z, 0.007 * z) }; }), 5, { color: g.accent, ink: 0.5, shine: 0.8 });
      // Reins: to the hands of the rider, or lying over the neck.
      const n = pose.neck;
      const rest = skinAt(stationAt(n, 2.2), 0.5 - k * 0.02, 0.012 * z).at;
      const hand = g.hands ? g.hands[k > 0 ? 'L' : 'R'] : rest;
      const far = Math.hypot(...sub(hand, bit));
      const sag = (g.hands ? 0.05 : 0.1) * far;
      const pts = Array.from({ length: 13 }, (_, i): Vec3 => {
        const t = i / 12;
        const p = lerp3(bit, hand, t);
        p[1] -= 4 * t * (1 - t) * sag;
        // Outside the neck on its own side.
        return add(p, mul(pose.withers.x, k * 4 * t * (1 - t) * 0.05 * z));
      });
      o.tube(pts.map((c, i) => { const d = norm(sub(pts[Math.min(12, i + 1)], pts[Math.max(0, i - 1)])); const x = norm(cross(d, [0, 1, 0])); return { c, x: mul(x, 0.0065 * z), u: mul(cross(d, x), 0.009 * z) }; }), 5, { color: tone(g.color, -0.2), ink: 0.4 });
    }
  },
});

const neckRing = (pose: AnimalPose, at: number, w: number) => (k: number) => stationAt(pose.neck, at + k * w);
defineGear('halter', {
  about: 'rope round the head, for leading', color: '#d8c39a', accent: '#b08d57',
  draw: (o, pose, g) => {
    strapHead(o, pose, 0.64, { color: g.color, ink: 0.6 }, 0.01);
    strapHead(o, pose, 0.05, { color: g.color, ink: 0.6 }, 0.01, 0.02);
    for (const k of [1, -1] as const) o.tube([0, 0.33, 0.66, 1].map((t) => { const p = onHead(pose, lerp(0.05, 0.64, t), 0.5 - k * 0.3, 0.006 * pose.size); return { c: p.at, x: mul(cross(p.out, pose.head.z), 0.011 * pose.size), u: mul(p.out, 0.01 * pose.size) }; }), 6, { color: g.color, ink: 0.6 });
  },
});
defineGear('collar', {
  about: 'band round the neck with a metal tag', color: '#d23b3b', accent: '#f2c33d',
  draw: (o, pose, g) => {
    const z = pose.size;
    const n = pose.neck.length - 1;
    strapOn(o, neckRing(pose, n * 0.62, 0.3), 0.022 * z, 0.006 * z, { color: g.color, ink: 0.7 });
    const p = skinAt(stationAt(pose.neck, n * 0.62), 0, 0.03 * z);
    o.ball(boneAt(p.at, pose.withers.z, pose.withers.y), 0.024 * z, 0.026 * z, 0.01 * z, { color: g.accent, ink: 0.5, shine: 0.7 }, 8, 4);
  },
});
defineGear('bell', {
  about: 'brass bell on a strap round the neck', color: '#8a5530', accent: '#e2b13c',
  draw: (o, pose, g) => {
    const z = pose.size;
    const n = pose.neck.length - 1;
    const at = n * 0.42;
    strapOn(o, neckRing(pose, at, 0.3), 0.02 * z, 0.008 * z, { color: g.color, ink: 0.7 });
    const p = skinAt(stationAt(pose.neck, at), 0, 0.012 * z);
    const down = norm(add([0, -1, 0], add(mul(pose.lag, -1.2), mul(pose.withers.x, 0.12 * Math.sin(pose.frame * 0.21)))));
    const b = boneAt(p.at, down, pose.withers.z);
    const cup = (q: number, r: number): Hoop => ({ c: onBone(b, 0, 0, q * z), x: mul(b.x, r * z), u: mul(b.y, r * z) });
    o.tube([cup(0, 0.014), cup(0.012, 0.034), cup(0.05, 0.042), cup(0.075, 0.054), cup(0.083, 0.055)], 10, { color: g.accent, ink: 0.7, shine: 0.9 });
    o.ball({ ...b, at: onBone(b, 0, 0, 0.09 * z) }, 0.015 * z, 0.015 * z, 0.018 * z, { color: tone(g.accent, -0.45), ink: 0.5 }, 6, 4);
  },
});
defineGear('garland', {
  about: 'marigold flowers round the neck', color: '#f59a23', accent: '#e4572e',
  draw: (o, pose, g) => {
    const z = pose.size;
    const n = 22;
    const N = pose.neck.length - 1;
    for (let i = 0; i < n; i++) {
      const v = i / n;
      const s = stationAt(pose.neck, lerp(N * 0.3, 0.2, Math.abs(Math.sin(v * Math.PI)) ** 0.5));
      const p = skinAt(stationAt(pose.neck, lerp(0.5, N * 0.42, 0.5 - 0.5 * Math.cos(v * 2 * Math.PI))), v, 0.022 * z);
      const low = Math.max(0, Math.cos(v * 2 * Math.PI)) ** 2;
      const at = add(p.at, add([0, -0.07 * z * low, 0], mul(pose.lag, -0.2 * low)));
      o.ball(boneAt(at, p.out, s.z), 0.034 * z, 0.034 * z, 0.027 * z, { color: i % 4 === 0 ? g.accent : g.color, ink: 0.55 }, 7, 4);
    }
  },
});
defineGear('blanket', {
  about: 'large cloth over the back with a border', color: '#b3262e', accent: '#f0b93a', seat: { high: 0.022, place: 0.5 },
  draw: (o, pose, g) => {
    const wave = (u: number, v: number) => 0.012 * Math.max(0, Math.abs(v - 0.5) * 2 - 0.5) * (1 + Math.sin(u * 19 + pose.frame * 0.04));
    sheetOn(o, pose, { from: 0.02, to: 0.92, v0: 0.18, v1: 0.82, off: 0.004, thick: 0.014, hem: (u, v) => wave(u, v) }, { color: g.accent }, 14, 20);
    sheetOn(o, pose, { from: 0.07, to: 0.87, v0: 0.215, v1: 0.785, off: 0.012, thick: 0.013, hem: (u, v) => wave(u, 0.5 + (v - 0.5) * 0.9) }, { color: g.color, ink: 0.3 }, 14, 20);
  },
});
defineGear('harness', {
  about: 'collar and straps for pulling a cart or a plough', color: '#5b3a22', accent: '#c8a050',
  draw: (o, pose, g) => {
    const z = pose.size;
    strapOn(o, neckRing(pose, 0.9, 0.3), 0.045 * z, 0.02 * z, { color: g.color });
    strapOn(o, (k) => trunkAt(pose, 0.68 + k * 0.02), 0.025 * z, 0.01 * z, { color: tone(g.color, -0.2) });
    for (const k of [1, -1] as const) {
      const pts = Array.from({ length: 9 }, (_, i) => skinAt(trunkAt(pose, lerp(1.12, -0.2, i / 8)), 0.5 - k * 0.27, 0.014 * z));
      o.tube(pts.map((p) => ({ c: p.at, x: mul(cross(p.out, pose.hips.z), 0.018 * z), u: mul(p.out, 0.008 * z) })), 6, { color: g.color, ink: 0.7 });
    }
  },
});
/** Where a cart, a plough or a rope is fastened on each side: behind the hips, at the end of the harness straps. */
export const drawPoint = (pose: AnimalPose, k: 1 | -1): Vec3 => skinAt(trunkAt(pose, -0.2), 0.5 - k * 0.27, 0.02 * pose.size).at;

/** The pull of one animal, or of a team side by side, on a frame: all that a cart, a plough or a sledge needs to know. */
export interface Pull {
  /** The middle point where the load is hitched, at the height of the straps. It moves with the way, without the shaking of the steps. */
  at: Vec3;
  /** Direction of the pull along the ground, and speed in metres per frame. */
  dir: Vec3; speed: number;
  /** Ends of the harness on both sides of every animal, for shafts and chains. These move with the body. */
  ties: { L: Vec3; R: Vec3 }[];
}
export function pullOf(team: Creature | Creature[], frame: number): Pull {
  const all = Array.isArray(team) ? team : [team];
  let [x, z, s, c, v] = [0, 0, 0, 0, 0];
  const ties = all.map((a) => { const p = a.pose(frame); return { L: drawPoint(p, 1), R: drawPoint(p, -1) }; });
  for (const a of all) {
    const p = a.rootAt(frame);
    const yaw = a.yawAt(frame);
    const back = a.look.build.length * a.size * 0.7;
    x += (p[0] - Math.sin(yaw) * back) / all.length;
    z += (p[2] - Math.cos(yaw) * back) / all.length;
    v += a.speedAt(frame) / all.length;
    s += Math.sin(yaw);
    c += Math.cos(yaw);
  }
  const l = Math.hypot(s, c) || 1;
  const high = ties.reduce((h, t) => h + t.L[1] + t.R[1], 0) / (2 * ties.length);
  return { at: [x, high, z], dir: [s / l, 0, c / l], speed: v, ties };
}

defineGear('howdah', {
  about: 'seat with rails and a roof for an elephant, on a decorated cloth', color: '#b3262e', accent: '#f0b93a', seat: { high: 0.16, place: 0.5, floor: true },
  draw: (o, pose, g) => {
    gearOf('blanket').draw(o, pose, g);
    const s = trunkAt(pose, 0.5);
    const top = onBone(s, 0, s.up + 0.03 * pose.size, 0);
    const b: Bone = { ...s, at: top };
    const L = pose.build.length * pose.size * 0.34;
    const W = s.half * 0.72;
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, paint: LoftPaint) => o.sheet((u, v) => onBone(b, lerp(x0, x1, u), y1, lerp(z0, z1, v)), (u, v) => onBone(b, lerp(x0, x1, u), y0, lerp(z0, z1, v)), 3, 3, paint);
    const m = pose.size;
    // Bolsters fill the room between the flat seat and the round back.
    for (const k of [1, -1] as const) {
      const pad = [-1, -0.6, 0, 0.6, 1].map((q): Hoop => {
        const r = trunkAt(pose, 0.5 + (q * L) / (pose.build.length * m));
        const skin = skinAt(r, 0.5 - k * 0.13, 0).at;
        const over = onBone(b, k * W * 0.78, 0.03 * m, q * L);
        const mid = lerp3(skin, over, 0.5);
        const half = Math.hypot(...sub(over, skin)) / 2 + 0.03 * m;
        return { c: mid, x: mul(b.x, 0.12 * m), u: mul(b.y, half) };
      });
      o.tube(pad, 10, { color: tone(g.color, -0.18) }, [0.03 * m, 0.03 * m]);
    }
    box(-W, W, 0, 0.12 * m, -L, L, { color: g.accent });
    for (const k of [1, -1]) box(k * W - 0.015 * m, k * W + 0.015 * m, 0.3 * m, 0.34 * m, -L, L, { color: g.color });
    box(-W, W, 0.4 * m, 0.44 * m, -L - 0.015 * m, -L + 0.015 * m, { color: g.color });
    for (const x of [1, -1]) for (const q of [1, -1]) o.tube([0, 1].map((t) => ({ c: onBone(b, x * W, t * 1.15 * m, q * L), x: mul(b.x, 0.018 * m), u: mul(b.z, 0.018 * m) })), 6, { color: g.accent, ink: 0.6 });
    const roof = (h: number, r: number): Hoop => ({ c: onBone(b, 0, h * m, 0), x: mul(b.x, W * r), u: mul(b.z, L * r) });
    o.tube([roof(1.12, 1.25), roof(1.18, 1.22), roof(1.3, 0.85), roof(1.4, 0.35), roof(1.46, 0.06)], 14, { color: g.color });
    o.ball({ ...b, at: onBone(b, 0, 1.5 * m, 0) }, 0.035 * m, 0.035 * m, 0.035 * m, { color: g.accent, shine: 0.8 }, 8, 5);
  },
});
defineGear('packs', {
  about: 'two bags for carrying loads', color: '#a9794a', accent: '#6d4526', seat: { high: 0.03, place: 0.5 },
  draw: (o, pose, g) => {
    const z = pose.size;
    sheetOn(o, pose, { from: 0.22, to: 0.8, v0: 0.3, v1: 0.7, off: 0.004, thick: 0.018 }, { color: g.accent }, 6, 12);
    // Bags in proportion to the back that carries them.
    const fit = Math.min(1, trunkAt(pose, 0.5).half / (0.2 * z));
    for (const k of [1, -1] as const) {
      const p = skinAt(trunkAt(pose, 0.5), 0.5 - k * 0.2, 0.07 * fit * z);
      o.ball(boneAt(p.at, pose.hips.z, pose.hips.y), 0.095 * fit * z, 0.16 * fit * z, 0.21 * fit * z, { color: g.color }, 12, 7);
    }
  },
});

