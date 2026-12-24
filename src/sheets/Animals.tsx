/** Sheets for animals: every side of a kind, and strips of neighbouring frames for judging movement. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { add, type Actor, type Bird, brush, feed, fetch, herd, hold, hug, jumpUp, lead, LoftMesh, milk, type Pawed, perchOn, pet, Rope, type AnimalOptions, ANIMALS, Beast, FACE, Figure, FigureSettings, type Quadruped, role, StageContext, useStage, type Creature, type FigureStyle, type RoleName, standBeside, type Vec3 } from '../engine';
import { cart, plough } from '../examples/cart';
import { CartFigure, PloughFigure } from '../examples/HorseCart';
import { Stage, usePlay } from '../demo/Stage';
import { span, Window } from './Beasts';

export const KIND_CLASSES = ANIMALS as unknown as Record<string, new (o?: object) => Creature>;

/** One kind from four sides. */
export const Turn: React.FC<{ kind?: string; style?: FigureStyle; options?: object; at?: number }> = ({ kind = 'horse', style = '3d', options = {}, at = 0 }) => {
  const f = useCurrentFrame() + at;
  const list = usePlay(() => [Math.PI / 2, 0.7, 0, Math.PI, -2.2].map((facing, i) => new KIND_CLASSES[kind]({ at: [[-2.75, -1.1, 0, 0.95, 2.45][i], 0], facing, ...options })));
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, 1.5, 12.5], look: [0, 0.82, 0] }]} fov={9.5} span={7} fog={[30, 60]} wall="#efe6d6" floor="#e6cfae">
        {list.map((a, i) => <Beast key={i} animal={a} frame={f} style={style} />)}
      </Stage>
    </FigureSettings>
  );
};

/** Moves what is inside from its own place in the world to a cell of the picture. */
export const Cell: React.FC<{ at: Vec3; root: Vec3; children: React.ReactNode }> = ({ at, root, children }) => {
  const stage = useStage();
  const d: Vec3 = [at[0] - root[0], at[1] - root[1], at[2] - root[2]];
  const value = { ...stage, camera: [stage.camera[0] - d[0], stage.camera[1] - d[1], stage.camera[2] - d[2]] as Vec3 };
  return <StageContext.Provider value={value}><group position={d}>{children}</group></StageContext.Provider>;
};

export interface StripProps { kind?: string; style?: FigureStyle; gait?: string; from?: number; step?: number; count?: number; cols?: number; facing?: number; options?: object; wide?: number; tall?: number }
/** Neighbouring frames of one gait, side by side. */
export const Strip: React.FC<StripProps> = ({ kind = 'horse', style = '2d', gait = 'walk', from = 60, step = 2, count = 14, cols = 7, facing = FACE.right, options = {}, wide = 1.95, tall = 1.75 }) => {
  const a = usePlay(() => {
    const x = new KIND_CLASSES[kind]({ facing, ...options });
    x.walkTo([Math.sin(facing) * 60, Math.cos(facing) * 60], 0, { gait });
    return x;
  });
  const rows = Math.ceil(count / cols);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, (rows * tall) / 2, 30], look: [0, (rows * tall) / 2 - 0.1, 0] }]} fov={2 * Math.atan((rows * tall) / 2 / 30) * (180 / Math.PI)} span={9} fog={[60, 90]} wall="#efe6d6" floor="#efe6d6">
        {Array.from({ length: count }, (_, i) => {
          const at: Vec3 = [((i % cols) - (cols - 1) / 2) * wide, (rows - 1 - Math.floor(i / cols)) * tall, 0];
          const f = from + i * step;
          return (
            <React.Fragment key={i}>
              <mesh position={[at[0], at[1] - 0.012, 0]}><boxGeometry args={[wide * 0.97, 0.02, 0.5]} /><meshBasicMaterial color="#cdb691" /></mesh>
              <Cell at={at} root={a.rootAt(f)}><Beast animal={a} frame={f} style={style} /></Cell>
            </React.Fragment>
          );
        })}
      </Stage>
    </FigureSettings>
  );
};

