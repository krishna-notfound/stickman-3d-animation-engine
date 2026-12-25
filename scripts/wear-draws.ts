/** Measures drawing and putting away: does the blade stay on the line of its scabbard until it is free, does nothing jump, and does it keep out of the body? */
import type { Actor } from '../src/engine/actor.ts';
import type { DrawOptions } from '../src/engine/carry/gear.ts';
import { weaponOf } from '../src/engine/fight/blades/weapons.ts';
import { mouthOf } from '../src/engine/fight/blades/covers.ts';
import { add, dist, dot, len, mul, sub, type Vec3 } from '../src/engine/math.ts';
import { BODIES, body, person } from './wear-measure.ts';

export interface Report { skew: number; jump: number; deep: number; what: string; where: string; at?: number }
/** The worst of a draw from frame 10 and a return from frame 60, measured in quarter frames. */
export function measure(a: Actor, o: DrawOptions, after: DrawOptions = {}): Report {
  const d = a.draws(10, o);
  const p = a.sheathes(d.end + 14, { ...o, ...after });
  const tool = a.wears().own(0);
  const w = tool.weapon;
  const m = mouthOf(w);
  const r: Report = { skew: 0, jump: 0, deep: 0, what: '', where: `${d.grab}-${d.free}-${d.end}, ${p.found}-${p.in}-${p.end}` };
  let last: { t: number; tip: Vec3; grip: Vec3 } | null = null;
  for (let t = 6; t <= p.end + 4; t += 0.25) {
    const s = tool.at(t);
    const tip = add(s.at, mul(s.y, w.long));
    if (last) { const v = Math.max(dist(tip, last.tip), dist(s.at, last.grip)) / (t - last.t); if (v > r.jump) { r.jump = v; r.at = t; } }
    last = { t, tip, grip: s.at };
    if (tool.whereAt(t).kind !== 'hand') continue;
    const c = tool.sheathAt(t);
    const runs = (t >= d.grab && t <= d.free) || (t >= p.found && t <= p.in);
    if (runs && m > 0) {
      // Every part of the blade that is past the mouth lies on the line of the scabbard.
      const k = dot(sub(tip, c.at), c.y);
      const b = w.bend ?? (() => 0);
      if (k > m) for (let y = 0.06; y <= w.long; y += 0.05) { const q = add(s.at, add(mul(s.y, y), mul(s.x, -b(y)))); const v = sub(q, c.at); const u = dot(v, c.y); if (u < m) continue; const e = len(sub(v, add(mul(c.y, u), mul(c.x, -b(u))))); if (e > r.skew) r.skew = e; }
    }
    const pose = a.pose(t);
    const pts = Array.from({ length: 20 }, (_, i) => { const y = 0.05 + ((w.long - 0.05) * i) / 19; return { q: add(s.at, mul(s.y, y)), s: y }; });
    for (const h of body(pose, pts, 0.006, 0, ['armL', 'armR'])) if (h.deep > r.deep) { r.deep = h.deep; r.what = `${h.what} t${t} s${h.s.toFixed(2)}`; }
  }
  return r;
}
const w0 = (n: string) => weaponOf(n).long;
if (process.argv[1]?.endsWith('wear-draws.ts')) {
  for (const [weapon, at] of [['katana', 'hip'], ['katana', 'back'], ['ninja sword', 'back'], ['nodachi', 'back'], ['wakizashi', 'hip'], ['sword', 'hip'], ['talwar', 'hip'], ['dagger', 'belt'], ['dagger', 'hip'], ['dagger', 'boot'], ['wakizashi', 'low back'], ['axe', 'back'], ['axe', 'hip'], ['staff', 'back'], ['rifle', 'back'], ['pistol', 'thigh'], ['throwing star', 'pouch']] as const) {
    if (process.argv[2] && !`${weapon} ${at}`.includes(process.argv[2])) continue;
    for (const b of BODIES) for (const speed of (process.argv[3] ? ['normal', 'fast', 'slow'] : ['normal']) as ('normal' | 'fast' | 'slow')[]) {
      const r = measure(person(b, undefined, [{ weapon, at }]), { speed });
      if (r.skew > 0.008 || r.deep > 0.012 || r.jump > (speed === 'fast' ? 0.6 : Math.max(0.6, 1.35 * w0(weapon)))) console.log(`${weapon} ${at} ${b} ${speed}: skew ${(r.skew * 1000).toFixed(0)}  jump ${r.jump.toFixed(2)} m/frame  inside ${(r.deep * 1000).toFixed(0)} mm ${r.what}  ${speed === 'normal' ? `${r.where} fastest at ${r.at}` : ''}`);
    }
  }
}
