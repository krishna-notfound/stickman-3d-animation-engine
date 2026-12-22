/**
 * Nothing here is built in: a one-eyed creature with feelers and a tail, and a boxy robot with
 * a screen for a face. New parts, faces, a walk and an action, all defined in this file.
 * The two leads are the same in 2D and 3D, because `sculpt` and `paint` work in both.
 */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import {
  actor, character, curve, defineAction, defineEyes, defineExpression, defineHat, defineMouth, defineOutfit, definePart, defineWalk,
  FACE, Figure, FigureSettings, type FigureStyle,
} from '../engine';
import { Stage, usePlay } from '../demo/Stage';

// ---------------------------------------------------------------- parts

definePart('feelers', {
  sculpt: (s, p) => {
    for (const side of [-1, 1]) {
      s.tube(curve(10, (t) => { const q = p.on(side * 0.5, 1.15, 1 + t * 0.62); return [q[0] + side * 0.16 * t * t, q[1], q[2]]; }), 0.05, { color: p.color });
      const tip = p.on(side * 0.5, 1.15, 1.68);
      s.ball([tip[0] + side * 0.17, tip[1], tip[2]], 0.15, { color: p.accent });
    }
  },
  // Springy: they lag behind the head, and bob a little.
  move: ({ frame, lag }) => [lag * 0.9 + 0.05 * Math.sin(frame * 0.35), 0, 0.04 * Math.sin(frame * 0.27)],
});

definePart('whip tail', {
  sculpt: (s, p) => {
    const root = p.on(Math.PI, 0.12, -0.02);
    s.tube(curve(16, (t) => [0.1 * Math.sin(t * 5), root[1] - 0.05 + 0.34 * t * t, root[2] - 0.34 * Math.sin(t * 2)]), (t) => 0.045 - 0.022 * t, { color: p.color });
    s.ball([0.1 * Math.sin(5), root[1] + 0.3, root[2] - 0.32], [0.055, 0.07, 0.055], { color: p.accent });
  },
  pivot: (p) => p.on(Math.PI, 0.12),
  move: ({ frame }) => [0, 0.45 * Math.sin(frame * 0.3), 0],
});

defineHat('propeller', {
  line: 0.75,
  sculpt: (s, p) => {
    s.lathe([[0.01, 1.2], [0.42, 1.12], [0.62, 0.9], [0.66, 0.76], [0.5, 0.74]], { color: p.color });
    s.tube([[0, 1.15, 0], [0, 1.42, 0]], 0.05, { color: '#4a4f63' });
    for (const side of [-1, 1]) s.ball([side * 0.36, 1.42, 0], [0.36, 0.035, 0.12], { color: p.accent });
  },
  move: ({ frame }) => [0, frame * 0.9, 0],
});

defineOutfit('pilot suit', {
  // One painting for both styles: angle around the body from the front, and height from waist to neck.
  paint: (c) => {
    c.band(0, 0.16, c.accent);
    c.line([[-Math.PI, 0.16], [Math.PI, 0.16]]);
    c.patch([[-0.55, 0.42], [0.55, 0.42], [0.55, 0.76], [-0.55, 0.76]], '#28304a');
    for (const [i, color] of ['#ff5d5d', '#ffd23f', '#5dff9b'].entries()) c.dot(-0.3 + i * 0.3, 0.64, 0.016, color);
    c.line([[-0.34, 0.51], [0.34, 0.51]], '#8fd4ff', 1.2);
  },
  sculpt: (s, p) => {
    s.tube(curve(40, (t) => p.on(t * Math.PI * 2, 0.9, 0.005)), 0.028, { color: p.accent });
  },
});

// ---------------------------------------------------------------- faces

