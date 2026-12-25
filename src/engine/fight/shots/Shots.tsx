/** Draws shots: the gun in the hand, flash, smoke, bullet, empty cases, the hit, and the marks that stay. `<Shots of={[a, b]} frame={f} />`. */
import React, { useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useStage } from '../../Character';
import { cardOffset, heldBehind, INK, type Art } from '../../draw';
import { useFigureStyle, type FigureStyle } from '../../Figure';
import { handAt } from '../../hands';
import { add, clamp, dot, len, mul, norm, seeded, sub, type Vec3 } from '../../math';
import { inkMaterial, solidMaterial } from '../../solid/materials';
import { Sculpt } from '../../solid/sculpt';
import { dressedArt } from '../../wear';
import { cardDepth, fist, withCardDepth } from '../blades/DrawWeapons';
import { Flat } from '../effects/flat';
import { cross } from '../space';
import { checkShots } from './check';
import { bitsOf, casesOf, clothPuff, dustOf, flash, gunSmoke, leakOf, lit, missileAt, ricochet, sparksOf, tracer, waterOf } from './fly';
import type { Gunner, GunSpot } from './gunner';
import { bowShape, drumSculpt, GUN_COLORS, missileOf, type Gun, type MissileShape } from './guns';
import { bowStep } from '../blades/covers';
import { weaponOf, type WeaponColors } from '../blades/weapons';
import { markShape, MOUTH, mouth, reliefArrays, type MarkShape } from './marks';
import { partAt } from './react';
import { placeOf, type Landing, type Round, type Shot } from './shot';
import { Target, type Meet } from './target';

const kept = new Map<string, THREE.BufferGeometry>();
const shared = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => { let g = kept.get(key); if (!g) kept.set(key, (g = make())); return g; };
const matrixOf = (s: GunSpot): THREE.Matrix4 => { const z = cross(s.x, s.y); return new THREE.Matrix4().set(s.x[0], s.y[0], z[0], s.at[0], s.x[1], s.y[1], z[1], s.at[1], s.x[2], s.y[2], z[2], s.at[2], 0, 0, 0, 1); };
/** `<Struck>` has measured a model: everything that lies on it is drawn once more. */
const listeners = new Set<() => void>();
export const useMeasured = (): void => { const [, again] = useReducer((n: number) => n + 1, 0); useLayoutEffect(() => { listeners.add(again); return () => { listeners.delete(again); }; }, []); };

