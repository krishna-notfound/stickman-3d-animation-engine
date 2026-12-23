/** What belongs to somebody who lies or sits: the blanket, the sling or cushion of a leg, and a plaster cast. Drawn with the figure. */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Actor, Pose } from './actor';
import { onCard } from './Character';
import { INK } from './draw';
import { add, lerp3, mul, sub, type Vec3 } from './math';
import type { Lying, Sheet } from './rest';

const ink = () => new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, toneMapped: false });
const V = (v: Vec3) => new THREE.Vector3(...v);

/** The cloth, and the same cloth a little larger in ink behind it. */
const Cloth: React.FC<{ sheet: Sheet }> = ({ sheet }) => {
  const own = useMemo(() => {
    const line = new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide, toneMapped: false });
    return { cloth: new THREE.BufferGeometry(), back: new THREE.BufferGeometry(), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), line };
  }, []);
  useEffect(() => () => { own.cloth.dispose(); own.back.dispose(); own.material.dispose(); own.line.dispose(); }, [own]);
  useMemo(() => {
    const { cloth, back } = own;
    const n = sheet.pos.length;
    if (cloth.getAttribute('position')?.array.length !== n) {
      cloth.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n), 3));
      cloth.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n), 3));
      cloth.setIndex(sheet.idx);
      back.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n), 3));
      back.setIndex(sheet.idx);
    }
    const P = cloth.getAttribute('position') as THREE.BufferAttribute;
    (P.array as Float32Array).set(sheet.pos);
    (cloth.getAttribute('color').array as Float32Array).set(sheet.color);
    cloth.computeVertexNormals();
    // The normals point out of the bed, whichever way round the cloth was laid.
    const N = cloth.getAttribute('normal') as THREE.BufferAttribute;
    const { rows, cols, core, pos } = sheet;
    let facing = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const k = i * cols + j; facing += N.getX(k) * (pos[k * 3] - core[i][0]) + N.getY(k) * (pos[k * 3 + 1] - core[i][1]) + N.getZ(k) * (pos[k * 3 + 2] - core[i][2]); }
    const out = facing < 0 ? -1 : 1;
    if (out < 0) {
      cloth.setIndex(Array.from({ length: sheet.idx.length / 3 }, (_, i) => [sheet.idx[i * 3], sheet.idx[i * 3 + 2], sheet.idx[i * 3 + 1]]).flat());
      for (let i = 0; i < n; i++) (N.array as Float32Array)[i] *= -1;
    }
    // The line stands out where the cloth ends: at the border sideways, elsewhere it stays under the cloth.
    const B = back.getAttribute('position').array as Float32Array;
    const at = (i: number, j: number): Vec3 => { const k = (i * cols + j) * 3; return [pos[k], pos[k + 1], pos[k + 2]]; };
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const k = i * cols + j;
      let p = sub(at(i, j), mul([N.getX(k), N.getY(k), N.getZ(k)], 0.011));
      const push = (from: Vec3) => { const d = sub(at(i, j), from); const l = Math.hypot(...d) || 1; p = add(p, mul(d, 0.013 / l)); };
      if (i === 0) push(at(3, j)); else if (i === rows - 1) push(at(rows - 2, j));
      if (j === 0) push(at(i, 1)); else if (j === cols - 1) push(at(i, cols - 2));
      B.set(p, k * 3);
    }
    for (const g of [cloth, back]) { for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).needsUpdate = true; g.computeBoundingSphere(); }
  }, [own, sheet]);
  return (
    <>
      <mesh geometry={own.cloth} material={own.material} castShadow receiveShadow />
      <mesh geometry={own.back} material={own.line} />
    </>
  );
};

/** A round bar from one point to another. */
const Bar: React.FC<{ from: Vec3; to: Vec3; r: number; r2?: number; color: string; line?: number; sides?: number }> = ({ from, to, r, r2 = r, color, line = 0.008, sides = 14 }) => {
  const d = V(sub(to, from));
  const long = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return (
    <group position={mul(add(from, to), 0.5)} quaternion={q}>
      <mesh castShadow receiveShadow><cylinderGeometry args={[r2, r, long, sides]} /><meshStandardMaterial color={color} roughness={0.7} /></mesh>
      <mesh><cylinderGeometry args={[r2 + line, r + line, long + line * 2, sides]} /><meshBasicMaterial color={INK} side={THREE.BackSide} toneMapped={false} /></mesh>
    </group>
  );
};
/** A box with round edges: every point of a fine box is pulled to the distance `r` from a smaller box inside. */
function softBox(size: Vec3, r: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(...size, 12, 12, 12);
  const [p, n] = [g.attributes.position, g.attributes.normal];
  const inner = new THREE.Vector3(...size).multiplyScalar(0.5).subScalar(r);
  const [v, core] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    core.copy(v).clamp(inner.clone().negate(), inner);
    v.sub(core).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, core.x + v.x * r, core.y + v.y * r, core.z + v.z * r);
  }
  g.computeBoundingSphere();
  return g;
}
const Pad: React.FC<{ at: Vec3; size: Vec3; turn: THREE.Quaternion; color: string }> = ({ at, size, turn, color }) => {
  const [g, big, line] = useMemo(() => [softBox(size, Math.min(...size) * 0.42), softBox([size[0] + 0.02, size[1] + 0.02, size[2] + 0.02], Math.min(...size) * 0.42 + 0.01), ink()], [size.join()]);
  useEffect(() => () => { g.dispose(); big.dispose(); line.dispose(); }, [g, big, line]);
  return <group position={at} quaternion={turn}><mesh geometry={g} castShadow receiveShadow><meshStandardMaterial color={color} roughness={0.95} /></mesh><mesh geometry={big} material={line} /></group>;
};

