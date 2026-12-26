/** Giving weapons to a fighter, and how they stand with them. */
import type { Side } from '../../actor.ts';
import type { Vec3 } from '../../math.ts';
import type { StanceName } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { defineStance, type Stance } from '../stances.ts';
import { defineReady, Tool, type Way } from './tool.ts';
import { weaponOf, type Weapon, type WeaponColors, type WeaponKind } from './weapons.ts';
import { holstersOf, type Holster } from '../../carry/places.ts';

/** `'sword'`, `'sword and shield'`, or with more to say: `{ main: 'katana', worn: 'back', color: '#8e2f2b' }`. */
export type Arming = string | ({ main: string; off?: string; /** Where the sheath hangs, or `hand` for a weapon that is drawn already. */ worn?: 'belt' | 'back' | 'hand'; offColors?: WeaponColors } & WeaponColors);
export interface Arms { main?: Tool; off?: Tool; /** Everything that belongs to this one or lies about, for drawing. */ all: Tool[]; kind: WeaponKind }

export const armsOf = (f: Fighter): Arms | undefined => f.gear.arms as Arms | undefined;
/** The weapon that is in the leading hand on a frame. */
export const inHand = (f: Fighter, t: number): Tool | undefined => {
  const arms = armsOf(f);
  const m = arms?.main;
  if (m?.heldBy(f, t)) return m;
  // Before that it was another one: the own sword, until somebody had it.
  return m?.moved || (arms?.all.length ?? 0) > 1 ? arms!.all.find((q) => q !== m && q.heldBy(f, t) && !q.offAt(t)) : undefined;
};
/** Every weapon of these people, each one once, also when it has been in several hands. */
export const weaponsOf = (people: Fighter[]): Tool[] => [...new Set(people.flatMap((f) => armsOf(f)?.all ?? []))];
export const shieldOf = (f: Fighter, t: number): Tool | undefined => { const m = armsOf(f)?.off; return m && m.weapon.as === 'shield' && m.heldBy(f, t) ? m : undefined; };

/** Called for every weapon that is given to somebody: a whip gets its lash. */
export const whenArmed: ((t: Tool) => void)[] = [];
type Body = Omit<Stance, 'hands'>;
const SWORD: Body = { front: [-0.03, 0.2, 0.05, 0], back: [0.06, -0.2, 0.75, 0.25], low: 0.08, turn: 0.22, lean: 0.07, alive: 0.45 };
const stance = (name: string, body: Body, hands: Stance['hands'], main: Way, off?: Way, elbows?: Stance['elbows']) => { defineStance(name, { ...body, hands, elbows }); defineReady(name, main, off); };
/** Stances of an art that are made for a kind of weapon. Whoever stands in one of them when he is armed keeps it, instead of the usual stance of that weapon. */
const MADE = new Map<StanceName, WeaponKind[]>();
export const defineArmedStance = (name: string, s: Stance, kinds: WeaponKind[], main: Way, off?: Way): string => { MADE.set(name, kinds); defineReady(name, main, off); return defineStance(name, s); };
const free: Vec3 = [-0.24, 0.16, 0.12];
// One hand: the blade points up and at the other one, the free arm keeps the balance.
stance('sword', SWORD, { front: free, back: [0.08, 0.17, 0.36] }, { y: [-0.1, 0.78, 0.62] });
stance('sword high', { ...SWORD, lean: 0.02 }, { front: [-0.22, 0.3, 0.26], back: [0.26, 0.84, 0.02] }, { y: [-0.2, 0.62, -0.72] });
stance('sword low', { ...SWORD, low: 0.12 }, { front: free, back: [0.16, 0.02, 0.26] }, { y: [0.15, -0.5, 0.85] });
stance('sword back', { ...SWORD, turn: 0.75, low: 0.12 }, { front: [-0.16, 0.36, 0.36], back: [0.3, 0.06, -0.1] }, { y: [0.3, -0.3, -0.9] });
// Two hands on a long grip.
stance('katana', { ...SWORD, turn: 0.3 }, { front: [0, 0.12, 0.34], back: [0.05, 0.2, 0.37] }, { y: [-0.06, 0.74, 0.67] });
stance('katana high', { ...SWORD, lean: 0.02 }, { front: [0, 0.7, 0.2], back: [0.14, 0.88, 0.1] }, { y: [0.05, 0.7, -0.7] });
stance('katana low', { ...SWORD, low: 0.12 }, { front: [0.05, 0.06, 0.28], back: [0.12, 0.06, 0.3] }, { y: [0.1, -0.5, 0.86] });
stance('katana back', { ...SWORD, turn: 0.75, low: 0.12 }, { front: [0.12, 0.1, 0.1], back: [0.24, 0.08, 0.06] }, { y: [0.35, -0.3, -0.88] });
stance('sword and shield', { ...SWORD, turn: 0.4 }, { front: [-0.12, 0.3, 0.36], back: [0.2, 0.2, 0.22] }, { y: [0.05, 0.86, 0.5] }, { y: [0, 1, 0.05], x: [1, 0, -0.35] }, { front: [0.8, -0.7, -0.2] });
stance('dagger', { ...SWORD, low: 0.12, lean: 0.16, alive: 0.8 }, { front: [-0.16, 0.34, 0.34], back: [0.14, 0.22, 0.32] }, { y: [-0.15, 0.4, 0.9] });
// Long wood: the front hand far along the pole.
stance('staff', { ...SWORD, front: [-0.08, 0.23, 0.2, 0], back: [0.1, -0.22, 0.95, 0.1], low: 0.11, turn: 0.5 }, { front: [-0.1, 0.4, 0.4], back: [0.16, 0.12, 0.18] }, { y: [-0.45, 0.62, 0.64] });
stance('spear', { ...SWORD, front: [-0.08, 0.26, 0.2, 0], back: [0.1, -0.24, 0.95, 0.1], low: 0.13, turn: 0.55 }, { front: [-0.04, 0.26, 0.42], back: [0.18, 0.16, 0.04] }, { y: [-0.3, 0.2, 0.93] });
stance('mace', { ...SWORD, front: [-0.12, 0.17, 0.1, 0], back: [0.13, -0.17, 0.7, 0.1], low: 0.07, turn: 0.35 }, { front: [-0.24, 0.12, 0.16], back: [0.24, 0.36, 0.12] }, { y: [0.25, 0.9, -0.35] });
stance('whip', { ...SWORD, turn: 0.4 }, { front: free, back: [0.22, 0.16, 0.18] }, { y: [0.1, 0.35, 0.9] });
stance('archer', { ...SWORD, front: [-0.05, 0.17, 0.5, 0], back: [0.06, -0.17, 1.2, 0], low: 0.02, turn: 0.75, lean: 0.0, alive: 0.25 }, { front: [-0.14, 0.12, 0.34], back: [0.18, 0.06, 0.12] }, { y: [-0.15, 0.9, 0.35] });
// The sword at the belt, or the hands empty.
stance('unarmed', { ...SWORD, low: 0.05 }, { front: [-0.2, 0.3, 0.28], back: [0.2, 0.26, 0.24] }, { y: [0, 1, 0] });

