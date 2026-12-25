/** Nobody sinks into a seat: legs with their thickness, feet and hips against the solid seat, in every frame of sitting down, sitting and standing up. */
import '../src/engine/wardrobe.ts';
import { BUILDS, character } from '../src/engine/cast.ts';
import { actor, type Pose } from '../src/engine/actor.ts';
import { limbPath } from '../src/engine/bands.ts';
import { forwardOf, dot, twoBone, type Vec3 } from '../src/engine/math.ts';
import { fromBlock, legRadius, type Block } from '../src/engine/seat.ts';
import { beanOf, torsoFrame } from '../src/engine/shape.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: string) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;

/** Height, how far the hips are behind the feet, how far the seat goes on in front of the hips. */
const SEATS: Record<string, [number, number, number]> = { 'low box': [0.2, 0.3, 0.2], 'bench of the film': [0.4, 0.3, 0.17], chair: [0.45, 0.32, 0.25], 'high stool': [0.7, 0.16, 0.12], 'deep sofa': [0.42, 0.44, 0.36], 'edge of a bed': [0.55, 0.28, 0.2] };
const LOOKS = {
  bare: character({ hair: { style: 'short', color: '#222222' } }),
  trousers: character({ wear: [{ style: 'trousers' }] }),
  skirt: character({ wear: [{ style: 'skirt' }] }),
  'long coat': character({ wear: [{ style: 'long kurta' }, { style: 'trousers' }] }),
};
/** Lowest point of the round body. */
const bottom = (p: Pose): number => {
  const [F, B] = [torsoFrame(p), beanOf(p.build)];
  let low = 9;
  for (let i = 0; i <= 12; i++) { const y = -0.035 + i * 0.012; const [w, d] = B.at(y); for (let a = 0; a < 16; a++) low = Math.min(low, F.at[1] + F.y[1] * y * F.tall + (F.x[1] * Math.sin(a * 0.3927) * w + F.z[1] * Math.cos(a * 0.3927) * d) * F.fat); }
  return low;
};

for (const [seat, [height, back, front]] of Object.entries(SEATS)) for (const turn of [0, 0.55]) for (const known of [true, false]) {
  // Without being told, the seat ends behind the heels: it is measured against that.
  let [way, whereWay] = [9, ''];
  let [worst, where, gap, sink, hang, jump, jumpAt, long] = [9, '', 0, 0, 0, 0, '', 0];
  const reach: string[] = [];
  for (const build of ['kid', 'normal', 'tall', 'round', 'boss'] as (keyof typeof BUILDS)[]) for (const [dress, look] of Object.entries(LOOKS)) {
    if (dress !== 'trousers' && build !== 'normal' && build !== 'kid') continue;
    const facing = 0.4;
    const a = actor({ look: { ...look, build: BUILDS[build] } as never, at: [0.3, 0.2], facing });
    const f = forwardOf(facing);
    const n = forwardOf(facing - (known ? turn : 0));
    const hips: Vec3 = [0.3 - f[0] * back, 0, 0.2 - f[2] * back];
    const r = legRadius(a.look, a.build);
    const block: Block = { n, top: height, edge: dot(n, hips) + (known ? front : Math.min(back - 0.075, a.build.leg * 0.85)) };
    a.sit(20, { height, back, until: 98, ...(known ? { front, facing: facing - turn } : {}) });
    a.pulse('lean', 50, 0.4, 8, 10, 8).pulse('crouch', 60, 0.1, 5, 5, 5);
    let old: Pose | null = null;
    for (let t = 12; t <= 114; t++) {
      const p = a.pose(t);
      const on = t > 25 && t < 105;
      const tag = `${build} ${dress} frame ${t}`;
      for (const [l, ft] of [[p.legL, p.footL], [p.legR, p.footR]] as const) {
        const path = limbPath(l, 40);
        if (on) for (const q of path) { const d = fromBlock(block, q) - (r - 0.005); if (t >= 32 && t <= 98) { if (d < worst) [worst, where] = [d, tag]; } else if (d < way) [way, whereWay] = [d, tag]; }
        if (on && t >= 32 && t <= 98) for (const q of [ft.ankle, ft.toe]) { const d = fromBlock(block, q) - 0.02; if (d < worst) [worst, where] = [d, `${tag} foot`]; }
        gap = Math.max(gap, Math.hypot(l.end[0] - ft.ankle[0], l.end[1] - ft.ankle[1], l.end[2] - ft.ankle[2]));
        let m = 0; for (let i = 1; i < path.length; i++) m += Math.hypot(...[0, 1, 2].map((k) => path[i][k] - path[i - 1][k]));
        long = Math.max(long, m / a.build.leg / 2);
      }
      if (t >= 32 && t <= 98) { const y = bottom(p) - height; sink = Math.min(sink, y); hang = Math.max(hang, y); }
      if (old) for (const k of ['legL', 'legR'] as const) { const d = Math.hypot(...[0, 1, 2].map((i) => (p[k].mid[i] - p.hips[i]) - (old![k].mid[i] - old!.hips[i]))); if (d > jump) [jump, jumpAt] = [d, tag]; }
      old = p;
    }
    const low = Math.max(a.pose(45).footL.ankle[1], a.pose(45).footR.ankle[1]) - 0.022;
    if (low > 0.001 && dress === 'trousers') reach.push(`${build} ${cm(low)}`);
    if (dress === 'trousers' && build !== 'kid' && !turn && height <= 0.45 && low > 0.012) check(`${seat}${known ? '' : ' not described'} ${turn}: ${build} stands on the floor with both feet`, false, cm(low));
  }
  const name = `${seat}${known ? (turn ? ', at an angle' : '') : ', seat not described'}`;
  if (!known && turn) continue;
  check(`${name}: no leg or foot in it`, worst > -0.002, `nearest ${cm(worst)} (${where})`);
  check(`${name}: sits down and stands up past it`, way > -0.01, `nearest ${cm(way)} (${whereWay})`);
  check(`${name}: rests on it`, sink > -0.012 && hang < 0.02, `body ${cm(sink)} to ${cm(hang)} from the top`);
  check(`${name}: legs whole and calm`, gap < 0.004 && jump < 0.3 && long < 1.3, `gap ${cm(gap)}, fastest knee ${cm(jump)} a frame (${jumpAt}), longest ${long.toFixed(2)}${reach.length ? `; feet hang: ${reach.join(', ')}` : ''}`);
}
// The edge of a bed: sit down on it, lie, get up again.
for (const top of [0.42, 0.6]) {
  let [worst, where] = [9, ''];
  for (const build of ['kid', 'normal', 'boss'] as const) {
    const a = actor({ look: { ...LOOKS.trousers, build: BUILDS[build] } as never, at: [0, 1.4] });
    const { end } = a.lieOn(10, { head: [-0.95, top, 0], foot: [0.95, top, 0], width: 0.9, either: true, hang: 0 }, { until: 160 });
    const [block, r]: [Block, number] = [{ n: [0, 0, 1], edge: 0.45, top }, legRadius(a.look, a.build) - 0.005];
    for (let t = 10; t <= end; t++) { const p = a.pose(t); for (const l of [p.legL, p.legR]) for (const q of limbPath(l, 40)) { const d = fromBlock(block, q) - r; if (d < worst) [worst, where] = [d, `${build} frame ${t}`]; } }
  }
  check(`bed ${cm(top)} high: no leg goes through its edge`, worst > -0.025, `nearest ${cm(worst)} (${where})`);
}

console.log(failed ? `\n${failed} failed` : '\nAll good'); process.exit(failed ? 1 : 0);
