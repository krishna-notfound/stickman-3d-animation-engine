/** Make your own character from the built-in parts, and show it off in a turn. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, character, FACE, Figure } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const PIRATE = character({
  build: 'tall',
  hair: { style: 'curly', color: '#2b2226' },
  hat: { style: 'headband', color: '#c9342f' },
  outfit: { style: 'stripes', color: '#f1ece2', accent: '#2c4a86' },
  eyepatch: true,
  beard: '#2b2226',
});
const DOCTOR = character({
  hair: { style: 'bun', color: '#7c3f22' },
  outfit: { style: 'labcoat', color: '#f4f6fa', accent: '#3fa08f' },
  glasses: true,
});

export const OwnCharacter: React.FC = () => {
  const f = useCurrentFrame();
  const { pirate, doctor } = usePlay(() => {
    const pirate = actor({ look: PIRATE, at: [-0.5, 0], facing: FACE.cameraRight, seed: 1 });
    const doctor = actor({ look: DOCTOR, at: [0.5, 0], facing: FACE.cameraLeft, seed: 2 });
    pirate.face('smug', 6).handsOnHips(4);
    doctor.lookAt(pirate, 8).face('curious', 14).think(16, 60);
    doctor.face('laugh', 66).laugh(66, 40);
    pirate.lookAt(doctor, 72).face('sad', 78);
    return { pirate, doctor };
  });
  return (
    <Stage shots={[{ f: 0, pos: [-1.6, 1.3, 4.6], look: [0, 0.95, 0] }, { f: 119, pos: [1.5, 1.35, 4.4], look: [0, 0.95, 0] }]} wall="#bfe3df" floor="#8cc5bd">
      <Figure actor={pirate} frame={f} style="3d" />
      <Figure actor={doctor} frame={f} style="3d" />
    </Stage>
  );
};
