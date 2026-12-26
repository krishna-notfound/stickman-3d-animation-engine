/** Somebody whom a moving thing carries: looks at places of the world from inside, and the floor under the feet goes along. node scripts/test-carried.ts */
import { ridesIn, backInto, footShadow, through, type Mat } from '../src/engine/aboard.ts';
import { actor, type Actor, type Pose } from '../src/engine/actor.ts';
import { len, sub, type Vec3 } from '../src/engine/math.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const deg = (r: number) => (r * 180) / Math.PI;
/** A cart far from the origin and turned, so that metres of the world and of the cart cannot be mixed up. It drives along x. */
const TURN = 2;
const cart = (f: number): Mat => [Math.cos(TURN), 0, -Math.sin(TURN), 0, 0, 1, 0, 0, Math.sin(TURN), 0, Math.cos(TURN), 0, 40 + f * 0.3, 2, -25, 1];
const carried = (at: [number, number] = [0, 0]): Actor => {
  const a = actor({ at, facing: 0, seed: 1 });
  const move = ridesIn(a, cart, () => true); const pose = a.pose.bind(a);
  a.pose = (f) => { const p: Pose = structuredClone(pose(f)); move(p, f); p.headYaw += TURN; p.torsoYaw += TURN; p.yaw += TURN; return p; };
  return a;
};
/** How far the eyes look beside a point, in degrees. */
const beside = (p: Pose, to: Vec3): number => {
  const [yaw, pitch] = [p.headYaw + p.face.gazeX * 0.55, p.headPitch + p.face.gazeY * 0.5]; const d = sub(to, p.headCenter); const l = len(d);
  return deg(Math.acos(Math.min(1, (Math.sin(yaw) * Math.cos(pitch) * d[0] - Math.sin(pitch) * d[1] + Math.cos(yaw) * Math.cos(pitch) * d[2]) / l)));
};
const there = (f: number) => through(cart(f), [5, 2.4, 8]);
{ const a = carried(); a.lookAt((f: number) => there(f), 0); const d = beside(a.pose(40), there(40)); check('looks at a place of the world', d < 10, `${d.toFixed(1)} degrees beside it`); }
{ const a = carried(); const b = carried([2, 3]); a.lookAt(b, 0); const h = b.pose(40).headCenter; const d = beside(a.pose(40), h); check('looks at who sits in the same thing', d < 12, `${d.toFixed(1)} degrees`); }
{ const a = carried(); a.lookAt([1.5, 1.2, 3], 0, { aboard: true }); const d = beside(a.pose(40), through(cart(40), [1.5, 1.2, 3])); check('{ aboard: true } is a point of the thing itself', d < 10, `${d.toFixed(1)} degrees`); }
{ const p = carried().pose(40); const off = Math.max(...[p.footL, p.footR].map((q) => Math.abs(footShadow(q, p.root).at[1] - p.root[1]))); check('the floor goes along, and so does the shadow of the feet', off < 0.02 && Math.abs(p.root[1] - 2) < 0.01, `${(off * 100).toFixed(1)} cm`); }
{ const v: Vec3 = [3, 1, -2]; const back = backInto(cart(7), through(cart(7), v)); check('into the world and back again', len(sub(v, back)) < 1e-9, back.map((x) => x.toFixed(3)).join(' ')); }
{ const a = actor({ at: [1, 2], facing: 0.4, seed: 1 }); a.lookAt([4, 1, 6], 0); const p = a.pose(30); check('whoever is not carried is as before', a.rides.length === 0 && p.footL.plane === undefined, `${a.rides.length} rides`); }
process.exit(failed ? 1 : 0);
