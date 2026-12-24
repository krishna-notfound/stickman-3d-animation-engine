/** Draws held cloth on the card of a 2D figure: flat colour with folds, an outline, and the inside where it can be seen. */
import type { Side } from '../actor.ts';
import { clamp, type Vec3 } from '../math.ts';
import { tone } from '../solid/sculpt.ts';
import type { Surface } from './mesh.ts';

/** The painted picture of a garment, with what is needed to colour small pieces of it quickly. */
export interface Picture { canvas: HTMLCanvasElement; /** For every triangle: its one colour, '' where there is no cloth, or null when the picture itself is needed. */ colors: (string | null)[] }
const pictures = new WeakMap<object, Picture>();
export function pictureOf(s: Surface, draw: (c: CanvasRenderingContext2D) => void): Picture {
  let v = pictures.get(s.uv!);
  if (v) return v;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [768, 480];
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  draw(ctx);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const at = (u: number, w: number) => {
    const x = clamp(Math.floor(((((u + 0.5) % 1) + 1) % 1) * canvas.width), 0, canvas.width - 1);
    const y = clamp(Math.floor((1 - w) * canvas.height), 0, canvas.height - 1);
    const k = (y * canvas.width + x) * 4;
    return [data[k], data[k + 1], data[k + 2], data[k + 3]];
  };
  const colors = Array.from({ length: s.idx.length / 3 }, (_, t) => {
    const p = [0, 1, 2].map((k) => [s.uv![s.idx[t * 3 + k] * 2], s.uv![s.idx[t * 3 + k] * 2 + 1]]);
    // The last column of a closed garment runs over the edge of the picture.
    for (const q of p) if (q[0] < p[0][0] - 0.5) q[0] += 1; else if (q[0] > p[0][0] + 0.5) q[0] -= 1;
    const mix = (a: number, b: number, c: number) => at(p[0][0] * a + p[1][0] * b + p[2][0] * c, p[0][1] * a + p[1][1] * b + p[2][1] * c);
    const seen = [mix(1 / 3, 1 / 3, 1 / 3), mix(0.9, 0.05, 0.05), mix(0.05, 0.9, 0.05), mix(0.05, 0.05, 0.9), mix(0.48, 0.48, 0.04), mix(0.04, 0.48, 0.48), mix(0.48, 0.04, 0.48)];
    if (seen[0][3] < 128 && seen.filter((c) => c[3] < 128).length > 3) return '';
    const same = seen.every((c) => Math.abs(c[0] - seen[0][0]) + Math.abs(c[1] - seen[0][1]) + Math.abs(c[2] - seen[0][2]) < 14 && c[3] > 200);
    return same ? `#${seen[0].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}` : null;
  });
  pictures.set(s.uv!, (v = { canvas, colors }));
  return v;
}

const tones = new Map<number, Map<string, [string, string, string, string]>>();
/** Deep shade, shade, plain and light. */
function steps(color: string, shine: number): [string, string, string, string] {
  let of = tones.get(shine);
  if (!of) tones.set(shine, (of = new Map()));
  let v = of.get(color);
  if (!v) of.set(color, (v = [tone(color, -0.34), tone(color, -0.18), color, tone(color, 0.1 + 0.3 * shine)]));
  return v;
}
const rounds = new Map<string, string[]>();
/** The eleven shades of a worn scarf, the same as `sketch` in `shape.ts` gives it. */
function shades(color: string, shine: number): string[] {
  const key = `${color}${shine}`;
  let v = rounds.get(key);
  if (!v) rounds.set(key, (v = Array.from({ length: 11 }, (_, i) => (i <= 6 ? tone(color, -0.27 * (1 - i / 6) ** 1.2) : tone(color, (0.12 + 0.4 * shine) * ((i - 6) / 4))))));
  return v;
}
/** Between two colours, in eight steps. */
function between(a: string, b: string, k: number): string {
  k = Math.round(k * 8) / 8;
  if (k <= 0) return a;
  if (k >= 1) return b;
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  return `#${[16, 8, 0].map((n) => Math.round(((x >> n) & 255) * (1 - k) + ((y >> n) & 255) * k).toString(16).padStart(2, '0')).join('')}`;
}
/** The part of a triangle where a value given at its corners is below (or above) a limit. */
function side(x: number[], y: number[], v: number[], limit: number, below: boolean): number[] {
  const out: number[] = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    const [a, b] = below ? [limit - v[i], limit - v[j]] : [v[i] - limit, v[j] - limit];
    if (a >= 0) out.push(x[i], y[i]);
    if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push(x[i] + (x[j] - x[i]) * t, y[i] + (y[j] - y[i]) * t); }
  }
  return out;
}

