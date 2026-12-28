/** Code in the guides: every block is checked against the real types and then run, so that nobody copies something that does not work. */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import '../src/engine/fight/all.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: ${detail}`}`); };
const DIR = '.claude/skills/stick-character/references';
/** Whole guides. Of the guide for acting only the part that stands by itself: the others go on from what was written before them. */
const PART: Record<string, RegExp> = { [`${DIR}/acting.md`]: /insideOf|together\(/, [`${DIR}/fights.md`]: /fighter\(/ };
const GUIDES = [`${DIR}/acting.md`, `${DIR}/fights.md`, `${DIR}/arts.md`, `${DIR}/weapons.md`, `${DIR}/shots.md`, '.claude/skills/character-fights/SKILL.md'];
const blocks = GUIDES.flatMap((file) => {
  const text = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  const line = (at: number) => text.slice(0, at).split('\n').length;
  const whole = [...text.matchAll(/```tsx?\n([\s\S]*?)```/g)].map((m) => ({ at: `${path.basename(file)} line ${line(m.index)}`, code: m[1] }));
  // Short calls inside the text and the tables.
  const inline = [...text.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' ')).matchAll(/`((?:shot|target|takeHit|hitThing|fight|mob|role|defineArt)\([^`]*\))`/g)].filter((m) => !/\.\.\.|\(\)$/.test(m[1])).map((m) => ({ at: `${path.basename(file)} line ${line(m.index)}: ${m[1].slice(0, 40)}`, code: `${m[1]};` }));
  return PART[file] ? whole.filter((b) => PART[file].test(b.code)) : [...whole, ...inline];
});
check('the guides have code', blocks.length > 12, `${blocks.length} blocks`);

/** What a block may take for granted: some people, a thing, a frame. */
const PEOPLE = `
  const a = role('warrior', { at: [-1.3, 0], facing: FACE.right, seed: 1 }), b = role('viking', { at: [1.3, 0], facing: FACE.left, seed: 2 });
  const foe = role('thief', { at: [1.3, 0], facing: FACE.left, seed: 3 }), hero = role('hero', { at: [0, 0], seed: 4 }), shinobi = role('ninja', { at: [-3, 0], facing: FACE.right, seed: 5 });
  const foes = [2.5, -2.5, 3.5].map((x, i) => role('pirate', { at: [x, 0], facing: x > 0 ? FACE.left : FACE.right, seed: 6 + i }));
  const fence = target({ stuff: 'wood', box: [2, 1, 0.05], at: [1, 0.5, -1] }), f = 0, frame = 0;`;
/** The block in a room of its own, without the names it makes itself. */
const room = (code: string, jsx: boolean) => `{ ${PEOPLE}\n void [a, b, foe, hero, shinobi, foes, fence, f, frame];\n {\n${jsx ? code.replace(/^(<.*)$/gm, 'void (<>$1</>);') : code.replace(/^<.*$/gm, '')}\n } }`;

// ---- against the types
const file = path.resolve('src/examples/__guides.tsx').replaceAll('\\', '/');
const parts = blocks.map((b) => room(b.code, true));
const head = `import React from 'react';\nimport * as E from '../engine';\nimport { usePlay } from '../demo/Stage';\nconst { ${['role', 'actor', 'ROLES', 'FACE', 'target', 'shot', 'scare', 'takeHit', 'hitThing', 'fight', 'mob', 'fighter', 'powers', 'freerun', 'defineArt', 'defineWeapon', 'cabin', 'insideOf', 'roomOf', 'stoodAt', 'together', 'Figure', 'Weapons', 'FightEffects', 'Shots', 'Struck'].join(', ')} } = E;\nconst MyDoor: React.FC = () => null;\nvoid [React, usePlay, actor, ROLES, shot, scare, takeHit, hitThing, fight, mob, defineWeapon, cabin, insideOf, roomOf, stoodAt, together, Figure, Weapons, FightEffects, Shots, Struck, MyDoor];\n`;
const source = head + parts.join('\n');
const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile('tsconfig.json', ts.sys.readFile).config, ts.sys, '.');
const host = ts.createCompilerHost(options);
const [read, exists, open] = [host.readFile.bind(host), host.fileExists.bind(host), host.getSourceFile.bind(host)];
const mine = (f: string) => path.resolve(f).replaceAll('\\', '/') === file;
host.fileExists = (f) => mine(f) || exists(f);
host.readFile = (f) => (mine(f) ? source : read(f));
host.getSourceFile = (f, ...more) => (mine(f) ? ts.createSourceFile(f, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX) : open(f, ...more));
const program = ts.createProgram([file], { ...options, noEmit: true, noUnusedLocals: false, noUnusedParameters: false }, host);
const page = program.getSourceFile(file)!;
const wrong = [...program.getSyntacticDiagnostics(page), ...program.getSemanticDiagnostics(page)];
/** In which block a place of the page lies. */
const starts = parts.map((_, i) => head.length + parts.slice(0, i).reduce((n, p) => n + p.length + 1, 0));
blocks.forEach((b, i) => {
  const here = wrong.filter((d) => (d.start ?? 0) >= starts[i] && (d.start ?? 0) < starts[i] + parts[i].length);
  check(`${b.at}: fits the types`, !here.length, here.slice(0, 2).map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ').slice(0, 200)).join(' | '));
});

// ---- and run
const names: Record<string, unknown> = { usePlay: <T,>(fn: () => T) => fn() };
for (const m of ['actor', 'presets/roles', 'design', 'fight/script', 'fight/mob', 'fight/skill/profile', 'fight/skill/arts', 'fight/arts/freerun', 'fight/blades/weapons', 'fight/shots/shot', 'fight/shots/target', 'fight/shots/react', 'room', 'inside', 'scene']) Object.assign(names, await import(`../src/engine/${m}.ts`));
for (const b of blocks) {
  let error = '';
  const heard: { problems: string[] }[] = [];
  const watched = { ...names, role: (...o: unknown[]) => { const a = (names.role as (...o: unknown[]) => { problems: string[] })(...o); heard.push(a); return a; }, actor: (...o: unknown[]) => { const a = (names.actor as (...o: unknown[]) => { problems: string[] })(...o); heard.push(a); return a; } };
  try { new Function(...Object.keys(watched), ts.transpile(room(b.code, false), { target: ts.ScriptTarget.ES2022 }))(...Object.values(watched)); } catch (e) { error = (e as Error).message; }
  error ||= heard.flatMap((a) => a.problems).join(' | ');
  check(`${b.at}: runs, and nobody gets orders that do not fit`, !error, error.slice(0, 300));
}
// ---- every beat in the tables of the arts and of the weapons: played in its art, with its weapon
const rows = ['arts.md', 'weapons.md'].flatMap((g) => fs.readFileSync(`${DIR}/${g}`, 'utf8').replaceAll('\r\n', '\n').split('\n').filter((l) => /^\| .*`[ab] [a-z]/.test(l)).map((l) => ({ g, l })));
let played = 0; const bad: string[] = [];
for (const { g, l } of rows) {
  const cells = l.split('|').map((c) => c.trim());
  const art = g === 'arts.md' ? cells[1].split(',')[0] : undefined;
  const named = l.match(/weapons: \['([^']+)'/)?.[1];
  const against = art ? undefined : ['dagger', 'sword', 'stick', 'staff'].find((w) => cells[2].includes(w)) ?? 'sword';
  for (const [, beat] of l.matchAll(/`([ab] [^`]+)`/g)) {
    const [p, q] = [names.role as (n: string, o: object) => { problems: string[] }].flatMap((r) => [r('athlete', { at: [-1.2, 0], facing: Math.PI / 2, seed: 1 }), r('thief', { at: [1.2, 0], facing: -Math.PI / 2, seed: 2 })]);
    try {
      const f = (names.fight as (...o: unknown[]) => { script: string[] })(p, q, { from: 4, beats: [beat], ...(art ? { fighters: [`trained ${art}`, 'trained'] } : {}), ...(named ? { weapons: [named, null] } : against ? { weapons: [null, against] } : {}) });
      const said = (t: string) => t.replace(/[!?]/g, '').replace(/ > /g, ' ').trim(); played++;
      if (!said(f.script[0]).startsWith(said(beat))) bad.push(`${beat} becomes ${f.script[0]}`);
      if (p.problems.length + q.problems.length) bad.push(`${beat}: ${[...p.problems, ...q.problems][0]}`);
    } catch (e) { bad.push(`${beat}: ${(e as Error).message.slice(0, 120)}`); }
  }
}
check(`${played} beats in the tables can be played as they are written`, played > 80 && !bad.length, bad.join('\n      '));
process.exit(failed ? 1 : 0);
