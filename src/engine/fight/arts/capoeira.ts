/**
 * Capoeira: a game that is a dance that is a fight, made by people who were not allowed to train one. Nobody stands still: the ginga carries
 * him from side to side, the head is often below the feet, a hand is always near the ground. Kicks go in circles, and the way out of one blow is the
 * way into the next. Hands that carry the body stay where they are, also on a slope.
 */
import { defineWalk } from '../../actor.ts';
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { OUCH } from '../answers.ts';
import { topple, tripped } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, type Hit, type Performed } from '../moves.ts';
import type { FootAt, Half } from '../rig.ts';
import type { Fighter } from '../rig.ts';
import { flatDist, yawOf } from '../space.ts';
import { defineArt } from '../skill/arts.ts';
import { defineStance, guard } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bellySpot, bodySpot, dirTo, headSpot, legSpot, rightOfDir } from '../strikes.ts';
import { comesDown, HALVES, hipsTo, hold, lowerSpot, near, on, openTo, palm, part, side, sizeOf, smooth, ways, type Spot } from './free-kit.ts';
import { open } from './ninjutsu.ts';

// One leg far behind, the forearm of the other side before the face, the free arm swung back.
defineStance('capoeira', { front: [-0.12, 0.2, 0.15, 0], back: [0.14, -0.4, 0.55, 0.75], low: 0.17, turn: 0.35, lean: 0.36, twist: 0.35, hands: { front: [-0.36, 0.2, -0.24], back: [-0.02, 0.62, 0.32] }, elbows: { front: [0.7, 0.2, -0.7], back: [1, -0.05, 0.25] }, alive: 0.5 });
defineWalk('ginga walk', { step: 0.42, frames: 15, lift: 0.05, lean: 0.24, crouch: 0.13, arms: 1.7, width: 0.13, air: 0, sway: 0.16, bounce: 0.02 });

/**
 * The ginga: both feet side by side, one goes far back, the arm of that side comes before the face; side by side again, and the other one. `n`
 * times to each side, 22 frames each. Ends as it began, so that it can go on for ever.
 */
export function ginga(f: Fighter, t: number, n = 1, F = 22): number {
  const yaw0 = f.foe ? near(f.value('yaw', t), yawOf(dirTo(f, f.foe, t))) : f.value('yaw', t);
  const d = ways(yaw0);
  const R = rightOfDir(d);
  const k = sizeOf(f);
  const p = f.rootAt(t);
  const h0 = f.build.hip;
  f.key('alive', t, t + 4, 0.25).key('yaw', t, t + 8, yaw0);
  for (let i = 0; i < n * 2; i++) {
    const s = t + i * F;
    const mid = s + F * 0.46;
    const e = s + F;
    // The leg that was behind comes up beside the other one; then the other one goes back.
    const back = f.side('back');
    const other = back === 'R' ? 'L' as const : 'R' as const;
    const x = (q: 'L' | 'R') => (q === 'R' ? 1 : -1);
    const put = (w: number, a: number): Spot => [p[0] + R[0] * w * k + d[0] * a * k, p[2] + R[2] * w * k + d[2] * a * k];
    const side1 = put(x(back) * 0.27, 0.12);
    f.step(back, s, mid, side1, yaw0 - 0.25 * x(back), { height: 0.05 });
    f.go(s, mid, put(x(back) * 0.05, 0.07)).go(mid, e, put(x(back) * 0.12, -0.1));
    f.turnLead(mid, back);
    const goes = put(x(other) * -0.02 + x(back) * 0.02, -0.52);
    f.step(other, mid - 1, e - 1, goes, yaw0 - 0.45 * x(other), { height: 0.06, heel: 0.75 });
    // Deepest when the leg is behind, a little higher in the middle.
    f.set(s, mid, { h: h0 - 0.09, lean: 0.16, hip: 0, twist: 0, sway: 0 }).set(mid, e, { h: h0 - 0.21, lean: 0.5, hip: -0.35, twist: -0.35 });
    f.pulse('neckR', mid - 3, -0.16, 6, 3, 7, 'inOut');
    // The arms change like two doors: the one before the face opens, the other one closes.
    f.hand(back, s, mid, { right: -0.38, up: 0.42, forward: 0.3 }, { elbow: [1, 0, 0] }).hand(back, mid, e, { right: -0.38, up: 0.22, forward: -0.26 }, { elbow: [0.7, 0.2, -0.7] });
    f.hand(other, s, mid, { right: 0.36, up: 0.28, forward: 0.22 }, { elbow: [1, 0, 0] }).hand(other, mid, e, { right: 0.0, up: 0.62, forward: 0.33 }, { elbow: [1, -0.05, 0.25] });
  }
  const e = Math.round(t + n * 2 * F);
  f.go(e, e + 6, [p[0], p[2]]);
  guard(f, e - 2, e + 7);
  plant(f, e, 6, { at: [p[0], p[2]], yaw: yaw0, height: 0.02 });
  return e + 3;
}
defineAct('ginga', { styles: ['capoeira'], words: ['sways', 'swings from side to side', 'ginga around'], perform: (f, _o, t, n) => ginga(f, t, n ?? 1) });

// ---------------------------------------------------------------- wheels
interface Wheel { hits: Hit[]; end: number; start: number; T: number; /** Frame on which the body has turned so far, in degrees. */ at: (angle: number) => number; hips: (f: number) => Vec3; to: Spot; yaw: number }
/**
 * A cartwheel with the chest to the viewer: hand, hand, foot, foot. The arms are nearly straight, the head is drawn in between them, the legs are
 * open and a little bent. `d` is the way, `D` its length.
 */
