/** Fingers round whatever a hand holds: real shapes before and behind it, in both styles. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Pose, Side } from '../actor';
import { INK, type Art } from '../draw';
import { add, clamp, forwardOf, lerp, lerp3, mul, norm, rightOf, sub, type Vec3 } from '../math';
import { Sculpt } from '../solid/sculpt';
import { inkMaterial, solidMaterial } from '../solid/materials';
import { around, atEdge, gripShape, kindOf, palmSide, sidesShape, sizeAt, THIN, type GripKind, type Size } from './grips';
import { limbPath } from '../bands';

export type { GripKind };

/** Forearms of a drawn figure, before the box it carries: the figure itself is a flat card behind it. `turn` is the turn of the box. */
const Forearms: React.FC<{ pose: Pose; middle: Vec3; turn: number; art: Art }> = ({ pose, middle, turn, art }) => {
  const near = (v: Vec3): Vec3 => { const d = sub(v, middle); const [c, s] = [Math.cos(turn), Math.sin(turn)]; return [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c]; };
  const sleeve = art.sleeves && (art.sleeves.length ?? 0.9) > 0.7 ? art.sleeves : undefined;
  const color = sleeve?.color ?? (art.arms || art.inkColor || INK);
  const shape = useMemo(() => {
    const s = new Sculpt(1);
    for (const a of [pose.armL, pose.armR]) s.tube(limbPath(a, 10).slice(4).map(near), sleeve ? 0.027 * (sleeve.wide ?? 1) : 0.02 * (art.limb ?? 1), { color, ink: color === INK ? 0 : 0.7 }, { sides: 10 });
    return s.build();
  }, [pose, turn, color]);
  const own = useMemo(() => ({ plain: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), line: inkMaterial() }), []);
  useEffect(() => () => shape.dispose(), [shape]);
  return <group dispose={null}><mesh geometry={shape} material={own.plain} />{color !== INK && <mesh geometry={shape} material={own.line.material} />}</group>;
};

export const colorOfHand = (art: Art): string => art.hands ?? (art.arms || art.inkColor || INK);

/** Something in a hand, with the fingers round it. `turn` is how the thing is turned against the world, about the vertical. */
export const Gripped: React.FC<{ kind: GripKind; pose: Pose; side: Side; hand: Vec3; turn: number; art: Art; flat: boolean; /** 1 when it lies in the palm, 0 when it is centred on the hand: for passing things on. */ settle?: number; children: React.ReactNode }> = ({ kind, pose, side, hand, turn, art, flat, settle = 1, children }) => {
  const thing = useRef<THREE.Group>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    if (kind === false || !thing.current) return;
    const s = sizeAt(thing.current) ?? THIN;
    setSize((was) => (was && Math.abs(was.x - s.x) + Math.abs(was.z - s.z) + Math.abs(was.cx - s.cx) + Math.abs(was.cz - s.cz) < 1e-3 ? was : s));
  });
  const world = palmSide(pose, side, hand);
  // Rounded, so that the shape is made anew only when the arm really turns.
  const angle = Math.round((Math.atan2(world[0], world[2]) - turn) * 12) / 12;
  // The fingers go round the far side of the thing, the thumb stays on the side of the body.
  const ahead = forwardOf(pose.torsoYaw);
  const way = Math.cos(angle + Math.PI / 2 - (Math.atan2(ahead[0], ahead[2]) - turn)) >= 0 ? 1 : -1;
  const color = colorOfHand(art);
  const big = clamp((art.handSize ?? 1) * Math.max(1, (art.limb ?? 1) * 0.85), 0.7, 1.35);
  const shape = useMemo(() => (kind && size ? kind === 'sides' ? sidesShape(size, color, big) : gripShape(kind, size, [Math.sin(angle), 0, Math.cos(angle)], way, color, big) : null), [kind, size, angle, way, color, big]);
  // The solid hand is the palm: the thing lies against it, not in it.
  const real = kind && size ? kindOf(kind, size) : 'handle';
  const deep = size && !flat && (real === 'thick' || real === 'flat' || (real === 'rim' && !atEdge(size))) ? around(size, angle, 0)(0).p : null;
  const away: Vec3 = deep ? [(-deep[0] - Math.sin(angle) * 0.014) * settle, 0, (-deep[2] - Math.cos(angle) * 0.014) * settle] : [0, 0, 0];
  useEffect(() => () => shape?.dispose(), [shape]);
  const own = useMemo(() => ({ solid: solidMaterial({ shine: true, vertexColors: true, gloss: 0.1, rim: 0.06 }), plain: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), line: inkMaterial() }), []);
  own.line.width.value = art.ink ?? 1;
  return (
    <group position={away}>
      <group ref={thing}>{children}</group>
      {kind === 'sides' && flat && art.arms !== false && <Forearms pose={pose} middle={hand} turn={turn} art={art} />}
      {shape && (
        <group dispose={null}>
          <mesh geometry={shape} material={flat ? own.plain : own.solid.material} castShadow={!flat} />
          {color !== INK && (art.ink ?? 1) > 0 && <mesh geometry={shape} material={own.line.material} />}
        </group>
      )}
    </group>
  );
};
