/** React Three Fiber parts for animals: one mesh for the body, one for its outline, and soft spots under the feet. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { contactTexture, useStage } from '../Character';
import { INK } from '../draw';
import type { Vec3 } from '../math';
import { inkMaterial, solidMaterial } from '../solid/materials';
import { Loft } from './loft';
import { coatTexture, drawAnimal } from './skin';
import type { Creature } from './creature';

export interface BeastProps {
  animal: Creature;
  frame: number;
  style?: '2d' | '3d';
  /** Multiplies the colours. */
  tint?: string;
  shadow?: boolean;
  /** Direction from the scene toward the key light. */
  light?: Vec3;
}

/** What a richer picture lays over the skin, for example fur. Empty here; a project that has it puts it in once, before the first picture. */
export const OVER_SKIN: { coat: React.FC<{ geometry: THREE.BufferGeometry; paint: THREE.Material; kind: string; tall: number; away: number }> | null } = { coat: null };

/** Flat paint with one soft step of shade: the ink style. */
function flatMaterial(map: THREE.Texture) {
  const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, toneMapped: false });
  const light = { value: new THREE.Vector3(-0.5, 1, 0.6) };
  const shade = { value: 1 };
  material.onBeforeCompile = (s) => {
    s.uniforms.uLight = light;
    s.uniforms.uShade = shade;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacing;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacing = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFacing;\nuniform vec3 uLight;\nuniform float uShade;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        float lit = dot(normalize(vFacing), uLight);
        // Shade in the violet of the drawn figures, and a light side.
        outgoingLight *= mix(vec3(1.0), vec3(0.73, 0.69, 0.79), uShade * (1.0 - smoothstep(-0.32, -0.02, lit)));
        outgoingLight *= 1.0 + vec3(0.13, 0.11, 0.07) * uShade * smoothstep(0.62, 0.7, lit);
        #include <opaque_fragment>`);
  };
  return { material, light, shade };
}

const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
function spots(n: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 16), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 0, 1, 0, 1, 1, 0, 1]).flat(), 2));
  g.setIndex(Array.from({ length: n }, (_, i) => [0, 2, 1, 0, 3, 2].map((k) => i * 4 + k)).flat());
  return g;
}

/** Draws an animal. `<Figure actor={horse} />` uses this too. */
export const Beast: React.FC<BeastProps> = ({ animal, frame, style, tint, shadow = true, light }) => {
  const stage = useStage();
  const flat = (style ?? animal.style ?? stage.style ?? '2d') === '2d';
  const cam = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const high = useThree((s) => s.size.height * s.viewport.dpr);
  const pose = animal.pose(frame);
  const camera = stage.camera;
  // Far animals need fewer sides. Three steps, so that a slow camera does not rebuild them.
  const away = Math.max(0.5, Math.hypot(camera[0] - pose.root[0], camera[1] - pose.root[1] - pose.size, camera[2] - pose.root[2]));
  const px = (pose.size * high) / (away * Math.tan((cam.fov * Math.PI) / 360));
  const detail = px > 240 ? 1 : px > 100 ? 0.72 : 0.5;

  const own = useMemo(() => {
    const map = coatTexture(animal.look);
    return { solid: solidMaterial({ map, vertexColors: true, shine: true, gloss: 0.08, rim: 0.05 }), flat: flatMaterial(map), line: inkMaterial(), spots: spots(animal.pose(frame).legs.length) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animal]);
  useEffect(() => () => {
    own.solid.material.dispose();
    own.flat.material.dispose();
    own.line.material.dispose();
    own.spots.dispose();
  }, [own]);
  const mesh = useMemo(() => {
    const loft = new Loft();
    loft.detail = detail;
    loft.inkColor = stage.art?.inkColor ?? INK;
    return { loft, geometry: null as THREE.BufferGeometry | null };
  }, [animal, detail, stage.art?.inkColor]);
  useEffect(() => () => mesh.geometry?.dispose(), [mesh]);

  drawAnimal(mesh.loft, pose, animal.look, { hands: animal.handsAt(frame) });
  if (!mesh.geometry) mesh.geometry = mesh.loft.geometry();
  else {
    mesh.geometry.getAttribute('position').needsUpdate = true;
    mesh.geometry.getAttribute('normal').needsUpdate = true;
  }
  const g = mesh.geometry;
  g.boundingSphere!.center.set(pose.root[0], pose.hips.at[1], pose.root[2]);
  g.boundingSphere!.radius = 2.4 * pose.size * Math.max(1, pose.build.length + pose.build.neck.length);

  const art = stage.art ?? {};
  const sun = light ?? stage.light;
  // A line made for a horse would swallow a mouse.
  const tall = pose.size * Math.max(pose.build.withers, pose.build.hip);
  own.line.width.value = (art.ink ?? 1) * (flat ? 1.12 : 1) * Math.min(1.35, Math.max(0.1, tall / 0.75) ** (tall < 0.75 ? 0.6 : 0.3));
  own.line.material.color.set(art.inkColor ?? INK);
  own.flat.material.color.set(tint ?? stage.tint);
  own.flat.light.value.set(...sun).normalize();
  own.flat.shade.value = Math.min(1, Math.max(0, art.shading ?? 1));
  own.solid.material.color.set(tint ?? '#ffffff');
  own.solid.fill.set(tint ?? stage.tint);
  own.solid.shade.value = Math.min(1, Math.max(0, art.shading ?? 1));
  own.solid.floor.value = (stage.readable ?? 0) * 0.7;

  const P = own.spots.getAttribute('position') as THREE.BufferAttribute;
  const C = own.spots.getAttribute('color') as THREE.BufferAttribute;
  const r = pose.build.foot.size * pose.size * 2.3 + 0.03;
  pose.legs.forEach((l, i) => {
    const up = Math.max(0, l.foot.at[1] - l.floor);
    const a = 0.72 * Math.max(0, 1 - up * 4.5);
    quad.forEach(([x, z], k) => {
      P.setXYZ(i * 4 + k, l.foot.at[0] + x * r, l.floor + 0.006, l.foot.at[2] + z * r);
      C.setXYZW(i * 4 + k, 1, 1, 1, a);
    });
  });
  P.needsUpdate = C.needsUpdate = true;

  return (
    <group dispose={null}>
      <mesh geometry={g} material={flat ? own.flat.material : own.solid.material} castShadow={shadow} receiveShadow={!flat} />
      {OVER_SKIN.coat && !pose.wings && <OVER_SKIN.coat kind={animal.look.kind} geometry={g} paint={flat ? own.flat.material : own.solid.material} tall={tall} away={away} />}
      {(art.ink ?? 1) > 0 && <mesh geometry={g} material={own.line.material} />}
      <mesh geometry={own.spots} renderOrder={1} frustumCulled={false}>
        <meshBasicMaterial map={contactTexture()} transparent vertexColors depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
};
