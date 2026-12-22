/**
 * Traits: abilities that do not belong to one family. A dog, a robot and a person can all fly,
 * so flying is not a parent class; it is added to any of them: `class Hero extends canFly(Person) {}`.
 *
 * To write your own, copy this shape: an interface for the new actions, and a function that extends the class it is given.
 */
import './parts.ts';
import type { Actor, Side } from './actor.ts';
import type { ActorClass, DesignChanges } from './design.ts';

export interface Flies {
  /** Take off, hover, and land at `until`. Returns the landing frame. */
  fly: (t: number, until: number, o?: { height?: number }) => number;
}
/** Adds wings and `fly()`. */
export function canFly<T extends ActorClass>(Base: T, wings: { color?: string; accent?: string; span?: number } = {}): T & ActorClass<InstanceType<T> & Flies> {
  const Trait = class extends (Base as ActorClass) implements Flies {
    static design: DesignChanges = { parts: (['wing left', 'wing right'] as const).map((style) => ({ style, on: 'body' as const, color: '#ffffff', accent: '#dfe8f7', ...wings })) };
    fly(t: number, until: number, o: { height?: number } = {}): number {
      const h = o.height ?? 0.55;
      this.pulse('crouch', t, 0.14, 7, 1, 4).pulse('lift', t + 8, h, 16, until - t - 40, 16).pulse('lean', t + 8, 0.12, 12, until - t - 40, 14);
      for (let f = t + 24; f < until - 26; f += 22) this.pulse('lift', f, 0.06, 11, 0, 11);
      this.pulse('outL', t + 6, 0.5, 10, until - t - 30, 14).pulse('outR', t + 6, 0.5, 10, until - t - 30, 14);
      this.pulse('crouch', until - 1, 0.12, 3, 1, 9);
      this.note('fly', t, until);
      return until + 12;
    }
  };
  Object.defineProperty(Trait, 'name', { value: `canFly(${Base.name})` });
  return Trait as unknown as T & ActorClass<InstanceType<T> & Flies>;
}

export interface HasBag {
  /** Reach back into the bag and bring a hand out in front. `out` is the frame when the hand comes out: show the object from then on. */
  takeOut: (t: number, side?: Side) => { out: number; end: number; side: Side };
}
/** Adds a backpack and `takeOut()`. */
export function carriesBag<T extends ActorClass>(Base: T, bag: { color?: string; accent?: string } = {}): T & ActorClass<InstanceType<T> & HasBag> {
  const Trait = class extends (Base as ActorClass) implements HasBag {
    static design: DesignChanges = { parts: [{ style: 'backpack', on: 'body', color: '#4f8a4a', accent: '#e8c46a', ...bag }] };
    takeOut(t: number, side: Side = 'R') {
      const k = side === 'R' ? 1 : -1;
      this.hand(side, t, { right: 0.26 * k, up: 0.44, forward: -0.16 }, { frames: 9 });
      this.hand(side, t + 18, { right: 0.16 * k, up: 0.42, forward: 0.34 }, { frames: 11, ease: 'back', arc: 0.06 });
      this.pulse('twist', t, -0.3 * k, 9, 9, 8).pulse('headYaw', t, -0.3 * k, 8, 9, 8).pulse('headPitch', t + 3, 0.15, 7, 8, 8);
      this.note('takeOut', t, t + 30);
      return { out: t + 18, end: t + 30, side };
    }
  };
  Object.defineProperty(Trait, 'name', { value: `carriesBag(${Base.name})` });
  return Trait as unknown as T & ActorClass<InstanceType<T> & HasBag>;
}
export type { Actor };
