/** The cloth of a banner: a pure function of the frame. It streams behind the rider and hangs when nobody moves. */
import { add, clamp, len, lerp3, mul, norm, sub, type Vec3 } from '../../math.ts';
import type { Tool } from '../blades/tool.ts';
import { cross } from '../space.ts';
import { POLE } from './weapons.ts';

export const FLAG = { long: 0.72, high: 0.42 };
/** Where a point of the cloth is: `u` from the pole to the free end, `v` from the top down. */
export function flagAt(tool: Tool, f: number): (u: number, v: number) => Vec3 {
  const q = tool.at(f);
  const go = mul(sub(tool.at(f).at, tool.at(f - 3).at), 1 / 3);
  const speed = clamp(len(go) / 0.16, 0, 1);
  // Its own wind, and a light one from the side.
  const back = norm(add(mul(go, -8), [0.25, 0, 0.12]));
  const fall = lerp3(add(mul(back, 0.35), [0, -1, 0]), add(back, [0, -0.12, 0]), speed);
  const side = norm(cross(norm(fall), q.y));
  return (u, v) => {
    const top = add(q.at, mul(q.y, POLE - 0.1 - v * FLAG.high));
    const w = u * 5.2 - f * (0.35 + 0.5 * speed) + v * 0.9;
    return add(add(top, mul(norm(fall), u * FLAG.long * (1 - 0.04 * Math.cos(w)))), add(mul(side, (0.05 + 0.04 * speed) * Math.sin(w) * u ** 0.7), [0, -0.1 * u * u * (1 - speed) * v, 0]));
  };
}
