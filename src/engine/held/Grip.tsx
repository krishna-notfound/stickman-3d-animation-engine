/** Fingers round whatever a hand holds: real shapes before and behind it, in both styles. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Pose, Side } from '../actor';
import { INK, type Art } from '../draw';
import { add, clamp, forwardOf, lerp, lerp3, mul, norm, rightOf, sub, type Vec3 } from '../math';
import { Sculpt } from '../solid/sculpt';
import { inkMaterial, solidMaterial } from '../solid/materials';
import { around, atEdge, gripShape, kindOf, openPalm, PALM_TIP, palmSide, sidesShape, sizeAt, THIN, type GripKind, type Size } from './grips';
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
  // Bare ink stays ink. A sleeve takes the light of the scene, as the drawn figure does: a pale one shone white in the dark.
  const own = useMemo(() => ({ plain: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), cloth: solidMaterial({ vertexColors: true }), line: inkMaterial() }), []);
  useEffect(() => () => shape.dispose(), [shape]);
  return <group dispose={null}><mesh geometry={shape} material={color === INK ? own.plain : own.cloth.material} />{color !== INK && <mesh geometry={shape} material={own.line.material} />}</group>;
};

const mixed = (a: string, b: string, k: number): string => `#${new THREE.Color(a).convertLinearToSRGB().lerp(new THREE.Color(b).convertLinearToSRGB(), k).convertSRGBToLinear().getHexString()}`;
export const colorOfHand = (art: Art): string => art.hands ?? (art.arms || art.inkColor || INK);

/** Things that lie on the open palm of a hand, tipped to the viewer. It is the hand at the end of this arm: its colour and its size, only the inside is lighter. */
const OnPalm: React.FC<{ pose: Pose; side: Side; turn: number; color: string; inside: string; line: number; big: number; flat: boolean; tint: string; settle?: number; children: React.ReactNode }> = ({ pose, side, turn, color, inside, line, big, flat, tint, settle = 1, children }) => {
  const arm = side === 'L' ? pose.armL : pose.armR;
  const d = sub(arm.end, arm.mid);
  const way = Math.round((Math.hypot(d[0], d[2]) > 0.03 ? Math.atan2(d[0], d[2]) : pose.torsoYaw) * 12 - turn * 12) / 12;
  const shape = useMemo(() => openPalm([Math.sin(way), 0, Math.cos(way)], side === 'L' ? -1 : 1, color, inside, big), [way, side, color, inside, big]);
  useEffect(() => () => shape.dispose(), [shape]);
  const own = useMemo(() => ({ solid: solidMaterial({ vertexColors: true, gloss: 0.1, rim: 0.06 }), plain: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), line: inkMaterial() }), []);
  own.line.width.value = line;
  own.plain.color.set(tint);
  return (
    // The round hand of the figure is the heel of the open one: what lies on it lies before the wrist, not in it.
    <group rotation={[PALM_TIP, 0, 0]}><group position={[Math.sin(way) * 0.045 * settle, 0.01, Math.cos(way) * 0.045 * settle]}>
      {children}
      <group dispose={null}>
        <mesh geometry={shape} material={flat ? own.plain : own.solid.material} castShadow={!flat} receiveShadow={!flat} />
        {line > 0 && <mesh geometry={shape} material={own.line.material} />}
      </group>
    </group></group>
  );
};

/** Something in a hand, with the fingers round it. `turn` is how the thing is turned against the world, about the vertical. */
export interface GrippedProps {
  kind: GripKind; pose: Pose; side: Side; hand: Vec3; turn: number; art: Art; flat: boolean;
  /** 1 when it lies in the palm, 0 when it is centred on the hand: for passing things on. */ settle?: number;
  /** For `palm`: the colour of the face, and of the light on drawn people. */ skin?: string; tint?: string;
  /** How thick it is where the hand is, for a thin handle on something wide: else the whole thing at that height is measured. */ size?: Size;
  children: React.ReactNode;
}
export const Gripped: React.FC<GrippedProps> = ({ kind, skin = '#fffaf6', tint = '#ffffff', ...o }) => {
  if (kind !== 'palm') return <Held {...o} kind={kind} tint={tint} />;
  const hand = colorOfHand(o.art);
  return <OnPalm {...o} color={hand} inside={mixed(hand, skin, 0.42)} line={o.art.ink ?? 1} big={0.9 * clamp(o.art.handSize ?? 1, 0.8, 1.35)} tint={tint}>{o.children}</OnPalm>;
};
const Held: React.FC<Omit<GrippedProps, 'kind' | 'skin'> & { kind: Exclude<GripKind, 'palm'> }> = ({ kind, pose, side, hand, turn, art, flat, settle = 1, tint = '#ffffff', size: said, children }) => {
  const thing = useRef<THREE.Group>(null);
  const [seen, setSize] = useState<Size | null>(null); const size = said ?? seen;
  useLayoutEffect(() => {
    if (kind === false || said || !thing.current) return;
    const s = sizeAt(thing.current) ?? THIN;
    setSize(s);
    // Once is enough: things do not change their thickness in the hand.
  }, [kind, side]);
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
  own.plain.color.set(tint);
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
