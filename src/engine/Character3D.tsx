/** The 3D style: the same actor and the same look as `Character`, built as a solid figure that takes the scene's light. */
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { contactTexture, useStage, type CharacterProps } from './Character';
import { INK, paintFace, type Look } from './draw';
import type { Build } from './actor';
import { clamp, type Vec3 } from './math';
import { buildGear, buildSkull, buildTail, FACE_SPAN, TAIL_AT } from './solid/head';
import { makeLimbs, poseLimbs, torsoFrame } from './solid/limbs';
import { inkMaterial, solidMaterial } from './solid/materials';
import { Sculpt } from './solid/sculpt';
import { buildOutfit, buildTorso, paintOutfit } from './solid/torso';

/** Shapes that depend only on the design are built once and shared by everyone who looks the same. */
const shapes = new Map<string, unknown>();
function shared<T>(key: string, make: () => T): T {
  if (!shapes.has(key)) shapes.set(key, make());
  return shapes.get(key) as T;
}

function design(look: Look, b: Build) {
  const head = b.head;
  const { skin: _, blush: __, ...worn } = look;
  const gearKey = JSON.stringify([worn, head]);
  const sizes = [b.waist, b.chest, b.depth, b.torso].join();
  const outfitKey = `${JSON.stringify(look.outfit)}|${sizes}`;
  return {
    skull: shared(`skull|${head}`, () => buildSkull(head)),
    gear: shared(`gear|${gearKey}`, () => buildGear(look, head)),
    tail: shared(`tail|${gearKey}`, () => buildTail(look, head)),
    torso: shared(`torso|${sizes}`, () => buildTorso(b)),
    outfit: shared(`outfit|${outfitKey}`, () => buildOutfit(look, b)),
    cloth: shared(`cloth|${outfitKey}`, () => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 640;
      paintOutfit(c.getContext('2d')!, look, b);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    }),
    drop: shared('drop', () => new Sculpt(1).lathe([[0.001, 0.05], [0.006, 0.034], [0.015, 0.012], [0.0205, -0.006], [0.018, -0.02], [0.009, -0.029], [0.001, -0.031]], { color: '#8fd4ff', ink: 0.45 }, { sides: 16 }).build()),
  };
}

const V = (v: Vec3) => new THREE.Vector3(v[0], v[1], v[2]);

