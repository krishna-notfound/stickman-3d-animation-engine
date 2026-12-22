/**
 * Three ways to get a character: take a ready one, change one, or make one from scratch
 * with a piece of clothing that did not exist before.
 */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, character, defineWearable, FACE, Figure, FigureSettings, role, ROLES } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

// A new wearable. One description gives the 2D and the 3D version, on any body.
defineWearable('postman jacket', {
  slot: 'over',
  color: '#2f5fa8',
  accent: '#ffd23f',
  make: (t) => {
    t.fill(t.color)                                                   // colour the body
      .line([[0, 0], [0, 0.95]])                                      // front seam
      .band(0.3, 0.36, t.accent)                                      // reflective stripe
      .buttons(t.accent, { az: 0.09, from: 0.45, to: 0.85, count: 3 })
      .pocket(-0.62, 0.64, { flap: true })
      .text('POST', { az: Math.PI, h: 0.6, size: 0.11 })              // on the back
      .collar(t.tone(t.color, 0.15))
      .sleeves(t.color, { length: 0.92, wide: 1.2 });
  },
});

// From scratch: one strong hat, one main colour, one job clue.
const POSTMAN = character({
  build: 'thin',
  hair: { style: 'curly', color: '#7c4526' },
  wear: [
    { style: 'postman jacket' },
    { style: 'police', color: '#2f5fa8', accent: '#1c3a6b' },
    { style: 'shorts', color: '#3b4152' },
    { style: 'school bag', color: '#8a5a34', accent: '#c98b3c' },
    { style: 'boots', color: '#3a2a20' },
  ],
  moustache: '#7c4526',
});

// A ready character with two things changed. The rest of the outfit stays.
const WINTER_WIZARD = ROLES.wizard.extend({ wear: [{ style: 'robe', color: '#8c2f4f' }, { style: 'wizard hat', color: '#8c2f4f' }, { style: 'scarf', color: '#f2c33d' }] });

export const OwnCharacter: React.FC = () => {
  const f = useCurrentFrame();
  const people = usePlay(() => {
    const ready = role('detective', { at: [-1, 0], facing: FACE.cameraRight, seed: 1 });
    const postman = actor({ look: POSTMAN, at: [0, 0.1], facing: 0, seed: 2, restFace: 'smile' });
    const wizard = actor({ look: WINTER_WIZARD, at: [1, 0], facing: FACE.cameraLeft, seed: 3 });
    ready.think(6, 70);
    postman.wave(10, 3).turnTo(Math.PI, 52);
    postman.turnTo(0, 86);
    wizard.lookAt(postman, 20).nod(40).face('shock', 62).face('smile', 92);
    return [ready, postman, wizard];
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [-0.9, 1.3, 5.6], look: [0, 0.95, 0] }, { f: 119, pos: [0.9, 1.3, 5.4], look: [0, 0.95, 0] }]} wall="#bfe3df" floor="#8cc5bd">
        {people.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'OwnCharacter', width: 960, height: 960, frames: 120, component: OwnCharacter };
