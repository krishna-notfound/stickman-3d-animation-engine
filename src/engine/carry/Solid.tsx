/** Worn weapons of the solid figure. */
import React from 'react';
import * as THREE from 'three';
import type { Pose } from '../actor';
import type { Look } from '../draw';
import { cross } from '../solid/sculpt';
import { gearKey, gearSculpt } from './ink';
import { gearIn, type Holster } from './places';

const kept = new Map<string, THREE.BufferGeometry>();
const shape = (h: Holster, what: 'weapon' | 'cover'): THREE.BufferGeometry => { const k = gearKey(h, what); let g = kept.get(k); if (!g) kept.set(k, (g = gearSculpt(h, what).build())); return g; };

export const GearSolid: React.FC<{ look: Look; pose: Pose; draw: (g: THREE.BufferGeometry) => React.ReactNode }> = ({ look, pose, draw }) => (
  <>
    {gearIn(look, pose).map(({ holster: h, spot: s, state }, i) => {
      const z = cross(s.x, s.y);
      const m = new THREE.Matrix4().set(s.x[0], s.y[0], z[0], s.at[0], s.x[1], s.y[1], z[1], s.at[1], s.x[2], s.y[2], z[2], s.at[2], 0, 0, 0, 1);
      return <group key={i} matrix={m} matrixAutoUpdate={false}>{!state.out && draw(shape(h, 'weapon'))}{h.weapon.as !== 'bow' && draw(shape(h, 'cover'))}</group>;
    })}
  </>
);