defineEyes('cyclops', (b) => {
  if (b.side < 0) return; // drawn once, in the middle
  const x = b.x - b.R * 0.324 * b.w;
  const angry = b.mode === 'angry' ? 0.12 : 0;
  b.ctx.beginPath();
  const shut = b.mode === 'happy' || b.mode === 'closed'; // also during a blink
  if (shut) {
    b.ctx.arc(x, b.y + b.R * 0.12, b.R * 0.3 * b.w, Math.PI * 1.1, Math.PI * 1.9);
  } else {
    b.ctx.ellipse(x, b.y, b.R * 0.36 * b.w, b.R * (b.mode === 'wide' ? 0.42 : 0.33 - angry), 0, 0, Math.PI * 2);
    b.ctx.fillStyle = '#ffffff';
    b.ctx.fill();
  }
  b.ctx.lineWidth = b.line * 0.8;
  b.ctx.strokeStyle = b.ink;
  b.ctx.stroke();
  if (shut) return;
  const px = x + b.gazeX * b.R * 0.15;
  const py = b.y + b.gazeY * b.R * 0.13;
  for (const [r, color] of [[0.19, '#7a3fd0'], [0.1, b.ink]] as const) {
    b.ctx.beginPath();
    b.ctx.arc(px, py, b.R * r, 0, Math.PI * 2);
    b.ctx.fillStyle = color;
    b.ctx.fill();
  }
  b.ctx.beginPath();
  b.ctx.arc(px + b.R * 0.07, py - b.R * 0.08, b.R * 0.045, 0, Math.PI * 2);
  b.ctx.fillStyle = '#ffffff';
  b.ctx.fill();
});

const SCREEN = '#10202c';
const GLOW = '#6cf5e0';
defineEyes('screen', (b) => {
  const s = b.R * 0.13;
  if (b.side < 0) {
    // The screen goes down first, behind both eyes and the mouth.
    b.ctx.fillStyle = SCREEN;
    b.ctx.beginPath();
    b.ctx.roundRect(b.x - b.R * 0.36, b.y - b.R * 0.42, b.R * 1.37, b.R * 1.08, b.R * 0.16);
    b.ctx.fill();
  }
  b.ctx.fillStyle = b.ctx.strokeStyle = b.mode === 'angry' ? '#ff6a5a' : GLOW;
  b.ctx.lineWidth = b.R * 0.08;
  b.ctx.beginPath();
  const x = b.x + b.gazeX * s * 0.6;
  if (b.mode === 'happy') { b.ctx.moveTo(x - s, b.y + s * 0.5); b.ctx.lineTo(x, b.y - s * 0.6); b.ctx.lineTo(x + s, b.y + s * 0.5); b.ctx.stroke(); }
  else if (b.mode === 'closed' || b.mode === 'squint') b.ctx.fillRect(x - s, b.y - s * 0.25, s * 2, s * 0.5);
  else b.ctx.fillRect(x - s * 0.8, b.y - s * (b.mode === 'wide' ? 1.5 : 1), s * 1.6, s * (b.mode === 'wide' ? 3 : 2));
});
defineMouth('signal', (b) => {
  b.ctx.strokeStyle = GLOW;
  b.ctx.lineWidth = b.R * 0.05;
  b.ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const u = i / 24 - 0.5;
    b.ctx.lineTo(b.x + u * b.R * 0.62, b.y - b.R * 0.05 + Math.sin(u * 30) * b.R * (0.015 + 0.13 * b.open) * Math.cos(u * Math.PI));
  }
  b.ctx.stroke();
});
defineExpression('scheming', { eyes: 'angry', mouth: 'smile', brow: 0.3, tilt: 0.7 });

// ---------------------------------------------------------------- movement

defineWalk('waddle', { step: 0.3, frames: 9, lift: 0.09, arms: 0.5, width: 0.1, sway: 0.16, bounce: 0.02 });
defineWalk('stomp', { step: 0.42, frames: 13, lift: 0.17, lean: 0, arms: 0.8, width: 0.1, nod: 0.08 });