// ---------------------------------------------------------------- marks
/** Nothing is painted inside an opening. */
const flatMaterial = (() => { let m: THREE.MeshLambertMaterial | null = null; return () => {
  if (m) return m;
  m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 opening;\nvarying vec2 vOpening;\nvarying vec2 vMark;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpening = opening;\nvMark = position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vOpening;\nvarying vec2 vMark;${MOUTH}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vOpening.x > 0.0 && length(vMark) < mouthAt(vMark, vOpening.x, vOpening.y)) discard;');
  };
  return m;
}; })();
const reliefMaterial = (() => { let m: THREE.MeshLambertMaterial | null = null; return () => (m ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); })();
const shapes = new Map<string, MarkShape>();
/** A hole one can look through: in every pane, and in thin things that `<Struck>` draws itself. */
const opens = (l: Landing): boolean => (l.stuff.mark === 'glass' ? l.how === 'bullet' || l.how === 'bash' : l.how === 'bullet' && !!l.on?.plain && l.on.thin);
const shapeOf = (l: Landing): { key: string; shape: MarkShape } => {
  const variant = l.seed % 7;
  const o = { grain: l.on?.o.grain, behind: l.on?.o.behind, slant: l.slant ?? 0.4, long: l.long ? l.long / l.hole : undefined, open: opens(l) };
  const key = [l.stuff.name, l.how, variant, o.grain, o.behind, o.open, l.how === 'cut' || l.how === 'notch' ? `${o.slant.toFixed(2)}|${o.long?.toFixed(1)}` : ''].join('|');
  let shape = shapes.get(key);
  if (!shape) shapes.set(key, (shape = markShape(l.stuff, l.how, variant + 1, o)));
  return { key, shape };
};
function flatGeometry(m: MarkShape, inside?: (x: number, y: number) => number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // Long cracks end at the edge of the pane.
  const pos = inside ? m.flat.pos.slice() : m.flat.pos;
  if (inside) for (let i = 0; i < pos.length; i += 3) { const k = inside(pos[i], pos[i + 1]); pos[i] *= k; pos[i + 1] *= k; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(m.flat.col, 4));
  g.setAttribute('opening', new THREE.Float32BufferAttribute(Array.from({ length: (m.flat.pos.length / 3) * 2 }, (_, i) => (i % 2 ? m.open?.s : m.open?.r) ?? 0), 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: m.flat.pos.length }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  // All of them look out of the surface, or some would be lit from behind.
  const idx = m.flat.idx.slice();
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if ((pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[c] - pos[a]) * (pos[b + 1] - pos[a + 1]) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; }
  g.setIndex(idx);
  return g;
}
function standing(list: MarkShape['relief'], flutter?: (i: number) => Vec3): THREE.BufferGeometry {
  const { pos, col } = reliefArrays(list, flutter);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/** On the surface with the right slant: up stays up, and a shot from the side makes a longer hole. */
export function markMatrix(l: Landing, f: number): THREE.Matrix4 { const M = markLocal(l); if (!l.on) return M; const o = l.on.place(f); return new THREE.Matrix4().compose(new THREE.Vector3(...o.at), new THREE.Quaternion(...o.q), new THREE.Vector3(1, 1, 1)).multiply(M); }
/** The same in the space of the thing. */
function markLocal(l: Landing): THREE.Matrix4 {
  const m = l.on ? l.on.measured?.(l.local!.from, l.local!.dir) ?? l.local! : { at: l.at, normal: l.normal };
  const n = norm(m.normal);
  const d = l.on ? l.local!.dir : l.dir;
  const u0: Vec3 = Math.abs(n[1]) > 0.94 ? (Math.hypot(d[0], d[2]) > 0.05 ? norm([d[0], 0, d[2]]) : [0, 0, -1]) : [0, 1, 0];
  const y = norm(sub(u0, mul(n, dot(u0, n))));
  const x = cross(y, n);
  const p = sub(d, mul(n, dot(d, n)));
  const far = len(p);
  const s = l.how === 'bullet' || l.how === 'graze' ? clamp(1 / Math.max(0.3, Math.sqrt(1 - far * far)), 1, 1.7) - 1 : 0;
  const [px, py] = far > 1e-4 ? [dot(p, x) / far, dot(p, y) / far] : [1, 0];
  const S = l.hole;
  const X = add(mul(x, 1 + s * px * px), mul(y, s * px * py));
  const Y = add(mul(x, s * px * py), mul(y, 1 + s * py * py));
  const at = add(m.at, mul(n, 0.0012));
  return new THREE.Matrix4().set(X[0] * S, Y[0] * S, n[0] * S, at[0], X[1] * S, Y[1] * S, n[1] * S, at[1], X[2] * S, Y[2] * S, n[2] * S, at[2], 0, 0, 0, 1);
}
/**
 * The opening in a pane. It paints nothing, but it stands before the glass in the depth of the picture, and it is drawn just before the
 * pane: so the pane, its cracks and those of its neighbours are left out there, and what has been drawn behind stays as it is.
 */
const nothing = (() => { let m: THREE.MeshBasicMaterial | null = null; return () => (m ??= new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 })); })();
const Opening: React.FC<{ l: Landing; f: number; m: THREE.Matrix4; open: { r: number; s: number } }> = ({ l, f, m, open }) => {
  const cam = useThree((q) => q.camera);
  const g = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => g.dispose(), [g]);
  const n = new THREE.Vector3().setFromMatrixColumn(m, 2).normalize();
  const mid = new THREE.Vector3().setFromMatrixPosition(m);
  const eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
  const thick = l.on?.o.box ? Math.min(...l.on.o.box) : 0.03;
  // Every point comes toward the eye along its own line of sight, until it is before the pane: so it stays exactly in its ring, from behind too.
  const front = eye.clone().sub(mid).dot(n) >= 0;
  const before = (p: THREE.Vector3): THREE.Vector3 => { const v = eye.clone().sub(p); return p.addScaledVector(v, Math.min(0.5, ((front ? 0 : thick) + 0.0025) / Math.max(1e-4, Math.abs(v.dot(n))))); };
  // See-through things are drawn from far to near, by their middle: this one comes a hair before its pane.
  const pane = l.on ? new THREE.Vector3(...l.on.place(f).at) : mid.clone();
  const origin = pane.add(cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(l.on ? 0.02 : 0.6));
  const N = 40;
  const pos = [before(mid.clone()).sub(origin).toArray()];
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; const q = mouth(a, open.r, open.s) * 1.02; pos.push(before(new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q, 0).applyMatrix4(m)).sub(origin).toArray()); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos.flat(), 3));
  g.setIndex(Array.from({ length: N }, (_, i) => [0, i + 1, ((i + 1) % N) + 1]).flat());
  // The order goes by the middle of this ball, so it has to lie behind the middle of the pane, not at the hole.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 9);
  return <mesh geometry={g} material={nothing()} position={origin} frustumCulled={false} dispose={null} />;
};
const Mark: React.FC<{ l: Landing; f: number; order: number }> = ({ l, f, order }) => {
  const { key, shape } = shapeOf(l);
  const flap = useRef<THREE.BufferGeometry | null>(null);
  useEffect(() => () => flap.current?.dispose(), []);
  if (!shape.wide) return null;
  // A pane that has fallen out takes its holes along.
  if (l.stuff.mark === 'glass' && l.on && l.on.falls !== null && f >= l.on.falls) return null;
  const t = f - l.frame;
  const m = markMatrix(l, f);
  // Cracks run for two frames, and only over the pane.
  const box = l.stuff.mark === 'glass' ? l.on?.pane : undefined;
  let clip: string | undefined;
  let inside: ((x: number, y: number) => number) | undefined;
  if (box) {
    const back = new THREE.Matrix4().compose(new THREE.Vector3(...l.on!.place(f).at), new THREE.Quaternion(...l.on!.place(f).q), new THREE.Vector3(1, 1, 1)).invert().multiply(markMatrix(l, f));
    const mid = new THREE.Vector3().applyMatrix4(back);
    const wide = box.max.map((v, i) => v - box.min[i]);
    const thin = wide.indexOf(Math.min(...wide));
    inside = (x, y) => { const d = new THREE.Vector3(x, y, 0).applyMatrix4(back).sub(mid); let k = 1; for (let i = 0; i < 3; i++) { if (i === thin) continue; const v = d.getComponent(i); if (Math.abs(v) > 1e-6) k = Math.min(k, Math.max(0, ((v > 0 ? box.max[i] : box.min[i]) - mid.getComponent(i)) / v)); } return k; };
    clip = `${box.min.join()}|${box.max.join()}|${l.local!.at.map((v) => v.toFixed(4)).join()}`;
  }
  if (l.stuff.mark === 'glass' && t < 2) m.multiply(new THREE.Matrix4().makeScale(0.45 + 0.27 * t, 0.45 + 0.27 * t, 1));
  if (shape.flaps.length) {
    flap.current?.dispose();
    const beat = 0.25 + 1.1 * Math.exp(-t / 9);
    flap.current = standing(shape.flaps, (i) => [Math.sin(f * 0.7 + i * 1.9) * 0.14 * beat, Math.cos(f * 0.6 + i * 2.3) * 0.12 * beat, 0.45 + 0.5 * beat * Math.sin(f * 0.85 + i * 1.3 + l.seed)]);
  }
  return (
    <>
    {shape.open && l.stuff.mark === 'glass' && <Opening l={l} f={f} m={m} open={shape.open} />}
    <group matrix={m} matrixAutoUpdate={false} dispose={null}>
      <mesh geometry={shared(`flat|${key}|${clip ?? ''}`, () => flatGeometry(shape, inside))} material={flatMaterial()} renderOrder={4 + order * 0.001} />
      {shape.relief.length > 0 && <mesh geometry={shared(`up|${key}`, () => standing(shape.relief))} material={reliefMaterial()} renderOrder={5} />}
      {flap.current && shape.flaps.length > 0 && <mesh geometry={flap.current} material={reliefMaterial()} renderOrder={5} />}
    </group>
    </>
  );
};

