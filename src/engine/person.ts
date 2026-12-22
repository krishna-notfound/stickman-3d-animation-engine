/**
 * Base types to build your own on. Each is an ordinary class: it lists its look and personality,
 * and children list only what is different.
 */
import './parts.ts';
import { Actor, defineWalk } from './actor.ts';
import type { DesignChanges } from './design.ts';

/** A plain human. Start here for most characters. */
export class Person extends Actor {
  static design: DesignChanges = { outfit: { style: 'plain', color: '#6d7a92' }, hair: { style: 'short', color: '#3a2620' } };

  /** Notice someone, smile and wave. Returns the end frame. */
  greet(other: Actor, t: number): number {
    const at = this.react(t);
    this.lookAt(other, at).face('smile', at + 4).wave(at + 6, 2);
    return at + 42;
  }
}

/** Fur in one or two colours: skin, ears, snout, tail and limbs that match. */
export const fur = (color: string, light = '#fff3df', dark = '#2b2226'): DesignChanges => ({
  skin: color,
  parts: [{ style: 'ears', color, accent: light }, { style: 'snout', color: light, accent: dark }, { style: 'tail', on: 'body', color, accent: light }],
  art: { arms: color, legs: color, hands: light, feet: dark },
});

/** An animal that walks on two legs. Set the fur with `static design = fur('#c98b3c')`. */
export class Animal extends Actor {
  static design: DesignChanges = {
    ...fur('#c98b3c'),
    hair: null,
    outfit: { style: 'plain', color: '#4f7fb8' },
    build: { hip: 0.5, leg: 0.265, torso: 0.44, shoulder: 0.36, arm: 0.24, waist: 0.17, headWide: 1.08, headTall: 0.94 },
    face: { eyesUp: 0.1, mouthUp: -0.14, brows: false },
    art: { arms: '#c98b3c', legs: '#c98b3c', hands: '#fff3df', feet: '#2b2226', limb: 1.35, footSize: 1.3 },
  };
  energy = 1.15;

  /** Lean in and smell something. Returns the end frame. */
  sniff(at: [number, number, number], t: number): number {
    this.lookAt(at, t).pulse('lean', t, 0.3, 9, 22, 10).pulse('headPitch', t, 0.12, 9, 22, 10);
    for (let i = 0; i < 4; i++) this.pulse('headPop', t + 10 + i * 5, 0.035, 2, 0, 3);
    this.note('sniff', t, t + 41);
    return t + 41;
  }
  /** Shake from head to foot, like a wet dog. Returns the end frame. */
  shakeOff(t: number): number {
    for (let i = 0; i < 6; i++) this.pulse('headRoll', t + i * 4, i % 2 ? 0.3 : -0.3, 2, 0, 3).pulse('twist', t + i * 4 + 2, i % 2 ? 0.25 : -0.25, 2, 0, 3);
    this.face('laugh', t, 0).pulse('crouch', t, 0.05, 4, 16, 6);
    this.note('shakeOff', t, t + 28);
    return t + 28;
  }
  habit(t: number, n: number, pick: number): number {
    // Animals tilt their heads at things.
    if (pick > 0.5) return super.habit(t, n, pick);
    this.pulse('headRoll', t, n % 2 ? 0.28 : -0.28, 6, 20, 7).pulse('gazeY', t, -0.4, 3, 22, 6);
    return t + 34;
  }
}

defineWalk('machine', { step: 0.42, frames: 12, lift: 0.13, lean: 0, arms: 0.7, width: 0.09, nod: 0.05 });
/** A boxy robot with a screen for a face. */
export class Robot extends Actor {
  static design: DesignChanges = {
    skin: '#cfd6e4',
    hair: null,
    outfit: { style: 'plain', color: '#e8843c' },
    parts: [{ style: 'aerial', color: '#8b93a8', accent: '#ff5d5d' }],
    build: { hip: 0.6, leg: 0.31, torso: 0.46, waist: 0.17, chest: 0.18, depth: 0.12, shoulder: 0.38, arm: 0.27, head: 0.25, headSquare: 0.75, headWide: 1.12, headTall: 0.9, bodySquare: 0.75 },
    face: { eyes: 'led', mouth: 'wave', brows: false },
    art: { arms: '#8b93a8', legs: '#8b93a8', hands: '#5b647a', feet: '#5b647a', handSize: 1.4, footSize: 1.5, limb: 1.1 },
  };
  walkStyle = 'machine';
  speech = { nods: false, speed: 1.3 };
  energy = 0.7;

  /** Slump and go dark. Returns the end frame. */
  powerDown(t: number): number {
    this.face('asleep', t + 6, 0).move('headPitch', t, t + 18, 0.6, 'fall').move('lean', t + 4, t + 22, 0.28, 'fall').move('crouch', t + 4, t + 22, 0.07);
    this.note('powerDown', t, t + 22);
    return t + 22;
  }
  /** Wake up in small jerks. Returns the end frame. */
  powerUp(t: number): number {
    for (let i = 1; i <= 3; i++) this.move('headPitch', t + i * 6 - 3, t + i * 6, 0.6 - 0.2 * i, 'out').move('lean', t + i * 6 - 2, t + i * 6 + 1, 0.28 - (0.28 / 3) * i, 'out');
    this.move('crouch', t + 4, t + 18, 0).face('shock', t + 18, 0.6).face(this.trait('restFace'), t + 28, 0);
    this.note('powerUp', t, t + 28);
    return t + 28;
  }
}