defineAction<{ height?: number }>('levitate', (a, t, { height = 0.35 }) => {
  a.pulse('lift', t, height, 18, 30, 14).pulse('headPitch', t, -0.2, 14, 34, 12);
  a.hand('L', t, { right: -0.4, up: 0.34, forward: 0.12 }, { frames: 16, until: t + 48 });
  a.hand('R', t, { right: 0.4, up: 0.34, forward: 0.12 }, { frames: 16, until: t + 48 });
  for (let i = 0; i < 4; i++) a.pulse('sway', t + 14 + i * 9, i % 2 ? 0.07 : -0.07, 4, 0, 5);
  return t + 62;
});

// ---------------------------------------------------------------- characters

export const ZIBBO = character({
  build: { hip: 0.42, leg: 0.225, torso: 0.4, waist: 0.19, chest: 0.09, depth: 0.13, shoulder: 0.32, arm: 0.26, head: 0.27, headWide: 1.18, headTall: 0.92 },
  skin: '#9be27a',
  hair: { style: 'none', color: '#000000' },
  outfit: { style: 'pilot suit', color: '#8a5cf0', accent: '#ffd23f' },
  parts: [
    { style: 'feelers', color: '#7cc65c', accent: '#ff7ac0' },
    { style: 'whip tail', on: 'body', color: '#9be27a', accent: '#ff7ac0' },
  ],
  face: { eyes: 'cyclops', brows: false, eyesUp: 0.08 },
  art: { arms: '#9be27a', legs: '#9be27a', feet: '#ffd23f', hands: '#9be27a', footSize: 1.6, limb: 1.25, inkColor: '#2a1b46' },
});

export const BOLT = character({
  build: { hip: 0.62, leg: 0.32, torso: 0.48, waist: 0.17, chest: 0.19, depth: 0.12, shoulder: 0.4, arm: 0.28, head: 0.25, headSquare: 0.75, headWide: 1.12, headTall: 0.9, bodySquare: 0.75 },
  skin: '#cfd6e4',
  hair: { style: 'none', color: '#000000' },
  hat: { style: 'propeller', color: '#e4573f', accent: '#ffd23f' },
  outfit: { style: 'plain', color: '#e8843c' },
  face: { eyes: 'screen', mouth: 'signal', brows: false },
  art: { arms: '#8b93a8', legs: '#8b93a8', hands: '#e8843c', feet: '#e8843c', handSize: 1.5, footSize: 1.5, limb: 1.1 },
});

export const Invented: React.FC<{ style?: FigureStyle }> = ({ style = '3d' }) => {
  const f = useCurrentFrame();
  const { zibbo, bolt } = usePlay(() => {
    const zibbo = actor({ look: ZIBBO, at: [-1.4, 0], facing: FACE.right, seed: 1 });
    const bolt = actor({ look: BOLT, at: [1.35, -0.1], facing: FACE.left, seed: 4 });
    const a = zibbo.walkTo([-0.58, 0], 0, { style: 'waddle' });
    const b = bolt.walkTo([0.62, 0], 0, { style: 'stomp' });
    zibbo.turnTo(0.5, a + 1);
    bolt.turnTo(-0.5, b + 1);
    bolt.talk(b + 8, b + 34).point(zibbo, b + 8, 18);
    zibbo.lookAt(bolt, b + 6).face('scheming', b + 30);
    zibbo.act('levitate', b + 34);
    bolt.lookAt(zibbo, b + 40).startle(b + 44).face('happy', b + 74).clap(b + 74, 4);
    zibbo.face('happy', b + 84);
    return { zibbo, bolt };
  });
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, 1.15, 5.2], look: [0, 0.78, 0] }, { f: 60, pos: [0.2, 1.15, 4.3], look: [0, 0.8, 0] }]} wall="#3d3570" floor="#6a5aa8">
        <Figure actor={zibbo} frame={f} />
        <Figure actor={bolt} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Invented', width: 1280, height: 960, frames: 150, component: Invented };
