/** Close views used while building the engine: heads, hard poses, and every part in the option lists. */
import React from 'react';
import { useCurrentFrame, getInputProps } from 'remotion';
import { actor, ROLES, character, Character, Character3D, FACE, Figure, HAIRS, HATS, OUTFITS, wardrobeList, type FigureStyle, type Look, type Vec3 } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const at = (look: Look, x: number, facing: number, seed = 1, z = 0) => actor({ look, at: [x, z], facing, seed });

export const Heads: React.FC<{ solid?: boolean; who?: string; angle?: number }> = ({ solid = true, who = 'shopkeeper,king,student', angle = 0.4 }) => {
  const f = useCurrentFrame();
  const Body = solid ? Character3D : Character;
  const names = (getInputProps().who as string | undefined ?? who).split(',') as (keyof typeof ROLES)[];
  const people = usePlay(() => names.map((n, i) => at(ROLES[n], (i - (names.length - 1) / 2) * 0.72, i % 2 ? -angle : angle, i + 1)));
  const cam: Vec3 = [0, 1.35, 4.2];
  return <Stage shots={[{ f: 0, pos: cam, look: [0, 1.22, 0] }]} fov={17}>{people.map((a, i) => <Body key={i} actor={a} frame={f} />)}</Stage>;
};

/** Hard poses seen from an angle: bending, jumping, sitting, hands on a round belly, looking up. */
export const Poses: React.FC<{ style?: FigureStyle; side?: number }> = ({ style = '3d', side = 0 }) => {
  const f = useCurrentFrame();
  const people = usePlay(() => {
    const x = (i: number) => (i - 2.5) * 0.95;
    const bend = at(ROLES.warrior, x(0), 0.9, 1);
    bend.pickUp([x(0) + 0.35, 0.04, 0.3], 10);
    const belly = at(ROLES.tycoon, x(1), 0.3, 2).laugh(6, 80);
    const jump = at(ROLES.dancer, x(2), 0.4, 3).jump(16, 0.35).face('happy', 14);
    const sit = at(ROLES.king, x(3), 0.5, 4).sit(4, { height: 0.3, back: 0.3 }).think(14);
    const up = at(ROLES.scientist, x(4), 0.2, 5).lookAt([x(4), 4, 0.6], 4).face('shock', 8);
    const run = at(ROLES.builder, x(5) - 1, Math.PI / 2, 6);
    run.walkTo([x(5) + 1.2, 0], 6, { style: 'run' });
    return [bend, belly, jump, sit, up, run];
  });
  const cam: Vec3 = [Math.sin(side) * 8, 1.6, Math.cos(side) * 8];
  return <Stage shots={[{ f: 0, pos: cam, look: [0, 0.8, 0] }]} fov={side ? 22 : 26} fog={[20, 40]}>{people.map((a, i) => <Figure key={i} actor={a} frame={f} style={style} />)}</Stage>;
};

/** Talking close-ups: seven moods, at three angles, with moustache, beard and glasses. */
export const Talking: React.FC<{ style: FigureStyle }> = ({ style }) => {
  const f = useCurrentFrame();
  const moods = ['happy', 'smug', 'angry', 'worried', 'sad', 'shock', 'bored'] as const;
  const cast: Look[] = [ROLES.manager, ROLES.officer, ROLES.elder];
  const people = usePlay(() => cast.flatMap((look, row) => moods.map((m, i) => {
    const a = actor({ look, at: [(i - 3) * 0.66, 0], facing: [0, 0.8, 1.35][row], seed: 3, ground: () => (1 - row) * 0.72 }).face(m, -5, 0);
    a.lookAt([0, 0, 0], 900).talk(2, 32);
    return a;
  })));
  return (
    <>
      {[0, 1, 2].map((row) => (
        <div key={row} style={{ position: 'absolute', top: row * 330, left: 0, width: 1920, height: 330, overflow: 'hidden' }}>
          <Stage shots={[{ f: 0, pos: [0, 1.32 + (1 - row) * 0.72, 9], look: [0, 1.32 + (1 - row) * 0.72, 0] }]} fov={5} fog={[40, 60]} height={330}>
            {people.filter((_, i) => Math.floor(i / 7) === row).map((a, i) => <Figure key={i} actor={a} frame={f} style={style} />)}
          </Stage>
        </div>
      ))}
    </>
  );
};

