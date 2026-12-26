/** The ways of fighting that existed before there were arts. As a `style` they stay as they were; as an art they have a level, a mind and weaknesses. */
import { defineArt, definePower } from '../skill/arts.ts';

defineArt('martial', {
  words: ['martial arts', 'eastern', 'dojo'],
  about: 'Clean kicks and straight hands from a deep, quiet stance',
  stance: 'martial', from: ['martial'],
  answers: { parry: 2, sidestep: 2, block: 1.5, lean: 1, duck: 1, hop: 1.5 },
  combos: [['jab', 'cross'], ['front kick', 'cross'], ['round kick', 'spin kick'], ['jab', 'side kick'], ['cross', 'elbow', 'knee'], ['jab', 'cross', 'round kick']],
  finishes: ['spin kick', 'side kick', 'flying kick', 'shoulder throw'],
  distance: 1.65, rest: [12, 24], circles: 0.5,
  acts: { opens: ['waits', 'circles'], between: ['circles', 'waits'], teases: ['taunts'], wins: ['breathes'] },
  weak: { near: 1.25, throw: 1.2 },
});
defineArt('hero', {
  words: ['superhero', 'action hero'],
  about: 'Big, clear blows of the cinema, fists first',
  stance: 'hero', moves: { jab: 1, cross: 1.5, hook: 1.3, swing: 1, uppercut: 1, 'body blow': 1, 'front kick': 1, 'side kick': 1, 'spin kick': 0.7, 'flying kick': 0.5, 'flying punch': 0.5 },
  answers: { block: 1.5, parry: 1, lean: 1, sidestep: 1.2, catch: 1.5 },
  combos: [['cross', 'hook'], ['body blow', 'uppercut'], ['jab', 'cross', 'uppercut'], ['hook', 'spin kick']],
  finishes: ['uppercut', 'flying punch', 'spin kick'],
  distance: 1.6, rest: [12, 24], circles: 0.3,
  acts: { opens: ['waits'], between: ['circles', 'waits'], teases: ['taunts'], wins: ['breathes', 'dusts hands'] },
});
defineArt('mass', {
  words: ['mass hero', 'south', 'tamil', 'telugu'],
  about: 'One blow each, people fly, the shirt stays straight',
  stance: 'street', from: ['mass'], moves: { 'mega punch': 0, tackle: 0 },
  answers: { catch: 2, block: 1.5, lean: 1, duck: 1, sidestep: 1 },
  combos: [['slap', 'swing'], ['body blow', 'uppercut'], ['cross', 'front kick']],
  finishes: ['swing', 'spin kick', 'lift', 'uppercut'],
  distance: 1.6, rest: [16, 30], circles: 0.2,
  acts: { opens: ['adjusts cuff', 'cracks knuckles'], between: ['waits', 'circles'], teases: ['adjusts cuff', 'taunts'], wins: ['adjusts cuff', 'dusts hands'] },
});
defineArt('sword', {
  words: ['swordsman', 'fencing', 'talwar', 'kendo', 'kenjutsu', 'weapons'],
  about: 'Everything with something in the hand; without it he kicks and gives ground',
  stance: 'unarmed', moves: { 'front kick': 1.5, 'side kick': 1, push: 1, elbow: 0.7, jab: 0.5 },
  answers: { parry: 3, back: 1.5, sidestep: 1.5, duck: 1, hop: 1 },
  finishes: ['side kick', 'front kick'],
  distance: 1.9, rest: [12, 26], circles: 0.6,
  acts: { opens: ['circles', 'spins it'], between: ['circles', 'backs off'], teases: ['spins it'], wins: ['waits'] },
  weapons: ['sword', 'staff', 'dagger', 'spear', 'mace'],
  weak: { near: 1.3, throw: 1.3 },
});

definePower('fire', { words: ['flames', 'aag'], about: 'Flames from the hands', moves: { fire: 1 } });
definePower('energy', { words: ['chi', 'ki', 'light', 'blast'], about: 'A ball of light, gathered at the hip', moves: { 'energy blast': 1 } });
definePower('strength', { words: ['super strength', 'strong', 'giant strength'], about: 'One blow sends people through the air; lifts them over the head', moves: { 'mega punch': 1, lift: 0.8, 'spin throw': 0.7 } });
definePower('flight', { words: ['flying', 'fly'], about: 'Comes from above, and stays there', moves: { 'flying punch': 1.4, 'flying kick': 1 }, acts: ['hovers'], enters: ['flies over', 'lands'] });
definePower('speed', { words: ['super speed', 'fast', 'lightning'], about: 'Is somewhere else before he is seen', moves: { 'flying punch': 0.6 }, acts: ['dashes'], enters: ['dashes'] });
definePower('shockwave', { words: ['earth', 'quake', 'ground'], about: 'A fist in the ground, and nobody stands', acts: ['ground punch'], enters: ['lands'] });
