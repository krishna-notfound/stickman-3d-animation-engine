/**
 * The solid torso: the same bean as the 2D style, with clothes painted all the way round
 * and collars, pockets, belts and buttons raised from it.
 */
import * as THREE from 'three';
import type { Build } from '../actor.ts';
import { INK, type Art, type Look } from '../draw.ts';
import { add, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import { clothPainters, coverOf } from '../wear.ts';
import { custom, type ClothBrush } from '../custom.ts';
import { bean, type Bean } from '../shape.ts';
import { curve, LINE_PAINT, Sculpt, smooth, tone } from './sculpt.ts';

const spot = (B: Bean, az: number, h: number, off = 0): Vec3 => B.spot(az, h, off);

export function buildTorso(b: Build): THREE.BufferGeometry {
  const B = bean(b);
  const n = 56;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  B.outline.forEach(([k0, k1, y], j) => {
    const w = k0 * B.wide[0] + k1 * B.wide[1] + B.bulge(y);
    const ahead = B.ahead(y);
    const d = k0 * B.deep[0] + k1 * B.deep[1] + ahead;
    for (let i = 0; i <= n; i++) {
      const az = (i / n) * Math.PI * 2 - Math.PI;
      const k = B.side(az);
      pos.push(Math.sin(az) * w * k, y, Math.cos(az) * d * k + ahead);
      uv.push(i / n, (y - B.y0) / (B.y1 - B.y0));
    }
    if (!j) return;
    for (let i = 0; i < n; i++) {
      const a = (j - 1) * (n + 1) + i;
      const c = j * (n + 1) + i;
      idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
  });
  const base = pos.length / 3;
  pos.push(0, B.y0, 0);
  uv.push(0.5, 0);
  for (let i = 0; i < n; i++) idx.push(base, i + 1, i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const N = g.getAttribute('normal') as THREE.BufferAttribute;
  // Close the seam at the back.
  for (let j = 0; j < B.outline.length; j++) {
    const p = j * (n + 1);
    const q = p + n;
    const m = norm([N.getX(p) + N.getX(q), N.getY(p) + N.getY(q), N.getZ(p) + N.getZ(q)]);
    N.setXYZ(p, ...m);
    N.setXYZ(q, ...m);
  }
  g.setAttribute('ink', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
  g.computeBoundingSphere();
  return g;
}

/** Clothes as one picture that wraps round the body: left edge and right edge meet at the back. */
/** With `only`, one piece of clothing by itself: whatever it leaves open stays transparent. */
export function paintOutfit(ctx: CanvasRenderingContext2D, look: Look, b: Build, art: Art = {}, only?: string): void {
  const INK = art.inkColor ?? '#20161a';
  const shading = art.shading ?? 1;
  const mine = custom('outfit', look.outfit.style);
  // A custom outfit can start from a built-in one.
  const O = mine ? { ...look.outfit, style: mine.base ?? 'none' } : look.outfit;
  const base = O.color;
  const accent = O.accent ?? tone(base, -0.4);
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const B = bean(b);
  const around = Math.PI * (B.wide[0] * 0.8 + B.deep[0] * 0.8);
  const mx = W / around;
  const my = H / (B.y1 - B.y0);
  const X = (az: number) => (az / (Math.PI * 2) + 0.5) * W;
  const Y = (h: number) => H * (1 - h);
  const line = Math.max(1e-6, 0.0095 * (art.ink ?? 1));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = base;
  if (only) ctx.clearRect(0, 0, W, H);
  else ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const poly = (pts: [number, number][], fill?: string, stroke = true, w = 1, color = INK) => {
    ctx.beginPath();
    pts.forEach(([az, h], i) => (i ? ctx.lineTo(X(az), Y(h)) : ctx.moveTo(X(az), Y(h))));
    ctx.closePath();
    if (fill) ctx.fillStyle = fill, ctx.fill();
    if (stroke) ctx.strokeStyle = color, ctx.lineWidth = line * w * mx, ctx.stroke();
  };
  const seam = (az0: number, h0: number, az1: number, h1: number, w = 1, color = INK) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = line * w * mx;
    ctx.beginPath();
    ctx.moveTo(X(az0), Y(h0));
    ctx.lineTo(X(az1), Y(h1));
    ctx.stroke();
  };
  const band = (h0: number, h1: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, Y(h1), W, Y(h0) - Y(h1));
  };
  const stitch = (h: number, color = 'rgba(20,10,30,0.35)') => {
    ctx.setLineDash([0.012 * mx, 0.009 * mx]);
    seam(-Math.PI, h, Math.PI, h, 0.45, color);
    ctx.setLineDash([]);
  };
  const cloth: ClothBrush = {
    color: base, accent, options: look.outfit,
    band,
    patch: (pts, color, w = 0.8) => { poly(pts, color, w > 0, w); },
    line: (pts, color = INK, w = 0.8) => { for (let i = 1; i < pts.length; i++) seam(...pts[i - 1], ...pts[i], w, color); },
    dot: (az, h, r, color, w = 0) => {
      ctx.beginPath();
      ctx.ellipse(X(az), Y(h), r * mx, r * my, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (w > 0) ctx.strokeStyle = INK, ctx.lineWidth = line * w * mx, ctx.stroke();
    },
    art: (az, h, size, draw) => {
      // Near the back seam, draw it on both edges.
      for (const turn of [0, Math.PI * 2, -Math.PI * 2]) {
        ctx.save();
        ctx.translate(X(az + turn), Y(h));
        ctx.scale(size * mx, size * my);
        draw(ctx);
        ctx.restore();
      }
    },
  };
  const front = (w: number, h0: number, h1: number): [number, number][] => [[-w, h0], [w, h0], [w, h1], [-w, h1]];

  if (only) {
    for (const p of clothPainters(look)) if (p.name === only) p.paint({ ...cloth, ...p.info });
    return;
  }
  if (O.style === 'stripes') for (const h of [0.2, 0.4, 0.6, 0.8]) band(h - 0.045, h + 0.045, accent);
  if (O.style === 'vest') {
    for (const h of [0.34, 0.6]) band(h - 0.045, h + 0.045, accent);
    poly([[-0.62, 1.05], [0, 0.72], [0.62, 1.05]], '#fdf6ea');
    seam(0, 0.72, 0, 0);
    poly([[0, 0.02], [-0.18, -0.1], [0.18, -0.1]], '#fdf6ea');
  }
  if (O.style === 'plain') stitch(0.07);
  if (O.style === 'hoodie') {
    band(0, 0.1, tone(base, -0.14));
    seam(-Math.PI, 0.1, Math.PI, 0.1, 0.7);
  }
  if (O.style === 'polo') {
    poly([[-0.14, 1.05], [-0.14, 0.7], [0.14, 0.7], [0.14, 1.05]], tone(base, -0.08), true, 0.7);
    stitch(0.07);
  }
  if (O.style === 'shirt') {
    poly([[-0.5, 1.05], [0, 0.8], [0.5, 1.05]], '#ffffff', true, 0.8);
    seam(0, 0.8, 0, 0);
    seam(0.16, 0.86, 0.16, 0, 0.45, 'rgba(20,10,30,0.4)');
    stitch(0.06);
  }
  if (O.style === 'kurta') {
    poly([[-0.42, 1.05], [0, 0.82], [0.42, 1.05]], '#ffffff', true, 0.8);
    poly([[-0.14, 0.86], [-0.14, 0.48], [0, 0.43], [0.14, 0.48], [0.14, 0.86]], tone(base, 0.25), true, 0.6, accent);
    seam(0, 0.82, 0, 0.5, 0.8);
    band(0.0, 0.07, accent);
    seam(-Math.PI, 0.09, Math.PI, 0.09, 0.5, accent);
    for (const k of [-1, 1]) seam(k * 1.57, 0.2, k * 1.57, 0, 0.8);
  }
  if (O.style === 'suit') {
    poly([[-0.62, 1.05], [0, 0.5], [0.62, 1.05]], '#ffffff', true, 0.8);
    seam(0, 0.5, 0, 0);
    for (const k of [-1, 1]) seam(k * 0.55, 0.3, k * 1.0, 0.3, 1.1);
    seam(Math.PI * 0.999, 0.3, Math.PI * 0.999, 0);
  }
  if (O.style === 'labcoat' || O.style === 'jacket') {
    poly(front(0.32, -0.1, 1.1), accent);
    for (const h of [0.72, 0.52, 0.32]) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(X(0), Y(h), 0.008 * mx, 0.008 * my, 0, 0, 7);
      ctx.fill();
    }
    if (O.style === 'jacket') {
      band(0, 0.09, tone(base, -0.25));
      poly(front(0.32, -0.1, 1.1), undefined);
      ctx.fillStyle = accent;
      ctx.fillRect(X(-0.31), Y(0.095), X(0.31) - X(-0.31), H);
      seam(-Math.PI, 0.09, -0.32, 0.09, 0.8);
      seam(0.32, 0.09, Math.PI, 0.09, 0.8);
      for (const k of [-1, 1]) seam(k * 0.75, 0.2, k * 1.0, 0.36, 1.1);
    } else {
      for (const k of [-1, 1]) poly([[k * 0.55, 0.12], [k * 1.15, 0.12], [k * 1.15, 0.34], [k * 0.55, 0.34]], tone(base, -0.03), true, 0.7);
      seam(Math.PI * 0.999, 0.32, Math.PI * 0.999, 0);
    }
  }
  if (O.style === 'uniform') {
    seam(0, 0.86, 0, 0.27, 0.8);
    poly([[-0.4, 1.05], [0, 0.84], [0.4, 1.05]], tone(base, -0.45), true, 0.7);
    band(0, 0.22, tone(base, -0.3));
  }
  if (O.style === 'overalls') {
    band(0.36, 1, accent);
    seam(-Math.PI, 0.36, Math.PI, 0.36);
    stitch(0.32, 'rgba(255,255,255,0.4)');
    seam(0, 0.2, 0, 0, 0.8);
    for (const k of [-1, 1]) seam(k * 0.7, 0.33, k * 1.15, 0.2, 0.8);
  }
  if (O.style === 'apron') {
    for (const k of [-1, 1]) seam(k * 1.05, 0.4, k * Math.PI, 0.4, 2.2, tone(accent, -0.18));
  }
  if (O.style === 'sash') {
    band(0, 0.06, accent);
    seam(-Math.PI, 0.07, Math.PI, 0.07, 0.7);
    seam(0, 1, 0, 0.06, 0.6, 'rgba(20,10,30,0.4)');
  }
  if (O.style === 'armor') for (let i = 0; i < 5; i++) band(0.04 + i * 0.2, 0.12 + i * 0.2, tone(base, -0.35));
  if (O.pants && O.style !== 'overalls') {
    band(0, 0.17, O.pants);
    seam(-Math.PI, 0.17, Math.PI, 0.17);
  }
  if (mine?.paint) mine.paint(cloth);
  for (const p of clothPainters(look)) p.paint({ ...cloth, ...p.info });
  // Shade under the head, and a little toward the bottom.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(20,8,34,0.5)');
  g.addColorStop(0.12, 'rgba(20,8,34,0.3)');
  g.addColorStop(0.3, 'rgba(20,8,34,0)');
  g.addColorStop(0.8, 'rgba(20,8,34,0)');
  g.addColorStop(1, 'rgba(20,8,34,0.16)');
  ctx.globalAlpha = Math.min(1, shading);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

/** Raised details of the outfit. Null for the simplest clothes. */
export function buildOutfit(look: Look, b: Build, art: Art = {}): THREE.BufferGeometry | null {
  const mine = custom('outfit', look.outfit.style);
  // A custom outfit can start from a built-in one.
  const O = mine ? { ...look.outfit, style: mine.base ?? 'none' } : look.outfit;
  const base = O.color;
  const accent = O.accent ?? tone(base, -0.4);
  const B = bean(b);
  const s = new Sculpt(1, undefined, art);
  // Under a jacket, only details in its open front still show.
  const open = coverOf(look);
  if (open !== undefined) s.keep = ([x, , z]) => Math.abs(Math.atan2(x, z)) < open;
  const P = (az: number, h: number, off = 0) => spot(B, az, h, off);
  /** A patch of cloth lying on the body. */
  const patch = (corner: (u: number, v: number) => [number, number], color: string, t = 0.009, ink = 0.55, nu = 14, nv = 10, below = 0) => {
    const edge = (u: number, v: number) => Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 9);
    s.slab((u, v) => P(...corner(u, v), t * (0.45 + 0.55 * Math.sqrt(edge(u, v)))), (u, v) => P(...corner(u, v), -0.006), { color, ink }, nu, nv);
    // Ink around the patch, on the cloth below it.
    const grow = (off: number) => (u: number, v: number): Vec3 => {
      const e = 0.02;
      const at = (a: number, c: number) => P(...corner(a, c), off);
      const p = at(u, v);
      const du = norm(sub(at(Math.min(1, u + e), v), at(Math.max(0, u - e), v)));
      const dv = norm(sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e))));
      const w = 0.0155 * ink * s.inkScale;
      return add(p, add(mul(du, u === 0 ? -w : u === 1 ? w : 0), mul(dv, v === 0 ? -w : v === 1 ? w : 0)));
    };
    s.slab(grow(below + 0.0025), grow(-0.006), LINE_PAINT, nu, nv);
  };
  const box = (az0: number, az1: number, h0: number, h1: number, color: string, t?: number, ink?: number, below = 0) => patch((u, v) => [lerp(az0, az1, u), lerp(h0, h1, v)], color, t, ink, 14, 10, below);
  const button = (az: number, h: number, r: number, color: string, ink = 0.3) => {
    const p = P(az, h, 0.004);
    s.ball(p, [r, r, r * 0.6], { color, ink }, { yaw: az, detail: 12 });
    s.ball(P(az, h, 0), [r + 0.0045, r + 0.0045, 0.003], LINE_PAINT, { yaw: az, detail: 12 });
  };
  const ring = (h: number, r: number, color: string, o: { flat?: number; ink?: number; off?: number } = {}) =>
    s.tube(curve(55, (t) => P((t * Math.PI * 2 * 55) / 56, h, o.off ?? 0)), r, { color, ink: o.ink ?? 0.6 }, { loop: true, sides: 10, flat: o.flat ?? 1 });
  /** Two collar points that open at the front. */
  const collar = (color: string, reach: number, drop: number, t = 0.012) => {
    for (const k of [-1, 1]) patch((u, v) => {
      const az = k * lerp(0.1, reach, u);
      return [az, lerp(0.955, 0.955 - drop * (1 - 0.75 * u) - 0.02, v)];
    }, color, t, 0.55, 12, 6);
  };
  const lapels = (color: string, edge: number, low: number) => {
    for (const k of [-1, 1]) patch((u, v) => {
      const h = lerp(0.96, low, v);
      const inner = edge * (1 - v * (low < 0.6 ? 0.96 : 0.0));
      const outer = inner + 0.52 * Math.sin(Math.PI * Math.min(1, 0.32 + v * 0.68)) * (v > 0.36 && v < 0.44 ? 0.82 : 1);
      return [k * lerp(inner, outer, u), h];
    }, color, 0.01, 0.55, 8, 16);
  };

  if (O.style === 'hoodie') {
    // The hood lies in a roll behind the neck.
    s.tube(curve(22, (t) => { const az = lerp(0.62, Math.PI * 2 - 0.62, t); const k = Math.sin(Math.PI * t); return add(P(az, 0.9 - 0.03 * k, 0.012 + 0.02 * k), [0, 0, 0]); }), (t) => 0.02 + 0.034 * Math.sin(Math.PI * t), { color: tone(base, -0.06), ink: 0.8 }, { sides: 12 });
    patch((u, v) => { const w = lerp(0.95, 0.62, smooth(v, 0.35, 1)); return [lerp(-w, w, u), lerp(0.16, 0.46, v)]; }, tone(base, -0.1), 0.012, 0.6);
    for (const k of [-1, 1]) {
      s.tube(curve(8, (t) => P(k * lerp(0.26, 0.3, t), lerp(0.93, k < 0 ? 0.68 : 0.72, t), 0.01)), 0.0065, { color: accent, ink: 0.4 }, { sides: 8 });
      button(k * 0.3, k < 0 ? 0.665 : 0.705, 0.011, accent, 0.4);
    }
  }
  if (O.style === 'polo') {
    collar(accent, 0.95, 0.12);
    button(0, 0.8, 0.01, '#ffffff');
    button(0, 0.73, 0.01, '#ffffff');
  }
  if (O.style === 'shirt') {
    collar(tone(base, 0.18), 0.9, 0.14);
    for (const h of [0.7, 0.54, 0.38, 0.22]) button(0.08, h, 0.0115, accent);
    box(0.42, 0.9, 0.52, 0.7, tone(base, -0.06), 0.008, 0.4);
  }
  if (O.style === 'kurta') {
    for (const h of [0.75, 0.66, 0.57]) button(0, h, 0.0115, accent);
    ring(0.9, 0.012, tone(base, 0.2), { ink: 0.5 });
  }
  if (O.style === 'suit') {
    s.tube(curve(12, (t) => P(0, lerp(0.86, 0.54, t), 0.007)), (t) => 0.013 + 0.012 * t, { color: accent, ink: 0.4 }, { sides: 10, flat: 0.4, up: [0, 0, 1] });
    s.ball(P(0, 0.88, 0.008), [0.017, 0.014, 0.012], { color: tone(accent, -0.12), ink: 0.4 }, { detail: 12 });
    lapels(tone(base, 0.1), 0.6, 0.5);
    for (const h of [0.42, 0.28]) button(0.1, h, 0.0145, INK);
    box(-0.98, -0.6, 0.63, 0.69, accent, 0.012, 0.4);
  }
  if (O.style === 'jacket' || O.style === 'labcoat') {
    lapels(tone(base, O.style === 'jacket' ? 0.16 : -0.06), 0.34, 0.62);
    // The two open edges of the coat stand proud of the shirt.
    for (const k of [-1, 1]) s.tube(curve(16, (t) => P(k * 0.35, lerp(0.02, 0.66, t), 0.003)), 0.011, { color: base, ink: 0.6 }, { sides: 8 });
    if (O.style === 'labcoat') {
      box(0.6, 1.08, 0.46, 0.6, tone(base, -0.04), 0.009, 0.45);
      s.tube(curve(4, (t) => P(0.78, lerp(0.55, 0.65, t), 0.013)), 0.007, { color: accent, ink: 0.4 }, { sides: 8 });
    }
  }
  if (O.style === 'uniform') {
    ring(0.245, 0.02, INK, { ink: 0.35, off: -0.004 });
    s.ball(P(0, 0.245, 0.016), [0.032, 0.026, 0.01], { color: accent, ink: 0.4 }, { square: 0.5, detail: 16 });
    for (const h of [0.74, 0.6, 0.46]) button(0.07, h, 0.0105, accent);
    collar(tone(base, -0.18), 0.85, 0.12);
    for (const k of [-1, 1]) {
      box(Math.min(k * 0.45, k * 0.98), Math.max(k * 0.45, k * 0.98), 0.5, 0.66, tone(base, -0.08), 0.008, 0.4);
      box(Math.min(k * 0.42, k * 1.01), Math.max(k * 0.42, k * 1.01), 0.64, 0.69, tone(base, -0.16), 0.013, 0.4);
    }
    const c = P(0.72, 0.77, 0.008);
    s.ball(c, [0.024, 0.027, 0.009], { color: accent, ink: 0.4 }, { yaw: 0.72, square: 0.1, detail: 14 });
  }
  if (O.style === 'overalls') {
    patch((u, v) => { const w = lerp(0.78, 0.6, v); return [lerp(-w, w, u), lerp(0.33, 0.72, v)]; }, base, 0.011, 0.65);
    patch((u, v) => { const w = 0.36; return [lerp(-w, w, u), lerp(0.42, 0.6, v)]; }, tone(base, -0.12), 0.019, 0.4, 14, 10, 0.011);
    for (const k of [-1, 1]) {
      s.tube(curve(22, (t) => {
        // Over the shoulder, from the bib to the back of the waist.
        const h = t < 0.5 ? lerp(0.7, 0.97, t * 2) : lerp(0.97, 0.36, t * 2 - 1);
        const az = t < 0.5 ? lerp(0.52, 1.2, smooth(t, 0, 0.5)) : lerp(1.2, Math.PI - 0.4, smooth(t, 0.5, 0.75));
        return P(k * az, h, 0.004);
      }), 0.016, { color: base, ink: 0.5 }, { sides: 8 });
      button(k * 0.52, 0.69, 0.0165, '#f2c33d', 0.4);
    }
  }
  if (O.style === 'apron') {
    patch((u, v) => { const w = lerp(1.05, 0.8, smooth(v, 0.5, 1)); return [lerp(-w, w, u), lerp(0.0, 0.72, v)]; }, accent, 0.012, 0.7, 20, 14);
    box(-0.45, 0.45, 0.2, 0.4, tone(accent, -0.07), 0.02, 0.45, 0.012);
    for (const k of [-1, 1]) s.tube(curve(8, (t) => P(k * lerp(0.72, 1.0, t), lerp(0.7, 0.96, t), 0.004)), 0.0095, { color: tone(accent, -0.1), ink: 0.5 }, { sides: 8 });
  }
  if (O.style === 'sash') {
    // One ribbon round the body, from the shoulder down to the hip.
    const m = 72;
    const row = (off: number, edge: number) => Array.from({ length: m }, (_, i): Vec3 => {
      const az = (i / m) * Math.PI * 2;
      const h = 0.5 - 0.34 * Math.sin(az) + edge;
      return P(az, h, off);
    });
    const rows = [row(0.0, -0.085), row(0.012, -0.08), row(0.014, 0), row(0.012, 0.08), row(0.0, 0.085), row(-0.01, 0)];
    s.rings(rows, { color: accent, ink: 0.6 }, true);
    const c = P(0.35, 0.39, 0.016);
    s.ball(c, [0.034, 0.036, 0.012], { color: tone(accent, 0.35), ink: 0.5 }, { yaw: 0.35, detail: 16 });
    s.ball(add(c, mul(norm([c[0], 0, c[2]]), 0.012)), [0.015, 0.016, 0.007], { color: '#c93a4d', ink: 0.2 }, { yaw: 0.35, detail: 12 });
  }
  if (O.style === 'vest') {
    for (const k of [-1, 1]) s.tube(curve(10, (t) => P(k * lerp(0.6, 0.03, t), lerp(0.97, 0.72, t), 0.002)), 0.009, { color: tone(base, -0.2), ink: 0.5 }, { sides: 8 });
    for (const h of [0.6, 0.44, 0.28]) button(0.09, h, 0.012, '#f2c33d');
  }
  if (O.style === 'armor') {
    for (let i = 0; i < 4; i++) {
      const h = 0.13 + i * 0.2;
      const row = (off: number, e: number) => Array.from({ length: 56 }, (_, j): Vec3 => P((j / 56) * Math.PI * 2, h + e, off));
      s.rings([row(-0.004, -0.085), row(0.012, -0.08), row(0.017, 0), row(0.012, 0.08), row(-0.004, 0.085)], { color: tone(base, i % 2 ? 0.1 : 0), ink: 0.6 }, true);
      for (let j = 0; j < 14; j++) {
        const az = (j / 14) * Math.PI * 2;
        s.ball(P(az, h, 0.018), [0.011, 0.011, 0.007], { color: accent, ink: 0.25 }, { yaw: az, detail: 8 });
      }
    }
    for (const k of [-1, 1]) for (let i = 0; i < 2; i++) {
      const c = P((k * Math.PI) / 2, 0.86 - i * 0.09, 0.012 + i * 0.012);
      s.ball(c, [0.045, 0.032, 0.075], { color: tone(base, i ? 0.05 : 0.18), ink: 0.7 }, { roll: -k * 0.5, square: 0.25, detail: 18 });
    }
  }
  if (O.style === 'stripes' || O.style === 'plain') ring(0.925, 0.011, tone(base, -0.14), { ink: 0.5 });
  return s.empty ? null : s.build();
}
