/** React Three Fiber parts: the character card with its true 3D shadow, and props held in a hand. */
import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { soberly, type Actor, type Pose } from './actor';
import { cameraView, cardOffset, drawCharacter, heldOffset, lightView, poseArea, riderCards, type Area, type Art, type Look, type View } from './draw';
import { footShadow } from './aboard';
import type { Vec3 } from './math';
import { wornParts } from './shape';
import { Bedding } from './Bedding';

/** The design as it is worn on this frame: without what is still in the hands. */
export const dressedFor = (pose: Pose, look: Look): Look => (pose.held ?? []).reduce((l, h) => h.dressOf(l, pose.frame), look);

function makeCard(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Cards are drawn at their size on screen, so smaller copies are never needed.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  // Keep the art in main memory. Reading it back from the graphics card halves the speed.
  return { ctx: canvas.getContext('2d', { willReadFrequently: true })!, texture };
}
type Card = ReturnType<typeof makeCard>;

/** Fit a card to an area at a given sharpness, capped safely for ultra-close cameras. */
function fitCard(card: Card, a: Area, perMetre: number) {
  const maxDim = 2048;
  const rawW = Math.max(8, Math.round(a.w * perMetre));
  const rawH = Math.max(8, Math.round(a.h * perMetre));
  const scale = Math.max(rawW, rawH) > maxDim ? maxDim / Math.max(rawW, rawH) : 1;
  const w = Math.max(8, Math.round(rawW * scale));
  const h = Math.max(8, Math.round(rawH * scale));
  if (card.ctx.canvas.width === w && card.ctx.canvas.height === h) return;
  card.texture.dispose();
  card.ctx.canvas.width = w;
  card.ctx.canvas.height = h;
}

/** Soft dark spot under a foot. */
export const contactTexture = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const { ctx, texture } = makeCard(128);
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(12,6,20,0.62)');
    g.addColorStop(0.5, 'rgba(12,6,20,0.22)');
    g.addColorStop(1, 'rgba(12,6,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return (t = texture);
  };
})();

const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
/** Lays a flat picture on a floor that looks to `up`. */
export const layOn = (up: Vec3): THREE.Quaternion => (up[1] === 1 ? FLAT : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...up)).multiply(FLAT));

const cardPosition = (v: View, a: Area): Vec3 => {
  const x = a.x + a.w / 2;
  return [v.origin[0] + v.u[0] * x, v.origin[1] + a.y + a.h / 2, v.origin[2] + v.u[2] * x];
};

/** How far a body reaches from its middle, 1 m over the place where it stands. */
const REACH = 1.35;
/** Where the body is: where the actor stands, or, when `override` has carried it away from there (a fall, a throw), the place under its hips. */
export const bodyAt = (stands: Vec3, { hips }: Pose): Vec3 => (Math.hypot(hips[0] - stands[0], hips[1] - stands[1] - 1, hips[2] - stands[2]) > REACH ? [hips[0], hips[1] - 1, hips[2]] : stands);

export interface CharacterProps {
  actor: Actor;
  look?: Look;
  frame: number;
  /** Camera position on this frame. */
  camera?: Vec3;
  /** Direction from the scene toward the key light. */
  light?: Vec3;
  /** Multiplies the artwork colour, so characters sit in the scene's light. */
  tint?: string;
  shadow?: boolean;
  /** Artwork sharpness in pixels per metre. Leave unset: it is chosen from the size on screen. */
  sharpness?: number;
}

/** Scene camera and light, provided by `defineScene`. */
export const StageContext = createContext<{ camera: Vec3; light: Vec3; tint: string; style?: '2d' | '3d'; art?: Art; /** 3D style: the least brightness a face may have in a dark scene, 0 to 1. Leave out for pure scene light. */ readable?: number; /** A serious film: no drops, stars or marks above heads. */ serious?: boolean } | null>(null);
export const useStage = () => useContext(StageContext) ?? { style: undefined, art: undefined, readable: undefined, serious: undefined, camera: [0, 1.2, 5] as Vec3, light: [-0.5, 1, 0.6] as Vec3, tint: '#ffffff' };


