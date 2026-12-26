/**
 * Ready-made characters, named by role. Optional: the engine never uses them.
 *
 *   actor({ look: ROLES.wizard, at: [0, 0] })     the look only
 *   role('wizard', { at: [0, 0] })                the look, and how they walk, rest and speak
 *   ROLES.wizard.extend({ hat: ... })             a changed copy
 *   class Witch extends roleClass('wizard') {}    a new type built on it
 *   findRoles('india village')                    search by role, era, place or mood
 */
import '../parts.ts';
import '../wardrobe.ts';
import { NINJAS } from './ninja.ts';
import { AKHARA } from './akhara.ts';
import type { Actor, ActorOptions, Personality } from '../actor.ts';
import { character, type ActorClass, type CharacterDesign } from '../design.ts';
import { fur, Person } from '../person.ts';

const KID = { hip: 0.4, leg: 0.215, torso: 0.36, waist: 0.14, chest: 0.1, shoulder: 0.29, arm: 0.195, head: 0.24, foot: 0.105 };
/** An animal on two legs, in two colours of fur. */
function beast(color: string, light: string, o: { build: Partial<CharacterDesign['build']>; ears?: string; snout?: number; tail?: { length: number; thick: number }; wear: { style: string; color?: string; accent?: string; [k: string]: unknown }[] }): CharacterDesign {
  const f = fur(color, light);
  return character({ outfit: { style: 'plain', color } }).extend({
    ...f, hair: null, build: o.build, wear: o.wear,
    parts: [{ style: 'ears', color, accent: light, shape: o.ears ?? 'pointy' }, { style: 'snout', color: light === '#ffc2cf' ? '#ffffff' : light, accent: '#2b2226', length: o.snout ?? 0.35 }, { style: 'tail', on: 'body', color, accent: light, ...o.tail }],
    face: { eyesUp: 0.1, mouthUp: -0.14, brows: false },
    art: { arms: color, legs: color, hands: color, feet: color, limb: 1.4, footSize: 1.35 },
  });
}

