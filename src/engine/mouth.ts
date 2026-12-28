/**
 * MOUTHS: the shapes a talking mouth makes, how they are drawn, and which one belongs to which sound.
 *
 *   1. Shapes and moods   plain data; restyle or add with `mouthShapes()` and `mouthMoods()`
 *   2. Drawing            `drawMouth()` works on any canvas at any size
 *   3. Letters to sounds  Hindi, Hinglish and English; anything else falls back to loudness
 *   4. Sounds to frames   `mouthTrack()` decides the shape on every frame of a line
 *   5. Engine hook        `lipsAt()` for actor.ts
 *
 * Self-contained: it imports nothing, so this one file can be copied to another engine.
 */

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (x: number, a: number, b: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

// ================================================================ 1. shapes and moods

export interface MouthShape {
  /** How far the jaw is open: 0 shut, 1 very wide. */
  jaw: number;
  /** 1 is a normal mouth, 0.4 is tiny, 1.3 is a broad one. */
  width: number;
  /** 0 has pointed corners like a leaf, 1 is an oval. */
  round: number;
  /** Teeth, as a part of the opening. 0.5 and 0.5 is teeth shut together. */
  upper: number;
  lower: number;
  /** 0 hidden, 0.3 resting at the bottom, 1 lifted to the upper teeth. */
  tongue: number;
  /** Lips pressed together: a firmer line. */
  press: number;
  /** Lower lip tucked under the teeth. Only seen with `marks` in the style. */
  tuck: number;
  /** How much the corners follow the mood, 1 is fully. */
  mood: number;
}

/** A mouth with food in it: it wanders over the face and the cheeks are filled. In head radii; left and right as in the picture. */
export interface ChewShape extends MouthShape {
  /** The whole mouth goes to the right (above 0) and down, with the jaw. */
  aside: number;
  drop: number;
  /** How full the left and the right cheek are, 0..1. */
  cheeks: [number, number];
}

/** Shape names used by the sounds. Each can be restyled; new names can be added. */
export const SHAPES: Record<string, MouthShape> = {
  /** Between words: a calm line in the current mood. */
  rest: { jaw: 0, width: 0.8, round: 0, upper: 0, lower: 0, tongue: 0, press: 0, tuck: 0, mood: 1 },
  /** m b p */
  closed: { jaw: 0, width: 0.66, round: 0, upper: 0, lower: 0, tongue: 0, press: 1, tuck: 0, mood: 0.6 },
  /** f v */
  lip: { jaw: 0.24, width: 0.84, round: 0.35, upper: 0.72, lower: 0, tongue: 0, press: 0, tuck: 1, mood: 0.7 },
  /** t d n l */
  tongue: { jaw: 0.38, width: 0.94, round: 0.4, upper: 0.26, lower: 0, tongue: 0.8, press: 0, tuck: 0, mood: 0.85 },
  /** English th */
  th: { jaw: 0.3, width: 0.92, round: 0.4, upper: 0.34, lower: 0, tongue: 0.8, press: 0, tuck: 0, mood: 0.8 },
  /** s z */
  teeth: { jaw: 0.27, width: 1, round: 0.5, upper: 0.54, lower: 0.46, tongue: 0, press: 0, tuck: 0, mood: 0.8 },
  /** sh ch j */
  sh: { jaw: 0.35, width: 0.68, round: 0.9, upper: 0.52, lower: 0.48, tongue: 0, press: 0, tuck: 0, mood: 0.5 },
  /** ee i y */
  ee: { jaw: 0.33, width: 1.2, round: 0.35, upper: 0.42, lower: 0.2, tongue: 0.4, press: 0, tuck: 0, mood: 1 },
  /** e, ai as in "hai" */
  eh: { jaw: 0.48, width: 1.08, round: 0.4, upper: 0.26, lower: 0, tongue: 0.42, press: 0, tuck: 0, mood: 0.95 },
  /** the short a in "kal", "but" */
  ah: { jaw: 0.42, width: 0.9, round: 0.5, upper: 0.24, lower: 0, tongue: 0.36, press: 0, tuck: 0, mood: 0.85 },
  /** the long aa in "chaar", "car" */
  aa: { jaw: 0.86, width: 1.06, round: 0.55, upper: 0.18, lower: 0, tongue: 0.34, press: 0, tuck: 0, mood: 0.95 },
  /** o au */
  oh: { jaw: 0.62, width: 0.7, round: 1, upper: 0.1, lower: 0, tongue: 0.24, press: 0, tuck: 0, mood: 0.45 },
  /** oo u w */
  oo: { jaw: 0.33, width: 0.42, round: 1, upper: 0, lower: 0, tongue: 0, press: 0, tuck: 0, mood: 0.3 },
};
export type ShapeName = 'rest' | 'closed' | 'lip' | 'tongue' | 'th' | 'teeth' | 'sh' | 'ee' | 'eh' | 'ah' | 'aa' | 'oh' | 'oo';
/** A shape by name, or a change to a closed mouth such as `{ jaw: 0.5, round: 1 }`. */
export type MouthLike = ShapeName | (string & {}) | Partial<MouthShape>;

const PARTS = Object.keys(SHAPES.rest) as (keyof MouthShape)[];

/** Restyle shapes or add new ones. Call it once at the top of a scene file, outside the component. */
export function mouthShapes(change: Record<string, Partial<MouthShape>>): void {
  for (const [name, s] of Object.entries(change)) {
    const bad = Object.keys(s).filter((k) => !PARTS.includes(k as keyof MouthShape));
    if (bad.length) throw new Error(`mouth shape "${name}": "${bad.join('", "')}" does not exist. Use: ${PARTS.join(', ')}`);
    SHAPES[name] = { ...(SHAPES[name] ?? SHAPES.rest), ...s };
  }
}
export function mouthShape(s: MouthLike): MouthShape {
  if (typeof s !== 'string') return { ...SHAPES.rest, ...s };
  if (!SHAPES[s]) throw new Error(`Unknown mouth shape "${s}". Use one of: ${Object.keys(SHAPES).join(', ')}`);
  return SHAPES[s];
}
export function mixMouth(a: MouthShape, b: MouthShape, k: number): MouthShape {
  const out = {} as MouthShape;
  for (const p of PARTS) out[p] = lerp(a[p], b[p], k);
  return out;
}

export interface MouthMood {
  /** Corners: 1 is a happy curve, -1 a sad one. */
  up: number;
  wide: number;
  /** Multiplies the jaw. */
  open: number;
  round: number;
  /** Square corners, for anger. */
  box: number;
  /** One corner higher than the other, for a smirk. */
  skew: number;
  /** A nervous wave in the closed line. */
  wave: number;
}
/** How each expression bends a talking mouth. Names are the engine's mouths, plus `smug` and `bored`. */
export const MOODS: Record<string, MouthMood> = {
  flat: { up: 0.12, wide: 1, open: 1, round: 0, box: 0, skew: 0, wave: 0 },
  bored: { up: -0.12, wide: 0.95, open: 0.78, round: 0, box: 0, skew: 0, wave: 0 },
  smile: { up: 0.72, wide: 1.04, open: 1, round: 0, box: 0, skew: 0, wave: 0 },
  smug: { up: 0.55, wide: 1.02, open: 0.9, round: 0, box: 0, skew: 0.55, wave: 0 },
  grin: { up: 0.9, wide: 1.1, open: 1.03, round: 0, box: 0, skew: 0, wave: 0 },
  open: { up: 0.95, wide: 1.12, open: 1.12, round: 0, box: 0, skew: 0, wave: 0 },
  frown: { up: -0.7, wide: 0.9, open: 0.88, round: 0, box: 0, skew: 0, wave: 0 },
  worry: { up: -0.4, wide: 0.95, open: 0.92, round: 0, box: 0, skew: 0, wave: 1 },
  grit: { up: -0.42, wide: 1.04, open: 1.08, round: 0, box: 1, skew: 0, wave: 0 },
  gasp: { up: -0.05, wide: 0.86, open: 1.12, round: 0.35, box: 0, skew: 0, wave: 0 },
  firm: { up: -0.18, wide: 0.98, open: 0.85, round: 0, box: 0, skew: 0, wave: 0 },
  uneasy: { up: -0.35, wide: 0.92, open: 0.85, round: 0, box: 0, skew: 0.15, wave: 0 },
  parted: { up: -0.5, wide: 0.92, open: 0.95, round: 0.1, box: 0, skew: 0, wave: 0 },
  call: { up: -0.25, wide: 0.92, open: 1.12, round: 0.2, box: 0, skew: 0, wave: 0 },
  clench: { up: -0.4, wide: 1, open: 0.8, round: 0, box: 0.8, skew: 0, wave: 0 },
  sob: { up: -0.8, wide: 0.92, open: 0.9, round: 0, box: 0, skew: 0, wave: 0 },
};
/** Restyle how moods bend the mouth. */
export function mouthMoods(change: Record<string, Partial<MouthMood>>): void {
  for (const [name, m] of Object.entries(change)) MOODS[name] = { ...(MOODS[name] ?? MOODS.flat), ...m };
}
/** The mood of an engine face. Half-closed eyes turn a smile into a smirk and a flat mouth into boredom. */
export function moodName(mouth: string, eyes?: string): string {
  if (eyes === 'squint') return mouth === 'smile' ? 'smug' : mouth === 'flat' ? 'bored' : mouth;
  return MOODS[mouth] ? mouth : 'flat';
}
/** Build a mood number by number, so the engine can ease from one expression to the next. */
export function easeMood(value: (pick: (mood: MouthMood) => number) => number): MouthMood {
  const out = {} as MouthMood;
  for (const k of Object.keys(MOODS.flat) as (keyof MouthMood)[]) out[k] = value((m) => m[k]);
  return out;
}

/** The engine's silent mouths, roughly, so speech grows out of them and settles back without a jump. */
const IDLE: Record<string, Partial<MouthShape>> = {
  grin: { jaw: 0.4, width: 1.36, round: 0.2, upper: 1, mood: 0.8 },
  grit: { jaw: 0.42, width: 1, round: 0.4, upper: 1, mood: 0.4 },
  gasp: { jaw: 0.84, width: 0.7, round: 1, upper: 0.2, tongue: 0.3 },
  open: { jaw: 1, width: 1.08, round: 1, upper: 0.2, tongue: 0.3, mood: 0.2 },
  smile: { width: 0.9, mood: 1.3 },
  frown: { width: 0.78, mood: 1.3 },
  worry: { width: 0.8 },
  flat: { width: 0.46 },
  firm: { width: 0.86, mood: 1.2 },
  uneasy: { width: 0.8 },
  parted: { jaw: 0.34, width: 0.74, round: 0.4, upper: 0.5 },
  call: { jaw: 0.7, width: 0.76, round: 0.8, upper: 0.4, tongue: 0.2 },
  clench: { jaw: 0.3, width: 1, round: 0.2, upper: 1, mood: 0.5 },
  sob: { jaw: 0.22, width: 0.86, round: 0.2, mood: 1.2 },
};

// ================================================================ 2. drawing

export interface MouthStyle { ink: string; inside: string; tongue: string; teeth: string; /** Size of every mouth. */ size: number; /** Strength of the small mark below a pressed or tucked lip, 0..1. Off, because it reads as a smudge. */ marks: number }
export const MOUTH_STYLE: MouthStyle = { ink: '#20161a', inside: '#4a1420', tongue: '#e0566a', teeth: '#ffffff', size: 1.16, marks: 0 };

export interface MouthPlace {
  /** Middle of the mouth, in pixels. With `turn`, measure from the centre of the head. */
  x: number;
  y: number;
  /** Radius of the head in pixels. Everything scales with it. */
  size: number;
  /** Thickness of the character's ink line in pixels. Default: 8.5% of `size`. */
  line?: number;
  /** How far the face is turned from the viewer, in radians. 0 for the front, or for a flat texture. */
  turn?: number;
  /** How firmly the far corner is kept on a turned face, 0..1. Less under a moustache, so the two stay together. */
  inset?: number;
  mood?: string | MouthMood;
  style?: Partial<MouthStyle>;
}
type Pen = Pick<CanvasRenderingContext2D, 'save' | 'restore' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'stroke' | 'clip' | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'globalAlpha'>;

const STEPS = 22;
/** Points across the mouth from corner to corner, closer together near the corners. */
const ACROSS = Array.from({ length: STEPS + 1 }, (_, i) => Math.sin(((i / STEPS) * 2 - 1) * (Math.PI / 2)));

/** The outline of a mouth in pixels, before it is drawn. Useful for tests and for other renderers. */
export function mouthOutline(shape: MouthShape, o: MouthPlace) {
  const mood = typeof o.mood === 'object' ? o.mood : MOODS[o.mood ?? 'flat'] ?? MOODS.flat;
  const st = { ...MOUTH_STYLE, ...o.style };
  const S = o.size;
  const R = S * st.size;
  const line = o.line ?? S * 0.085;
  const jaw = clamp(shape.jaw * mood.open, 0, 1.15);
  // With the centre of the head known, a wide mouth stops short of the chin.
  const chin = o.turn === undefined ? 1e9 : Math.sqrt(1 - Math.min(0.6, Math.abs(o.x / S) * 0.8) ** 2) * S - o.y - line;
  const H = Math.min(R * 0.36 * jaw, Math.max(R * 0.12, chin / 0.84));
  /** 0 while the lips touch, 1 once the mouth is clearly open. */
  const ajar = smooth(jaw, 0.02, 0.24);
  const round = clamp(shape.round + mood.round * ajar);
  const W = R * 0.2 * shape.width * lerp(1, mood.wide, 1 - round * 0.5);
  const up = mood.up * shape.mood;
  const free = 1 - round * round * 0.7;
  const top = -H * 0.16;
  const bottom = H * 0.84;
  // A happy mouth hangs from its corners, a sad one arches over them.
  const corner = top + H * lerp(0.44 - up * 0.42, 0.48, round * round) - up * R * 0.085 * free;
  const skew = mood.skew * R * 0.05 * free * shape.mood;
  const box = mood.box * ajar;
  const qTop = lerp(1.25, 2, round) + box * 1.1;
  const qLow = lerp(qTop, lerp(1.7, 2, round) + box * 0.9, ajar);
  const pow = 2 + box * 1.2;
  const bump = (x: number, q: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), pow)), 1 / q);
  const wave = mood.wave * R * 0.028 * (1 - ajar) * shape.mood * (1 - shape.press);
  const base = (x: number) => corner - skew * x - Math.sin(x * Math.PI) * wave;
  const upperLip = (x: number) => base(x) + (top - corner) * bump(x, qTop);
  const lowerLip = (x: number) => base(x) + (bottom - corner) * bump(x, qLow);

  // The mouth lies on a ball: the far half gets shorter. It never gets thinner than a readable size.
  const real = o.turn ?? 0;
  const turn = clamp(real * 0.72, -0.8, 0.8);
  const across = (x: number) => S * 0.94 * (Math.sin(turn + (x * W) / (S * 0.94)) - Math.sin(turn));
  let shift = 0;
  if (real) {
    // Keep the far corner on the face instead of letting the edge of the head cut it off.
    const side = Math.sign(real);
    const low = o.y + Math.max(corner, bottom * 0.7);
    const edge = Math.sqrt(Math.max(0.05, 1 - (low / S) ** 2)) * S - line * 1.15;
    shift = side * Math.min(0, edge - Math.abs(o.x + across(side))) * (o.inset ?? 1);
  }
  const { aside = 0, drop = 0 } = shape as Partial<ChewShape>;
  const P = (x: number, y: number) => ({ x: o.x + shift + across(x) + aside * S * Math.cos(real), y: o.y + y + drop * S });
  return { P, upperLip, lowerLip, W, H, R, S, top, bottom, jaw, ajar, round, line, st, corner };
}

