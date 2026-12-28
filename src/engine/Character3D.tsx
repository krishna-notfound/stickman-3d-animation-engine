/** The 3D style: the same actor and the same look as `Character`, built as a solid figure that takes the scene's light. */
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { GearSolid } from './carry/Solid';
import { footShadow } from './aboard';
import { contactTexture, dressedFor, layOn, useStage, type CharacterProps } from './Character';
import { brushFor, INK, paintFace, towardViewer, type Art, type Look } from './draw';
import { soberly, type Build, type Pose } from './actor';
import { clamp, mul, wrapPi, type Vec3 } from './math';
import { Bedding } from './Bedding';
import { clothPainters, dressedArt, hatLine } from './wear';
import { trouserRadius } from './bands';
import { boxy, drape, limbFrame, partSculpt, torsoFrame, trailOf, wornParts, type Place, type WornPart } from './shape';
import { HeldSolid } from './held/HeldSolid';
import { buildGear, buildPigtail, buildSkull, buildTail, FACE_SPAN, pigtailAt, TAIL_AT } from './solid/head';
import { limbColors, makeLimbs, normals, poseLimbs, solidHand } from './solid/limbs';
import { inkMaterial, solidMaterial } from './solid/materials';
import { Sculpt } from './solid/sculpt';
import { buildOutfit, buildTorso, paintOutfit } from './solid/torso';

/** Shapes that depend only on the design are built once and shared by everyone who looks the same. */
const shapes = new Map<string, unknown>();
function shared<T>(key: string, make: () => T): T {
  if (!shapes.has(key)) shapes.set(key, make());
  return shapes.get(key) as T;
}

function design(look: Look, b: Build, art: Art, droop = 0) {
  const head = [b.head, b.headWide, b.headTall, b.headSquare].join();
  const ink = [art.ink, art.inkColor, art.shading].join();
  const { skin: _, blush: __, parts: ___, art: ____, wear: _____, ...worn } = look;
  const gearKey = JSON.stringify([worn, head, ink]);
  const sizes = [b.waist, b.chest, b.depth, b.torso, b.bodySquare, b.belly].join();
  const outfitKey = `${JSON.stringify([look.outfit, look.wear && clothPainters(look).length ? look.wear : 0])}|${sizes}|${ink}`;
  return {
    skull: shared(`skull|${head}`, () => buildSkull(b)),
    gear: shared(`gear|${gearKey}|${hatLine(look)}${droop ? `|${droop}` : ''}`, () => buildGear(look, b, art, droop)),
    tail: shared(`tail|${gearKey}`, () => buildTail(look, b)),
    pigtails: [-1, 1].map((k) => ({ k, shape: shared(`pigtail${k}|${gearKey}`, () => buildPigtail(look, b, k)) })),
    torso: shared(`torso|${sizes}`, () => buildTorso(b)),
    outfit: shared(`outfit|${outfitKey}`, () => buildOutfit(look, b, art)),
    cloth: shared(`cloth|${outfitKey}`, () => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 640;
      paintOutfit(c.getContext('2d')!, look, b, art);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    }),
    drop: shared('drop', () => new Sculpt(1).lathe([[0.001, 0.05], [0.006, 0.034], [0.015, 0.012], [0.0205, -0.006], [0.018, -0.02], [0.009, -0.029], [0.001, -0.031]], { color: '#8fd4ff', ink: 0.45 }, { sides: 16 }).build()),
  };
}

const geometries = new WeakMap<object, THREE.BufferGeometry>();
function partGeometry(w: WornPart, b: Build): THREE.BufferGeometry | null {
  const s = partSculpt(w, b);
  if (!s || s.empty) return null;
  let g = geometries.get(s);
  if (!g) geometries.set(s, (g = s.build()));
  return g;
}

