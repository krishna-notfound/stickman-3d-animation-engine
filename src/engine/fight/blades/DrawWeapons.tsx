/** Draws weapons in ink and solid: in the hand with the fingers round the grip, in the sheath, in the air and on the ground. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useStage } from '../../Character';
import { cardOffset, heldBehind, INK, type Art } from '../../draw';
import { useFigureStyle, type FigureStyle } from '../../Figure';
import { goesWith } from '../../hands';
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math';
import { inkMaterial, solidMaterial } from '../../solid/materials';
import { curve, Sculpt, tone } from '../../solid/sculpt';
import { dressedArt } from '../../wear';
import { cross } from '../space';
import type { Spot } from './space';
import type { Tool } from './tool';
import { weaponShape } from './weapons';
import { bowSculpt, bowStep, sheathSculpt } from './covers';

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
  return shared(`sheath|${w.name}|${tool.colors.color ?? w.sheath!.color}|${tool.colors.accent ?? w.sheath!.accent}`, () => { const s = new Sculpt(w.scale ?? 1); sheathSculpt(s, w, tool.colors); return s.build(); });
}
function bowShape(color: string, accent: string, d: number): THREE.BufferGeometry {
  const q = bowStep(d);
  return shared(`bow|${color}|${accent}|${q}`, () => { const s = new Sculpt(1); bowSculpt(s, color, accent, q); return s.build(); });
}
/** Where the string of a drawn bow is held, behind the grip. */
export const nockOf = (d: number): number => -0.1 - 0.17 * d - 0.01 - 0.27 * d;

