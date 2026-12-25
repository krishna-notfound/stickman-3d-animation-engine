/** People look at what matters: fighters at each other until it is decided, watchers at the fight, the winner at who lies there. */
import { actor, Actor } from '../src/engine/actor.ts';
import { fight } from '../src/engine/fight/script.ts';
import { mob } from '../src/engine/fight/mob.ts';
import { Attention, fromBody, watchFights } from '../src/engine/gaze.ts';
import { wrapPi, type Vec3 } from '../src/engine/math.ts';

let failed = 0;
const check = (name: string, ok: boolean, more: unknown = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more === '' ? '' : `: ${more}`}`); };
const two = () => { const a = actor({ at: [-0.9, 0], facing: Math.PI / 2, seed: 2 }), b = actor({ at: [0.9, 0], facing: -Math.PI / 2, seed: 3 }); const g = fight(a, b, { from: 10, names: ['a', 'b'], winner: 'b', beats: ['a jab > b ducks', 'a hook > b stagger', 'b swing > a flinch', 'b uppercut!! > a down'] }); return { a, b, g }; };
/** Angle over the ground between where somebody looks (head and eyes) and a point. */
const off = (p: ReturnType<Actor['pose']>, to: Vec3) => Math.abs(wrapPi(Math.atan2(to[0] - p.headCenter[0], to[2] - p.headCenter[2]) - p.headYaw - p.face.gazeX * 0.55));

const { a, b } = two(); const bout = new Attention({ a, b }).bouts[0];
check('a fight says by itself when it is decided, who won and who fell', bout.winner === b && bout.fallen === a && bout.decided! < bout.landed!, `decided ${bout.decided}, on the ground ${bout.landed}`);
let worst = 0; for (let f = 30; f < bout.decided!; f += 2) for (const [x, y] of [[a, b], [b, a]]) worst = Math.max(worst, off(x.pose(f), y.headPoint(f)));
check('the two keep their eyes on each other until it is decided', worst < 1.3, `${worst.toFixed(2)} rad at most, in the middle of a blow`);
const after = [10, 25, 45].map((k) => off(b.pose(bout.landed! + k), a.headPoint(bout.landed! + k)));
check('the winner looks first at who lies there', after.every((x) => x < 0.5), after.map((x) => x.toFixed(2)).join(' '));
check('nobody lies under the feet of the winner', fromBody(b.pose(bout.landed! + 30).root, a.pose(bout.landed! + 30)).d > 0.2, `${fromBody(b.pose(bout.landed! + 30).root, a.pose(bout.landed! + 30)).d.toFixed(2)} m`);

const people = [0, 1, 2, 3].map((i) => { const x = actor({ at: [i - 1.5, -3], seed: i }); x.background = true; return x; }); people[3].lookAt([30, 1, 0], 0);
const t = two(); watchFights({ a: t.a, b: t.b, ...Object.fromEntries(people.map((p, i) => [`p${i}`, p])) });
check('background people watch the fight', people.slice(0, 3).every((p) => off(p.pose(60), [0, 1.4, 0]) < 0.45), people.map((p) => off(p.pose(60), [0, 1.4, 0]).toFixed(2)).join(' '));
check('who has an order of the scene keeps it', off(people[3].pose(60), [0, 1.4, 0]) > 0.6);
const h = actor({ at: [0, 0] }), foes = [0, 1, 2].map((i) => actor({ at: [Math.sin(i * 2) * 2, Math.cos(i * 2) * 2], seed: i })); mob(h, foes, { from: 0, seconds: 6 });
check('one against many counts as a fight too', new Attention({ h, ...Object.fromEntries(foes.map((x, i) => [`f${i}`, x])) }).bouts.length === 1);
console.log(failed ? `\n${failed} failed` : '\nAll good'); process.exit(failed ? 1 : 0);
