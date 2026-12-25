/** Measures worn weapons in numbers: how deep the scabbard and the grip are inside trunk, head, arms, legs and ground, over many bodies, clothes and movements. */
import { Actor, type Pose } from '../src/engine/actor.ts';
import { character, type CharacterDesign } from '../src/engine/design.ts';
import { gearIn } from '../src/engine/carry/places.ts';
import { beanOf, torsoFrame } from '../src/engine/shape.ts';
import { limbPath } from '../src/engine/bands.ts';
import { add, clamp, dot, len, lerp3, mul, sub, type Vec3 } from '../src/engine/math.ts';
import { coverOf } from '../src/engine/fight/blades/covers.ts';

export type Hit = { what: string; deep: number; s: number };
const seg = (p: Vec3, a: Vec3, b: Vec3) => { const d = sub(b, a); const t = clamp(dot(sub(p, a), d) / Math.max(1e-9, dot(d, d)), 0, 1); return len(sub(p, add(a, mul(d, t)))); };
/** Deepest entry of every carried thing into everything of the body. Positive numbers are inside, in metres. `blade` measures what is in the hand instead. */
export function inside(a: Actor, f: number, o: { ground?: number } = {}): Hit[] {
  const p = a.pose(f);
  const out: Hit[] = [];
  for (const g of gearIn(a.look, p)) {
    const w = g.holster.weapon;
    const sheath = coverOf(w) === 'sheath';
    const r = sheath ? 0.012 : 0.014;
    const [lo, hi] = coverOf(w) === 'pouch' ? [0, 0.001] : [g.state.out && sheath ? 0.08 : -w.end, w.long];
    const pts: { q: Vec3; s: number }[] = Array.from({ length: 25 }, (_, i) => { const s = lo + ((hi - lo) * i) / 24; const bend = -(w.bend?.(s) ?? 0); return { q: add(g.spot.at, add(mul(g.spot.y, s), mul(g.spot.x, bend))), s }; });
    out.push(...body(p, pts, r, o.ground ?? 0));
  }
  return out;
}
export function body(p: Pose, pts: { q: Vec3; s: number }[], r: number, ground = 0, skip: string[] = []): Hit[] {
  const F = torsoFrame(p);
  const B = beanOf(p.build);
  const best: Record<string, Hit> = {};
  const put = (what: string, deep: number, s: number) => { if (!skip.includes(what) && (!best[what] || best[what].deep < deep)) best[what] = { what, deep, s }; };
  const R = p.build.head * 0.98;
  const arms = { armL: limbPath(p.armL), armR: limbPath(p.armR) };
  const legs = { legL: limbPath(p.legL), legR: limbPath(p.legR) };
  for (const { q, s } of pts) {
    const v = sub(q, F.at);
    const [x, y, z] = [dot(v, F.x) / F.fat, dot(v, F.y) / F.tall, dot(v, F.z) / F.fat];
    if (y > B.y0 && y < B.y1) { const [wx, wz] = B.at(y); const k = Math.hypot(x / wx, z / wz); put('trunk', k < 1 ? (1 - k) * Math.min(wx, wz) + r : r - Math.hypot(x, z) * (1 - 1 / k), s); }
    put('head', R + r - len(sub(q, p.headCenter)), s);
    for (const [n, l] of Object.entries({ ...arms, ...legs })) { let d = Infinity; for (let i = 0; i < l.length - 1; i++) d = Math.min(d, seg(q, l[i], l[i + 1])); put(n, 0.02 + r - d, s); }
    put('ground', ground + r - q[1], s);
  }
  return Object.values(best).filter((h) => h.deep > 0);
}
export const BODIES = ['normal', 'tall', 'short', 'round', 'thin', 'kid', 'boss'] as const;
export const CLOTHES: Record<string, Partial<CharacterDesign>['wear']> = { plain: undefined, dress: [{ style: 'dress' }] as never, coat: [{ style: 'trench coat' }] as never, armour: [{ style: 'plate armour' }] as never, robe: [{ style: 'robe' }] as never };
export const person = (build: string, wear: unknown, carry: unknown, at: [number, number] = [0, 0], facing = 0): Actor => new Actor({ look: character({ build, outfit: { style: 'plain', color: '#4a5a86' }, ...(wear ? { wear } : {}), carry } as never), at, facing, seed: 3 });
export const MOVES: Record<string, (a: Actor) => number[]> = {
  stands: () => [0, 20], walks: (a) => { a.walkTo([4, 0], 0); return [10, 14, 18, 22, 26, 30, 34]; }, runs: (a) => { a.walkTo([6, 0], 0, { style: 'run' }); return [12, 14, 16, 18, 20, 22, 24, 26]; },
  sneaks: (a) => { a.walkTo([3, 0], 0, { style: 'sneak' }); return [20, 26, 32, 38, 44, 50]; }, bows: (a) => { a.bow(0, 20); return [12, 20]; }, crouches: (a) => { a.pulse('crouch', 0, 0.3, 8, 40, 8); return [20, 30]; },
  'sits on a chair': (a) => { a.sit(0, { height: a.build.hip * 0.66 }); return [40, 60]; }, turns: (a) => { a.turnTo(2.5, 0); return [3, 6, 9, 12]; }, jumps: (a) => { a.jump(0); return [6, 10, 14, 18, 22]; },
};
if (process.argv[1]?.endsWith('wear-measure.ts')) {
  const only = process.argv[2];
  const rows: string[] = [];
  const list: [string, unknown][] = [['katana hip', [{ weapon: 'katana', at: 'hip' }]], ['katana back', [{ weapon: 'katana', at: 'back' }]], ['nodachi', [{ weapon: 'nodachi' }]], ['ninja sword', [{ weapon: 'ninja sword' }]], ['two at hip', [{ weapon: 'katana' }, { weapon: 'wakizashi' }]], ['sword', [{ weapon: 'sword' }]], ['talwar', [{ weapon: 'talwar' }]], ['dagger belt', [{ weapon: 'dagger', at: 'belt' }]], ['dagger boot', [{ weapon: 'dagger', at: 'boot' }]], ['dagger low', [{ weapon: 'dagger', at: 'low back' }]], ['axe back', [{ weapon: 'axe' }]], ['axe hip', [{ weapon: 'axe', at: 'hip' }]], ['staff', [{ weapon: 'staff' }]], ['bow', [{ weapon: 'bow' }]], ['rifle', [{ weapon: 'rifle' }]], ['pistol', [{ weapon: 'pistol' }]], ['stars', [{ weapon: 'throwing star' }]]];
  for (const [name, carry] of list) {
    if (only && !name.includes(only)) continue;
    const worst: Record<string, { deep: number; where: string }> = {};
    for (const b of BODIES) for (const [cn, wear] of Object.entries(CLOTHES)) for (const [mn, mv] of Object.entries(MOVES)) {
      if (cn !== 'plain' && mn !== 'stands' && mn !== 'walks') continue;
      const a = person(b, wear, carry); for (const f of mv(a)) for (const h of inside(a, f)) if (!worst[h.what] || worst[h.what].deep < h.deep) worst[h.what] = { deep: h.deep, where: `${b}/${cn}/${mn} f${f} s${h.s.toFixed(2)}` };
    }
    rows.push(`${name.padEnd(12)} ${Object.entries(worst).map(([k, v]) => `${k} ${(v.deep * 1000).toFixed(0)}mm (${v.where})`).join('  ')}`);
  }
  console.log(rows.join('\n'));
}