type Cast = (Actor | Creature)[] & { more?: (f: number) => React.ReactNode };
type Act = (kind: string, o: AnimalOptions, who: RoleName, ride: object) => Cast;
const Ball: React.FC<{ at: Vec3 }> = ({ at }) => <LoftMesh ink={0.6} draw={(o) => o.ball({ at, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, 0.036, 0.036, 0.036, { color: '#e4572e' }, 12, 7)} />;
const beast = (kind: string, o: AnimalOptions) => new KIND_CLASSES[kind](o) as Quadruped;
/** Short performances for looking at one thing. The animal comes first. */
export const ACTS: Record<string, Act> = {
  mount: (kind, o, who, ride) => {
    const a = beast(kind, { wear: ['saddle', 'bridle'], ...o });
    const h = role(who, { at: standBeside(a, 0, 'L'), facing: a.yawAt(0) });
    h.ride(a, 1, 90, { side: 'L', ...ride });
    return [a, h];
  },
  thrown: (kind, o, who) => {
    const a = beast(kind, { wear: ['saddle', 'bridle'], ...o });
    a.rear(20, 16);
    const h = role(who, {});
    h.ride(a, 0, 44, { dismount: 'fall' });
    h.face('shock', 28);
    return [a, h];
  },
  fence: (kind, o, who) => {
    const a = beast(kind, { wear: ['saddle', 'bridle'], ...o });
    a.jumpOver([15, 0], 0, [{ at: [8, 0], high: 0.6 }]);
    const h = role(who, {});
    h.ride(a, 0);
    return [a, h];
  },
  two: (kind, o, who) => {
    const a = beast(kind, { wear: ['blanket', 'halter'], ...o });
    a.trotTo([40, 0], 0);
    const h = role(who, {});
    const k = role('child', {});
    h.ride(a, 0);
    k.ride(a, 0, Infinity, { seat: 1 });
    h.wave(40, 4);
    return [a, h, k];
  },
  flight: (kind, o) => {
    const a = new KIND_CLASSES[kind](o) as Bird;
    const t = a.walkTo([0.8, 0], 0);
    a.flyTo([4.4, 0], t + 6);
    return [a];
  },
  perch: (kind, o, who) => {
    const a = new KIND_CLASSES[kind]({ ...o, at: [-3, 0.4] }) as Bird;
    const h = role(who, { at: [0, 0], facing: -0.4 });
    h.hand('R', 14, { right: 0.34, up: 0.42, forward: 0.26 }, { frames: 12 }).lookAt(() => a.headPoint(20), 6);
    const t = a.flyTo(perchOn(h, 'hand', 'R'), 6);
    h.face('smile', t);
    a.flyTo(perchOn(h, 'head'), t + 40, { high: 0.3 });
    return [a, h];
  },
  pet: (kind, o, who) => {
    const a = beast(kind, o);
    const h = role(who, { at: [1.6, 1.4], facing: 3 });
    pet(h, a, 0, 110, a.look.build.withers * a.size < 0.7 ? 'forehead' : 'neck');
    return [a, h];
  },
  brush: (kind, o, who) => {
    const a = beast(kind, o);
    const h = role(who, { at: [0.6, 1.2], facing: 3 });
    brush(h, a, 0, 100);
    return [a, h];
  },
  feed: (kind, o, who) => {
    const a = beast(kind, o);
    const h = role(who, { at: [2.6, 0.5], facing: -1.5 });
    feed(h, a, 0, 100);
    return [a, h];
  },
  milk: (kind, o, who) => {
    const a = beast(kind, o);
    const h = role(who, { at: [-0.4, 1.3], facing: 3 });
    milk(h, a, 0, 120);
    return [a, h];
  },
  hug: (kind, o, who) => {
    const a = beast(kind, o);
    const h = role(who, { at: [1, 1.2], facing: 3 });
    hug(h, a, 0, 90);
    return [a, h];
  },
  hold: (kind, o, who) => {
    const a = beast(kind, { age: 0.2, ...o });
    const h = role(who, { at: [0.7, -0.7], facing: -1.5 });
    const r = hold(h, a, 0, 80);
    void r;
    return [a, h];
  },
  jumpUp: (kind, o, who) => {
    const a = beast(kind, { ...o, at: [-0.9, 0] }) as Pawed;
    const h = role(who, { at: [0.75, 0], facing: -1.1 });
    jumpUp(a, h, 4);
    return [a, h];
  },
  fetch: (kind, o, who) => {
    const a = beast(kind, { ...o, at: [-1.1, 0.45], facing: 1 }) as Pawed;
    const h = role(who, { at: [-1.5, 0], facing: 0.6 });
    const g = fetch(h, a, [2.4, 0.3], 0);
    return Object.assign([a, h], { more: (f: number) => <Ball at={g.at(f)} /> });
  },
  lead: (kind, o, who) => {
    const a = beast(kind, { wear: ['halter'], ...o, at: [-3, 0.1] });
    const h = role(who, { at: [-0.9, 0.1], facing: 1.57 });
    h.walkTo([4, 0.1], 6);
    const l = lead(h, a, 6, 150, {});
    return Object.assign([a, h], { more: (f: number) => <Rope points={l.rope(f)} /> });
  },
  stubborn: (kind, o, who) => {
    const a = beast(kind, { wear: ['halter'], ...o, at: [-0.6, 0] });
    const h = role(who, { at: [1.35, 0.1], facing: -1.4 });
    const l = lead(h, a, 2, 90, { stubborn: [4, 80], long: 1.1 });
    return Object.assign([a, h], { more: (f: number) => <Rope points={l.rope(f)} /> });
  },
  cart: (kind, o, who) => {
    const a = beast(kind, { wear: ['harness', 'bridle'], ...o });
    a.trotTo([[6, 0], [9, 5]], 6);
    const c = cart(a);
    const h = role(who, {});
    h.ride(c, 0);
    const k = role('child', {});
    k.ride(c, 0, Infinity, { seat: 1 });
    return Object.assign([a, h, k], { more: (f: number) => <CartFigure cart={c} frame={f} /> });
  },
  plough: (kind, o, who) => {
    const a = beast(kind, { wear: ['harness'], ...o, at: [0, 0.42] });
    const b = beast(kind, { wear: ['harness'], ...o, at: [0, -0.42], seed: 4 });
    for (const x of [a, b]) x.walkTo([7, x === a ? 0.42 : -0.42], 6);
    const c = plough([a, b]);
    const p = c.at(0);
    const h = role(who, { at: [p.x - 0.82, p.z], facing: 1.57 });
    c.heldBy(h, 0, 160);
    return Object.assign([a, b, h], { more: (f: number) => <PloughFigure plough={c} frame={f} /> });
  },
  sit: (kind, o) => {
    const a = beast(kind, o) as Pawed;
    const s = a.scratch(a.sit(4, { until: 60 }).end + 6);
    a.bark(s + 4);
    return [a];
  },
  herd: (kind) => herd(kind, 12, { at: [0, 0], wide: 7, young: 5 }) as never,
  drive: (kind) => herd(kind, 12, { at: [-3, 0], wide: 5, to: [6, 0], doing: 'run', young: 5 }) as never,
  moves: (kind, o) => {
    const a = beast(kind, o);
    let t = a.graze(4, 70);
    t = a.rear(t + 6, 14);
    t = a.kick(t + 6).end;
    t = a.paw(t + 6);
    t = a.shakeOff(t + 4);
    t = a.lieDown(t + 6, { until: t + 90 }).end;
    a.fall(t + 10);
    return [a];
  },
};

export interface RideCamProps { kind?: string; style?: FigureStyle; gait?: string; who?: string; options?: object; /** Direction of the camera: 0 is from the front, 1.57 from its left side. */ view?: number; far?: number; look?: number; high?: number; ride?: object; facing?: number; /** One of ACTS instead of a gait. */ act?: string; /** The camera stays where it is. */ fixed?: boolean }
/** One rider on one animal, with a camera that goes along. */
export const RideCam: React.FC<RideCamProps> = ({ kind = 'horse', style = '3d', gait = 'trot', who = 'warrior', options = {}, view = -Math.PI / 2, far = 7, look = 1.05, high = 1.25, ride = {}, facing = FACE.right, act, fixed = false }) => {
  const f = useCurrentFrame();
  const cast = usePlay((): Cast => {
    if (act) return ACTS[act](kind, { facing, ...options }, who as RoleName, ride);
    const x = new KIND_CLASSES[kind]({ facing, wear: ['saddle', 'bridle'], ...options });
    if (gait !== 'stand') x.go([Math.sin(facing) * 70, Math.cos(facing) * 70], 0, { gait });
    const h = role(who as RoleName, {});
    h.ride(x, 0, Infinity, ride);
    return [x, h];
  });
  const a = cast[0] as Creature;
  const p = a.rootAt(fixed ? 0 : f);
  const dir = a.yawAt(fixed ? 0 : f) + view;
  const at: Vec3 = [p[0], look + p[1], p[2]];
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: add(at, [Math.sin(dir) * far, high - look, Math.cos(dir) * far]), look: at }]} fov={20} span={4} fog={[14, 34]} wall="#efe6d6" floor="#e3c9a2">
        {cast.map((c, i) => <Figure key={i} actor={c} frame={f} />)}
        {cast.more?.(f)}
      </Stage>
    </FigureSettings>
  );
};