export const Character3D: React.FC<CharacterProps> = (props) => {
  const stage = useStage();
  const { actor, frame, shadow = true } = props;
  const look = props.look ?? actor.look;
  const camera = props.camera ?? stage.camera;
  const cam = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const height = useThree((s) => s.size.height * s.viewport.dpr);
  const pose = actor.pose(frame);
  const b = pose.build;
  const D = useMemo(() => design(look, b), [look, b]);

  const own = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const face = new THREE.CanvasTexture(canvas);
    face.colorSpace = THREE.SRGBColorSpace;
    face.anisotropy = 4;
    return {
      ctx: canvas.getContext('2d', { willReadFrequently: true })!,
      face,
      limbs: makeLimbs(),
      skin: solidMaterial({ map: face, gloss: 0.05, rim: 0.05 }),
      solid: solidMaterial({ vertexColors: true, gloss: 0.13, rim: 0.05 }),
      cloth: solidMaterial({ map: D.cloth, gloss: 0.05, rim: 0.05 }),
      ink: solidMaterial({ color: INK, gloss: 0.2, rim: 0.11 }),
      ink3d: inkMaterial(),
    };
  }, []);
  useEffect(() => () => {
    own.face.dispose();
    own.limbs.dispose();
    for (const m of [own.skin, own.solid, own.cloth, own.ink]) m.material.dispose();
  }, [own]);
  own.cloth.material.map = D.cloth;

  // The scene's real lights colour the figure, so only a tint given directly to this character is applied.
  for (const m of [own.skin, own.solid, own.cloth]) {
    m.material.color.set(props.tint ?? '#ffffff');
    m.fill.set(props.tint ?? stage.tint);
  }

  // Face picture: redrawn only when the expression or its size on screen changes.
  const away = Math.max(0.35, Math.hypot(camera[0] - pose.headCenter[0], camera[1] - pose.headCenter[1], camera[2] - pose.headCenter[2]) - b.head);
  const perMetre = props.sharpness ?? height / (2 * away * Math.tan((cam.fov * Math.PI) / 360));
  const want = 2 * FACE_SPAN * b.head * perMetre * 1.15;
  const size = 2 ** clamp(Math.ceil(Math.log2(want)), 5, 11);
  const f = pose.face;
  const drawn = useRef('');
  const key = [size, f.eyes, f.mouth, f.blink, ...[f.brow, f.browTilt, f.gazeX, f.gazeY, f.mouthOpen].map((x) => x.toFixed(2)), look.skin, look.blush, !!look.beard, b.head].join('|');
  if (drawn.current !== key) {
    drawn.current = key;
    const c = own.ctx.canvas;
    if (c.width !== size) {
      own.face.dispose();
      c.width = c.height = size;
    }
    const R = size / 2 / FACE_SPAN;
    own.ctx.setTransform(1, 0, 0, 1, 0, 0);
    own.ctx.fillStyle = look.skin ?? '#fffaf6';
    own.ctx.fillRect(0, 0, size, size);
    own.ctx.setTransform(1, 0, 0, 1, size / 2, size / 2);
    own.ctx.lineCap = own.ctx.lineJoin = 'round';
    paintFace(own.ctx, {
      face: f, look, R, line: (0.0225 / b.head) * R, lit: 1, bare: true,
      at: (az, el, r = 1) => ({ x: R * r * Math.cos(el) * Math.sin(az), y: -R * r * Math.sin(el), z: Math.cos(el) * Math.cos(az) }),
    });
    own.face.needsUpdate = true;
  }

  poseLimbs(own.limbs, pose);
  const F = torsoFrame(pose);
  const body = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(F.x), V(F.y), V(F.z)));
  const head = new THREE.Euler(pose.headPitch, pose.headYaw, pose.headRoll, 'YXZ');
  const lag = pose.hairLag;
  const sweat = clamp(f.sweat, 0, 1);
  const slide = (pose.frame * 0.012) % 0.3;

  const part = (g: THREE.BufferGeometry | null, m: THREE.Material) => g && (
    <>
      <mesh geometry={g} material={m} castShadow={shadow} receiveShadow />
      <mesh geometry={g} material={own.ink3d} />
    </>
  );
  return (
    <group dispose={null}>
      <mesh geometry={own.limbs} material={own.ink.material} castShadow={shadow} receiveShadow />
      <group position={pose.hips} quaternion={body} scale={[F.fat, F.tall, F.fat]}>
        {part(D.torso, own.cloth.material)}
        {part(D.outfit, own.solid.material)}
      </group>
      <group position={pose.headCenter} rotation={head} scale={1 + pose.headPop}>
        {part(D.skull, own.skin.material)}
        {part(D.gear, own.solid.material)}
        {D.tail && (
          <group position={[TAIL_AT[0] * b.head, TAIL_AT[1] * b.head, TAIL_AT[2] * b.head]} rotation={[lag * 1.1 - Math.min(0, pose.headPitch) * 0.5, 0, lag * 0.25]}>
            {part(D.tail, own.solid.material)}
          </group>
        )}
        {sweat > 0.05 && (
          <group position={[b.head * 0.78, b.head * (0.42 - slide), b.head * 0.68]} scale={sweat * 1.15}>{part(D.drop, own.solid.material)}</group>
        )}
      </group>
      {[pose.footL, pose.footR].map((foot, i) => {
        const high = Math.max(0, foot.ankle[1] - pose.root[1] - 0.022);
        const fade = Math.max(0, 1 - high * 5);
        return (
          <mesh key={i} position={[(foot.ankle[0] + foot.toe[0]) / 2, pose.root[1] + 0.006, (foot.ankle[2] + foot.toe[2]) / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
            <planeGeometry args={[0.3, 0.22]} />
            <meshBasicMaterial map={contactTexture()} transparent opacity={0.6 * fade} depthWrite={false} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};
