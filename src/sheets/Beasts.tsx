/** Sheets for judging the looks of animals: every side of several kinds, a true-size row beside a person, and faces. */
import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { add, animal, Beast, Figure, FigureSettings, mul, role, StageContext, useStage, type AnimalOptions, type Creature, type FigureStyle, type Vec3 } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

/** Shows a piece of the world at another place and size. */
export const Window: React.FC<{ from: Vec3; to: Vec3; scale: number; children: React.ReactNode }> = ({ from, to, scale: k, children }) => {
  const stage = useStage();
  const camera = [0, 1, 2].map((i) => (stage.camera[i] - to[i]) / k + from[i]) as Vec3;
  return <StageContext.Provider value={{ ...stage, camera }}><group position={to}><group scale={k}><group position={[-from[0], -from[1], -from[2]]}>{children}</group></group></group></StageContext.Provider>;
};
/** Top of the animal at rest, for fitting it into a cell. */
export const span = (a: Creature) => { const p = a.pose(0); const b = p.build; return Math.max((p.head.at[1] + (b.ears.length * Math.max(0, Math.sin(b.ears.up)) + 0.16 * b.withers) * p.size) * 1.2, p.size * (b.length * 1.75 + b.neck.length * 0.6)); };

export interface BeastGridProps { kinds?: string[]; /** Options for each row, by its place in `kinds`. */ rows?: AnimalOptions[]; style?: FigureStyle; views?: number[]; options?: AnimalOptions; at?: number; walk?: string; act?: [string, ...unknown[]][]; high?: number; zoom?: number }
export const BeastGrid: React.FC<BeastGridProps> = ({ kinds = ['cow'], style = '2d', views = [Math.PI / 2, 0.75, 0, Math.PI, -2.3], options = {}, at = 0, walk, rows: each = [], act = [], high = 2.2, zoom = 1 }) => {
  const f = useCurrentFrame() + at;
  const rows = usePlay(() => kinds.map((k, j) => views.map((facing) => {
    const a = animal(k, { facing, ...options, ...each[j] });
    for (const [name, ...args] of act) (a as unknown as Record<string, (...x: unknown[]) => unknown>)[name]?.(...args);
    if (walk) a.walkTo([Math.sin(facing) * 60, Math.cos(facing) * 60], 0, { gait: walk });
    return a;
  })));
  const H = 1.5 * kinds.length;
  const W = 9.6 / views.length;
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, H / 2 + high, 30], look: [0, H / 2, 0] }]} fov={(2 * Math.atan(H / 2 / 30) * 180) / Math.PI} span={9} wall="#efe6d6" floor="#efe6d6" fog={[90, 100]}>
        {rows.flatMap((row, j) => row.map((a, i) => {
          const y = H - (j + 1) * 1.5 + 0.12;
          return (
            <React.Fragment key={`${j}-${i}`}>
              <mesh position={[(i - (views.length - 1) / 2) * W, y - 0.012, 0]}><boxGeometry args={[W * 0.97, 0.02, 0.9]} /><meshBasicMaterial color="#cdb691" /></mesh>
              <Window from={a.rootAt(f)} to={[(i - (views.length - 1) / 2) * W, y, 0]} scale={(1.55 * zoom) / span(a)}><Beast animal={a} frame={f} style={style} shadow={false} /></Window>
            </React.Fragment>
          );
        }))}
      </Stage>
    </FigureSettings>
  );
};

/** Several kinds in one line at their true size, with a person. */
export const BeastRow: React.FC<{ kinds?: string[]; style?: FigureStyle; facing?: number; gap?: number; tall?: number; options?: AnimalOptions; each?: Record<string, AnimalOptions>; at?: number; /** Size of the picture, when it is one row of several. */ box?: [number, number] }> = ({ kinds = ['cow'], style = '2d', facing = Math.PI / 2, gap = 0.3, tall = 2.4, options = {}, each = {}, at = 0, box }) => {
  const f = useCurrentFrame() + at;
  const all = usePlay(() => {
    let x = 0.9;
    const list = kinds.map((k) => {
      // As much room as it needs before and behind its middle.
      const p = animal(k, { ...options, ...each[k], facing }).pose(0);
      const tips = [...p.trunk.map((t) => t.at), ...p.tail, add(p.head.at, mul(p.head.z, p.build.head.length * p.size))].map((q) => q[0] - p.root[0]);
      // The train is gear, longer than the tail itself.
      if (k === 'peacock') tips.push(-1.55);
      const side = Math.max(...p.trunk.map((t) => t.half)) * Math.abs(Math.cos(facing));
      const a = animal(k, { ...options, ...each[k], at: [x + side - Math.min(...tips), 0], facing });
      x += Math.max(...tips) - Math.min(...tips) + side * 2 + gap;
      return a;
    });
    return { list, wide: x, who: role('farmer', { at: [0.35, 0], facing: 0.3 }) };
  });
  const c = all.wide / 2;
  const full = useVideoConfig();
  const video = { width: box?.[0] ?? full.width, height: box?.[1] ?? full.height };
  const high = Math.max(tall, (all.wide + 0.3) * (video.height / video.width));
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [c, high * 0.56, 24], look: [c, high * 0.44, 0] }]} fov={(2 * Math.atan(high / 2 / 24) * 180) / Math.PI} span={Math.max(6, all.wide * 0.6)} focus={[c, 0.8, 0]} wall="#efe6d6" floor="#e6cfae" fog={[60, 90]} width={video.width} height={video.height}>
        <Figure actor={all.who} frame={f} />
        {all.list.map((a, i) => <Beast key={i} animal={a} frame={f} style={style} />)}
      </Stage>
    </FigureSettings>
  );
};

