/** Muay Thai and kickboxing: slow steps, then a whole shin. The moves are in `thai.ts`. */
import { defineArt } from '../skill/arts.ts';
import './boxer.ts';
import './thai.ts';

defineArt('muay thai', {
  words: ['thai boxing', 'thai boxer', 'kickboxing', 'kickboxer', 'nak muay', 'thaiboxen'],
  about: 'Upright and patient, the front foot taps; then shin, knee and elbow with the whole weight behind them',
  stance: 'nak muay',
  moves: { 'low kick': 2.4, 'body kick': 1.8, teep: 1.6, elbow: 1.2, 'long knee': 1, 'snap jab': 1, 'straight right': 1, 'round kick': 0.6, 'spinning elbow': 0.4, 'flying knee': 0.4, 'clinch knees': 0.5 },
  answers: { 'shin check': 3, 'catches the leg': 1.6, block: 2.4, back: 1, lean: 1, parry: 0.8, duck: 0.3 },
  combos: [['snap jab', 'straight right', 'low kick'], ['straight right', 'low kick'], ['low kick', 'low kick', 'body kick'], ['teep', 'body kick'], ['straight right', 'elbow', 'long knee'], ['body kick', 'straight right']],
  finishes: ['flying knee', 'clinch knees', 'round kick', 'spinning elbow'],
  distance: 1.5, rest: [14, 28], circles: 0.25,
  acts: { opens: ['waits', 'marches'], between: ['marches', 'waits', 'circles'], teases: ['marches'], wins: ['breathes'] },
  // He turns slowly, and stands high: throws take him.
  weak: { throw: 1.4, near: 0.75, kick: 0.7, legs: 0.7, 'spin kick': 1.3 },
});