export const ROLES = {
  ...NINJAS,
  ...AKHARA,
  student: character({ hair: { style: 'short', color: '#4a2c1d' }, hat: { style: 'cap', color: '#2c4a86', accent: '#1c3160' }, outfit: { style: 'hoodie', color: '#e4573f', accent: '#fff3df' }, glasses: true }),
  manager: character({ hair: { style: 'bun', color: '#3a221a' }, outfit: { style: 'polo', color: '#1f9d8f', accent: '#f6c945' } }),
  shopkeeper: character({ hair: { style: 'short', color: '#2b2226' }, hat: { style: 'turban', color: '#e8952e', accent: '#a85a12' }, outfit: { style: 'apron', color: '#7a4fb0', accent: '#f4e6c8' }, moustache: '#2b2226' }),
  officer: character({ hair: { style: 'short', color: '#33272a' }, hat: { style: 'police', color: '#33405f', accent: '#1b2236' }, outfit: { style: 'uniform', color: '#c4a36a', accent: '#f2c33d' }, moustache: '#33272a' }),
  tycoon: character({ build: 'round', hair: { style: 'bald', color: '#9298a5' }, hat: { style: 'tophat', color: '#f6f0e6', accent: '#2a2230' }, outfit: { style: 'suit', color: '#6b2550', accent: '#e2b23c' }, moustache: '#5c5560' }),
  elder: character({ hair: { style: 'bald', color: '#b9bec9' }, outfit: { style: 'kurta', color: '#f0dfb8', accent: '#a4672b' }, glasses: true, beard: '#d8dbe2' }),
  scientist: character({ build: 'thin', hair: { style: 'spiky', color: '#e8e6ee' }, outfit: { style: 'labcoat', color: '#f4f6fa', accent: '#5b86c4' }, glasses: true }),
  warrior: character({ build: 'boss', hair: { style: 'ponytail', color: '#241b22' }, hat: { style: 'headband', color: '#c9342f' }, outfit: { style: 'armor', color: '#a8322d', accent: '#f0c14b' } }),
  cowboy: character({ build: 'tall', hair: { style: 'short', color: '#7a4526' }, hat: { style: 'cowboy', color: '#8a5a34', accent: '#3d2417' }, outfit: { style: 'vest', color: '#c94b32', accent: '#6e2a1f' }, moustache: '#7a4526' }),
  builder: character({ hair: { style: 'ponytail', color: '#7c3f22' }, hat: { style: 'hardhat', color: '#ffc933', accent: '#e08a12' }, outfit: { style: 'overalls', color: '#3565a8', accent: '#f3ead8' } }),
  king: character({ build: 'round', hair: { style: 'curly', color: '#6b4a34' }, hat: { style: 'crown', color: '#ffcb3d', accent: '#d8324a' }, outfit: { style: 'sash', color: '#5d2f8c', accent: '#f1c44c' }, beard: '#6b4a34' }),
  chef: character({ build: 'round', hair: { style: 'short', color: '#2b2226' }, hat: { style: 'chef', color: '#fbfaf6' }, outfit: { style: 'labcoat', color: '#fbfaf6', accent: '#d8453a' }, moustache: '#2b2226' }),
  thief: character({ build: 'thin', hair: { style: 'short', color: '#2b2226' }, hat: { style: 'beanie', color: '#3c4152', accent: '#272b38' }, outfit: { style: 'stripes', color: '#f1ece2', accent: '#2b2a35' } }),
  pilot: character({ hair: { style: 'short', color: '#5b3a24' }, outfit: { style: 'jacket', color: '#7c4a2c', accent: '#f2e9d8' }, sunglasses: true, headset: true }),
  child: character({ build: 'kid', hair: { style: 'curly', color: '#5a3320' }, outfit: { style: 'stripes', color: '#ffd23f', accent: '#ef6f3c' }, blush: true }),
  dancer: character({ hair: { style: 'afro', color: '#40261d' }, outfit: { style: 'jacket', color: '#d63f86', accent: '#ffe27a' }, sunglasses: true }),

  // ---------------------------------------------- everyday and jobs
  schoolgirl: character({ build: 'kid', hair: { style: 'ponytail', color: '#2b2226' }, wear: [{ style: 'school shirt', color: '#ffffff', accent: '#c23b32' }, { style: 'skirt', color: '#2c4a86' }, { style: 'school bag', color: '#e4573f', accent: '#ffd23f' }, { style: 'sneakers', color: '#2c4a86' }], blush: true }),
  teacher: character({ wear: [{ style: 'headscarf', color: '#3f8f8a', accent: '#f6e3b8' }, { style: 'long kurta', color: '#e8b0a0', accent: '#8c3f5a' }, { style: 'trousers', color: '#8c3f5a', wide: 1.3 }, { style: 'glasses' }], art: { feet: '#4a3226', footSize: 1.15 } }),
  doctor: character({ hair: { style: 'bun', color: '#5a3320' }, outfit: { style: 'labcoat', color: '#fbfcff', accent: '#4fb3a8' }, wear: [{ style: 'stethoscope' }, { style: 'trousers', color: '#4fb3a8' }], glasses: true, art: { sleeves: { color: '#fbfcff', length: 0.92, wide: 1.2 }, feet: '#ffffff', footSize: 1.3 } }),
  clerk: character({ build: 'thin', hair: { style: 'short', color: '#6b4a34' }, wear: [{ style: 'school shirt', color: '#dfeaf7', accent: '#c23b32' }, { style: 'blazer', color: '#5b6478', accent: '#2b3040' }, { style: 'trousers', color: '#3b4152' }, { style: 'glasses' }], art: { feet: '#20161a', footSize: 1.25 } }),
  detective: character({ build: 'tall', hair: { style: 'short', color: '#2b2226' }, hat: { style: 'bowler', color: '#8a6a44', accent: '#3a2a20' }, wear: [{ style: 'school shirt', color: '#f1ece2', accent: '#3a2a20' }, { style: 'trench coat', color: '#b58a55', accent: '#6b4a34' }, { style: 'trousers', color: '#4a4038' }], moustache: '#2b2226', art: { feet: '#3a2a20', footSize: 1.3 } }),
  athlete: character({ build: 'tall', hair: { style: 'curly', color: '#2b2226' }, hat: { style: 'headband', color: '#ffffff' }, wear: [{ style: 'jersey', color: '#e4352b', accent: '#ffffff', number: 10 }, { style: 'shorts', color: '#ffffff' }, { style: 'sneakers', color: '#e4352b' }] }),
  artist: character({ build: 'thin', hair: { style: 'long', color: '#8a4a2a' }, wear: [{ style: 'beret', color: '#c23b32' }, { style: 'striped tee', color: '#fdf6ea', accent: '#20263a' }, { style: 'trousers', color: '#20263a' }, { style: 'scarf', color: '#f0a83a', accent: '#f0a83a' }] }),
  rockstar: character({ build: 'thin', hair: { style: 'spiky', color: '#e0349a' }, wear: [{ style: 'tshirt', color: '#f4f0ea', accent: '#20161a', logo: 'bolt' }, { style: 'leather jacket' }, { style: 'trousers', color: '#2b2730', wide: 0.95 }, { style: 'boots', color: '#2b2730' }, { style: 'sunglasses' }] }),
  prisoner: character({ hair: { style: 'bald', color: '#4a3a34' }, wear: [{ style: 'prison stripes' }], beard: '#4a3a34' }),
  clown: character({ build: 'round', hair: { style: 'curly', color: '#ff6a2a' }, wear: [{ style: 'party hat', color: '#3fa7ff', accent: '#ffe14d' }, { style: 'clown nose' }, { style: 'tshirt', color: '#ffe14d' }, { style: 'trousers', color: '#8c4fd0', wide: 1.9, length: 0.86 }, { style: 'bow tie', color: '#e4352b' }, { style: 'gloves' }], blush: true, art: { feet: '#e4352b', footSize: 2.1 } }),

  // ---------------------------------------------- India, village and city
  grandmother: character({ build: 'short', hair: { style: 'bun', color: '#d5d8e0' }, wear: [{ style: 'sari', color: '#7f5fb5', accent: '#f2c33d', blouse: '#f1ece2' }, { style: 'bindi' }, { style: 'glasses' }, { style: 'bangles' }] }),
  bride: character({ hair: { style: 'bun', color: '#20161a' }, wear: [{ style: 'sari', color: '#c2163e', accent: '#f2c33d' }, { style: 'garland' }, { style: 'tiara' }, { style: 'bindi' }, { style: 'earrings' }, { style: 'bangles' }] }),
  farmer: character({ build: 'thin', hair: { style: 'short', color: '#2b2226' }, hat: { style: 'turban', color: '#e4573f', accent: '#ffd23f' }, wear: [{ style: 'long kurta', color: '#fbf4e4', accent: '#d9a13a' }, { style: 'dhoti', color: '#fbf4e4' }, { style: 'sandals' }], moustache: '#2b2226' }),
  fisher: character({ hair: { style: 'short', color: '#20161a' }, hat: { style: 'headband', color: '#e4573f' }, wear: [{ style: 'tshirt', color: '#f6f0e2' }, { style: 'lungi', color: '#2f7fb0', accent: '#f1ece2' }], moustache: '#20161a' }),
  politician: character({ build: 'round', hair: { style: 'bald', color: '#c9ccd6' }, wear: [{ style: 'boat cap' }, { style: 'long kurta', color: '#fbf7ee', accent: '#e3dccb' }, { style: 'bandhgala', color: '#c2662d', accent: '#fff3df' }, { style: 'trousers', color: '#fbf7ee', wide: 1.15 }, { style: 'garland' }], moustache: '#c9ccd6', glasses: true }),
  monk: character({ hair: { style: 'none', color: '#000000' }, wear: [{ style: 'robe', color: '#e8842a', accent: '#a8431c' }, { style: 'pearls', color: '#7a4526' }, { style: 'sandals' }] }),

  // ---------------------------------------------- history and fantasy
  knight: character({ build: 'boss', hair: { style: 'short', color: '#6b4a34' }, wear: [{ style: 'plate armour', accent: '#2456c9' }, { style: 'knight helmet', accent: '#2456c9' }, { style: 'cape', color: '#2456c9', accent: '#f2c33d' }, { style: 'boots', color: '#6b7488' }] }),
  wizard: character({ build: 'thin', hair: { style: 'long', color: '#e6e8ef' }, wear: [{ style: 'wizard hat', color: '#3d4fb0' }, { style: 'robe', color: '#3d4fb0', accent: '#f2c33d', stars: true }], beard: '#e6e8ef', moustache: '#e6e8ef' }),
  pirate: character({ hair: { style: 'long', color: '#2b2226' }, wear: [{ style: 'pirate hat' }, { style: 'striped tee', color: '#f6efe2', accent: '#a8343f' }, { style: 'trousers', color: '#4a3a44', length: 0.7, wide: 1.4 }, { style: 'belt', color: '#6b4a34' }, { style: 'boots', color: '#3a2a20' }, { style: 'eyepatch' }], beard: '#2b2226' }),
  viking: character({ build: 'boss', hair: { style: 'long', color: '#d9772b' }, wear: [{ style: 'viking helmet' }, { style: 'tunic', color: '#6b7a4a', accent: '#6b4326' }, { style: 'cape', color: '#7a5a40', accent: '#c9ccd6', length: 0.4 }, { style: 'boots', color: '#5a3a28' }, { style: 'trousers', color: '#8a7a5a' }], beard: '#d9772b' }),
  princess: character({ hair: { style: 'long', color: '#e0a63a' }, wear: [{ style: 'gown', color: '#e87fae', accent: '#fff0dc' }, { style: 'tiara', accent: '#e4353f' }, { style: 'necklace' }], blush: true }),
  archer: character({ build: 'thin', hair: { style: 'ponytail', color: '#b5562a' }, wear: [{ style: 'tunic', color: '#4a8a4f', accent: '#7a5230' }, { style: 'quiver' }, { style: 'boots', color: '#6b4326' }, { style: 'trousers', color: '#8a7a5a', wide: 0.95 }] }),
  philosopher: character({ build: 'short', hair: { style: 'bald', color: '#eceef3' }, wear: [{ style: 'toga' }, { style: 'sandals' }], beard: '#eceef3' }),

  // ---------------------------------------------- heroes and villains
  hero: character({ build: { waist: 0.165, chest: 0.175, depth: 0.12, torso: 0.56, shoulder: 0.47, hip: 0.72, leg: 0.37, arm: 0.3 }, hair: { style: 'short', color: '#20161a' }, wear: [{ style: 'hero suit' }, { style: 'cape', color: '#d8324a', accent: '#ffd23f' }, { style: 'eye mask', color: '#d8324a' }] }),
  mastermind: character({ build: 'tall', hair: { style: 'none', color: '#000000' }, wear: [{ style: 'suit', color: '#2a2438', accent: '#8f2fd0' }, { style: 'cape', color: '#2a2438', lining: '#8f2fd0', accent: '#c9ccd6', length: 0.75 }, { style: 'monocle' }, { style: 'gloves', color: '#8f2fd0' }, { style: 'trousers', color: '#2a2438' }], moustache: '#20161a', art: { sleeves: { color: '#2a2438', length: 0.9, wide: 1.1 } } }),
  astronaut: character({ hair: { style: 'short', color: '#7c4526' }, wear: [{ style: 'spacesuit' }, { style: 'space helmet' }, { style: 'jetpack' }] }),

  // ---------------------------------------------- not human
  robot: character({ build: { hip: 0.6, leg: 0.31, torso: 0.46, waist: 0.17, chest: 0.18, depth: 0.12, shoulder: 0.38, arm: 0.27, head: 0.25, headSquare: 0.75, headWide: 1.12, headTall: 0.9, bodySquare: 0.75 }, skin: '#cfd6e4', hair: { style: 'none', color: '#000000' }, outfit: { style: 'plain', color: '#4fa3c9' }, parts: [{ style: 'aerial', color: '#8b93a8', accent: '#ff5d5d' }], face: { eyes: 'led', mouth: 'wave', brows: false }, art: { arms: '#8b93a8', legs: '#8b93a8', hands: '#4fa3c9', feet: '#5b647a', handSize: 1.4, footSize: 1.5, limb: 1.1 } }),
  fox: beast('#e8772e', '#fff3df', { build: { hip: 0.5, leg: 0.265, torso: 0.44, shoulder: 0.36, arm: 0.24, waist: 0.15, headWide: 1.1, headTall: 0.92 }, tail: { length: 0.55, thick: 0.065 }, wear: [{ style: 'bandhgala', color: '#2f6b4f', accent: '#f2c33d' }, { style: 'scarf', color: '#f2c33d', accent: '#fff3df', length: 0.4 }] }),
  rabbit: beast('#f1ece6', '#ffc2cf', { build: { ...KID, waist: 0.15 }, ears: 'long', tail: { length: 0.06, thick: 0.07 }, snout: 0.12, wear: [{ style: 'overalls', color: '#4f8fd0', accent: '#ffe3b0' }] }),
  bear: beast('#8a5a3a', '#e8c9a0', { build: { hip: 0.52, leg: 0.27, torso: 0.52, shoulder: 0.42, arm: 0.28, waist: 0.25, chest: 0.17, depth: 0.16, head: 0.29, headWide: 1.08, headTall: 0.94 }, ears: 'round', tail: { length: 0.08, thick: 0.05 }, wear: [{ style: 'checked shirt', color: '#c94b32' }] }),
  alien: character({ build: { hip: 0.44, leg: 0.235, torso: 0.38, waist: 0.14, chest: 0.09, depth: 0.1, shoulder: 0.3, arm: 0.27, head: 0.29, headWide: 1.16, headTall: 1.02 }, skin: '#a5e27a', hair: { style: 'none', color: '#000000' }, wear: [{ style: 'tshirt', color: '#5a4bd0', accent: '#ffd23f', logo: 'star' }], parts: [{ style: 'antennae', color: '#86c65c', accent: '#ff7ac0' }], face: { eyes: 'almond', brows: false, size: 1.12, gap: 1.12, eyesUp: 0.04 }, art: { arms: '#a5e27a', legs: '#a5e27a', hands: '#a5e27a', feet: '#5a4bd0', footSize: 1.4 } }),
  ghost: character({ build: { hip: 0.5, leg: 0.27, torso: 0.46, waist: 0.17, chest: 0.13, depth: 0.12, shoulder: 0.38, arm: 0.22, headTall: 1.04 }, skin: '#f3f6ff', hair: { style: 'none', color: '#000000' }, outfit: { style: 'plain', color: '#f3f6ff' }, wear: [{ style: 'skirt', color: '#f3f6ff', length: 0.42 }], face: { eyes: 'almond', brows: false, size: 0.95 }, art: { arms: '#f3f6ff', hands: '#f3f6ff', legs: false, inkColor: '#39406b', limb: 1.3 } }),
};
export type RoleName = keyof typeof ROLES;

