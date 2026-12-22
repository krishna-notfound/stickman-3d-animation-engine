/** Close views used while building the engine: heads, hard poses, and every part in the option lists. */
import React from 'react';
import { useCurrentFrame, getInputProps } from 'remotion';
import { actor, CAST, Character, Character3D, FACE, type Look, type Vec3 } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const at = (look: Look, x: number, facing: number, seed = 1, z = 0) => actor({ look, at: [x, z], facing, seed });

export const Heads: React.FC<{ solid?: boolean; who?: string; angle?: number }> = ({ solid = true, who = 'chaiwala,king,raju', angle = 0.4 }) => {
  const f = useCurrentFrame();
  const Body = solid ? Character3D : Character;
  const names = (getInputProps().who as string | undefined ?? who).split(',') as (keyof typeof CAST)[];
  const people = usePlay(() => names.map((n, i) => at(CAST[n], (i - (names.length - 1) / 2) * 0.72, i % 2 ? -angle : angle, i + 1)));
  const cam: Vec3 = [0, 1.35, 4.2];
  return <Stage shots={[{ f: 0, pos: cam, look: [0, 1.22, 0] }]} fov={17}>{people.map((a, i) => <Body key={i} actor={a} frame={f} />)}</Stage>;
};
export { FACE };
