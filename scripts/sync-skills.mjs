// npm run sync-skills : copies .claude/skills to .agents/skills, where Google Antigravity and other tools look. --check only compares.
// Whole folders are copied, guides included, and paths in the text point into the copy, so that each side is complete by itself.
import fs from 'node:fs';
import path from 'node:path';
const FROM = '.claude/skills';
const TO = '.agents/skills';
const only = process.argv.includes('--check');
const files = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).replaceAll('\\', '/')).sort() : []);
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n') : null);
const wanted = files(FROM);
const wrong = [];
for (const f of wanted) {
  const text = read(path.join(FROM, f)).replaceAll(FROM, TO);
  if (read(path.join(TO, f)) === text) continue;
  wrong.push(f);
  if (only) continue;
  fs.mkdirSync(path.dirname(path.join(TO, f)), { recursive: true });
  fs.writeFileSync(path.join(TO, f), text);
}
for (const f of files(TO).filter((x) => !wanted.includes(x))) { wrong.push(`${f} (no longer in ${FROM})`); if (!only) fs.rmSync(path.join(TO, f)); }
if (only && wrong.length) { console.error(`Different in ${TO}: ${wrong.join(', ')}. Edit ${FROM}, then: npm run sync-skills`); process.exit(1); }
console.log(wrong.length ? `Updated in ${TO}: ${wrong.join(', ')}` : `${wanted.length} files are the same for every tool.`);
