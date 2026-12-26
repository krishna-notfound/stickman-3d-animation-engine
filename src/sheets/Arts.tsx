/**
 * The arts, the levels and the weapons that change hands, as sheets: every cell is one frozen moment of a fight of its own.
 *   node scripts/draw.mjs Arts-3d 0 0.6                                    every art: how one stands in it, and its best blow
 *   node scripts/draw.mjs Levels-3d 0 0.6 '{"beat":"a round kick","answer":"block"}'   one blow and one dodge at all seven levels
 *   node scripts/draw.mjs Takes-3d 0 0.6                                   five ways to take a weapon, from left to right
 */
import React from 'react';
import { getInputProps } from 'remotion';
import { actor, character, FACE, fight, Figure, ROLES, Weapons, type CharacterDesign, type Fight, type FightOptions, type FigureStyle } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

/** Two people, what they do, and the moment that is shown: frames from the contact, or from the first frame with `begin`. */
interface Moment { who: [CharacterDesign, CharacterDesign]; o: Partial<FightOptions>; at: number; begin?: boolean; alone?: boolean; gap?: number; /** From the contact of the first blow, not of the last one. */ first?: boolean }
interface Cell { f: Fight; t: number; alone?: boolean }
/** The fight is made twice: the second time so that the two stand in the middle of their cell at the moment that is shown. */
const cell = (m: Moment, x: number): Cell => {
  const g = (m.gap ?? 1.7) / 2;
  const make = (dx: number): Cell => {
    const a = actor({ look: m.who[0], at: [x + dx - g, 0], facing: FACE.right, seed: 1 }); const b = actor({ look: m.who[1], at: [x + dx + g, 0], facing: FACE.left, seed: 2 });
    const f = fight(a, b, { from: 0, ...m.o });
    const hits = f.beats.filter((q) => q.hit !== undefined); const hit = (m.first ? hits[0] : hits[hits.length - 1])?.hit;
    return { f, t: Math.max(0, (m.begin ? f.beats[0].frame : hit ?? f.beats[0].frame) + m.at), alone: m.alone };
  };
  const one = make(0); const [p, q] = [one.f.a.actor.pose(one.t), one.f.b.actor.pose(one.t)];
  const xs = m.alone ? [p.headCenter[0], p.hips[0]] : [p.headCenter[0], p.hips[0], q.headCenter[0], q.hips[0]];
  // Whoever flies out of the cell may leave it; the one who struck stays in it.
  const mid = Math.max(p.hips[0] - 0.9, Math.min(p.hips[0] + 0.9, (Math.min(...xs) + Math.max(...xs)) / 2));
  return make(x - mid);
};
/** One row of cells, seen from far away and exactly from the side. */
const Row: React.FC<{ cells: Moment[]; style: FigureStyle; width: number; height: number; wide: number; top: number; up?: number; wall?: string }> = ({ cells, style, width, height, wide, top, up = 0.98, wall = '#f1e4d2' }) => {
  const list = usePlay(() => cells.map((m, i) => cell(m, (i - (cells.length - 1) / 2) * wide)));
  const far = 40; const across = wide * cells.length;
  return (
    <div style={{ position: 'absolute', left: 0, top, width, height, overflow: 'hidden' }}>
      <Stage shots={[{ f: 0, pos: [0, 2.2, far], look: [0, up, 0] }]} fov={(2 * Math.atan((across * height) / width / 2 / far) * 180) / Math.PI} width={width} height={height} span={across / 2 + 1} fog={[60, 120]} wall={wall} floor="#e2cfb4">
        {list.map((c, i) => <React.Fragment key={i}>
          <Figure actor={c.f.a.actor} frame={c.t} style={style} />{!c.alone && <Figure actor={c.f.b.actor} frame={c.t} style={style} />}
          <Weapons of={c.alone ? c.f.arms.filter((w) => w.ownerAt(c.t) === c.f.a) : c.f} frame={c.t} style={style} />
        </React.Fragment>)}
      </Stage>
    </div>
  );
};
const Word: React.FC<{ left: number; top: number; width?: number; size?: number; children: React.ReactNode }> = ({ left, top, width, size = 24, children }) => (
  <div style={{ position: 'absolute', left, top, width, textAlign: width ? 'center' : 'left', font: `700 ${size}px Arial`, color: '#3a2a20', whiteSpace: 'nowrap' }}>{children}</div>
);

