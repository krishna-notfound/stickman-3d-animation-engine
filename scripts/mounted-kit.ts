// Plain strips of a fight on horseback, without a browser: `mountedStrip('out/shots/x.jpg', { actors, horses, arms }, frames)`.
import type { Actor } from '../src/engine/actor.ts';
import type { Creature } from '../src/engine/animals/creature.ts';
import { cross } from '../src/engine/animals/pose.ts';
import { stationAt, onBone } from '../src/engine/animals/pose.ts';
import type { Tool } from '../src/engine/fight/blades/tool.ts';
import { add, mul, type Vec3 } from '../src/engine/math.ts';
import { strip, type StripOptions } from './strip.ts';

type Line = { a: Vec3; b: Vec3; r?: number; color?: [number, number, number] };
export const horseLines = (h: Creature, f: number): Line[] => {
  const p = h.pose(f);
  const brown: [number, number, number] = [176, 120, 84];
  const dark: [number, number, number] = [120, 78, 56];
  const out: Line[] = [];
  for (let i = 1; i < p.trunk.length; i += 1) { const [a, b] = [p.trunk[i - 1], p.trunk[i]]; out.push({ a: a.at, b: b.at, r: (a.up + a.down) / 2, color: brown }); }
  for (let i = 1; i < p.neck.length; i++) out.push({ a: p.neck[i - 1].at, b: p.neck[i].at, r: p.neck[i].up * 0.9, color: brown });
  out.push({ a: p.head.at, b: onBone(p.head, 0, 0, p.build.head.length * p.size * 0.9), r: 0.07 * p.size, color: dark });
  for (const l of p.legs) { for (let i = 1; i < l.joints.length; i++) out.push({ a: l.joints[i - 1], b: l.joints[i], r: 0.03 * p.size, color: l.name[0] === 'L' ? dark : brown }); out.push({ a: l.joints[l.joints.length - 1], b: l.foot.at, r: 0.045 * p.size, color: [50, 40, 40] }); }
  void stationAt;
  return out;
};
export const toolLines = (t: Tool, f: number): Line[] => {
  const s = t.at(f);
  const w = t.weapon;
  if (w.as === 'shield') { const z = cross(s.x, s.y); const c = add(s.at, mul(z, 0.09)); return [{ a: add(c, mul(s.y, -w.end * 0.8)), b: add(c, mul(s.y, w.long * 0.8)), r: 0.05, color: [60, 90, 200] }, { a: add(c, mul(s.x, -0.2)), b: add(c, mul(s.x, 0.2)), r: 0.05, color: [60, 90, 200] }, { a: c, b: add(c, mul(z, 0.09)), r: 0.03, color: [240, 200, 60] }]; }
  return [{ a: add(s.at, mul(s.y, -w.end)), b: add(s.at, mul(s.y, w.long)), r: w.as === 'mace' ? 0.03 : 0.016, color: [40, 70, 170] }];
};
export interface Scene { actors: Actor[]; horses: Creature[]; arms: Tool[]; shown?: (t: Tool, f: number) => boolean; marks?: StripOptions['marks'] }
export const mountedStrip = (file: string, s: Scene, frames: number[], o: StripOptions = {}): void =>
  strip(file, s.actors, frames, { span: 4.6, cell: [260, 220], cols: 8, marks: s.marks, ...o, lines: (f) => [...s.horses.flatMap((h) => horseLines(h, f)), ...s.arms.filter((t) => !s.shown || s.shown(t, f)).flatMap((t) => toolLines(t, f)), ...(o.lines?.(f) ?? [])] });
