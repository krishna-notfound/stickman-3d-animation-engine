/** Draws weapons in ink and solid: in the hand with the fingers round the grip, in the sheath, in the air and on the ground. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useStage } from '../../Character';
import { cardOffset, heldBehind, INK, type Art } from '../../draw';
import { useFigureStyle, type FigureStyle } from '../../Figure';
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math';
import { inkMaterial, solidMaterial } from '../../solid/materials';
import { curve, Sculpt, tone } from '../../solid/sculpt';
import { dressedArt } from '../../wear';
import { cross } from '../space';
import type { Spot } from './space';
import type { Tool } from './tool';
import { weaponShape } from './weapons';

/**
 * An ink figure is a flat card that stands a little before its body. What it holds keeps its true place on the screen, but takes
 * the depth of that card: just before it, or just behind it.
 */
export interface CardDepth { on: { value: number }; origin: { value: THREE.Vector3 }; normal: { value: THREE.Vector3 }; pull: { value: number }; /** Depth of its middle as the camera sees it. */ mid: { value: number } }
export const cardDepth = (): CardDepth => ({ on: { value: 0 }, origin: { value: new THREE.Vector3() }, normal: { value: new THREE.Vector3(0, 0, 1) }, pull: { value: 0 }, mid: { value: 0 } });
export function withCardDepth<M extends THREE.Material>(m: M, d: CardDepth): M {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { uCardOn: d.on, uCardAt: d.origin, uCardN: d.normal, uCardPull: d.pull, uCardMid: d.mid });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCardOn;\nuniform vec3 uCardAt;\nuniform vec3 uCardN;\nuniform float uCardPull;\nuniform float uCardMid;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        if (uCardOn > 0.5) {
          vec3 cardO = (viewMatrix * vec4(uCardAt, 1.0)).xyz;
          vec3 cardN = (viewMatrix * vec4(uCardN, 0.0)).xyz;
          float cardK = dot(cardO, cardN) / dot(mvPosition.xyz, cardN);
          float cardD = mvPosition.z - uCardMid;
          float cardZ = mvPosition.z * cardK + uCardPull + 0.3 * cardD / (1.0 + 8.0 * abs(cardD));
          gl_Position.z = (projectionMatrix[2][2] * cardZ + projectionMatrix[3][2]) / (-cardZ) * gl_Position.w;
        }`);
  };
  return m;
}

const kept = new Map<string, THREE.BufferGeometry>();
const shared = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => { let g = kept.get(key); if (!g) kept.set(key, (g = make())); return g; };
/** A closed fist round a grip that runs along Y: palm, four fingers and the thumb. */
export function fist(color: string, round = 0.0155, big = 1): THREE.BufferGeometry {
  return shared(`fist|${color}|${round}|${big}`, () => {
    const s = new Sculpt(1);
    const paint = { color, ink: color === INK ? 0 : 0.55 };
    const F = 0.0118 * big;
    const R = round + F * 0.75;
    s.ball([-0.012 * big, 0, 0], [0.024 * big, 0.034 * big, 0.024 * big], paint, { detail: 14 });
    for (const y of [-1.35, -0.45, 0.45, 1.35]) s.tube(curve(12, (t) => [Math.cos(t * Math.PI * 2) * R, y * F * 2.02, Math.sin(t * Math.PI * 2) * R]).slice(0, 12), F, paint, { loop: true, sides: 8 });
    s.tube([[-0.01, 1.2 * F, R + F * 0.7], [0.012, 2.1 * F, R + F], [0.03, 2.2 * F, R * 0.5 + F]], F * 1.1, paint, { sides: 8 });
    return s.build();
  });
}
function sheathShape(tool: Tool): THREE.BufferGeometry {
  const w = tool.weapon;
  const c = { color: tool.colors.color ?? w.sheath!.color, accent: tool.colors.accent ?? w.sheath!.accent ?? tone(w.sheath!.color, 0.3) };
  return shared(`sheath|${w.name}|${c.color}|${c.accent}`, () => {
    const s = new Sculpt(1);
    const bend = (y: number) => -(w.bend?.(y) ?? 0);
    const wide = (w.wide ?? 0.024) * (w.sheath!.wide ?? 1) + 0.014;
    const tube = (from: number, to: number, r: (t: number) => number, color: string, ink: number, shine = 0) => s.tube(curve(12, (t) => { const y = lerp(from, to, t); return [bend(y), y, 0]; }), r, { color, ink, shine }, { flat: 0.5, up: [0, 0, 1], sides: 14 });
    tube(0.075, w.long + 0.005, (t) => wide * (1 - 0.35 * Math.max(0, (t - 0.75) / 0.25) ** 2), c.color, 1);
    tube(0.07, 0.12, () => wide + 0.005, c.accent, 0.9, 0.7);
    tube(w.long - 0.07, w.long + 0.012, (t) => (wide + 0.004) * (0.9 - 0.4 * t), c.accent, 0.9, 0.7);
    tube(0.2, 0.225, () => wide + 0.005, c.accent, 0.7, 0.7);
    return s.build();
  });
}
/** The bending limbs and the string of a bow. */
function bowShape(color: string, accent: string, d: number): THREE.BufferGeometry {
  const q = Math.round(clamp(d, 0, 1) * 24) / 24;
  return shared(`bow|${color}|${accent}|${q}`, () => {
    const s = new Sculpt(1);
    const tips: Vec3[] = [];
    for (const k of [1, -1]) {
      const [tx, ty] = [-0.1 - 0.17 * q, 0.56 - 0.075 * q];
      const p = (t: number): Vec3 => [0.05 * Math.sin(t * Math.PI * 0.9) * (1 - 0.6 * q) + tx * t * t + 0.035 * Math.max(0, t - 0.82) * 5, k * lerp(0.05, ty, t), 0];
      s.tube(curve(14, p), (t) => 0.0185 - 0.0095 * t, { color, ink: 1 }, { sides: 10, flat: 1.2 });
      s.ball(p(1), 0.0125, { color: accent, ink: 0.8, shine: 0.6 });
      tips.push(p(0.97));
    }
    const nock: Vec3 = [Math.min(tips[0][0], tips[1][0]) - 0.01 - 0.27 * q, 0, 0];
    s.tube([tips[0], nock, tips[1]], 0.0055, { color: '#efe6d2', ink: 0.35 }, { sides: 6 });
    return s.build();
  });
}
/** Where the string of a drawn bow is held, behind the grip. */
export const nockOf = (d: number): number => -0.1 - 0.17 * d - 0.01 - 0.27 * d;

const matrix = (s: Spot): THREE.Matrix4 => { const z = cross(s.x, s.y); return new THREE.Matrix4().set(s.x[0], s.y[0], z[0], s.at[0], s.x[1], s.y[1], z[1], s.at[1], s.x[2], s.y[2], z[2], s.at[2], 0, 0, 0, 1); };
const box = new THREE.BoxGeometry(1, 1, 1);

const One: React.FC<{ tool: Tool; frame: number; style: FigureStyle; camera: Vec3; light: Vec3; tint: string; art: Art; shadow: boolean }> = ({ tool, frame, style, camera, light, tint, art, shadow }) => {
  const flat = style === '2d';
  const own = useMemo(() => {
    const depth = cardDepth();
    const solid = solidMaterial({ shine: true, vertexColors: true, gloss: 0.12, rim: 0.08 });
    const line = inkMaterial();
    return {
      depth, solid, line,
      plain: withCardDepth(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), depth),
      edge: withCardDepth(line.material, depth),
      glint: withCardDepth(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), depth),
      sheathDepth: null as null | { d: CardDepth; plain: THREE.Material; edge: THREE.Material },
      lash: { g: null as THREE.BufferGeometry | null },
    };
  }, []);
  useEffect(() => () => { for (const m of [own.solid.material, own.plain, own.edge, own.glint]) m.dispose(); own.lash.g?.dispose(); }, [own]);
  const second = useMemo(() => { const d = cardDepth(); const line = inkMaterial(); return { d, plain: withCardDepth(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), d), edge: withCardDepth(line.material, d) }; }, []);
  useEffect(() => () => { second.plain.dispose(); second.edge.dispose(); }, [second]);

  const w = tool.weapon;
  const where = tool.whereAt(frame);
  const spot = tool.at(frame);
  const pose = tool.owner.actor.pose(frame);
  own.solid.fill.set(tint);
  own.plain.color.set(tint);
  second.plain.color.set(tint);
  const outlined = (art.ink ?? 1) > 0;
  own.line.width.value = art.ink ?? 1;
  own.edge.color.set(art.inkColor ?? INK);
  second.edge.color.set(art.inkColor ?? INK);

  const cam = useThree((q) => q.camera);
  const seen = (at: Vec3) => new THREE.Vector3(...at).applyMatrix4(cam.matrixWorldInverse).z;
  // In ink: before or behind the card of the one who holds it.
  const eye: Vec3 = norm([camera[0] - pose.root[0], 0, camera[2] - pose.root[2]]);
  // A weapon goes with the arm as everything people hold: when every hand on it is drawn behind the body, it is behind too.
  const far = flat && where.kind === 'hand' && heldBehind(pose, !tool.off && tool.heldByBoth(frame) > 0.5 ? ['L', 'R'] : [where.side], camera);
  const place = (d: CardDepth, at: Vec3, held: boolean, hidden = false) => {
    d.on.value = flat && held ? 1 : 0;
    const off = hidden ? cardOffset(pose) : 0.32 + (pose.nearer ?? 0);
    d.origin.value.set(pose.root[0] + eye[0] * off, pose.root[1] + 0.8, pose.root[2] + eye[2] * off);
    d.normal.value.set(...eye);
    const middle = mul(add(pose.hips, pose.torsoTop), 0.5);
    d.mid.value = seen(at);
    d.pull.value = !hidden && dot(sub(at, middle), eye) > -0.03 ? 0.07 : -0.07;
  };
  const held = where.kind === 'hand' || where.kind === 'worn';
  place(own.depth, add(spot.at, mul(spot.y, w.long * 0.3)), held, far);
  const body = (g: THREE.BufferGeometry, m: { plain: THREE.Material; edge: THREE.Material } = own) => (
    <>
      <mesh geometry={g} material={flat ? m.plain : own.solid.material} castShadow={shadow} receiveShadow={!flat} />
      {outlined && <mesh geometry={g} material={m.edge} />}
    </>
  );
  const color = tool.colors.color ?? w.color;
  const accent = tool.colors.accent ?? w.accent ?? tone(color, -0.3);
  const shape = shared(`weapon|${w.name}|${color}|${accent}`, () => weaponShape(w, tool.colors).build());

  // A light that runs along the metal as it turns.
  let glint: React.ReactNode = null;
  if (w.metal && w.wide && where.kind !== 'worn') {
    const half = norm(add(norm(light), norm(sub(camera, spot.at))));
    const u = 0.5 + 1.9 * (dot(half, spot.y) - 0.28);
    if (u > 0.02 && u < 0.98) {
      const y = lerp(w.metal[0], w.metal[1], u);
      const r = w.as === 'mace' || w.as === 'shield' ? 0.4 : 1;
      if (r === 1) glint = <mesh geometry={box} material={own.glint} position={[-(w.bend?.(y) ?? 0), y, 0]} rotation={[0, 0, 0.5]} scale={[w.wide * 1.55, 0.03 + 0.03 * Math.sin(u * Math.PI), 0.0145]} />;
    }
  }
  let lash: React.ReactNode = null;
  if (tool.lash) {
    own.lash.g?.dispose();
    const s = new Sculpt(1);
    s.tube(tool.lash(frame), (t) => 0.0128 - 0.006 * t, { color: w.accent ?? '#8a5a36', ink: 0.9 }, { sides: 7 });
    own.lash.g = s.build();
    // Before everything it winds itself round.
    place(second.d, add(spot.at, mul(spot.y, w.long)), held, far);
    second.d.pull.value = far ? -0.07 : 0.14;
    lash = body(own.lash.g, second);
  }
  const hand = art.hands ?? (art.arms || art.inkColor || INK);
  const big = clamp((art.handSize ?? 1) * Math.max(1, (art.limb ?? 1) * 0.85), 0.7, 1.4);
  const arms = tool.hand === 'L' ? [pose.armL, pose.armR] : [pose.armR, pose.armL];
  const grips = where.kind === 'hand' && art.arms !== false ? [0, ...(w.grip2 !== undefined && !tool.off && dist2(arms[1].end, add(spot.at, mul(spot.y, tool.secondAt(pose, spot)))) < 0.0009 && tool.heldByBoth(frame) > 0.5 ? [tool.secondAt(pose, spot)] : [])] : [];
  const m = matrix(spot);
  if (tool.worn) { const q = tool.sheathAt(frame); place(second.d, add(q.at, mul(q.y, w.long * 0.4)), true); if (second.d.pull.value > 0) second.d.pull.value += 0.05; }
  return (
    <group dispose={null}>
      <group matrix={m} matrixAutoUpdate={false}>
        {body(shape)}
        {w.as === 'bow' && body(bowShape(color, accent, tool.pull(frame)))}
        {glint}
        {grips.map((y) => <group key={y} position={[0, y, 0]}>{body(fist(hand, w.round, big))}</group>)}
      </group>
      {tool.worn && <group matrix={matrix(tool.sheathAt(frame))} matrixAutoUpdate={false}>{body(sheathShape(tool), second)}</group>}
      {lash}
    </group>
  );
};
const dist2 = (a: Vec3, b: Vec3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

const Styled: React.FC<{ tool: Tool; frame: number; style?: FigureStyle; shadow: boolean }> = ({ tool, frame, style, shadow }) => {
  const stage = useStage();
  const actor = tool.owner.actor;
  const kind = useFigureStyle(actor, style);
  const art = useMemo(() => dressedArt(actor.look, stage.art), [actor, stage.art]);
  if (tool.whereAt(frame).kind === 'gone') return null;
  return <One tool={tool} frame={frame} style={kind} camera={stage.camera} light={stage.light} tint={stage.tint} art={art} shadow={shadow} />;
};
/** Every weapon of a fight, of one fighter, or a list of them: `<Weapons of={fight} frame={f} />`. */
export const Weapons: React.FC<{ of: { arms: Tool[] } | Tool[]; frame: number; style?: FigureStyle; shadow?: boolean }> = ({ of, frame, style, shadow = true }) => (
  <>{(Array.isArray(of) ? of : of.arms).map((t, i) => <Styled key={i} tool={t} frame={frame} style={style} shadow={shadow} />)}</>
);
