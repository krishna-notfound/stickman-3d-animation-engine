/** A ball of smoke in the look of the figures: round clouds with one ink line round all of them. Somebody vanishes in it, or comes out of it. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useStage } from './Character';
import { clamp, lerp, ramp, seeded, type Vec3 } from './math';
import { solidMaterial } from './solid/materials';

export interface Smoke { t: number; at: Vec3; color?: string; /** 1 hides a grown person. */ size?: number; seed?: number; /** Frames until the last of it is gone, 52 without it: thrown sand is quicker. */ life?: number }
/** Frames from the first puff until nothing can be seen through it, and until the last of it is gone. */
export const SMOKE = { full: 6, end: 52 } as const;
const ball = new THREE.SphereGeometry(1, 22, 16);

export const SmokePuffs: React.FC<{ of: Smoke; frame: number }> = ({ of, frame }) => {
  const stage = useStage();
  const kit = useMemo(() => ({ cloud: solidMaterial({ gloss: 0, rim: 0.12 }), line: new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false }) }), []);
  useEffect(() => () => { kit.cloud.material.dispose(); kit.line.dispose(); }, [kit]);
  const age = (frame - of.t) * (SMOKE.end / (of.life ?? SMOKE.end));
  const puffs = useMemo(() => { const r = seeded((of.seed ?? 1) * 131 + 7); // A dense middle that hides somebody, and many small ones round it that make the edge of a cloud.
    return Array.from({ length: 58 }, (_, i) => { const core = i < 20; const n = core ? 20 : 38; const j = core ? i : i - 20; const h = Math.min(1, Math.max(0, j / (n - 1) + (r() - 0.5) * 0.06)); const a = j * 2.4 + r() * 0.5; const belly = 0.75 + 0.35 * Math.sin(Math.PI * Math.min(1, h * 1.25)); return { a, h, wide: core ? 0.1 + 0.12 * r() : (0.33 + 0.12 * r()) * belly, r: core ? 0.2 + 0.05 * r() : 0.075 + 0.1 * r(), late: 2.5 * r() + 3 * h, last: 30 + 18 * r(), rise: 0.25 + 0.5 * r(), turn: (r() - 0.5) * 0.02 }; }); }, [of.seed]);
  if (age < 0 || age > SMOKE.end) return null;
  const S = of.size ?? 1;
  kit.cloud.material.color.set(of.color ?? '#d9dbe6');
  kit.cloud.fill.set(stage.tint);
  kit.cloud.floor.value = 0.35;
  // Smoke lets light through: its shaded side is hardly darker, and the lamps colour it less than cloth.
  kit.cloud.shade.value = 0.5;
  kit.line.color.set(stage.art?.inkColor ?? '#20161a');
  const ink = (stage.art?.ink ?? 1) * 0.0135;
  return (
    <group position={of.at} dispose={null}>
      {puffs.map((p, i) => {
        // Out in a moment, then slower and upward, and each ball melts at its own time.
        const u = ramp(age, p.late * 0.6, p.late * 0.6 + 7, 'out');
        const size = p.r * S * u * (1 - ramp(age, p.last - 16, p.last, 'in')) * (1 + 0.012 * age);
        if (size < 0.012) return null;
        const wide = p.wide * S * (0.35 + 0.65 * u + 0.012 * age);
        const a = p.a + p.turn * age;
        const y = lerp(0.12, 1.62, p.h) * S * lerp(0.4, 1, u) + p.rise * S * 0.012 * Math.max(0, age - 6);
        const at: Vec3 = [Math.cos(a) * wide, y, Math.sin(a) * wide];
        return <React.Fragment key={i}>
          <mesh geometry={ball} material={kit.cloud.material} position={at} scale={size} castShadow />
          {ink > 0 && <mesh geometry={ball} material={kit.line} position={at} scale={size + ink * clamp(size * 9, 0.35, 1)} />}
        </React.Fragment>;
      })}
    </group>
  );
};
