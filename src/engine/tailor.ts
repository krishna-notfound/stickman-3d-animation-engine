/**
 * The tailor: simple tools for making clothes and accessories. One description is used three times:
 * to paint the cloth, to build raised and loose pieces, and to colour sleeves, trousers, shoes and gloves.
 * Tools that do not apply at that moment do nothing, so a wearable never needs to know which style it is in.
 *
 * Angles go round the figure from the front (0) to the back (3.14), positive to the wearer's left.
 * Body heights run from waist (0) to neck (1), and below 0 for skirts. Head heights are elevations: 0 ears, 1.57 top.
 */
import type { ClothBrush, PartInfo } from './custom.ts';
import type { Art, LimbCloth, Look } from './draw.ts';
import { add, lerp, mul, norm, sub, type Vec3 } from './math.ts';
import { curve, LINE_PAINT, smooth, tone, type Paint, type Sculpt } from './solid/sculpt.ts';

type Info = Pick<PartInfo, 'color' | 'accent' | 'options'> & { on?: PartInfo['on'] };
interface Work { cloth?: ClothBrush; solid?: Sculpt; art?: Art; info?: Info; look: Look; layer: number; /** What the piece is worn on. */ place?: 'head' | 'body' | 'hand' | 'foot'; cover?: (open: number) => void }
export type Logo = 'star' | 'heart' | 'bolt' | 'cross' | 'circle' | 'diamond' | 'skull' | 'flower' | 'paw' | 'om' | ((ctx: CanvasRenderingContext2D) => void);

const LOGOS: Record<string, (c: CanvasRenderingContext2D) => void> = {
  star: (c) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2; const r = i % 2 ? 0.21 : 0.5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); },
  heart: (c) => { c.beginPath(); c.moveTo(0, 0.45); c.bezierCurveTo(-0.8, -0.1, -0.35, -0.65, 0, -0.2); c.bezierCurveTo(0.35, -0.65, 0.8, -0.1, 0, 0.45); c.fill(); },
  bolt: (c) => { c.beginPath(); for (const [x, y] of [[0.12, -0.5], [-0.3, 0.08], [-0.02, 0.08], [-0.14, 0.5], [0.3, -0.12], [0.02, -0.12]]) c.lineTo(x, y); c.closePath(); c.fill(); },
  cross: (c) => { c.fillRect(-0.15, -0.45, 0.3, 0.9); c.fillRect(-0.45, -0.15, 0.9, 0.3); },
  circle: (c) => { c.beginPath(); c.arc(0, 0, 0.42, 0, 7); c.fill(); },
  diamond: (c) => { c.beginPath(); c.moveTo(0, -0.5); c.lineTo(0.38, 0); c.lineTo(0, 0.5); c.lineTo(-0.38, 0); c.closePath(); c.fill(); },
  skull: (c) => {
    c.beginPath(); c.arc(0, -0.1, 0.36, 0, 7); c.fill(); c.fillRect(-0.2, 0.12, 0.4, 0.28);
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#20161a';
    for (const x of [-0.14, 0.14]) { c.beginPath(); c.arc(x, -0.08, 0.1, 0, 7); c.fill(); }
  },
  flower: (c) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; c.beginPath(); c.arc(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.19, 0, 7); c.fill(); } },
  paw: (c) => { c.beginPath(); c.ellipse(0, 0.15, 0.3, 0.25, 0, 0, 7); c.fill(); for (const [x, y] of [[-0.34, -0.12], [-0.13, -0.33], [0.13, -0.33], [0.34, -0.12]]) { c.beginPath(); c.arc(x, y, 0.12, 0, 7); c.fill(); } },
  om: (c) => { c.font = '900 1px "Nirmala UI", "Noto Sans Devanagari", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('\u0950', 0, 0.05); },
};

