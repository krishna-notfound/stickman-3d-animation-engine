/** Checks for everything people wear and carry: outside of body and clothes, seen where it should be, drawn along the scabbard, never jumping. Each check is tried on something broken too. */
import { role, findRoles } from '../src/engine/presets/roles.ts';
import '../src/engine/fight/all.ts';
import { fight } from '../src/engine/fight/script.ts';
import { designProblems, wearNames, character } from '../src/engine/design.ts';
import { Actor } from '../src/engine/actor.ts';
import { gearIn, holstersOf } from '../src/engine/carry/places.ts';
import { defineWearable } from '../src/engine/custom.ts';
import { add, dist, dot, mul, type Vec3 } from '../src/engine/math.ts';
import { BODIES, body, CLOTHES, inside, MOVES, person, type Hit } from './wear-measure.ts';
import { measure } from './wear-draws.ts';
import { pieceFaults } from './wear-pieces.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const mm = (v: number) => `${(v * 1000).toFixed(0)} mm`;

// ---- in its place: no part of it in trunk, head, legs or ground, and the arms go round it
const LIST: [string, unknown][] = [['katana hip', [{ weapon: 'katana' }]], ['katana back', [{ weapon: 'katana', at: 'back' }]], ['nodachi', [{ weapon: 'nodachi' }]], ['two at one hip', [{ weapon: 'katana' }, { weapon: 'wakizashi' }]], ['sword', [{ weapon: 'sword' }]], ['dagger in the belt', [{ weapon: 'dagger', at: 'belt' }]], ['axe on the back', [{ weapon: 'axe' }]], ['axe at the hip', [{ weapon: 'axe', at: 'hip' }]], ['staff', [{ weapon: 'staff' }]], ['rifle', [{ weapon: 'rifle' }]], ['pistol', [{ weapon: 'pistol' }]], ['bow', [{ weapon: 'bow' }]]];
for (const [name, carry] of LIST) {
  let worst: Hit & { where: string } = { what: '', deep: 0, s: 0, where: '' };
  for (const b of BODIES) for (const [cn, wear] of Object.entries(CLOTHES)) for (const [mn, move] of Object.entries(MOVES)) {
    if (cn !== 'plain' && mn !== 'stands' && mn !== 'walks') continue;
    const a = person(b, wear, carry);
    for (const f of move(a)) for (const h of inside(a, f)) if (h.deep > worst.deep) worst = { ...h, where: `${b}, ${cn}, ${mn}` };
  }
  check(`${name}: beside the body, not in it`, worst.deep < 0.012, `${mm(worst.deep)} ${worst.what} ${worst.where}`);
}
{ // Broken on purpose: hung half a hand too far inside.
  const a = person('normal', undefined, [{ weapon: 'katana' }]); const h = holstersOf(a.look, a.build)[0]; h.at = [h.at[0] * 0.5, h.at[1], h.at[2]];
  check('broken on purpose: a scabbard in the belly is found', inside(a, 20).some((q) => q.what === 'trunk' && q.deep > 0.03), inside(a, 20).map((q) => `${q.what} ${mm(q.deep)}`).join(', '));
}

// ---- on the back the grip is seen beside the head, from the front and from behind
const besideHead = (a: Actor, f = 20) => { const p = a.pose(f); const g = gearIn(a.look, p)[0]; const R = p.build.head * Math.max(p.build.headWide ?? 1, p.build.headTall ?? 1); const w = g.holster.weapon; let free = 0; for (let i = 0; i <= 10; i++) { const q = add(g.spot.at, mul(g.spot.y, -w.end * (i / 10))); if (Math.hypot(q[0] - p.headCenter[0], q[1] - p.headCenter[1]) > R) free++; } return free / 11; };
{ const free = BODIES.map((b) => besideHead(person(b, undefined, [{ weapon: 'katana', at: 'back' }]))); check('on the back the whole grip is seen beside the head, on every body', Math.min(...free) > 0.95, free.map((v) => v.toFixed(2)).join(' ')); }
{ const a = person('normal', undefined, [{ weapon: 'katana', at: 'back' }]); const h = holstersOf(a.look, a.build)[0]; h.at = [-0.05, 0.52, h.at[2]]; h.y = [0.2, -0.98, 0]; check('broken on purpose: a grip behind the head is found', besideHead(a) < 0.6, besideHead(a).toFixed(2)); }