/**
 * Draw a mouth. Lips are outlined last and everything else is clipped to them, so teeth and tongue
 * can never spill out. The canvas is left exactly as it was.
 */
export function drawMouth(ctx: Pen, shape: MouthLike, o: MouthPlace): void {
  const s = mouthShape(shape);
  const { P, upperLip, lowerLip, W, H, R, top, bottom, jaw, ajar, line, st } = mouthOutline(s, o);
  const trace = (f: (x: number) => number, back = false, start = true) => {
    for (let i = 0; i <= STEPS; i++) {
      const x = ACROSS[back ? STEPS - i : i];
      const p = P(x, f(x));
      if (i || !start) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
  };
  const lips = () => {
    ctx.beginPath();
    trace(upperLip);
    trace(lowerLip, true, false);
    ctx.closePath();
  };
  /** A soft fine line, much lighter than the outline. */
  const fine = (alpha: number, w: number) => {
    ctx.strokeStyle = st.ink;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = line * w;
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (H > 0.5) {
    ctx.save();
    lips();
    ctx.fillStyle = st.inside;
    ctx.fill();
    ctx.clip();
    if (s.tongue > 0.02) {
      const tip = bottom - H * s.tongue * 0.86;
      const wide = 0.74 - 0.12 * s.tongue;
      const lift = smooth(s.tongue, 0.5, 0.85);
      ctx.beginPath();
      for (let i = 0; i <= STEPS; i++) {
        const x = ACROSS[i];
        const p = P(x * wide, lerp(bottom + H * 0.12, tip, Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x), lerp(2, 2.6, lift))))));
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = st.tongue;
      ctx.fill();
      if (lift > 0.05) {
        // A crease shows that the tongue is lifted.
        fine(0.2 * lift, 0.24);
        const a = P(0, tip + H * 0.24);
        const b = P(0, bottom);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    /** A row of teeth that follows its lip, a little flatter. */
    const row = (part: number, lip: (x: number) => number, mid: number, dir: 1 | -1) => {
      if (part <= 0.02) return;
      const edge = (x: number) => lerp(lip(x), mid, 0.45) + dir * part * H;
      ctx.beginPath();
      trace((x) => lip(x) - dir * line);
      trace(edge, true, false);
      ctx.closePath();
      ctx.fillStyle = st.teeth;
      ctx.fill();
      const tall = (part * H) / R;
      // Where both rows meet this reads as the bite; against the dark mouth it disappears.
      fine(0.8 * smooth(tall, 0.015, 0.045), 0.3);
      ctx.beginPath();
      trace(edge);
      ctx.stroke();
      const gaps = 0.42 * smooth(tall, 0.035, 0.07);
      if (gaps > 0.02) {
        fine(gaps, 0.24);
        const pitch = (R * 0.088) / W;
        ctx.beginPath();
        for (let i = -4; i <= 3; i++) {
          const x = (i + 0.5) * pitch;
          if (Math.abs(x) > 0.92) continue;
          const a = P(x, lip(x));
          const b = P(x, edge(x));
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    row(s.lower, lowerLip, bottom, -1);
    row(s.upper, upperLip, top, 1);
    ctx.restore();
  }
  // A small mark below shows a pressed or tucked lower lip.
  const mark = (alpha: number, y: number, bend: number) => {
    if (alpha < 0.03) return;
    fine(alpha * 0.6, 0.36);
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const x = (i / 3 - 1) * 0.34;
      const p = P(x, y + bend * (1 - (i / 3 - 1) ** 2));
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  if (st.marks) mark(st.marks * Math.max(s.press * 0.7 * (1 - ajar), s.tuck * smooth(jaw, 0.05, 0.15) * (1 - smooth(jaw, 0.32, 0.5))), lowerLip(0) + line * 0.95, line * 0.22);
  lips();
  ctx.strokeStyle = st.ink;
  ctx.lineWidth = line * lerp(0.7 + 0.1 * s.press, 0.54, ajar);
  ctx.stroke();
  const { cheeks, drop = 0 } = s as Partial<ChewShape>;
  if (cheeks) for (const i of [0, 1] as const) {
    // A cheek full of food: its round lower edge and a little colour. On a face turned away the near cheek shows it, whichever is full.
    const [dir, turn] = [i ? 1 : -1, o.turn ?? 0], az = turn + dir * 0.54, full = Math.max(cheeks[i], 0.9 * cheeks[1 - i] * smooth(Math.abs(turn), 0.3, 0.7)) * smooth(Math.cos(az), 0.1, 0.45);
    if (full < 0.04) continue;
    const S = o.size, r = S * (0.13 + 0.06 * full), w = r * clamp(Math.cos(az) * 1.15, 0.5, 1), at = (a: number) => [S * 0.93 * Math.sin(az) + dir * w * Math.cos(a), o.y + S * (drop * 0.4 - 0.06) + r * Math.sin(a)] as const;
    const go = (from: number, to: number) => { ctx.beginPath(); for (let k = 0; k <= 18; k++) ctx.lineTo(...at(lerp(from, to, k / 18))); };
    go(0, Math.PI * 2); ctx.closePath(); ctx.globalAlpha = 0.2 * full; ctx.fillStyle = '#f06e78'; ctx.fill();
    go(-0.55, 1.95); ctx.globalAlpha = smooth(full, 0.15, 0.4); ctx.lineWidth = line * 0.5; ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ================================================================ 3. letters to sounds

/** What each sound looks like: shape, usual length, what it wants to hear, and how much it must be seen. */
interface Sound { shape: string | null; length: number; hear: 'loud' | 'mid' | 'stop' | 'shut' | 'hiss'; keep: number }
const S = (shape: string | null, length: number, hear: Sound['hear'], keep: number): Sound => ({ shape, length, hear, keep });
/**
 * Every word is spelled with these sounds before it becomes shapes. `null` has no shape of its own:
 * k, g and h are made in the throat, so the lips already take the shape of the next vowel.
 */
export const SOUNDS: Record<string, Sound> = {
  a: S('ah', 0.8, 'loud', 4), aa: S('aa', 1.45, 'loud', 6), i: S('ee', 0.85, 'loud', 5), ii: S('ee', 1.3, 'loud', 6),
  u: S('oo', 0.85, 'loud', 5.5), uu: S('oo', 1.3, 'loud', 6), e: S('eh', 1.2, 'loud', 5.5), E: S('eh', 1.2, 'loud', 5.5),
  o: S('oh', 1.25, 'loud', 6), O: S('oh', 1.3, 'loud', 6),
  p: S('closed', 0.8, 'stop', 9), b: S('closed', 0.75, 'stop', 9), m: S('closed', 0.8, 'shut', 9),
  f: S('lip', 0.85, 'hiss', 7), v: S('lip', 0.6, 'mid', 5.2), w: S('oo', 0.6, 'mid', 5.2),
  t: S('tongue', 0.7, 'stop', 3), d: S('tongue', 0.6, 'stop', 3), n: S('tongue', 0.65, 'mid', 3), l: S('tongue', 0.65, 'mid', 3.5), th: S('th', 0.75, 'mid', 3.6),
  s: S('teeth', 1, 'hiss', 4.6), z: S('teeth', 0.85, 'hiss', 4.6), S: S('sh', 1, 'hiss', 4.6), c: S('sh', 0.9, 'hiss', 4.4), j: S('sh', 0.8, 'hiss', 4.4),
  k: S(null, 0.75, 'stop', 1), g: S(null, 0.6, 'stop', 1), h: S(null, 0.5, 'mid', 1), r: S(null, 0.5, 'mid', 1), y: S('ee', 0.45, 'mid', 2), x: S(null, 0.55, 'mid', 1),
};
const isVowel = (s: string) => SOUNDS[s]?.hear === 'loud';

export type Lang = 'hi' | 'en';
export interface LetterOptions {
  /** `hi` for Hindi and Hinglish, `en` for English. Left out, every word is judged by its spelling and its neighbours. */
  lang?: Lang;
  /** Say a word differently: `{ Schmidt: 'shmit' }`. Written in simple Hinglish or in Devanagari. */
  say?: Record<string, string>;
}

const strip = (w: string) => w.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const table = (text: string) => new Map(text.trim().split(/\s*\|\s*/).map((e) => { const i = e.indexOf(':'); return [e.slice(0, i).trim(), e.slice(i + 1).trim().split(/\s+/)] as const; }));

// ---------------------------------------------------------------- Devanagari

const HI_VOWEL = table('अ:a|आ:aa|इ:i|ई:ii|उ:u|ऊ:uu|ऋ:r i|ए:e|ऐ:E|ओ:o|औ:O|ऑ:O|ऍ:E|ऎ:e|ऒ:o|ा:aa|ि:i|ी:ii|ु:u|ू:uu|ृ:r i|े:e|ै:E|ो:o|ौ:O|ॉ:O|ॅ:E|ॆ:e|ॊ:o');
const HI_CONS = table('क:k|ख:k|ग:g|घ:g|ङ:x|च:c|छ:c|ज:j|झ:j|ञ:n|ट:t|ठ:t|ड:d|ढ:d|ण:n|त:t|थ:t|द:d|ध:d|न:n|प:p|फ:p|ब:b|भ:b|म:m|य:y|र:r|ल:l|ळ:l|व:v|श:S|ष:S|स:s|ह:h|ऩ:n|ऱ:r|ऴ:l');
/** A dot below changes the sound: फ़ is f, ज़ is z, ड़ is a quick r. */
const HI_DOT: Record<string, string> = { फ: 'f', ज: 'z', ड: 'r', ढ: 'r' };
/** Everyday words that are not said as they are written. */
const HI_WORDS = table('यह:y e|ये:y e|वह:v o|वो:v o|है:h E|हैं:h E|मैं:m E|में:m e|नहीं:n a h ii|ॐ:o m|पहले:p e h l e|पहला:p e h l aa|बहुत:b a h O t|कहना:k e h n aa|रहा:r a h aa|रहना:r e h n aa|फिर:f i r|फोन:f o n|फिल्म:f i l m|फाइल:f aa i l|ऑफिस:O f i s|फैन:f E n|फुल:f u l|फ्री:f r ii|फेल:f e l|फिट:f i t');

/**
 * Sister scripts (Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam) are laid out
 * like Devanagari in Unicode, so their letters are moved onto it.
 */
const toDevanagari = (w: string) => [...w].map((c) => {
  const n = c.codePointAt(0)!;
  return n >= 0x980 && n < 0xd80 ? String.fromCodePoint(0x900 + ((n - 0x980) % 0x80)) : c;
}).join('');

function hindi(word: string, dropShortA = true): string[] {
  const known = HI_WORDS.get(word);
  if (known) return known;
  // `-` marks the unwritten short a after a consonant.
  const out: string[] = [];
  const cs = [...word.normalize('NFD').replace(/ज्ञ/g, 'ग्य')];
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    const cons = HI_CONS.get(c.normalize('NFC'));
    const vowel = HI_VOWEL.get(c);
    if (cons) {
      let sound = cons[0];
      if (cs[i + 1] === '\u093c') {
        sound = HI_DOT[c] ?? sound;
        i++;
      }
      out.push(sound, '-');
    } else if (vowel) {
      if (out[out.length - 1] === '-' && c.codePointAt(0)! >= 0x93e) out.pop();
      out.push(...vowel);
    } else if (c === '\u094d') {
      if (out[out.length - 1] === '-') out.pop();
    } else if (c === '\u0902' || c === '\u0901') {
      // The nasal dot takes the place of the next sound: m before p and b (so the lips close), n before the rest.
      const next = HI_CONS.get(cs[i + 1] ?? '')?.[0];
      if (next && c === '\u0902') out.push('pbm'.includes(next) ? 'm' : 'kg'.includes(next) ? 'x' : 'n');
    } else if (c === '\u0903') out.push('h');
  }
  if (dropShortA) {
    const vowelish = (s?: string) => s !== undefined && (s === '-' || isVowel(s));
    const syllables = out.filter(vowelish).length;
    if (syllables > 1 && out[out.length - 1] === '-') out.pop();
    // Inside a word it is silent between "vowel consonant" and "consonant vowel", read from the end: sam(a)jhna.
    for (let i = out.length - 3; i > 1; i--) {
      if (out[i] === '-' && vowelish(out[i - 2]) && !vowelish(out[i - 1]) && !vowelish(out[i + 1]) && vowelish(out[i + 2])) out.splice(i, 1);
    }
  }
  return blend(out.map((s) => (s === '-' ? 'a' : s)));
}
/** After another consonant, v is said with round lips: swaad, dwaar. */
const blend = (s: string[]) => s.map((x, i) => (x === 'v' && i > 0 && !isVowel(s[i - 1]) && 'sdtkg'.includes(s[i - 1]) ? 'w' : x));

// ---------------------------------------------------------------- Roman letters

type Rule = [RegExp, string];
const rules = (text: string): Rule[] => text.trim().split(/\n/).map((l) => { const i = l.lastIndexOf(' > '); return [new RegExp(l.slice(0, i).trim(), 'y'), l.slice(i + 3).trim()]; });

/** Hinglish is close to one letter, one sound. */
const HINGLISH = rules(`
  chh|ch|cch > c
  sh|shh > S
  kh > k
  gh > g
  jh > j
  th|tth|dh|ddh > d
  bh > b
  ph(?=one|oto|ir) > f
  ph > p
  ng(?=[kg]|$) > x
  n(?=[kg]) > x
  n(?=[pb]) > m
  x > k s
  q|k > k
  aa+ > aa
  (?<=^[hm])ai$ > E
  ai$ > aa i
  ai|ae|ei|ay(?![aeiou]) > E
  au|aw|ou > O
  ee|ii > ii
  oo|uu > uu
  a$|ah$ > aa
  i$|(?<=[^aeiou])y$ > ii
  o|oh$ > o
  a > a
  e > e
  i > i
  u > u
  y > y
  w|v > v
  c > k
  f > f
  z > z
  b > b
  d > d
  g > g
  h$ > 
  h > h
  j > j
  l > l
  m > m
  n > n
  p > p
  r > r
  s > s
  t > t`);

const V = '[aeiouy]';
const C = '[^aeiouywx]';
const ENGLISH = rules(`
  ^kn|^gn > n
  ^wr > r
  ^wh(?=o) > h
  wh > w
  tch|ch > c
  sch > s k
  sh > S
  th > th
  ph > f
  eigh > e i
  igh > aa i
  augh|ough > O
  gh(?=t|$) > 
  gh > g
  ck > k
  dge?(?=e|i|$) > j
  nk > x k
  ng > x
  qu > k w
  x > k s
  [ts]ion|cian > S a n
  [ct]ial > S a l
  [ct]ious > S a s
  [ts]ure$ > c a
  mb$ > m
  (?<=${V}${C}*[td])ed$ > i d
  (?<=${V}.*)ed$ > d
  (?<=${V}.*[sxz]|${V}.*[cs]h)es$ > i s
  (?<=${V}.*)(?<=${C})es$ > s
  (?<=${C})le$ > a l
  ear(?=[nlt]) > a r
  ear|eer|ier$ > ii a
  air|are$|ere$ > E a
  our$|ower > aa u a
  ore?|oar|oor|our > O r
  ar > aa r
  er|ir|ur > a r
  ee|ea|ie(?=.) > ii
  ai|ay|ei|ey(?!$) > e i
  ey$ > ii
  oi|oy > O i
  ow$ > o u
  ow|ou > aa u
  oo > uu
  oa|oe$ > o u
  au|aw > O
  ue$|ew|ui > uu
  a(?=${C}e[sd]?$|${C}ing$) > e i
  i(?=${C}e[sd]?$|e$|nd$|ld$) > aa i
  o(?=${C}e[sd]?$|ld$|st$|$) > o u
  u(?=${C}e[sd]?$) > uu
  e(?=${C}e[sd]?$) > ii
  (?<=^${C}+)e$ > ii
  e$ > 
  ^y|y(?=${V}) > y
  (?<=^${C}+)y$ > aa i
  y > ii
  al(?=[kl]) > O l
  a$|^a(?=${C}) > a
  a > E
  e > e
  i > i
  o > O
  u > a
  c(?=[eiy]) > s
  g(?=[eiy]) > j
  c|k > k
  b > b
  d > d
  f > f
  g > g
  h > h
  j > j
  l > l
  m > m
  n > n
  p > p
  r > r
  s > s
  t > t
  v > v
  w > w
  z > z`);

/** Common English words that break the rules, and English words that Hindi speakers use every day. */
const EN_WORDS = table(`
  the:th a|a:a|an:E n|and:E n d|to:t uu|too:t uu|two:t uu|do:d uu|you:y uu|your:y O r|are:aa r|was:w a z|were:w a r|is:i z|his:h i z|has:h E z|as:E z|of:a v|off:O f|have:h E v|give:g i v|live:l i v|love:l a v|above:a b a v|
  some:s a m|come:k a m|done:d a n|none:n a n|one:w a n|once:w a n s|son:s a n|won:w a n|from:f r a m|said:s e d|says:s e z|what:w a t|who:h uu|whose:h uu z|why:w aa i|where:w E r|there:th E r|their:th E r|they:th e i|
  this:th i s|that:th E t|these:th ii z|those:th o z|put:p u t|push:p u S|pull:p u l|full:f u l|could:k u d|would:w u d|should:S u d|good:g u d|look:l u k|book:b u k|took:t u k|foot:f u t|
  how:h aa u|now:n aa u|cow:k aa u|wow:w aa u|down:d aa u n|town:t aa u n|brown:b r aa u n|crowd:k r aa u d|know:n o u|own:o u n|through:th r uu|though:th o u|thought:th O t|bought:b O t|enough:i n a f|tough:t a f|laugh:l aa f|
  get:g e t|girl:g a r l|gift:g i f t|begin:b i g i n|great:g r e i t|break:b r e i k|steak:s t e i k|head:h e d|bread:b r e d|dead:d e d|ready:r e d ii|heart:h aa r t|heard:h a r d|people:p ii p l|been:b i n|friend:f r e n d|
  money:m a n ii|month:m a n th|mother:m a th a r|brother:b r a th a r|father:f aa th a r|other:a th a r|nothing:n a th i x|something:s a m th i x|water:w O t a r|want:w O n t|watch:w O c|any:e n ii|many:m e n ii|
  very:v e r ii|every:e v r ii|never:n e v a r|ever:e v a r|eye:aa i|buy:b aa i|guy:g aa i|minute:m i n i t|business:b i z n e s|busy:b i z ii|sure:S O r|sugar:S u g a r|woman:w u m a n|women:w i m e n|child:c aa i l d|
  hour:aa u a r|our:aa u a r|four:f O r|half:h aa f|walk:w O k|talk:t O k|only:o u n l ii|both:b o u th|most:m o u s t|idea:aa i d ii a|okay:o u k e i|ok:o u k e|hello:h e l o u|sorry:s O r ii|please:p l ii z|police:p o l ii s|
  boss:b O s|office:O f i s|file:f aa i l|phone:f o n|photo:f o t o|time:t aa i m|train:t r e n|plane:p l e n|special:s p e S a l|problem:p r O b l a m|mobile:m o b aa i l|video:v ii d i o|computer:k a m p y uu t a r|hospital:h O s p i t a l|
  doctor:d O k t a r|sir:s a r|madam:m E d a m|bye:b aa i|hi:h aa i|hey:h e i|yes:y e s|no:n o u|not:n O t|my:m aa i|me:m ii|we:w ii|he:h ii|she:S ii|be:b ii|so:s o u|go:g o u|i:aa i|im:aa i m|its:i t s|dont:d o u n t|cant:k E n t|wont:w o u n t|
  up:a p|us:a s|but:b a t|just:j a s t|bus:b a s|if:i f|in:i n|it:i t|on:O n|at:E t|for:f O r|or:O r|with:w i th|all:O l|can:k E n|will:w i l|by:b aa i|out:aa u t|about:a b aa u t|when:w e n|then:th e n|than:th E n|which:w i c|
  first:f a r s t|world:w a r l d|work:w a r k|word:w a r d|door:d O r|poor:p u r|blood:b l a d|flood:f l a d|move:m uu v|prove:p r uu v|shoe:S uu z|lose:l uu z|beautiful:b y uu t i f u l|picture:p i k c a r|bill:b i l|free:f r ii|full:f u l|
  zero:z ii r o|three:th r ii|five:f aa i v|six:s i k s|seven:s e v a n|eight:e i t|nine:n aa i n|ten:t e n|eleven:i l e v a n|twelve:t w e l v|hundred:h a n d r e d|thousand:th aa u z a n d|million:m i l y a n|percent:p a r s e n t`);
const HI_ROMAN = new Set(`kya hai hain nahi nahin nai haan han ek do teen chaar paanch chhe saat aath nau das main mein mai hum tum aap yeh ye woh wo voh ka ke ki ko se par pe aur ya toh bhi hi na mat bas abhi kab kahan kahaan yahan wahan kaise kaisa kaun kyun kyu kyon kitna kitne
 bhai bhaiya arre are arey oye yaar chai pani paani ghar din raat kal aaj parso kaam log baat sab kuch kuchh bahut bohot accha acha achha theek thik sahi galat chalo chal ruko suno dekho dekh bolo bol karo kar karke kiya kiye gaya gaye gayi gya raha rahe rahi tha the thi thhe hoga hogi hoge ho hota hoti hote hun hoon hu
 mera mere meri tera tere teri uska uske uski iska iske iski apna apne apni hamara tumhara unka inka isme isne usne usme jab tab jo so magar lekin phir fir se le lo liya de diya dena lena jana jaana aana jaa jaaye jaaye jaayenge piyoge neend hosh garam aaram daala dala wali wala wale gilaas rupaye rupay rupaiya alag swaad waah wah
 maa baap beta beti bachcha dost paisa paise mujhe tujhe use ise unhe chhutti chahiye bilkul zara jaldi dheere andar bahar upar neeche saath pehle baad wahi yahi koi kisi sirf itna itni bada bade badi chhota sach jhooth pyaar dil zindagi duniya`.split(/\s+/));
const HI_LOOK = /aa|ii|uu|chh|kh|bh|dh|jh|gh(?!t)|^h[aeo]i?n$|[^aeiou]h[aeiou]{1,2}$|(?:ya|na|ta|ka|ga|la|ra|enge|oge|unga|ungi|iye|iya|kar)$|^[a-z]{2,}[aou]$|[^e]ai$|q(?!u)/;
const EN_LOOK = /tion|sion|ck|ght|tch|wh|^wr|^kn|ph(?!ir)|qu|x|ing$|ness$|ment$|less$|ful$|ous$|[^aeiou]ed$|[^aeiou]ly$|[aeiou][^aeiouyh]e$|ea|oa|ew|ow$|oy|ey$|ee[a-z]|th$|[^aeiou]s$|[^aeiou]le$|c(?!h)|ss|ll|ff|tt[^h]|pp|rr[aeiou]?y?$/;

/** A known English word, also with s, ed or ing at the end. */
function english(w: string): string[] | undefined {
  const known = EN_WORDS.get(w);
  if (known) return known;
  const end = /^(.{2,})(s|ed|ing)$/.exec(w);
  const stem = end && (EN_WORDS.get(end[1]) ?? EN_WORDS.get(`${end[1]}e`));
  if (!end || !stem) return undefined;
  return [...stem, ...(end[2] === 's' ? ['s'] : end[2] === 'ing' ? ['i', 'x'] : 'td'.includes(stem[stem.length - 1]) ? ['i', 'd'] : ['d'])];
}
/** Above zero is English, below is Hinglish. */
function lean(w: string): number {
  const en = Boolean(english(w));
  const hi = HI_ROMAN.has(w);
  if (en !== hi) return en ? 2 : -2;
  if (en) return 0;
  return (EN_LOOK.test(w) ? 1 : 0) - (HI_LOOK.test(w) ? 1 : 0);
}

function follow(w: string, list: Rule[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < w.length;) {
    let step = 1;
    for (const [re, sounds] of list) {
      re.lastIndex = i;
      const m = re.exec(w);
      if (!m || !m[0]) continue;
      step = m[0].length;
      if (sounds) out.push(...sounds.split(' '));
      break;
    }
    i += step;
  }
  // Doubled letters are one sound.
  return blend(out.filter((s, i) => s !== out[i - 1]));
}
const LETTER_NAMES = table('a:e i|b:b ii|c:s ii|d:d ii|e:ii|f:e f|g:j ii|h:e c|i:aa i|j:j e|k:k e|l:e l|m:e m|n:e n|o:o|p:p ii|q:k y uu|r:aa r|s:e s|t:t ii|u:y uu|v:v ii|w:d a b l y uu|x:e k s|y:w aa i|z:z E d');

// ---------------------------------------------------------------- numbers

const HI_NUMBERS = `शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस
 तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ
 साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी
 नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`.trim().split(/\s+/);
const EN_ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const EN_TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

/** A number as words, the way it is read aloud. Long numbers are read digit by digit. */
export function numberWords(n: number, lang: Lang): string[] {
  const hi = lang === 'hi';
  if (!Number.isSafeInteger(n) || n >= 1e9) return [...String(n)].filter((c) => /\d/.test(c)).flatMap((c) => numberWords(Number(c), lang));
  if (hi ? n < 100 : n < 20) return [hi ? HI_NUMBERS[n] : EN_ONES[n]];
  if (!hi && n < 100) return [EN_TENS[Math.floor(n / 10) - 2], ...(n % 10 ? [EN_ONES[n % 10]] : [])];
  for (const [size, word] of (hi ? [[1e7, 'करोड़'], [1e5, 'लाख'], [1e3, 'हज़ार'], [100, 'सौ']] : [[1e6, 'million'], [1e3, 'thousand'], [100, 'hundred']]) as [number, string][]) {
    if (n >= size) return [...numberWords(Math.floor(n / size), lang), word, ...(n % size ? numberWords(n % size, lang) : [])];
  }
  return [];
}

// ---------------------------------------------------------------- any word

const INDIC = /[\u0900-\u0d7f]/;
/** The sounds of one word, or null when the script is not known. `near` is the language of the words around it. */
export function soundsOf(word: string, o: LetterOptions & { near?: Lang } = {}): string[] | null {
  const w = strip(word);
  if (!w) return /[%&₹$+]/.test(word) ? soundsOf(word.includes('%') ? 'percent' : word.includes('&') ? 'aur' : 'rupaye', o) : [];
  const hint = o.say && Object.entries(o.say).find(([k]) => strip(k) === w)?.[1];
  if (hint !== undefined) {
    const parts = hint.trim().split(/[\s-]+/).filter(Boolean);
    return parts.flatMap((p) => (INDIC.test(p) ? hindi(p) : follow(strip(p).normalize('NFD').replace(/\p{M}/gu, ''), HINGLISH)));
  }
  const near = o.lang ?? o.near ?? 'hi';
  const out: string[] = [];
  for (const run of w.match(/\p{Nd}+|[\u0900-\u0d7f]+|[\p{Script=Latin}\u0300-\u036f]+|[^\p{Nd}\p{Script=Latin}\u0300-\u036f\u0900-\u0d7f]+/gu) ?? []) {
    if (/^\p{Nd}/u.test(run)) {
      const digits = [...run].map((c) => (/\d/.test(c) ? c : String((toDevanagari(c).codePointAt(0)! - 0x966 + 10) % 10))).join('');
      for (const x of digits.length > 9 || /^0\d/.test(digits) ? [...digits].flatMap((c) => numberWords(Number(c), near)) : numberWords(Number(digits), near)) out.push(...(soundsOf(x, { lang: near }) ?? []));
    } else if (INDIC.test(run)) {
      out.push(...hindi(toDevanagari(run), !/[\u0b80-\u0d7f]/.test(run)));
    } else if (/^\p{Script=Latin}/u.test(run)) {
      const r = run.normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/[æœ]/g, 'e').replace(/ø/g, 'o').replace(/[^a-z]/g, '');
      const bare = word.replace(/[^\p{L}]/gu, '');
      // TV, CEO, SBI: capitals that cannot be read as a word are spelled out.
      const caps = bare.length > 1 && bare.length < 5 && bare === bare.toUpperCase();
      if (caps && !EN_WORDS.has(r) && !HI_ROMAN.has(r) && (!/[aeiouy]/.test(r) || /^[aeiou]{2}|[aeiou]{2}$|^[^aeiou]{2}/.test(r))) {
        for (const c of r) out.push(...LETTER_NAMES.get(c)!);
        continue;
      }
      const k = o.lang ? 0 : lean(r);
      const en = k > 0 || (k === 0 && near === 'en');
      out.push(...((en && english(r)) || follow(r, en ? ENGLISH : HINGLISH)));
    } else return null;
  }
  return out;
}
/** The language most of a line is in. Devanagari counts as Hindi. */
export function lineLang(words: string[]): Lang {
  let sum = 0;
  for (const w of words) sum += INDIC.test(w) ? -1 : /\p{Script=Latin}/u.test(w) ? lean(strip(w)) : 0;
  return sum > 0 ? 'en' : 'hi';
}

// ================================================================ 4. sounds to frames

export interface TrackOptions extends LetterOptions {
  /** Shapes come this many frames before their sound. Default 1. */
  lead?: number;
  /** Shortest time a shape is held, in frames. Default 2. */
  hold?: number;
  /** How wide this line opens the mouth: 1.2 for shouting, 0.6 for a whisper. */
  open?: number;
  /** Other looks for this line only: `{ aa: { jaw: 1 } }`. */
  shapes?: Record<string, Partial<MouthShape>>;
  /** Force a shape, by frame counted from the start of the line: `{ 12: 'oo' }`. It is held for `hold` frames. */
  at?: Record<number, MouthLike>;
  /** Variation for lines without text. */
  seed?: number;
}
export interface TrackInput {
  /** Words with their times in frames from the start of the line. Leave out when only loudness is known. */
  words?: { text: string; from: number; to: number }[];
  /** Length of the line in frames. */
  frames: number;
  /** Loudness 0..1 at a frame, if known. */
  level?: (t: number) => number;
  /** Optional finer hearing, 0..1: hissing sounds, and voiced sound with shut lips. */
  hiss?: (t: number) => number;
  shut?: (t: number) => number;
}
/** One sound and when it is heard, in frames from the start of the line. */
export interface TimedSound { sound: string; from: number; to: number; word: number }
export interface MouthTrack {
  /** Shape at a frame, counted from the start of the line. Works in any order. */
  at: (t: number) => MouthShape;
  /** The main shape of every frame, for checking. Index 0 is `first`. */
  names: string[];
  first: number;
  sounds: TimedSound[];
}

interface Spelled { sounds: string[]; from: number; to: number; word: number }

/**
 * Lay the sounds of words said in one breath over their time: usual lengths first, then pulled onto the
 * peaks, dips and hisses of the voice. Word borders may give way a little, because voices rarely mark them exactly.
 */
function place(words: Spelled[], input: TrackInput): TimedSound[] {
  const STEP = 0.5;
  const from = words[0].from;
  const N = Math.round((words[words.length - 1].to - from) / STEP);
  const list = words.flatMap((w) => {
    const total = w.sounds.reduce((a, s) => a + SOUNDS[s].length, 0);
    return w.sounds.map((sound, k) => ({ sound, word: w.word, want: (SOUNDS[sound].length / total) * (w.to - w.from), end: k === w.sounds.length - 1 ? w.to : undefined }));
  });
  const n = list.length;
  if (!input.level || N < n || n < 2) {
    return words.flatMap((w) => {
      let t = w.from;
      return list.filter((x) => x.word === w.word).map((x) => ({ sound: x.sound, word: x.word, from: t, to: (t += x.want) }));
    });
  }
  const cost = (hear: Sound['hear'], t: number): number => {
    const L = clamp(input.level!(t));
    const h = input.hiss ? clamp(input.hiss(t)) : null;
    const m = input.shut ? smooth(input.shut(t), 0.12, 0.6) : null;
    if (hear === 'loud') return (1 - L) ** 2 * 1.3 + (h ?? 0) * 0.9 + (m ?? 0) * 0.8;
    if (hear === 'hiss') return h === null ? L * 0.8 : (1 - h) * 1.2;
    if (hear === 'stop') return L * 0.9 + (h ?? 0) * 0.3;
    if (hear === 'shut') return m === null ? L * 0.35 : (1 - m) * 1.5;
    return Math.abs(L - 0.6) * 0.35 + (h ?? 0) * 0.5;
  };
  // Cheapest path through "sound i ends at step t".
  const w = N + 1;
  const best = new Float64Array((n + 1) * w).fill(1e9);
  const back = new Int32Array((n + 1) * w);
  best[0] = 0;
  const sum = new Float64Array(w);
  for (let i = 1; i <= n; i++) {
    const { sound, want, end } = list[i - 1];
    for (let t = 0; t < N; t++) sum[t + 1] = sum[t] + cost(SOUNDS[sound].hear, from + (t + 0.5) * STEP);
    const usual = Math.max(0.6, want / STEP);
    const most = Math.max(8, Math.ceil(usual * 4));
    for (let t = i; t <= N; t++) {
      const border = end === undefined ? 0 : 0.35 * Math.abs(from + t * STEP - end) + 0.1 * (from + t * STEP - end) ** 2;
      for (let L = 1; L <= Math.min(t, most); L++) {
        const b = best[(i - 1) * w + t - L];
        if (b >= 1e9) continue;
        const v = b + sum[t] - sum[t - L] + 1.0 * Math.log(L / usual) ** 2 + border;
        if (v < best[i * w + t]) best[i * w + t] = v, (back[i * w + t] = L);
      }
    }
  }
  const out: TimedSound[] = [];
  for (let i = n, t = N; i > 0; i--) {
    const L = back[i * w + t] || 1;
    out.unshift({ sound: list[i - 1].sound, word: list[i - 1].word, from: from + (t - L) * STEP, to: from + t * STEP });
    t -= L;
  }
  return out;
}

/** Sounds for a voice whose words are not known: calm vowels on the peaks, resting in the quiet. */
function guess(from: number, to: number, input: TrackInput, seed: number): TimedSound[] {
  const level = input.level ?? ((t) => 0.5 + 0.5 * Math.sin(t * 1.05));
  const calm = ['a', 'e', 'a', 'aa', 'o', 'a', 'e', 'i'];
  const L = (t: number) => (t < from || t >= to ? 0 : clamp(level(t - 1) * 0.25 + level(t) * 0.5 + level(t + 1) * 0.25));
  const out: TimedSound[] = [];
  let start = -1;
  let peak = 0;
  for (let t = Math.floor(from); t <= Math.ceil(to); t++) {
    const now = L(t);
    if (start < 0) {
      if (now > 0.16) start = t, (peak = now);
      continue;
    }
    peak = Math.max(peak, now);
    const dip = now <= L(t - 1) && now < L(t + 1) && now < peak * 0.7;
    if (now > 0.12 && !(dip && t - start >= 3) && t - start < 9) continue;
    const r = Math.abs(Math.sin(start * 12.9898 + seed * 78.233) * 43758.5453) % 1;
    out.push({ sound: peak < 0.45 ? 'a' : calm[Math.floor(r * calm.length)], from: start, to: t, word: -1 });
    start = now > 0.12 ? t : -1;
    peak = now;
  }
  return out;
}

interface Part { name: string; shape: MouthShape; from: number; to: number; keep: number; voiced: boolean }

/** Decide the mouth for every frame of a line. */
export function mouthTrack(input: TrackInput, o: TrackOptions = {}): MouthTrack {
  const lead = o.lead ?? 1;
  const hold = Math.max(1, Math.round(o.hold ?? 2));
  const open = o.open ?? 1;
  const look = (name: string): MouthShape => ({ ...mouthShape(name), ...o.shapes?.[name] });

  // Words to timed sounds.
  const words = input.words ?? [];
  const near = o.lang ?? lineLang(words.map((w) => w.text));
  const sounds: TimedSound[] = [];
  if (!words.length) sounds.push(...guess(0, input.frames, input, o.seed ?? 1));
  let phrase: Spelled[] = [];
  const say = () => {
    if (phrase.length) sounds.push(...place(phrase, input));
    phrase = [];
  };
  words.forEach((w, i) => {
    const s = soundsOf(w.text, { ...o, near });
    const last = phrase[phrase.length - 1];
    const from = Math.max(w.from, last?.to ?? -9);
    const to = Math.max(w.to, from + 0.5);
    if (!s || (last && from - last.to >= 2.5)) say();
    if (!s) return void sounds.push(...guess(from, to, input, (o.seed ?? 1) + i));
    if (!s.length) return;
    const p = phrase[phrase.length - 1];
    if (p && from > p.to) p.to = from;
    phrase.push({ sounds: s, from, to, word: i });
  });
  say();
  sounds.sort((a, b) => a.from - b.from);

  // Sounds to parts with a shape. Sounds made in the throat borrow a smaller version of the vowel beside them.
  const parts: Part[] = [];
  sounds.forEach((s, i) => {
    const kind = SOUNDS[s.sound];
    const before = sounds[i - 1];
    let from = s.from;
    // Lips meet before p and b are heard, so after a silence they close early.
    if ('pb'.includes(s.sound) && (!before || s.from - before.to > 1.5)) from = Math.max(before ? before.to : -3, s.from - 2);
    if (kind.shape) return void parts.push({ name: kind.shape, shape: look(kind.shape), from, to: s.to, keep: kind.keep, voiced: isVowel(s.sound) });
    const vowel = [sounds[i + 1], sounds[i + 2], before].find((x) => x && isVowel(x.sound) && Math.abs(x.from - s.from) < 8);
    const name = vowel ? SOUNDS[vowel.sound].shape! : 'ah';
    const v = look(name);
    parts.push({ name, shape: { ...v, jaw: v.jaw * 0.62 }, from, to: s.to, keep: kind.keep, voiced: false });
  });

  // To whole frames, a little early, with rests in the pauses.
  const first = -4;
  const last = Math.ceil(input.frames) + 4;
  const rest = (from: number, to: number): Part => ({ name: 'rest', shape: look('rest'), from, to, keep: 8, voiced: false });
  let row: Part[] = [];
  let t = first;
  parts.forEach((p, i) => {
    const from = Math.max(t, Math.round(p.from - lead));
    const to = Math.max(from, Math.round(p.to - lead));
    // A gap too short to rest in belongs to the sounds around it.
    if (from - t >= 3 || i === 0) row.push(rest(t, from));
    else if (from > t && row.length) row[row.length - 1].to = from;
    row.push({ ...p, from, to });
    t = to;
  });
  row.push(rest(t, last));

  // Hold every shape long enough to be seen. The least important ones make room.
  const join = () => {
    const out: Part[] = [];
    for (const p of row) {
      const q = out[out.length - 1];
      if (q && q.name === p.name) {
        q.to = p.to;
        if (p.keep > q.keep || (p.voiced && !q.voiced)) q.shape = p.shape, (q.voiced = p.voiced), (q.keep = Math.max(p.keep, q.keep));
      } else if (p.to > p.from || p.keep > 5) out.push({ ...p });
    }
    row = out;
  };
  join();
  for (let guard = 0; guard < 400; guard++) {
    let k = -1;
    for (let i = 1; i < row.length - 1; i++) if (row[i].to - row[i].from < hold && (k < 0 || row[i].keep < row[k].keep)) k = i;
    if (k < 0) break;
    const p = row[k];
    const a = row[k - 1];
    const b = row[k + 1];
    const spare = (q: Part, edge: boolean) => (edge ? 99 : q.to - q.from) - (q.keep < p.keep ? 0 : hold);
    const sa = spare(a, k === 1);
    const sb = spare(b, k === row.length - 2);
    if (p.keep >= 5 && Math.max(sa, sb) > 0) {
      // Take a frame from whichever neighbour can spare it, first from the less important one.
      if (sa > 0 && (sb <= 0 || a.keep < b.keep || (a.keep === b.keep && sa >= sb))) a.to--, p.from--;
      else b.from++, p.to++;
      row = row.filter((q, i) => i === 0 || i === row.length - 1 || q === p || q.to > q.from);
    } else {
      // Too short to see: its time goes to the neighbours.
      const mid = b.voiced && !a.voiced ? p.from : a.voiced && !b.voiced ? p.to : Math.round((p.from + p.to) / 2);
      a.to = mid;
      b.from = mid;
      row.splice(k, 1);
    }
    join();
  }

  // Frame by frame. Louder is wider; shut lips stay shut.
  const count = last - first;
  const names: string[] = [];
  const target: MouthShape[] = [];
  const cap = new Float64Array(count).fill(9);
  const loud = (f: number) => {
    if (!input.level) return 0.85;
    const at = (x: number) => (x < 0 || x > input.frames ? 0 : clamp(input.level!(x)));
    return Math.max(at(f + lead), (at(f + lead - 1) + at(f + lead + 1)) / 2);
  };
  for (const p of row) for (let f = p.from; f < p.to; f++) {
    const i = f - first;
    const shape = { ...p.shape };
    if (p.voiced) shape.jaw *= 0.4 + 0.6 * loud(f);
    shape.jaw *= open;
    names[i] = p.name;
    target[i] = shape;
    if (p.name === 'closed' || p.name === 'rest') cap[i] = p.shape.jaw;
    if (p.name === 'lip') cap[i] = shape.jaw;
  }
  for (const [f, s] of Object.entries(o.at ?? {})) for (let k = 0; k < hold; k++) {
    const i = Number(f) + k - first;
    if (i < 0 || i >= count) continue;
    names[i] = typeof s === 'string' ? s : 'custom';
    target[i] = typeof s === 'string' ? look(s) : mouthShape(s);
    cap[i] = target[i].jaw < 0.05 ? target[i].jaw : 9;
  }
  const near3 = (i: number) => target[clamp(i, 0, count - 1)];
  const frames = target.map((s, i) => {
    const out = {} as MouthShape;
    for (const p of PARTS) out[p] = near3(i - 1)[p] * 0.22 + s[p] * 0.56 + near3(i + 1)[p] * 0.22;
    if (s.press > 0.5) out.press = s.press;
    return out;
  });
  // The jaw has weight: it never moves further than this in one frame, and it plans ahead for shut lips.
  const REACH = 0.36;
  for (let i = 0; i < count; i++) frames[i].jaw = Math.min(frames[i].jaw, cap[i]);
  for (let i = 1; i < count; i++) frames[i].jaw = Math.min(frames[i].jaw, frames[i - 1].jaw + REACH);
  for (let i = count - 2; i >= 0; i--) frames[i].jaw = Math.min(frames[i].jaw, frames[i + 1].jaw + REACH);

  const still = look('rest');
  const get = (i: number) => (i < 0 || i >= count ? still : frames[i]);
  return {
    names, first, sounds,
    at: (x) => {
      const i = Math.floor(x - first);
      const k = x - first - i;
      return k < 1e-6 ? get(i) : mixMouth(get(i), get(i + 1), k);
    },
  };
}

// ================================================================ 5. engine hook

/**
 * What `actor.talk()` accepts: a function of the frame that returns loudness 0..1 or a mouth shape.
 * A loudness function may also carry shapes in `.mouth`, which is what `vo.talk()` does.
 */
export type TalkLevel = ((t: number) => number | MouthLike) & { mouth?: (t: number) => MouthShape | undefined };
export interface Speech { t0: number; t1: number; level: (t: number) => number; mouth?: (t: number) => MouthShape | undefined }

/**
 * Turn the argument of `talk()` into loudness and shapes. A function that returns numbers stays loudness only.
 * Without a function, `auto` gives the loudness and calm shapes follow it.
 */
export function speech(t0: number, t1: number, level: TalkLevel | undefined, auto: (t: number) => number, seed = 1): Speech {
  if (!level) {
    const mouth = fromLoudness(auto, t0, t1, { seed });
    return { t0, t1, level: auto, mouth };
  }
  const loud = (t: number) => {
    const v = level(t);
    return typeof v === 'number' ? v : mouthShape(v).jaw;
  };
  if (level.mouth) return { t0, t1, level: loud, mouth: level.mouth };
  const one = (t: number) => {
    const v = level(clamp(t, t0, Math.max(t0, t1 - 1)));
    return typeof v === 'number' ? undefined : mouthShape(v);
  };
  return {
    t0, t1, level: loud,
    mouth: (t) => {
      const s = one(t);
      return s && mixMouth(mixMouth(one(t - 1) ?? s, one(t + 1) ?? s, 0.5), s, 0.6);
    },
  };
}

/** Calm mouth shapes from loudness alone: `raju.talk(10, 60, Object.assign(level, { mouth: fromLoudness(level, 10, 60) }))`. */
export function fromLoudness(level: (t: number) => number, t0: number, t1: number, o: TrackOptions = {}): (t: number) => MouthShape {
  let track: MouthTrack | undefined;
  return (t) => (track ??= mouthTrack({ frames: t1 - t0, level: (x) => level(t0 + x) }, o)).at(t - t0);
}

/** Frames in which a silent face turns into a speaking one, and back. */
const EASE_IN = 3;
const EASE_OUT = 4;

/** The mouth of an actor on a frame, or undefined when it is not speaking and the normal face should be drawn. */
export function lipsAt(list: Speech[], t: number, face: string): MouthShape | undefined {
  let best: { s: Speech; k: number } | undefined;
  for (const s of list) {
    if (!s.mouth || t <= s.t0 - EASE_IN || t >= s.t1 + EASE_OUT) continue;
    // Numbers-only speech in between keeps its own mouth.
    if (list.some((q) => !q.mouth && t >= q.t0 && t < q.t1)) return undefined;
    const k = Math.min(1, (t - s.t0 + EASE_IN) / EASE_IN, (s.t1 + EASE_OUT - t) / EASE_OUT);
    if (!best || k >= best.k) best = { s, k };
  }
  const now = best?.s.mouth?.(t);
  if (!best || !now) return undefined;
  if (best.k >= 1) return now;
  return mixMouth({ ...SHAPES.rest, ...IDLE[face] }, now, smooth(best.k, 0, 1));
}