export function tailor(w: Work) {
  const { cloth: c, solid: s, art } = w;
  const info: Info = w.info ?? { color: c!.color, accent: c!.accent, options: c!.options };
  const on = (az: number, h: number, off = 0): Vec3 => (info.on ? info.on(az, h, off) : [0, 0, 0]);
  /** Height of this layer above the skin of the torso, in metres. */
  const up = w.layer * 0.0035;
  const body = (az: number, h: number, off = 0) => on(az, h, up + off);
  /** A patch of cloth lying on the body, with ink round it. */
  const lay = (corner: (u: number, v: number) => [number, number], paint: Paint, thick = 0.008, nu = 12, nv = 8) => {
    if (!s) return;
    const edge = (u: number, v: number) => Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 9);
    s.slab((u, v) => body(...corner(u, v), thick * (0.45 + 0.55 * Math.sqrt(edge(u, v)))), (u, v) => body(...corner(u, v), -0.008 - up), { ink: 0.5, ...paint }, nu, nv);
    const grow = (off: number) => (u: number, v: number): Vec3 => {
      const at = (a: number, b: number) => body(...corner(a, b), off);
      const du = norm(sub(at(Math.min(1, u + 0.02), v), at(Math.max(0, u - 0.02), v)));
      const dv = norm(sub(at(u, Math.min(1, v + 0.02)), at(u, Math.max(0, v - 0.02))));
      const k = 0.0085 * s.inkScale;
      return add(at(u, v), add(mul(du, u === 0 ? -k : u === 1 ? k : 0), mul(dv, v === 0 ? -k : v === 1 ? k : 0)));
    };
    s.slab(grow(0.0015), grow(-0.008 - up), LINE_PAINT, nu, nv);
  };
  const loop = (n: number, fn: (az: number) => Vec3) => curve(n - 1, (t) => fn((t * Math.PI * 2 * (n - 1)) / n));

  /** A ring that belongs to an arm or leg. Suits can bring their own boots and cuffs, so it does not matter where the piece is worn. */
  const ring = (on: 'hand' | 'foot', color: string, o: { from: number; to: number; radius: number; flare: number; shine: number; gap?: number }) => { if (art) (art.cuffs ??= []).push({ on, color, ...o }); };

  /** Skirts of this piece: a belt lies on them, not in them. */
  const skirts: { from: number; to: number; flare: number; pleats: number }[] = [];
  const T = {
    /** The wearer's chosen colours and any other options. */
    color: info.color, accent: info.accent, options: info.options, look: w.look,
    /** A lighter (above 0) or darker (below 0) version of a colour. */
    tone,
    /** An option with a default: `t.option('length', 0.5)`. */
    option: <V>(name: string, fallback: V): V => (info.options[name] === undefined ? fallback : (info.options[name] as V)),
    /** Free sculpting with balls, tubes and spun shapes, only while solid pieces are being made. */
    solid: s, on,

    // ---------------------------------------------- painted on the torso
    /** Colour the torso, leaving the front open by an angle on each side. Hides details of the shirt beneath. */
    fill(color = info.color, o: { open?: number; from?: number; to?: number } = {}) {
      const { open = 0, from = -0.2, to = 1.2 } = o;
      if (from < 0.3 && to > 0.7) w.cover?.(open);
      if (!c) return T;
      if (!open) c.band(from, to, color);
      else for (const k of [-1, 1]) c.patch([[k * open, from], [k * Math.PI, from], [k * Math.PI, to], [k * open, to]], color, 0.9);
      return T;
    },
    band: (from: number, to: number, color = info.accent) => (c?.band(from, to, color), T),
    /** Level stripes from hem to neck. */
    stripes(count = 4, color = info.accent, width = 0.5) {
      for (let i = 0; i < count; i++) c?.band((i + 0.5 - width / 2) / count, (i + 0.5 + width / 2) / count, color);
      return T;
    },
    /** Upright stripes. */
    pinstripes(count = 16, color = info.accent, width = 0.5) {
      for (let i = 0; i < count; i++) { const a = ((i + 0.5) / count) * Math.PI * 2 - Math.PI; c?.line([[a, -0.02], [a, 1.02]], color, width); }
      return T;
    },
    checks(count = 5, color = info.accent) {
      if (!c) return T;
      const n = count * 3;
      for (let i = 0; i < count; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) {
        const [a0, a1] = [(j / n) * Math.PI * 2 - Math.PI, ((j + 1) / n) * Math.PI * 2 - Math.PI];
        c.patch([[a0, i / count], [a1, i / count], [a1, (i + 1) / count], [a0, (i + 1) / count]], color, 0);
      }
      return T;
    },
    dots(color = info.accent, size = 0.014, rows = 5) {
      for (let i = 0; i < rows; i++) for (let j = 0; j < 12; j++) c?.dot(((j + (i % 2) / 2) / 12) * Math.PI * 2 - Math.PI, (i + 0.5) / rows, size, color);
      return T;
    },
    patch: (points: [number, number][], color = info.accent, ink = 0.8) => (c?.patch(points, color, ink), T),
    line: (points: [number, number][], color?: string, width = 0.8) => (c?.line(points, color, width), T),
    /** V-shaped neck showing what is underneath. */
    vneck: (color = '#ffffff', depth = 0.3, wide = 0.55) => (c?.patch([[-wide, 1.08], [0, 1 - depth], [wide, 1.08]], color, 0.8), T),
    text(words: string, o: { az?: number; h?: number; size?: number; color?: string } = {}) {
      c?.art(o.az ?? 0, o.h ?? 0.55, o.size ?? 0.09, (x) => {
        x.fillStyle = o.color ?? info.accent;
        x.font = '900 1px "Arial Black", "Nirmala UI", Arial, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(words, 0, 0);
      });
      return T;
    },
    logo(shape: Logo, o: { az?: number; h?: number; size?: number; color?: string } = {}) {
      const draw = typeof shape === 'function' ? shape : LOGOS[shape];
      if (!draw) throw new Error(`logo "${shape}" does not exist. Use one of: ${Object.keys(LOGOS).join(', ')}, or a function that draws on a canvas`);
      c?.art(o.az ?? 0, o.h ?? 0.55, o.size ?? 0.12, (x) => { x.fillStyle = o.color ?? info.accent; draw(x); });
      return T;
    },

    // ---------------------------------------------- raised on the torso
    /** `points` is a shirt collar, `stand` a short band, `turtle` a thick roll. */
    collar(color = info.accent, kind: 'points' | 'stand' | 'turtle' | 'lapels' = 'points', reach = 0.9) {
      if (!s) return T;
      if (kind === 'turtle') s.tube(loop(40, (a) => body(a, 0.93, 0.004)), 0.026, { color, ink: 0.7 }, { loop: true });
      else if (kind === 'stand') s.tube(loop(40, (a) => body(a, 0.95, 0)), 0.014, { color, ink: 0.6 }, { loop: true });
      else for (const k of [-1, 1]) lay((u, v) => (kind === 'points'
        ? [k * lerp(0.09, reach, u), lerp(0.96, 0.94 - 0.13 * (1 - 0.75 * u), v)]
        : [k * lerp(0.34 * (1 - v * 0.3), 0.34 * (1 - v * 0.3) + 0.5 * Math.sin(Math.PI * Math.min(1, 0.32 + v * 0.68)), u), lerp(0.96, 0.52, v)]), { color }, 0.011, 9, 22);
      return T;
    },
    buttons(color = info.accent, o: { az?: number; from?: number; to?: number; count?: number; size?: number } = {}) {
      const n = o.count ?? 4;
      for (let i = 0; i < n; i++) {
        const h = n < 2 ? o.from ?? 0.5 : lerp(o.from ?? 0.2, o.to ?? 0.8, i / (n - 1));
        const r = o.size ?? 0.0115;
        const az = o.az ?? 0;
        s?.ball(body(az, h, 0.002), [r + 0.0045, r + 0.0045, 0.003], LINE_PAINT, { yaw: az, detail: 12 });
        s?.ball(body(az, h, 0.005), [r, r, r * 0.6], { color, ink: 0.2, shine: 0.5 }, { yaw: az, detail: 12 });
      }
      return T;
    },
    pocket(az = 0.65, h = 0.6, o: { wide?: number; tall?: number; color?: string; flap?: boolean } = {}) {
      const [W, H] = [(o.wide ?? 0.5) / 2, (o.tall ?? 0.16) / 2];
      const color = o.color ?? tone(info.color, -0.08);
      lay((u, v) => [az + lerp(-W, W, u), h + lerp(-H, H, v)], { color });
      if (o.flap) lay((u, v) => [az + lerp(-W * 1.08, W * 1.08, u), h + lerp(H * 0.45, H * 1.15, v)], { color: tone(color, -0.1) }, 0.013, 10, 4);
      return T;
    },
    /** A raised, cut-out piece between two angles and two heights. */
    panel: (az0: number, az1: number, h0: number, h1: number, color = info.accent, thick = 0.01) => (lay((u, v) => [lerp(az0, az1, u), lerp(h0, h1, v)], { color }, thick), T),
    belt(color = info.color, o: { h?: number; wide?: number; buckle?: string | false; pouch?: string } = {}) {
      if (!s) return T;
      const h = o.h ?? 0.16;
      const e = o.wide ?? 0.045;
      // How far the cloth under it stands out at the lower edge of the belt.
      const under = skirts.reduce((m, k) => { const v = Math.max(0, (k.from - (h - e)) / Math.max(0.05, k.from - k.to)); return v > 0 || h + e >= k.from ? Math.max(m, 0.008 + k.flare * v ** 1.15 + (k.pleats ? 0.011 * v : 0.004 * v)) : m; }, w.place === 'body' && w.layer === 2 ? 0.006 : 0);
      const row = (off: number, d: number) => Array.from({ length: 48 }, (_, i) => body((i / 48) * Math.PI * 2, h + d, off));
      s.rings([row(-0.004, -e), row(0.009 + under, -e * 0.85), row(0.011 + under, 0), row(0.009 + under, e * 0.85), row(-0.004, e)], { color, ink: 0.55, shine: 0.3 }, true);
      if (o.buckle !== false) s.ball(body(0, h, 0.013 + under), [0.034, 0.028, 0.01], { color: o.buckle ?? '#f2c33d', ink: 0.4, shine: 1 }, { square: 0.5 });
      if (o.pouch) for (const az of [1.05]) {
        s.ball(body(az, h - 0.03, 0.026 + under), [0.045, 0.045, 0.026], { color: o.pouch, ink: 0.6, shine: 0.3 }, { square: 0.45, yaw: az });
        s.ball(body(az, h + 0.015, 0.031 + under), [0.047, 0.02, 0.026], { color: tone(o.pouch, -0.15), ink: 0.6 }, { square: 0.4, yaw: az });
      }
      return T;
    },
    /** Something small pinned on: a metal star, a flower, a round badge. */
    badge(az = 0.6, h = 0.72, color = '#f2c33d', shape: 'round' | 'star' | 'flower' = 'round', size = 0.026) {
      if (!s) return T;
      const p = body(az, h, 0.006);
      if (shape === 'round') s.ball(p, [size, size, 0.009], { color, ink: 0.5, shine: 0.9 }, { yaw: az });
      else if (shape === 'star') {
        const side: Vec3 = [Math.cos(az), 0, -Math.sin(az)];
        const out: Vec3 = [Math.sin(az), 0, Math.cos(az)];
        const ring = (k: number, off: number) => Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
          const r = size * (i % 2 ? 0.5 : 1.15) * k;
          return add(p, add(mul(out, off), add(mul(side, Math.cos(a) * r), [0, Math.sin(a) * r, 0])));
        });
        s.rings([ring(1.22, -0.004), ring(1.22, -0.001)], LINE_PAINT);
        s.rings([ring(1, -0.002), ring(1, 0.004), ring(0.5, 0.011)], { color, ink: 0, shine: 0.7 });
      } else {
        const n = 6;
        const side: Vec3 = [Math.cos(az), 0, -Math.sin(az)];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + Math.PI / 2;
          s.ball(add(p, add(mul(side, Math.cos(a) * size * 0.75), [0, Math.sin(a) * size * 0.75, 0])), [size * 0.5, size * 0.5, 0.012], { color, ink: 0.5 }, { yaw: az, detail: 10 });
        }
        s.ball(add(p, mul(norm([p[0], 0, p[2]]), 0.006)), [size * 0.55, size * 0.55, 0.012], { color: '#ffd23f', ink: 0.4, shine: 0.5 }, { yaw: az, detail: 12 });
      }
      return T;
    },
    /** Neck tie: a knot and a blade that widens to a point. `long` is where it ends. */
    tie(color = info.color, long = 0.36) {
      lay((u, v) => {
        const w = lerp(0.075, 0.2, Math.min(1, v * 1.15));
        const tip = v > 0.86 ? 1 - (v - 0.86) / 0.14 : 1;
        return [lerp(-w, w, u) * (0.12 + 0.88 * tip), lerp(0.89, long, v)];
      }, { color }, 0.012, 6, 14);
      s?.ball(body(0, 0.885, 0.01), [0.021, 0.017, 0.013], { color: tone(color, -0.15), ink: 0.5 }, { square: 0.2 });
      return T;
    },
    /** A ribbon across the body, from one shoulder to the other hip. */
    sash(color = info.accent, o: { wide?: number; side?: 1 | -1 } = {}) {
      if (!s) return T;
      const e = o.wide ?? 0.07;
      const row = (off: number, d: number) => Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * Math.PI * 2; return body(a, 0.52 - 0.36 * (o.side ?? 1) * Math.sin(a) + d, off); });
      s.rings([row(-0.004, -e), row(0.008, -e * 0.92), row(0.01, 0), row(0.008, e * 0.92), row(-0.004, e)], { color, ink: 0.55 }, true);
      return T;
    },

    // ---------------------------------------------- loose cloth
    /** Skirt, dress, coat tails or kurta hem: cloth that hangs from `from` down to `to` (below 0 is under the waist). */
    skirt(color = info.color, o: { from?: number; to?: number; flare?: number; open?: number; pleats?: number; hem?: string; stripes?: string } = {}) {
      if (!s) return T;
      const { from = 0.16, to = -0.45, flare = 0.09, open = 0, pleats = 0 } = o;
      skirts.push({ from, to, flare, pleats });
      const span = Math.PI * 2 - open * 2;
      const n = 60;
      const at = (r: number) => (u: number, v: number): Vec3 => {
        const az = open ? open + u * span : u * Math.PI * 2;
        const h = lerp(from, to, v);
        const p = body(az, Math.max(0.05, h), 0);
        const d = Math.hypot(p[0], p[2]) || 1;
        const y = lerp(on(0, 0)[1], on(0, 1)[1], h);
        const fold = pleats ? 0.011 * v * Math.sin(az * pleats) : 0.004 * v * Math.sin(az * 7);
        const out = r + flare * v ** 1.15 + fold + 0.002;
        return [p[0] * (1 + out / d), y, p[2] * (1 + out / d)];
      };
      // Ponchos and shawls too: they fall round a body that leans or lies.
      s.hang = true;
      const cuts = o.stripes ? [0, 0.3, 0.45, 0.72, 0.87, 1] : o.hem ? [0, 0.88, 1] : [0, 1];
      for (let i = 0; i < cuts.length - 1; i++) {
        const [a, b] = [cuts[i], cuts[i + 1]];
        const paint = { color: i % 2 ? o.stripes ?? o.hem ?? color : color, ink: 0.8 };
        const rows = Math.max(2, Math.round(Math.max(10, (from - to) * 15) * (b - a) * Math.max(0.7, s.detail)));
        if (open) s.slab((u, v) => at(0.008)(u, lerp(a, b, v)), (u, v) => at(-0.006)(u, lerp(a, b, v)), paint, n, rows);
        else {
          // All the way round: closed rings, so there is no seam down the front.
          const m = Math.max(24, Math.round(n * s.detail));
          const ring = (off: number, v: number) => Array.from({ length: m }, (_, j) => at(off)(j / m, lerp(a, b, v)));
          s.rings([...Array.from({ length: rows + 1 }, (_, j) => ring(0.008, j / rows)), ...Array.from({ length: rows + 1 }, (_, j) => ring(-0.006, 1 - j / rows))], paint, true);
        }
      }
      s.hang = false;
      return T;
    },
    /** A cape or shawl hanging down the back from the shoulders. Give the wearable `move: sway()` to let it swing. */
    cape(color = info.color, o: { to?: number; wide?: number; flare?: number; lining?: string } = {}) {
      if (!s) return T;
      const { to = -0.62, wide = 1.15, flare = 0.085, lining } = o;
      const at = (off: number) => (u: number, v: number): Vec3 => {
        const h = lerp(0.93, to, v);
        const az = Math.PI + lerp(-1, 1, u) * lerp(wide * 1.2, wide * 0.95, v);
        const p = body(az, Math.max(0.12, h), 0);
        const y = lerp(on(0, 0)[1], on(0, 1)[1], h);
        const d = Math.hypot(p[0], p[2]) || 1;
        const fold = 0.018 * v * Math.sin(u * 19);
        const out = off + 0.012 + flare * v + fold;
        return [p[0] * (1 + out / d) * (1 + 0.3 * v), y, p[2] * (1 + out / d) - 0.01 * v];
      };
      const [low, high] = [on(0, 0)[1], on(0, 1)[1]];
      s.trail = { way: 'cape', top: lerp(low, high, 0.93), mid: (y) => { const h = (y - low) / (high - low); const v = (0.93 - h) / (0.93 - to); const p = body(Math.PI, Math.max(0.12, h), 0); return p[2] - 0.012 - flare * v; } };
      s.slab(at(0.007), at(lining ? 0 : -0.006), { color, ink: 0.9 }, 34, 14);
      if (lining) s.slab(at(-0.001), at(-0.009), { color: lining, ink: 0.6 }, 34, 14);
      s.trail = undefined;
      return T;
    },
    /** A soft roll round the neck with one or two ends hanging in front. */
    scarf(color = info.color, o: { ends?: number; length?: number; thick?: number; tip?: string } = {}) {
      if (!s) return T;
      const { ends = 1, length = 0.5, thick = 0.032, tip = info.accent } = o;
      s.tube(loop(36, (a) => add(body(a, 0.93, 0.01), [0, 0.012 * Math.sin(a * 2 + 1), 0])), thick, { color, ink: 0.8 }, { loop: true, sides: 12 });
      for (let i = 0; i < ends; i++) {
        const az = 0.42 - i * 0.7;
        const line = (a: number, b: number) => curve(9, (t) => body(az + 0.1 * t, lerp(0.92, 0.92 - length * (1 - i * 0.2), lerp(a, b, t)), 0.022));
        const end = 0.92 - length * (1 - i * 0.2);
        s.trail = { way: 'scarf', top: on(0, 0.92)[1], low: on(0, end)[1], az, line: (t) => body(az + 0.1 * t, lerp(0.92, end, t), 0.022), ring: (a) => body(a, 0.92, 0.022) };
        s.tube(line(0, 0.86), (t) => thick * (0.85 + 0.25 * t), { color, ink: 0.7 }, { flat: 0.45, up: [Math.sin(az), 0, Math.cos(az)] });
        s.tube(line(0.84, 1), thick * 1.12, { color: tip, ink: 0.7 }, { flat: 0.45, up: [Math.sin(az), 0, Math.cos(az)] });
        s.trail = undefined;
      }
      return T;
    },

    // ---------------------------------------------- arms and legs
    /** Colour the arms down to `length` (1 is the wrist). */
    sleeves: (color = info.color, o: Omit<LimbCloth, 'color'> = {}) => (art && (art.sleeves = { color, ...o }), T),
    trousers: (color = info.color, o: Omit<LimbCloth, 'color'> = {}) => (art && (art.trousers = { color, ...o }), T),
    /** Boots: a shoe and a shaft that bends with the shin. `tall` is the height of the shaft in metres, `rim` the colour of its upper edge. Trousers go in, or fall over it with `tuck: false`. */
    boots(color = info.color, o: { size?: number; tall?: number; radius?: number; flare?: number; rim?: string | false; shine?: number; tuck?: boolean; /** Colour of the sole, if it should differ. */ sole?: string } = {}) {
      const { size = 1.45, tall = 0.165, radius = 0.036, flare = 0.012, rim = tone(color, 0.14), shine = 0.4 } = o;
      if (art && o.tuck !== undefined) art.tuck = o.tuck;
      T.shoes(color, size);
      if (art && o.sole) art.sole = o.sole;
      ring('foot', color, { from: -0.005, to: tall - 0.015, radius, flare, shine });
      if (rim) ring('foot', rim, { from: tall - 0.03, to: tall, radius: radius + flare, flare: 0.002, shine: shine * 0.75 });
      return T;
    },
    /** Shoes. For tall ones use `boots`; for soles and buckles add shapes with `solid` around the ankle. */
    shoes: (color = info.color, size = 1.3) => (art && (art.feet = color, art.footSize = size), T),
    /** The sole of a shoe: a strip along the bottom, and all of it when the foot is seen from below. */
    sole(color = info.accent) {
      if (art) art.sole = color;
      const k = (info.options.size as number | undefined) ?? 1.45;
      if (s && !s.sketch && w.place === 'foot') s.ball([0, -0.012, 0.064], [0.04 * k, 0.017, 0.0745 * k], { color, ink: 0.6 }, { square: 0.25, detail: 20 });
      return T;
    },
    gloves: (color = info.color, size = 1.2) => (art && (art.hands = color, art.handSize = size), T),
    /** A ring round the ankle or wrist, from the end of the limb upward, in metres. It bends with the limb and fits it. */
    cuff(color = info.color, o: { from?: number; to?: number; radius?: number; flare?: number; shine?: number; /** The most room left round the limb. */ gap?: number } = {}) {
      const { from = 0.01, to = 0.1, radius = 0.033, flare = 0.004 } = o;
      // On hands and feet it is part of the limb: it bends with it and fits it.
      if (w.place === 'hand' || w.place === 'foot') {
        ring(w.place, color, { from, to, radius, flare, shine: o.shine ?? 0.2, gap: o.gap });
        return T;
      }
      s?.lathe([[radius - 0.012, from], [radius, from], [radius + flare * 0.4, (from + to) / 2], [radius + flare, to], [radius - 0.008, to]], { color, ink: 0.7, shine: o.shine ?? 0.2 }, { loop: true, sides: 18 });
      return T;
    },

    // ---------------------------------------------- head
    /** A cap that follows the head from the crown down to an elevation. */
    dome(color = info.color, o: { low?: number; size?: number; tall?: number; shine?: number } = {}) {
      if (!s) return T;
      const { low = 0.48, size = 1.12, tall = 1 } = o;
      const p: [number, number][] = [];
      for (let i = 0; i <= 14; i++) { const e = lerp(Math.PI / 2 - 0.02, low, i / 14); const q = on(0, e, size); p.push([q[2], lerp(on(0, low, size)[1], q[1], tall)]); }
      const q = on(0, low, 0.98);
      p.push([on(0, low - 0.02, (size + 1) / 2)[2], on(0, low - 0.02, 1)[1]], [q[2], q[1]]);
      s.lathe(p, { color, shine: o.shine }, { sides: 48 });
      s.tube(loop(48, (a) => on(a, low - 0.03, 1.02)), 0.045 * s.inkScale, LINE_PAINT, { loop: true, sides: 6 });
      return T;
    },
    /** A flat ring round the head. `curl` lifts its sides, `dip` lowers the front and back. */
    brim(color = info.color, o: { low?: number; wide?: number; curl?: number; dip?: number; front?: number } = {}) {
      if (!s) return T;
      const { low = 0.46, wide = 1.45, curl = 0, dip = 0, front = 0 } = o;
      const y = on(0, low, 1)[1];
      s.lathe([[0.8, y - 0.032], [wide - 0.06, y - 0.032], [wide, y], [wide - 0.06, y + 0.032], [0.8, y + 0.032]], { color }, {
        loop: true, sides: 56,
        warp: (q, az) => {
          const k = smooth(Math.hypot(q[0], q[2]), 0.9, wide);
          const g = 1 + front * smooth(Math.cos(az), 0, 1) * k;
          return [q[0] * g, q[1] + k * k * (curl * Math.sin(az) ** 2 - dip * Math.cos(az) ** 2), q[2] * g];
        },
      });
      return T;
    },
    /** A band hugging the head between two elevations. */
    ring(color = info.accent, o: { from?: number; to?: number; size?: number; shine?: number } = {}) {
      if (!s) return T;
      const { from = 0.42, to = 0.62, size = 1.12 } = o;
      const a = (e: number, k: number): [number, number] => { const q = on(0, e, k); return [q[2], q[1]]; };
      s.lathe([a(from, 0.98), a(from, size - 0.015), a((from + to) / 2, size + 0.008), a(to, size - 0.015), a(to, 0.98)], { color, ink: 0.7, shine: o.shine }, { loop: true, sides: 48 });
      return T;
    },
    /** A ball or egg on the surface. Head sizes are in head radii, body sizes in metres. */
    ball: (az: number, h: number, size: number | Vec3, color = info.color, o: { off?: number; square?: number; shine?: number; ink?: number } = {}) => {
      s?.ball(on(az, h, o.off), size, { color, shine: o.shine, ink: o.ink }, { yaw: az, square: o.square });
      return T;
    },
    /** A cord or strap through surface points `[angle, height, off?]`. */
    cord: (points: [number, number, number?][], radius: number, color = info.color, o: { loop?: boolean; shine?: number; ink?: number } = {}) => {
      if (!s) return T;
      const N = points.length;
      // A loop round the body goes on past a full turn instead of jumping back to 0.
      const turn = o.loop && Math.abs(points[N - 1][0] - points[0][0]) > Math.PI ? Math.PI * 2 * Math.sign(points[N - 1][0] - points[0][0]) : 0;
      const at = (i: number): [number, number, number?] => {
        if (!o.loop) return points[Math.max(0, Math.min(N - 1, i))];
        const p = points[(i + N) % N];
        return [p[0] + turn * Math.floor(i / N), p[1], p[2]];
      };
      const path: Vec3[] = [];
      const n = o.loop ? points.length : points.length - 1;
      for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) {
        // Smooth curve through the points, in surface coordinates so it never cuts through the figure.
        const t = j / 6;
        const f = (k: number) => { const [a, b, d, e] = [at(i - 1)[k] ?? 0, at(i)[k] ?? 0, at(i + 1)[k] ?? 0, at(i + 2)[k] ?? 0]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); };
        path.push(on(f(0), f(1), points[0][2] === undefined ? undefined : f(2)));
      }
      if (!o.loop) path.push(on(...points[points.length - 1]));
      // An end that falls far below the waist hangs with the cloth there. Fixed to the back it would stand out like a stick when they bend.
      const free = !o.loop && points.some((q) => q[1] < -0.2);
      if (free) s.hang = true;
      s.tube(path, radius, { color, shine: o.shine, ink: o.ink }, { loop: o.loop });
      if (free) s.hang = false;
      return T;
    },
  };
  return T;
}
export type Tailor = ReturnType<typeof tailor>;

/** Swing for loose cloth: it trails behind when the wearer moves, hangs away when they lean back, and stirs a little. */
export const sway = (amount = 1) => ({ frame, lag, pose }: { frame: number; lag: number; pose: { torsoTop: Vec3; hips: Vec3; yaw: number; footL: { planted: boolean }; footR: { planted: boolean } } }): Vec3 => {
  const d = sub(pose.torsoTop, pose.hips);
  const lean = Math.atan2(d[0] * Math.sin(pose.yaw) + d[2] * Math.cos(pose.yaw), d[1]);
  // On somebody who lies on it, it lies under the back.
  const back = Math.max(0, -lean);
  const off = back < 0.6 ? back * 0.8 : 0.48 * Math.max(0, 1 - (back - 0.6) / 0.6);
  return [amount * (Math.max(0, lag) * 1.1 + off + Math.max(0, lean) * 0.12 + 0.02 * Math.sin(frame * 0.13)), 0, amount * 0.025 * Math.sin(frame * 0.09 + 1)];
};
