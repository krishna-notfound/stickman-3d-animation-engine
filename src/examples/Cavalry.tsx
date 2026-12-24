/**
 * Cavalry: a joust, a duel in a circle, a charge and archers, each written with one line. See it with: npm run look -- Cavalry
 * One of them alone, nearer or in the other style: node scripts/draw.mjs Cavalry 40-70:3 0.5 '{"scene":"joust","style":"3d","far":5}'
 */
import React from 'react';
import { getInputProps, useCurrentFrame } from 'remotion';
import { FACE, FigureSettings, horse, role, type FigureStyle, type Vec3 } from '../engine';
import { archers, charge, formation, joust, Mounted, mountedDuel, type MountedFight } from '../engine/fight/mounted';
import { Stage, usePlay } from '../demo/Stage';

const gear = ['saddle', 'bridle'];
const steed = (coat: string, at: [number, number], facing: number = FACE.right) => horse({ coat, at, facing, wear: gear });
const SCENES: Record<string, () => MountedFight> = {
  joust: () => joust({ who: role('knight'), on: steed('white', [-9, 0]) }, { who: role('king', { seed: 2 }), on: steed('black', [9, 0], FACE.left) }, { from: 4, winner: 'a' }),
  duel: () => mountedDuel({ who: role('warrior'), on: steed('chestnut', [-4.5, 0]) }, { who: role('viking', { seed: 2 }), on: steed('grey', [4.5, 0], FACE.left) }, { from: 4, blows: 4, winner: 'a', weapons: 'talwar and shield' }),
  charge: () => {
    const who = ['knight', 'warrior', 'king', 'viking', 'warrior'] as const;
    const coats = ['white', 'bay', 'black', 'pinto', 'chestnut'];
    const riders = formation(5, { at: [-10, 0], facing: FACE.right }).map((p, i) => ({ who: role(who[i], { seed: i + 1 }), on: steed(coats[i], p.at), weapon: i === 1 ? { main: 'banner', accent: '#c23b32' } : undefined }));
    const foes = (['thief', 'pirate', 'builder', 'farmer', 'prisoner'] as const).map((n, i) => role(n, { at: [(i % 3) * 1.7, (i - 2) * 1.2], facing: FACE.left, seed: i + 6 }));
    return charge(riders, foes, { from: 4, seed: 1 });
  },
  // The bow is in the left hand: who rides to the left of the picture shows the face.
  archers: () => archers([{ who: role('archer'), on: steed('bay', [9, 0], FACE.left) }], (['pirate', 'viking'] as const).map((n, i) => role(n, { at: [-i * 1.5, 0.3 - i * 0.6], facing: FACE.right, seed: i + 3 })), { from: 2, arrows: 3 }),
};
/** Where the camera looks: the middle of those who matter, followed softly. */
const watch = (m: MountedFight, f: number): Vec3 => {
  let [x, z, n] = [0, 0, 0];
  for (let i = -10; i <= 10; i += 5) for (const r of m.riders) { const p = r.actor.rootAt(Math.max(0, Math.min(m.end, f + i))); x += p[0]; z += p[2]; n++; }
  return [x / n, 1.15, z / n];
};
interface Props { scene?: string; style?: FigureStyle; far?: number; angle?: number; at?: Vec3 }
const Play: React.FC = () => {
  const frame = useCurrentFrame();
  const o = getInputProps() as Props;
  const all = usePlay(() => { let from = 0; return (o.scene ? [o.scene] : Object.keys(SCENES)).map((name) => { const m = SCENES[name](); const s = { name, m, from }; from += m.end; return s; }); });
  const now = [...all].reverse().find((s) => frame >= s.from) ?? all[0];
  const f = frame - now.from;
  const look = o.at ?? watch(now.m, f);
  const wide = Math.max(...now.m.riders.map((r) => Math.hypot(r.actor.rootAt(f)[0] - look[0], (r.actor.rootAt(f)[2] - look[2]) * 0.5)));
  const far = o.far ?? Math.min(17, 7.5 + wide * 1.5);
  // From above one sees that those who lie are between the horses, not under them.
  const high = now.name === 'charge' ? 0.34 : 0.12;
  const v = o.angle ?? (now.name === 'charge' ? 0.45 : 0.15);
  return (
    <FigureSettings style={o.style ?? '3d'}>
      <Stage key={now.name} shots={[{ f: 0, pos: [look[0] + Math.sin(v) * far, look[1] + high * far, look[2] + Math.cos(v) * far], look }]} fov={28} fog={[26, 60]} span={9} focus={[look[0], 0.8, look[2]]} floor="#cfc58f" wall="#cfe3ea">
        <Mounted of={now.m} frame={f} />
      </Stage>
    </FigureSettings>
  );
};
export const demo = { id: 'Cavalry', width: 1280, height: 720, frames: 700, component: Play };
