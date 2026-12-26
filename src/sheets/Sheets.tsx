/** Reference sheets: every action preset, a turnaround, and the whole character library. */
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { actor, ROLES, Character, Character3D, FACE, Figure, role, type RoleName, type Actor, type Look, type Vec3 } from '../engine';
import { Box, Camera, usePaint } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

export const GALLERY_FRAMES = 90;
const LIGHT: Vec3 = [-0.6, 1, 0.8];

type Item = { name: string; look: Look; make: (x: number) => Actor; prop?: (x: number) => React.ReactNode };
const at = (x: number, facing = FACE.cameraRight, seed = 1, look?: Look) => actor({ look, at: [x, 0], facing, seed });

const ACTIONS: Item[] = [
  { name: 'pickUp', look: ROLES.student, make: (x) => { const a = at(x - 0.2, FACE.right); a.pickUp([x + 0.16, 0.05, 0], 14); return a; }, prop: (x) => <Box size={[0.1, 0.1, 0.1]} at={[x + 0.16, 0.05, 0]} color="#ffcf3f" /> },
  { name: 'strike', look: ROLES.officer, make: (x) => { const a = at(x - 0.2, FACE.right); a.strike([x + 0.3, 1.0, 0.05], 20); return a.face('angry', 18); }, prop: (x) => <Box size={[0.12, 1.1, 0.12]} at={[x + 0.4, 0.55, 0]} color="#a5673f" /> },
  { name: 'point', look: ROLES.manager, make: (x) => at(x).point([x + 3, 1.6, 1], 14, 50).face('curious', 14) },
  { name: 'wave', look: ROLES.elder, make: (x) => at(x, FACE.camera).wave(8, 6).face('happy', 8) },
  { name: 'handsOnHips', look: ROLES.manager, make: (x) => at(x, FACE.camera).handsOnHips(8).face('bored', 8) },
  { name: 'think', look: ROLES.elder, make: (x) => at(x, 0.5).think(8).face('curious', 10) },
  { name: 'shrug', look: ROLES.student, make: (x) => at(x, FACE.camera).shrug(20).shrug(52).face('sad', 18) },
  { name: 'startle', look: ROLES.shopkeeper, make: (x) => at(x, FACE.camera).startle(30) },
  { name: 'laugh', look: ROLES.tycoon, make: (x) => at(x, 0.4).laugh(6, 80) },
  { name: 'jump', look: ROLES.student, make: (x) => at(x, 0.5).jump(20).jump(58).face('happy', 18) },
  { name: 'sit', look: ROLES.tycoon, make: (x) => at(x + 0.1, 0.9).sit(8, { height: 0.42, back: 0.28 }).face('smug', 20), prop: (x) => <Box size={[0.42, 0.36, 0.4]} at={[x - 0.16, 0.18, -0.2]} color="#a5673f" /> },
  { name: 'talk', look: ROLES.officer, make: (x) => at(x, 0.4).talk(0, 90) },
];