export const Character: React.FC<CharacterProps> = (props) => {
  const stage = useStage();
  const { actor, frame, shadow = true } = props;
  const wears = props.look ?? actor.look;
  const camera = props.camera ?? stage.camera;
  const light = props.light ?? stage.light;
  const tint = props.tint ?? stage.tint;
  const cam = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const height = useThree((s) => s.size.height * s.viewport.dpr);
  const pose = stage.serious ? soberly(actor.pose(frame)) : actor.pose(frame);
  const root = bodyAt(actor.rootAt(frame), pose);

  // Pixels the card covers on screen, and whether the camera can see it at all.
  const away = Math.max(0.4, Math.hypot(camera[0] - root[0], camera[2] - root[2]) - 0.32);
  const perMetre = height / (2 * away * Math.tan((cam.fov * Math.PI) / 360));
  // Rounded up in steps, so a slow zoom does not resize the art on every frame.
  const sharpness = props.sharpness ?? Math.min(1100, 60 * 1.18 ** Math.ceil(Math.log((perMetre * 1.08) / 60) / Math.log(1.18)));
  const visible = useMemo(() => {
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    return f.intersectsSphere(new THREE.Sphere(new THREE.Vector3(root[0], root[1] + 1, root[2]), REACH));
    // Recomputed for every frame because the camera and actor may both have moved.
  }, [frame, cam, root[0], root[1], root[2], camera[0], camera[1], camera[2]]);
  const drawn = useRef('');
  const parts = useMemo(() => {
    const art = makeCard(8);
    const cast = makeCard(8);
    return {
      art,
      cast,
      legs: null as null | { card: Card; material: THREE.MeshBasicMaterial }[],
      material: new THREE.MeshBasicMaterial({ map: art.texture, transparent: true, alphaTest: 0.02, toneMapped: false, side: THREE.DoubleSide }),
      // Three.js copies map and alphaTest from this material to the shadow pass.
      invisible: new THREE.MeshBasicMaterial({ map: cast.texture, alphaTest: 0.5, colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
      depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: cast.texture, alphaTest: 0.5, side: THREE.DoubleSide }),
    };
  }, []);
  useEffect(() => () => {
    parts.art.texture.dispose();
    parts.cast.texture.dispose();
    parts.material.dispose();
    for (const l of parts.legs ?? []) {
      l.card.texture.dispose();
      l.material.dispose();
    }
    parts.invisible.dispose();
    parts.depth.dispose();
  }, [parts]);

  const look = dressedFor(pose, wears);
  // The card stays on the ground while the body jumps, so shadows and contact stay right.
  // With a blanket it stands before the cloth, whose covered part is left out of the drawing.
  // A rider is drawn on three cards: the body in the middle, and each leg on its own side of the animal.
  const view = cameraView(pose.root, camera, cardOffset(pose));
  const legs = pose.carried && riderCards(pose, camera, look);
  const side = light[0] * view.u[0] + light[2] * view.u[2];
  const area = poseArea(pose, view, look);
  const key = `${frame}|${camera.join()}|${light.join()}|${sharpness}|${visible}`;
  const fresh = drawn.current !== key;
  drawn.current = key;
  if (visible && fresh) {
    fitCard(parts.art, area, sharpness);
    drawCharacter(parts.art.ctx, pose, look, view, area, { lightFrom: side, art: stage.art, only: legs ? 'body' : undefined });
    parts.art.texture.needsUpdate = true;
    if (legs) {
      while ((parts.legs ??= []).length < legs.length) {
        const card = makeCard(8);
        parts.legs.push({ card, material: new THREE.MeshBasicMaterial({ map: card.texture, transparent: true, alphaTest: 0.02, toneMapped: false, side: THREE.DoubleSide }) });
      }
      legs.forEach((l, i) => {
        const { card } = parts.legs![i];
        fitCard(card, l.area, sharpness);
        drawCharacter(card.ctx, pose, look, l.view, l.area, { lightFrom: side, art: stage.art, only: l.only, beyond: l.beyond });
        card.texture.needsUpdate = true;
      });
    }
  }
  parts.material.color.set(tint);
  for (const l of parts.legs ?? []) l.material.color.set(tint);

  // A character just out of view can still throw a visible shadow.
  const sun = lightView(pose.root, light);
  const sunArea = poseArea(pose, sun, look);
  if (shadow && fresh) {
    fitCard(parts.cast, sunArea, Math.min(170, sharpness * 0.6));
    drawCharacter(parts.cast.ctx, pose, look, sun, sunArea, { art: stage.art, shadow: true });
    parts.cast.texture.needsUpdate = true;
  }

  return (
    <group>
      <mesh visible={visible} position={cardPosition(view, area)} rotation={[0, view.yaw, 0]} material={parts.material} renderOrder={10}>
        <planeGeometry args={[area.w, area.h]} />
      </mesh>
      {visible && legs?.map((l, i) => parts.legs?.[i] && (
        <mesh key={l.only} position={cardPosition(l.view, l.area)} rotation={[0, l.view.yaw, 0]} material={parts.legs[i].material} renderOrder={10}>
          <planeGeometry args={[l.area.w, l.area.h]} />
        </mesh>
      ))}
      {shadow && (
        <mesh position={cardPosition(sun, sunArea)} rotation={[0, sun.yaw, 0]} material={parts.invisible} customDepthMaterial={parts.depth} castShadow>
          <planeGeometry args={[sunArea.w, sunArea.h]} />
        </mesh>
      )}
      {(pose.blanket || pose.bed) && <Bedding pose={pose} actor={actor} frame={frame} camera={camera} flat />}
      {visible && wornParts(look, pose.build).map((w, i) => {
        // A part that exists only as a 3D component stands just in front of the card, like an object in a hand.
        if (w.on === 'hand' || w.on === 'foot' || !w.def.Solid || w.def.sculpt || w.def.draw || w.def.behind) return null;
        const head = w.on === 'head';
        return (
          <group key={i} {...onCard(actor, frame, camera, head ? pose.headCenter : pose.hips)}>
            <group rotation={head ? new THREE.Euler(pose.headPitch, pose.headYaw, pose.headRoll, 'YXZ') : [0, pose.torsoYaw, 0]}>
              <w.def.Solid frame={frame} pose={pose} part={w.info} size={pose.build.head} />
            </group>
          </group>
        );
      })}
      {[pose.footL, pose.footR].map((f, i) => {
        const { at, up, fade } = footShadow(f, pose.root);
        return (
          <mesh key={i} position={at} quaternion={layOn(up)} renderOrder={1}>
            <planeGeometry args={[0.36, 0.24]} />
            <meshBasicMaterial map={contactTexture()} transparent opacity={0.9 * fade} depthWrite={false} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};

/** Position and scale that keep a world point in the same place on screen, just in front of a character, or with `behind` just behind them. */
export function onCard(actor: Actor, frame: number, camera: Vec3, point: Vec3, behind = false): { position: Vec3; scale: number } {
  const p = actor.pose(frame);
  const v = cameraView(p.root, camera, heldOffset(p, camera, point, behind));
  const q = v.project(point);
  return {
    position: [v.origin[0] + v.u[0] * q.x, v.origin[1] + q.y, v.origin[2] + v.u[2] * q.x],
    scale: q.k,
  };
}
