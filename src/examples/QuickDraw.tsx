/** QuickDraw: three shots into a board, one through a hat, and the thief gives up. Everybody reacts, nobody is hurt. See it with: npm run look -- QuickDraw */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, FACE, Figure, FigureSettings, role, ROLES, scare, shot, Shots, Struck, target } from '../engine';
import type { CameraKey } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

/** The revolver hangs in its holster until he needs it. */
const SHERIFF = ROLES.cowboy.extend({ carry: [{ weapon: 'revolver' }] });

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { people, board, fire, shots } = usePlay(() => {
    const sheriff = actor({ look: SHERIFF, at: [-2.1, 0.2], facing: FACE.right, seed: 1 });
    const thief = role('thief', { at: [2.6, 0.2], facing: FACE.left, seed: 2 });
    const seller = role('shopkeeper', { at: [2.6, -1.3], facing: FACE.cameraLeft, seed: 3 });

    const near = thief.walkTo([1.3, 0.2], 0);
    sheriff.lookAt(thief, 8).face('angry', 14);

    // What can be hit: what it is made of, how large it is, and where its foot stands.
    const board = target({ stuff: 'wood', box: [0.9, 1.5, 0.05], on: [0.45, 0, -0.9], turn: -0.6 });
    const first = shot({ from: sheriff, to: board, at: near + 20, times: 3, every: 13, spread: 0.3 });   // takes the gun he wears
    thief.startle(first.hit + 5);
    const second = shot({ from: sheriff, to: thief, at: first.last + 50, part: 'hat' });
    scare({ seller }, first);                                                                           // everybody else ducks or looks

    // From `end` on, the one who was hit is free again; the face goes back to rest 6 frames later.
    thief.face('worried', second.end + 8).turnTo(FACE.cameraLeft, second.end);
    for (const side of ['L', 'R'] as const) thief.hand(side, second.end, { right: side === 'R' ? 0.34 : -0.34, up: 0.95, forward: 0.12 }, { frames: 9 });
    sheriff.sheathes(second.last + 30);
    sheriff.face('smug', second.last + 44);

    // One wide picture, then the holes from near: a hole is as wide as a finger.
    const wide = { pos: [0.65, 1.35, 7.2], look: [0.65, 0.95, 0] } satisfies Pick<CameraKey, 'pos' | 'look'>;
    const shots: CameraKey[] = [{ f: 0, ...wide }, { f: first.last - 12, pos: [-0.45, 1.1, 0.9], look: [0.4, 0.78, -0.9], cut: true }, { f: first.last + 24, ...wide, cut: true }];
    return { people: { sheriff, thief, seller }, board, fire: [first, second], shots };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={shots} fov={30} span={5}>
        {Object.values(people).map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <Struck of={board} frame={f} />
        <Shots of={fire} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'QuickDraw', width: 1280, height: 720, frames: 270, component: Play };
