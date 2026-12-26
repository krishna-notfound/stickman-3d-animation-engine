/** One event, three answers: they stroll in, something falls behind them, and everybody reacts in a way of their own. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, FACE, Figure, FigureSettings, ownRhythm, reactTo, ROLES } from '../engine';
import { Box } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

const FALLS = 70;
export const Startled: React.FC = () => {
  const f = useCurrentFrame();
  const { all } = usePlay(() => {
    const elder = actor({ look: ROLES.elder, at: [-2.2, 0.1], facing: FACE.right, seed: 1 });
    const child = actor({ look: ROLES.child, at: [-1.5, 0.45], facing: FACE.right, seed: 2 });
    const woman = actor({ look: ROLES.manager, at: [2.2, -0.1], facing: FACE.left, seed: 3 });
    const all = { elder, child, woman };
    // Each in a rhythm of their own, so that nobody walks in step.
    for (const [name, a, to] of [['elder', elder, [-0.95, 0]], ['child', child, [-0.4, 0.35]], ['woman', woman, [0.9, -0.1]]] as const) { const r = ownRhythm(a, name); const end = a.walkTo([to[0], to[1]], r.late, r); a.turnTo(FACE.camera, end); }
    // Last of all: what hands hold and who walks is found by itself.
    reactTo(all, { at: FALLS + 12, place: [0.3, 0.1, -1.2], kind: 'danger', strength: 0.6 }, { child: { does: 'grabs', whom: elder } });
    return { all };
  });
  const k = Math.max(0, Math.min(1, (f - FALLS) / 12));
  return (
    <FigureSettings style="2d">
      <Stage shots={[{ f: 0, pos: [0.2, 1.35, 7.4], look: [0, 0.95, 0] }, { f: FALLS + 10, pos: [0.1, 1.3, 6.2], look: [0, 0.9, 0] }]} wall="#bfe0d6" floor="#8fc4b4">
        {Object.values(all).map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <group position={[0.3, 0.25 + 4 * (1 - k * k), -1.2]} rotation={[0, 0, k * 1.57]}><Box size={[0.5, 0.28, 0.3]} at={[0, 0, 0]} color="#c8452f" /></group>
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Startled', width: 960, height: 960, frames: 170, component: Startled };