/** For `npm run speed`: a running herd, or as many people walking in the same place. */
export const HerdSpeed: React.FC<{ count?: number; style?: FigureStyle; people?: boolean; kind?: string }> = ({ count = 12, style = '3d', people = false, kind = 'cow' }) => {
  const f = useCurrentFrame();
  const all = usePlay((): (Actor | Creature)[] => people
    ? Array.from({ length: count }, (_, i) => { const a = role((['farmer', 'student', 'doctor', 'king'] as RoleName[])[i % 4], { at: [((i % 4) - 1.5) * 0.9, -Math.floor(i / 4) * 1.4], facing: 0.4, seed: i }); a.walkTo([((i % 4) - 1.5) * 0.9 + 2, -Math.floor(i / 4) * 1.4 + 1], 0); return a; })
    : herd(kind, count, { at: [-1, -2], wide: 6, to: [6, -1], doing: 'trot' }));
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [1.5, 2.4, 9], look: [0, 0.7, -1.5] }]} fov={36} span={7} wall="#8fb7e8" floor="#c9c48f">
        {all.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};

/** Every kind of animal in one picture, each as large as its cell. */
export const Zoo: React.FC<{ style?: FigureStyle; cols?: number; facing?: number }> = ({ style = '3d', cols = 9, facing = 0.95 }) => {
  const f = useCurrentFrame() + 10;
  const all = usePlay(() => Object.keys(ANIMALS).map((k) => new KIND_CLASSES[k]({ facing })));
  const rows = Math.ceil(all.length / cols);
  const [W, H] = [1.75, 1.6];
  const tall = rows * H;
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, tall / 2 + 1.4, 30], look: [0, tall / 2, 0] }]} fov={(2 * Math.atan(tall / 2 / 30) * 180) / Math.PI} span={9} wall="#efe6d6" floor="#efe6d6" fog={[90, 100]}>
        {all.map((a, i) => <Window key={i} from={a.rootAt(f)} to={[((i % cols) - (cols - 1) / 2) * W, (rows - 1 - Math.floor(i / cols)) * H + 0.14, 0]} scale={1.42 / span(a)}><Beast animal={a} frame={f} style={style} shadow={false} /></Window>)}
      </Stage>
    </FigureSettings>
  );
};
