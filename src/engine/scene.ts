/**
 * People and animals who know of each other. Whoever is made inside goes round the others and round solid things, ends beside somebody and not in
 * them, jumps with weight, and is never quite still between two acts: breath, balance, a look at whoever acts. Made outside, everybody does exactly
 * what they are told and nothing more.
 *   const { a, b } = together(() => { const a = actor(...), b = actor(...); a.walkTo([3, 0], 0); return { a, b }; }, { frames: 200 });
 */
import type { Actor } from './actor.ts';
import { isBeast, type Being } from './bodies.ts';
import { company, together as inCompany, type Block } from './company.ts';
import { Attention } from './gaze.ts';
import { LIFE, type Matter } from './life.ts';
import type { Vec3 } from './math.ts';

export interface TogetherOptions {
  /** Things nobody walks through: middle, size and turn of each. */ solids?: readonly Block[];
  /** Length of the scene: so long they look at whoever acts. 900 when left out. */ frames?: number;
  /** `false`: they go round each other, but stand still between their acts. */ life?: boolean;
}

/** Between their acts they live by themselves from now on, and look at whoever speaks, comes, falls or runs. */
function awaken(all: readonly Being[], frames: number): void {
  const beasts = all.filter(isBeast), people = all.filter((x): x is Actor => !isBeast(x));
  const matters: Matter[] = new Attention(Object.fromEntries(people.map((a, i) => [String(i), a]))).matters.map((m) => ({ from: m.from, to: m.until, rank: m.rank, who: m.who[0] ?? m, at: (f) => m.at(f, 0.5) }));
  // An animal that runs is worth a look too, more than anybody who only walks by.
  for (const b of beasts) for (const e of b.log) {
    const [p, q] = [b.rootAt(e.t), b.rootAt(e.until)]; const far = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (far > 0.8) matters.push({ from: e.t, to: e.until + 12, rank: far / Math.max(1, e.until - e.t) > 0.05 ? 4 : 2, who: b, at: (f) => b.headPoint(f) });
  }
  const near = all.map((who) => ({ who, at: (f: number): Vec3 => who.headPoint(f) }));
  for (const x of all) x.lives({ matters, near, until: frames });
}

export function together<T>(run: () => T, o: TogetherOptions = {}): T {
  let all: readonly Being[] = [];
  const was = LIFE.on;
  LIFE.on = o.life !== false;
  let made: T;
  try { made = inCompany(() => o.solids ?? [], () => { const r = run(); all = company()!.beings; return r; }); } finally { LIFE.on = was; }
  if (o.life !== false) awaken(all, o.frames ?? 900);
  return made;
}
