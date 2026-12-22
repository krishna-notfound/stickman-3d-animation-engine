/** A few ready-made parts for non-human characters and traits. They are made with `definePart`, exactly as yours would be. */
import { defineEyes, defineMouth, definePart } from './custom.ts';
import { lerp, type Vec3 } from './math.ts';
import { curve } from './solid/sculpt.ts';

const pick = <T>(v: unknown, fallback: T): T => (v === undefined ? fallback : v as T);

/** Options: `shape: 'pointy' | 'round' | 'long' | 'floppy'`, `color`, `accent` (inside). */
definePart('ears', {
  sculpt: (s, p) => {
    const shape = pick<string>(p.options.shape, 'pointy');
    for (const k of [-1, 1]) {
      const at = p.on(k * 1.0, shape === 'long' ? 1.15 : 0.82, 0.98);
      if (shape === 'round') {
        s.ball(p.on(k * 1.15, 0.86, 1.08), [0.3, 0.3, 0.13], { color: p.color }, { yaw: k * 0.3 });
        s.ball(p.on(k * 1.08, 0.86, 1.14), [0.19, 0.19, 0.09], { color: p.accent, ink: 0 }, { yaw: k * 0.3 });
      } else if (shape === 'floppy') {
        s.tube(curve(10, (t) => [at[0] + k * (0.36 * Math.sin(t * 2.2)), at[1] + 0.16 * Math.sin(t * 3) - 0.75 * t * t, at[2]]), (t) => 0.1 + 0.13 * Math.sin(t * Math.PI * 0.85), { color: p.color }, { flat: 0.45, up: [1, 0, 0] });
      } else {
        const h = shape === 'long' ? 1.0 : 0.5;
        const wide = shape === 'long' ? 0.16 : 0.24;
        const line = (z: number): Vec3[] => curve(10, (t) => [at[0] + k * 0.16 * t, at[1] + h * t, at[2] + z - 0.1 * t]);
        const size = (t: number) => (shape === 'long' ? wide * Math.sin(Math.PI * (0.2 + 0.72 * t)) : wide * (1 - t) ** 0.8 + 0.02);
        s.tube(line(0), size, { color: p.color }, { flat: 0.5, up: [0, 0, 1], sides: 14 });
        s.tube(line(0.07), (t) => size(t) * 0.58, { color: p.accent, ink: 0 }, { flat: 0.45, up: [0, 0, 1], sides: 12 });
      }
    }
  },
  move: ({ lag }) => [lag * 0.25, 0, 0],
});

/** Options: `length` (0.2 to 1), `color`, `accent` (nose). The mouth moves up and down around it, so keep `face.mouthUp` near -0.12. */
definePart('snout', {
  sculpt: (s, p) => {
    const L = pick(p.options.length, 0.35);
    s.ball(p.on(0, -0.24, 0.9), [0.34, 0.24, 0.16 + L], { color: p.color });
    const tip = p.on(0, -0.18, 1);
    s.ball([0, tip[1] + 0.12, tip[2] + L * 0.72], [0.12, 0.09, 0.1], { color: p.accent, ink: 0.5 });
  },
});

/** Options: `length`, `thick`, `wag` (0 is still), `color`, `accent` (tip). Put it `on: 'body'`. */
definePart('tail', {
  sculpt: (s, p) => {
    const L = pick(p.options.length, 0.4);
    const T = pick(p.options.thick, 0.035);
    const root = p.on(Math.PI, 0.1, -0.025);
    const at = (t: number): Vec3 => [0, root[1] - 0.05 * Math.sin(t * 3) + L * 0.95 * t ** 2.2, root[2] - L * 0.75 * Math.sin(t * 1.7)];
    s.tube(curve(16, (t) => at(t * 0.82)), (t) => T * (0.8 + 0.6 * Math.sin(t * Math.PI * 0.8)), { color: p.color });
    s.tube(curve(6, (t) => at(lerp(0.76, 1, t))), (t) => T * 1.15 * (1 - t) ** 0.5 + 0.006, { color: p.accent });
  },
  pivot: (p) => p.on(Math.PI, 0.1),
  move: ({ frame }) => [0, 0.4 * Math.sin(frame * 0.32), 0],
});

/** Options: `span`, `color`, `accent`. They beat faster when the feet are off the ground. Put them `on: 'body'`. */
for (const [name, k] of [['wing left', 1], ['wing right', -1]] as const) {
  definePart(name, {
    sculpt: (s, p) => {
      const span = pick(p.options.span, 0.5);
      const root = p.on(Math.PI - k * 0.5, 0.74, -0.01);
      for (let i = 0; i < 4; i++) {
        const a = 0.75 - i * 0.42;
        const len = span * (1 - i * 0.16);
        s.tube(curve(8, (t) => [root[0] + k * Math.cos(a) * len * t, root[1] + Math.sin(a) * len * t - 0.04 * t * t, root[2] - 0.03 - 0.012 * i - 0.05 * t]), (t) => 0.028 + 0.05 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.1)), { color: i % 2 ? p.accent : p.color, ink: 0.8 }, { flat: 0.3, up: [0, 0, 1], sides: 12 });
      }
    },
    pivot: (p) => p.on(Math.PI - k * 0.5, 0.74),
    move: ({ frame, pose }) => {
      const air = pose.footL.planted || pose.footR.planted ? 0 : 1;
      return [0, k * (0.25 + (air ? 0.55 : 0.08) * Math.sin(frame * (air ? 1.1 : 0.12))), 0];
    },
  });
}