// ---------------------------------------------------------------- the gun in the hand
const Held: React.FC<{ g: Gunner; f: number; style?: FigureStyle }> = ({ g, f, style }) => {
  const stage = useStage();
  const kind = useFigureStyle(g.actor, style);
  const flat = kind === '2d';
  const art: Art = useMemo(() => dressedArt(g.actor.look, stage.art), [g.actor, stage.art]);
  const cam = useThree((q) => q.camera);
  const own = useMemo(() => { const depth = cardDepth(); const line = inkMaterial(); return { depth, line, solid: solidMaterial({ shine: true, vertexColors: true, gloss: 0.12, rim: 0.08 }), plain: withCardDepth(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), depth), edge: withCardDepth(line.material, depth) }; }, []);
  useEffect(() => () => { own.solid.material.dispose(); own.plain.dispose(); own.edge.dispose(); }, [own]);
  const hold = g.gun.hold;
  // In its holster it is drawn with the person, and by the hand that draws it or puts it back.
  if (hold === 'mount' || !g.has(f)) return null;
  const pose = g.actor.pose(f);
  const lost = g.lostAt !== null && f >= g.lostAt.frame;
  const hand = handAt(g.actor, f, g.side, kind);
  const far: 'L' | 'R' = g.side === 'L' ? 'R' : 'L';
  const second = handAt(g.actor, f, far, kind);
  const up = g.up(f);
  const s = g.gunAt(f, hand);
  own.solid.fill.set(stage.tint); own.plain.color.set(stage.tint); own.line.width.value = art.ink ?? 1; own.edge.color.set(art.inkColor ?? INK);
  // In ink the gun takes the depth of the drawn card, before or behind it, like every weapon.
  const eye = norm([stage.camera[0] - pose.root[0], 0, stage.camera[2] - pose.root[2]]);
  const main = hold === 'bow' ? second : s.at;
  const hidden = flat && !lost && heldBehind(pose, hold === 'shoulder' && up > 0.5 ? ['L', 'R'] : [hold === 'bow' ? far : g.side], stage.camera);
  const d = own.depth;
  d.on.value = flat && !lost ? 1 : 0;
  const off = hidden ? cardOffset(pose) : 0.32 + (pose.nearer ?? 0);
  d.origin.value.set(pose.root[0] + eye[0] * off, pose.root[1] + 0.8, pose.root[2] + eye[2] * off);
  d.normal.value.set(...eye);
  d.mid.value = new THREE.Vector3(...main).applyMatrix4(cam.matrixWorldInverse).z;
  d.pull.value = hidden ? -0.07 : 0.07;
  const body = (geometry: THREE.BufferGeometry, key?: string) => (
    <React.Fragment key={key}>
      <mesh geometry={geometry} material={flat ? own.plain : own.solid.material} castShadow />
      {(art.ink ?? 1) > 0 && <mesh geometry={geometry} material={own.edge} />}
    </React.Fragment>
  );
  const skin = art.hands ?? (art.arms || art.inkColor || INK);
  const big = clamp((art.handSize ?? 1) * Math.max(1, (art.limb ?? 1) * 0.85), 0.7, 1.4);
  const c = g.colors;
  const k = g.gun.size ?? 1;
  const id = `${g.gun.name}|${k}|${c.metal}|${c.grip}|${c.light}`;
  const make = (fn?: (s: Sculpt, c: typeof GUN_COLORS) => void) => { const q = new Sculpt(k); fn?.(q, c); return q.build(); };
  const hands = art.arms !== false;
  if (hold === 'bow') {
    const way = norm(sub(second, hand));
    const aim = g.fired.length ? norm(sub(g.aimAt(f), second)) : way;
    const x = up > 0.3 ? aim : norm(add(mul(aim, up), [0.2, -0.5, 0.4]));
    const side = norm(cross(x, [0.02, 1, 0])); const y = norm(add(cross(side, x), mul(side, 0.22)));
    const spot: GunSpot = { at: second, x, y: norm(sub(y, mul(x, dot(y, x)))) };
    const near = g.fired.some((v) => f > v.frame && f < v.frame + 12);
    const u = g.fired.find((v) => f > v.frame && f < v.frame + 12);
    const pull = near ? 0.05 * Math.exp(-(f - u!.frame) / 2.5) * Math.cos((f - u!.frame) * 3) : up > 0.5 && g.holds(f) ? Math.max(0, len(sub(hand, second)) / k - 0.11) / 0.44 : 0;
    const q = bowStep(pull);
    const w = weaponOf('bow');
    const bow = shared(`shotbow|${k}|${g.paint.color}|${g.paint.accent}|${q}`, () => { const s = new Sculpt(k); bowShape(s, w, g.paint, q); return s.build(); });
    const arrow = missileOf('arrow');
    // From the hand that has taken it off the back it goes over into the other one.
    const start = g.takenOver(f);
    if (start < 1) spot.at = [0, 1, 2].map((i) => hand[i] + (second[i] - hand[i]) * start) as Vec3;
    return (
      <group dispose={null}>
        <group matrix={matrixOf(spot)} matrixAutoUpdate={false}>{body(bow)}{hands && body(fist(skin, 0.0165, big))}{up > 0.35 && g.holds(f) && <group position={[arrow.long - (0.11 + 0.44 * q) * k, 0.022, 0.014]}>{body(missileShape(g.gun, arrow))}</group>}</group>
        {hands && up > 0.4 && <group position={hand}>{body(fist(skin, 0.008, big))}</group>}
      </group>
    );
  }
  if (hold === 'throw') {
    if (!g.holds(f) || !g.gun.missile) return null;
    const m = g.missile!;
    const x = norm(add(mul(norm(sub(hand, pose.torsoTop)), 0.5), [0, 0.8, 0]));
    const y0: Vec3 = Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const spot: GunSpot = { at: add(hand, mul(x, m.grip)), x, y: norm(cross(cross(x, y0), x)) };
    return <group dispose={null}><group matrix={matrixOf(spot)} matrixAutoUpdate={false}>{body(missileShape(g.gun, m, g.paint))}</group>{hands && <group position={hand}>{body(fist(skin, 0.007, big))}</group>}</group>;
  }
  const slide = g.slideAt(f);
  const drum = g.gun.drum;
  const finger = g.finger(f);
  return (
    <group dispose={null}>
      <group matrix={matrixOf(s)} matrixAutoUpdate={false}>
        {body(shared(`gun|${id}`, () => make(g.gun.body)))}
        {g.gun.slide && <group position={[slide, 0, 0]}>{body(shared(`slide|${id}`, () => make(g.gun.slide)))}</group>}
        {drum && <group position={mul(drum.at, k)} rotation={[g.drumAt(f), 0, 0]}>{body(shared(`drum|${id}`, () => make((q) => drumSculpt(q, drum, c))))}</group>}
        {hands && !lost && <group position={[-0.012 * k, -0.012 * k, 0]} rotation={[0, 0, -0.18]}>{body(fist(skin, 0.0165, big))}</group>}
        {hands && !lost && body(shared(`finger|${skin}|${big}|${k}|${Math.round(finger * 4)}`, () => { const q = new Sculpt(k); const v = Math.round(finger * 4) / 4; const x = 0.052 - 0.015 * v; q.tube([[0.008, 0.016, -0.02], [x - 0.004, 0.021, -0.02], [x, 0.021, -0.006], [x - 0.003, 0.02, 0.008]], 0.0088 * big, { color: skin, ink: skin === INK ? 0 : 0.5 }, { sides: 8 }); return q.build(); }))}
        {hands && !lost && (hold === 'shoulder' || g.o.both) && len(sub(second, s.at)) < 0.5 && <group position={secondOn(s, second)} rotation={[0, 0, hold === 'shoulder' ? 1.45 : 0]}>{body(fist(skin, hold === 'shoulder' ? 0.0195 : 0.02, big))}</group>}
        {g.gun.name === 'crossbow' && g.holds(f) && <group position={[0.36 * k, 0.064 * k, 0]}>{body(missileShape(g.gun, missileOf('bolt')))}</group>}
      </group>
    </group>
  );
};
const secondOn = (s: GunSpot, p: Vec3): Vec3 => { const d = sub(p, s.at); return [dot(d, s.x), dot(d, s.y), dot(d, cross(s.x, s.y))]; };
const missileShape = (g: Gun, m: MissileShape, c: WeaponColors = {}): THREE.BufferGeometry => shared(`missile|${g.missile}|${m.long}|${c.color}|${c.accent}`, () => { const q = new Sculpt(1); m.body(q); return q.build(); });