export interface Piece { /** Nearness to the eye. */ z: number; arm?: Side; /** A collar, belt or button on the cloth. */ raised?: boolean; /** Anything that is neither a plain shape nor a line. */ draw?: () => void; /** One plain shape: neighbours of the same colour are filled together. */ flat?: { p: number[]; color: string }; /** A bit of outline, and its width. */ line?: { p: number[]; width: number; color: string } }
/**
 * Every visible bit of the cloth as a small drawing with its depth. The caller sorts them between body, head and hands.
 * `soft` 1 is loose cloth in folds, 0 lies on a body and is as flat as the clothes there.
 */
export function pieces(ctx: CanvasRenderingContext2D, list: Surface[], o: { project: (p: Vec3) => { x: number; y: number; z: number }; line: number; /** Pixels in a metre. */ m: number; ink: string; lit: number; shade: number; soft: number; shadow?: boolean; /** Does this direction point to the eye? */ nearer: (d: Vec3) => boolean; picture?: (s: Surface) => Picture }): Piece[] {
  const out: Piece[] = [];
  for (const s of list) {
    if (s.arm?.on) continue;
    const n = s.pos.length / 3;
    const q = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const p = o.project([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]]);
      q[i * 3] = p.x;
      q[i * 3 + 1] = p.y;
      q[i * 3 + 2] = p.z;
    }
    if (o.shadow) {
      // Only the outline matters: everything in one go.
      out.push({ z: 0, arm: s.arm?.side, draw: () => {
        ctx.beginPath();
        for (let t = 0; t < s.idx.length; t += 3) {
          const [a, b, c] = [s.idx[t] * 3, s.idx[t + 1] * 3, s.idx[t + 2] * 3];
          const turn = (q[b] - q[a]) * (q[c + 1] - q[a + 1]) - (q[b + 1] - q[a + 1]) * (q[c] - q[a]);
          const [d, e] = turn > 0 ? [b, c] : [c, b];
          ctx.moveTo(q[a], q[a + 1]);
          ctx.lineTo(q[d], q[d + 1]);
          ctx.lineTo(q[e], q[e + 1]);
        }
        ctx.fillStyle = o.ink;
        ctx.fill();
      } });
      continue;
    }
    const pic = s.uv && s.kind === 'sheet' && o.picture ? o.picture(s) : undefined;
    const count = s.idx.length / 3;
    const arm = s.arm?.side;
    const face = new Int8Array(count);
    const at = new Int32Array(count).fill(-1);
    // Smooth directions at the points, so that a fold is one soft band of shade and not a row of triangles.
    const bent = new Float32Array(n * 3);
    for (let t = 0; t < count; t++) {
      const [a, b, c] = [s.idx[t * 3] * 3, s.idx[t * 3 + 1] * 3, s.idx[t * 3 + 2] * 3];
      const [ux, uy, uz] = [q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2]];
      const [vx, vy, vz] = [q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]];
      const [nx, ny, nz] = [-(uy * vz - uz * vy), -(uz * vx - ux * vz), -(ux * vy - uy * vx)];
      face[t] = nz > 0 ? 1 : -1;
      for (const i of [a, b, c]) { bent[i] += nx; bent[i + 1] += ny; bent[i + 2] += nz; }
    }
    const glow = new Float32Array(n);
    for (let i = 0; i < n; i++) { const l = Math.hypot(bent[i * 3], bent[i * 3 + 1], bent[i * 3 + 2]) || 1; glow[i] = (bent[i * 3] * o.lit * 0.72 - bent[i * 3 + 1] * 0.5 + bent[i * 3 + 2] * 0.48) / l; }
    for (let t = 0; t < count; t++) {
      const own = pic?.colors[t];
      if (own === '') continue;
      const seen = face[t] > 0;
      if (!s.open && !seen) continue;
      const [i0, i1, i2] = [s.idx[t * 3], s.idx[t * 3 + 1], s.idx[t * 3 + 2]];
      const [x0, y0, x1, y1, x2, y2] = [q[i0 * 3], q[i0 * 3 + 1], q[i1 * 3], q[i1 * 3 + 1], q[i2 * 3], q[i2 * 3 + 1]];
      const skin = s.skins[s.skin[t]];
      // The dark rim under a collar or pocket would come out between the folds where a fist bunches them.
      const crush = s.crush && s.raised ? Math.max(s.crush[i0], s.crush[i1], s.crush[i2]) : 0;
      if (crush > 0.4 && skin.ink === 0 && skin.color === o.ink) continue;
      const tint = steps(seen ? own ?? skin.color : s.lining, seen ? skin.shine : 0);
      const way = seen ? 1 : -1;
      const [v0, v1, v2] = [way * glow[i0], way * glow[i1], way * glow[i2]];
      const z = (q[i0 * 3 + 2] + q[i1 * 3 + 2] + q[i2 * 3 + 2]) / 3 / o.m + (s.lift ? s.lift[i0] * (o.nearer([s.away![i0 * 3], s.away![i0 * 3 + 1], s.away![i0 * 3 + 2]]) ? 1 : -1) : 0);
      at[t] = out.length;
      const textured = seen && own === null && pic;
      // Cloth that lies on a body is lit like the body.
      const k = o.shade * (seen && !s.raised ? o.soft : 1);
      const [low, high] = [Math.min(v0, v1, v2), Math.max(v0, v1, v2)];
      const put = (shape: number[], color: string) => { if (shape.length >= 6) out.push({ z, arm, raised: s.raised, flat: { p: grown(shape), color } }); };
      const all = () => [x0, y0, x1, y1, x2, y2];
      const part = (limit: number, below: boolean) => side([x0, x1, x2], [y0, y1, y2], [v0, v1, v2], limit, below);
      if (textured) {
        out.push({ z, arm: s.arm?.side, raised: s.raised, draw: () => {
          cut(ctx, pic!, s, t, q);
          if (k < 0.3 || low >= 0.2) return;
          // The painting shows through its shade.
          const p = part(0.2, true);
          if (p.length < 6) return;
          ctx.beginPath();
          for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
          ctx.closePath();
          ctx.fillStyle = 'rgba(20,8,34,0.2)';
          ctx.fill();
        } });
        continue;
      }
      if (s.round && seen) {
        // A scarf goes over into the worn one without a change of its shading.
        const [ux, uy, uz] = [x1 - x0, y1 - y0, q[i1 * 3 + 2] - q[i0 * 3 + 2]];
        const [vx, vy, vz] = [x2 - x0, y2 - y0, q[i2 * 3 + 2] - q[i0 * 3 + 2]];
        const [nx, ny, nz] = [-(uy * vz - uz * vy), -(uz * vx - ux * vz), -(ux * vy - uy * vx)];
        const glows = (nx * o.lit * 0.6 - ny * 0.55 + nz * 0.5) / (Math.hypot(nx, ny, nz) || 1);
        const as = shades(skin.color, skin.shine)[o.shade < 0.05 ? 6 : Math.round(clamp((glows + 0.15) / 0.95, 0, 1) * 10)];
        const mean = (v0 + v1 + v2) / 3;
        const [deep, dark, plain, light] = tint;
        put(all(), between(k < 0.3 ? plain : mean < -0.2 ? deep : mean < 0.2 ? dark : mean > 0.86 ? light : plain, as, s.round * 1.6));
        continue;
      }
      // A triangle that is all in the shade gets only that colour.
      if (k < 0.3) put(all(), tint[2]);
      else if (high < -0.2) put(all(), tint[0]);
      else if (low > 0.86) put(all(), tint[3]);
      else {
        put(all(), high < 0.2 ? tint[1] : tint[2]);
        if (high >= 0.2 && low < 0.2) put(part(0.2, true), tint[1]);
        if (low < -0.2) put(part(-0.2, true), tint[0]);
        if (high > 0.86) put(part(0.86, false), tint[3]);
      }
    }
    if (o.line < 0.01) continue;
    // A line lies on top of all cloth that touches it, or its neighbours would cut notches into it.
    const top = new Float32Array(n).fill(-1e9);
    for (let t = 0; t < count; t++) if (at[t] >= 0) for (let k = 0; k < 3; k++) { const i = s.idx[t * 3 + k]; top[i] = Math.max(top[i], out[at[t]].z); }
    // As wide as the line is: two rows of triangles.
    for (let r = 0; r < 2; r++) for (let t = 0; t < count; t++) if (at[t] >= 0) { const [a, b, c] = [s.idx[t * 3], s.idx[t * 3 + 1], s.idx[t * 3 + 2]]; const m = Math.max(top[a], top[b], top[c]); if (face[t] > 0 || s.kind !== 'tube') top[a] = top[b] = top[c] = m; }
    // 1 looks at us, -1 away, 0 is no cloth.
    const seen = pic ? face.map((v, t) => (pic.colors[t] === '' ? 0 : v)) : face;
    const E = s.edges;
    for (let e = 0; e < E.length; e += 4) {
      const f1 = seen[E[e + 2] / 3];
      const f2 = E[e + 3] < 0 ? 0 : seen[E[e + 3] / 3];
      if (f1 === f2) continue;
      const [b1, b2] = [f1 === 0, f2 === 0];
      const [i, j, t1, t2] = [E[e] * 3, E[e + 1] * 3, E[e + 2] / 3, E[e + 3] < 0 ? -1 : E[e + 3] / 3];
      // The line belongs to the nearer of the two.
      const [z1, z2] = [b1 || at[t1] < 0 ? -1e9 : out[at[t1]].z, b2 || at[t2] < 0 ? -1e9 : out[at[t2]].z];
      if (Math.max(z1, z2) < -1e8) continue;
      const z = Math.max(z1, z2, Math.min(top[i / 3], top[j / 3], Math.max(z1, z2) + (s.kind === 'tube' ? 0.05 : 0.02)));
      const skin = s.skins[s.skin[z1 >= z2 ? t1 : t2]];
      if (skin.ink <= 0) continue;
      // The border of the cloth is a full line, a fold inside it a thin one.
      const crush = s.crush ? Math.max(s.crush[i / 3], s.crush[j / 3]) : 0;
      const width = (1 - (s.raised || b1 || b2 ? 0.45 : 0.9) * Math.round(crush * 4) / 4) * o.line * (s.raised ? (0.7 - 0.22 * o.soft) * skin.ink : s.kind === 'tube' || b1 || b2 ? skin.ink * (1 - 0.38 * (s.round ?? 0)) : 0.6);
      const p = [q[i], q[i + 1], q[j], q[j + 1]];
      out.push({ z: z + 0.004, arm: s.arm?.side, raised: s.raised, line: { p, width, color: o.ink } });
    }
  }
  // Pieces of one triangle keep their order.
  return out.sort((a, b) => a.z - b.z);
}

