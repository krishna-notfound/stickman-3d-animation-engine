/** What a thing is made of, and how it answers when something hits it. One line for each: the mark that stays, sparks, pieces, dust. */
import { nearest } from '../../custom.ts';

/** The mark that stays. */
export type MarkKind = 'hole' | 'splash' | 'wood' | 'crater' | 'glass' | 'pit' | 'rings' | 'cloth' | 'small' | 'none';
export interface Bits { n: number; colors: string[]; size: number; /** splinter: long and thin. chip: a corner. leaf: falls slowly and turns. grain: a dot. shard: clear and pointed. */ kind: 'splinter' | 'chip' | 'leaf' | 'grain' | 'shard'; /** Speed, 1 is usual. */ fast?: number; /** They lie there afterwards. */ stay?: boolean }
export interface Stuff {
  words?: string[];
  mark: MarkKind;
  /** Size of the mark against the hole of the gun. */
  size: number;
  color: string; light: string; dark: string;
  sparks: number;
  bits?: Bits;
  dust?: { n: number; color: string; size: number; /** 0 a puff at the wall, 1 a small fountain. */ up: number };
  /** The bullet does not go in, it flies off to the side. */
  bounces?: boolean;
  /** The ground: its surface looks up. */
  ground?: boolean;
  /** Something comes out: air, or a liquid. */
  leaks?: 'air' | 'liquid';
  /** Arrows, stars and knives stay stuck in it. */
  sticks?: boolean;
  /** Shots until it falls out of its frame. */
  holds?: number;
  /** Name of the sound for a list of effects. */
  sound: string;
}
export type StuffName = 'metal' | 'steel' | 'wood' | 'stone' | 'brick' | 'plaster' | 'glass' | 'earth' | 'sand' | 'snow' | 'water' | 'cloth' | 'leaves' | 'grass' | 'tyre' | 'barrel' | 'pipe' | 'lamp' | 'armour' | 'clothes' | (string & {});
const STUFFS = new Map<string, Stuff>();
export function defineStuff(name: string, s: Stuff): string { STUFFS.set(name, s); return name; }
export const stuffNames = (): string[] => [...STUFFS.keys()];
export function stuffOf(name: StuffName): Stuff & { name: string } {
  const k = name.toLowerCase().trim();
  for (const [n, s] of STUFFS) if (n === k || s.words?.includes(k)) return { ...s, name: n };
  const near = nearest(name, [...stuffNames(), ...[...STUFFS.values()].flatMap((s) => s.words ?? [])]);
  throw new Error(`Unknown stuff "${name}" in on: '...'.${near ? ` Did you mean "${near}"?` : ''} Use one of: ${stuffNames().join(', ')}.`);
}
const put = (all: Record<string, Stuff>) => { for (const [n, s] of Object.entries(all)) defineStuff(n, s); };
put({
  metal: { words: ['tin', 'sheet', 'sheet metal', 'car', 'plane', 'door', 'sign', 'can', 'bucket', 'aluminium'], mark: 'hole', size: 1, color: '#c9ced4', light: '#f4f6f8', dark: '#16171b', sparks: 15, dust: { n: 2, color: '#a9a7a8', size: 0.05, up: 0 }, sticks: true, sound: 'metal' },
  steel: { words: ['iron', 'thick steel', 'tank', 'rail', 'safe', 'anvil', 'engine', 'machine'], mark: 'splash', size: 1, color: '#aab0b7', light: '#e6eaee', dark: '#3a3d44', sparks: 26, dust: { n: 2, color: '#9d9b9c', size: 0.045, up: 0 }, bounces: true, sound: 'ricochet' },
  armour: { words: ['armor', 'vest', 'helmet', 'shield', 'breastplate'], mark: 'splash', size: 0.85, color: '#aab0b7', light: '#e6eaee', dark: '#3a3d44', sparks: 10, dust: { n: 2, color: '#b3aca3', size: 0.05, up: 0 }, bounces: true, sound: 'clank' },
  wood: { words: ['plank', 'crate', 'box', 'tree', 'trunk', 'fence', 'table', 'post', 'log', 'bamboo'], mark: 'wood', size: 1, color: '#e9c791', light: '#f8e3b8', dark: '#2b1a10', sparks: 0, bits: { n: 9, colors: ['#ecca94', '#d9ae72', '#b98650'], size: 0.026, kind: 'splinter', stay: true }, dust: { n: 3, color: '#dcc39c', size: 0.055, up: 0 }, sticks: true, sound: 'wood' },
  stone: { words: ['rock', 'concrete', 'road', 'asphalt', 'wall', 'marble', 'tile'], mark: 'crater', size: 1, color: '#d6d2cb', light: '#efece6', dark: '#6f6b67', sparks: 3, bits: { n: 9, colors: ['#bdb8b1', '#a09b95', '#d6d2cb'], size: 0.014, kind: 'chip', stay: true }, dust: { n: 6, color: '#d3cdc4', size: 0.085, up: 0.1 }, bounces: true, sound: 'stone' },
  brick: { words: ['bricks', 'brick wall', 'clay', 'pot'], mark: 'crater', size: 1.05, color: '#d98a63', light: '#f0b08b', dark: '#7a3a26', sparks: 0, bits: { n: 11, colors: ['#c8704b', '#a9553a', '#dd9672'], size: 0.015, kind: 'chip', stay: true }, dust: { n: 7, color: '#dda585', size: 0.095, up: 0.1 }, sound: 'stone' },
  plaster: { words: ['house wall', 'mud wall', 'chalk'], mark: 'crater', size: 1.15, color: '#cfa786', light: '#f2e6d4', dark: '#8a684e', sparks: 0, bits: { n: 9, colors: ['#f1ead9', '#d9cdb8'], size: 0.015, kind: 'chip', stay: true }, dust: { n: 7, color: '#efe6d6', size: 0.1, up: 0.1 }, sound: 'stone' },
  glass: { words: ['window', 'pane', 'mirror', 'windscreen', 'windshield'], mark: 'glass', size: 1, color: '#f2fbff', light: '#ffffff', dark: '#4c6472', sparks: 0, bits: { n: 9, colors: ['#e8f7ff', '#c5e3f0'], size: 0.016, kind: 'shard', stay: true }, holds: 3, sound: 'glass' },
  earth: { words: ['ground', 'mud', 'soil', 'field', 'dirt'], mark: 'pit', size: 1, color: '#7d5a3c', light: '#a27a54', dark: '#38261a', sparks: 0, bits: { n: 12, colors: ['#6b4a30', '#8c6746', '#52371f'], size: 0.012, kind: 'chip', stay: true, fast: 1.1 }, dust: { n: 8, color: '#b0906e', size: 0.075, up: 1 }, ground: true, sticks: true, sound: 'dirt' },
  sand: { words: ['desert', 'beach', 'dust'], mark: 'pit', size: 1.15, color: '#d9b67c', light: '#f2d9a6', dark: '#98713f', sparks: 0, bits: { n: 18, colors: ['#e3c48d', '#cda567'], size: 0.0055, kind: 'grain', fast: 1.25 }, dust: { n: 10, color: '#e9cf9f', size: 0.075, up: 1.15 }, ground: true, sticks: true, sound: 'dirt' },
  snow: { words: ['ice crust'], mark: 'pit', size: 1.3, color: '#e3edf7', light: '#ffffff', dark: '#9fb6cd', sparks: 0, bits: { n: 16, colors: ['#ffffff', '#dfeaf5'], size: 0.007, kind: 'grain', fast: 1.1 }, dust: { n: 10, color: '#f7fbff', size: 0.085, up: 1.05 }, ground: true, sticks: true, sound: 'snow' },
  water: { words: ['river', 'lake', 'sea', 'puddle', 'pond'], mark: 'rings', size: 1, color: '#dff4ff', light: '#ffffff', dark: '#4f9cc4', sparks: 0, bits: { n: 14, colors: ['#e4f6ff', '#b4e0f5'], size: 0.0085, kind: 'grain', fast: 1.5 }, ground: true, sound: 'splash' },
  cloth: { words: ['canvas', 'tent', 'parachute', 'sail', 'flag', 'curtain', 'awning', 'paper'], mark: 'cloth', size: 1.9, color: '#fff3cf', light: '#fffbea', dark: '#5b4632', sparks: 0, bits: { n: 4, colors: ['#efe6d2', '#d8ccb4'], size: 0.01, kind: 'leaf' }, dust: { n: 2, color: '#e9dfcb', size: 0.05, up: 0 }, sound: 'cloth' },
  leaves: { words: ['bush', 'hedge', 'leaf', 'crown'], mark: 'none', size: 1, color: '#6fa544', light: '#9fce62', dark: '#33591f', sparks: 0, bits: { n: 11, colors: ['#6fa544', '#8fc057', '#4d7f31'], size: 0.022, kind: 'leaf', stay: true }, sound: 'leaves' },
  grass: { words: ['corn', 'straw', 'hay', 'wheat'], mark: 'pit', size: 0.9, color: '#7d5a3c', light: '#a27a54', dark: '#38261a', sparks: 0, bits: { n: 13, colors: ['#84b04c', '#a9c765', '#5d8636'], size: 0.02, kind: 'leaf', stay: true }, dust: { n: 4, color: '#a78e6c', size: 0.06, up: 0.7 }, ground: true, sticks: true, sound: 'leaves' },
  tyre: { words: ['tire', 'wheel', 'balloon', 'tube', 'rubber'], mark: 'small', size: 1, color: '#4a4a50', light: '#7a7a82', dark: '#08080a', sparks: 0, bits: { n: 4, colors: ['#26262a', '#3d3d44'], size: 0.01, kind: 'chip' }, leaks: 'air', sticks: true, sound: 'air' },
  barrel: { words: ['tank of water', 'drum', 'cask', 'bottle', 'canister', 'jerrycan'], mark: 'hole', size: 1, color: '#c9ced4', light: '#f4f6f8', dark: '#16171b', sparks: 9, leaks: 'liquid', sticks: true, sound: 'metal' },
  pipe: { words: ['water pipe', 'hose', 'boiler'], mark: 'hole', size: 0.9, color: '#c9ced4', light: '#f4f6f8', dark: '#16171b', sparks: 7, leaks: 'liquid', sound: 'metal' },
  lamp: { words: ['bulb', 'lantern', 'streetlight', 'headlight', 'light'], mark: 'glass', size: 0.7, color: '#f2fbff', light: '#ffffff', dark: '#2c3238', sparks: 14, bits: { n: 14, colors: ['#fff7da', '#dbeaf0'], size: 0.013, kind: 'shard', stay: true }, holds: 1, sound: 'glass' },
  clothes: { words: ['body', 'person', 'shirt', 'coat'], mark: 'small', size: 1, color: '#efe6d8', light: '#fffaf0', dark: '#1c1518', sparks: 0, bits: { n: 3, colors: ['#e9e0d0', '#cfc4b2'], size: 0.009, kind: 'leaf' }, dust: { n: 6, color: '#e4d8c4', size: 0.07, up: 0 }, sticks: true, sound: 'body' },
});