const matrix = (s: Spot): THREE.Matrix4 => { const z = cross(s.x, s.y); return new THREE.Matrix4().set(s.x[0], s.y[0], z[0], s.at[0], s.x[1], s.y[1], z[1], s.at[1], s.x[2], s.y[2], z[2], s.at[2], 0, 0, 0, 1); };
const box = new THREE.BoxGeometry(1, 1, 1);
/** From the space of a gun, barrel to +X, into that of a weapon. */
const ACROSS = new THREE.Quaternion(Math.SQRT1_2, Math.SQRT1_2, 0, 0);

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
      lash: { g: null as THREE.BufferGeometry | null, shine: null as THREE.BufferGeometry | null },
    };
  }, []);
  useEffect(() => () => { for (const m of [own.solid.material, own.plain, own.edge, own.glint]) m.dispose(); own.lash.g?.dispose(); own.lash.shine?.dispose(); }, [own]);
  const second = useMemo(() => { const d = cardDepth(); const line = inkMaterial(); return { d, plain: withCardDepth(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), d), edge: withCardDepth(line.material, d) }; }, []);
  useEffect(() => () => { second.plain.dispose(); second.edge.dispose(); }, [second]);
  /** The light on a band of steel, always before its dark line. */
  const bright = useMemo(() => { const d = cardDepth(); return { d, plain: withCardDepth(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), d) }; }, []);
  useEffect(() => () => bright.plain.dispose(), [bright]);

  const w = tool.weapon;
  const where = tool.whereAt(frame);
  const grip = tool.at(frame);
  // A weapon of an own class may not know how to stay outside of a body.
  const spot = tool.outside?.(grip, frame) ?? grip;
  const owner = tool.ownerAt(frame);
  const pose = owner.actor.pose(frame);
  const second2 = tool.heldByBoth(frame);
  own.solid.fill.set(tint);
  own.plain.color.set(tint);
  second.plain.color.set(tint);
  bright.plain.color.set(tint);
  const outlined = (art.ink ?? 1) > 0;
  own.line.width.value = art.ink ?? 1;
  own.edge.color.set(art.inkColor ?? INK);
  second.edge.color.set(art.inkColor ?? INK);

  const cam = useThree((q) => q.camera);
  const seen = (at: Vec3) => new THREE.Vector3(...at).applyMatrix4(cam.matrixWorldInverse).z;
  // In ink: before or behind the card of the one who holds it.
  const eye: Vec3 = norm([camera[0] - pose.root[0], 0, camera[2] - pose.root[2]]);
  // A weapon goes with the arm as everything people hold: when every hand on it is drawn behind the body, it is behind too.
  const far = flat && where.kind === 'hand' && heldBehind(pose, !tool.offAt(frame) && second2 > 0.5 ? ['L', 'R'] : [where.side], camera);
  const place = (d: CardDepth, at: Vec3, held: boolean, hidden = false, p = pose, e = eye) => {
    d.on.value = flat && held ? 1 : 0;
    const off = hidden ? cardOffset(p) : 0.32 + (p.nearer ?? 0);
    d.origin.value.set(p.root[0] + e[0] * off, p.root[1] + 0.8, p.root[2] + e[2] * off);
    d.normal.value.set(...e);
    const middle = mul(add(p.hips, p.torsoTop), 0.5);
    d.mid.value = seen(at);
    d.pull.value = !hidden && dot(sub(at, middle), e) > -0.03 ? 0.07 : -0.07;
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
    own.lash.shine?.dispose();
    own.lash.shine = null;
    const s = new Sculpt(1);
    const line = tool.lash(frame).map((p) => tool.out(p, frame));
    if (w.ribbon && flat) {
      // In ink a band this thin breaks into dashes when its line is drawn round it. So it is a dark line with a light one lying on it, a little nearer to the viewer.
      s.tube(line, (t) => 0.0185 - 0.006 * t, { color: art.inkColor ?? INK, ink: 0 }, { sides: 8 });
      const light1 = new Sculpt(1);
      light1.tube(line, (t) => 0.0102 - 0.0035 * t, { color: w.accent ?? '#dfe6ee', ink: 0 }, { sides: 8 });
      own.lash.shine = light1.build();
    }
    if (w.ribbon && !flat) {
      // Flat steel bends only one way: its broad side stands across the plane it curves in. Never quite edge on, or it would vanish.
      let n: Vec3 = [0, 0, 0];
      for (let i = 2; i < line.length; i++) n = add(n, cross(sub(line[i - 1], line[i - 2]), sub(line[i], line[i - 1])));
      const up = norm(add(Math.hypot(...n) < 1e-6 ? [0, 0, 1] : norm(n), [0.12, 0.3, 0.12]));
      s.tube(line, (t) => 0.0052 - 0.002 * t, { color: w.accent ?? '#dfe6ee', ink: 0.7, shine: 0.9 }, { sides: 8, flat: w.ribbon / 0.0052, up });
    } else if (!w.ribbon) s.tube(line, (t) => 0.0128 - 0.006 * t, { color: w.accent ?? '#8a5a36', ink: 0.9 }, { sides: 7 });
    own.lash.g = s.build();
    // Before everything it winds itself round.
    place(second.d, add(spot.at, mul(spot.y, w.long)), held, far);
    second.d.pull.value = far ? -0.07 : 0.14;
    lash = w.ribbon && flat ? <><mesh geometry={own.lash.g} material={second.plain} castShadow={shadow} /><mesh geometry={own.lash.shine!} material={bright.plain} /></> : body(own.lash.g, second);
    if (w.ribbon && flat) { place(bright.d, add(spot.at, mul(spot.y, w.long)), held, far); bright.d.pull.value = second.d.pull.value + 0.03; }
  }
  const hand = art.hands ?? (art.arms || art.inkColor || INK);
  const big = clamp((art.handSize ?? 1) * Math.max(1, (art.limb ?? 1) * 0.85), 0.7, 1.4);
  const arms = tool.handOn(frame) === 'L' ? [pose.armL, pose.armR] : [pose.armR, pose.armL];
  const reach = tool.secondAt(pose, spot, frame);
  const grips = where.kind === 'hand' && art.arms !== false ? [tool.slipAt(frame), ...(w.grip2 !== undefined && !tool.offAt(frame) && dist2(arms[1].end, add(spot.at, mul(spot.y, reach))) < 0.0009 && second2 > 0.5 ? [reach] : [])] : [];
  const m = matrix(spot);
  // The scabbard stays on the one who had it first.
  if (tool.worn && !tool.place) { const q = tool.outside(tool.sheathAt(frame), frame); const h = tool.home === owner ? pose : tool.home.actor.pose(frame); place(second.d, add(q.at, mul(q.y, w.long * 0.4)), true, false, h, h === pose ? eye : norm([camera[0] - h.root[0], 0, camera[2] - h.root[2]])); if (second.d.pull.value > 0) second.d.pull.value += 0.05; }
  return (
    <group dispose={null} userData={held ? goesWith(owner.actor, frame) : goesWith((f) => tool.out(tool.at(f).at, f), frame)}>
      <group matrix={m} matrixAutoUpdate={false}>
        {body(shape)}
        {w.as === 'bow' && body(bowShape(color, accent, tool.pull(frame)))}
        {glint}
        {grips.map((y) => (w.gun
          // The grip of a gun stands across its barrel; the second hand lies round the wood below it.
          ? <group key={y} position={y ? [(w.mid ?? 0) * 0.6, y, 0] : [-0.012, -0.012, 0]} quaternion={ACROSS}><group rotation={[0, 0, y ? 1.45 : -0.18]}>{body(fist(hand, w.round, big))}</group></group>
          : <group key={y} position={[0, y, 0]}>{body(fist(hand, w.round, big))}</group>))}
      </group>
      {tool.worn && !tool.place && <group matrix={matrix(tool.outside(tool.sheathAt(frame), frame))} matrixAutoUpdate={false}>{body(sheathShape(tool), second)}</group>}
      {lash}
    </group>
  );
};
const dist2 = (a: Vec3, b: Vec3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

const Styled: React.FC<{ tool: Tool; frame: number; style?: FigureStyle; shadow: boolean }> = ({ tool, frame, style, shadow }) => {
  const stage = useStage();
  const actor = tool.ownerAt(frame).actor;
  const kind = useFigureStyle(actor, style);
  const art = useMemo(() => dressedArt(actor.look, stage.art), [actor, stage.art]);
  if (tool.whereAt(frame).kind === 'gone' || (actor.hidden(frame) && tool.inHand(frame))) return null;
  // What hangs on the design is drawn with the person, scabbard and all.
  if (tool.place && (tool.whereAt(frame).kind === 'worn' || (kind === '2d' && tool.coverState(frame).run !== undefined))) return null;
  return <One tool={tool} frame={frame} style={kind} camera={stage.camera} light={stage.light} tint={stage.tint} art={art} shadow={shadow} />;
};
/** Every weapon of a fight, of one fighter, or a list of them: `<Weapons of={fight} frame={f} />`. */
export const Weapons: React.FC<{ of: { arms: Tool[] } | Tool[]; frame: number; style?: FigureStyle; shadow?: boolean }> = ({ of, frame, style, shadow = true }) => (
  <>{(Array.isArray(of) ? of : of.arms).map((t, i) => <Styled key={i} tool={t} frame={frame} style={style} shadow={shadow} />)}</>
);
