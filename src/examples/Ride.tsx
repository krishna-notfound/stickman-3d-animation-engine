/** Somebody gets on a horse, rides off, breaks into a gallop and waves. A dog runs along, and cows graze behind. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { animal, FACE, Figure, FigureSettings, herd, horse, role, type Dog, type FigureStyle } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

export const Ride: React.FC<{ style?: FigureStyle }> = ({ style = '3d' }) => {
  const f = useCurrentFrame();
  const all = usePlay(() => {
    const h = horse({ coat: 'chestnut', at: [-3, 0], facing: FACE.right, wear: ['saddle', 'bridle'] });
    const hero = role('cowboy', { at: [-1.6, 1.3], facing: FACE.left });
    // Getting on takes its time, so ask when it is done, and let the horse go then.
    const r = hero.ride(h, 6);
    const away = h.walkTo([-1.2, 0], r.seated + 6);
    const quick = h.trotTo([2, 0.2], away);
    h.gallopTo([12, 0.6], quick);
    hero.face('happy', r.seated + 4).wave(quick + 6, 3);
    const dog = animal('dog', { at: [-4.4, 0.9], facing: FACE.right }) as Dog;
    dog.sit(0, { until: r.seated }).end;
    dog.wag(10, r.seated).lookAt(hero, 8);
    dog.follow(h, r.seated + 16, quick + 60, { gap: 1.9, side: -0.9 });
    return [h, hero, dog, ...herd('cow', 5, { at: [1, -5], wide: 9, seed: 3 })];
  });
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [-2.4, 1.6, 8.5], look: [-2.4, 1, 0] }, { f: 100, pos: [-1.8, 1.6, 8.5], look: [-1.8, 1, 0] }, { f: 230, pos: [3, 1.5, 9], look: [3, 1, 0] }]} span={8} floor="#c3c98a" wall="#bfe0ee">
        {all.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};
export const demo = { id: 'Ride', width: 1280, height: 720, frames: 240, component: Ride };
