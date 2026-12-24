/**
 * Writing a fight with weapons. The shape of a good one: they size each other up, one careful touch, then quick phrases of cuts
 * with stillness between them, a bind with the faces close, trouble for the one who will win (the sword is gone, and something
 * else has to do), and a clear end without a wound: the point at the chest, and the other one gives up.
 */
import { clamp, seeded } from '../../math.ts';
import { allMoves, answerOf, movesOf, type AnswerName, type Move } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import type { FightOptions, Ring } from '../script.ts';
import { armsOf, inHand } from './arm.ts';
import { lyingAt } from './acts.ts';
import { Tool } from './tool.ts';

/** The moves that can be done with what somebody holds. */
export const movesWith = (f: Fighter, t: number): Move[] => { const w = inHand(f, t); return w ? allMoves().filter((m) => m.with?.includes(w.weapon.as)) : movesOf('street').filter((m) => !m.holds && m.kind === 'kick'); };

export function composeBlades(ring: Ring, o: FightOptions, variant: number): void {
  const r = seeded((o.seed ?? 1) * 7919 + 29 + variant * 101);
  const goal = o.from + (o.seconds ?? 12) * 30;
  const win = o.winner === 'b' ? ring.b : ring.a;
  const lose = ring.other(win);
  const comic = o.mood === 'comic';
  const left = () => goal - Math.max(ring.t, win.free, lose.free);
  const armed = (f: Fighter) => !!inHand(f, Math.max(ring.t, f.free));
  const used: string[] = [];
  const from = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
  const pick = (f: Fighter, ok: (m: Move) => boolean): Move => {
    const pool = movesWith(f, Math.max(ring.t, f.free)).filter((m) => (m.often ?? 1) > 0 && !m.holds);
    let list = pool.filter((m) => ok(m) && !used.slice(-3).includes(m.name));
    if (!list.length) list = pool.filter((m) => !used.slice(-1).includes(m.name));
    if (!list.length) list = pool;
    let x = r() * list.reduce((s, m) => s + (m.often ?? 1), 0);
    const m = list.find((q) => (x -= q.often ?? 1) <= 0) ?? list[0];
    used.push(m.name);
    return m;
  };
  const stops = (f: Fighter, m: Move): AnswerName => { const l = m.answers.avoid.filter((n) => armed(f) || !answerOf(n).kind); const hard = l.filter((n) => answerOf(n).kind); return r() < 0.72 && hard.length ? from(hard) : from(l.length ? l : ['back']); };
  const evades = (m: Move): AnswerName => { const l = m.answers.avoid.filter((n) => !answerOf(n).kind); return l.length ? from(l) : 'back'; };
  /** Cuts of one of them in one breath, met every time; the last one is answered in another way. */
  const phrase = (f: Fighter, n: number, last?: AnswerName | 'evades') => {
    for (let i = 0; i < n; i++) {
      const m = pick(f, (q) => !q.start && (i ? q.frames.wind <= 15 : q.power <= 0.6) && (last !== 'evades' || i < n - 1 || q.answers.avoid.some((a) => !answerOf(a).kind)));
      ring.strike(f, m, { answer: i === n - 1 && last ? (last === 'evades' ? evades(m) : last) : i ? (armed(ring.other(f)) ? 'parry' : evades(m)) : stops(ring.other(f), m), power: clamp(m.power + (r() - 0.5) * 0.2, 0.2, 0.85) });
    }
  };
  const apart = () => { const f = r() < 0.5 ? win : lose; ring.act(f, 'backs off', 0.45, true); ring.act(ring.other(f), 'backs off', 0.3, true); ring.t = Math.max(ring.t, win.free, lose.free); };
  const rest = (n: number) => { ring.t = Math.max(ring.t, win.free, lose.free) + Math.round(n); };
  const kindOf = (q: Fighter) => inHand(q, Math.max(ring.t, q.free))?.weapon.as;
  /** The weapon of the other one flies away, in the way that suits what `f` holds. */
  const disarm = (f: Fighter, power: number) => {
    if (kindOf(f) === 'whip') { ring.strike(f, allMoves().find((m) => m.name === 'whip pull')!, { power }); return; }
    ring.strike(f, pick(f, (m) => m.zone === 'weapon' && m.power >= (power > 0.9 ? 0.45 : 0) && m.power <= 0.7 && m.frames.wind <= 16), { answer: 'disarmed', power });
  };
  const over = () => {
    // The point at the chest. Nobody has to say anything.
    ring.t = Math.max(ring.t, (ring.beats[ring.beats.length - 1].hit ?? 0) + 14);
    ring.act(win, 'threatens');
    if (!lose.down) { lose.free = Math.min(lose.free, win.free); ring.surrender(lose, win); }
  };
  if (kindOf(win) === 'bow' || kindOf(lose) === 'bow') {
    // Arrows first. The other one stops them, comes closer, and then the bow is no help any more.
    const bow = kindOf(lose) === 'bow' ? lose : win;
    const he = ring.other(bow);
    const shoot = allMoves().find((m) => m.name === 'shoot')!;
    let n = 0;
    while (left() > (bow === win ? 150 : 200) && n < 9) { ring.strike(bow, shoot, { answer: n % 3 === 2 || !armed(he) ? from(['duck', 'sidestep'] as const) : n % 2 ? 'parry' : 'block' }); if (n++ % 2) ring.act(he, 'closes in', 0.35); }
    if (o.winner === 'none') return;
    if (bow === win) { ring.strike(bow, shoot, { answer: 'down', power: 0.9 }); lose.free += 4; ring.act(win, 'waits'); return; }
    if (armed(he)) { disarm(he, 1); over(); } else ring.act(he, 'waits');
    return;
  }
  const END = 112;
  let f = r() < 0.5 ? win : lose;

  // 1. Who is that? They go round each other, one plays with the blade.
  if (left() > END + 210) { ring.act(f, 'circles', undefined, true); ring.act(ring.other(f), 'circles', undefined, true); ring.t = Math.max(win.free, lose.free); }
  if (left() > END + 330 && armed(ring.other(f))) ring.act(ring.other(f), comic || r() < 0.55 ? 'spins it' : 'waits');
  // 2. One careful touch, and away again.
  if (left() > END + 110) { phrase(f, 1); if (left() > END + 190) { apart(); rest(6 + r() * 8); } f = ring.other(f); }
  // 3. Phrases, with other people in the lead each time.
  const trouble = left() > END + 300;
  const lock = () => armed(win) && armed(lose) && movesWith(win, ring.t).every((m) => m.with!.includes(inHand(win, ring.t)!.weapon.as));
  let bound = false;
  const needs = trouble ? 215 : 0;
  for (let n = 0; left() > END + needs + 75 && n < 12; n++) {
    const long = left() > END + needs + 130;
    phrase(f, long ? 3 : 2, n % 2 ? 'evades' : long && r() < 0.5 ? 'stagger' : undefined);
    f = ring.other(f);
    if (!bound && left() > END + needs + 130 && lock() && (n >= 1 || trouble)) {
      bound = true;
      rest(2);
      if (['sword', 'staff'].includes(inHand(win, ring.t)!.weapon.as) && ['sword', 'staff'].includes(inHand(lose, ring.t)!.weapon.as)) ring.strike(lose, bindMove());
      rest(4);
    } else if (left() > END + needs + 95) {
      const x = r();
      if (x < 0.4) { apart(); rest(4 + r() * 8); }
      else if (x < 0.65) ring.act(f, 'circles', undefined, true);
      else rest(5 + r() * 6);
    }
  }
  // 4. Trouble: the sword flies away. Two cuts miss, and whatever lies there has to do.
  if (trouble && armed(lose) && armed(win)) {
    const own = inHand(win, ring.t)!;
    disarm(lose, 0.8);
    const P = win.rootAt(win.free);
    const Q = lose.rootAt(win.free);
    const L = Math.hypot(P[0] - Q[0], P[2] - Q[2]) || 1;
    const back = [(P[0] - Q[0]) / L, (P[2] - Q[2]) / L];
    const stick = (win.gear.find as Tool | undefined) ?? new Tool(win, own.weapon.name === 'stick' ? 'umbrella' : 'stick', { hand: own.hand, drawn: true });
    if (!win.gear.find) { win.gear.find = stick; armsOf(win)!.all.push(stick); }
    stick.lay(-1e5, lyingAt(win, [P[0] + back[0] * 1.5 + win.view[0] * -0.25, P[2] + back[1] * 1.5 + win.view[2] * -0.25], stick, Math.atan2(back[0], back[1]) + 0.9));
    ring.strike(lose, pick(lose, (m) => m.answers.avoid.includes('duck')), { answer: 'duck' });
    if (left() > END + 170) ring.strike(lose, pick(lose, (m) => m.answers.avoid.includes('back')), { answer: 'back' });
    ring.act(win, 'picks it up');
    f = win;
    if (left() > END + 60) phrase(lose, 1, 'parry');
  }
  // 5. The turn: he stops the big one, answers, and the other sword flies.
  if (left() > END + 60) { const big = pick(lose, (m) => m.power >= 0.6); ring.strike(lose, big, { answer: armed(win) ? 'parry' : evades(big), power: 0.85 }); }
  if (left() > END + 45) phrase(win, left() > END + 70 ? 2 : 1);
  if (o.winner === 'none') { rest(6); ring.act(win, 'backs off', 0.6, true); ring.act(lose, 'backs off', 0.6, true); ring.t = Math.max(win.free, lose.free); return; }
  if (armed(lose)) disarm(win, 1); else ring.strike(win, pick(win, (m) => m.zone === 'weapon' && m.power >= 0.45), { answer: 'down', power: 1 });
  over();
}
const bindMove = (): Move => allMoves().find((m) => m.name === 'bind')!;
