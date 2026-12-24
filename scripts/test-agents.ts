/** What AI tools read: AGENTS.md, skills, rules. Every path, command and name has to exist, and both copies have to be equal. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
let failed = 0;
const check = (name: string, ok: boolean, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? `: ${detail}` : ''}`); };
const text = (f: string) => fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n');
const same = spawnSync(process.execPath, ['scripts/sync-skills.mjs', '--check'], { encoding: 'utf8' });
check('.agents/skills equals .claude/skills', same.status === 0, same.stderr.trim());

const scripts = JSON.parse(text('package.json')).scripts as Record<string, string>;
const skills = fs.readdirSync('.agents/skills');
const rules = fs.readdirSync('.agents/rules').map((f) => `.agents/rules/${f}`);
const pages = ['AGENTS.md', '.agents/README.md', ...rules, ...skills.map((s) => `.agents/skills/${s}/SKILL.md`)];
const walk = (dir: string): string[] => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.tsx?$/.test(f.name)).map((f) => path.join(f.parentPath, f.name));
const engine = walk('src/engine').map(text).join('\n');
const known = (n: string) => new RegExp(`\\b(?:function|const|class)\\s+${n}\\b|^\\s*(?:static\\s+)?${n}\\s*[(:=<]|\\bas ${n}\\b|prototype\\.${n}\\b|[{;]\\s*${n}\\(`, 'm').test(engine);

for (const s of skills) {
  const t = text(`.agents/skills/${s}/SKILL.md`);
  const front = t.match(/^---\nname: ([\w-]+)\ndescription: (.+)\n---\n/);
  check(`${s}: name and description at the head`, front?.[1] === s && (front?.[2].length ?? 0) > 120 && front![2].length < 1000 && !/: /.test(front![2].replace(/^"|"$/g, '')) , front?.[2].slice(0, 60));
  const words = t.split(/\s+/).length;
  check(`${s}: short enough for a small model`, words <= 900, `${words} words`);
  check(`${s}: named in AGENTS.md`, text('AGENTS.md').includes(`\`${s}\``));
}
for (const f of rules) {
  const t = text(f); const trigger = t.match(/^---\ntrigger: (always_on|manual|model_decision|glob)\n/)?.[1];
  check(`${f}: a trigger that Antigravity knows, and what it needs`, Boolean(trigger) && (trigger !== 'glob' || /\nglobs: \S/.test(t)) && (trigger !== 'model_decision' || /\ndescription: \S/.test(t)) && Buffer.byteLength(t) < 24000);
}
for (const f of pages) {
  const t = text(f);
  const commands = [...new Set([...t.matchAll(/npm run ([a-z][a-z-]*)/g)].map((m) => m[1]))].filter((c) => !scripts[c]);
  check(`${f}: commands exist`, !commands.length, commands.join(', '));
  const from = path.dirname(f);
  const paths = [...new Set([...t.matchAll(/`((?:\.\.\/|\.agents\/|\.claude\/|src\/|scripts\/|references\/|docs\/)?[\w.\/-]+\.(?:md|ts|tsx|mjs))`/g)].map((m) => m[1]))]
    .filter((p) => ![p, path.join(from, p), path.join(from, 'references', p)].some((x) => fs.existsSync(x)) && !/CakeThief|Baker|<name>/.test(p));
  check(`${f}: files exist`, !paths.length, paths.join(', '));
  const folders = [...new Set([...t.matchAll(/`((?:\.agents|\.claude|src|scripts|docs)\/(?:[\w.-]+\/)*)`/g)].map((m) => m[1]))].filter((p) => !fs.existsSync(p));
  check(`${f}: folders exist`, !folders.length, folders.join(', '));
  // Names of the engine in code: calls and components in blocks.
  const code = [...t.matchAll(/```tsx?\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n').replace(/'[^']*'/g, "''").replace(/\/\/.*$/gm, '');
  const made = new Set([...code.matchAll(/\bconst (\w+)|\((\w+)\) =>/g)].map((m) => m[1] ?? m[2]));
  const used = [...new Set([...code.matchAll(/(?<![\w])([A-Za-z]\w{2,})\(/g), ...code.matchAll(/<([A-Z]\w+)/g), ...code.matchAll(/\.([a-z]\w{2,})\(/g)].map((m) => m[1]))].filter((n) => !made.has(n) && !['return', 'function'].includes(n) && !known(n));
  check(`${f}: every name in the examples exists`, !used.length, used.join(', '));
}
process.exit(failed ? 1 : 0);