/** Heads close up: one kind in many moods, or many kinds. */
export const BeastFaces: React.FC<{ kinds?: string[]; moods?: string[]; style?: FigureStyle; facing?: number; options?: AnimalOptions; at?: number; cols?: number; zoom?: number }> = ({ kinds = ['cow'], moods = ['calm'], style = '2d', facing = 0.65, options = {}, at = 20, cols = 5, zoom = 10 }) => {
  const f = useCurrentFrame() + at;
  const cells = usePlay(() => kinds.flatMap((k) => moods.map((mood) => animal(k, { facing, mood, ...options }))));
  const video = useVideoConfig();
  const [w, h] = [video.width / cols, video.height / Math.ceil(cells.length / cols)];
  return (
    <FigureSettings style={style}>
      {cells.map((a, i) => {
        const p = a.pose(f);
        const L = p.build.head.length * p.size;
        const c = [0, 1, 2].map((k) => p.head.at[k] + p.head.z[k] * L * 0.4) as Vec3;
        return (
          <div key={i} style={{ position: 'absolute', left: (i % cols) * w, top: Math.floor(i / cols) * h, width: w - 4, height: h - 4, overflow: 'hidden' }}>
            <Stage shots={[{ f: 0, pos: [c[0], c[1] + L * 0.5, c[2] + L * 12], look: c }]} width={Math.round(w)} height={Math.round(h)} fov={zoom} span={L * 4} focus={c} wall="#efe6d6" floor="#e6cfae" fog={[L * 40, L * 60]}>
              <Beast animal={a} frame={f} style={style} />
            </Stage>
          </div>
        );
      })}
    </FigureSettings>
  );
};

/** All kinds at their true size, sorted into rows by size, each row with the same person. */
export const SHEET_ROWS: [string[], number, number][] = [
  [['elephant', 'african elephant', 'camel'], 3.5, 0.45], [['horse', 'cow', 'zebu', 'bull', 'buffalo'], 2, 0.3], [['ox', 'bactrian camel', 'donkey', 'mule', 'elephant calf'], 2, 0.3],
  [['deer', 'doe', 'tiger', 'lion', 'lioness', 'bear'], 2, 0.25], [['calf', 'goat', 'sheep', 'ram', 'pig', 'boar', 'sloth bear'], 1.4, 0.25],
  [['dog', 'shepherd', 'dachshund', 'monkey', 'langur', 'fawn', 'kid', 'piglet'], 1, 0.2], [['peacock', 'eagle', 'owl', 'rooster', 'hen', 'duck', 'cat', 'puppy'], 0.8, 0.14],
  [['crow', 'pigeon', 'parrot', 'sparrow', 'chick', 'duckling', 'kitten', 'rabbit', 'mouse', 'fish'], 0.42, 0.06], [['snake', 'cobra'], 0.6, 0.1],
];
export const BeastSheet: React.FC<{ style?: FigureStyle; facing?: number }> = ({ style = '2d', facing = 1.15 }) => {
  const { width, height } = useVideoConfig();
  const [w, h] = [width / 2, height / 5];
  return <>{SHEET_ROWS.map(([kinds, tall, gap], i) => <div key={i} style={{ position: 'absolute', left: (i % 2) * w, top: Math.floor(i / 2) * h, width: w - 4, height: h - 4, overflow: 'hidden' }}><BeastRow kinds={kinds} tall={tall} gap={gap} style={style} facing={facing} box={[Math.round(w), Math.round(h)]} at={20} /></div>)}</>;
};
