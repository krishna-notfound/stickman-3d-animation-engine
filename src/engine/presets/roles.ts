/** Sixteen ready-made designs, named by role. Optional: the engine never uses them. Copy one, or `extend` it. */
import { character } from '../design.ts';

export const ROLES = {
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
};
export type RoleName = keyof typeof ROLES;
