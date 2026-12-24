/** How cloth below the waist sits on a bent, sitting or kneeling body: node scripts/hang-table.ts. Numbers in centimetres. */
import { bodies, GARMENTS, hangOf } from './hang-kit.ts';
for (const g of GARMENTS) for (const b of bodies()) { const r = hangOf(g, b); console.log(g.padEnd(12), b.name.padEnd(14), 'off body', (r.off * 100).toFixed(0).padStart(4), ' open hem', (r.open * 100).toFixed(0).padStart(4), ' fold back', r.back, ' squeezed', r.squeeze.toFixed(2), ' stiff below the waist:', r.stiff.join(',') || '-'); }
