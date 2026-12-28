/** Simple effects of a fight, in one line: `<FightEffects of={fight} frame={f} />`. No camera, no sound: only what is drawn. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useStage } from '../../Character';
import type { Bolt } from '../hero';
import type { Hit } from '../moves';
import type { Fighter } from '../rig';
import type { Tool } from '../blades/tool';
import { drawEffects, EFFECT_COLORS, type EffectColors } from './draw';
import { Flat } from './flat';
import type { Vec3 } from './vec';

export interface FightEffectsProps {
  frame: number;
  /** What `fight()` or `mob()` gave back. */
  of?: { hits: Hit[]; bolts?: Bolt[]; arms?: Tool[]; a?: Fighter; hero?: Fighter };
  /** Or the parts of it that you want: only `hits`, for example, without the trails of the blades. */
  hits?: Hit[]; bolts?: Bolt[]; arms?: Tool[];
  /** Size and number of everything: 1 is usual, 0.6 is quiet, 1.5 is loud. */
  amount?: number;
  colors?: Partial<EffectColors>;
  /** Height of the ground, when it is not flat. */
  ground?: (x: number, z: number) => number;
}
/** Light round energy, fire and sparks, brightest in the middle. */
function glow(d: Flat, hits: Hit[], bolts: Bolt[], f: number, c: EffectColors, amount: number): void {
  for (const b of bolts) if (f >= b.charge[0] && f <= b.arrive) d.disc(b.at(f), (0.2 + 0.3 * b.power) * (f <= b.release ? 0.3 + 0.7 * b.size(f) : 1), b.kind === 'fire' ? '#ff9a3c' : '#9be8ff', 0.6, 0, 24);
  for (const h of hits) { const t = f - h.frame; if (t < 0 || t > 5 || h.missed || !['clash', 'blast', 'burn'].includes(h.kind)) continue; d.disc(h.at, (0.2 + 0.32 * h.power) * amount, h.kind === 'blast' ? '#b4efff' : '#fff0b0', 0.8 * (1 - t / 6), 0, 24); }
  void c;
}
export const FightEffects: React.FC<FightEffectsProps> = ({ frame, of, hits = of?.hits ?? [], bolts = of?.bolts ?? [], arms = of?.arms ?? [], amount = 1, colors, ground }) => {
  const stage = useStage();
  const cam = useThree((s) => s.camera);
  const own = useMemo(() => ({
    flat: new Flat(), light: new Flat(), g: new THREE.BufferGeometry(), l: new THREE.BufferGeometry(),
    paint: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    shine: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, depthTest: false }),
  }), []);
  useEffect(() => () => { own.g.dispose(); own.l.dispose(); own.paint.dispose(); own.shine.dispose(); }, [own]);
  const c = { ...EFFECT_COLORS, ...colors };
  // A fight in something that moves is written in the metres of that thing: its marks ride along, and dust lies on its floor.
  const who = (of?.a ?? of?.hero)?.actor;
  if (who?.rides.some((r) => r.on(frame))) {
    const out = (p: Vec3): Vec3 => who.world(p, frame); const way = (p: Vec3, d: Vec3): Vec3 => { const [q, r] = [out(p), out([p[0] + d[0], p[1] + d[1], p[2] + d[2]])]; return [r[0] - q[0], r[1] - q[1], r[2] - q[2]]; };
    hits = hits.map((h) => ({ ...h, at: out(h.at), dir: way(h.at, h.dir) }));
    bolts = bolts.map((b) => ({ ...b, at: (f) => out(b.at(f)), dir: way([0, 0, 0], b.dir) }));
    ground ??= (x, z) => { const q = who.mine([x, 0, z], frame); return out([q[0], who.groundAt(q[0], q[2]), q[2]])[1]; };
  }
  const dir = new THREE.Vector3();
  cam.getWorldDirection(dir);
  const eye = stage.camera;
  const look: Vec3 = [eye[0] + dir.x, eye[1] + dir.y, eye[2] + dir.z];
  // Before the drawn cards of both, which stand a little nearer to the viewer than their bodies.
  own.flat.begin(eye, look, 0.75, stage.tint);
  drawEffects(own.flat, { hits, bolts, arms }, frame, c, amount, ground, stage.serious);
  own.light.begin(eye, look, 0.74);
  glow(own.light, hits, bolts, frame, c, amount);
  return (
    <group dispose={null}>
      <mesh geometry={own.light.into(own.l)} material={own.shine} renderOrder={30} frustumCulled={false} visible={!own.light.empty} />
      <mesh geometry={own.flat.into(own.g)} material={own.paint} renderOrder={31} frustumCulled={false} visible={!own.flat.empty} />
    </group>
  );
};