/** A backpack with a flap and a pocket. Put it `on: 'body'`. */
definePart('backpack', {
  sculpt: (s, p) => {
    const c = p.on(Math.PI, 0.56, 0.055);
    s.ball(c, [0.115, 0.15, 0.07], { color: p.color }, { square: 0.5, detail: 26 });
    s.ball([c[0], c[1] - 0.05, c[2] - 0.06], [0.075, 0.055, 0.03], { color: p.accent, ink: 0.7 }, { square: 0.45, detail: 18 });
    s.ball([c[0], c[1] + 0.09, c[2] - 0.018], [0.12, 0.055, 0.07], { color: p.accent, ink: 0.8 }, { square: 0.4, detail: 22 });
    for (const k of [-1, 1]) s.tube(curve(18, (t) => p.on(k * lerp(0.62, Math.PI - 0.6, t), 0.42 + 0.52 * Math.sin(Math.PI * lerp(0.08, 0.86, t)), 0.004)), 0.013, { color: p.accent, ink: 0.5 }, { sides: 8 });
  },
});

/** Options: `color` (stalk), `accent` (bulb). */
definePart('aerial', {
  sculpt: (s, p) => {
    const a = p.on(0, 1.55, 0.95);
    s.tube([a, [a[0], a[1] + 0.4, a[2]]], 0.035, { color: p.color });
    s.ball([a[0], a[1] + 0.5, a[2]], 0.12, { color: p.accent });
    for (const k of [-1, 1]) s.ball(p.on(k * Math.PI * 0.5, 0, 1.03), [0.09, 0.2, 0.2], { color: p.color }, { square: 0.3 });
  },
  move: ({ lag }) => [lag * 0.2, 0, 0],
});

/** Two springy feelers. Options: `color`, `accent` (tips). */
definePart('antennae', {
  sculpt: (s, p) => {
    for (const k of [-1, 1]) {
      s.tube(curve(10, (t): Vec3 => { const q = p.on(k * 0.5, 1.15, 1 + t * 0.6); return [q[0] + k * 0.16 * t * t, q[1], q[2]]; }), 0.045, { color: p.color });
      const tip = p.on(k * 0.5, 1.15, 1.66);
      s.ball([tip[0] + k * 0.17, tip[1], tip[2]], 0.13, { color: p.accent });
    }
  },
  move: ({ frame, lag }) => [lag * 0.9 + 0.05 * Math.sin(frame * 0.35), 0, 0.04 * Math.sin(frame * 0.27)],
});

/** Large dark almond eyes. */
defineEyes('almond', (b) => {
  const { ctx } = b;
  const shut = b.mode === 'happy' || b.mode === 'closed' ? 0.16 : b.mode === 'squint' || b.mode === 'angry' ? 0.55 : 1;
  ctx.translate(b.x, b.y);
  ctx.rotate(b.side * -0.32);
  ctx.fillStyle = b.ink;
  ctx.beginPath();
  ctx.ellipse(0, 0, b.R * 0.17 * b.w, b.R * 0.27 * shut, 0, 0, Math.PI * 2);
  ctx.fill();
  if (shut < 0.3) return;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const [x, y, r] of [[0.055, -0.1, 0.05], [-0.05, 0.09, 0.024]]) {
    ctx.beginPath();
    ctx.arc((x + b.gazeX * 0.05) * b.R * b.w, (y + b.gazeY * 0.06) * b.R * shut, r * b.R, 0, Math.PI * 2);
    ctx.fill();
  }
});

const GLOW = '#6cf5e0';
/** Glowing eyes on a dark screen. The screen is drawn once, behind both. */
defineEyes('led', (b) => {
  const { ctx } = b;
  const s = b.R * 0.13;
  const gap = Math.sin(0.33) * b.R * 2;
  if (b.side < 0 || b.w < 0.75) {
    ctx.fillStyle = '#10202c';
    ctx.beginPath();
    ctx.roundRect(b.x - (b.side < 0 ? b.R * 0.34 : gap * b.w + b.R * 0.3), b.y - b.R * 0.4, gap * Math.max(b.w, 0.8) + b.R * 0.68, b.R * 1.04, b.R * 0.16);
    if (b.side < 0) ctx.fill();
  }
  ctx.fillStyle = ctx.strokeStyle = b.mode === 'angry' ? '#ff6a5a' : GLOW;
  ctx.lineWidth = b.R * 0.075;
  const x = b.x + b.gazeX * s * 0.6;
  const y = b.y + b.gazeY * s * 0.5;
  if (b.mode === 'happy') {
    ctx.beginPath();
    ctx.moveTo(x - s * b.w, y + s * 0.5);
    ctx.lineTo(x, y - s * 0.6);
    ctx.lineTo(x + s * b.w, y + s * 0.5);
    ctx.stroke();
  } else {
    const h = b.mode === 'closed' || b.mode === 'squint' ? 0.3 : b.mode === 'wide' ? 1.5 : 1;
    ctx.fillRect(x - s * 0.8 * b.w, y - s * h, s * 1.6 * b.w, s * 2 * h);
  }
});
/** A sound wave that grows while talking. */
defineMouth('wave', (b) => {
  b.ctx.strokeStyle = GLOW;
  b.ctx.lineWidth = b.R * 0.05;
  b.ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const u = i / 24 - 0.5;
    b.ctx.lineTo(b.x + u * b.R * 0.6 * b.w, b.y - b.R * 0.05 + Math.sin(u * 30) * b.R * (0.015 + 0.13 * b.open) * Math.cos(u * Math.PI));
  }
  b.ctx.stroke();
});
