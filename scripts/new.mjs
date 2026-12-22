// npm run new -- Baker           starts src/examples/Baker.tsx, a new character
// npm run new -- Greeting scene  starts src/examples/Greeting.tsx, a small performance
import fs from 'node:fs';

const [name, kind = 'character'] = process.argv.slice(2);
if (!/^[A-Z][A-Za-z0-9]*$/.test(name ?? '')) {
  console.error('Give a name that starts with a capital letter and has no spaces:\n  npm run new -- Baker\n  npm run new -- Greeting scene');
  process.exit(1);
}
const file = `src/examples/${name}.tsx`;
if (fs.existsSync(file)) {
  console.error(`${file} already exists. Choose another name.`);
  process.exit(1);
}
const scene = kind === 'scene' || kind === 'performance';
fs.writeFileSync(file, fs.readFileSync(`templates/${scene ? 'performance' : 'character'}.tsx`, 'utf8').replaceAll('NAME', name));
console.log(`Created ${file}\nSee it: npm run ${scene ? 'look' : 'shot'} -- ${name}`);