// ---- drawing and putting away
for (const [weapon, at, o] of [['katana', 'hip', {}], ['katana', 'hip', { as: 'master' }], ['katana', 'back', {}], ['ninja sword', 'back', { speed: 'fast' }], ['nodachi', 'back', {}], ['talwar', 'hip', { speed: 'slow' }], ['wakizashi', 'low back', {}], ['dagger', 'boot', {}], ['axe', 'back', {}], ['rifle', 'back', {}], ['pistol', 'thigh', { speed: 'fast' }]] as const) {
  let [skew, deep, jump] = [0, 0, 0]; let where = '';
  for (const b of ['normal', 'round', 'kid'] as const) { const r = measure(person(b, undefined, [{ weapon, at }]), { speed: 'normal', ...o } as never); skew = Math.max(skew, r.skew); if (r.deep > deep) { deep = r.deep; where = `${b} ${r.what}`; } jump = Math.max(jump, r.jump); }
  check(`${weapon} ${at} ${Object.values(o).join(' ')}: along the scabbard, out of the body, without a jump`, skew < 0.012 && deep < 0.022 && jump < 2.2, `${mm(skew)} beside the line, ${mm(deep)} inside ${where}, fastest ${jump.toFixed(2)} m a frame`);
}
{ // Also while walking and running: at the grab and at the end nothing jumps.
  let most = 0; for (const style of ['walk', 'run', 'ninja run']) { const a = person('normal', undefined, [{ weapon: 'katana' }]); a.walkTo([12, 0], 0, { style }); const d = a.draws(20, { hold: 'low' }); const s = a.sheathes(d.end + 12); const tool = a.wears().own(0); for (const f of [d.grab, d.free, s.found, s.in]) most = Math.max(most, dist(tool.at(f - 0.01).at, tool.at(f + 0.01).at)); }
  check('walking and running: no jump when it is taken, free or put back', most < 0.02, mm(most));
}
{ // A blade that is pulled out sideways is found.
  const a = person('normal', undefined, [{ weapon: 'katana' }]); const d = a.draws(10); const tool = a.wears().own(0); tool.guided.length = 0; const t = (d.grab + d.free) / 2 + 1; const s = tool.at(t); const c = tool.sheathAt(t);
  tool.turn(d.grab, d.grab + 0.01, { y: [0.6, 0.8, 0] }); const bad = tool.at(t);
  const angle = (y: Vec3) => Math.acos(Math.min(1, dot(y, c.y)));
  check('broken on purpose: a blade that leaves its line is found', angle(bad.y) > 0.3 && angle(s.y) < 0.25, `${angle(bad.y).toFixed(2)} against ${angle(s.y).toFixed(2)} rad`);
}

