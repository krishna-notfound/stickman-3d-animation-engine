/** Four-legged animals: how the spine, the legs, the neck and the tail hang together, and what every one of them can do. */
import { add, clamp, dot, forwardOf, lerp, lerp3, mul, norm, ramp, sub, twoBone, wrapPi, type Vec3 } from '../math.ts';
import { isSomebody, type Actor } from '../actor.ts';
import { Creature, type Point } from './creature.ts';
import { ringAt } from './design.ts';
import { waveAt, type LegName } from './gaits.ts';
import { boneAt, cross, onBone, spin, turnBone, type AnimalLeg, type AnimalPose, type Bone, type Station } from './pose.ts';

const UP: Vec3 = [0, 1, 0];
const TRUNK = 25;
const NECK = 11;

/** Three bones of a hind leg between two points. Hock and stifle open and close together, as they do in life. */
function hindLeg(from: Vec3, to: Vec3, bones: readonly [number, number, number], fwd: Vec3, give: number): Vec3[] {
  const [a, b, c] = bones;
  const d = sub(to, from);
  const D = Math.max(1e-5, Math.hypot(...d));
  // Chain in a plane: `q` is how far it is folded. Angles are measured from the first bone.
  const chain = (q: number): [number, number][] => {
    const k = [0, 1.45 * q, 1.45 * q - 1.3 * q];
    const p: [number, number][] = [[0, 0], [a, 0]];
    p.push([a + b * Math.cos(k[1]), -b * Math.sin(k[1])]);
    p.push([p[2][0] + c * Math.cos(k[2]), p[2][1] - c * Math.sin(k[2])]);
    return p;
  };
  const size = (q: number) => { const e = chain(q)[3]; return Math.hypot(e[0], e[1]); };
  let [lo, hi] = [0.04, 1.95];
  let k = 1;
  if (D >= size(lo)) {
    k = Math.min(give, D / size(lo));
    hi = lo;
  } else for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (size(mid) > D) lo = mid;
    else hi = mid;
  }
  const p = chain((lo + hi) / 2);
  const e = p[3];
  const len = Math.hypot(e[0], e[1]);
  const dir = mul(d, 1 / D);
  const f = norm(sub(fwd, mul(dir, dot(fwd, dir))));
  // Turn the chain so that its end lies on the line; the stifle points forward.
  const [cx, sx] = [e[0] / len, e[1] / len];
  return p.map(([x, y], i) => {
    if (i === 3) return D <= size(0.04) * give ? to : add(from, mul(dir, size(0.04) * give));
    const [u, v] = [(x * cx + y * sx) * k, (-x * sx + y * cx) * k];
    return add(from, add(mul(dir, u), mul(f, v)));
  });
}

/** Anything that walks on legs and has a back, a neck and a tail: beasts and birds. */
export abstract class Walker extends Creature {
  /** Where body and joints are, without legs, neck and head. */
  protected frame(t: number): { hips: Bone; withers: Bone; bend: number; arch: number; yaw: number; tuck: number; k: number; g: ReturnType<Creature['gaitAt']>['g']; phase: number; air: { fore: number; hind: number } } {
    const b = this.look.build;
    const z = this.size;
    const L = b.length * z;
    const leg = b.withers * z;
    const { g, k, phase } = this.gaitAt(t);
    const pf = this.placeAt(t, L / 2);
    const ph = this.placeAt(t, -L / 2);
    const air = this.airAt(t);
    const yaw = Math.atan2(pf.x - ph.x, pf.z - ph.z);
    const fwd = forwardOf(yaw);
    const wave = (w: Parameters<typeof waveAt>[0]) => waveAt(w, phase) * k;
    const low = (g.low ?? 0) * k * leg;
    const rise = wave(g.bob) * leg - low + this.channel('lift', t) * z;
    const rock = wave(g.rock) * L * 0.5;
    const gf = air.base === null ? this.level(pf.x, pf.z) + air.fore : air.fore;
    const gh = air.base === null ? this.level(ph.x, ph.z) + air.hind : air.hind;
    const yf = gf + leg + rise + rock - this.channel('front', t) * z;
    const yh = gh + b.hip * z + rise - rock - this.channel('hind', t) * z;
    // The spine keeps its length when one end goes up or down. `anchor` says which end stays over its feet.
    const dy = clamp(yf - yh, -L * 0.985, L * 0.985);
    const flat = Math.sqrt(L * L - dy * dy);
    const a = clamp(this.channel('anchor', t), 0, 1);
    const mid = this.placeAt(t);
    const gone = this.channel('shift', t) * z;
    const side = this.channel('aside', t) * z;
    const left: Vec3 = [fwd[2], 0, -fwd[0]];
    const at = (s: number, y: number): Vec3 => [mid.x + fwd[0] * (s + gone) + left[0] * side, y, mid.z + fwd[2] * (s + gone) + left[2] * side];
    const back = lerp(-L / 2, L / 2 - flat, a);
    const H = at(back, yh);
    const W = at(back + flat, yh + dy);
    const axis = norm(sub(W, H));
    const roll = this.channel('roll', t) + g.roll * Math.sin(2 * Math.PI * phase) * k + this.channel('shake', t) * 0.16 * Math.sin(t * 2.1);
    const base = turnBone(boneAt(H, axis, UP), 0, 0, roll);
    const bend = clamp(wrapPi(pf.yaw - ph.yaw) + this.channel('bend', t), -1.1, 1.1);
    const arch = wave(g.flex) + this.channel('arch', t);
    return { hips: turnBone(base, -arch * 0.5, -bend / 2), withers: turnBone({ ...base, at: W }, arch * 0.5, bend / 2), bend, arch, yaw, tuck: air.tuck, k, g, phase, air };
  }
  /** The curved line of the back. Place 0 is the hip joint, 1 the withers joint. */
  private spine(t: number, F: ReturnType<Walker['frame']>, place: number): Bone {
    const L = this.look.build.length * this.size;
    const q = place - place * place;
    const axis = norm(sub(F.withers.at, F.hips.at));
    const flat = boneAt(F.hips.at, axis, norm(add(F.hips.y, F.withers.y)));
    const at = add(add(F.hips.at, mul(axis, place * L)), add(mul(flat.x, -F.bend * 0.5 * L * q), mul(flat.y, F.arch * 0.5 * L * q)));
    const s = clamp(place, -0.35, 1.35) - 0.5;
    const shake = this.channel('shake', t);
    return turnBone({ ...flat, at }, F.arch * s, F.bend * s, shake ? 0.3 * shake * Math.sin(t * 2.1 - place * 2.4) : 0);
  }