type Info = { about: string; tags: string[]; personality?: Partial<Personality> };
/** What each role is, for searching, and how they usually behave. */
export const ROLE_INFO: Record<RoleName, Info> = {
  pehlwan: { about: 'Wrestler of the akhara in a red langot, bare chest, moustache', tags: ['india', 'village', 'sport', 'strong', 'wrestler', 'warrior', 'action'], personality: { walkStyle: 'strut', restFace: 'neutral', energy: 0.9 } },
  'kalari fighter': { about: 'Kalaripayattu fighter from Kerala in a short white mundu with a red band', tags: ['india', 'kerala', 'history', 'warrior', 'sport', 'quick', 'action'], personality: { restFace: 'neutral', quickness: 1.2 } },
  'silambam fighter': { about: 'Staff fighter from Tamil Nadu in a yellow dhoti with a sash and a headband', tags: ['india', 'south', 'village', 'warrior', 'sport', 'quick', 'action'], personality: { restFace: 'smile', quickness: 1.2, energy: 1.2 } },
  'gatka player': { about: 'Gatka player in a blue kurta with an orange sash', tags: ['india', 'punjab', 'festival', 'warrior', 'sport', 'quick', 'action'], personality: { restFace: 'smile', quickness: 1.2, energy: 1.2 } },
  'mass hero': { about: 'Hero of South Indian mass cinema: open shirt, folded lungi, shades', tags: ['india', 'south', 'hero', 'action', 'strong', 'proud', 'cool'], personality: { walkStyle: 'strut', restFace: 'bored', energy: 0.8 } },
  student: { about: 'Boy in a red hoodie, cap and glasses', tags: ['everyday', 'young', 'city', 'modern', 'friendly'], personality: { restFace: 'neutral', energy: 1.1 } },
  manager: { about: 'Capable woman with a bun and a teal polo', tags: ['everyday', 'job', 'office', 'modern', 'calm', 'woman'], personality: { restFace: 'neutral' } },
  ninja: { about: 'Ninja in a dark suit with hood, sash, a sword on the back and throwing stars', tags: ['ninja', 'japan', 'history', 'warrior', 'night', 'quick', 'sneaky', 'action'], personality: { walkStyle: 'prowl', restFace: 'bored', quickness: 1.3, energy: 1.1 } },
  'blue ninja': { about: 'Ninja in dark blue with a pale sash', tags: ['ninja', 'japan', 'history', 'warrior', 'night', 'water', 'quick'], personality: { walkStyle: 'prowl', restFace: 'bored', quickness: 1.3, energy: 1.1 } },
  'winter ninja': { about: 'Ninja in white for the snow', tags: ['ninja', 'japan', 'history', 'warrior', 'winter', 'snow', 'quick'], personality: { walkStyle: 'prowl', restFace: 'bored', quickness: 1.3, energy: 1.1 } },
  'ninja leader': { about: 'Leader of the ninjas in red with a golden plate and two swords', tags: ['ninja', 'japan', 'history', 'warrior', 'villain', 'strong', 'proud'], personality: { walkStyle: 'strut', restFace: 'angry', quickness: 1.2, energy: 1 } },
  shopkeeper: { about: 'Tea seller with a turban, apron and moustache', tags: ['india', 'village', 'city', 'job', 'food', 'friendly'], personality: { restFace: 'smile', energy: 1.15 } },
  officer: { about: 'Police officer with a peaked cap and moustache', tags: ['job', 'police', 'law', 'strict', 'city', 'modern'], personality: { walkStyle: 'strut', restFace: 'bored', energy: 0.8 } },
  tycoon: { about: 'Rich round man in a top hat and suit', tags: ['rich', 'villain', 'business', 'history', 'proud'], personality: { walkStyle: 'strut', restFace: 'smug', quickness: 0.85 } },
  elder: { about: 'Old man in a kurta with a white beard', tags: ['india', 'village', 'old', 'wise', 'calm'], personality: { walkStyle: 'tired', restFace: 'smile', quickness: 0.8, energy: 0.7 } },
  scientist: { about: 'Wild-haired professor in a lab coat', tags: ['job', 'science', 'inventor', 'nervous', 'modern', 'comedy'], personality: { restFace: 'curious', energy: 1.3, quickness: 1.2 } },
  warrior: { about: 'Armoured fighter with a red headband', tags: ['history', 'warrior', 'japan', 'strong', 'serious'], personality: { walkStyle: 'strut', restFace: 'neutral', energy: 0.85 } },
  cowboy: { about: 'Tall rider in a wide hat and checked vest', tags: ['history', 'desert', 'adventure', 'cool'], personality: { walkStyle: 'strut', restFace: 'smug', energy: 0.8 } },
  builder: { about: 'Engineer in a hard hat and overalls', tags: ['job', 'building', 'modern', 'cheerful', 'woman'], personality: { restFace: 'smile' } },
  king: { about: 'Round king with a crown, sash and beard', tags: ['royal', 'history', 'fantasy', 'proud'], personality: { walkStyle: 'strut', restFace: 'neutral', quickness: 0.85 } },
  chef: { about: 'Plump cook in white with a tall hat', tags: ['job', 'food', 'cheerful'], personality: { restFace: 'smile', energy: 1.2 } },
  thief: { about: 'Skinny burglar in stripes and a beanie', tags: ['villain', 'crime', 'sneaky', 'comedy', 'night'], personality: { walkStyle: 'sneak', restFace: 'smug', quickness: 1.15 } },
  pilot: { about: 'Pilot in a brown jacket, headset and dark glasses', tags: ['job', 'air', 'cool', 'adventure'], personality: { walkStyle: 'strut', restFace: 'neutral' } },
  child: { about: 'Small curly-haired child in stripes', tags: ['kid', 'young', 'everyday', 'cheerful'], personality: { restFace: 'smile', energy: 1.4, quickness: 1.2 } },
  dancer: { about: 'Disco star with a huge afro and pink jacket', tags: ['stage', 'music', 'cool', 'retro', 'party'], personality: { walkStyle: 'strut', restFace: 'smile', energy: 1.4 } },
  schoolgirl: { about: 'Schoolgirl with a ponytail, tie, skirt and red bag', tags: ['kid', 'young', 'school', 'cheerful', 'girl', 'modern'], personality: { restFace: 'smile', energy: 1.3, quickness: 1.15 } },
  teacher: { about: 'Teacher with a headscarf, long tunic and glasses', tags: ['job', 'school', 'woman', 'kind', 'faith', 'modern'], personality: { restFace: 'smile', energy: 0.9 } },
  doctor: { about: 'Doctor in a white coat with a stethoscope', tags: ['job', 'hospital', 'woman', 'calm', 'modern'], personality: { restFace: 'neutral', quickness: 1.1 } },
  clerk: { about: 'Thin office worker in a grey suit and red tie', tags: ['job', 'office', 'city', 'tired', 'modern', 'everyday'], personality: { walkStyle: 'tired', restFace: 'bored', energy: 0.7 } },
  detective: { about: 'Detective in a long coat and round hat', tags: ['job', 'mystery', 'law', 'history', 'clever'], personality: { restFace: 'curious', energy: 0.8, quickness: 0.9 } },
  athlete: { about: 'Tall footballer with a headband and number 10', tags: ['sport', 'strong', 'modern', 'cheerful'], personality: { restFace: 'smile', energy: 1.3, quickness: 1.25 } },
  artist: { about: 'Painter with a red beret, stripes and a yellow scarf', tags: ['art', 'dreamy', 'city', 'woman', 'france'], personality: { restFace: 'curious', quickness: 0.9 } },
  rockstar: { about: 'Rock singer with pink spikes and a leather jacket', tags: ['music', 'stage', 'cool', 'night', 'rebel'], personality: { walkStyle: 'strut', restFace: 'smug', energy: 1.4 } },
  prisoner: { about: 'Bearded convict in striped jail clothes', tags: ['crime', 'villain', 'comedy', 'tired'], personality: { walkStyle: 'tired', restFace: 'sad', energy: 0.8 } },
  clown: { about: 'Round clown with a red nose and enormous shoes', tags: ['comedy', 'party', 'stage', 'kid', 'cheerful'], personality: { restFace: 'happy', energy: 1.5 } },
  grandmother: { about: 'Small grandmother in a purple sari and glasses', tags: ['india', 'old', 'family', 'woman', 'kind', 'village'], personality: { walkStyle: 'tired', restFace: 'smile', quickness: 0.8, energy: 0.8 } },
  bride: { about: 'Bride in a red and gold sari with a garland', tags: ['india', 'wedding', 'festival', 'woman', 'happy'], personality: { restFace: 'smile', quickness: 0.85, energy: 0.8 } },
  farmer: { about: 'Village farmer in a dhoti and red turban', tags: ['india', 'village', 'job', 'farm', 'honest'], personality: { restFace: 'neutral', energy: 0.9 } },
  fisher: { about: 'Fisherman in a checked lungi', tags: ['india', 'village', 'sea', 'job', 'relaxed'], personality: { restFace: 'smile', quickness: 0.9 } },
  politician: { about: 'Smiling leader with a white cap and garland', tags: ['india', 'power', 'city', 'proud', 'comedy'], personality: { walkStyle: 'strut', restFace: 'smile', energy: 1.2 } },
  monk: { about: 'Calm monk in an orange robe', tags: ['faith', 'history', 'calm', 'wise', 'mountain'], personality: { restFace: 'asleep', energy: 0.6, quickness: 0.8, restHands: { L: { right: -0.03, up: 0.3, forward: 0.22 }, R: { right: 0.03, up: 0.3, forward: 0.22 } } } },
  knight: { about: 'Knight in full armour with a blue plume and cape', tags: ['history', 'fantasy', 'warrior', 'brave', 'strong'], personality: { walkStyle: 'strut', restFace: 'neutral', quickness: 0.9 } },
  wizard: { about: 'White-bearded wizard in a starry blue robe', tags: ['fantasy', 'magic', 'old', 'wise'], personality: { restFace: 'curious', quickness: 0.85 } },
  pirate: { about: 'Pirate captain with an eyepatch and skull hat', tags: ['history', 'sea', 'villain', 'adventure'], personality: { walkStyle: 'strut', restFace: 'smug', energy: 1.2 } },
  viking: { about: 'Huge red-bearded viking with a horned helmet', tags: ['history', 'warrior', 'strong', 'loud', 'cold'], personality: { walkStyle: 'strut', restFace: 'angry', energy: 1.3 } },
  princess: { about: 'Princess in a pink gown and tiara', tags: ['royal', 'fantasy', 'woman', 'young', 'kind'], personality: { restFace: 'smile', energy: 0.9 } },
  archer: { about: 'Forest archer in green with a quiver', tags: ['fantasy', 'history', 'forest', 'warrior', 'woman', 'quick'], personality: { restFace: 'neutral', quickness: 1.2, energy: 1.1 } },
  philosopher: { about: 'Short bearded thinker in a toga', tags: ['history', 'wise', 'old', 'greece', 'comedy'], personality: { restFace: 'curious', quickness: 0.8, energy: 0.9 } },
  hero: { about: 'Caped hero with a mask and a lightning badge', tags: ['hero', 'strong', 'brave', 'city', 'action'], personality: { walkStyle: 'strut', restFace: 'smug', energy: 1.2, restHands: { L: { right: -0.21, up: 0.12, forward: 0.06 }, R: { right: 0.21, up: 0.12, forward: 0.06 } } } },
  mastermind: { about: 'Tall villain with a monocle and purple-lined cape', tags: ['villain', 'clever', 'rich', 'evil', 'spooky'], personality: { restFace: 'smug', quickness: 0.85, energy: 0.8, restHands: { R: { right: 0.05, up: 0.3, forward: 0.2 }, L: { right: -0.04, up: 0.27, forward: 0.22 } } } },
  astronaut: { about: 'Astronaut with a round helmet and jetpack', tags: ['space', 'future', 'science', 'adventure', 'job'], personality: { restFace: 'curious', quickness: 0.8 } },
  robot: { about: 'Boxy robot with a screen face', tags: ['robot', 'future', 'science', 'machine', 'nonhuman'], personality: { walkStyle: 'machine', energy: 0.7, speech: { nods: false, speed: 1.3 } } },
  fox: { about: 'Clever fox in a green jacket and yellow scarf', tags: ['animal', 'forest', 'clever', 'nonhuman', 'fable'], personality: { restFace: 'smug', quickness: 1.15 } },
  rabbit: { about: 'Small white rabbit in blue dungarees', tags: ['animal', 'kid', 'nervous', 'cute', 'nonhuman', 'fable'], personality: { restFace: 'worried', energy: 1.4, quickness: 1.3 } },
  bear: { about: 'Big gentle bear in a checked shirt', tags: ['animal', 'strong', 'forest', 'kind', 'nonhuman', 'fable'], personality: { restFace: 'neutral', quickness: 0.8, energy: 0.8 } },
  alien: { about: 'Little green alien with springy feelers', tags: ['space', 'future', 'cute', 'curious', 'nonhuman'], personality: { restFace: 'curious', energy: 1.2 } },
  ghost: { about: 'Floating white ghost', tags: ['spooky', 'night', 'comedy', 'nonhuman', 'magic'], personality: { restFace: 'neutral', restPose: { lift: 0.14 }, energy: 0.8, quickness: 0.8 } },
};