function strokes(ctx: CanvasRenderingContext2D, lines: number[][], width: number, color: string): void {
  ctx.beginPath();
  for (const p of lines) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function paint(ctx: CanvasRenderingContext2D, shapes: number[][], color: string): void {
  ctx.beginPath();
  for (const p of shapes) {
    // All the same way round, so that together they are one area.
    let area = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) area += p[j] * p[i + 1] - p[i] * p[j + 1];
    if (area >= 0) for (let i = 0; i < p.length; i += 2) i ? ctx.lineTo(p[i], p[i + 1]) : ctx.moveTo(p[0], p[1]);
    else for (let i = p.length - 2; i >= 0; i -= 2) i === p.length - 2 ? ctx.moveTo(p[i], p[i + 1]) : ctx.lineTo(p[i], p[i + 1]);
    ctx.closePath();
  }
  ctx.fillStyle = color;
  ctx.fill();
}
/** A hair larger, so that neighbours overlap and no gaps show between them. */
function grown(p: number[]): number[] {
  const n = p.length / 2;
  let [cx, cy] = [0, 0];
  for (let i = 0; i < p.length; i += 2) { cx += p[i] / n; cy += p[i + 1] / n; }
  const out = new Array<number>(p.length);
  for (let i = 0; i < p.length; i += 2) {
    const [dx, dy] = [p[i] - cx, p[i + 1] - cy];
    const k = 1 + 0.75 / Math.max(0.75, Math.sqrt(dx * dx + dy * dy));
    out[i] = cx + dx * k;
    out[i + 1] = cy + dy * k;
  }
  return out;
}
/** Which pieces lie wholly under nearer ones: most of the far side of a jacket. Looked at from near to far on a grid of points. */
function covered(list: Piece[], box: Float64Array, x0: number, y0: number, x1: number, y1: number): Uint8Array {
  const out = new Uint8Array(list.length);
  // Points this far apart, in pixels: nearer than the thinnest thing that could show between them.
  const STEP = Math.max(2, Math.sqrt(((x1 - x0) * (y1 - y0)) / 40000));
  const W = Math.floor((x1 - x0) / STEP) + 2;
  const full = new Uint8Array(W * (Math.floor((y1 - y0) / STEP) + 2));
  for (let n = list.length - 1; n >= 0; n--) {
    const { flat, line } = list[n];
    if (!flat && !line) continue;
    const i0 = Math.max(0, Math.floor((box[n * 4] - x0) / STEP));
    const j0 = Math.max(0, Math.floor((box[n * 4 + 1] - y0) / STEP));
    const i1 = Math.min(W - 1, Math.ceil((box[n * 4 + 2] - x0) / STEP));
    const j1 = Math.ceil((box[n * 4 + 3] - y0) / STEP);
    let seen = false;
    for (let j = j0; j <= j1 && !seen; j++) for (let k = j * W + i0, e = j * W + i1; k <= e; k++) if (!full[k]) { seen = true; break; }
    if (!seen) { out[n] = 1; continue; }
    if (!flat) continue;
    // The points inside this shape are taken now. It has no dents, so each row of points is one stretch.
    const p = flat.p;
    const m = p.length;
    for (let j = j0; j <= j1; j++) {
      const y = y0 + j * STEP;
      let l = Infinity;
      let r = -Infinity;
      for (let a = m - 2, b = 0; b < m; a = b, b += 2) {
        const ya = p[a + 1];
        const yb = p[b + 1];
        if (ya <= y === yb <= y) continue;
        const x = p[a] + ((y - ya) / (yb - ya)) * (p[b] - p[a]);
        if (x < l) l = x;
        if (x > r) r = x;
      }
      if (r < l) continue;
      for (let i = Math.ceil((l - x0) / STEP), e = Math.floor((r - x0) / STEP); i <= e; i++) full[j * W + i] = 1;
    }
  }
  return out;
}
/** Draws in one go what has one colour and may be drawn together: a piece joins an earlier one of its colour when nothing drawn since then touches it. */
export function drawPieces(ctx: CanvasRenderingContext2D, list: Piece[]): void {
  if (!list.length) return;
  // Where every piece lies.
  const box = new Float64Array(list.length * 4);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let n = 0; n < list.length; n++) {
    const c = list[n];
    const p = c.flat ? c.flat.p : c.line ? c.line.p : undefined;
    if (!p) continue;
    let l = p[0];
    let r = l;
    let t = p[1];
    let b = t;
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i];
      const y = p[i + 1];
      if (x < l) l = x; else if (x > r) r = x;
      if (y < t) t = y; else if (y > b) b = y;
    }
    const wide = (c.line ? c.line.width / 2 : 0) + 1;
    box[n * 4] = l -= wide; box[n * 4 + 1] = t -= wide; box[n * 4 + 2] = r += wide; box[n * 4 + 3] = b += wide;
    if (l < x0) x0 = l;
    if (t < y0) y0 = t;
    if (r > x1) x1 = r;
    if (b > y1) y1 = b;
  }
  const hidden = covered(list, box, x0, y0, x1, y1);
  // Squares of the picture, each with the number of the last group that was drawn there.
  const SIDE = 48;
  const sx = (SIDE - 0.001) / Math.max(1, x1 - x0);
  const sy = (SIDE - 0.001) / Math.max(1, y1 - y0);
  const last = new Int32Array(SIDE * SIDE).fill(-1);
  const groups: { color?: string; width?: number; shapes: number[][]; draw?: () => void }[] = [];
  const open = new Map<string, number>();
  // Lines have one colour, so their width is their name.
  const ruled = new Map<number, number>();
  for (let n = 0; n < list.length; n++) {
    if (hidden[n]) continue;
    const { flat, line, draw } = list[n];
    const p = flat ? flat.p : line ? line.p : undefined;
    if (!p) {
      // A picture cut to size: it is drawn by itself, and nothing goes past it.
      last.fill(groups.length);
      groups.push({ shapes: [], draw });
      continue;
    }
    const i0 = Math.floor((box[n * 4] - x0) * sx);
    const j0 = Math.floor((box[n * 4 + 1] - y0) * sy);
    const i1 = Math.floor((box[n * 4 + 2] - x0) * sx);
    const j1 = Math.floor((box[n * 4 + 3] - y0) * sy);
    let after = -1;
    for (let j = j0; j <= j1; j++) for (let i = j * SIDE + i0, e = j * SIDE + i1; i <= e; i++) if (last[i] > after) after = last[i];
    let g = (flat ? open.get(flat.color) : ruled.get(line!.width)) ?? -1;
    if (g < after || g < 0) {
      g = groups.length;
      if (flat) { groups.push({ color: flat.color, shapes: [] }); open.set(flat.color, g); } else { groups.push({ color: line!.color, width: line!.width, shapes: [] }); ruled.set(line!.width, g); }
    }
    groups[g].shapes.push(p);
    for (let j = j0; j <= j1; j++) for (let i = j * SIDE + i0, e = j * SIDE + i1; i <= e; i++) last[i] = g;
  }
  for (const g of groups) {
    if (g.draw) g.draw();
    else if (g.width !== undefined) strokes(ctx, g.shapes, g.width, g.color!);
    else paint(ctx, g.shapes, g.color!);
  }
}