const suit = (color: string, belt: string, hair: string, style = 'short'): CharacterDesign => character({ hair: { style, color: hair }, wear: [{ style: 'ninja suit', color, accent: color }, { style: 'sash belt', color: belt }] });
const gloves = ROLES.athlete.extend({ wear: [{ style: 'boxing gloves' }] });
type Art = [name: string, look: CharacterDesign, beats: string[], at: number, more?: Partial<Moment> & { weapons?: FightOptions['weapons']; place?: FightOptions['place'] }];
/** Every art with somebody who suits it, its best blow, and the moment at which one knows it. */
export const ARTS: Art[] = [
  ['boxing', gloves, ['a lead hook > b snap'], 0], ['muay thai', ROLES.dancer, ['a flying knee > b fly'], 0], ['krav maga', ROLES.officer, ['b wild swing > a block and hit'], 0],
  ['street', ROLES.pirate, ['a wild swing > b duck'], 0], ['wrestling', ROLES.viking, ['a double leg'], 9], ['karate', suit('#f4f1ea', '#23202a', '#2b2226'), ['a reverse punch > b fly'], 1],
  ['taekwondo', suit('#eef3f8', '#c9342f', '#4a2c1d', 'ponytail'), ['a axe kick > b knees'], -3], ['tiger', suit('#e08a2e', '#3a2418', '#4a2414'), ['a double palm > b slides back'], 1], ['crane', suit('#dfe9ee', '#7fa3b8', '#2b2226', 'bun'), ['a crane kick > b fly'], 0],
  ['monkey', suit('#a5703c', '#5a3a1e', '#5a3a1e', 'spiky'), ['a monkey ride'], 24], ['drunken', suit('#8c4a5c', '#e2c27a', '#2b2226', 'long'), ['a stumbling elbow > b fold'], 0], ['wing chun', suit('#2f3445', '#c8c2b4', '#2b2226'), ['a chain punches'], 8],
  ['judo', suit('#3f6fb5', '#23202a', '#3a221a', 'curly'), ['a circle throw'], 20], ['ninjutsu', ROLES.ninja, ['a rolls in and rises > b fly'], 1, { gap: 3 }], ['parkour', ROLES.student, ['a over his back > b stagger'], -2, { gap: 3.2 }],
  ['capoeira', ROLES.dancer, ['a cartwheel kick > b down'], -3, { gap: 2.3 }], ['kalaripayattu', ROLES['kalari fighter'], ['a leaping strike!! > b down'], -5], ['kushti', ROLES.pehlwan, ['a dhobi paat!! > b down'], -4, { gap: 1.45 }],
  ['silambam', ROLES['silambam fighter'], ['a staff wheel!! > b fly'], 0, { gap: 2.2, weapons: ['bamboo staff', null] }], ['gatka', ROLES['gatka player'], ['a springing turn!! > b fly'], 0, { gap: 1.9, weapons: ['gatka stick and small shield', null] }], ['mass hero', ROLES['mass hero'], ['a mass kick!! > b fly far'], 0],
];
const ART_COLS = 3;
export const ART_HIGH = 330;
export const ART_ROWS = Math.ceil(ARTS.length / ART_COLS);
const RAW = getInputProps() as Record<string, unknown>;
export const ArtSheet: React.FC<{ style?: FigureStyle; level?: string }> = (given) => {
  const props = { ...given, ...RAW } as typeof given; const style = props.style ?? '2d';
  return <>{Array.from({ length: ART_ROWS }, (_, r) => {
    const l = ARTS.slice(r * ART_COLS, (r + 1) * ART_COLS);
    const cells = l.flatMap(([art, look, beats, at, more = {}]): Moment[] => {
      const { weapons, place, ...rest } = more; const o = { weapons, place, fighters: [`${props.level ?? 'trained'} ${art}`, 'trained'] as FightOptions['fighters'] };
      return [{ who: [look, ROLES.thief], o: { ...o, beats: ['a waits', 'a waits'] }, at: 24, begin: true, alone: true, ...rest }, { who: [look, ROLES.thief], o: { ...o, beats }, at, ...rest }];
    });
    return <React.Fragment key={r}><Row cells={cells} style={style} width={2100} height={ART_HIGH} wide={2.75} top={r * ART_HIGH} up={1.12} wall={r % 2 ? '#e7ebf1' : '#f1e4d2'} />{l.map(([art], i) => <Word key={art} left={i * 700 + 18} top={r * ART_HIGH + 10} size={30}>{art}</Word>)}</React.Fragment>;
  })}</>;
};