/** An actor with a role's look and behaviour. Anything you give is changed for this one actor only. */
export function role(name: RoleName, o: ActorOptions = {}): Actor {
  return new (roleClass(name))(o);
}
const classes = new Map<RoleName, ActorClass<Person>>();
/** A class with a role's look and behaviour, to build your own type on: `class Witch extends roleClass('wizard') { ... }` */
export function roleClass(name: RoleName): ActorClass<Person> {
  let c = classes.get(name);
  if (!c) {
    if (!ROLES[name]) throw new Error(`role "${name}" does not exist. Use one of: ${Object.keys(ROLES).join(', ')}`);
    const { extend: _, ...design } = ROLES[name];
    const is = ROLE_INFO[name].personality ?? {};
    c = class extends Person {
      static design = design;
      constructor(o: ActorOptions = {}) {
        super(o);
        Object.assign(this, is, { role: name });
      }
    };
    Object.defineProperty(c, 'name', { value: name[0].toUpperCase() + name.slice(1) });
    classes.set(name, c);
  }
  return c;
}
/** Roles that match every word, best first: `findRoles('india old')`. With no full match, those that match some of it. */
export function findRoles(words: string): { name: RoleName; about: string; tags: string[] }[] {
  const want = words.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const all = (Object.keys(ROLES) as RoleName[]).map((name) => {
    const { about, tags } = ROLE_INFO[name];
    const score = want.reduce((n, w) => n + (name === w ? 3 : tags.includes(w) ? 2 : `${about.toLowerCase()} ${tags.join(' ')}`.includes(w) ? 1 : 0), 0);
    const hits = want.filter((w) => name === w || `${about.toLowerCase()} ${tags.join(' ')}`.includes(w)).length;
    return { name, about, tags, score, hits };
  }).filter((x) => x.hits);
  const best = Math.max(0, ...all.map((x) => x.hits));
  return all.filter((x) => x.hits === best).sort((a, b) => b.score - a.score).map(({ name, about, tags }) => ({ name, about, tags }));
}