  protected legPose(t: number, name: LegName, F: ReturnType<Walker['frame']>): AnimalLeg {
    const b = this.look.build;
    const z = this.size;
    const fore = name[1] === 'F';
    const k = name[0] === 'L' ? 1 : -1;
    const s = b.foot.size * z;
    const list = this.footfalls(name);
    let i = 0;
    while (i < list.length - 1 && list[i + 1].lift <= t) i++;
    const cur = list[i];
    const next = list[i + 1];
    const J = fore ? F.withers : F.hips;
    const air = fore ? F.air.fore : F.air.hind;
    const leg = b.withers * z;
    const track = b.track[fore ? 1 : 0] * z;
    const flat = forwardOf(F.yaw);
    let toe: Vec3;
    let yaw = cur.yaw;
    let pitch = 0;
    let planted = true;
    const toeOf = (at: Vec3, y: number): Vec3 => add(at, mul(forwardOf(y), s));
    const roll = 0.62;
    if (t < cur.land) {
      const prev = list[i - 1] ?? cur;
      const u = clamp((t - cur.lift) / Math.max(1e-6, cur.land - cur.lift), 0, 1);
      planted = false;
      // The way of a swinging foot is planned beside the moving body: a little further back, then forward past its mark, and back onto it.
      const base = (q: number) => { const p = this.placeAt(q, (fore ? 0.5 : -0.5) * b.length * z); return { p, f: forwardOf(p.yaw) }; };
      const rel = (at: Vec3, q: number): [number, number] => { const { p, f } = base(q); const d = [at[0] - p.x, at[2] - p.z]; return [d[0] * f[0] + d[1] * f[2], d[0] * f[2] - d[1] * f[0]]; };
      const [a0, a1] = rel(toeOf(prev.at, prev.yaw), cur.lift);
      const [b0, b1] = rel(toeOf(cur.at, cur.yaw), cur.land);
      const e = u * u * (3 - 2 * u) - (F.g.sweep ?? 0.055) * Math.sin(2 * Math.PI * u) * Math.min(1, Math.abs(b0 - a0) / (0.3 * leg));
      const { p, f } = base(t);
      // On its way forward a hind foot swings round the fore foot.
      const round = fore ? 0 : (F.g.spread ?? 0) * F.k * k * track * 0.9 * Math.sin(Math.PI * u);
      const [r0, r1] = [lerp(a0, b0, e), lerp(a1, b1, ramp(u, 0, 1)) + round];
      toe = [p.x + f[0] * r0 + f[2] * r1, 0, p.z + f[2] * r0 - f[0] * r1];
      const far = clamp((Math.hypot(b0 - a0, b1 - a1)) / (0.7 * b.reach * z), 0.25, 1);
      const lift = (fore ? F.g.liftF : F.g.liftH) * Math.max(0.4, F.k) * leg * far;
      const hump = Math.sin(Math.PI * u ** 0.85);
      const level = lerp(prev.at[1], cur.at[1], ramp(u, 0.05, 0.75));
      const tuck = F.tuck * leg * (fore ? 0.3 : 0.2) * Math.sin(Math.PI * u) ** 0.6;
      const jump = this.airAt(t).base === null ? air * Math.min(1, Math.sin(Math.PI * u) * 2.2) : Math.max(0, air - level) * Math.min(1, Math.sin(Math.PI * u) * 2.2);
      // Folded, but never into the body.
      const roof = J.at[1] - (fore ? 0.36 : 0.44) * leg;
      toe[1] = Math.max(Math.min(level + jump + hump * lift + tuck, Math.max(roof, level + jump * 0.5)), this.ground(toe[0], toe[2]) + 0.012 * z * hump);
      yaw = prev.yaw + wrapPi(cur.yaw - prev.yaw) * ramp(u, 0, 0.8);
      const curl = 0.55 + clamp(lift / (0.3 * leg), 0, 1) * (fore ? 1 : 0.75) + F.tuck * 0.5;
      pitch = u < 0.3 ? lerp(roll * far, curl, ramp(u, 0, 0.3)) : lerp(curl, -0.16 * far, ramp(u, 0.3, 0.86)) * (1 - ramp(u, 0.86, 1));
    } else {
      toe = toeOf(cur.at, cur.yaw);
      // Before it leaves the ground, the foot rolls over its toe.
      if (next) {
        const stay = next.lift - cur.land;
        const n = Math.min(6, stay * 0.36);
        const far = clamp(Math.hypot(next.at[0] - cur.at[0], next.at[2] - cur.at[2]) / (1.4 * b.reach * z), 0, 1);
        pitch = roll * far * ramp(t, next.lift - n, next.lift, 'in');
      }
    }
    let foot = turnBone(boneAt([0, 0, 0], forwardOf(yaw), UP), pitch);
    foot = { ...foot, at: sub(toe, mul(foot.z, s)) };

    if (this.holdAt(t)) {
      // Carried: the legs hang and dangle a little.
      const hang = onBone(J, k * track, 0, 0);
      const swing = 0.08 * Math.sin(t * 0.16 + (fore ? 0 : 1.4) + k);
      foot = turnBone(boneAt([hang[0] + flat[0] * swing * leg, J.at[1] - leg * 0.86, hang[2] + flat[2] * swing * leg], flat, UP), 0.7);
      planted = false;
    }
    // Feet that were taken off the ground on purpose: pawing, kicking, lying down.
    for (const q of this.free) {
      if (q.leg !== name || t <= q.t || t >= q.until + q.out) continue;
      const w = ramp(t, q.t, q.t + q.in) * (1 - ramp(t, q.until, q.until + q.out));
      if (w <= 0) continue;
      const p = q.at(t);
      let to: Vec3;
      let dir = flat;
      if (q.world) to = p;
      else {
        const left: Vec3 = [flat[2], 0, -flat[0]];
        to = add(J.at, add(mul(left, k * p[0] * z), mul(flat, p[2] * z)));
        to[1] = this.level(to[0], to[2]) + p[1] * z;
        dir = flat;
      }
      const turned = turnBone(boneAt(to, dir, UP), q.pitch);
      const at = lerp3(foot.at, to, w);
      at[1] += Math.sin(Math.PI * w) * 0.05 * z;
      foot = { ...boneAt(at, lerp3(foot.z, turned.z, w), lerp3(foot.y, turned.y, w)) };
      planted = false;
    }

    const top = onBone(J, k * track * 0.92, 0, 0);
    const floor = this.ground(foot.at[0], foot.at[2]);
    const jointOf = (f: Bone): Vec3 => onBone(f, 0, b.foot.high * z, -s * 0.42);
    // A leg that carries stretches a little at full speed, as a drawn one would. In the air it has its own length.
    const give = planted ? 1.3 : 1.12;
    let joints = this.legTo(top, jointOf(foot), J, fore, give);
    const miss = (q: Vec3[], f: Bone) => Math.hypot(...sub(jointOf(f), q[3]));
    if (miss(this.legTo(top, jointOf(foot), J, fore, 1.12), foot) > 0.0005) {
      if (planted) {
        // Out of reach: the heel comes up as far as it must, and the toe stays where it is.
        let [lo, hi] = [0, 1.25];
        const tryIt = (a: number): Bone => { const f = turnBone(foot, a); return { ...f, at: sub(toe, mul(f.z, s)) }; };
        for (let q = 0; q < 9; q++) {
          const mid = (lo + hi) / 2;
          const f = tryIt(mid);
          if (miss(this.legTo(top, jointOf(f), J, fore, 1.12), f) > 0.0005) lo = mid;
          else hi = mid;
        }
        const up = tryIt(hi);
        const with_ = this.legTo(top, jointOf(up), J, fore, give);
        if (miss(with_, up) < miss(joints, foot)) [foot, joints] = [up, with_];
      }
      // In the air the foot is simply where the leg ends.
      if (!planted) foot = { ...foot, at: add(foot.at, sub(joints[3], jointOf(foot))) };
    }
    return { name, joints, foot, planted, floor };
  }
  /** The joints of a leg from the body to the joint above the foot. */
  protected legTo(top: Vec3, joint: Vec3, J: Bone, fore: boolean, give: number): Vec3[] {
    const b = this.look.build;
    const z = this.size;
    if (fore) {
      const { blade, arm, cannon } = b.fore;
      // The shoulder blade glides on the ribs and swings with the leg.
      const d = sub(joint, top);
      const ahead = dot(d, J.z);
      const T = add(top, mul(J.z, clamp(ahead * 0.3, -0.1 * z, 0.11 * z)));
      const swing = clamp(Math.atan2(ahead, Math.max(0.1 * z, -dot(d, J.y))) * 0.55 - 0.12, -0.75, 0.6);
      const elbow = add(T, mul(spin(mul(J.y, -1), J.x, -swing), blade * z));
      const ik = twoBone(elbow, joint, arm * z, cannon * z, add(J.z, mul(J.y, 0.15)), give);
      return [T, elbow, ik.mid, ik.end];
    }
    return hindLeg(top, joint, [b.hind.thigh * z, b.hind.shin * z, b.hind.cannon * z], J.z, give);
  }

