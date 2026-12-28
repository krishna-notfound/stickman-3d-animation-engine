import React, { useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useStage } from '../Character';
import { boxOf } from '../held/grips.ts';
import type { Creature } from './creature.ts';

/** Which way a flat thing is thin, its middle and half its width. Null for sticks, fish and balls. */
interface Flat { thin: 0 | 1 | 2; middle: THREE.Vector3; half: number }
function flatOf(root: THREE.Object3D): Flat | null {
  const box = boxOf(root);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3()).toArray(), [a, b, c] = [0, 1, 2].sort((i, k) => size[i] - size[k]);
  return size[a] < size[b] * 0.45 && size[b] > size[c] * 0.6 ? { thin: a as 0 | 1 | 2, middle: box.getCenter(new THREE.Vector3()), half: size[b] / 2 } : null;
}

/**
 * A thing in the mouth of an animal, which goes with the head. A stick, a fish or a key lies across, its length along x, held in its middle.
 * A flat broad thing (a biscuit, a plate, a letter) is held at its edge and shows its face to the camera; `lies="across"` keeps it as it was built.
 *   dog.bite(40, 120);   {f >= 40 && f < 120 && <InMouth animal={dog} frame={f}><Stick /></InMouth>}
 */
export const InMouth: React.FC<{ animal: Creature; frame: number; lies?: 'across'; children: React.ReactNode }> = ({ animal, frame, lies, children }) => {
  const { camera } = useStage(), thing = useRef<THREE.Group>(null), [flat, setFlat] = useState<Flat | null>(null);
  useLayoutEffect(() => { if (thing.current) setFlat(lies ? null : flatOf(thing.current)); }, [lies]);
  const { head } = animal.pose(frame), axis = (v: readonly number[]) => new THREE.Vector3(v[0], v[1], v[2]), mouth = axis(animal.mouthPoint(frame));
  const basis = new THREE.Matrix4().makeBasis(axis(head.x), axis(head.y), axis(head.z)), at = mouth.clone();
  if (flat) {
    // The face to the viewer, its upper side up; and away from the teeth, ahead of the nose or hanging down when the animal looks at us.
    const n = axis(camera).sub(mouth).normalize(), level = (v: THREE.Vector3) => v.addScaledVector(n, -v.dot(n)).normalize();
    const up = level(Math.abs(n.y) > 0.98 ? axis(head.z) : new THREE.Vector3(0, 1, 0)), right = up.clone().cross(n);
    if (flat.thin === 1) basis.makeBasis(right, n, up.clone().negate());
    else if (flat.thin === 2) basis.makeBasis(right, up, n);
    else basis.makeBasis(n, up, right.clone().negate());
    at.addScaledVector(level(axis(head.z).addScaledVector(axis(head.y), -0.35)), flat.half * 0.8).sub(flat.middle.clone().applyMatrix4(basis));
  }
  return <group position={at} quaternion={new THREE.Quaternion().setFromRotationMatrix(basis)} userData={{ goes: { way: animal, frame } }}><group ref={thing}>{children}</group></group>;
};
