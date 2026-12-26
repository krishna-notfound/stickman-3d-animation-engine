/**
 * Taking the weapon out of somebody's hand. A way is written once with `defineTake` and is then an answer to a blow
 * (`'b overhead cut > a takes the sword'`), an attack on the weapon hand, or both. Who dares it and whether it works is decided
 * elsewhere, by level: `takesFor` only says what is possible now, for whom, with which weapon, and how long it lasts.
 */
import { answerOf, defineAnswer, defineMove, moveOf, type Hit, type Move, type Performed } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { flatDist } from '../space.ts';
import { inHand, shieldOf } from './arm.ts';
import type { Tool } from './tool.ts';
import type { Weapon } from './weapons.ts';

export interface TakeDef {
  words?: string[];
  /** Weapons it can be done with. */
  weapon: (w: Weapon) => boolean;
  /** Blows it answers. Without it, it is only an attack. */
  against?: (m: Move) => boolean;
  /** As an attack: metres between the two on the contact, and frames before it. Without it, it is only an answer. */
  attack?: { distance: number; wind: number };
  /** Place on the ladder from which somebody can do it, 0 to 1. */
  needs: number;
  /** Frames the taker needs after he has seen the blow. */
  time: number;
  /** Frames from the contact until the weapon is his, and until both are free again. */
  holds: number; free: number;
  /** It also works against other blows than its own: taken when another way does not fit the two bodies. */
  general?: boolean;
  /** Whether these two bodies can do it: nobody tall goes under the arm of a child. */
  fits?: (taker: Fighter, owner: Fighter) => boolean;
  /** The free hands it needs: 1, or 2. */
  hands: 1 | 2;
  /** Both bodies and the weapon, from `hit.frame` on. `tool` belongs to `owner` until it is passed on. */
  perform: (taker: Fighter, owner: Fighter, tool: Tool, hit: Hit, size: number) => Performed;
}
export interface Take extends TakeDef { name: string }
/** Something that is possible now. Play it with `ring.strike(owner, blow, { answer: way.name })`, or as an attack with `ring.strike(taker, moveOf(way.name))`. */
export interface Chance { way: Take; tool: Tool; as: 'answer' | 'attack'; needs: number; time: number; holds: number; free: number }

const takes = new Map<string, Take>();
export const takeNames = (): string[] => [...takes.keys()];
export const takeOf = (name: string): Take | undefined => takes.get(name);
const freeHands = (f: Fighter, t: number): number => 2 - (inHand(f, t) ? 1 : 0) - (shieldOf(f, t) ? 1 : 0);

export function defineTake(name: string, def: TakeDef): string {
  const way: Take = { ...def, name };
  takes.set(name, way);
  const play = (taker: Fighter, owner: Fighter, hit: Hit, size: number): Performed => {
    const tool = inHand(owner, hit.frame);
    if (!tool || !def.weapon(tool.weapon)) throw new Error(`"${name}" at frame ${Math.round(hit.frame)}: ${owner.name} has ${tool ? `a ${tool.weapon.name}, and it does not work with that` : 'nothing in the hand'}.`);
    if (def.fits?.(taker, owner) === false) {
      // Another way that suits these two bodies, or out of the way of the blow.
      const other = [...takes.values()].find((w) => w !== way && w.weapon(tool.weapon) && w.hands <= freeHands(taker, hit.frame) && w.general && (w.fits?.(taker, owner) ?? true));
      return other ? other.perform(taker, owner, tool, hit, size) : answerOf('sidestep').perform(taker, owner, hit, moveOf('jab'), size);
    }
    return def.perform(taker, owner, tool, hit, size);
  };
  // `against` is not handed on to the answer: a take happens only when somebody asks for it.
  if (def.against) defineAnswer(name, { avoids: true, kind: 'block', words: def.words, needs: def.needs, time: def.time, perform: (b, a, hit, _m, size = 1) => play(b, a, hit, size) });
  if (def.attack) defineMove(name, {
    styles: ['takes'], words: def.words, often: 0, asWritten: true, needs: def.needs, holds: true, distance: def.attack.distance, frames: { wind: def.attack.wind, recover: def.free }, zone: 'weapon', kind: 'throw', direction: [0, 0, 1], power: 0.5, answers: { hit: ['stagger'], avoid: [] },
    perform: (a, b, _t, c) => play(a, b, { frame: c.hit, at: c.at, dir: c.dir, power: c.power, kind: 'block', by: a.name, on: b.name }, 1),
  });
  return name;
}
/** What `taker` could do on frame `t` to get the weapon of `owner`: against this blow, or without one as an attack. Empty when there is nothing. */
export function takesFor(taker: Fighter, owner: Fighter, t: number, blow?: Move): Chance[] {
  const tool = inHand(owner, t);
  // A blow that leads both bodies itself, such as locking blades, leaves no room for an answer.
  if (!tool || taker.down || owner.down || blow?.holds) return [];
  const free = freeHands(taker, t);
  const D = flatDist(taker.rootAt(t), owner.rootAt(t));
  return [...takes.values()].filter((w) => w.weapon(tool.weapon) && w.hands <= free && (w.fits?.(taker, owner) ?? true) && (blow ? !!w.against?.(blow) : !!w.attack && D < w.attack.distance + 1.6))
    .map((way) => ({ way, tool, as: blow ? 'answer' as const : 'attack' as const, needs: way.needs, time: way.time, holds: way.holds, free: way.free }));
}