/** Height of a page: as many rows of eight as it has pieces for. */
export const wardrobeHeight = (page: number): number => Math.min(3, Math.max(1, Math.ceil((wardrobeList().filter((w) => !w.tags.includes('built-in')).length - page * 24) / 8))) * 440;
/** The whole wardrobe on one kind of figure, labelled. Pages of 24. Things worn on the back are shown from behind. */
export const Wardrobe: React.FC<{ style: FigureStyle; page: number; back?: boolean }> = ({ style, page, back }) => {
  const f = useCurrentFrame();
  const items = wardrobeList().filter((w) => !w.tags.includes('built-in')).slice(page * 24, page * 24 + 24);
  const people = usePlay(() => items.map((w, i) => {
    const over = ['over', 'neck', 'chest', 'waist'].includes(w.slot);
    const look = character({
      hair: { style: w.slot === 'head' ? 'short' : (['short', 'bun', 'ponytail'] as const)[i % 3], color: ['#4a2c1d', '#2b2226', '#7c4526'][i % 3] },
      outfit: { style: 'plain', color: over ? '#f1ece2' : '#7f9bc4' },
      wear: [{ style: w.id }],
    });
    return actor({ look, at: [((i % 8) - 3.5) * 1.02, 0], facing: back || w.slot === 'back' ? 2.6 : 0.42, seed: i + 1 });
  }));
  return (
    <>
      {[0, 1, 2].map((row) => (
        <div key={row} style={{ position: 'absolute', top: row * 440, left: 0, width: 1920, height: 440, overflow: 'hidden' }}>
          <Stage shots={[{ f: 0, pos: [0, 1.3, 16], look: [0, 0.86, 0] }]} fov={7.4} fog={[40, 60]} height={440} span={6} wall="#efe6da" floor="#e2d4c2">
            {people.map((a, i) => (Math.floor(i / 8) === row ? <Figure key={i} actor={a} frame={f} style={style} /> : null))}
          </Stage>
          {items.map((w, i) => (Math.floor(i / 8) === row ? <div key={w.id} style={{ position: 'absolute', bottom: 4, left: 960 + ((i % 8) - 3.5) * 218 - 110, width: 220, textAlign: 'center', font: '700 21px Arial', color: '#3a2a33' }}>{w.id}</div> : null))}
        </div>
      ))}
    </>
  );
};

/** Every hairstyle, hat and outfit in the option lists. */
export const Options: React.FC<{ style: FigureStyle; part: 'hair' | 'hat' | 'outfit'; facing?: number }> = ({ style, part, facing = 0.5 }) => {
  const f = useCurrentFrame();
  const items = part === 'hair' ? HAIRS : part === 'hat' ? HATS : OUTFITS;
  const hues = ['#e4573f', '#1f9d8f', '#e8952e', '#5b6fd0', '#8c4f9f', '#c9a13a', '#4f8a4a'];
  const cols = part === 'outfit' ? 8 : part === 'hair' ? 5 : 6;
  const people = usePlay(() => items.map((name, i) => {
    const look = character({
      hair: { style: part === 'hair' ? name : i % 2 ? 'short' : 'long', color: ['#4a2c1d', '#2b2226', '#c98b3c', '#7c4526'][i % 4] },
      hat: { style: part === 'hat' ? name : 'none', color: hues[i % 7] },
      outfit: { style: part === 'outfit' ? name : 'plain', color: hues[(i + 3) % 7], accent: '#ffe3b0' },
      sunglasses: part === 'hair' && name === 'long', eyepatch: name === 'spiky',
    });
    const row = Math.floor(i / cols);
    return actor({ look, at: [((i % cols) - (cols - 1) / 2) * 0.85, 0], facing, seed: i, ground: () => (1 - row) * 1.98 }).face(name === 'curly' ? 'worried' : 'neutral', -9, 0);
  }));
  return (
    <Stage shots={[{ f: 0, pos: [0, 1.95, 16], look: [0, 1.9, 0] }]} fov={15.2} fog={[40, 60]} floor="#f3d9b8" span={6}>
      {people.map((a, i) => <Figure key={i} actor={a} frame={f} style={style} />)}
    </Stage>
  );
};
export { FACE };

const HAIR_LOOKS: Look[] = [
  { build: 'kid', hair: { style: 'pigtails', color: '#2b2226', tie: '#d8324a' }, wear: [{ style: 'dress', color: '#e07a9a' }] },
  { hair: { style: 'short', color: '#4a2c1d', combed: 'left' }, outfit: { style: 'jacket', color: '#3f6fb0' } },
  { hair: { style: 'long', color: '#7c4526', combed: 'right' }, outfit: { style: 'plain', color: '#7a5aa8' } },
  { hair: { style: 'bald', color: '#c9ccd6' }, outfit: { style: 'plain', color: '#5f8a4a' } },
  { hair: { style: 'bald', color: '#c9ccd6', fringe: true }, outfit: { style: 'plain', color: '#5f8a4a' } },
  { build: 'fat', hair: { style: 'bald', color: '#4a2c1d', fringe: true }, moustache: '#4a2c1d', outfit: { style: 'apron', color: '#c8452f', sleeves: '#f1ece2' } },
].map((c) => character(c as Parameters<typeof character>[0]));
/** Pigtails, combed hair, a bald head with and without its fringe, and a belly, from any side. */
export const Hair: React.FC<{ style: FigureStyle; facing: number }> = ({ style, facing }) => {
  const f = useCurrentFrame();
  const people = usePlay(() => HAIR_LOOKS.map((look, i) => at(look, (i - 2.5) * 0.95, facing, i + 1)));
  return <Stage shots={[{ f: 0, pos: [0, 1.3, 14], look: [0, 0.98, 0] }]} fov={11} fog={[40, 60]}>{people.map((a, i) => <Figure key={i} actor={a} frame={f} style={style} />)}</Stage>;
};
