/**
 * A family of characters. Guard is the base. Rookie and Captain are kinds of Guard, and Chief is a kind of Captain.
 * Each class says only what is different; everything else comes from its parent.
 */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { canFly, FACE, Figure, FigureSettings, Person, type DesignChanges } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

class Guard extends Person {
  static design: DesignChanges = {
    hat: { style: 'police', color: '#33405f', accent: '#1b2236' },
    outfit: { style: 'uniform', color: '#6f8fb8', accent: '#f2c33d' },
    wear: [{ style: 'trousers', color: '#33405f' }],
  };
  /** A new action. Every kind of guard can do it. */
  salute(t: number): number {
    this.hand('R', t, (f) => this.bodyPoint(f, 0.2, 0.79, 0.2), { frames: 6, ease: 'back', until: t + 30 });
    this.pulse('squash', t, 0.04, 5, 22, 6).note('salute', t, t + 30);
    return t + 38;
  }
}

class Rookie extends Guard {
  static design: DesignChanges = { build: 'short', hair: { style: 'curly', color: '#c9662b' }, blush: true };
  restFace = 'worried';
  energy = 1.5;
  walkStyle = 'run';
  /** Same action, done badly: too fast, and it knocks him off balance. */
  salute(t: number): number {
    const end = super.salute(t);
    this.pulse('sway', t + 4, 0.22, 5, 4, 10).pulse('sway', t + 18, -0.12, 6, 2, 8);
    return end;
  }
}

class Captain extends Guard {
  static design: DesignChanges = { build: 'boss', hat: { color: '#7a1f2b' }, moustache: '#33272a' }; // the hat keeps its shape
  restFace = 'bored';
  walkStyle = 'strut';
  energy = 0.6;
}

// A trait: flying is not something guards are born with, so it is added from outside.
class Chief extends canFly(Captain, { color: '#fff3df', accent: '#f2c33d' }) {
  static design: DesignChanges = { hat: { color: '#f4f0e6', accent: '#7a1f2b' }, moustache: '#d5d8e0', outfit: { color: '#7a1f2b' } };
  restFace = 'smug';
}

export const Family: React.FC = () => {
  const f = useCurrentFrame();
  const all = usePlay(() => {
    const guard = new Guard({ at: [-1.45, 0], facing: FACE.cameraRight, seed: 1 });
    const captain = new Captain({ at: [-0.55, -0.1], facing: FACE.cameraRight, seed: 3 });
    const rookie = new Rookie({ at: [-2.9, 0.35], facing: FACE.right, seed: 2 });
    const chief = new Chief({ at: [1.15, 0], facing: FACE.cameraLeft, seed: 4 });
    const here = rookie.walkTo([0.2, 0.35], 0);
    rookie.turnTo(FACE.right * 0.6, here + 1);
    guard.lookAt(rookie, 8);
    captain.lookAt(rookie, 12);
    const go = here + 14;
    captain.lookAt(chief, go - 6).salute(go);
    guard.lookAt(chief, go - 3).salute(go + 4);
    rookie.lookAt(chief, go).salute(go + 9);
    chief.salute(go + 46);
    chief.fly(go + 78, go + 150);
    for (const [a, late] of [[guard, 4], [captain, 9], [rookie, 1]] as const) a.lookAt(chief, go + 88 + late).face('shock', go + 92 + late);
    return { guard, captain, rookie, chief };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [-0.3, 1.35, 6.4], look: [-0.2, 0.95, 0] }, { f: 90, pos: [0.3, 1.35, 5.9], look: [0, 1.05, 0] }]} wall="#cfe0f2" floor="#a9bcd6">
        {Object.values(all).map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Family', width: 1280, height: 960, frames: 170, component: Family };
