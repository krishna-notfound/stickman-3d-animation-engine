import { SCENES } from './mounted-scenes.ts';
import { sub, len, add, mul, dot } from '../src/engine/math.ts';
const s = SCENES[process.argv[2]](Number(process.argv[3]??1)); const t = Number(process.argv[4]);
const r3=(v:number[])=>v.map(x=>+x.toFixed(3)).join(',');
const h = s.hits.find(h=>h.frame===t)!;
for (const r of s.riders) for (const f of [t-1,t,t+1]) { const p=r.actor.pose(f); const q=r.weapon!.at(f); const a=r.m>0?p.armR:p.armL; console.log(r.name,f,'sh',r3(a.a),'mid',r3(a.mid),'hand',r3(a.end),'plan',r3(r.handSpot(f,'R')),'tool',r3(q.at),'y',r3(q.y),'d',len(sub(h.at,a.a)).toFixed(3),'arm',len(sub(a.end,a.a)).toFixed(3), 'wrist', dot(sub(a.end,a.mid),q.y).toFixed(2), 'on tool', dot(sub(h.at,q.at),q.y).toFixed(3)); }