  protected computePose(t: number): AnimalPose {
    const b = this.look.build;
    const z = this.size;
    const F = this.frame(t);
    const ch = (c: Parameters<Creature['channel']>[0]) => this.channel(c, t);
    const mood = this.moodAt(t);

    // Loose things follow late: hair, tail, bells.
    let lag: Vec3 = [0, 0, 0];
    const mid = (q: number): Vec3 => { const f = this.frameFast(q); return f; };
    let [p1, p0] = [mid(t), mid(t - 1)];
    const speed = sub(p1, p0);
    for (let i = 1; i <= 14; i++) {
      const p2 = mid(t - i - 1);
      const a: Vec3 = [p1[0] - 2 * p0[0] + p2[0], p1[1] - 2 * p0[1] + p2[1], p1[2] - 2 * p0[2] + p2[2]];
      const w = Math.exp(-0.22 * i) * Math.sin(0.52 * i);
      lag = add(lag, mul(a, -w * 1.6));
      p1 = p0;
      p0 = p2;
    }
    // Wind of its own speed.
    lag = add(lag, [-speed[0] * 0.75, -speed[1] * 0.5 + Math.min(0.05, Math.hypot(speed[0], speed[2]) * 0.22), -speed[2] * 0.75]);
    const L = Math.hypot(...lag);
    if (L > 0.3) lag = mul(lag, 0.3 / L);

    const breath = 1 + 0.012 * ch('breath') * Math.sin(t * 0.085 + this.seed);
    const [r0, r1] = [b.trunk[0][0], b.trunk[b.trunk.length - 1][0]];
    const trunk: Station[] = Array.from({ length: TRUNK }, (_, i) => {
      const place = lerp(r0, r1, i / (TRUNK - 1));
      const [m, half, up, down] = ringAt(b.trunk, place);
      const s = this.spine(t, F, place);
      return { ...s, at: onBone(s, 0, m * z, 0), half: half * z * breath, up: up * z, down: down * z * breath };
    });

    // ---- neck and head
    const W = F.withers;
    const root = onBone(W, 0, b.neck.at[1] * z, b.neck.at[0] * z);
    const tip = Math.asin(clamp(W.z[1], -1, 1));
    const long = b.neck.length * z;
    const face = b.head.length * z;
    const look = this.lookState(t, add(root, mul(UP, long * 0.6)), F.yaw);
    const nod = waveAt(F.g.nod, F.phase) * F.k;
    const rise = b.neck.angle + F.g.neck * F.k + ch('neck') + mood.value((m) => m.neck) + tip * 0.62 + look.pitch * 0.35 + nod + 0.03 * Math.sin(t * 0.05 + this.seed * 2);
    const turnBy = look.yaw * 0.5 + ch('side') + 0.1 * this.twitch(t, 3, 130, 70, 0.5) * (this.random(Math.floor(t / 130)) > 0.5 ? 1 : -1);
    const aim = (yaw: number, up: number): Vec3 => { const f = forwardOf(yaw); return [f[0] * Math.cos(up), Math.sin(up), f[2] * Math.cos(up)]; };
    let poll = add(root, mul(aim(F.yaw + F.bend * 0.4 + turnBy, rise), long));
    // The head keeps its own level while the neck nods.
    const down = b.head.angle + F.g.face * F.k + ch('face') - look.pitch * 0.55 - tip * 0.3 - nod * 0.7;
    let nose = aim(F.yaw + F.bend * 0.5 + turnBy + look.yaw * 0.42 + ch('turn'), -down);
    const reach = this.reachAt(t);
    if (reach && reach.w > 0) {
      const to = reach.at;
      const ik = twoBone(root, to, long, face * 1.02, add(mul(UP, 0.9), mul(forwardOf(F.yaw), 0.75)), 1.06);
      poll = lerp3(poll, ik.mid, reach.w);
      nose = norm(lerp3(nose, sub(ik.end, ik.mid), reach.w));
      // On the way there the neck keeps its length.
      poll = add(root, mul(norm(sub(poll, root)), lerp(long, Math.hypot(...sub(ik.mid, root)), reach.w)));
    }
    const thrust = this.headBob(t, F.phase, F.k);
    if (thrust) poll = add(poll, mul(forwardOf(F.yaw), thrust));
    const tilt = ch('tilt') + ch('shake') * 0.5 * Math.sin(t * 2.1 + 1);
    let head = boneAt(poll, nose, lerp3(UP, W.y, 0.35));
    if (Math.abs(nose[1]) > 0.93) head = boneAt(poll, nose, add(mul(sub(poll, root), 1), mul(forwardOf(F.yaw), nose[1] < 0 ? 0.6 * long : -0.6 * long)));
    head = turnBone(head, 0, 0, tilt);

    const along = norm(sub(poll, root));
    const curveUp = boneAt(root, along, W.y);
    const c1 = add(add(root, mul(along, long * 0.5)), mul(curveUp.y, b.neck.arch * long));
    const start = trunk[TRUNK - 1];
    void start;
    const neck: Station[] = Array.from({ length: NECK }, (_, i) => {
      const q = i / (NECK - 1);
      const at = add(add(mul(root, (1 - q) ** 2), mul(c1, 2 * q * (1 - q))), mul(poll, q * q));
      const dir = add(mul(sub(c1, root), 2 * (1 - q)), mul(sub(poll, c1), 2 * q));
      const [m, half, up, dn] = ringAt(b.neck.rings, q);
      // Built from its left side, which stays true when a camel holds its neck upright.
      const s = boneAt(at, dir, cross(norm(dir), lerp3(W.x, head.x, q * 0.6)));
      return { ...s, at: onBone(s, 0, m * z, 0), half: half * z, up: up * z, down: dn * z };
    });

    // ---- ears, tail
    const back = mood.value((m) => m.ears) + ch('ears');
    const wide = mood.value((m) => m.earOut ?? 0) + ch('earOut');
    const turnEar = (k: number) => back * 0.75 - look.ear * 0.25 + 0.55 * this.twitch(t, k > 0 ? 21 : 22, 74, 13, 0.55) + 0.12 * nod;
    const ears = { L: [turnEar(1), wide - clamp(look.yaw * look.ear, -0.6, 0.6) * 0.3], R: [turnEar(-1), wide + clamp(look.yaw * look.ear, -0.6, 0.6) * 0.3] } as AnimalPose['ears'];

    const T = b.tail;
    const first = trunk[0];
    const n = 7;
    const tail: Vec3[] = [onBone(first, 0, first.up * 0.62, first.half * 0.25)];
    if (T.length > 0) {
      const lift = mood.value((m) => m.tail) + ch('tail') + 0.32 * F.k * clamp(this.speedAt(t) / 0.16, 0, 1);
      const swish = this.twitch(t, 41, 88, 34, 0.62) * Math.sin(t * 0.34) * 0.75;
      const wag = ch('wag') * Math.sin(t * 0.85);
      const loose = 1 - (T.stiff ?? 0);
      const step = (T.length * z) / (n - 1);
      for (let i = 1; i < n; i++) {
        const q = i / (n - 1);
        const a = T.angle + tip * 0.8 - lift * (1 - 0.55 * q) + T.curl * q;
        const s = ch('tailSide') + (swish + wag) * (0.35 + 0.65 * q) + 0.05 * Math.sin(t * 0.06 + i * 0.5);
        const f = forwardOf(F.yaw + Math.PI - F.bend * 0.5 - s);
        let p = add(tail[i - 1], mul([f[0] * Math.cos(a), -Math.sin(a), f[2] * Math.cos(a)], step));
        p = add(p, mul(lag, 0.32 * q * loose));
        // Each piece keeps its length, and nothing goes into the ground.
        p = add(tail[i - 1], mul(norm(sub(p, tail[i - 1])), step));
        const floor = this.ground(p[0], p[2]) + T.thick[1] * z * 0.7;
        if (p[1] < floor) p[1] = floor;
        tail.push(p);
      }
    }

    const faceState = this.faceAt(t);
    faceState.gazeX = clamp(look.eyeX + ch('gazeX'), -1, 1);
    faceState.gazeY = clamp(look.eyeY + ch('gazeY'), -1, 1);
    const jaw = clamp(ch('jaw') + mood.value((m) => m.jaw ?? 0), 0, 1.1);
    const pose: AnimalPose = {
      frame: t, build: b, size: z, root: this.rootAt(t), yaw: F.yaw, hips: F.hips, withers: F.withers, trunk, neck, head, jaw, ears,
      legs: this.legs.map((l) => this.legPose(t, l, F)), tail, lag, face: faceState,
    };
    if (b.nose) pose.nose = this.noseLine(t, pose);
    return pose;
  }
  /** Middle of the body without anything else: for what hangs loose. */
  private frameFast(t: number): Vec3 {
    const F = this.frame(t);
    return lerp3(F.hips.at, F.withers.at, 0.55);
  }
  /** Birds that walk hold their head still and then push it forward: metres before its place. */
  protected headBob(_t: number, _phase: number, _k: number): number {
    return 0;
  }
  /** The trunk of an elephant. Overridden by it. */
  protected noseLine(_t: number, pose: AnimalPose): Vec3[] {
    return [pose.head.at];
  }

