/** Families between `Quadruped` and the single kinds: what hoofed animals and animals with paws do differently. */
import { Quadruped } from './quadruped.ts';

/** Horses, cattle, goats, deer, camels: they walk on their nails, kick, and lie down knees first. */
export class Hoofed extends Quadruped {}

/** Dogs, cats, tigers: they sit, scratch, stalk and spring. */
export class Pawed extends Quadruped {
  gaits: Quadruped['gaits'] = { walk: 'walk', trot: 'trot', canter: 'canter', run: 'sprint' };

  /** Sit down on the hindquarters. Returns when it sits, and when it stands again. */
  sit(t: number, o: { until?: number } = {}): { down: number; end: number } {
    const b = this.look.build;
    const until = o.until ?? Infinity;
    const at = t <= 0 ? -1000 : t;
    const stay = Number.isFinite(until) ? until - at - 14 : 1e6;
    this.pulse('hind', at, b.hip * 0.7, 14, stay, 12).pulse('anchor', at, 0.5, 8, stay + 6, 12).pulse('neck', at, 0.35, 14, stay, 12).pulse('front', at, -0.03 * b.withers, 14, stay, 12);
    for (const leg of ['LH', 'RH'] as const) this.foot(leg, at + 2, [b.track[0] * 1.9, 0.001, b.hip * 0.42], { in: 11, until, out: 10 });
    this.note('sit', t, t <= 0 ? t + 1 : t + 14);
    return { down: t <= 0 ? t : t + 14, end: Number.isFinite(until) ? until + 12 : t + 14 };
  }
  /** Creep toward a place, low to the ground. */
  stalkTo(to: [number, number], t: number): number {
    return this.go(to, t, { gait: 'stalk' });
  }
  /** Scratch behind the ear with a hind foot, sitting. */
  scratch(t: number, until = t + 60): number {
    const b = this.look.build;
    const s = this.sit(t, { until });
    this.foot('RH', s.down, (f) => [b.track[0] * 1.6 + 0.02, 0.62 * b.withers + 0.05 * Math.sin(f * 1.9), 0.62 * b.length + 0.03 * Math.sin(f * 1.9 + 1)], { in: 8, until: until - 8, out: 8, pitch: -0.5 });
    this.pulse('side', t + 8, -0.55, 8, until - t - 24, 8).pulse('tilt', t + 8, -0.5, 8, until - t - 24, 8);
    this.note('scratch', t, until);
    return s.end;
  }
  /** Wag the tail. */
  wag(t: number, until: number, wide = 0.7): this {
    return this.pulse('wag', t, wide, 6, until - t - 14, 8).pulse('tail', t, 0.35, 6, until - t - 14, 8);
  }
  /** Bark, once or several times. */
  bark(t: number, times = 2): number {
    for (let i = 0; i < times; i++) {
      const f = t + i * 11;
      this.sounds.push({ frame: f + 2, kind: this.voice, until: f + 7 });
      this.pulse('jaw', f, 0.55, 2, 2, 4).pulse('neck', f, 0.14, 2, 1, 6).pulse('face', f, -0.25, 2, 1, 6).pulse('front', f, -0.025, 2, 0, 5);
    }
    this.note(this.voice, t, t + times * 11);
    return t + times * 11;
  }
  /** Roar with the whole body. */
  roar(t: number, frames = 44): number {
    this.pulse('front', t, 0.03, 8, 0, 8).pulse('ears', t + 4, 0.8, 6, frames - 16, 10);
    return this.call(t, { kind: 'roar', frames, loud: 1.9 });
  }
}