/** One triangle cut out of the painted picture. */
function cut(ctx: CanvasRenderingContext2D, pic: Picture, s: Surface, t: number, q: Float32Array): void {
  const [W, H] = [pic.canvas.width, pic.canvas.height];
  const id = [s.idx[t * 3], s.idx[t * 3 + 1], s.idx[t * 3 + 2]];
  const u = id.map((i) => s.uv![i * 2] + 0.5);
  for (let k = 1; k < 3; k++) if (u[k] < u[0] - 0.5) u[k] += 1; else if (u[k] > u[0] + 0.5) u[k] -= 1;
  const turn = Math.floor(Math.min(...u));
  const [sx, sy] = [u.map((v) => (v - turn) * W), id.map((i) => (1 - s.uv![i * 2 + 1]) * H)];
  const [x, y] = [id.map((i) => q[i * 3]), id.map((i) => q[i * 3 + 1])];
  const d = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0]);
  if (Math.abs(d) < 1e-6) return;
  const solve = (p: number[]) => [((p[1] - p[0]) * (sy[2] - sy[0]) - (p[2] - p[0]) * (sy[1] - sy[0])) / d, ((p[2] - p[0]) * (sx[1] - sx[0]) - (p[1] - p[0]) * (sx[2] - sx[0])) / d];
  const [a, c] = solve(x);
  const [b, e] = solve(y);
  ctx.save();
  // A hair larger than it is, against gaps.
  const [mx, my] = [(x[0] + x[1] + x[2]) / 3, (y[0] + y[1] + y[2]) / 3];
  ctx.beginPath();
  for (let k = 0; k < 3; k++) { const l = Math.hypot(x[k] - mx, y[k] - my) || 1; ctx.lineTo(x[k] + ((x[k] - mx) / l) * 0.6, y[k] + ((y[k] - my) / l) * 0.6); }
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, e, x[0] - a * sx[0] - c * sy[0], y[0] - b * sx[0] - e * sy[0]);
  const [l, r, o, m] = [Math.min(...sx) - 2, Math.max(...sx) + 2, Math.min(...sy) - 2, Math.max(...sy) + 2];
  for (const w of [0, W]) if (r > w && l < w + W) {
    const [x0, x1, y0, y1] = [Math.max(l, w), Math.min(r, w + W), Math.max(0, o), Math.min(H, m)];
    if (x1 > x0 && y1 > y0) ctx.drawImage(pic.canvas, x0 - w, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  }
  ctx.restore();
}
