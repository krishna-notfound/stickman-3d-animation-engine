/** How far the hands of a rider are from the shoulders, for every mount in every gait: node scripts/rein-table.ts */
import { reinsOf, MOUNTS } from './rein-kit.ts';
for (const kind of MOUNTS) for (const gait of ['stand', 'walk', 'trot', 'canter', 'gallop'] as const) { const r = reinsOf(kind, gait); console.log(kind.padEnd(9), gait.padEnd(7), `arm at ${(r.arm * 100).toFixed(0).padStart(3)} % of its length, hand ${(r.off * 100).toFixed(0).padStart(3)} cm from the rein, worst at frame ${r.at}`); }
