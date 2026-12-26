/** Weapons that change hands: every change on one frame, never in two places, nobody cut, nobody inside somebody. `BREAK=owner|jump|cut|heads|grasp|told|seen|under` breaks one rule on purpose. `TABLE=1` prints every pair. */
import '../src/engine/fight/all.ts';
import { actor, type Actor, type Pose } from '../src/engine/actor.ts';
import { BUILDS } from '../src/engine/design.ts';
import { Tool } from '../src/engine/fight/blades/tool.ts';
import { takeNames, takeOf, takesFor } from '../src/engine/fight/blades/takes.ts';
import { measureBlades } from '../src/engine/fight/blades/check.ts';
import { depthIn, measure, rods } from '../src/engine/fight/check.ts';
import { between } from '../src/engine/fight/space.ts';
import { mob } from '../src/engine/fight/mob.ts';
import { allMoves, moveOf } from '../src/engine/fight/moves.ts';
import { fight, type Fight } from '../src/engine/fight/script.ts';
import { add, clamp, dist, dot, mul, type Vec3 } from '../src/engine/math.ts';
import { torsoFrame } from '../src/engine/shape.ts';

let failed = 0;
const check = (name: string, ok: boolean, more: string) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${more}`); };
const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;
const broken = process.env.BREAK;
const T = Tool.prototype as unknown as Record<string, (...a: never[]) => unknown>;
if (broken === 'owner') T.ownerAt = function (this: Tool) { return this.owner; } as never;
if (broken === 'jump') { const v = Tool.prototype.pass; Tool.prototype.pass = function (t, s, by, o) { return v.call(this, t - 3, s, by, o); }; }
if (broken === 'cut') T.clear = ((_at: Vec3, y: Vec3) => y) as never;
if (broken === 'grasp') T.graspHolds = (() => false) as never;

type Look = { name: keyof typeof BUILDS };
const BODIES: Look[] = [{ name: 'normal' }, { name: 'kid' }, { name: 'tall' }, { name: 'round' }, { name: 'boss' }, { name: 'short' }];
const person = (l: Look, x: number, face: number, seed: number): Actor => actor({ at: [x, 0], facing: face, seed, build: BUILDS[l.name] });
/** `b` attacks with the weapon, `a` takes it. */
const run = (weapon: string, beats: string[], p: Look = BODIES[0], q: Look = BODIES[0], turned = false): { a: Actor; b: Actor; r: Fight } => { const k = turned ? -1 : 1; const a = person(p, -k, (k * Math.PI) / 2, 1); const b = person(q, k, (-k * Math.PI) / 2, 6); return { a, b, r: fight(a, b, { from: 0, weapons: [null, weapon], beats } as never) }; };

export interface Seen { jump: [number, number]; turn: [number, number]; cut: [number, number, string]; heads: [number, number]; grasp: [number, number]; gripped: number; should: number; grip: number; slide: [number, number]; joint: [number, number, string]; ground: [number, number]; /** Least air in the picture between the blade and him who takes it, until he has it: from the side, and from 45 degrees. */ side: [number, number]; slant: [number, number]; /** And afterwards between it and his own head. */ face: [number, number]; /** On the contact: from an arm or a foot of his to the place of the hit. */ touch: number; order: string; h: number }
/**
 * What the viewer sees: metres of air in the picture between a blade and the outline of somebody, below 0 when it lies over him. `turn` is the
 * place of the camera, 0 from the side. What is behind him is hidden and tells no lie. `only` the head, for a blade in the own hand.
 */
export function airInPicture(p: Pose, at: Vec3, y: Vec3, long: number, turn: number, only?: 'head'): number {
  const eye: Vec3 = [Math.sin(turn), 0, Math.cos(turn)]; const right: Vec3 = [Math.cos(turn), 0, -Math.sin(turn)]; const flat = (v: Vec3): [number, number] => [dot(v, right), v[1]];
  const F = torsoFrame(p); const b = p.build; let least = 9;
  const [h0, h1, hc] = [flat(p.hips), flat(p.torsoTop), flat(p.headCenter)]; const l2 = (h1[0] - h0[0]) ** 2 + (h1[1] - h0[1]) ** 2;
  for (let i = 0; i <= 14; i++) {
    const q = add(at, mul(y, 0.05 + ((long - 0.05) * i) / 14)); const [u, v] = flat(q); const deep = dot(q, eye);
    if (deep > dot(p.headCenter, eye) - b.head * 0.5) least = Math.min(least, Math.hypot(u - hc[0], v - hc[1]) - b.head);
    if (only) continue;
    const k = clamp(((u - h0[0]) * (h1[0] - h0[0]) + (v - h0[1]) * (h1[1] - h0[1])) / Math.max(1e-6, l2), 0, 1);
    const [wide, thick] = [b.waist * (1 - k) + b.chest * k, b.depth * (b.waist / 0.165) * (1.12 - 0.26 * k)];
    const half = Math.hypot(wide * dot(F.x, right), thick * dot(F.z, right)); const c = add(mul(p.hips, 1 - k), mul(p.torsoTop, k));
    if (deep > dot(c, eye) - 0.02) least = Math.min(least, Math.hypot(u - (h0[0] + (h1[0] - h0[0]) * k), v - (h0[1] + (h1[1] - h0[1]) * k)) - half);
  }
  return least;
}
/** Everything about one weapon from before the contact until the end. Frames count from the contact. */
export function watch(a: Actor, b: Actor, r: Fight, tool: Tool, from: number): Seen {
  const h = r.beats[0].hit!;
  const s: Seen = { jump: [0, 0], turn: [0, 0], cut: [-9, 0, ''], heads: [-9, 0], grasp: [0, 0], gripped: 0, should: 0, grip: 0, slide: [0, 0], joint: [0, 0, ''], ground: [-9, 0], side: [9, 0], slant: [9, 0], face: [9, 0], touch: 9, order: '', h };
  { const at = r.hits.find((x) => x.frame === h)!.at; s.touch = Math.min(...rods(a.pose(h)).map((x) => between(x.a, x.b, at, at).d)); }
  let his = false;
  let last = '';
  const W = tool.weapon;
  for (let f = h + from; f <= r.end + 10; f++) {
    const [u, v] = [tool.at(f - 1), tool.at(f)];
    const mid = (x: typeof u): Vec3 => add(x.at, mul(x.y, W.long * 0.3));
    const j = dist(mid(u), mid(v)); if (j > s.jump[0]) s.jump = [j, f - h];
    const c = (Math.acos(clamp(dot(u.y, v.y), -1, 1)) * 180) / Math.PI; if (c > s.turn[0]) s.turn = [c, f - h];
    const [p, q] = [a.pose(f), b.pose(f)];
    const held = tool.inHand(f);
    // How far the wood or the steel is in somebody. The one who holds it: without the part at the fist.
    if (held || tool.whereAt(f).kind === 'air') for (const [x, who] of [[p, r.a], [q, r.b]] as const) { const own = held && (tool.ownerAt(f) === who || tool.graspsAt(f).some((g) => g.by === who)); const e = depthIn(x, { name: 'blade', a: add(v.at, mul(v.y, own ? 0.16 : 0.05)), b: add(v.at, mul(v.y, W.long)), r: 0 }); if (e > s.cut[0]) s.cut = [e, f - h, who.name]; }
    // His from the moment his hand is on the handle, also while the other one still pulls at it.
    his ||= tool.heldBy(r.a, f) || tool.graspsAt(f).some((g) => g.by === r.a);
    if (!his && !tool.liesAt(f)) { const x = airInPicture(p, v.at, v.y, W.long, 0); if (x < s.side[0]) s.side = [x, f - h]; for (const k of [-1, 1]) { const y = airInPicture(p, v.at, v.y, W.long, (k * Math.PI) / 4); if (y < s.slant[0]) s.slant = [y, f - h]; } }
    else if (his) { const x = airInPicture(p, v.at, v.y, W.long, 0, 'head'); if (x < s.face[0]) s.face = [x, f - h]; }
    const d = p.build.head + q.build.head - dist(p.headCenter, q.headCenter); if (d > s.heads[0]) s.heads = [d, f - h];
    // What was planned, not what the weapon says about itself: a hand that is not there has to be missed.
    for (const g of tool.grasps.filter((g) => f >= g.t0 && f < g.t1)) { s.gripped += Number(tool.graspsAt(f).includes(g)) ; s.should++; const x = g.by.actor.pose(f); const e = dist((g.side === 'L' ? x.armL : x.armR).end, add(v.at, mul(v.y, g.at(f)))); if (e > s.grasp[0]) s.grasp = [e, f - h]; }
    if (held) { const x = tool.ownerAt(f).actor.pose(f); s.grip = Math.max(s.grip, dist((tool.handOn(f) === 'L' ? x.armL : x.armR).end, add(v.at, mul(v.y, tool.slipAt(f))))); }
    const low = Math.max(-v.at[1], -add(v.at, mul(v.y, W.long))[1]); if (!W.sheath || held) if (low > s.ground[0]) s.ground = [low, f - h];
    const now = tool.liesAt(f) ? 'lies' : held ? `${tool.ownerAt(f).name}` : tool.whereAt(f).kind; if (now !== last) { s.order += `${s.order ? ' ' : ''}${now}@${f - h}`; last = now; }
  }
  const m = measure(r.a, r.b, [], h + from, r.end + 10); s.slide = [m.slide.worst, m.slide.frame - h]; s.joint = [m.jump.worst, m.jump.frame - h, m.jump.what];
  return s;
}
/** The way, the blow that it answers (none: it is an attack), and the weapon. */
export const PAIRS: [string, string, string][] = [['takes the knife', 'overhead cut', 'dagger'], ['knocks the knife down', 'thrust', 'dagger'], ['takes the sword', 'overhead cut', 'sword'], ['takes the sword', 'overhead cut', 'katana'], ['takes the sword', 'overhead cut', 'stick'],
  ['tugs the staff away', '', 'staff'], ['tugs the staff away', '', 'broom'], ['tugs the staff away', 'spear thrust', 'staff'],
  ['strips the stick', 'middle cut', 'stick'], ['strips the stick', 'cut', 'umbrella'], ['strips the stick', '', 'stick'], ...['sword', 'dagger', 'stick', 'katana', 'frying pan'].map((w): [string, string, string] => ['kicks it out of the hand', '', w])];

if (process.argv[1]?.replace(/\\/g, '/').endsWith('test-f-weapons.ts')) {
  // ---- every way, all pairs of bodies, both sides
  { const sizes = new Set(BODIES.map((l) => { const b = person(l, 0, 0, 1).build; return [b.hip, b.arm, b.waist, b.torso].join(' '); })); check('the bodies are really different ones', sizes.size === BODIES.length, `${sizes.size} of ${BODIES.length}`); }
  const worst: Record<string, [number, string]> = {}; const up = (k: string, v: number, text: string) => { if (!worst[k] || v > worst[k][0]) worst[k] = [v, text]; };
  let [n, wrong] = [0, '']; const seen = new Set<string>(); const unfit = new Map<string, Set<string>>(); let [should, gripped] = [0, 0];
  for (const [way, blow, weapon] of PAIRS) for (const p of BODIES) for (const q of BODIES) for (const turned of [false, true]) {
    const name = `${way}${blow ? '' : ' (attack)'}, ${weapon}, ${p.name} against ${q.name}${turned ? ', from the right' : ''}`;
    { const [x, y] = [person(p, 0, 0, 1), person(q, 0, 0, 2)]; if (takeOf(way)!.fits?.(x as never, y as never) === false) { if (!unfit.has(way)) unfit.set(way, new Set()); unfit.get(way)!.add(`${p.name} against ${q.name}`); continue; } }
    seen.add(way); n++;
    try {
      const { a, b, r } = run(weapon, [blow ? `b ${blow} > a ${way}` : `a ${way}`], p, q, turned); const t = r.arms.find((x) => x.home === r.b)!;
      if (broken === 'heads') { const v = a.pose.bind(a); (a as { pose: Actor['pose'] }).pose = (f) => { const x = v(f); return { ...x, headCenter: add(x.headCenter, [turned ? -0.12 : 0.12, 0, 0]) }; }; }
      if (broken === 'seen') { const v = t.at.bind(t); t.at = (f) => { const x = v(f); return { ...x, at: add(x.at, [turned ? 0.3 : -0.3, 0, 0]) }; }; }
      const s = watch(a, b, r, t, -14);
      if (process.env.TABLE) console.log(`${name.padEnd(62)} ${s.order.padEnd(38)} jump ${cm(s.jump[0])}@${s.jump[1]} turn ${s.turn[0].toFixed(0)}@${s.turn[1]} cut ${cm(s.cut[0])}@${s.cut[1]} ${s.cut[2]} heads ${cm(s.heads[0])}@${s.heads[1]} grip ${cm(s.grip)} grasp ${cm(s.grasp[0])}@${s.grasp[1]} slide ${cm(s.slide[0])}@${s.slide[1]} joint ${cm(s.joint[0])}@${s.joint[1]} ${s.joint[2]} ground ${cm(s.ground[0])}@${s.ground[1]} side ${cm(s.side[0])}@${s.side[1]} slant ${cm(s.slant[0])}@${s.slant[1]} face ${cm(s.face[0])}@${s.face[1]} touch ${cm(s.touch)}`);
      for (const [k, v] of Object.entries(s)) if (Array.isArray(v)) up(k, v[0], `${name}, frame ${v[1]}`);
      if (!t.weapon.blunt) { up('over him', -s.side[0], `${name}, frame ${s.side[1]}`); up('own face', -s.face[0], `${name}, frame ${s.face[1]}`); if (way === 'knocks the knife down') { up('point side', -s.side[0], `${name}, frame ${s.side[1]}`); up('point slant', -s.slant[0], `${name}, frame ${s.slant[1]}`); } }
      up('grip', s.grip, name); should += s.should; gripped += s.gripped;
      const holds = takeOf(way)!.holds; const first = s.order.split(' ').find((x) => x.startsWith('a@'));
      if (!s.order.startsWith('b@') || !first || Math.abs(Number(first.slice(2)) - holds) > 0 || !t.heldBy(r.a, r.end)) wrong += `${name}: ${s.order}. `;
    } catch (e) { wrong += `${name}: ${String(e).slice(0, 120)}. `; }
  }
  check('every way has been tried', takeNames().every((x) => seen.has(x)), `${seen.size} of ${takeNames().length} ways, ${n} fights`);
  check('every way fits at least three quarters of all pairs of bodies', [...unfit.values()].every((x) => x.size <= 9), [...unfit].map(([k, x]) => `${k}: not ${x.size} of 36`).join(', '));
  check('the weapon is his on the frame that was said, and stays his', !wrong, wrong.slice(0, 400) || `${n} fights`);
  const w = (k: string) => worst[k] ?? [9, 'nothing was measured'];
  check('it never jumps', w('jump')[0] < 0.5 && w('turn')[0] < 80, `${cm(w('jump')[0])} (${w('jump')[1]}), ${w('turn')[0].toFixed(0)} degrees (${w('turn')[1]})`);
  check('nobody is cut', w('cut')[0] < 0.01, `${cm(w('cut')[0])} (${w('cut')[1]})`);
  // Not whether the steel is in him, but whether it looks like it: the picture has no depth.
  check('steel never lies over him in the picture before his hand is on the handle', w('over him')[0] <= 0, `least air ${cm(-w('over him')[0])} (${w('over him')[1]})`);
  check('his own blade never crosses his own face', w('own face')[0] <= 0, `least air ${cm(-w('own face')[0])} (${w('own face')[1]})`);
  check('a thrust: a hand of air before the shirt from the side, and some from 45 degrees', w('point side')[0] <= -0.08 && w('point slant')[0] <= 0, `${cm(-w('point side')[0])} (${w('point side')[1]}), ${cm(-w('point slant')[0])} (${w('point slant')[1]})`);
  check('two heads are never in one place', w('heads')[0] < 0.03, `${cm(w('heads')[0])} (${w('heads')[1]})`);
  check('the hand that takes hold is on it, and the leading hand too', w('grasp')[0] < 0.02 && w('grip')[0] < 1e-6 && should > 500 && gripped === should, `${gripped} of ${should} frames, ${cm(w('grasp')[0])} (${w('grasp')[1]}), ${cm(w('grip')[0])} (${w('grip')[1]})`);
  check('feet stand still, no joint is thrown, nothing is under the ground', w('slide')[0] < 0.004 && w('joint')[0] < 0.62 && w('ground')[0] < 0.01, `${cm(w('slide')[0])} (${w('slide')[1]}), ${cm(w('joint')[0])} (${w('joint')[1]}), ${cm(w('ground')[0])} (${w('ground')[1]})`);
  // ---- the two faults that were there
  {
    const at = (beats: string[], weapons: unknown) => { const a = person(BODIES[0], -1, Math.PI / 2, 1); const b = person(BODIES[0], 1, -Math.PI / 2, 6); return { a, b, r: fight(a, b, { from: 0, weapons, beats } as never) }; };
    const { r } = at(['a cut > b disarmed', 'a picks it up', 'a cut > b duck'], ['sword', 'talwar']); const t = r.arms.find((x) => x.weapon.name === 'talwar')!; const early = r.beats[0].hit! - 5;
    const near = (f: number) => { const q = t.at(f).at; const x = [r.a, r.b].map((p) => { const o = p.actor.pose(f); return Math.min(dist(o.armL.end, q), dist(o.armR.end, q)); }); return x[0] < x[1] ? 'a' : 'b'; };
    check('picked up by the other one, it was not his before', near(early) === 'b' && t.heldBy(r.b, early) && t.heldBy(r.a, r.end) && r.arms.length === 2, `at frame ${early} with ${near(early)}, at the end with ${near(r.end)}, ${r.arms.length} weapons`);
    let said = ''; try { const q = at(['a rising cut!! > b disarmed', 'a picks it up'], ['katana', 'talwar']); q.r.arms.forEach((x) => x.at(q.r.end)); } catch (e) { said = String(e).slice(0, 80); }
    check('katana against talwar, disarmed and picked up', !said, said || 'no endless question');
    const k = at(['a front kick > b disarmed'], [null, 'sword']); check('a kick against the hand: the sword is gone', !k.r.arms[0].inHand(k.r.beats[0].hit! + 3) && k.r.arms[0].liesAt(k.r.end + 20), 'it lies on the ground');
  }
  // ---- what the core asks
  {
    const { r } = run('sword', ['b overhead cut > a back']); const f = r.beats[0].frame; const l = (blow?: string) => takesFor(r.a, r.b, f, blow ? moveOf(blow) : undefined).map((c) => c.way.name);
    const deaf = ['stick', 'sword'].flatMap((w) => { const q = run(w, ['b circles']).r; return allMoves().filter((m) => m.with && m.holds && takesFor(q.a, q.b, 20, m).length).map((m) => `${m.name} (${w})`); });
    check('it offers nothing against a blow that plays no answer', !deaf.length, deaf.join(', ') || 'none of the moves that hold');
    check('it says what fits the blow, and nothing else', l('overhead cut').includes('takes the sword') && !l('overhead cut').includes('takes the knife') && !l('low cut').length && !takesFor(r.b, r.a, f).length, `overhead cut: ${l('overhead cut').join(', ')}; low cut: ${l('low cut').join(', ') || 'nothing'}`);
  }
  // ---- the same in any order of frames
  {
    const see = (x: ReturnType<typeof run>, f: number) => JSON.stringify([x.a.pose(f), x.b.pose(f), x.r.arms.map((t) => t.at(f))]); const make = () => run('dagger', ['b thrust > a knocks the knife down']); const x = make(); const fr = Array.from({ length: Math.floor(x.r.end / 3) }, (_, i) => i * 3); const there = fr.map((f) => see(x, f)); const y = make();
    const bad = fr.map((f, i) => [f, i]).reverse().filter(([f, i]) => see(y, f) !== there[i]).length; check('only the frame counts', bad === 0, `${bad} of ${fr.length} frames differ`);
  }
  // ---- one against four: what he takes he really has, nobody runs into a blade, whoever lost his weapon is not the same
  {
    let [n, bad, cut, two, thrown, shy] = [0, 0, -9, 0, 0, 0]; let where = '';
    for (let seed = 1; seed <= 8; seed++) {
      const foes = Array.from({ length: 4 }, (_, i) => actor({ at: [(i % 2 ? -1 : 1) * (4 + i * 0.6), -0.6 * (i % 3) + 0.2], facing: i % 2 ? Math.PI / 2 : -Math.PI / 2, seed: i + 2 }));
      const r = mob(actor({ at: [0, 0], facing: 0.3, seed }), foes, { from: 0, seconds: 20, seed, steals: 0.9, weapons: { foes: ['sword', 'stick', 'dagger', 'spear'] } }); const all = [r.hero, ...r.foes];
      for (const b of r.beats) { const w = b.answer && takeOf(b.answer); if (w) { n++; if (broken === 'told' || !r.arms.some((t) => t.heldBy(r.hero, b.hit! + w.holds) && !t.heldBy(r.hero, b.hit! - 1))) bad++; } thrown += Number(b.move === 'throw it'); shy += Number(/hesitates|another weapon|runs away/.test(b.text)); }
      for (let f = 0; f < r.end; f++) for (const t of r.arms) { if (all.filter((x) => t.heldBy(x, f)).length > 1) two++; if (!t.inHand(f) || t.weapon.blunt) continue; const v = t.at(f); for (const x of all) { if (x === t.ownerAt(f) || t.graspsAt(f).some((g) => g.by === x)) continue; const d = depthIn(x.actor.pose(f), { name: 'blade', a: add(v.at, mul(v.y, 0.05)), b: add(v.at, mul(v.y, t.long)), r: 0 }); if (d > cut) [cut, where] = [d, `seed ${seed}, frame ${f}`]; } }
    }
    check('one against four: what is told as taken is in his hand', n >= 8 && bad === 0, `${n} taken in 8 fights, ${bad} only told, ${thrown} thrown at somebody else`);
    check('one against four: never in two hands of two, nobody runs into a blade', two === 0 && cut < 0.01, `${cm(cut)} (${where})`);
    check('whoever lost his weapon hesitates, looks for another one or runs', shy >= 6, `${shy} times`);
    let said = ''; try { mob(actor({ at: [0, 0] }), [actor({ at: [3, 0] })], { from: 0, steals: 1, weapons: { hero: 'sword' } }); } catch (e) { said = String(e); } check('a hero with a sword of his own is told that this does not go together', said.includes('empty hands'), said.slice(0, 90));
  }
  // ---- whoever goes down on his knees and then on his face has his sword beside him, not under him
  {
    const deep = (weapon: string) => { const r = fight(person(BODIES[0], -1, Math.PI / 2, 1), person(BODIES[0], 1, -Math.PI / 2, 6), { from: 0, weapons: [weapon, 'sword and shield'], beats: ['a staff overhead > b knees'] }); if (broken === 'under') r.b.along.forEach((k) => k.cut(r.beats[0].hit! + 2)); return measureBlades([r.a, r.b], r.arms, r.hits, 0, r.end + 16).self.worst; };
    const l = ['staff', 'spear'].map(deep); check('nobody falls onto his own blade', Math.max(...l) < 0.01, l.map(cm).join(', '));
  }
  // ---- asked twice, answered the same: a breathing hand that holds a fixed point must not sink with every question.
  {
    const r = fight(person(BODIES[0], -1, Math.PI / 2, 1), person(BODIES[0], 1, -Math.PI / 2, 6), { from: 0, weapons: [null, 'stick'], beats: ['b circles'], fighters: ['street expert', 'street expert'] }); const f = r.b; f.key('alive', 10, 12, 1); f.hand('back', 10, 14, [0.7, 0.9, 0.2]); const l = [1, 2, 3, 4].map(() => f.handAt(40, 'back')[1]);
    check('with levels the same question has the same answer', l.every((v) => v === l[0]), l.map((v) => v.toFixed(4)).join(' '));
  }
  console.log(failed ? `\n${failed} checks failed` : '\nAll checks of weapons that change hands passed'); process.exit(failed ? 1 : 0);
}