/** A part that only has a 2D drawing: two cards, one behind the head or body and one in front, turned to the camera. */
const DrawnPart: React.FC<{ worn: WornPart; pose: Pose; art: Art; camera: Vec3; perMetre: number }> = ({ worn: w, pose, art, camera, perMetre }) => {
  const b = pose.build;
  const head = w.on === 'head';
  const span = head ? b.head * 5 : 1.5;
  const size = 2 ** clamp(Math.ceil(Math.log2(span * perMetre)), 5, 11);
  const cards = useMemo(() => [w.def.behind, w.def.draw].map((draw) => {
    if (!draw) return null;
    const c = document.createElement('canvas');
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return { draw, ctx: c.getContext('2d')!, map, material: new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.03, toneMapped: false, side: THREE.DoubleSide }) };
  }), [w]);
  useEffect(() => () => cards.forEach((c) => (c?.map.dispose(), c?.material.dispose())), [cards]);
  const at = head ? pose.headCenter : pose.hips;
  const view = Math.atan2(camera[0] - at[0], camera[2] - at[2]);
  const turn = wrapPi((head ? pose.headYaw : pose.torsoYaw) - view);
  const M = size / span;
  const F = torsoFrame(pose);
  const place = (az: number, h: number, off?: number) => {
    const p = w.info.on(az, h, off);
    if (head) {
      const tip = pose.headPitch * Math.cos(turn);
      const [x, z] = [p[0] * Math.cos(turn) + p[2] * Math.sin(turn), -p[0] * Math.sin(turn) + p[2] * Math.cos(turn)];
      return { x: x * b.head * M, y: -(p[1] * Math.cos(tip) - z * Math.sin(tip)) * b.head * M, z };
    }
    const q: Vec3 = [0, 1, 2].map((i) => F.x[i] * p[0] * F.fat + F.y[i] * p[1] * F.tall + F.z[i] * p[2] * F.fat) as Vec3;
    return { x: (q[0] * Math.cos(view) - q[2] * Math.sin(view)) * M, y: -q[1] * M, z: q[0] * Math.sin(view) + q[2] * Math.cos(view) };
  };
  return (
    <>
      {cards.map((c, i) => {
        if (!c) return null;
        if (c.ctx.canvas.width !== size) {
          c.map.dispose();
          c.ctx.canvas.width = c.ctx.canvas.height = size;
        }
        c.ctx.setTransform(1, 0, 0, 1, 0, 0);
        c.ctx.clearRect(0, 0, size, size);
        c.ctx.setTransform(1, 0, 0, 1, size / 2, size / 2);
        c.ctx.lineCap = c.ctx.lineJoin = 'round';
        c.draw(brushFor(c.ctx, w, { R: head ? b.head * M : M, line: 0.0225 * M * (art.ink ?? 1) || 1e-4, ink: art.inkColor ?? INK, pose, look: w.info.look, turn, at: place }));
        c.map.needsUpdate = true;
        const near = i ? (head ? b.head * 1.12 : Math.max(b.waist, b.depth) + (b.belly ?? 0) + 0.03) : -0.05;
        return (
          <mesh key={i} material={c.material} position={[at[0] + Math.sin(view) * near, at[1], at[2] + Math.cos(view) * near]} rotation={[0, view, head ? pose.headRoll : 0]} renderOrder={10 + i}>
            <planeGeometry args={[span, span]} />
          </mesh>
        );
      })}
    </>
  );
};

const V = (v: Vec3) => new THREE.Vector3(v[0], v[1], v[2]);

