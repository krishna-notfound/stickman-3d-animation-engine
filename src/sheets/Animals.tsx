/** Sheets for animals: every side of a kind, and strips of neighbouring frames for judging movement. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { add, Beast, FACE, Figure, FigureSettings, Horse, role, StageContext, useStage, type Creature, type FigureStyle, type RoleName, type Vec3 } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

export const KIND_CLASSES: Record<string, new (o?: object) => Creature> = { horse: Horse as never };

/** One kind from four sides. */
export const Turn: React.FC<{ kind?: string; style?: FigureStyle; options?: object; at?: number }> = ({ kind = 'horse', style = '3d', options = {}, at = 0 }) => {
  const f = useCurrentFrame() + at;
  const list = usePlay(() => [Math.PI / 2, 0.7, 0, Math.PI, -2.2].map((facing, i) => new KIND_CLASSES[kind]({ at: [[-2.75, -1.1, 0, 0.95, 2.45][i], 0], facing, ...options })));
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, 1.5, 12.5], look: [0, 0.82, 0] }]} fov={9.5} span={7} fog={[30, 60]} wall="#efe6d6" floor="#e6cfae">
        {list.map((a, i) => <Beast key={i} animal={a} frame={f} style={style} />)}
      </Stage>
    </FigureSettings>
  );
};

/** Moves what is inside from its own place in the world to a cell of the picture. */
export const Cell: React.FC<{ at: Vec3; root: Vec3; children: React.ReactNode }> = ({ at, root, children }) => {
  const stage = useStage();
  const d: Vec3 = [at[0] - root[0], at[1] - root[1], at[2] - root[2]];
  const value = { ...stage, camera: [stage.camera[0] - d[0], stage.camera[1] - d[1], stage.camera[2] - d[2]] as Vec3 };
  return <StageContext.Provider value={value}><group position={d}>{children}</group></StageContext.Provider>;
};

export interface StripProps { kind?: string; style?: FigureStyle; gait?: string; from?: number; step?: number; count?: number; cols?: number; facing?: number; options?: object; wide?: number; tall?: number }
/** Neighbouring frames of one gait, side by side. */
export const Strip: React.FC<StripProps> = ({ kind = 'horse', style = '2d', gait = 'walk', from = 60, step = 2, count = 14, cols = 7, facing = FACE.right, options = {}, wide = 1.95, tall = 1.75 }) => {
  const a = usePlay(() => {
    const x = new KIND_CLASSES[kind]({ facing, ...options });
    x.walkTo([Math.sin(facing) * 60, Math.cos(facing) * 60], 0, { gait });
    return x;
  });
  const rows = Math.ceil(count / cols);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, (rows * tall) / 2, 30], look: [0, (rows * tall) / 2 - 0.1, 0] }]} fov={2 * Math.atan((rows * tall) / 2 / 30) * (180 / Math.PI)} span={9} fog={[60, 90]} wall="#efe6d6" floor="#efe6d6">
        {Array.from({ length: count }, (_, i) => {
          const at: Vec3 = [((i % cols) - (cols - 1) / 2) * wide, (rows - 1 - Math.floor(i / cols)) * tall, 0];
          const f = from + i * step;
          return (
            <React.Fragment key={i}>
              <mesh position={[at[0], at[1] - 0.012, 0]}><boxGeometry args={[wide * 0.97, 0.02, 0.5]} /><meshBasicMaterial color="#cdb691" /></mesh>
              <Cell at={at} root={a.rootAt(f)}><Beast animal={a} frame={f} style={style} /></Cell>
            </React.Fragment>
          );
        })}
      </Stage>
    </FigureSettings>
  );
};

export interface RideCamProps { kind?: string; style?: FigureStyle; gait?: string; who?: string; options?: object; /** Direction of the camera: 0 is from the front, 1.57 from its left side. */ view?: number; far?: number; look?: number; high?: number; ride?: object; facing?: number }
/** One rider on one animal, with a camera that goes along. */
export const RideCam: React.FC<RideCamProps> = ({ kind = 'horse', style = '3d', gait = 'trot', who = 'warrior', options = {}, view = -Math.PI / 2, far = 7, look = 1.05, high = 1.25, ride = {}, facing = FACE.right }) => {
  const f = useCurrentFrame();
  const [a, hero] = usePlay(() => {
    const x = new KIND_CLASSES[kind]({ facing, wear: ['saddle', 'bridle'], ...options });
    if (gait !== 'stand') x.go([Math.sin(facing) * 70, Math.cos(facing) * 70], 0, { gait });
    const h = role(who as RoleName, {});
    h.ride(x, 0, Infinity, ride);
    return [x, h] as const;
  });
  const p = a.rootAt(f);
  const dir = a.yawAt(f) + view;
  const at: Vec3 = [p[0], look + p[1], p[2]];
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: add(at, [Math.sin(dir) * far, high - look, Math.cos(dir) * far]), look: at }]} fov={20} span={4} fog={[14, 34]} wall="#efe6d6" floor="#e3c9a2">
        <Figure actor={a} frame={f} />
        <Figure actor={hero} frame={f} />
      </Stage>
    </FigureSettings>
  );
};
