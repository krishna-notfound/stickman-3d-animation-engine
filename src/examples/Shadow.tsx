/** Shadow: hidden attacks at night. One guard is laid down without a sound; the other one turns round too late, and notices it a second after everybody else. See it with: npm run look -- Shadow */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, fight, Figure, FigureSettings, role } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { ninja, first, second, cut } = usePlay(() => {
    const ninja = role('ninja', { at: [-0.7, 0], facing: FACE.left, seed: 2 });
    const first = role('officer', { at: [-3.9, 0], facing: FACE.left, seed: 5 });      // looks the other way
    const second = role('thief', { at: [1.8, 0], facing: FACE.right, seed: 8 });
    // `unaware`: he stands as he stood until a hand is there.
    const one = fight(ninja, first, { from: 6, unaware: 'b', stances: ['ninjutsu', 'calm'], beats: ['a sneaks up', 'a silent takedown', 'a stands in the shadow 0.6'] });
    const turned = second.turnTo(FACE.left, one.end - 22);                             // it is too quiet
    second.face('shock', turned - 4, 1);
    const two = fight(ninja, second, { from: Math.max(one.end + 2, turned + 2), stances: ['ninjutsu', 'street'], beats: ['a passing blow > b falls late', 'a waits'] });
    ninja.vanishes(two.end + 5, { color: '#c9cfe6' });
    return { ninja, first, second, cut: two.beats[0].frame - 4 };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [-1.5, 1.4, 8.2], look: [-1.8, 0.85, 0] }, { f: cut, pos: [-1.5, 1.4, 7], look: [-2, 0.85, 0] }, { f: cut + 14, pos: [0.4, 1.35, 8.4], look: [0.3, 0.85, 0] }]} fov={34} span={7} wall="#5b6791" floor="#7480a8">
        {[ninja, first, second].map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Shadow', width: 1280, height: 720, frames: 400, component: Play };
