/** Ropes, and a mesh for anything else that is drawn with `Loft`, in the look of the animals. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useStage } from '../Character';
import { INK } from '../draw';
import { mul, norm, sub, type Vec3 } from '../math';
import { inkMaterial, solidMaterial } from '../solid/materials';
import { Loft, type Hoop, type LoftPaint } from './loft';
import { cross } from './pose';

/** A mesh drawn with `Loft` on every frame. `draw` must make the same number of points each time. */
export const LoftMesh: React.FC<{ draw: (o: Loft) => void; ink?: number; tint?: string; shadow?: boolean }> = ({ draw, ink = 1, tint, shadow = true }) => {
  const stage = useStage();
  const own = useMemo(() => ({ loft: new Loft(), g: null as THREE.BufferGeometry | null, solid: solidMaterial({ vertexColors: true, shine: true, gloss: 0.08, rim: 0.04 }), line: inkMaterial() }), []);
  useEffect(() => () => {
    own.g?.dispose();
    own.solid.material.dispose();
    own.line.material.dispose();
  }, [own]);
  own.loft.inkColor = stage.art?.inkColor ?? INK;
  own.loft.begin();
  draw(own.loft);
  own.loft.end();
  if (!own.g) own.g = own.loft.geometry();
  else {
    own.g.getAttribute('position').needsUpdate = true;
    own.g.getAttribute('normal').needsUpdate = true;
  }
  own.solid.material.color.set(tint ?? '#ffffff');
  own.solid.fill.set(tint ?? stage.tint);
  own.solid.floor.value = (stage.readable ?? 0) * 0.6;
  own.line.width.value = (stage.art?.ink ?? 1) * ink;
  return (
    <group dispose={null}>
      <mesh geometry={own.g} material={own.solid.material} castShadow={shadow} receiveShadow frustumCulled={false} />
      {ink > 0 && <mesh geometry={own.g} material={own.line.material} frustumCulled={false} />}
    </group>
  );
};

/** A thin round line through points, for `LoftMesh`. */
export const thread = (o: Loft, pts: Vec3[], r: number, paint: LoftPaint) => o.tube(pts.map((c, i): Hoop => {
  const d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
  const x = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
  return { c, x: mul(x, r), u: mul(cross(d, x), r) };
}), 6, paint);
/** A rope through points: `<Rope points={lead.rope(f)} />`. */
export const Rope: React.FC<{ points: Vec3[]; color?: string; width?: number }> = ({ points, color = '#d8c39a', width = 0.011 }) => <LoftMesh ink={0.45} draw={(o) => thread(o, points, width, { color })} />;