  // ---------------------------------------------------------------- what they can do

  /** Point on the ground before the mouth. */
  protected before(t: number, ahead: number): Vec3 {
    const b = this.look.build;
    const p = this.placeAt(t, (b.length * 0.5 + b.neck.at[0] + ahead) * this.size);
    return [p.x, this.ground(p.x, p.z) + 0.035 * this.size, p.z];
  }
  /** Bring the mouth down to the ground, as far as the neck needs help from the forelegs. */
  private bow(t: number, until: number, at: (f: number) => Vec3, frames = 18): void {
    const b = this.look.build;
    const z = this.size;
    const p = this.placeAt(t, b.length * 0.5 * z);
    const q = at(t + frames);
    const root = [p.x + forwardOf(p.yaw)[0] * b.neck.at[0] * z, this.ground(p.x, p.z) + (b.withers + b.neck.at[1]) * z, p.z + forwardOf(p.yaw)[2] * b.neck.at[0] * z];
    const need = Math.hypot(q[0] - root[0], q[1] - root[1], q[2] - root[2]) / z - (b.neck.length + b.head.length * 1.02) * 0.985;
    this.reachTo(at, t, { frames, until, out: 16 });
    if (need > 0) this.pulse('front', t, Math.min(0.3 * b.withers, need * 1.15), frames, until - t - frames, 16);
    this.pulse('ears', t, 0.1, 10, until - t - 10, 12);
  }
  /** Eat grass, standing. Returns the end frame. */
  graze(t: number, until: number): number {
    const b = this.look.build;
    const spot = this.before(t, 0.42 * b.neck.length);
    const side = forwardOf(this.placeAt(t).yaw + Math.PI / 2);
    // It pulls at the grass with small jerks, and now and then tries another tuft.
    const at = (f: number): Vec3 => {
      const n = Math.floor((f - t) / 46);
      const w = ramp((f - t) - n * 46, 0, 9);
      const x = lerp(this.random(n - 1 + 70) - 0.5, this.random(n + 70) - 0.5, w) * 0.24 * this.size;
      const tug = Math.max(0, Math.sin(f * 0.42)) ** 3 * 0.035 * this.size;
      return add(spot, add(mul(side, x), [0, tug, 0]));
    };
    this.bow(t, until - 16, at);
    for (let f = t + 20; f < until - 20; f += 11) this.pulse('jaw', f, 0.2, 4, 0, 5);
    this.note('graze', t, until);
    return until;
  }
  /** Eat from a place: a trough, a bucket, the hand of somebody. */
  eat(p: Point, t: number, until: number): number {
    const at = this.pointOf(p);
    this.bow(t, until - 14, (f) => add(at(f), [0, 0.012 * this.size * Math.sin(f * 0.6), 0]), 14);
    for (let f = t + 15; f < until - 14; f += 9) this.pulse('jaw', f, 0.24, 4, 0, 4);
    this.note('eat', t, until);
    return until;
  }
  /** Drink from a place, or from the ground in front. */
  drink(t: number, until: number, p?: Point): number {
    const at = p ? this.pointOf(p) : () => this.before(t, 0.4 * this.look.build.neck.length);
    this.bow(t, until - 16, at);
    for (let f = t + 22; f < until - 18; f += 14) this.pulse('jaw', f, 0.09, 3, 1, 5).pulse('ears', f, 0.22, 4, 0, 6);
    this.note('drink', t, until);
    return until;
  }
  /** Smell something, or the ground. */
  sniff(t: number, p?: Point, frames = 44): number {
    const at = p ? this.pointOf(p) : () => add(this.before(t, 0.5 * this.look.build.neck.length), [0, 0.05 * this.size, 0]);
    this.bow(t, t + frames - 12, (f) => add(at(f), [0, 0.012 * this.size * Math.sin(f * 1.5), 0]), 12);
    this.note('sniff', t, t + frames);
    return t + frames;
  }
  /** Shake from head to tail. */
  shakeOff(t: number): number {
    this.pulse('shake', t, 1, 5, 18, 8).pulse('front', t, 0.03, 5, 18, 8).pulse('neck', t, -0.3, 6, 16, 9).pulse('earOut', t, 0.5, 4, 18, 8);
    this.note('shakeOff', t, t + 31);
    return t + 31;
  }
  /** The first moment of a fright. Quadrupeds hop, birds spread their wings. */
  protected scare(t: number): void {
    this.mood('scared', t);
  }
  /** Run away from something. Returns the end frame. */
  flee(from: Point, t: number, far = 8): number {
    const p = this.pointOf(from)(t);
    const now = this.placeAt(t);
    const d = norm([now.x - p[0], 0, now.z - p[2]]);
    this.scare(t);
    return this.gallopTo([now.x + d[0] * far, now.z + d[2] * far], t + 9);
  }
  /** Follow somebody at a distance, choosing the gait by their speed. Works in pieces of `every` frames. */
  follow(who: Actor | Creature, t: number, until: number, o: { gap?: number; side?: number; every?: number } = {}): number {
    const gap = o.gap ?? 0.9 + this.look.build.length * this.size;
    const every = o.every ?? 30;
    let f = t;
    while (f < until - 8) {
      const g = Math.min(until, f + every);
      const [a, b] = [who.rootAt(g - 1), who.rootAt(g)];
      const move = [b[0] - a[0], b[2] - a[2]];
      const now = this.placeAt(f);
      const v = Math.hypot(move[0], move[1]);
      const dir = v > 0.004 ? Math.atan2(move[0], move[1]) : Math.atan2(b[0] - now.x, b[2] - now.z);
      const s = o.side ?? 0;
      const goal: [number, number] = [b[0] - Math.sin(dir) * gap - Math.cos(dir) * s, b[2] - Math.cos(dir) * gap + Math.sin(dir) * s];
      const d = Math.hypot(goal[0] - now.x, goal[1] - now.z);
      if (d < 0.12 * this.size) { f = g; continue; }
      const mps = (d / (g - f)) * 30;
      const walk = this.tempo(this.gaitNamed(this.gaits.walk)).speed * 30;
      const trot = this.tempo(this.gaitNamed(this.gaits.trot)).speed * 30;
      const gait = mps < walk * 1.5 ? this.gaits.walk : mps < trot * 1.45 ? this.gaits.trot : this.gaits.run;
      f = this.go(goal, f, { gait, frames: g - f });
    }
    this.lookAt(who, t);
    return f;
  }
}