// ---- fights take it out of the scabbard of the design, whichever hand is near
{ let [jump, deep, wrong] = [0, 0, 0]; const said: string[] = [];
  for (const [wa, pa, wb, pb] of [['katana', 'back', 'sword', 'hip'], ['axe', 'back', 'nodachi', 'back'], ['katana', 'hip', 'talwar', 'hip']] as const) {
    const a = person('normal', undefined, [{ weapon: wa, at: pa }], [-1.3, 0], Math.PI / 2); const b = person('normal', undefined, [{ weapon: wb, at: pb }], [1.3, 0], -Math.PI / 2);
    const d = fight(a, b, { from: 4, weapons: [wa, wb], beats: ['a draws', 'b draws', 'a cut > b parry', 'a sheathes', 'b sheathes'] } as never);
    for (const [x, tool] of [[a, d.arms[0]], [b, d.arms[1]]] as const) {
      if (!tool.place || (tool.place.k > 0 ? 'R' : 'L') !== tool.hand) wrong++;
      for (const p of tool.pulls) for (const f of [p.grab, p.free]) jump = Math.max(jump, dist(tool.at(f - 0.01).at, tool.at(f + 0.01).at));
      const before = x.pose(2).gear![0]; const mid = x.pose(70).gear![0]; if (before.out || !mid.out) wrong++;
      for (let f = 0; f < 200; f += 2) if (tool.whereAt(f).kind === 'hand') { const s = tool.at(f); for (const h of body(x.pose(f), Array.from({ length: 14 }, (_, i) => ({ q: add(s.at, mul(s.y, 0.08 + ((tool.long - 0.08) * i) / 13)), s: i })), 0.004, 0, ['armL', 'armR'])) deep = Math.max(deep, h.deep); }
    }
    said.push(...d.arms.slice(0, 2).map((t) => t.hand));
  }
  check('fights: out of the own scabbard, on the side of the near hand, empty while it is out', wrong === 0 && jump < 0.02 && deep < 0.012, `hands ${said.join('')}, jump ${mm(jump)}, inside ${mm(deep)}`);
}
{ // After the fight the actor puts it away by itself.
  const a = person('normal', undefined, [{ weapon: 'katana' }], [-1.2, 0], Math.PI / 2); const b = person('normal', undefined, undefined, [1.2, 0], -Math.PI / 2);
  const d = fight(a, b, { from: 4, weapons: ['katana', 'stick'], beats: ['a draws', 'a cut > b parry'] } as never); const t = Math.ceil(d.end) + 30; const s = a.sheathes(t);
  check('after a fight the actor puts the sword away', a.pose(t - 5).gear![0].out && !a.pose(s.in + 2).gear![0].out && d.arms[0].whereAt(s.in).kind === 'gone', `${t} to ${s.end}`);
}

// ---- the same picture whatever was asked before
{ const make = () => { const a = role('ninja', { seed: 4 }); a.walkTo([3, 0], 0, { style: 'ninja run' }); const d = a.draws(8, { speed: 'fast' }); a.sheathes(d.end + 10); a.throwsStars([4, 1.2, 1], d.end + 60, { count: 2 }); a.vanishes(d.end + 110); return a; };
  const [a, b] = [make(), make()]; const list = [120, 4, 33, 15, 88, 12, 60]; const one = list.map((f) => JSON.stringify([a.pose(f).gear, a.pose(f).armR, a.wears().shown(f).map((t) => t.at(f))])); const two = [...list].reverse().map((f) => JSON.stringify([b.pose(f).gear, b.pose(f).armR, b.wears().shown(f).map((t) => t.at(f))])).reverse();
  check('a frame depends only on its number', one.every((v, i) => v === two[i])); }