export const Character3D: React.FC<CharacterProps> = (props) => {
  const stage = useStage();
  const { actor, frame, shadow = true } = props;
  const camera = props.camera ?? stage.camera;
  const cam = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const height = useThree((s) => s.size.height * s.viewport.dpr);
  const pose = stage.serious ? soberly(actor.pose(frame)) : actor.pose(frame);
  const look = dressedFor(pose, props.look ?? actor.look);
  const b = pose.build;
  const art = useMemo<Art>(() => dressedArt(look, stage.art), [stage.art, look]);
  // A moustache that hangs is another shape. In eighths, so that each is built once.
  const droop = look.moustache ? Math.round(clamp(pose.face.droop ?? 0, 0, 1) * 8) / 8 : 0;
  const D = useMemo(() => design(look, b, art, droop), [look, b, art, droop]);
  const worn = useMemo(() => wornParts(look, b), [look, b]);
  const limbs = useMemo(() => makeLimbs(art), [art]);
  useEffect(() => () => limbs.dispose(), [limbs]);

  const own = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    const face = new THREE.CanvasTexture(canvas);
    face.colorSpace = THREE.SRGBColorSpace;
    face.anisotropy = 4;
    return {
      ctx: canvas.getContext('2d', { willReadFrequently: true })!,
      face,
      skin: solidMaterial({ map: face, gloss: 0.05, rim: 0.05, lift: 0.55 }),
      solid: solidMaterial({ shine: true, vertexColors: true, gloss: 0.1, rim: 0.05 }),
      cloth: solidMaterial({ map: D.cloth, gloss: 0.05, rim: 0.05 }),
      limb: solidMaterial({ shine: true, vertexColors: true, gloss: 0.1, rim: 0.06 }),
      line: inkMaterial(),
      skirts: new Map<object, THREE.BufferGeometry>(),
    };
  }, []);
  useEffect(() => () => {
    own.face.dispose();
    for (const g of own.skirts.values()) g.dispose();
    for (const m of [own.skin, own.solid, own.cloth, own.limb, own.line]) m.material.dispose();
  }, [own]);
  own.cloth.material.map = D.cloth;

  // The scene's real lights colour the figure, so only a tint given directly to this character is applied.
  own.line.width.value = art.ink ?? 1;
  own.line.material.color.set(art.inkColor ?? INK);
  const lit = (m: (typeof own)['skin']) => {
    m.shade.value = clamp(art.shading ?? 1, 0, 1);
    m.material.color.set(props.tint ?? '#ffffff');
    m.fill.set(props.tint ?? stage.tint);
    // Faces need the most help in the dark; clothes and limbs may stay a little deeper.
    m.floor.value = (stage.readable ?? 0) * (m === own.skin ? 1 : 0.6);
  };
  for (const m of [own.skin, own.solid, own.cloth, own.limb]) lit(m);

  // Face picture: redrawn only when the expression or its size on screen changes.
  const away = Math.max(0.35, Math.hypot(camera[0] - pose.headCenter[0], camera[1] - pose.headCenter[1], camera[2] - pose.headCenter[2]) - b.head);
  const perMetre = props.sharpness ?? height / (2 * away * Math.tan((cam.fov * Math.PI) / 360));
  const [wide, tall] = [b.headWide ?? 1, b.headTall ?? 1];
  const want = 2 * FACE_SPAN * b.head * perMetre * 1.15;
  const size = 2 ** clamp(Math.ceil(Math.log2(want)), 5, 11);
  const f = pose.face;
  const drawn = useRef('');
  const key = [size, f.eyes, f.mouth, f.talking, f.blink, ...[f.brow, f.browTilt, f.gazeX, f.gazeY, f.mouthOpen, f.tears ?? 0].map((x) => x.toFixed(2)), (f.weep ?? 0).toFixed(2), Math.max(f.tears ?? 0, f.weep ?? 0) > 0.05 ? frame : 0, look.skin, look.blush, !!look.beard, f.lips && 'cheeks' in f.lips ? JSON.stringify(f.lips) : '', JSON.stringify(look.face), b.head, wide, tall].join('|');
  if (drawn.current !== key) {
    drawn.current = key;
    const c = own.ctx.canvas;
    const [cw, ch] = [Math.round(size * wide), Math.round(size * tall)];
    if (c.width !== cw || c.height !== ch) {
      own.face.dispose();
      c.width = cw;
      c.height = ch;
    }
    const R = size / 2 / FACE_SPAN;
    own.ctx.setTransform(1, 0, 0, 1, 0, 0);
    own.ctx.fillStyle = look.skin ?? '#fffaf6';
    own.ctx.fillRect(0, 0, cw, ch);
    own.ctx.setTransform(1, 0, 0, 1, cw / 2, ch / 2);
    own.ctx.lineCap = own.ctx.lineJoin = 'round';
    paintFace(own.ctx, {
      face: f, look, R, line: (0.0225 / b.head) * R, lit: 1, bare: true, frame,
      at: (az, el, r = 1) => {
        const d: Vec3 = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
        const k = R * r * boxy(d, b.headSquare ?? 0);
        return { x: d[0] * k * wide, y: -d[1] * k * tall, z: d[2] };
      },
    });
    own.face.needsUpdate = true;
  }

  // Under a jacket that is nearly on, the sleeves of the shirt are pressed flat.
  const pressed = art.sleeves && pose.held?.some((h) => h.kind === 'clothes' && h.shows(frame) && Math.min(...Object.values(h.at(frame, '3d').inside)) > 0.9);
  poseLimbs(limbs, pose, pressed ? { ...art, sleeves: { ...art.sleeves!, wide: 0.8 } } : art);
  const F = torsoFrame(pose);
  const body = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(F.x), V(F.y), V(F.z)));
  const outlined = (art.ink ?? 1) > 0;
  const view = Math.atan2(camera[0] - pose.headCenter[0], camera[2] - pose.headCenter[2]);
  const real = wrapPi(pose.headYaw - view);
  const headYaw = pose.headYaw + (towardViewer(real) - real) * clamp(art.cheat ?? 1, 0, 1);
  const head = new THREE.Euler(pose.headPitch, headYaw, pose.headRoll, 'YXZ');
  const lag = pose.hairLag;
  const sweat = clamp(f.sweat, 0, 1);
  const slide = (pose.frame * 0.012) % 0.3;

  const part = (g: THREE.BufferGeometry | null, m: THREE.Material) => g && (
    <>
      <mesh geometry={g} material={m} castShadow={shadow} receiveShadow />
      {outlined && <mesh geometry={g} material={own.line.material} />}
    </>
  );
  /** Custom parts: a component, a sculpted shape, or a 2D drawing standing up as a card. */
  const inv = new THREE.Matrix4().compose(V(pose.hips), body, new THREE.Vector3(F.fat, F.tall, F.fat)).invert();
  const hanging = drape(pose, F, trouserRadius(art));
  // The cape and scarf of a rider fall and blow by themselves.
  const trail = trailOf(pose, F);
  /** This character's own copy of a skirt, laid over the legs for this frame. */
  const draped = (w: WornPart): THREE.BufferGeometry | null => {
    const s = partSculpt(w, b);
    if (!s?.hangs && !(s?.trails && trail)) return null;
    let g = own.skirts.get(s);
    const { pos, idx, pieces } = s.mesh();
    if (!g) {
      g = partGeometry(w, b)!.clone();
      own.skirts.set(s, g);
    }
    const P = g.getAttribute('position') as THREE.BufferAttribute;
    const N = g.getAttribute('normal') as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (const p of pieces) {
      const blown = p.trail && trail ? trail(p.trail) : null;
      if (p.hang || p.trail) for (let i = p.v0; i < p.v1; i++) {
        const q: Vec3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        if (!p.hang && !blown) { P.setXYZ(i, ...q); continue; }
        v.fromArray(p.hang ? hanging(q).at : blown!(q)).applyMatrix4(inv);
        P.setXYZ(i, v.x, v.y, v.z);
      }
    }
    // The waist, buttons and trims keep their own normals.
    const kept = Float32Array.from(N.array);
    normals(P.array as Float32Array, N.array as Float32Array, idx);
    for (const p of pieces) if (!p.hang && !(p.trail && trail)) (N.array as Float32Array).set(kept.subarray(p.v0 * 3, p.v1 * 3), p.v0 * 3);
    P.needsUpdate = N.needsUpdate = true;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6);
    return g;
  };
  const mine = (on: Place) => worn.filter((w) => w.on === on).map((w, i) => {
    const { Solid, move, pivot } = w.def;
    if (Solid) return <Solid key={i} frame={frame} pose={pose} part={w.info} size={b.head} />;
    const g = (on === 'body' && draped(w)) || partGeometry(w, b);
    if (!g) return null;
    // A cape that blows by itself does not swing as a whole.
    if (!move || (trail && partSculpt(w, b)?.trails)) return <React.Fragment key={i}>{part(g, own.solid.material)}</React.Fragment>;
    const c = mul(pivot?.(w.info) ?? [0, 0, 0], on === 'head' ? b.head : 1);
    return (
      <group key={i} position={c} rotation={move({ frame, lag, pose })}>
        <group position={mul(c, -1)}>{part(g, own.solid.material)}</group>
      </group>
    );
  });
  return (
    <group dispose={null}>
      <mesh geometry={limbs} material={own.limb.material} castShadow={shadow} receiveShadow />
      {outlined && limbColors(art).some((c) => c.ink > 0) && <mesh geometry={limbs} material={own.line.material} />}
      {(['hand', 'foot'] as const).map((on) => (worn.some((w) => w.on === on) ? (['L', 'R'] as const).map((s) => {
        const L = limbFrame(pose, on, s, on === 'hand' ? solidHand(pose, s) : undefined);
        return <group key={on + s} position={L.at} quaternion={new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(L.x), V(L.y), V(L.z)))}>{mine(on)}</group>;
      }) : null))}
      {worn.map((w, i) => (w.on === 'hand' || w.on === 'foot' || w.def.Solid || w.def.sculpt ? null : <DrawnPart key={i} worn={w} pose={pose} art={art} camera={camera} perMetre={perMetre} />))}
      <group position={pose.hips} quaternion={body} scale={[F.fat, F.tall, F.fat]}>
        {part(D.torso, own.cloth.material)}
        {part(D.outfit, own.solid.material)}
        {mine('body')}
      </group>
      {!!look.carry?.length && <GearSolid look={look} pose={pose} draw={(g) => part(g, own.solid.material)} />}
      {pose.held?.map((h, i) => h.shows(frame) && <HeldSolid key={i} held={h} pose={pose} look={look} art={art} line={own.line.material} setup={lit} shadow={shadow} headYaw={headYaw} />)}
      {(pose.blanket || pose.bed) && <Bedding pose={pose} actor={actor} frame={frame} camera={camera} />}
      <group position={pose.headCenter} rotation={head} scale={1 + pose.headPop} visible={!pose.blanket?.hides}>
        {part(D.skull, own.skin.material)}
        {part(D.gear, own.solid.material)}
        {mine('head')}
        {D.tail && (
          <group position={[TAIL_AT[0] * b.head * wide, TAIL_AT[1] * b.head * tall, TAIL_AT[2] * b.head * wide]} rotation={[lag * 1.1 - Math.min(0, pose.headPitch) * 0.5, 0, lag * 0.25]}>
            {part(D.tail, own.solid.material)}
          </group>
        )}
        {D.pigtails.map(({ k, shape }) => { const p = pigtailAt(k); return shape && (
          <group key={k} position={[p[0] * b.head * wide, p[1] * b.head * tall, p[2] * b.head * wide]} rotation={[-Math.min(0, pose.headPitch) * 0.5, 0, lag * 0.5 + k * Math.abs(lag) * 0.4]}>{part(shape, own.solid.material)}</group>
        ); })}
        {sweat > 0.05 && (
          <group position={[b.head * 0.78 * wide, b.head * (0.42 - slide) * tall, b.head * 0.68 * wide]} scale={sweat * 1.15}>{part(D.drop, own.solid.material)}</group>
        )}
      </group>
      {[pose.footL, pose.footR].map((foot, i) => {
        const { at, up, fade } = footShadow(foot, pose.root);
        return (
          <mesh key={i} position={at} quaternion={layOn(up)} renderOrder={1}>
            <planeGeometry args={[0.3, 0.22]} />
            <meshBasicMaterial map={contactTexture()} transparent opacity={0.6 * fade} depthWrite={false} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};