const Rows: React.FC<{ items: Item[]; perRow: number; frame: number; solid?: boolean }> = ({ items, perRow, frame, solid }) => {
  const slot = (i: number) => ((i % perRow) - (perRow - 1) / 2) * (9 / perRow);
  const Body = solid ? Character3D : Character;
  const actors = useMemo(() => items.map((it, i) => it.make(slot(i))), [items, perRow]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#efe6da' }}>
      {[0, 1].map((row) => {
        const cam = { pos: [0, 1.25, 11] as Vec3, look: [0, 0.98, 0] as Vec3 };
        return (
          <div key={row} style={{ position: 'absolute', left: 0, top: row * 540, width: 1920, height: 540 }}>
            <ThreeCanvas width={1920} height={540} shadows="soft" gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}>
              <Camera {...cam} fov={13.2} />
              <Floor />
              {items.map((it, i) => (Math.floor(i / perRow) === row ? (
                <group key={it.name + i}>
                  {it.prop?.(slot(i))}
                  <Body actor={actors[i]} look={it.look} frame={frame} camera={cam.pos} light={LIGHT} />
                </group>
              ) : null))}
            </ThreeCanvas>
            {items.map((it, i) => (Math.floor(i / perRow) === row ? (
              <div key={it.name + i} style={{ position: 'absolute', bottom: 8, left: 960 + slot(i) * 212 - 120, width: 240, textAlign: 'center', font: '700 24px Arial', color: '#3a2a33' }}>{it.name}</div>
            ) : null))}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const Floor: React.FC = () => {
  const tex = usePaint(64, 64, (c) => {
    c.fillStyle = '#e4d6c4';
    c.fillRect(0, 0, 64, 64);
  });
  return (
    <group>
      <hemisphereLight args={['#ffffff', '#d8c4b0', 2]} />
      <directionalLight position={[LIGHT[0] * 8, LIGHT[1] * 8, LIGHT[2] * 8]} intensity={1.6} castShadow shadow-mapSize={[4096, 2048]} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-radius={2} shadow-bias={-0.0005} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[40, 12]} /><meshStandardMaterial map={tex} /></mesh>
    </group>
  );
};

export const Actions: React.FC<{ solid?: boolean }> = ({ solid }) => <Rows solid={solid} items={ACTIONS} perRow={6} frame={useCurrentFrame()} />;

const TURN: Item[] = [
  ...Array.from({ length: 8 }, (_, i): Item => ({ name: `student ${i * 45}°`, look: ROLES.student, make: (x) => at(x, (i * Math.PI) / 4, i) })),
  ...Array.from({ length: 8 }, (_, i): Item => ({ name: `warrior ${i * 45}°`, look: ROLES.warrior, make: (x) => at(x, (i * Math.PI) / 4, i, ROLES.warrior) })),
];
export const Turnaround: React.FC<{ solid?: boolean }> = ({ solid }) => {
  const items = useMemo(() => TURN, []);
  return <Rows solid={solid} items={items} perRow={8} frame={useCurrentFrame()} />;
};

const CAST_COLS = 13;
const CAST_HIGH = 330;
/** As high as there are people. */
export const castHeight = (): number => Math.ceil(Object.keys(ROLES).length / CAST_COLS) * CAST_HIGH;
/** The whole library, labelled, in rows of thirteen. Each stands with their own resting face and hands. */
export const CastSheet: React.FC<{ solid?: boolean; facing?: number; shadow?: boolean }> = ({ solid, facing = 0.42 }) => {
  const f = useCurrentFrame();
  const names = Object.keys(ROLES) as RoleName[];
  const [COLS, H] = [CAST_COLS, CAST_HIGH];
  const people = usePlay(() => names.map((n, i) => role(n, { at: [((i % COLS) - (COLS - 1) / 2) * 0.96, 0], facing, seed: i })));
  return (
    <AbsoluteFill style={{ backgroundColor: '#efe6da' }}>
      {Array.from({ length: Math.ceil(names.length / COLS) }, (_, row) => (
        <div key={row} style={{ position: 'absolute', top: row * H, left: 0, width: 1920, height: H, overflow: 'hidden' }}>
          <Stage shots={[{ f: 0, pos: [0, 1.35, 16], look: [0, 0.9, 0] }]} fov={7.75} fog={[40, 60]} height={H} span={6} wall="#efe6da" floor="#e2d4c2">
            {people.map((a, i) => (Math.floor(i / COLS) === row ? <Figure key={i} actor={a} frame={f} style={solid ? '3d' : '2d'} /> : null))}
          </Stage>
          {names.map((n, i) => (Math.floor(i / COLS) === row ? <div key={n} style={{ position: 'absolute', bottom: 3, left: 960 + ((i % COLS) - (COLS - 1) / 2) * 146 - 90, width: 180, textAlign: 'center', font: '700 19px Arial', color: '#3a2a33' }}>{n}</div> : null))}
        </div>
      ))}
    </AbsoluteFill>
  );
};
