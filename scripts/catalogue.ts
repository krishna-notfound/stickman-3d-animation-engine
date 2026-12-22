/** npm run catalogue : writes the searchable list of characters and wearables used by the skill and the README. */
import fs from 'node:fs';
import { ROLE_INFO, ROLES, type RoleName } from '../src/engine/presets/roles.ts';
import { wardrobeList } from '../src/engine/wardrobe.ts';

const names = Object.keys(ROLES) as RoleName[];
const slots = ['head', 'eyes', 'ears', 'face', 'neck', 'torso', 'over', 'chest', 'waist', 'legs', 'back', 'hands', 'wrist', 'feet'];
const items = wardrobeList();
const lines = [
  '# Catalogue',
  '',
  'Made by `npm run catalogue`. Search it by role, place, era or mood. In code: `findRoles(\'india old\')` and `wardrobeList()`.',
  '',
  `## Characters (${names.length})`,
  '',
  'Use one with `role(\'wizard\', { at: [0, 0] })`. Pictures: `docs/characters-3d.jpg` and `docs/characters-2d.jpg`.',
  '',
  '| id | who | tags |',
  '|---|---|---|',
  ...names.map((n) => `| \`${n}\` | ${ROLE_INFO[n].about} | ${ROLE_INFO[n].tags.join(' ')} |`),
  '',
  `## Things to wear (${items.length})`,
  '',
  'Use one with `wear: [{ style: \'scarf\', color: \'#c23b32\' }]`. One piece fits in each slot. Pictures: `docs/wardrobe-1.jpg` to `docs/wardrobe-3.jpg`.',
  '',
  ...slots.flatMap((slot) => {
    const here = items.filter((i) => i.slot === slot);
    if (!here.length) return [];
    const own = here.filter((i) => !i.tags.includes('built-in'));
    const basic = here.filter((i) => i.tags.includes('built-in')).map((i) => `\`${i.id}\``);
    return [`### Slot: ${slot}`, '', ...own.map((i) => `- \`${i.id}\`: ${i.about}. *${i.tags.join(' ')}*`), ...(basic.length ? [`- Also: ${basic.join(' ')}`] : []), ''];
  }),
];
const file = '.claude/skills/stick-character/references/catalogue.md';
fs.mkdirSync('.claude/skills/stick-character/references', { recursive: true });
fs.writeFileSync(file, lines.join('\n'));
console.log(`${file}: ${names.length} characters, ${items.length} wearables`);
