/** Ninja: stars into a post, a guard draws his sword, and there is nobody left but smoke. What people wear as weapons stands in the design: `carry`. See it with: npm run look -- Ninja */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, FACE, Figure, FigureSettings, role, ROLES } from '../engine';
import { Cyl } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

/** A ready person with two swords at the hip. Scabbards, straps and swords are drawn with the figure. */
const GUARD = ROLES.warrior.extend({ carry: [{ weapon: 'katana' }, { weapon: 'wakizashi' }] });

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { ninja, guard } = usePlay(() => {
    const ninja = role('ninja', { at: [-3.4, 0.3], facing: FACE.right, seed: 1 });        // a sword on the back, stars in the pouch
    const guard = actor({ look: GUARD, at: [4.6, 0.3], facing: FACE.left, seed: 2 });

    const there = ninja.walkTo([-1.2, 0.3], 0, { style: 'ninja run' });
    const stars = ninja.throwsStars([0.36, 1.12, -0.5], there + 8, { count: 3 });          // they stick where they are aimed
    const heard = stars[2].hit;

    const near = guard.walkTo([1.7, 0.3], heard - 34, { style: 'run' });
    guard.face('alarmed', heard - 30).lookAt(ninja, near - 14);
    const cut = guard.draws(near + 6, { hold: 'ready' });                                  // out of the scabbard, along its line
    guard.face('angry', cut.grab);

    ninja.lookAt(guard, near - 6);
    ninja.turnTo(FACE.cameraRight, near + 4);
    const gone = ninja.vanishes(cut.end + 14);

    guard.face('shock', gone + 10).lookAt([-3, 1, 1], gone + 24).lookAt([3, 1.2, 1.5], gone + 40);
    guard.wields(gone + 34, 'low');
    const back = guard.sheathes(gone + 54);                                                // the same way back in
    guard.face('worried', back.in).lookAt([0, 1.2, 5], back.in);
    guard.shrug(back.end + 2);
    return { ninja, guard };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [0, 1.35, 7.6], look: [0, 0.9, 0] }, { f: 110, pos: [0.2, 1.3, 6.4], look: [0.15, 0.92, 0] }]} fov={30} span={5} wall="#c9d3e6" floor="#9fb0c9">
        <Cyl r={0.1} h={1.5} at={[0.45, 0.75, -0.5]} color="#a9754a" />
        <Cyl r={0.13} h={0.09} at={[0.45, 1.52, -0.5]} color="#7d5232" />
        <Figure actor={ninja} frame={f} />
        <Figure actor={guard} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Ninja', width: 1280, height: 720, frames: 260, component: Play };
