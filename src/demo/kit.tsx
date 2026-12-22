/** Set-building kit: ink-edged 3D shapes, painted textures, glows and a camera driven by the frame. */
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { clamp, lerp3, seeded, type Vec3 } from '../engine';

export const INK_3D = '#1b1220';
const hull = new THREE.MeshBasicMaterial({ color: INK_3D, side: THREE.BackSide, toneMapped: false });

interface PartProps { at?: Vec3; rot?: Vec3; color?: string; map?: THREE.Texture; ink?: number; rough?: number; metal?: number; glow?: string; glowPower?: number; cast?: boolean }
const Mat: React.FC<PartProps> = ({ color = '#ffffff', map, rough = 0.85, metal = 0, glow, glowPower = 1 }) => (
  // Real metal shows only reflections, and there is nothing here to reflect, so it would turn black.
  // Keep it mostly paint, with a shine and a little light of its own.
  <meshStandardMaterial
    color={color} map={map} roughness={metal ? Math.min(rough, 0.45) : rough} metalness={metal * 0.35}
    emissive={glow ?? (metal ? color : '#000000')} emissiveIntensity={glow ? glowPower : metal * 0.4}
  />
);

/** Box with an ink outline. */
export const Box: React.FC<PartProps & { size: Vec3 }> = ({ size, at = [0, 0, 0], rot = [0, 0, 0], ink = 0.014, cast = true, ...m }) => (
  <group position={at} rotation={rot}>
    <mesh castShadow={cast} receiveShadow><boxGeometry args={size} /><Mat {...m} /></mesh>
    {ink > 0 && <mesh material={hull}><boxGeometry args={[size[0] + ink * 2, size[1] + ink * 2, size[2] + ink * 2]} /></mesh>}
  </group>
);

/** Cylinder or cone with an ink outline. */
export const Cyl: React.FC<PartProps & { r: number; r2?: number; h: number; sides?: number }> = ({ r, r2, h, sides = 28, at = [0, 0, 0], rot = [0, 0, 0], ink = 0.012, cast = true, ...m }) => (
  <group position={at} rotation={rot}>
    <mesh castShadow={cast} receiveShadow><cylinderGeometry args={[r2 ?? r, r, h, sides]} /><Mat {...m} /></mesh>
    {ink > 0 && <mesh material={hull}><cylinderGeometry args={[(r2 ?? r) + ink, r + ink, h + ink * 2, sides]} /></mesh>}
  </group>
);

/** Ball with an ink outline. */
export const Ball: React.FC<PartProps & { r: number; squash?: number }> = ({ r, squash = 1, at = [0, 0, 0], rot = [0, 0, 0], ink = 0.012, cast = true, ...m }) => (
  <group position={at} rotation={rot} scale={[1, squash, 1]}>
    <mesh castShadow={cast} receiveShadow><sphereGeometry args={[r, 28, 20]} /><Mat {...m} /></mesh>
    {ink > 0 && <mesh material={hull}><sphereGeometry args={[r + ink, 28, 20]} /></mesh>}
  </group>
);

/** Paint a texture once with 2D canvas code. */
export function usePaint(w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]): THREE.CanvasTexture {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d')!, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    return t;
    // The paint function is fixed for the life of the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export const paintCobbles = (base: string, seed = 3) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  const r = seeded(seed);
  c.fillStyle = '#2b2233';
  c.fillRect(0, 0, w, h);
  const rows = 9;
  const col = new THREE.Color(base);
  for (let y = 0; y < rows; y++) {
    const cols = 7;
    for (let x = -1; x <= cols; x++) {
      const k = 0.8 + r() * 0.35;
      c.fillStyle = `rgb(${[col.r, col.g, col.b].map((v) => Math.round(clamp(Math.sqrt(v) * k, 0, 1) * 255)).join(',')})`;
      const cw = w / cols;
      const ch = h / rows;
      c.beginPath();
      c.roundRect((x + (y % 2) / 2) * cw + 4, y * ch + 4, cw - 8, ch - 8, 13);
      c.fill();
      c.fillStyle = 'rgba(255,240,220,0.1)';
      c.fillRect((x + (y % 2) / 2) * cw + 14, y * ch + 8, cw - 34, 4);
    }
  }
};

export const paintBricks = (base: string, seed = 5) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  const r = seeded(seed);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(30,10,40,0.38)';
  c.fillRect(0, 0, w, h);
  const rows = 16;
  for (let y = 0; y < rows; y++) {
    for (let x = -1; x <= 8; x++) {
      const worn = r() < 0.07;
      c.fillStyle = worn ? '#d8b08c' : base;
      c.globalAlpha = worn ? 0.35 : 0.55 + r() * 0.45;
      c.fillRect((x + (y % 2) / 2) * (w / 8) + 3, y * (h / rows) + 3, w / 8 - 6, h / rows - 6);
    }
  }
  c.globalAlpha = 1;
};

const glowTexture = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    return (t = new THREE.CanvasTexture(c));
  };
})();

/** Soft additive glow around a light. */
export const Glow: React.FC<{ at: Vec3; size: number; color: string; power?: number }> = ({ at, size, color, power = 0.8 }) => (
  <sprite position={at} scale={[size, size, 1]} renderOrder={5}>
    <spriteMaterial map={glowTexture()} color={color} opacity={power} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
  </sprite>
);

/** Four-pointed sparkle. `t` runs 0..1. */
export const Sparkle: React.FC<{ at: Vec3; t: number; size?: number; color?: string }> = ({ at, t, size = 0.4, color = '#fff2b0' }) => {
  if (t <= 0 || t >= 1) return null;
  const s = Math.sin(Math.PI * t) * size;
  return (
    <group position={at} rotation={[0, 0, t * 0.9]}>
      {[0, Math.PI / 2].map((r) => (
        <mesh key={r} rotation={[0, 0, r]} scale={[s * 0.09, s, 1]} renderOrder={20}>
          <circleGeometry args={[0.5, 4]} />
          <meshBasicMaterial color={color} transparent opacity={0.95} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
};

export interface CameraKey { f: number; pos: Vec3; look: Vec3; cut?: boolean }

/** Camera position at a frame: eases between shots, or cuts when `cut` is set. */
export function cameraAt(shots: CameraKey[], f: number): { pos: Vec3; look: Vec3 } {
  let i = 0;
  while (i < shots.length - 1 && shots[i + 1].f <= f) i++;
  const a = shots[i];
  const b = shots[i + 1];
  if (!b || b.cut) return a;
  const u = clamp((f - a.f) / (b.f - a.f), 0, 1);
  const s = u * u * (3 - 2 * u);
  return { pos: lerp3(a.pos, b.pos, s), look: lerp3(a.look, b.look, s) };
}

/** Applies a camera to the canvas for this frame. */
export const Camera: React.FC<{ pos: Vec3; look: Vec3; fov?: number }> = ({ pos, look, fov = 36 }) => {
  const cam = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  cam.position.set(...pos);
  cam.fov = fov;
  cam.lookAt(...look);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return null;
};