// ---------------------------------------------------------------- everything together
const Things: React.FC<{ list: { m: THREE.Matrix4; g: THREE.BufferGeometry }[]; tint: string }> = ({ list, tint }) => {
  const own = useMemo(() => ({ solid: solidMaterial({ shine: true, vertexColors: true, gloss: 0.12, rim: 0.08 }), line: inkMaterial() }), []);
  useEffect(() => () => { own.solid.material.dispose(); own.line.material.dispose(); }, [own]);
  own.solid.fill.set(tint);
  own.line.width.value = 0.6;
  return <group dispose={null}>{list.map((t, i) => <group key={i} matrix={t.m} matrixAutoUpdate={false}><mesh geometry={t.g} material={own.solid.material} castShadow /><mesh geometry={t.g} material={own.line.material} /></group>)}</group>;
};
const caseShape = (r: number, long: number, color: string): THREE.BufferGeometry => shared(`case|${r}|${long}|${color}`, () => { const q = new Sculpt(1); q.tube([[-long / 2, 0, 0], [long / 2, 0, 0]], r, { color, ink: 0.35, shine: 0.9 }, { sides: 10 }); q.tube([[-long / 2 - r * 0.4, 0, 0], [-long / 2 + r * 0.5, 0, 0]], r * 1.14, { color: '#c98f33', ink: 0.3, shine: 0.7 }, { sides: 10 }); return q.build(); });

