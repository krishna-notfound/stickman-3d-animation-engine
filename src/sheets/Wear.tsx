/** Sheets for looking at worn things: many poses at once, from any side, height and distance, in both styles. */
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import { actor, character, Figure, FigureSettings, held, InHand, StageContext, type FigureStyle, type Vec3, type Wear } from '../engine';
import { Box, Cyl } from '../demo/kit';
import { Lights, Stage } from '../demo/Stage';
import { HELD_ACTS } from './held-acts';
import { BENT_POSES } from './bent-poses';
import { WEAR_POSES } from './wear-poses';

export interface WearSheetProps {
  style: FigureStyle;
  /** One row for each list of things to wear. */
  rows: Wear[][];
  poses?: string[];
  /** Turn of the figures, and height of the camera, in radians. Below 0 it looks up from below. */
  yaw?: number; high?: number;
  /** Middle of each picture above the feet, and its height, in metres. */
  look?: number; span?: number;
  /** Follow a foot or a hand instead. */
  near?: 'foot' | 'hand' | 'head';
  floor?: boolean; /** Neighbouring frames of each pose, such as [0, 2, 4]. */ steps?: number[];
  cols?: number; build?: string; art?: object;
}
const Cam: React.FC<{ from: Vec3; to: Vec3; fov: number }> = ({ from, to, fov }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  camera.fov = fov;
  camera.near = 1;
  camera.far = 60;
  camera.position.set(...from);
  camera.lookAt(...to);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return null;
};
/** Every picture has its own small canvas, so keep a sheet at 15 pictures or fewer. */
export const WearSheet: React.FC<WearSheetProps> = ({ style, rows, poses, yaw = 0, high = 0.1, look = 0.85, span = 1.9, near, cols, build, art, floor = true, steps }) => {
  const later = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const cells = useMemo(() => {
    const list = poses ? poses.map((n) => [...WEAR_POSES, ...BENT_POSES].find((p) => p.name === n)!) : WEAR_POSES;
    const looks = rows.map((wear) => character({ build: build as never, wear }));
    return looks.flatMap((l) => list.flatMap((p) => (steps ?? [0]).map((d) => {
      const { who, frame } = p.make({ look: l, facing: yaw, style });
      return { name: d ? `${p.name} +${d}` : p.name, who, frame: frame + d };
    })));
  }, []);
  const C = cols ?? Math.max(1, Math.round(cells.length / Math.max(1, rows.length)));
  const R = Math.ceil(cells.length / C);
  const [w, h] = [Math.floor(width / C), Math.floor(height / R)];
  const D = 9;
  return (
    <AbsoluteFill style={{ backgroundColor: '#dfe6ea' }}>
      {cells.map(({ name, who, frame }, i) => {
        const f = frame + later;
        const q = who.pose(f);
        const m: Vec3 = near === 'foot' ? q.footR.ankle : near === 'hand' ? q.armR.end : near === 'head' ? q.headCenter : [q.hips[0], q.root[1] + look, q.hips[2]];
        const from: Vec3 = [m[0], m[1] + Math.sin(high) * D, m[2] + Math.cos(high) * D];
        return (
          <div key={i} style={{ position: 'absolute', left: (i % C) * w, top: Math.floor(i / C) * h, width: w, height: h, overflow: 'hidden', boxSizing: 'border-box', border: '1px solid #9aa7b0' }}>
            <ThreeCanvas width={w} height={h} shadows="soft" dpr={1} gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}>
              <Cam from={from} to={m} fov={(2 * Math.atan(span / 2 / D) * 180) / Math.PI} />
              <StageContext.Provider value={{ camera: from, light: [-0.6, 1, 0.8], tint: '#ffffff' }}>
                <Lights focus={m} span={3} />
                {floor && high > 0 && <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[80, 80]} /><meshStandardMaterial color="#dcd3c2" roughness={1} /></mesh>}
                <FigureSettings style={style} art={art}><Figure actor={who} frame={f} /></FigureSettings>
              </StageContext.Provider>
            </ThreeCanvas>
            <div style={{ position: 'absolute', left: 5, top: 4, font: '600 15px Arial', color: '#33404a' }}>{name}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export interface HeldSheetProps { style: FigureStyle; act: string; frames: number[]; yaw?: number; high?: number; look?: number; span?: number; cols?: number; build?: string }
/** One act with clothes in the hands, as a strip of frames. */
export const HeldSheet: React.FC<HeldSheetProps> = ({ style, act, frames, yaw = 0.5, high = 0.08, look = 0.85, span = 1.9, cols, build }) => {
  const { width, height } = useVideoConfig();
  const play = useMemo(() => HELD_ACTS[act]({ facing: yaw, style, build }), []);
  const C = cols ?? frames.length;
  const R = Math.ceil(frames.length / C);
  const [w, h] = [Math.floor(width / C), Math.floor(height / R)];
  const D = 9;
  const from: Vec3 = [0, look + Math.sin(high) * D, Math.cos(high) * D];
  return (
    <AbsoluteFill style={{ backgroundColor: '#dfe6ea' }}>
      {frames.map((f, i) => (
        <div key={i} style={{ position: 'absolute', left: (i % C) * w, top: Math.floor(i / C) * h, width: w, height: h, overflow: 'hidden', boxSizing: 'border-box', border: '1px solid #9aa7b0' }}>
          <ThreeCanvas width={w} height={h} shadows="soft" dpr={1} gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}>
            <Cam from={from} to={[0, look, 0]} fov={(2 * Math.atan(span / 2 / D) * 180) / Math.PI} />
            <StageContext.Provider value={{ camera: from, light: [-0.6, 1, 0.8], tint: '#ffffff' }}>
              <Lights focus={[0, look, 0]} span={3} />
              <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[80, 80]} /><meshStandardMaterial color="#dcd3c2" roughness={1} /></mesh>
              {play.hook && <mesh position={play.hook}><sphereGeometry args={[0.02, 12, 12]} /><meshStandardMaterial color="#333333" /></mesh>}
              <Figure actor={play.who} frame={f} />
            </StageContext.Provider>
          </ThreeCanvas>
          <div style={{ position: 'absolute', left: 5, top: 4, font: '600 15px Arial', color: '#33404a' }}>{f}</div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

const THINGS: Record<string, React.ReactNode> = {
  stick: <Cyl r={0.014} h={0.6} at={[0, 0.12, 0]} color="#c98b3c" />,
  bat: <Cyl r={0.026} r2={0.045} h={0.6} at={[0, 0.18, 0]} color="#d9b27a" />,
  cup: <Cyl r={0.045} r2={0.06} h={0.13} at={[0, 0.03, 0]} color="#d9693f" />,
  bottle: <><Cyl r={0.042} h={0.2} at={[0, 0.02, 0]} color="#4f9a6a" /><Cyl r={0.016} h={0.08} at={[0, 0.16, 0]} color="#4f9a6a" /></>,
  phone: <Box size={[0.09, 0.17, 0.014]} at={[0, 0.03, 0]} color="#2f3850" />,
  plate: <Cyl r={0.15} h={0.018} at={[0.1, 0, 0]} color="#f4f1ea" />,
  rope: <Cyl r={0.009} h={1.2} at={[0, 0, 0]} color="#c9a46a" />,
};
export interface GripSheetProps { style: FigureStyle; yaw?: number; gloves?: string; span?: number; high?: number; strike?: boolean }
/** Things of every thickness in a hand. */
export const GripSheet: React.FC<GripSheetProps> = ({ style, yaw = 0.5, gloves, span = 0.7, high = 0.1 }) => {
  const { width, height } = useVideoConfig();
  const names = Object.keys(THINGS);
  const [w, h] = [Math.floor(width / names.length), height];
  const who = useMemo(() => actor({ look: character({ wear: [{ style: 'tshirt' }, { style: 'trousers' }, ...(gloves ? [{ style: 'gloves', color: gloves }] : [])] }), facing: yaw }).hand('R', -20, { right: 0.24, up: 0.3, forward: 0.3 }), []);
  const p = who.pose(10).armR.end;
  const from: Vec3 = [p[0], p[1] + Math.sin(high) * 7, p[2] + Math.cos(high) * 7];
  return (
    <AbsoluteFill style={{ backgroundColor: '#dfe6ea' }}>
      {names.map((n, i) => (
        <div key={n} style={{ position: 'absolute', left: i * w, top: 0, width: w, height: h, overflow: 'hidden', boxSizing: 'border-box', border: '1px solid #9aa7b0' }}>
          <ThreeCanvas width={w} height={h} shadows="soft" dpr={1} gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}>
            <Cam from={from} to={p} fov={(2 * Math.atan(span / 2 / 7) * 180) / Math.PI} />
            <StageContext.Provider value={{ camera: from, light: [-0.6, 1, 0.8], tint: '#ffffff' }}>
              <Lights focus={p} span={3} />
              <FigureSettings style={style}><Figure actor={who} frame={10} /><InHand actor={who} frame={10} side="R">{THINGS[n]}</InHand></FigureSettings>
            </StageContext.Provider>
          </ThreeCanvas>
          <div style={{ position: 'absolute', left: 5, top: 4, font: '600 15px Arial', color: '#33404a' }}>{n}</div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

/** Ten people who all handle clothes at once, to measure the time per frame. */
export const HeldCrowd: React.FC<{ style: FigureStyle }> = ({ style }) => {
  const f = useCurrentFrame();
  const people = useMemo(() => Array.from({ length: 10 }, (_, i) => {
    const who = actor({ at: [((i % 5) - 2) * 0.95, -Math.floor(i / 5) * 1.3], facing: 0.2, seed: i + 1, look: character({ wear: [{ style: 'school shirt' }, { style: 'trousers' }, { style: 'boots' }, { style: i % 2 ? 'leather jacket' : 'trench coat' }] }) });
    const thing = held(who, i % 3 ? (i % 2 ? 'leather jacket' : 'trench coat') : { cloth: 'blanket' });
    const up = thing.holdUp(2 + i);
    if (i % 3) thing.putOn(up.end + 2);
    else thing.shake(up.end + 2);
    return who;
  }), []);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, 2.2, 8.4], look: [0, 0.8, -0.5] }]} span={6}>{people.map((a, i) => <Figure key={i} actor={a} frame={f} />)}</Stage>
    </FigureSettings>
  );
};