export abstract class Quadruped extends Walker {
  /** Rise on the hind legs. The rider has to hold on. */
  rear(t: number, hold = 20, high = 1): number {
    const b = this.look.build;
    const L = b.length;
    const up = -Math.min(L * 0.92, L * 0.76 * high);
    const out = 16;
    this.pulse('hind', t, 0.09 * b.hip, 8, 0, 8).pulse('front', t, 0.05 * b.withers, 6, 0, 5);
    this.pulse('front', t + 6, up, 13, hold, out).pulse('anchor', t + 2, -0.5, 6, hold + 14, out).pulse('hind', t + 8, 0.1 * b.hip, 12, hold, out);
    this.pulse('shift', t + 6, 0.02 * b.hip, 12, hold, out);
    this.pulse('neck', t + 6, -0.35, 12, hold, out).pulse('face', t + 8, 0.2, 10, hold, out).pulse('tail', t + 6, -0.3, 10, hold, out);
    for (const [leg, d] of [['LF', 0], ['RF', Math.PI]] as const) {
      // Forelegs folded, hoofs beating the air.
      this.foot(leg, t + 7, (f) => [b.track[1] * 1.1, this.rise(f) - 0.4 * b.withers + 0.07 * Math.sin(f * 0.42 + d), 0.27 * b.withers + 0.1 * b.withers * Math.sin(f * 0.42 + d + 0.8)], { in: 10, until: t + 19 + hold, out: out - 2, pitch: 1.1 });
    }
    this.note('rear', t, t + 19 + hold + out);
    return t + 19 + hold + out;
  }
  /** Height of the withers joint above the ground, in metres of a grown animal. */
  protected rise(t: number): number {
    const F = this.frame(t);
    return (F.withers.at[1] - this.level(F.withers.at[0], F.withers.at[2])) / this.size;
  }
  protected riseHind(t: number): number {
    const F = this.frame(t);
    return (F.hips.at[1] - this.level(F.hips.at[0], F.hips.at[2])) / this.size;
  }
  /** Put a forefoot on a point in the world. */
  pawOn(leg: 'LF' | 'RF', t: number, at: (f: number) => Vec3, o: { in?: number; until?: number; out?: number } = {}): this {
    return this.foot(leg, t, at, { ...o, world: true, pitch: -0.7 });
  }
  /** Throw both hind legs up and out. Once is a kick, several times is bucking. */
  kick(t: number, o: { high?: number } = {}): { hit: number; end: number } {
    const b = this.look.build;
    const h = o.high ?? 1;
    const hit = t + 13;
    this.pulse('front', t, 0.07 * b.withers, 7, 10, 10).pulse('hind', t, 0.06 * b.hip, 5, 0, 4).pulse('hind', t + 5, -0.34 * b.hip * h, 7, 3, 9).pulse('anchor', t, 0.5, 5, 18, 8);
    this.pulse('neck', t + 2, -0.7, 9, 5, 10).pulse('ears', t, 0.9, 4, 18, 8).pulse('tail', t + 5, 0.7, 6, 5, 9);
    for (const leg of ['LH', 'RH'] as const) this.foot(leg, t + 5, (f) => {
      const out = ramp(f, t + 8, hit, 'in') * (1 - ramp(f, hit + 3, hit + 11));
      return [b.track[0], this.riseHind(f) - lerp(0.62, 0.12, out) * b.hip, lerp(0.05, -0.92, out) * b.hip];
    }, { in: 4, until: hit + 6, out: 6, pitch: 1.4 });
    this.note('kick', t, hit + 12);
    return { hit, end: hit + 13 };
  }
  buck(t: number, times = 2): number {
    let f = t;
    for (let i = 0; i < times; i++) {
      this.pulse('arch', f, 0.42, 6, 4, 9).pulse('front', f + 13, -0.18, 6, 1, 6);
      f = this.kick(f, { high: 0.85 }).end + 1;
    }
    this.note('buck', t, f);
    return f;
  }
  /** Scrape the ground with a forefoot: impatient, or about to charge. */
  paw(t: number, times = 3, leg: 'LF' | 'RF' = 'RF'): number {
    const b = this.look.build;
    const n = 15;
    const end = t + times * n + 8;
    this.foot(leg, t, (f) => {
      const u = ((f - t) / n) % 1;
      const back = ramp(u, 0.35, 0.8);
      return [b.track[1], u < 0.35 ? 0.2 * b.withers * Math.sin((Math.PI * u) / 0.7) + 0.01 : 0.2 * b.withers * (1 - back) ** 2 * Math.cos(Math.PI * 0.5 * back) + 0.006, lerp(0.3, -0.12, u < 0.35 ? 1 - u / 0.35 : back) * b.withers * 0.9];
    }, { in: 5, until: end - 8, out: 8, pitch: 0.35 });
    this.pulse('neck', t, -0.25, 8, times * n - 8, 10).pulse('face', t, 0.25, 8, times * n - 8, 10);
    this.note('paw', t, end);
    return end;
  }
  protected scare(t: number): void {
    this.startle(t);
  }
  /** Jump with fright: head up, eyes wide, a small hop away. */
  startle(t: number): number {
    this.mood('scared', t);
    this.pulse('front', t, -0.16, 4, 3, 9, 'out').pulse('anchor', t, -0.4, 3, 8, 8).pulse('hind', t, 0.07, 4, 5, 9).pulse('neck', t, 0.35, 4, 14, 14, 'out');
    for (const leg of ['LF', 'RF'] as const) this.foot(leg, t + (leg === 'LF' ? 0 : 1), () => [this.look.build.track[1] * 1.35, 0.13 * this.look.build.withers, 0.1], { in: 3, until: t + 8, out: 5, pitch: 0.4 });
    this.note('startle', t, t + 20);
    return t + 20;
  }
  /** Lie down with the legs folded beside the body. With `until`, get up again from that frame. Returns when it lies, and when it stands. */
  lieDown(t: number, o: { until?: number; side?: 'L' | 'R' } = {}): { down: number; end: number } {
    const b = this.look.build;
    const still = t <= 0;
    const at0 = still ? -1000 : t;
    const n = 40;
    const until = o.until ?? Infinity;
    const [, , , belly] = ringAt(b.trunk, 0.85);
    const [, , , rump] = ringAt(b.trunk, 0.1);
    const stay = Number.isFinite(until) ? until - at0 - n : 1e6;
    // First the knees, then the hindquarters. Getting up goes the other way round.
    this.pulse('front', at0, b.withers - belly * 0.94, n * 0.55, stay + n * 0.45 + 12, 20).pulse('hind', at0 + n * 0.24, b.hip - rump * 0.94, n * 0.76, stay, 22);
    const k = b.fore.arm;
    for (const leg of ['LF', 'RF'] as const) this.foot(leg, at0 + (leg === 'LF' ? 0 : 5), [b.track[1] * 1.55, 0.03 * b.withers, 0.06 * b.withers - k * 0.15], { in: n * 0.5, until: Number.isFinite(until) ? until + 8 : until, out: 14, pitch: 1.5 });
    for (const leg of ['LH', 'RH'] as const) this.foot(leg, at0 + n * 0.45, [b.track[0] * 2.1, 0.012, 0.34 * b.hip], { in: n * 0.5, until, out: 16 });
    // The nose stays off the ground while the knees go down.
    this.pulse('neck', at0, 0.42, 14, n - 26, 16);
    if (Number.isFinite(until)) this.pulse('neck', until, 0.35, 12, 6, 14);
    this.note('lieDown', t, still ? t + 1 : t + n);
    if (Number.isFinite(until)) this.note('getUp', until, until + 32);
    return { down: still ? t : t + n, end: Number.isFinite(until) ? until + 34 : t + n };
  }
  /** Fall on the side and stay down. With `until`, roll up and stand again. */
  fall(t: number, o: { side?: 'L' | 'R'; until?: number } = {}): { hit: number; end: number } {
    const b = this.look.build;
    const k = o.side === 'R' ? -1 : 1;
    const until = o.until ?? Infinity;
    const stay = Number.isFinite(until) ? until - t - 16 : 1e6;
    const [, half] = ringAt(b.trunk, 0.5);
    this.pulse('front', t, b.withers - half * 0.98, 14, stay, 24, 'fall').pulse('hind', t + 1, b.hip - half * 0.98, 15, stay, 24, 'fall').pulse('roll', t + 2, k * 1.45, 14, stay, 22, 'fall').pulse('aside', t + 2, k * 0.35 * b.withers, 14, stay, 22);
    for (const leg of ['LF', 'RF', 'LH', 'RH'] as const) {
      const fore = leg[1] === 'F';
      const upper = (leg[0] === 'L') === (k < 0);
      this.foot(leg, t + (upper ? 0 : 3), (f) => { const w = (leg[0] === 'L' ? 1 : -1); return [-k * w * 0.62 * b.withers, (upper ? 0.24 : 0.05) * b.withers + 0.05 * Math.max(0, Math.sin(f * 0.5)) * (1 - ramp(f, t + 16, t + 44)), (fore ? 0.2 : -0.12) * b.withers]; }, { in: 13, until, out: 22, pitch: 0.7 });
    }
    const lie = this.level(...([this.placeAt(t).x, this.placeAt(t).z] as [number, number]));
    void lie;
    this.pulse('neck', t + 4, -b.neck.angle + 0.02, 14, stay, 20).pulse('face', t + 4, -b.head.angle + 0.1, 14, stay, 20).pulse('tilt', t + 4, k * 1.2, 14, stay, 20);
    this.mood('hurt', t);
    this.note('fall', t, t + 17);
    return { hit: t + 16, end: Number.isFinite(until) ? until + 26 : t + 17 };
  }
  /** Lower the head and run at somebody or something. The nose stops `gap` metres before it: before the body of a person, not in it. With 0 it touches. */
  charge(at: Point, t: number, gap = 0.4): number {
    const p = this.pointOf(at)(t);
    this.mood('angry', t);
    this.lookAt(at, t);
    const go = this.paw(t + 6, 2);
    const now = this.placeAt(go);
    const d = Math.hypot(p[0] - now.x, p[2] - now.z);
    const b = this.look.build;
    const nose = (b.length * 0.5 + b.neck.at[0] + b.neck.length * 0.8 + b.head.length) * this.size;
    const room = isSomebody(at) ? at.roomFor?.([now.x, 0, now.z], t) ?? 0.2 : 0;
    const long = Math.max(0.1, d - gap - nose - room);
    const end = this.gallopTo([now.x + ((p[0] - now.x) / d) * long, now.z + ((p[2] - now.z) / d) * long], go);
    this.pulse('neck', go, -0.55, 12, end - go - 14, 10).pulse('face', go, 0.35, 12, end - go - 14, 10);
    return end;
  }

}