export interface ShotsProps {
  of: Shot | Shot[] | Record<string, Shot>; frame: number; style?: FigureStyle;
  /** Number of sparks, pieces and dust: 1 is usual, 0.5 is quiet. */ amount?: number;
  /** Leave out: the guns, when you draw your own; the marks; the empty cases. */ guns?: boolean; marks?: boolean; cases?: boolean;
  /** Height of the ground. Without it the ground of the one who shoots. */ ground?: (x: number, z: number) => number;
}
export const Shots: React.FC<ShotsProps> = ({ of, frame: f, style, amount = 1, guns = true, marks = true, cases = true, ground }) => {
  const stage = useStage();
  const cam = useThree((s) => s.camera);
  useMeasured();
  const list: Shot[] = Array.isArray(of) ? of : 'rounds' in of ? [of as Shot] : Object.values(of as Record<string, Shot>);
  const own = useMemo(() => {
    const paint = (more: object) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...more });
    return { near: new Flat(), far: new Flat(), glow: new Flat(), g: [new THREE.BufferGeometry(), new THREE.BufferGeometry(), new THREE.BufferGeometry()], paint: paint({}), shine: paint({ blending: THREE.AdditiveBlending }) };
  }, []);
  useEffect(() => () => { own.g.forEach((g) => g.dispose()); own.paint.dispose(); own.shine.dispose(); }, [own]);
  const told = useRef(false);
  if (!told.current) { told.current = true; for (const t of checkShots(list)) console.log(`SCENE CHECK | ${t}`); }
  const dir = new THREE.Vector3();
  cam.getWorldDirection(dir);
  const eye = stage.camera;
  const look: Vec3 = [eye[0] + dir.x, eye[1] + dir.y, eye[2] + dir.z];
  // `near` lies before the cards of drawn people, `far` close to walls and things.
  const [near, far, glow] = [own.near.begin(eye, look, 0.75, stage.tint), own.far.begin(eye, look, 0.05, stage.tint), own.glow.begin(eye, look, 0.8)];
  const gunners = [...new Set(list.map((s) => s.gunner).filter((g): g is Gunner => !!g))];
  const styleOf = (g: Gunner): FigureStyle => style ?? ((g.actor.style as FigureStyle | undefined) ?? stage.style ?? '2d');
  const spotAt = (r: Round, t: number): GunSpot | null => { if (r.gunner) return r.gunner.gunAt(t, handAt(r.gunner.actor, t, r.gunner.side, styleOf(r.gunner))); const at = r.muzzle?.(t); if (!at) return null; const x = r.way; const side = norm(cross(x, [0, 1, 0.001])); return { at, x, y: cross(side, x) }; };
  const muzzle = (r: Round, t: number): { at: Vec3; way: Vec3 } => { const s = spotAt(r, t)!; return r.gunner ? { at: add(s.at, add(mul(s.x, r.gun.muzzle[0]), mul(s.y, r.gun.muzzle[1]))), way: s.x } : { at: s.at, way: s.x }; };
  const flying: { m: THREE.Matrix4; g: THREE.BufferGeometry }[] = [];
  let light: { at: Vec3; k: number } = { at: [0, -50, 0], k: 0 };
  for (const s of list) {
    const floor = ground ?? s.floor;
    for (const r of s.rounds) {
      if (f < r.frame) continue;
      if (r.gun.missile) {
        // An arrow leaves from the string with its point before the bow, a bolt from the end of the crossbow, everything else from the hand.
        const what = r.gunner?.missile ?? missileOf(r.gun.missile);
        const palm = r.gunner && handAt(r.gunner.actor, r.frame, r.gunner.side, styleOf(r.gunner));
        const from = !palm ? r.from : r.gun.hold === 'throw' ? palm : r.gun.hold === 'bow' ? add(palm, mul(norm(sub(r.landings[0]?.at ?? r.past!, palm)), what.long)) : muzzle(r, r.frame).at;
        const p = missileAt(r, f, floor, from);
        const m = new THREE.Matrix4();
        const x = p.way; const side = norm(cross(x, [0, 1, 0.001])); const y = cross(side, x);
        m.copy(matrixOf({ at: p.at, x, y }));
        const back = what.long / 2;
        if (p.roll) m.multiply(new THREE.Matrix4().makeTranslation(-back, 0, 0)).multiply(new THREE.Matrix4().makeRotationZ(-p.roll)).multiply(new THREE.Matrix4().makeTranslation(back, 0, 0));
        flying.push({ m, g: missileShape(r.gun, what, r.gun.hold === 'throw' ? r.gunner?.paint : undefined) });
        continue;
      }
      if (f - r.frame > 60) continue;
      const m0 = muzzle(r, r.frame);
      const now = muzzle(r, Math.min(f, r.frame + 1));
      tracer(near, glow, r, f, m0.at);
      if (f < r.frame + 2) {
        const at = f < r.frame + 1 ? m0 : now;
        flash(near, glow, r, f, at.at, m0.way);
        if (r.gunner) { const p = r.gunner.actor.pose(f); lit(glow, r, f, at.at, [{ at: spotAt(r, f)!.at, r: 0.07 }, { at: p.headCenter, r: p.build.head }, { at: add(p.hips, mul(sub(p.torsoTop, p.hips), 0.75)), r: 0.17 }]); }
        const k = r.gun.flash * (f < r.frame + 1 ? 1 : 0.4);
        if (k > light.k) light = { at: add(at.at, mul(m0.way, r.gun.flash * 0.4)), k };
      }
      gunSmoke(near, r, f, (t) => muzzle(r, t).at, m0.way);
    }
    if (cases && f >= s.fire) for (const c of casesOf(s, f, spotAt)) flying.push({ m: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...c.turn, 'YXZ')).setPosition(...c.at), g: caseShape(c.r, c.long, c.color) });
    for (const l of s.landings) {
      if (f < l.frame) continue;
      if (l.who) {
        const at = partAt(l.who.who, l.who.part, l.frame);
        if (f - l.frame < 60) { if (l.stuff.name === 'armour') { sparksOf(near, glow, l, f, at, mul(l.dir, -1), l.dir, floor, amount); dustOf(near, l, f, at, mul(l.dir, -1), l.dir, amount * 0.6); } else clothPuff(near, l, f, at); }
        if (!l.who.part.includes('hat') || l.stuff.name === 'armour') tear(near, l, f, stage.camera);
        continue;
      }
      const p = placeOf(l, l.frame);
      const q = placeOf(l, f);
      const water = l.stuff.mark === 'rings';
      if (f - l.frame < 60) { sparksOf(far, glow, l, f, p.at, p.normal, p.dir, floor, amount); dustOf(far, l, f, p.at, p.normal, p.dir, amount); ricochet(far, l, f, p.at, p.normal, p.dir); if (water && !l.small) waterOf(far, l, f, p.at); }
      bitsOf(far, l, f, p.at, p.normal, p.dir, water ? () => p.at[1] - 0.02 : floor, amount);
      leakOf(far, l, f, q.at, q.normal, floor);
    }
  }
  return (
    <group>
      {marks && list.flatMap((s, i) => s.landings.map((l, j) => (f >= l.frame && !l.who && !l.lost ? <Mark key={`${i}-${j}`} l={l} f={f} order={i * 40 + j} /> : null)))}
      {guns && gunners.map((g, i) => <Held key={i} g={g} f={f} style={style} />)}
      <Things list={flying} tint={stage.tint} />
      <pointLight position={light.at} color="#ffb35c" intensity={light.k * 26} distance={6} decay={1.6} />
      <group dispose={null}>
        <mesh geometry={far.into(own.g[0])} material={own.paint} renderOrder={28} frustumCulled={false} visible={!far.empty} />
        <mesh geometry={near.into(own.g[1])} material={own.paint} renderOrder={31} frustumCulled={false} visible={!near.empty} />
        <mesh geometry={glow.into(own.g[2])} material={own.shine} renderOrder={32} frustumCulled={false} visible={!glow.empty} />
      </group>
    </group>
  );
};
/** A small tear in the clothes, or a dent in the armour, that goes along with the body. Seen only from the side on which it is. */
function tear(d: Flat, l: Landing, f: number, camera: Vec3): void {
  const s = l.who!;
  const p = s.who.pose(f);
  const was = s.who.pose(l.frame);
  const turn = p.torsoYaw - was.torsoYaw;
  const n: Vec3 = [-l.dir[0] * Math.cos(turn) - l.dir[2] * Math.sin(turn), 0, l.dir[0] * Math.sin(turn) - l.dir[2] * Math.cos(turn)];
  const helmet = s.part.includes('hat');
  const at = helmet ? add(p.headCenter, add(mul(norm(n), p.build.head * 0.55), [0, p.build.head * 0.72, 0])) : partAt(s.who, s.part, f);
  const eye = norm(sub(camera, at));
  if (n[0] * eye[0] + n[2] * eye[2] < -0.45) return;
  const q = seeded(l.seed * 7 + 1);
  const S = l.how === 'graze' ? 1.25 : 1;
  const out = add(at, mul(norm([n[0], 0, n[2]]), 0.03));
  if (l.stuff.name === 'armour') { d.disc(out, 0.024, '#2b2d33', 0.55, 0, 16).disc(d.off(out, 0.002, -0.004), 0.011, '#e6eaee', 0.95, 0.35, 12); return; }
  const a = q() * 1.2 - 0.6 + (l.how === 'graze' ? 0.2 : 1.1);
  const line = (x: number, y: number, long: number, w: number, c: string, k: number) => { const [u, v] = [Math.cos(a) * long, Math.sin(a) * long]; d.streak(d.off(out, x - u, y - v), d.off(out, x + u, y + v), w, c, k, 0.1); };
  line(0.004, -0.003, 0.021 * S, 0.0075, '#efe6d8', 0.95);
  line(0, 0, 0.019 * S, 0.0042, '#1c1518', 0.95);
  d.streak(d.off(out, 0, 0), d.off(out, 0.013, -0.011), 0.003, '#1c1518', 0.9, 0.1).streak(d.off(out, 0.002, 0.004), d.off(out, -0.011, 0.009), 0.003, '#efe6d8', 0.9, 0.1);
}