const LEVELS = ['beginner', 'basic', 'trained', 'expert', 'master', 'legend', 'godlike'];
export const LEVEL_HIGH = 340;
/** The same person at every level, from left to right: waiting, striking, a moment later, and against a blow. */
export const LevelSheet: React.FC<{ style?: FigureStyle; art?: string; beat?: string; answer?: string; who?: [keyof typeof ROLES, keyof typeof ROLES] }> = (given) => {
  const props = { ...given, ...RAW } as typeof given; const art = props.art ?? 'street'; const beat = props.beat ?? 'a cross'; const answer = props.answer ?? 'lean';
  const [me, other] = (props.who ?? ['student', 'thief']).map((n) => ROLES[n]);
  const rows: [string, (level: string) => Moment][] = [
    ['waits', (l) => ({ who: [me, other], o: { fighters: [`${l} ${art}`, 'trained'], beats: ['a waits', 'a waits'] }, at: 24, begin: true })],
    ['strikes', (l) => ({ who: [me, other], o: { fighters: [`${l} ${art}`, 'trained'], beats: ['a waits', beat] }, at: 0 })],
    ['a moment later', (l) => ({ who: [me, other], o: { fighters: [`${l} ${art}`, 'trained'], beats: ['a waits', beat, 'a waits'] }, at: 9 })],
    ['is attacked', (l) => ({ who: [me, other], o: { fighters: [`${l} ${art}`, 'trained'], beats: ['a waits', `b cross > a ${answer}`] }, at: 0 })],
  ];
  return <>{rows.map(([name, make], r) => <React.Fragment key={name}><Row cells={LEVELS.map(make)} style={props.style ?? '2d'} width={2100} height={LEVEL_HIGH} wide={2.6} top={40 + r * LEVEL_HIGH} up={1.0} wall={r % 2 ? '#e7ebf1' : '#f1e4d2'} /><Word left={12} top={48 + r * LEVEL_HIGH} size={22}>{name}</Word></React.Fragment>)}
    <div style={{ position: 'absolute', left: 0, top: 0, width: 2100, height: 40, background: '#fff' }} />{LEVELS.map((l, i) => <Word key={l} left={i * 300} top={5} width={300} size={26}>{l}</Word>)}</>;
};

const WAYS: [string, FightOptions['weapons'], string[], number[]][] = [
  ['takes the knife', [null, 'dagger'], ['b overhead cut > a takes the knife'], [-7, 0, 7, 14, 24, 40]],
  ['takes the sword', [null, 'sword'], ['b overhead cut > a takes the sword'], [-8, 0, 7, 14, 22, 40]],
  ['strips the stick', [null, 'stick'], ['b middle cut > a strips the stick'], [-7, 0, 6, 11, 16, 26]],
  ['tugs the staff away', [null, 'staff'], ['a tugs the staff away'], [-6, 2, 14, 26, 36, 52]],
  ['kicks it out of the hand', [null, 'sword'], ['a kicks it out of the hand'], [-6, 0, 6, 14, 24, 34]],
];
export const TAKE_ROWS = WAYS.length;
export const TAKE_HIGH = 420;
export const TakeSheet: React.FC<{ style?: FigureStyle }> = (given) => {
  const props = { ...given, ...RAW } as typeof given;
  return <>{WAYS.map(([name, weapons, beats, at], r) => <React.Fragment key={name}>
    <Row cells={at.map((t) => ({ who: [ROLES.athlete, ROLES.pirate], o: { weapons, beats: [...beats, 'a threatens'] }, at: t, first: true, gap: 2 }))} style={props.style ?? '2d'} width={2100} height={TAKE_HIGH} wide={2.75} top={r * TAKE_HIGH} up={1.15} wall={r % 2 ? '#e7ebf1' : '#f1e4d2'} />
    <Word left={16} top={r * TAKE_HIGH + 10} size={28}>{name}</Word></React.Fragment>)}</>;
};