/** The frame over the bed with the sling, or the cushion under the leg. */
const LegRest: React.FC<{ l: Lying; near: (p: Vec3) => { position: Vec3; scale: number } }> = ({ l, near }) => {
  const s = l.up!;
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(l.D), new THREE.Vector3(0, 1, 0), V(l.D).cross(new THREE.Vector3(0, 1, 0))));
  const ankle = l.ankle[s];
  const side = sub(ankle, l.hips);
  const across = side[0] * l.V[0] + side[2] * l.V[2];
  if (l.hold === 'cushion') {
    const under = add(l.hips, add(mul(l.D, 0.52), mul(l.V, across)));
    const high = ankle[1] - l.top - 0.03;
    return <>{[0, 1].map((i) => <Pad key={i} at={[under[0], l.top + high * (0.25 + i * 0.44), under[2]]} size={[0.36 - i * 0.05, high * 0.52, 0.3]} turn={turn} color={i ? '#f6efe0' : '#e4a24a'} />)}</>;
  }
  const calf = lerp3(ankle, l.hips, 0.2);
  const top = Math.max(l.top + 1.15, ankle[1] + 0.5);
  const post = add(l.hips, add(mul(l.D, l.footEnd + 0.06), mul(l.V, across)));
  const metal = '#c3ccd8';
  const hook: Vec3 = [calf[0], top, calf[2]];
  const d = norm3(sub(ankle, calf));
  const strap = near(calf);
  return (
    <>
      <Bar from={[post[0], 0.04, post[2]]} to={[post[0], top + 0.05, post[2]]} r={0.022} color={metal} />
      <Bar from={[post[0], top, post[2]]} to={add(hook, mul(l.D, -0.1))} r={0.018} color={metal} />
      <Bar from={add(hook, [0, 0.02, 0])} to={add(hook, [0, -0.06, 0])} r={0.035} color="#8b93a6" />
      <Bar from={hook} to={[calf[0], calf[1] + 0.1, calf[2]]} r={0.006} color="#efe6d2" line={0.005} />
      <group position={strap.position} scale={strap.scale}>
        <Bar from={mul(d, -0.055)} to={mul(d, 0.055)} r={0.078} color="#e9dcc0" sides={24} />
        <Bar from={[0, 0.07, 0]} to={[0, 0.13, 0]} r={0.02} r2={0.008} color="#e9dcc0" />
      </group>
    </>
  );
};
const norm3 = (v: Vec3): Vec3 => mul(v, 1 / (Math.hypot(...v) || 1));

export const Bedding: React.FC<{ pose: Pose; actor: Actor; frame: number; camera: Vec3; /** The figure is a flat card. */ flat?: boolean }> = ({ pose, actor, frame, camera, flat }) => {
  const on = pose.rest?.on;
  const leg = on?.up === 'L' ? pose.legL : pose.legR;
  const foot = on?.up === 'L' ? pose.footL : pose.footR;
  return (
    <group>
      {pose.blanket && <Cloth sheet={pose.blanket.sheet} />}
      {pose.bed?.hold && <LegRest l={pose.bed} near={(p) => (flat ? onCard(actor, frame, camera, p) : { position: p, scale: 1 })} />}
      {on?.cast && !flat && (
        <>
          <Bar from={lerp3(leg.a, leg.mid, 0.86)} to={foot.ankle} r={0.055} color="#fbf7ee" sides={20} />
          <mesh position={foot.ankle} castShadow><sphereGeometry args={[0.058, 18, 14]} /><meshStandardMaterial color="#fbf7ee" roughness={0.95} /></mesh>
          <Bar from={foot.ankle} to={lerp3(foot.ankle, foot.toe, 0.85)} r={0.056} r2={0.05} color="#fbf7ee" sides={20} />
        </>
      )}
    </group>
  );
};
