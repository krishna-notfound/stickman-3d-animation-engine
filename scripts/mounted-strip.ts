// node scripts/mounted-strip.ts joust front 40-80:2 : a plain strip of an example, without a browser. Only when the laptop is free.
import { SCENES } from './mounted-scenes.ts';
import { mountedStrip } from './mounted-kit.ts';
const [name = 'joust', view = '0', frames = 'hits', span = '5', tag = ''] = process.argv.slice(2);
const s = SCENES[name]();
const m = /^(\d+)-(\d+)(?::(\d+))?$/.exec(frames);
const list = m ? Array.from({ length: Math.floor((+m[2] - +m[1]) / +(m[3] ?? 1)) + 1 }, (_, i) => +m[1] + i * +(m[3] ?? 1)) : frames.split(',').map(Number);
mountedStrip(`out/shots/m-${name}${tag}.jpg`, { ...s, marks: s.hits.filter((h) => !h.missed).map((h) => ({ frame: h.frame, at: h.at })) }, list, { view: Number(view), span: Number(span), cell: [300, 220], cols: 7 });
console.log(`out/shots/m-${name}${tag}.jpg`, list.join(' '));
