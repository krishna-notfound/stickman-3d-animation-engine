import '../src/engine/fight/all.ts';
import '../src/engine/fight/mounted/all.ts';
import { role } from '../src/engine/presets/roles.ts';
import { animal } from '../src/engine/animals/kinds/index.ts';
import { Rider } from '../src/engine/fight/mounted/rider.ts';
import { blow, beatNear } from '../src/engine/fight/mounted/blows.ts';
import { add, sub, len, mul } from '../src/engine/math.ts';
const r=(v:number[])=>v.map(x=>+x.toFixed(2)).join(',');
const h = animal('horse', { at: [0,0], facing: Math.PI/2, wear: ['saddle','bridle'] });
h.gallopTo([60,0], 0);
const a = role('knight', { at: [0,1.2], facing: 0 });
const R = new Rider(a, h, { weapon: 'sword and shield' });
let t = 40;
for (const [way, d] of [['down',[0.35,1.35,0.9]],['down',[0.3,0.95,0.95]],['down',[0.4,1.6,-0.95]],['up',[0.1,0.7,0.85]],['back',[-1.0,1.5,0.6]],['down',[0.3,1.0,1.3]],['down',[0.25,1.3,0.75]]] as const) {
  const f = beatNear(h, t); const p = h.rootAt(f);
  const P: any = [p[0]+d[0], d[1], p[2]+d[2]];
  const b = blow(R, f, P, { way, stops: t>240?2:0 });
  console.log(way, d.join(), 'hit', f, 'miss', b.miss.toFixed(3), 'sway', R.value('sway', f).toFixed(2), 'lean', R.value('lean', f).toFixed(2));
  if (process.argv[2]) for (let q=b.start;q<=b.end+6;q+=1){ const s=R.weapon!.at(q); const tip=add(s.at,mul(s.y,s? .76:0)); const root=h.rootAt(q); console.log('   ',q,'hand',r(sub(s.at,[root[0],0,root[2]])),'y',r(s.y),'tip',r(sub(tip,[root[0],0,root[2]]))); }
  t += 34;
}
import { mountedStrip } from './mounted-kit.ts';
const fr = Array.from({length:16},(_,i)=>62+i*1).concat(Array.from({length:8},(_,i)=>131+i*2), Array.from({length:8},(_,i)=>165+i*2));
for (const [n,v] of [['front',0],['quarter',0.9]] as const) mountedStrip(`out/shots/try-${n}.jpg`, { actors:[a], horses:[h], arms:[R.weapon!, R.guardTool!] }, fr, { view: v });