// ---- the ninja
{ const names = findRoles('ninja').map((r) => r.name); check('four ninjas are found by a word', names.length === 4, names.join(', '));
  let worst = 0; let where = ''; for (const n of names) { const a = role(n, { seed: 2 }); a.walkTo([5, 0], 0, { style: 'ninja run' }); a.walkTo([7, 0], 70, { style: 'edge walk' }); a.walkTo([9, 0], 230, { style: 'prowl' }); for (let f = 0; f < 340; f += 4) for (const h of inside(a, f)) if (h.deep > worst && !h.what.startsWith('arm')) { worst = h.deep; where = `${n} ${f} ${h.what}`; } }
  check('sword and pouch stay outside in run, on the edge and prowling', worst < 0.012, `${mm(worst)} ${where}`);
  const a = role('ninja'); a.walkTo([6, 0], 0, { style: 'ninja run' }); const p = a.pose(24); const behind = (s: 'armL' | 'armR') => p.hips[0] - p[s].end[0]; check('ninja run: both hands behind the body', behind('armL') > 0.05 && behind('armR') > 0.05, `${behind('armL').toFixed(2)} ${behind('armR').toFixed(2)} m`);
  const e = role('ninja'); e.walkTo([3, 0], 0, { style: 'edge walk' }); const q = e.pose(40); check('edge walk: arms out, feet on one line', Math.abs(q.armL.end[2] - q.armR.end[2]) > 0.6 && Math.abs(q.footL.ankle[2] - q.footR.ankle[2]) < 0.05, `${Math.abs(q.armL.end[2] - q.armR.end[2]).toFixed(2)} m, ${Math.abs(q.footL.ankle[2] - q.footR.ankle[2]).toFixed(3)} m`);
  const j = role('ninja', { ground: (x: number) => (x < 1 ? 2.2 : 0) }); const end = j.jumpTo([2, 0], 5, { quiet: true }); let low = 9; for (let f = end - 24; f < end; f++) low = Math.min(low, j.pose(f).armR.end[1]); check('quiet landing: a hand on the ground', low < 0.09, `${low.toFixed(2)} m`);
  const s = role('ninja'); const [star] = s.throwsStars([0.6, 1.2, 3], 5); const at = s.wears().loose[0].at(star.hit + 20); check('a star sticks where it was aimed', dist(at.at, [0.6, 1.2, 3]) < 0.12 && s.wears().loose[0].whereAt(2).kind === 'gone', dist(at.at, [0.6, 1.2, 3]).toFixed(3));
  const order = role('ninja'); order.throwsStars([0.6, 1.2, 3], 5, { count: 4 }); const o1 = order.draws(70); order.wields(o1.end, 'high'); const o2 = order.sheathes(o1.end + 12); order.vanishes(o2.end + 4); check('orders for the hands run forward in time', order.problems.length === 0, order.problems.join(' | '));
  const v = role('ninja'); const burst = v.vanishes(10); check('vanishing: seen before the burst, gone in the smoke', !v.hidden(burst + 2) && v.hidden(burst + 9)); const w = role('ninja'); w.appears(20); check('appearing: nobody before, somebody after', w.hidden(5) && !w.hidden(40)); }

// ---- mistakes get an answer that helps
{ const say = (c: unknown) => designProblems({ carry: c } as never).join(' | ');
  check('a wrong weapon, place or colour is named', /Did you mean "katana"/.test(say([{ weapon: 'katanna' }])) && /Use one of: back, hip/.test(say([{ weapon: 'katana', at: 'neck' }])) && /six-digit/.test(say([{ weapon: 'katana', color: 'red' }])) && /list/.test(say('katana')), say([{ weapon: 'katana', at: 'neck' }]).slice(0, 90));
  let word = ''; try { person('normal', undefined, undefined).draws(10); } catch (e) { word = (e as Error).message; } check('drawing what nobody carries says what to write', /carry:/.test(word), word.slice(0, 90));
  check('a good design has no problems', say([{ weapon: 'katana', at: 'back' }, { weapon: 'dagger', at: 'boot' }]) === ''); }

// ---- the whole wardrobe: nothing floats, nothing is hidden under the skin
{ const bad = wearNames().flatMap((n) => ['normal', 'kid', 'boss', 'round'].flatMap((b) => pieceFaults(n, b))); check(`${wearNames().length} pieces of the wardrobe: no part floats, none lies under the skin`, bad.length === 0, bad.slice(0, 4).map((f) => `${f.piece} ${f.what} ${mm(f.by)} on ${f.build}`).join(', '));
  defineWearable('test floating badge', { slot: 'chest', color: '#ff0000', make: (t) => { t.ball(0.5, 0.6, 0.02, t.color, { off: 0.09 }); } }); defineWearable('test buried badge', { slot: 'chest', color: '#ff0000', make: (t) => { t.ball(0.5, 0.6, 0.01, t.color, { off: -0.05 }); } });
  check('broken on purpose: a floating and a buried badge are found', pieceFaults('test floating badge', 'normal')[0]?.what === 'floats' && pieceFaults('test buried badge', 'normal')[0]?.what === 'hidden'); }
// ---- nothing changes for people who carry nothing
{ const a = new Actor({ look: character({}), seed: 2 }); a.walkTo([2, 0], 0); check('without carry no pose has any of this', a.pose(20).gear === undefined && !a.smokes.length); }
{ let said = ''; try { character({ wear: ['cap'] } as never); } catch (e) { said = (e as Error).message; }
  check('a name alone in wear is told how to be written, not turned grey', said.includes('wear: [{ style: "cap" }]'), said); }
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