export function wheel(f: Fighter, t: number, d: Vec3, D: number, o: { prep?: number; frames?: number; land?: boolean; /** Metres that the second hand stands ahead of its shoulder when it comes down. */ second?: number } = {}): Wheel {
  const k = sizeOf(f);
  const start = t + (o.prep ?? 5);
  const T = o.frames ?? 19;
  const end = start + T;
  const p = f.rootAt(t);
  const s = open(f, d);
  const face = mul(rightOfDir(d), s);
  const yaw0 = f.value('yaw', t);
  const yaw = near(yaw0, yawOf(face));
  const right: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
  // To his right or to his left.
  const q = Math.sign(right[0] * d[0] + right[2] * d[2]);
  const m = f.m;
  const turn = (g: number) => { const u = part(g, start, end); return Math.PI * 2 * (0.9 * u + 0.1 * smooth(u)); };
  const at = (deg: number) => { const goal = (deg * Math.PI) / 180; let [a, b] = [start, end]; for (let i = 0; i < 20; i++) { const x = (a + b) / 2; if (turn(x) < goal) a = x; else b = x; } return (a + b) / 2; };
  const [arm, trunk] = [f.build.arm, f.build.shoulder];
  const low = f.build.hip * 0.88;
  const top = arm * 1.96 + 0.036 + trunk;
  const c0 = f.bones(t).hips;
  const along = (g: number) => lerp(0, D, part(g, t + 2, end) ** 1.15);
  const ground = (x: Spot) => f.actor.groundAt(x[0], x[1]);
  const hips = (g: number): Vec3 => { const x = on(p, d, along(g)); const w = Math.sin(turn(g) / 2) ** 8; const y = lerp(low, top, w); const b = smooth(part(g, t, start + 1)); return [lerp(c0[0], x[0], b), lerp(c0[1], ground(x) + y, b), lerp(c0[2], x[1], b)]; };
  f.key('alive', t, t + 1, 0).key('yaw', t, start + 1, yaw);
  f.set(t, start, { hip: 0, twist: 0, lean: 0, sway: 0, shiftF: 0, shiftR: 0, look: 0.3 });
  f.key('tilt', start, start + 0.01, (g) => { const a = turn(g); return (a >= Math.PI * 2 - 1e-6 ? 0 : a) * q * m; }, 'linear');
  const real = (g: number): Vec3 => { const h = hips(g); for (const l of low1(g)) if (h[1] > l) h[1] = l; return h; };
  hipsTo(f, t, t + 0.01, real);
  f.set(start + 2, at(120), { neckF: 1.1 }).set(at(235), end, { neckF: 0 });
  const first = q > 0 ? 'R' as const : 'L' as const;
  const second = first === 'R' ? 'L' as const : 'R' as const;
  const hits: Hit[] = [];
  const planted: { t0: number; t1: number; at: Vec3; k: number }[] = [];
  /** How high the hips may be, so that a hand that stands is not pulled off the ground. */
  function low1(g: number): number[] { return planted.map((l) => { const w = smooth(Math.min((g - l.t0 + 4) / 4, (l.t1 + 3 - g) / 3)); if (w <= 0) return 9e9; const h = hips(g); const a = turn(g); const x = Math.sin(a) * trunk + l.k * Math.cos(a) * f.build.chest * 0.92; const s = [h[0] + d[0] * x, h[2] + d[2] * x]; const away = Math.hypot(s[0] + face[0] * 0 - l.at[0], s[1] - l.at[2]); const R = arm * 2.02; const y = l.at[1] + Math.sqrt(Math.max(0.01, R * R - away * away)) - (Math.cos(a) * trunk - l.k * Math.sin(a) * f.build.chest * 0.92); return lerp(Math.max(y, h[1]), y, w); }); }
  // Where the hands stand: under the shoulders at the moment they arrive.
  const under = (deg: number, more: number): Vec3 => { const g = at(deg); const h = hips(g); const a = turn(g); const x = on(h, d, Math.sin(a) * trunk + more * k); return palm(f, x[0] + face[0] * 0.07 * k, x[1] + face[2] * 0.07 * k); };
  const over = (h: 'L' | 'R') => (g: number): Vec3 => { const b = f.bones(g); return add(f.shoulder(g, h), mul(norm(add(b.body.u, add(mul(b.body.r, (h === 'R' ? 1 : -1) * 0.25), mul(b.body.f, 0.12)))), arm * 1.94)); };
  for (const [h, on0, off, more] of [[first, 104, o.second === undefined ? 222 : 176, o.second === undefined ? 0.06 : o.second - 0.1], [second, 134, o.second === undefined ? 246 : 268, o.second ?? 0.24]] as const) {
    const spotH = under(on0, more);
    planted.push({ t0: at(on0), t1: at(off), at: spotH, k: h === first ? 1 : -1 });
    f.hand(h, t, start, over(h), { elbow: [1, 0, -0.2] }).hand(h, at(on0) - 3.5, at(on0), spotH, { ease: 'inOut', elbow: [1, 0, -0.3] }).hand(h, at(off), at(off) + 4, over(h), { ease: 'inOut', elbow: [1, 0, -0.2] });
    hits.push({ frame: Math.round(at(on0)), at: spotH, dir: [0, -1, 0], power: 0.12, kind: 'step', by: f.name });
  }
  // The leg behind goes first, the front one pushes; they come down in the same order.
  const foot = (x: number): Spot => on(p, d, x);
  const stand0 = foot(0.24 * k);
  const toeOut = (h: 'L' | 'R') => yaw - (h === 'R' ? 1 : -1) * 0.5;
  const open1 = (h: 'L' | 'R') => f.legAt(h, 0.4 * k, -0.5 * k, 0.08, [0.5, -1, 0.3]);
  f.step(first, t, start - 0.5, stand0, toeOut(first), { height: 0.05 });
  f.foot(second, start - 2, at(95), open1(second), { ease: 'inOut', knee: [0.9, 0.2, 0.5] }).foot(first, at(52), at(130), open1(first), { ease: 'inOut', knee: [0.9, 0.2, 0.5] });
  if (o.land !== false) {
    const l2 = foot(D - 0.12 * k); const l1 = foot(D + 0.3 * k);
    // Whoever comes over feet first lands on the one that left first.
    f.foot(second, at(205), at(286), f.stand(l1[0] - d[0] * 0.42 * k, l1[1] - d[2] * 0.42 * k, toeOut(second), 0), { ease: 'inOut', knee: [0.6, 0.2, 0.8] });
    f.foot(first, at(262), end + 1, f.stand(l1[0], l1[1], toeOut(first), 0), { ease: 'inOut', knee: [0.6, 0.2, 0.8] });
    void l2;
    f.key('look', at(270), end, 1);
  }
  const to = on(p, d, D);
  if (o.land !== false) f.go(end, end + 0.01, to, 'linear').key('h', end, end + 0.01, low, 'linear');
  return { hits, end, start, T, at, hips: real, to, yaw };
}
/** After a wheel: back into the guard, looking at the other one. */
function settled(f: Fighter, o: Fighter, w: { end: number; to: Spot }): number {
  const goal = f.foe ? near(f.value('yaw', w.end), yawOf(norm(sub([o.rootAt(w.end)[0], 0, o.rootAt(w.end)[2]], [w.to[0], 0, w.to[1]])))) : f.value('yaw', w.end) ;
  openTo(f, w.end + 0.5, goal);
  f.key('yaw', w.end + 0.5, w.end + 9, goal);
  guard(f, w.end + 0.5, w.end + 10);
  plant(f, w.end + 1, 9, { at: w.to, yaw: goal });
  return Math.round(w.end + 9);
}
defineAct('cartwheels', { styles: ['capoeira', 'parkour'], words: ['cartwheel', 'au', 'turns a cartwheel'], perform: (f, o, t, n) => {
  // Toward him when there is room, otherwise away. Metres can be said; less than 0 is away.
  f.cut(t);
  const d = dirTo(f, o, t);
  const far = f.foe ? flatDist(f.rootAt(t), o.rootAt(t)) : 9;
  const D = n && Math.abs(n) < far - 0.8 ? n : !n && far > 2.9 ? 1.6 : -1.6;
  const w = wheel(f, t, D < 0 ? mul(d, -1) : d, Math.abs(D) * (0.4 + 0.6 * sizeOf(f)));
  return { end: settled(f, o, w), hits: w.hits };
} });
defineAnswer('cartwheels away', { avoids: true, own: true, time: 9, needs: 0.33, words: ['wheels away', 'cartwheels out', 'au away'], against: (m) => !m.holds, perform: (b, a, hit) => {
  const t = Math.max(hit.frame - 11, b.start);
  b.cut(t);
  b.face('smug', t + 18, 0);
  const w = wheel(b, t, dirTo(a, b, hit.frame), 1.5 * (0.4 + 0.6 * sizeOf(b)), { prep: 3, frames: 18 });
  return { free: settled(b, a, w), hits: w.hits };
} });
defineMove('cartwheel kick', {
  styles: ['capoeira'], words: ['kicks out of the cartwheel', 'wheel kick', 'au batido', 'heel over the head'], kind: 'kick', distance: 0.82, start: [1.3, 2.7], frames: { wind: 21, recover: 16 }, zone: 'head', direction: [0, -0.55, 0.8], power: 0.8, part: 'end', needs: 0.33, asWritten: true, often: 0,
  answers: { hit: ['stagger', 'down', 'down', 'fly'], avoid: ['back', 'sidestep', 'roll', 'cartwheels away'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return lowerSpot(b, h, d, headSpot(b, h, d, 0, -0.1, 0.02), a.build.hip * 1.1 + a.build.leg * 1.95, (up) => bodySpot(b, h, d, up, 0.02)); },
  perform: (a, b, t, c) => {
    const undo = a.mark();
    const r = b.rootAt(c.hit);
    const p = a.rootAt(t);
    const leg = a.build.leg * 2.02;
    let gap = c.gap * (0.4 + 0.6 * sizeOf(a));
    let w: Wheel;
    const HIT = 228;
    const first = () => (Math.sign(-Math.cos(w.yaw) * c.dir[0] + Math.sin(w.yaw) * c.dir[2]) > 0 ? 'R' as const : 'L' as const);
    for (let i = 0; ; i++) {
      // The wheel is as long as it has to be, so that the first leg comes down on him on the frame of the hit.
      const x = Math.max(0.35, flatDist(p, r) - gap);
      const T = 19; const prep = Math.max(3, c.hit - t - Math.round(T * 0.645));
      const u = 0.66;
      w = wheel(a, t, c.dir, x / u, { prep, frames: T, land: false, second: -0.07 });
      const h = w.hips(c.hit);
      const miss = Math.hypot(...sub(c.at, h)) - leg;
      if (Math.abs(miss) < 0.012 || i > 14) break;
      gap = clamp(gap - miss * 0.8, 0.4, 1.8);
      undo();
    }
    void HIT;
    const lead = first() === 'R' ? 'L' as const : 'R' as const;
    const other = lead === 'R' ? 'L' as const : 'R' as const;
    const toe = norm(add(mul(c.dir, 0.55), [0, 0.8, 0]));
    const heel = (q: Vec3): FootAt => ({ p: add(q, mul(toe, a.build.foot)), d: toe, g: 0 });
    // High over him first, then straight down.
    a.foot(lead, c.hit - 8, c.hit - 2.5, (f) => { const h = a.bones(f).hips; const v = norm(add(mul(c.dir, 0.42), [0, 1, 0])); return heel(add(h, mul(v, leg * 0.97))); }, { ease: 'inOut', knee: [0.6, 0.3, 0.8] }).foot(lead, c.hit - 2.5, c.hit, heel(c.at), { ease: 'in', knee: [0.6, 0.3, 0.8] }).foot(lead, c.hit, c.hit + 2, heel(add(c.at, c.missed ? [0, -0.2, 0] : [0, 0, 0])), { knee: [0.6, 0.3, 0.8] });
    // Down where he stands, not in him.
    const stop = on(r, c.dir, -Math.max(0.62, gap * 0.9));
    const low = a.build.hip * 0.72;
    const h0 = w.hips(c.hit);
    hipsTo(a, c.hit, c.hit + 0.01, (f) => { const u = smooth(part(f, c.hit, c.hit + 9)); return [lerp(h0[0], stop[0], u), lerp(h0[1], a.actor.groundAt(stop[0], stop[1]) + low, u), lerp(h0[2], stop[1], u)]; });
    const e = c.hit + 9;
    const R = rightOfDir(c.dir);
    void R;
    const l1 = on(stop, c.dir, 0.2 * sizeOf(a)); const l2 = on(stop, c.dir, -0.2 * sizeOf(a));
    a.foot(lead, c.hit + 2, c.hit + 7, a.stand(l2[0], l2[1], w.yaw, 0), { ease: 'inOut' }).foot(other, c.hit + 1, e, a.stand(l1[0], l1[1], w.yaw, 0.3), { ease: 'inOut', knee: [0.6, 0.2, 0.8] });
    a.key('look', c.hit + 2, c.hit + 8, 1);
    return { at: c.at, end: comesDown(a, e, settled(a, b, { end: e, to: stop }), c.rank), hits: w.hits };
  },
});

// ---------------------------------------------------------------- circles close to the ground
/** Turned away, both hands on the ground, and the straight leg goes round like the needle of a compass, heel first. */
defineMove('compass kick', {
  styles: ['capoeira'], words: ['meia lua', 'half moon', 'half moon kick', 'kicks with the hands on the ground', 'circle kick'], kind: 'kick', distance: 0.7, frames: { wind: 18, recover: 16 }, zone: 'chin', direction: [0.9, 0.05, 0.35], power: 0.9, part: 'end', needs: 0.33, asWritten: true, often: 0, stretch: [0.85, 1.4],
  answers: { hit: ['spin', 'down', 'fly'], avoid: ['duck', 'low dodge', 'lean', 'back', 'roll'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return lowerSpot(b, h, d, headSpot(b, h, d, -0.9 * a.m, 1.1, 0.02), a.build.hip * 0.95 + a.build.leg * 1.6, (up) => bodySpot(b, h, d, up, 0.02, -0.7 * a.m)); },
  perform: (a, b, t, c) => {
    const H = c.hit;
    const m = a.m;
    const k = sizeOf(a);
    const r = b.rootAt(H);
    const y0 = near(a.value('yaw', t), yawOf(c.dir));
    const wind = H - t;
    let gap = c.gap * k;
    const hip = a.build.hip;
    // He turns away to the side of the back leg. Slow while the hands carry him: the leg overtakes the body.
    const keys: [number, number][] = [[t, 0], [t + wind * 0.4, 0.9], [H - 5.5, Math.PI - 0.72], [H, Math.PI], [H + 5.5, Math.PI + 0.72], [H + 13, Math.PI * 2]];
    const body = (f: number) => { if (f >= H + 13) return 0; for (let i = 1; i < keys.length; i++) if (f <= keys[i][0]) { const [[a0, v0], [a1, v1]] = [keys[i - 1], keys[i]]; const u = clamp((f - a0) / (a1 - a0), 0, 1); return lerp(v0, v1, i === 1 ? u * u : i === keys.length - 1 ? 1 - (1 - u) ** 1.6 : u); } return 0; };
    const LEAVE = H - 8;
    // Half a circle before him, half a circle after.
    const leg = (f: number) => (f <= H ? Math.PI * (1 - part(f, LEAVE, H) ** 1.5) : -Math.PI * (1 - (1 - part(f, H, H + 11)) ** 1.5)) * m;
    const base = () => on(r, c.dir, -gap);
    // Not higher than the arms are long: the ground under the hands may lie lower or higher than under the foot.
    const high = () => { const S = base(); const q = on(S, c.dir, -(a.build.shoulder * 0.9 - 0.2 * k)); return Math.min(hip * 0.95, a.actor.groundAt(q[0], q[1]) - a.actor.groundAt(S[0], S[1]) + 0.036 + a.build.arm * 1.86 - Math.cos(1.95) * a.build.shoulder); };
    // The foot stands there from the first try on, so that the height of the hips is the real one.
    const undo = a.mark();
    for (let i = 0; ; i++) {
      const S = base();
      a.foot('front', t + 1, t + 2, a.stand(S[0], S[1], y0, 0.45)).foot('back', t + 1, t + 2, { p: c.at, d: [0, 1, 0], g: 0 });
      a.key('alive', t, t + 2, 0).go(t, t + wind * 0.45, S);
      a.key('yaw', t, t + 0.01, (f) => y0 - body(f) * m, 'linear');
      a.set(t, t + wind * 0.4, { lean: 0.6, h: hip * 0.8, hip: 0, twist: -0.3, look: 0.6 }, 'inOut');
      a.set(t + wind * 0.4, H - 5, { lean: 1.95, h: hip * 0.9, twist: 0, sway: 0, shiftF: -0.2 * k, neckF: 0.35, look: 0.9 }, 'inOut').key('h', H - 5, H, high());
      a.set(H + 5, H + 13, { lean: 0.7, h: hip * 0.76, neckF: 0, look: 1, shiftF: 0 }, 'inOut');
      const z = a.bones(H);
      const from = add(z.hips, mul(z.pelvis.r, (a.side('back') === 'R' ? 1 : -1) * a.build.waist * 0.45));
      const miss = Math.hypot(...sub(c.at, from)) - a.build.leg * 2.02;
      if (Math.abs(miss) < 0.012 || i > 9) break;
      gap = clamp(gap - miss * 0.9, 0.5, 1.3);
      undo();
    }
    const S = base();
    a.cut(t + 0.5);
    undo();
    a.key('alive', t, t + 2, 0).go(t, t + wind * 0.45, S).key('yaw', t, t + 0.01, (f) => y0 - body(f) * m, 'linear');
    a.set(t, t + wind * 0.4, { lean: 0.6, h: hip * 0.8, hip: 0, twist: -0.3, look: 0.6 }, 'inOut').set(t + wind * 0.4, H - 5, { lean: 1.95, h: hip * 0.9, twist: 0, sway: 0, shiftF: -0.2 * k, neckF: 0.35, look: 0.9 }, 'inOut').key('h', H - 5, H, high()).set(H + 5, H + 13, { lean: 0.7, h: hip * 0.76, neckF: 0, look: 1, shiftF: 0 }, 'inOut');
    // The standing foot turns on its ball under him.
    a.step('front', t, t + wind * 0.36, [S[0], S[1]], y0 - 0.5 * m, { height: 0.04 });
    a.foot('front', t + wind * 0.36, t + wind * 0.36 + 1, (f) => a.stand(S[0], S[1], y0 - (body(f) + 0.5) * m, 0.45), { ease: 'linear' });
    a.foot('front', H + 13, H + 13.01, a.stand(S[0], S[1], y0 - 0.3 * m, 0), { ease: 'linear' });
    // Leg: straight from the hip, rising to the hit, sinking after it.
    const joint = (f: number): Vec3 => { const z = a.bones(f); return add(z.hips, mul(z.pelvis.r, (a.side('back', f) === 'R' ? 1 : -1) * a.build.waist * 0.45)); };
    const j0 = joint(H);
    const v0 = sub(c.at, j0);
    const L = Math.hypot(...v0);
    const [ang0, high0] = [Math.atan2(v0[0], v0[2]), Math.asin(v0[1] / L)];
    const ring = (f: number): FootAt => {
      const q = ang0 + leg(f);
      const w = Math.cos(leg(f) / 2) ** 1.5;
      const e = lerp(-1.05, high0 + (f > H && c.missed ? 0.05 : 0), w);
      const dir: Vec3 = [Math.sin(q), 0, Math.cos(q)];
      const free = add(joint(f), [dir[0] * L * Math.cos(e), L * Math.sin(e), dir[2] * L * Math.cos(e)]);
      // Exactly on the chin on the frame of the hit.
      const near1 = smooth(1 - Math.abs(f - H) / 2.5);
      const x: Vec3 = [lerp(free[0], c.at[0], near1), lerp(free[1], c.at[1], near1), lerp(free[2], c.at[2], near1)];
      // Heel ahead: the toes look back along the circle and up.
      const back: Vec3 = [-dir[2] * m, 0, dir[0] * m];
      const toe = norm(add(mul(back, -0.75), add([0, 0.35, 0], mul(dir, 0.35))));
      return { p: add([x[0], Math.max(x[1], a.actor.groundAt(x[0], x[2]) + 0.05), x[2]], mul(toe, a.build.foot)), d: toe, g: 0 };
    };
    a.foot('back', t + wind * 0.3, LEAVE, (f) => { const s = ring(LEAVE); return f < LEAVE ? { ...a.stand(s.p[0], s.p[2], y0 - body(f) * m, 0.8), g: 0.4 } : ring(f); }, { ease: 'inOut', arc: 0.03 }).foot('back', LEAVE, LEAVE + 0.01, ring, { ease: 'linear', knee: [0.2, 0.1, 1] });
    const e = H + 11;
    // The hands: where the shoulders hang over the ground on the hit. They come down before the leg leaves.
    const z = a.bones(H);
    for (const h of HALVES) {
      const s = a.shoulder(H, h);
      const to = palm(a, s[0] + z.body.f[0] * 0.02 + z.chest.r[0] * 0.05 * (a.side(h) === 'R' ? 1 : -1), s[2] + z.body.f[2] * 0.02 + z.chest.r[2] * 0.05 * (a.side(h) === 'R' ? 1 : -1));
      a.hand(h, t + 1, t + wind * 0.35, { right: side(h) * 0.3, up: 0.4, forward: 0.24 }, { ease: 'out' }).hand(h, t + wind * 0.35, H - (h === 'back' ? 6 : 5), to, { ease: 'inOut', elbow: [1, 0, -0.2] });
      a.hand(h, H + (h === 'front' ? 5 : 6), H + 12, { right: side(h) * 0.3, up: 0.36, forward: 0.2 }, { ease: 'inOut' });
    }
    a.key('yaw', H + 13, H + 13.01, y0, 'linear');
    guard(a, H + 12, H + 22);
    plant(a, H + 13, 9, { at: S, yaw: y0, first: 'back' });
    void e;
    return { at: c.at, end: comesDown(a, H + 12, H + 19, c.rank), hits: [{ frame: H - 5, at: palm(a, a.shoulder(H, 'front')[0], a.shoulder(H, 'front')[2]), dir: [0, -1, 0], power: 0.12, kind: 'step', by: a.name }] };
  },
});
/** Down to the side under the blow: one hand on the ground, the other forearm before the face, one leg long. */
export function lowDodge(b: Fighter, t: number, t1: number, away: number, size = 1): void {
  const k = sizeOf(b);
  const yaw = b.value('yaw', t);
  const f = ways(yaw);
  const r: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
  const p = b.rootAt(t);
  // `away` is a side of the world as seen by him: 1 his right.
  const s = away * b.m;
  const hand: Half = (b.side('front') === 'R' ? 1 : -1) === away ? 'front' : 'back';
  const other: Half = hand === 'front' ? 'back' : 'front';
  b.key('alive', t, t + 2, 0);
  b.set(t, t1, { h: b.build.hip * lerp(1, 0.52, Math.min(1, size)), lean: 0.55 * size, sway: 0.62 * s * Math.min(1.1, size), hip: 0, twist: 0, shiftF: 0, shiftR: 0, neckR: -0.3 * s, look: 1 }, 'out');
  const at: Spot = [p[0] + r[0] * away * 0.12 * k - f[0] * 0.06, p[2] + r[2] * away * 0.12 * k - f[2] * 0.06];
  b.go(t, t1, at);
  const put = (w: number, x: number): Spot => [at[0] + r[0] * w * k + f[0] * x * k, at[1] + r[2] * w * k + f[2] * x * k];
  b.step(hand, t, t1, put(away * 0.2, 0.12), yaw - away * 0.4, { height: 0.03 });
  b.step(other, t + 1, t1 + 1, put(-away * 0.42, -0.18), yaw + away * 0.3, { height: 0.03, heel: 0.3 });
  const g = put(away * 0.52, 0.2);
  b.hand(hand, t, t1, palm(b, g[0], g[1]), { ease: 'out', elbow: [0.9, 0, -0.4] }).hand(other, t, t1, { right: -away * b.m * -0.05, up: 0.6, forward: 0.33 }, { ease: 'out', elbow: [1, 0, 0.2] });
}
defineAnswer('low dodge', { avoids: true, own: true, time: 7, needs: 0.17, words: ['esquiva', 'dodges low', 'goes low', 'hand on the ground'], against: (m) => m.zone === 'head' || m.zone === 'chin', perform: (b, _a, hit) => {
  const h = hit.frame;
  const t = Math.max(h - 7, b.start);
  b.cut(t);
  // With the blow, not against it.
  const yaw = b.value('yaw', t);
  const r: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
  const x = r[0] * hit.dir[0] + r[2] * hit.dir[2];
  const away = Math.abs(x) > 0.3 ? Math.sign(x) : Math.sign(r[0] * b.view[0] + r[2] * b.view[2]) || 1;
  lowDodge(b, t, h - 1, away);
  b.face('smug', h + 3, 0.2);
  guard(b, h + 6, h + 16);
  plant(b, h + 7, 9, { yaw });
  return { free: h + 11, open: h + 8 };
} });
/** Under his kick, and the long leg takes the one he stands on. */
defineAnswer('reaps the leg', { avoids: true, own: true, time: 7, needs: 0.5, words: ['takes the standing leg', 'sweeps him under the kick', 'rasteira', 'reaps him'], against: (m) => m.kind === 'kick' && m.zone !== 'legs' && !m.start && !m.holds, perform: (b, a, hit) => {
  const h = hit.frame;
  const t = Math.max(h - 9, b.start);
  b.cut(t);
  const yaw = b.value('yaw', t);
  const d = dirTo(b, a, h);
  const R = rightOfDir(d);
  // The leg that stands is the lower one.
  const stands: Half = a.footAt('front', h).p[1] < a.footAt('back', h).p[1] ? 'front' : 'back';
  const take = h + 5;
  const ankle = add(a.footAt(stands, h).p, [0, 0.06, 0]);
  const s = open(b, d);
  const k = sizeOf(b);
  const p = b.rootAt(t);
  // Down on both hands at the side of the viewer, the reaping leg long.
  const lead: Half = 'back';
  const y1 = near(yaw, yawOf(add(mul(d, 0.35), mul(R, s))));
  const D = flatDist([ankle[0], 0, ankle[2]], p);
  const at = on(p, d, D - b.build.leg * 1.95);
  b.key('alive', t, t + 2, 0).key('yaw', t, h, y1).go(t, h, at);
  b.set(t, h - 1, { h: b.build.hip * 0.44, lean: 0.95, sway: 0, hip: 0, twist: 0, shiftF: 0, look: 0.8, neckF: 0 }, 'out');
  const f1 = ways(y1);
  for (const q of HALVES) { const x = on(at, f1, 0.5 * k); const z = side(q) * b.m * 0.17 * k; b.hand(q, t, h - 1, palm(b, x[0] - Math.cos(y1) * z, x[1] + Math.sin(y1) * z), { ease: 'out', elbow: [1, 0, -0.3] }); }
  const st = on(at, f1, 0.02);
  b.step('front', t, h - 2, st, y1 - 0.2 * b.m, { height: 0.03, heel: 0.7 });
  // From outside, flat over the ground, and through.
  const flatFoot = (q: Vec3): FootAt => ({ p: [q[0], Math.max(q[1], b.actor.groundAt(q[0], q[2]) + 0.05), q[2]], d: norm(add(mul(d, 0.75), add(mul(R, -0.4 * s), [0, 0.35, 0]))), g: 0 });
  b.foot(lead, t + 1, h, flatFoot(add(ankle, add(mul(R, 0.42 * s), mul(d, 0.12)))), { ease: 'inOut', knee: [0.5, 0.5, 0.8], arc: 0.03 }).foot(lead, h + 1, take, flatFoot(add(ankle, mul(d, 0.02))), { ease: 'in', knee: [0.5, 0.5, 0.8] }).foot(lead, take, take + 6, flatFoot(add(ankle, add(mul(R, -0.4 * s), mul(d, -0.24)))), { ease: 'out', knee: [0.5, 0.5, 0.8] });
  b.face('smug', take + 4, 0.2);
  guard(b, take + 7, take + 18);
  b.key('yaw', take + 7, take + 16, yaw);
  plant(b, take + 8, 10, { at, yaw });
  a.cut(take);
  a.face('shock', take, 1.4).face(OUCH, take + 15, 1).face('dizzy', take + 26, 0);
  const r = tripped(a, take, mul(d, -1), { by: b.name });
  a.key('solid', take, take + 1, 0).key('solid', r.still, r.still + 4, 1);
  return { free: take + 14, end: r.still, hits: [{ frame: take, at: ankle, dir: mul(d, -1), power: 0.5, kind: 'kick', by: b.name, on: a.name }, ...r.hits] };
} });

// ---------------------------------------------------------------- head and legs
defineMove('low headbutt', {
  styles: ['capoeira'], words: ['head into the belly', 'cabecada', 'rams with the head', 'butts the belly'], kind: 'slam', distance: 0.85, frames: { wind: 13, recover: 13 }, zone: 'body', direction: [0, 0.15, 1], power: 0.6, needs: 0.17, often: 0, stretch: [0.8, 1.5],
  answers: { hit: ['fold', 'stagger', 'fly'], avoid: ['back', 'sidestep', 'block'] },
  contact: (a, b, h) => bellySpot(b, h, dirTo(a, b, h), 0.36, 0.0),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const go = H - 4;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const r = b.rootAt(H);
    const undo = a.mark();
    let gap = c.gap * sizeOf(a);
    let lean = 1.2;
    const R = a.build.head * (a.build.headTall ?? 1);
    for (let i = 0; ; i++) {
      const to = on(r, c.dir, -gap);
      a.key('alive', t, t + 2, 0).key('yaw', t, go, yaw);
      a.set(t, go, { h: a.build.hip * 0.6, lean: 0.85, hip: 0, twist: 0, sway: 0, neckF: -0.2, shiftF: -0.05 }, 'out').set(go, H, { h: a.build.hip * 0.82, lean, neckF: lean * 0.42, headPitch: 0.2, shiftF: 0.12 }, 'in');
      a.go(go - 2, H, to, 'in');
      const head = a.headAt(H);
      const v = sub(c.at, head);
      const flat = v[0] * c.dir[0] + v[2] * c.dir[2];
      const want = Math.sqrt(Math.max(0.01, R * R - Math.min(R * 0.7, Math.abs(v[1])) ** 2));
      const miss = flat - want;
      if ((Math.abs(miss) < 0.008 && Math.abs(v[1]) < R * 0.4) || i > 12) break;
      gap = clamp(gap - miss * 0.95, 0.3, 1.5);
      if (Math.abs(v[1]) >= R * 0.4) lean = clamp(lean - v[1] * 0.8, 0.7, 1.55);
      undo();
    }
    const to = on(r, c.dir, -gap);
    // A long step under the arms, one hand brushes the ground, the other forearm covers the face.
    const s = spot(a, 'front', to, yaw, 1.2);
    a.step('front', go - 3, H - 0.6, s.at, s.yaw, { height: 0.05 });
    const e = spot(a, 'back', to, yaw, 1.1);
    a.step('back', H + 2, H + 8, e.at, e.yaw, { heel: 0.6 });
    a.hand('front', t, go, (f) => { const q = a.bones(f); const x = add(q.hips, add(mul(q.body.f, 0.36), mul(q.body.r, -0.22 * a.mAt(f)))); return palm(a, x[0], x[2]); }, { ease: 'out', elbow: [0.8, 0, -0.4] }).hand('back', t, go, { right: 0.06, up: 0.5, forward: 0.28 }, { ease: 'out', elbow: [1, 0, 0] });
    for (const h of HALVES) a.hand(h, go, H, { right: side(h) * 0.34, up: 0.2, forward: -0.3 }, { ease: 'in', elbow: [0.8, 0.4, -0.4] });
    a.pulse('lean', H, 0.08, 2, 2, 6);
    guard(a, H + 4, H + 14);
    plant(a, H + 8, 7, { at: to, yaw });
    return { at: c.at, end: H + 13 };
  },
});
/** Falls onto the hands beside him, one leg before his belly, one behind his knees; a turn of the hips, and he sits down over them. */
defineMove('scissors', {
  styles: ['capoeira'], words: ['scissor takedown', 'tesoura', 'legs round him', 'leg scissors'], kind: 'throw', holds: true, distance: 0.62, start: [1.0, 2.2], frames: { wind: 16, recover: 34 }, zone: 'legs', direction: [0, -0.3, 1], power: 0.7, part: 'end', needs: 0.5, asWritten: true, often: 0,
  answers: { hit: ['down'], avoid: ['hop', 'back', 'sidestep'] },
  contact: (a, b, h) => add(b.bodyAt(h, 0.08), mul(dirTo(a, b, h), -(b.build.depth + 0.03))),
  perform: (a, b, t, c): Performed => {
    const H = c.hit;
    const d = c.dir;
    const k = sizeOf(a);
    const kb = sizeOf(b);
    const r = b.rootAt(H);
    const s = open(a, d);
    const R = mul(rightOfDir(d), s);
    // On the side, chest to the viewer, the head away from him.
    const yaw = near(a.value('yaw', t), yawOf(R));
    const right: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
    const q = Math.sign(right[0] * -d[0] + right[2] * -d[2]) * a.m;
    const off = t + (H - t) * 0.42;
    const g = a.actor.groundAt(r[0], r[2]);
    const y = 0.45 * k;
    const hipAt: Vec3 = [r[0] - d[0] * 0.52 * k, g + y, r[2] - d[2] * 0.52 * k];
    a.key('alive', t, t + 2, 0).key('yaw', t, off + 2, yaw);
    a.set(t, off, { h: a.build.hip * 0.6, lean: 0.35, hip: 0, twist: 0, sway: 0, shiftF: 0 }, 'inOut').set(off, H - 2, { lean: 0 });
    const p = a.rootAt(t);
    const st = on(p, d, Math.max(0, flatDist(p, r) - 1.15));
    a.go(t, off, st);
    a.step('back', t, t + (off - t) * 0.6, on(st, d, 0.1), yaw, { height: 0.05 }).step('front', t + (off - t) * 0.4, off, on(st, d, -0.18), yaw, { height: 0.05 });
    a.key('tilt', off, H, 1.42 * q, 'inOut').set(off, H, { neckR: -0.55 * q, look: 0.7 });
    const h0 = a.bones(off).hips;
    const twist = H + 4;
    const fell = H + 15;
    hipsTo(a, off, off + 0.01, (f) => { const u = part(f, off, H); const w = smooth(part(f, twist, fell)); return [lerp(h0[0], hipAt[0], u) - d[0] * 0.18 * w, lerp(h0[1], hipAt[1], u) + 0.16 * Math.sin(Math.PI * u) - (y - 0.16) * w, lerp(h0[2], hipAt[2], u) - d[2] * 0.18 * w]; });
    for (const h of HALVES) {
      const x = on([hipAt[0], 0, hipAt[2]], d, -(a.build.shoulder + (h === 'front' ? 0.12 : -0.1) * k));
      a.hand(h, t + 2, off, { right: side(h) * 0.3, up: 0.3, forward: 0.3 }, { ease: 'out' }).hand(h, off + 1, H - 3 + (h === 'front' ? 0 : 1), palm(a, x[0] + R[0] * (h === 'front' ? 0.16 : 0.05), x[1] + R[2] * (h === 'front' ? 0.16 : 0.05)), { ease: 'inOut', elbow: [1, 0, -0.3] });
    }
    // Which leg lies on top: the one on the side that points up.
    const up: 'L' | 'R' = q * a.m > 0 ? 'L' : 'R';
    const low = up === 'L' ? 'R' as const : 'L' as const;
    const upper = (f: number): FootAt => { const z = b.bones(f); return { p: add(add(z.hips, mul(z.trunk.u, 0.1 * kb)), add(mul(R, -0.24 * kb), mul(z.trunk.f, b.build.depth + 0.05))), d: norm(add(mul(R, -0.7), [0, 0.6, 0])), g: 0 }; };
    const lower = (f: number): FootAt => { const f1 = b.footAt('back', f).p; const z = b.bones(f).hips; const x: Vec3 = [lerp(f1[0], z[0], 0.45), lerp(f1[1], z[1], 0.45), lerp(f1[2], z[2], 0.45)]; return { p: add(x, add(mul(d, 0.1), mul(R, 0.2))), d: norm(add(mul(R, 0.5), [0, 0.7, 0])), g: 0 }; };
    a.foot(up, off, H, upper, { ease: 'inOut', knee: [0.5, 0.4, 0.8], arc: 0.05 }).foot(low, off + 1, H, lower, { ease: 'inOut', knee: [0.5, 0.2, 0.8] });
    if (c.missed) { a.set(H + 4, H + 12, { neckR: 0 }).key('tilt', H + 3, H + 12, 0); a.go(H + 3, H + 12, on(r, d, -0.8)).key('h', H + 3, H + 12, a.build.hip * 0.7); guard(a, H + 12, H + 22); plant(a, H + 5, 12, { at: on(r, d, -0.8), yaw: near(yaw, yawOf(d)) }); a.key('yaw', H + 8, H + 18, near(yaw, yawOf(d))); return { end: H + 21 }; }
    b.cut(H);
    b.face('shock', H, 1.4);
    b.set(H, twist, { lean: 0.2, hip: 0, twist: 0, h: b.build.hip * 0.86, alive: 0 }, 'out');
    for (const h of HALVES) b.hand(h, H, H + 5, { right: side(h) * 0.42, up: 0.6, forward: 0.16 }, { ease: 'out' });
    // The upper leg goes forward, the lower one back: over he goes.
    const f = topple(b, twist, d, { frames: 13, soft: true, power: 0.55, by: a.name, bounce: 0.25 });
    b.face(OUCH, f.land, 1.2).face('dizzy', f.land + 10, 0);
    a.key('twist', twist, fell, 0.5 * a.m);
    const free = fell + 2;
    a.foot(up, free, free + 7, a.legAt(up, 0.16, -0.36 * k, 0.24 * k, [0, -0.4, 1]), { knee: [0.6, 0.8, 0.6] }).foot(low, free, free + 7, a.legAt(low, 0.1, -0.2 * k, 0.24 * k, [0, -0.4, 1]), { knee: [0.6, 0.8, 0.6] });
    // Away over the hands, and up.
    const e = free + 8;
    const back = on(r, d, -1.35);
    a.key('tilt', free + 3, e + 6, 0).set(free + 3, e + 6, { neckR: 0, twist: 0, lean: 0.5, look: 1 }).go(free + 3, e + 6, back).key('h', free + 3, e + 6, a.build.hip * 0.62);
    const y2 = near(yaw, yawOf(d));
    a.key('yaw', free + 4, e + 8, y2);
    plant(a, free + 6, 10, { at: back, yaw: y2 });
    guard(a, e + 5, e + 16);
    return { at: a.footAt(up, H).p, end: e + 13, free: f.still, hits: f.hits };
  },
});
/** Upside down for the pleasure of it: half a cartwheel up onto the hands, the chest to the viewer, the legs open and close, and down the same way. */
defineAct('stands on his hands', { styles: ['capoeira'], words: ['handstand', 'stands on her hands', 'walks on the hands', 'upside down'], perform: (f, o, t, n) => {
  f.cut(t);
  const k = sizeOf(f);
  const to = dirTo(f, o, t);
  const s = open(f, to);
  const yaw = near(f.value('yaw', t), yawOf(mul(rightOfDir(to), s)));
  const right: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
  // Away from the other one, so that no leg comes near him.
  const d = mul(to, -1);
  const q = Math.sign(right[0] * d[0] + right[2] * d[2]);
  const m = f.m;
  const p = f.rootAt(t);
  const start = t + 6;
  const up = start + 14;
  const e = up + (n ? n * 30 : 40);
  const end = e + 14;
  const w = (g: number) => smooth(part(g, start, up)) * (1 - smooth(part(g, e, end)));
  const base = on(p, d, 0.78 * k);
  const [first, second] = q > 0 ? ['R' as const, 'L' as const] : ['L' as const, 'R' as const];
  const sideOf = { L: 'L' as const, R: 'R' as const };
  f.key('alive', t, t + 2, 0).key('yaw', t, start, yaw).set(t, start, { hip: 0, twist: 0, lean: 0, sway: 0, shiftF: 0, shiftR: 0, look: 0.3 });
  f.key('tilt', start, start + 0.01, (g) => Math.PI * w(g) * q * m, 'linear').set(start + 3, up, { neckF: 1.1 }).set(e, e + 9, { neckF: 0 });
  const c0 = f.bones(t).hips;
  const g0 = f.actor.groundAt(p[0], p[2]);
  const low = f.build.hip * 0.88;
  const wide = 0.19 * k;
  // Upside down the sides are changed: the hand that comes down first stands nearer.
  const palms = { [first]: on(base, d, -wide), [second]: on(base, d, wide) } as Record<'L' | 'R', Spot>;
  // The shoulders hang over the middle of the two hands, as high as both arms reach.
  const reach = Math.sqrt((f.build.arm * 1.98) ** 2 - Math.max(0, wide - f.build.chest * 0.92) ** 2);
  const floor = Math.min(...(['L', 'R'] as const).map((h) => palm(f, palms[h][0], palms[h][1])[1]));
  hipsTo(f, t, t + 0.01, (g) => { const u = w(g); const T = hold(f, g).trunk.u; const inv = sub([base[0], floor + reach, base[1]], mul(T, f.build.shoulder)); const x = on(p, d, 0.3 * k * smooth(part(g, t, start)) * (1 - smooth(part(g, e + 4, end)))); const a = smooth(part(u, 0.35, 0.75)); const b = smooth(part(g, t, start)); const stand: Vec3 = [lerp(c0[0], x[0], b), lerp(c0[1], g0 + low, b), lerp(c0[2], x[1], b)]; return [lerp(stand[0], inv[0], a), lerp(stand[1], inv[1], a), lerp(stand[2], inv[2], a)]; });
  const over = (h: 'L' | 'R') => (g: number): Vec3 => { const b = f.bones(g); return add(f.shoulder(g, h), mul(norm(add(b.body.u, mul(b.body.r, (h === 'R' ? 1 : -1) * 0.25))), f.build.arm * 1.9)); };
  const down = (h: 'L' | 'R') => start + (h === first ? 7 : 10);
  for (const h of ['L', 'R'] as const) f.hand(sideOf[h], t, start, over(h), { elbow: [1, 0, -0.2] }).hand(sideOf[h], down(h) - 4, down(h), palm(f, palms[h][0], palms[h][1]), { ease: 'inOut', elbow: [1, 0, -0.3] }).hand(sideOf[h], e + (h === first ? 8 : 5), e + (h === first ? 12 : 9), over(h), { ease: 'inOut', elbow: [1, 0, -0.2] });
  const legs = (h: 'L' | 'R') => { const z = h === 'R' ? 1 : -1; return (g: number): FootAt => { const c = f.bones(g); const o2 = Math.sin((g - up) * 0.16); return { p: add(c.hips, add(mul(c.body.u, -0.56 * k), add(mul(c.body.r, z * (0.26 + 0.13 * o2) * k), mul(c.body.f, 0.05 * k)))), d: norm(add(mul(c.body.u, -1), mul(c.body.f, 0.25))), g: 0 }; }; };
  const stands = (h: 'L' | 'R', x: number): FootAt => { const v = on(p, d, x * k); return f.stand(v[0], v[1], yaw - (h === 'R' ? 1 : -1) * 0.5, 0); };
  f.step(first, t, start - 0.5, on(p, d, 0.42 * k), yaw - (first === 'R' ? 1 : -1) * 0.5, { height: 0.04 });
  f.foot(second, start - 1, up - 3, legs(second), { ease: 'inOut', knee: [0.9, 0.2, 0.5] }).foot(first, start + 5, up, legs(first), { ease: 'inOut', knee: [0.9, 0.2, 0.5] });
  f.foot(first, e + 2, e + 10, stands(first, 0.42), { ease: 'inOut', knee: [0.7, 0.2, 0.7] }).foot(second, e + 5, end, stands(second, -0.1), { ease: 'inOut', knee: [0.7, 0.2, 0.7] });
  f.go(end, end + 0.01, [p[0], p[2]], 'linear').key('h', end, end + 0.01, low, 'linear').key('tilt', end, end + 0.01, 0, 'linear');
  f.face('smug', up, 0.2);
  return { end: settled(f, o, { end, to: [p[0], p[2]] }), hits: [{ frame: down(first), at: palm(f, palms[first][0], palms[first][1]), dir: [0, -1, 0], power: 0.12, kind: 'step', by: f.name }] };
} });
defineArt('capoeira', {
  words: ['capoeirista', 'ginga', 'brazilian'],
  about: 'Never still, often upside down: sways, wheels, kicks in circles with the hands on the ground',
  stance: 'capoeira',
  moves: { 'compass kick': 2.5, 'cartwheel kick': 1.2, 'low headbutt': 1.5, scissors: 0.8, 'spin kick': 2, sweep: 2, 'front kick': 1.2, 'round kick': 1 },
  answers: { 'low dodge': 4, 'reaps the leg': 3, 'cartwheels away': 2, duck: 1.5, roll: 1, hop: 1.5, back: 0.6, sidestep: 0.6, lean: 0.8, block: 0.1, parry: 0.1, catch: 0.05 },
  combos: [['spin kick', 'compass kick'], ['compass kick', 'sweep'], ['front kick', 'spin kick'], ['low headbutt', 'sweep'], ['round kick', 'compass kick']],
  finishes: ['compass kick', 'cartwheel kick', 'scissors', 'spin kick'],
  distance: 1.6, rest: [0, 6], circles: 0.8,
  acts: { opens: ['ginga'], between: ['ginga', 'ginga', 'cartwheels'], teases: ['stands on his hands'], wins: ['ginga', 'stands on his hands'] },
  // While he waits the sway goes on: from one side to the other, low, the arms changing.
  idle: (f, t0, t1) => { for (let t = t0, i = 0; t < t1 - 14; t += 14, i++) { const k = i % 2 ? 1 : -1; f.pulse('shiftR', t, 0.09 * k, 7, 1, 7, 'inOut').pulse('sway', t, 0.15 * k, 7, 1, 7, 'inOut').pulse('h', t, -0.05, 6, 1, 7, 'inOut').pulse('twist', t, 0.28 * k, 7, 1, 7, 'inOut'); } },
  weak: { near: 1.35, throw: 1.4, legs: 1.2, punch: 0.75 },
});
