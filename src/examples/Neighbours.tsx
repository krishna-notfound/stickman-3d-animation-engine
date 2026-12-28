/** People who know of each other: a girl goes round whoever stands there, a cake changes hands over a counter, a cat with a fish runs into somebody. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, animal, character, FACE, Figure, FigureSettings, Handed, InMouth, ROLES, together } from '../engine';
import { Ball, Box, Cyl } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

const COUNTER = { name: 'the counter', at: [0.85, 0.4, -0.15], size: [0.46, 0.8, 1.1] };
const BAKER = character({ build: 'fat', hair: { style: 'bald', color: '#4a2c1d', fringe: true }, moustache: '#4a2c1d', outfit: { style: 'apron', color: '#c8452f', sleeves: '#f1ece2' } });
const GIRL = ROLES.student.extend({ hair: { style: 'pigtails', color: '#2b2226', tie: '#d8324a' } });

export const Neighbours: React.FC = () => {
  const f = useCurrentFrame();
  const { baker, girl, woman, cat, cake } = usePlay(() => together(() => {
    const baker = actor({ look: BAKER, at: [1.47, 0], facing: FACE.left, seed: 1 });
    const girl = actor({ look: GIRL, at: [-3, 0], facing: FACE.right, seed: 2 });
    const woman = actor({ look: ROLES.manager, at: [-1.1, 0.05], facing: FACE.cameraLeft, seed: 3 });
    const cat = animal('cat', { at: [-4.6, 0.6], facing: FACE.right, seed: 4 });
    baker.carry(-20, { width: 0.36 }).face('smile', -5, 0);
    // Straight through the woman, as it is written here: she goes round her by herself.
    const there = girl.walkTo([0.33, 0], 0);
    // The counter between them is known: nobody bends into it.
    const cake = baker.give(girl, there + 6, { width: 0.36 });
    girl.face('happy', cake.take + 6);
    // The touch is on its frame, and she feels it.
    cat.bite(0);
    const hit = cat.bumps(woman, cake.take + 24, { on: [4, 1.1] });
    woman.face('angry', hit.calm + 4);
    return { baker, girl, woman, cat, cake };
  }, { solids: [COUNTER], frames: 230 }));
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [-0.2, 1.5, 6.8], look: [-0.2, 0.8, 0] }, { f: 80, pos: [0.1, 1.45, 5.6], look: [0.05, 0.78, 0] }]} wall="#f3d9b8" floor="#dcae86">
        {[baker, girl, woman, cat].map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <Box size={[0.46, 0.8, 1.1]} at={[0.85, 0.4, -0.15]} color="#8a5a34" />
        <Handed from={baker} to={girl} frame={f} give={cake}>
          <Cyl r={0.18} h={0.02} color="#e8e4da" />
          <Cyl r={0.13} h={0.12} at={[0, 0.07, 0]} color="#f2b8c6" />
          <Ball r={0.03} at={[0, 0.15, 0]} color="#c8202f" />
        </Handed>
        <InMouth animal={cat} frame={f}>
          <Box size={[0.24, 0.045, 0.03]} ink={0.006} color="#9cc4de" />
        </InMouth>
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Neighbours', width: 1280, height: 960, frames: 230, component: Neighbours };