const STANCE: Partial<Record<WeaponKind, StanceName>> = { sword: 'sword', dagger: 'dagger', staff: 'staff', spear: 'spear', mace: 'mace', whip: 'whip', bow: 'archer' };
/** The stance that belongs to what somebody holds. `guard` is one of `high low back`, or nothing for the middle. */
export function stanceWith(f: Fighter, t: number, guard?: 'high' | 'low' | 'back'): StanceName {
  const m = inHand(f, t);
  if (!m) return 'unarmed';
  const own = f.gear.ready as StanceName | undefined;
  if (own && !guard && MADE.get(own)?.includes(m.weapon.as)) return own;
  if (shieldOf(f, t) && m.weapon.as === 'sword' && !guard) return 'sword and shield';
  const base = m.weapon.as === 'sword' && m.weapon.grip2 !== undefined ? 'katana' : STANCE[m.weapon.as] ?? 'sword';
  return guard && (base === 'sword' || base === 'katana') ? `${base} ${guard}` : base;
}
const parse = (a: Arming) => { if (typeof a !== 'string') return a; const [main, off] = a.split(/\s*(?:\+|&|,|\band\b|\bwith\b)\s*/i).filter(Boolean); return { main, off }; };
/** The place where this one hangs, if the design carries it. In a fight the near hand draws, so what hangs on the wrong side changes over. */
function hangs(f: Fighter, w: Weapon, hand: Side): Holster | undefined {
  const a = f.actor;
  const at = () => holstersOf(a.look, a.build).findIndex((h) => !h.entry.empty && weaponOf(h.entry.weapon) === w);
  const i = at();
  if (i < 0) return undefined;
  const list = holstersOf(a.look, a.build);
  if ((list[i].k > 0 ? 'R' : 'L') !== hand) (a as { look: typeof a.look }).look = { ...a.look, carry: list.map((h) => ({ ...h.entry, hand: h.k > 0 ? 'L' as const : 'R' as const })) };
  return holstersOf(a.look, a.build)[i];
}
/** Give somebody weapons. What the design carries (`carry`) comes out of its own scabbard. Any other blade with a sheath hangs at the belt until it is drawn; everything else is in the hand. */
export function arm(f: Fighter, what: Arming, o: { drawn?: boolean } = {}): Arms {
  const w = parse(what) as Exclude<Arming, string>;
  const main = weaponOf(w.main);
  if (main.as === 'shield' || main.as === 'arrow') throw new Error(`"${w.main}" goes with something else: 'sword and ${w.main === 'arrow' ? 'shield' : w.main}', or 'bow'.`);
  const hand: Side = f.side(main.as === 'bow' ? 'front' : 'back');
  const free = f.side(main.as === 'bow' ? 'back' : 'front');
  const worn = w.worn === 'hand' || !main.sheath ? undefined : w.worn ?? (main.as === 'sword' || main.as === 'dagger' ? 'belt' : undefined);
  const arms: Arms = { all: [], kind: main.as };
  const own = hangs(f, main, hand);
  if (own) {
    arms.main = new Tool(f, own.weapon, { hand, worn: own.place === 'back' ? 'back' : 'belt', place: own, drawn: o.drawn || w.worn === 'hand', colors: { color: w.color ?? own.entry.color, accent: w.accent ?? own.entry.accent } });
    f.actor.wears().lend(own.index, arms.main, -Infinity);
  } else arms.main = new Tool(f, main, { hand, worn, drawn: o.drawn || !worn, colors: { color: w.color, accent: w.accent } });
  arms.all.push(arms.main);
  for (const fn of whenArmed) fn(arms.main);
  if (w.off) { arms.off = new Tool(f, w.off, { hand: free, off: true, drawn: true, colors: w.offColors }); arms.all.push(arms.off); }
  f.gear.arms = arms;
  if (MADE.get(f.stance)?.includes(main.as)) f.gear.ready = f.stance;
  f.stance = stanceWith(f, f.start);
  return arms;
}
