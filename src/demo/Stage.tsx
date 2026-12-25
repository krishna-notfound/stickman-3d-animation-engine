/** A small lit stage for demos: floor, sky, sun, camera, and the character figures. */
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { Actor, StageContext, type Vec3 } from '../engine';
import { Camera, cameraAt, type CameraKey } from './kit';

export const LIGHT: Vec3 = [-0.6, 1, 0.8];

/** Sun with a shadow area that stays around `focus`, plus soft sky light. */
export const Lights: React.FC<{ light?: Vec3; focus?: Vec3; span?: number; sun?: string; power?: number; sky?: string; ground?: string; fill?: number }> = ({ light = LIGHT, focus = [0, 0.8, 0], span = 4, sun = '#fff3dc', power = 2.6, sky = '#eef2ff', ground = '#c9a98c', fill = 1.7 }) => {
  const target = useMemo(() => new THREE.Object3D(), []);
  target.position.set(...focus);
  target.updateMatrixWorld();
  return (
    <>
      <primitive object={target} />
      <hemisphereLight args={[sky, ground, fill]} />
      <directionalLight
        key={span} target={target} position={[focus[0] + light[0] * 10, focus[1] + light[1] * 10, focus[2] + light[2] * 10]} color={sun} intensity={power} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={3}
        shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span} shadow-camera-near={0.5} shadow-camera-far={30}
      />
    </>
  );
};

export interface StageProps {
  /** Camera moves. One entry is a fixed camera. */
  shots: CameraKey[];
  fov?: number;
  wall?: string;
  floor?: string;
  light?: Vec3;
  span?: number;
  focus?: Vec3;
  /** Distances where the floor starts and finishes fading into the wall. */
  fog?: [number, number];
  /** Height in pixels, when it is not the whole picture. */
  height?: number;
  width?: number;
  children: React.ReactNode;
  /** HTML drawn over the picture. */
  over?: React.ReactNode;
}

/** Wraps a demo: `<Stage shots={[...]}>` with `<Figure>`s and props inside. */
export const Stage: React.FC<StageProps> = ({ shots, fov = 30, wall = '#f3d9b8', floor = '#e9bf93', light = LIGHT, span, focus, fog = [9, 22], height: own, width: ownWide, children, over }) => {
  const f = useCurrentFrame();
  const video = useVideoConfig();
  const width = ownWide ?? video.width;
  const height = own ?? video.height;
  const cam = cameraAt(shots, f);
  const value = useMemo(() => ({ camera: cam.pos, light, tint: '#ffffff' }), [cam.pos[0], cam.pos[1], cam.pos[2], light]);
  return (
    <AbsoluteFill style={{ backgroundColor: wall }}>
      <ThreeCanvas width={width} height={height} shadows="soft" dpr={1} camera={{ fov, near: 0.1, far: 80 }} gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}>
        <Camera {...cam} fov={fov} />
        <StageContext.Provider value={value}>
          <Lights light={light} span={span} focus={focus ?? [cam.look[0], 0.8, cam.look[2]]} />
          <fog attach="fog" args={[wall, ...fog]} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[80, 80]} /><meshStandardMaterial color={floor} roughness={1} /></mesh>
          {children}
        </StageContext.Provider>
      </ThreeCanvas>
      {over}
    </AbsoluteFill>
  );
};

/** Says what the actors themselves found wrong with their orders, such as a walk that begins before the last one ends. */
const tell = (made: unknown, name = '', deep = 0): void => {
  if (!made || typeof made !== 'object' || deep > 2) return;
  if (made instanceof Actor) { for (const p of made.problems) console.log(`SCENE CHECK | ${name}: ${p}`); return; }
  for (const [k, v] of Object.entries(made)) tell(v, k, deep + 1);
};
/** Runs a directing function once and keeps its result. `npm run look` prints what is wrong with it. */
export const usePlay = <T,>(direct: () => T): T => useMemo(() => { const made = direct(); tell(made); return made; }, []);
export { Actor };