// ---------------------------------------------------------------- the thing that is hit
const PLAIN: Record<string, string> = { metal: '#8fa3ad', steel: '#5d646e', wood: '#a8733f', stone: '#a7a39c', brick: '#b5583c', plaster: '#ead9bc', cloth: '#d8c49a', tyre: '#2b2b30', barrel: '#3f7f8c', pipe: '#7c858f', lamp: '#fff3c4', armour: '#8d95a1', earth: '#8a6544', sand: '#dfc08a', snow: '#f2f7fc', water: '#5fb0d4', grass: '#7fa64b', leaves: '#5f9440' };
/** Draws a thing from `target()` where it is, with its marks in the right place. Children are your own model, made round its middle; without them it is a plain shape. */
export const Struck: React.FC<{ of: Target; frame: number; children?: React.ReactNode; ground?: (x: number, z: number) => number }> = ({ of: T, frame: f, children, ground }) => {
  const group = useRef<THREE.Group>(null);
  const own = children !== undefined && children !== null;
  T.plain = !own;
  useLayoutEffect(() => { listeners.forEach((again) => again()); }, [T, own]);
  useLayoutEffect(() => {
    const g = group.current;
    if (!g || !own || !T.marks.length) return undefined;
    // The real model is measured once, in its own space, so the place of a mark never depends on the frame.
    g.updateWorldMatrix(true, true);
    const back = g.matrixWorld.clone().invert();
    const ray = new THREE.Raycaster();
    const known = new Map<string, Meet | null>();
    const key = (p: Vec3, d: Vec3) => [...p, ...d].map((v) => v.toFixed(5)).join();
    for (const l of T.marks) {
      const { from, dir } = l.local!;
      const a = new THREE.Vector3(...from).applyMatrix4(g.matrixWorld);
      ray.set(a, new THREE.Vector3(...dir).transformDirection(g.matrixWorld));
      const hit = ray.intersectObject(g, true).find((h) => h.face && (h.object as THREE.Mesh).isMesh && h.object.visible && !(((h.object as THREE.Mesh).material as THREE.Material).side === THREE.BackSide));
      if (!hit) { known.set(key(from, dir), null); if (!T.shaped || !l.lost) console.log(`SCENE CHECK | the shot at frame ${l.frame} does not meet the model of "${T.name}": its mark would hang in the air. Move "aim", or the model, so that its middle is at 0.`); continue; }
      const p = hit.point.clone().applyMatrix4(back);
      if (T.stuff.mark === 'glass') {
        // How far the pane itself goes, for the cracks.
        const shape = (hit.object as THREE.Mesh).geometry as THREE.BufferGeometry;
        if (!shape.boundingBox) shape.computeBoundingBox();
        const b = shape.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, hit.object.matrixWorld));
        T.found = { min: b.min.toArray(), max: b.max.toArray() };
      }
      const n = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(back);
      if (n.dot(new THREE.Vector3(...dir)) > 0) n.negate();
      known.set(key(from, dir), { at: [p.x, p.y, p.z], normal: [n.x, n.y, n.z] });
    }
    T.measured = (p, d) => known.get(key(p, d)) ?? null;
    listeners.forEach((again) => again());
    return undefined;
  }, [T, own, T.marks.length]);
  const s = T.place(f);
  const falls = T.stuff.mark === 'glass' && T.o.box ? T.falls : null;
  const broken = falls !== null && f >= falls;
  const color = T.o.color ?? PLAIN[T.stuff.name] ?? '#9a948c';
  return (
    <>
      <group ref={group} position={s.at} quaternion={s.q}>
        {!broken && (own ? children : <Plain of={T} color={color} f={f} />)}
      </group>
      {broken && <Shards of={T} f={f} from={falls!} floor={ground ? ground(s.at[0], s.at[2]) : 0} />}
    </>
  );
};
const MOST = 24;
const blank = () => Array.from({ length: MOST }, () => new THREE.Vector4());
interface HoleUniforms { uHoles: { value: number }; uHoleX: { value: THREE.Vector4[] }; uHoleY: { value: THREE.Vector4[] }; uHoleR: { value: THREE.Vector4[] }; [k: string]: THREE.IUniform }
/** A thin thing with real holes in it: where a bullet went through, nothing is drawn. The last `MOST` of them; older ones stay dark. */
function cut(own: { m?: THREE.MeshStandardMaterial; u: HoleUniforms }, o: { color: string; glossy: boolean; cloth: boolean }, holes: Landing[]): THREE.MeshStandardMaterial {
  if (!own.m) {
    own.m = new THREE.MeshStandardMaterial({ roughness: o.glossy ? 0.42 : 0.92, metalness: o.glossy ? 0.35 : 0, side: o.cloth ? THREE.DoubleSide : THREE.FrontSide });
    own.m.customProgramCacheKey = () => 'holes';
    own.m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vThing;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvThing = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vThing;\nuniform int uHoles;\nuniform vec4 uHoleX[${MOST}];\nuniform vec4 uHoleY[${MOST}];\nuniform vec4 uHoleR[${MOST}];${MOUTH}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nfor (int i = 0; i < ${MOST}; i++) { if (i >= uHoles) break; vec2 q = vec2(dot(uHoleX[i], vec4(vThing, 1.0)), dot(uHoleY[i], vec4(vThing, 1.0))); if (length(q) < mouthAt(q, uHoleR[i].x, uHoleR[i].y)) discard; }`);
    };
  }
  own.m.color.set(o.color);
  const list = holes.slice(-MOST);
  own.u.uHoles.value = list.length;
  list.forEach((l, i) => { const e = markLocal(l).invert().elements; const { open } = shapeOf(l).shape; own.u.uHoleX.value[i].set(e[0], e[4], e[8], e[12]); own.u.uHoleY.value[i].set(e[1], e[5], e[9], e[13]); own.u.uHoleR.value[i].set(open?.r ?? 0, open?.s ?? 0, 0, 0); });
  return own.m;
}
const Plain: React.FC<{ of: Target; color: string; f: number }> = ({ of: T, color, f }) => {
  const { box, ball, drum } = T.o;
  const own = useMemo<{ m?: THREE.MeshStandardMaterial; u: HoleUniforms }>(() => ({ u: { uHoles: { value: 0 }, uHoleX: { value: blank() }, uHoleY: { value: blank() }, uHoleR: { value: blank() } } }), []);
  useEffect(() => () => own.m?.dispose(), [own]);
  const pane = T.stuff.name === 'glass';
  // A lamp shines until it is hit; then only the broken end in the socket is left.
  const lamp = T.stuff.name === 'lamp';
  const out = lamp && T.falls !== null && f >= T.falls;
  const glossy = ['metal', 'steel', 'barrel', 'pipe', 'armour'].includes(T.stuff.name);
  const paint = lamp ? <meshStandardMaterial color={out ? '#8d9aa0' : color} emissive={color} emissiveIntensity={T.light(f) * 1.4} roughness={0.2} side={THREE.DoubleSide} /> : pane ? <meshStandardMaterial color={T.o.color ?? '#cfe8f2'} transparent opacity={0.3} roughness={0.08} metalness={0.1} depthWrite={false} /> : <meshStandardMaterial color={color} roughness={glossy ? 0.42 : 0.92} metalness={glossy ? 0.35 : 0} side={T.stuff.name === 'cloth' ? THREE.DoubleSide : THREE.FrontSide} />;
  const holes = !pane && T.thin ? T.marks.filter((l) => l.frame <= f && opens(l) && !l.lost) : [];
  if (!pane && T.thin) return <mesh castShadow receiveShadow material={cut(own, { color, glossy, cloth: T.stuff.name === 'cloth' }, holes)}><boxGeometry args={box} /></mesh>;
  return <mesh castShadow={!pane} receiveShadow>{box ? <boxGeometry args={box} /> : ball ? <sphereGeometry args={out ? [ball, 9, 3, 0, Math.PI * 2, 0, 1.15] : [ball, 40, 24]} /> : drum ? <cylinderGeometry args={[drum[0], drum[0], drum[1], 44]} /> : <planeGeometry args={[0.01, 0.01]} />}{paint}</mesh>;
};
/** The pane falls out: pieces begin at the hole, turn, and lie on the ground. Some teeth stay in the frame. */
const Shards: React.FC<{ of: Target; f: number; from: number; floor: number }> = ({ of: T, f, from, floor }) => {
  const box = T.o.box!;
  const thin = box[0] <= box[2] ? 0 : 2;
  const [W, H] = [thin === 0 ? box[2] : box[0], box[1]];
  const last = T.marks.filter((m) => m.frame <= from).slice(-1)[0];
  const q0 = T.place(from);
  const tri = useMemo(() => {
    const cell = clamp(Math.sqrt((W * H) / 70), 0.05, 0.3);
    const [nx, ny] = [Math.max(2, Math.round(W / cell)), Math.max(2, Math.round(H / cell))];
    const r = seeded(from * 7 + 3);
    const pt = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: ny + 1 }, (_, j): [number, number] => [(i / nx - 0.5) * W + (i && i < nx ? (r() - 0.5) * cell * 0.8 : 0), (j / ny - 0.5) * H + (j && j < ny ? (r() - 0.5) * cell * 0.8 : 0)]));
    const out: { p: [number, number][]; stays: boolean; r: number[] }[] = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const [a, b, c, d] = [pt[i][j], pt[i + 1][j], pt[i + 1][j + 1], pt[i][j + 1]]; const flip = r() < 0.5; for (const t of flip ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const rim = t.filter((p) => Math.abs(Math.abs(p[0]) - W / 2) < 1e-6 || Math.abs(Math.abs(p[1]) - H / 2) < 1e-6).length; out.push({ p: t as [number, number][], stays: rim === 2 && r() < 0.6, r: [r(), r(), r(), r(), r()] }); } }
    return out;
  }, [T, from, W, H]);
  const g = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => g.dispose(), [g]);
  const hit: Vec3 = last?.local ? last.local.at : [0, 0, 0];
  const [hx, hy] = [thin === 0 ? hit[2] : hit[0], hit[1]];
  const push = last ? last.dir : [0, 0, 1];
  const pos: number[] = [];
  const m = new THREE.Quaternion(...q0.q);
  for (const s of tri) {
    const mx = (s.p[0][0] + s.p[1][0] + s.p[2][0]) / 3; const my = (s.p[0][1] + s.p[1][1] + s.p[2][1]) / 3;
    const t = s.stays ? 0 : Math.max(0, f - from - Math.hypot(mx - hx, my - hy) * 5 - s.r[0] * 2);
    const c = new THREE.Vector3(thin === 0 ? 0 : mx, my, thin === 0 ? mx : 0).applyQuaternion(m).add(new THREE.Vector3(...q0.at));
    const v = 0.008 + 0.022 * s.r[1];
    const rest = floor + 0.004 + 0.012 * s.r[2];
    const high = Math.max(0, c.y - rest);
    const down = Math.sqrt(high / 0.0052);
    const u = Math.min(t, down);
    const slide = u + (1 - Math.exp(-Math.max(0, t - down) / 4)) * 2.5;
    const at = new THREE.Vector3(c.x + push[0] * v * slide + (s.r[3] - 0.5) * 0.012 * slide, Math.max(rest, c.y - 0.0052 * u * u), c.z + push[2] * v * slide + (s.r[4] - 0.5) * 0.012 * slide);
    // On the ground they lie flat.
    const lie = t >= down && !s.stays ? Math.min(1, (t - down + 1) / 3) : 0;
    const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler((s.r[3] - 0.5) * 0.35 * u, (s.r[4] - 0.5) * 0.2 * u, (s.r[1] - 0.5) * 0.3 * u)).multiply(m);
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, s.r[0] * 6)).multiply(thin === 0 ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)) : new THREE.Quaternion());
    spin.slerp(flat, lie);
    for (const p of s.p) { const w = new THREE.Vector3(thin === 0 ? 0 : p[0] - mx, p[1] - my, thin === 0 ? p[0] - mx : 0).applyQuaternion(s.stays ? m : spin).add(at); pos.push(w.x, w.y, w.z); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const lines = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => lines.dispose(), [lines]);
  const edge: number[] = [];
  for (let i = 0; i < pos.length; i += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) edge.push(pos[i + a], pos[i + a + 1], pos[i + a + 2], pos[i + b], pos[i + b + 1], pos[i + b + 2]);
  lines.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
  return (
    <group dispose={null}>
      <mesh geometry={g} frustumCulled={false}><meshStandardMaterial color="#d6eef8" transparent opacity={0.5} roughness={0.08} metalness={0.15} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      <lineSegments geometry={lines} frustumCulled={false}><lineBasicMaterial color="#ffffff" transparent opacity={0.5} /></lineSegments>
    </group>
  );
};
