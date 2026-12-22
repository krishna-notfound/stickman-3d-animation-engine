/**
 * Ink renderer: draws a 3D pose as flat 2D art from any camera angle.
 *
 * Joints are projected through the real camera onto the character's card, so feet
 * stay glued to the floor on screen. Faces, hair, hats and clothes are placed by angle
 * around the head and body, so they slide around as the character turns.
 */
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from './math.ts';
import type { Pose } from './actor.ts';

export const HAIRS = ['none', 'short', 'bun', 'bald', 'curly', 'long', 'spiky', 'afro', 'ponytail'] as const;
export const HATS = ['none', 'cap', 'beanie', 'bowler', 'tophat', 'police', 'turban', 'cowboy', 'hardhat', 'crown', 'chef', 'headband'] as const;
export const OUTFITS = ['plain', 'hoodie', 'polo', 'shirt', 'suit', 'vest', 'stripes', 'apron', 'kurta', 'labcoat', 'armor', 'uniform', 'overalls', 'jacket', 'sash'] as const;
export type Hair = { style: (typeof HAIRS)[number]; color: string };
export type Hat = { style: (typeof HATS)[number]; color: string; accent?: string };
export type Outfit = { style: (typeof OUTFITS)[number]; color: string; accent?: string; pants?: string };
export interface Look { skin?: string; hair: Hair; hat: Hat; outfit: Outfit; glasses?: boolean; sunglasses?: boolean; eyepatch?: boolean; headset?: boolean; blush?: boolean; moustache?: string; beard?: string }

export const INK = '#20161a';
const FAR_INK = '#53423f';

/** The card a character is drawn on, in world space. */
export interface View {
  /** Direction from the character toward the viewer, on the ground plane. */
  n: Vec3; u: Vec3; origin: Vec3; yaw: number;
  project: (p: Vec3) => { x: number; y: number; k: number };
}

/** View from a camera. `offset` moves the card toward the camera so feet never sink into the floor. */
export function cameraView(root: Vec3, camera: Vec3, offset = 0.32): View {
  const n = norm([camera[0] - root[0], 0, camera[2] - root[2]]);
  const u: Vec3 = [n[2], 0, -n[0]];
  const origin = add(root, mul(n, offset));
  const top = dot(sub(origin, camera), n);
  return {
    n, u, origin, yaw: Math.atan2(n[0], n[2]),
    project: (p) => {
      const d = sub(p, camera);
      const k = top / Math.min(-1e-4, dot(d, n));
      const q = sub(add(camera, mul(d, k)), origin);
      return { x: dot(q, u), y: q[1], k };
    },
  };
}

/** View along a light direction, used to cast a true shadow of the 3D pose. */
export function lightView(root: Vec3, toLight: Vec3, offset = 0.4): View {
  const n = norm([toLight[0], 0, toLight[2]]);
  const u: Vec3 = [n[2], 0, -n[0]];
  const origin = add(root, mul(n, offset));
  return {
    n, u, origin, yaw: Math.atan2(n[0], n[2]),
    project: (p) => {
      const s = dot(sub(origin, p), n) / Math.max(0.05, dot(toLight, n));
      const q = sub(add(p, mul(toLight, s)), origin);
      return { x: dot(q, u), y: q[1], k: 1 };
    },
  };
}

/** The part of the card a pose needs, in metres. Drawing only this keeps crowds fast. */
export interface Area { x: number; y: number; w: number; h: number }
export function poseArea(pose: Pose, view: View): Area {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const grow = (p: Vec3, side: number, up: number, down: number) => {
    const q = view.project(p);
    x0 = Math.min(x0, q.x - side * q.k);
    x1 = Math.max(x1, q.x + side * q.k);
    y0 = Math.min(y0, q.y - down * q.k);
    y1 = Math.max(y1, q.y + up * q.k);
  };
  const R = pose.build.head * (1 + Math.max(0, pose.headPop));
  // Room for the widest hats, hair and brims.
  grow(pose.headCenter, R * 2, R * 2.35, R * 1.5);
  grow(pose.hips, pose.build.waist * 1.5 + 0.05, 0.1, 0.12);
  for (const l of [pose.armL, pose.armR, pose.legL, pose.legR]) {
    grow(l.a, 0.09, 0.09, 0.09);
    grow(l.mid, 0.09, 0.09, 0.09);
    grow(l.end, 0.08, 0.08, 0.08);
  }
  grow(pose.footL.toe, 0.05, 0.05, 0.05);
  grow(pose.footR.toe, 0.05, 0.05, 0.05);
  // Snap to a grid so the size stays the same from frame to frame.
  const g = 0.2;
  const x = Math.floor(x0 / g) * g;
  const y = Math.floor(y0 / g) * g;
  return { x, y, w: Math.ceil(x1 / g) * g - x, h: Math.ceil(y1 / g) * g - y };
}

const shade = (hex: string, f: number): string => {
  const v = parseInt(hex.slice(1), 16);
  const c = [v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(clamp(f < 0 ? x * (1 + f) : x + (255 - x) * f, 0, 255)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

type P2 = { x: number; y: number };

type At = (az: number, el: number, r?: number) => { x: number; y: number; z: number };

/**
 * Eyes, brows, mouth, blush and tears, with glasses, beard and moustache in 2D.
 * `at` places a spot on the head in pixels. The 3D style paints the same face on a real head,
 * and passes `bare` because it builds glasses, beard and moustache as solid shapes.
 */
export function paintFace(ctx: CanvasRenderingContext2D, o: { face: Pose['face']; look: Look; at: At; R: number; line: number; lit: number; bare?: boolean }): void {
  const { face: f, at, R, line, lit } = o;
  const look: Look = o.bare ? { hair: o.look.hair, hat: o.look.hat, outfit: o.look.outfit, blush: o.look.blush } : o.look;
  const gx = f.gazeX;
  const gy = f.gazeY;
  const eyes = [-0.33, 0.33].map((az) => ({ az, ...at(az, 0.06) })).filter((e) => e.z > 0.12);
  const ink = (w: number) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * w;
  };
  if (eyes.length) {
    for (const e of eyes) {
      const w = clamp(e.z * 1.15, 0.4, 1);
      const sgn = Math.sign(e.az);
      const arc = (up: boolean) => {
        ink(0.72);
        ctx.beginPath();
        ctx.moveTo(e.x - R * 0.15 * w, e.y + (up ? R * 0.05 : -R * 0.02));
        ctx.quadraticCurveTo(e.x, e.y + (up ? -R * 0.13 : R * 0.08), e.x + R * 0.15 * w, e.y + (up ? R * 0.05 : -R * 0.02));
        ctx.stroke();
      };
      const mode = f.eyes === 'wink' ? (sgn > 0 ? 'happy' : 'wide') : f.eyes;
      if (mode === 'happy') arc(true);
      else if (mode === 'closed' || f.blink) arc(false);
      else if (mode === 'wide') {
        ctx.fillStyle = '#ffffff';
        ink(0.6);
        ctx.beginPath();
        ctx.ellipse(e.x, e.y - R * 0.03, R * 0.2 * w, R * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(e.x + gx * R * 0.09 * w, e.y - R * 0.03 + gy * R * 0.1, R * 0.052, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Dot eye with a lid. The lid lowers for squint and angry looks.
        const lid = mode === 'squint' ? 0.02 : mode === 'angry' ? 0.035 : 0.085;
        const cx = e.x + gx * R * 0.075 * w;
        const cy = e.y + gy * R * 0.07;
        ctx.save();
        ctx.beginPath();
        ctx.rect(e.x - R, e.y - R * lid + gy * R * 0.03, R * 2, R);
        ctx.clip();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.ellipse(cx, cy, R * 0.078 * w, R * 0.115, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath();
        ctx.arc(cx + lit * R * 0.028, cy - R * 0.03, R * 0.022, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (mode !== 'normal') {
          ink(0.5);
          const slope = mode === 'angry' ? R * 0.05 * sgn : 0;
          ctx.beginPath();
          ctx.moveTo(e.x - R * 0.15 * w, e.y - R * lid + gy * R * 0.03 - (sgn < 0 ? slope : -slope) * -1);
          ctx.lineTo(e.x + R * 0.15 * w, e.y - R * lid + gy * R * 0.03);
          ctx.stroke();
        }
      }
      // Brow
      const by = e.y - R * (0.27 + f.brow * 0.1);
      const inner = e.x - sgn * R * 0.13 * w;
      const outer = e.x + sgn * R * 0.15 * w;
      ink(0.95);
      ctx.beginPath();
      ctx.moveTo(inner, by + f.browTilt * R * 0.08);
      ctx.quadraticCurveTo(e.x, by - R * 0.045, outer, by - f.browTilt * R * 0.06);
      ctx.stroke();
    }
    if (look.blush) {
      ctx.fillStyle = 'rgba(240,110,120,0.3)';
      for (const az of [-0.62, 0.62]) {
        const p = at(az, -0.2);
        if (p.z < 0.15) continue;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, R * 0.13 * p.z, R * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (look.sunglasses || look.eyepatch) {
      ink(0.6);
      for (const e of eyes) {
        if (look.eyepatch && e.az < 0) continue;
        ctx.beginPath();
        ctx.roundRect(e.x - R * 0.24 * clamp(e.z * 1.1, 0.45, 1), e.y - R * 0.13, R * 0.48 * clamp(e.z * 1.1, 0.45, 1), R * 0.29, R * 0.1);
        ctx.fillStyle = '#17131c';
        ctx.fill();
        ctx.stroke();
        if (look.sunglasses) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.ellipse(e.x + lit * R * 0.08, e.y - R * 0.05, R * 0.075, R * 0.03, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const l = at(-1.45, 0.16);
      const r = at(1.45, 0.16);
      const m = at(0, 0.12);
      ctx.beginPath();
      if (l.z > 0) ctx.moveTo(l.x, l.y);
      else ctx.moveTo(eyes[0].x, m.y);
      ctx.quadraticCurveTo(m.x, m.y - R * 0.05, r.z > 0 ? r.x : eyes[eyes.length - 1].x, r.z > 0 ? r.y : m.y);
      ctx.stroke();
    }
    if (look.glasses) {
      ink(0.5);
      for (const e of eyes) {
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, R * 0.225 * clamp(e.z * 1.1, 0.45, 1), R * 0.215, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (eyes.length === 2) {
        ctx.beginPath();
        ctx.moveTo(eyes[0].x + R * 0.225 * clamp(eyes[0].z * 1.1, 0.45, 1), eyes[0].y);
        ctx.lineTo(eyes[1].x - R * 0.225 * clamp(eyes[1].z * 1.1, 0.45, 1), eyes[1].y);
        ctx.stroke();
      }
      for (const s of [-1, 1]) {
        const p = at(s * 0.62, 0.07);
        const q = at(s * 1.45, 0.1);
        if (q.z < 0.02) continue;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }
  }
  if (look.beard) {
    const p = at(0, -0.78);
    if (p.z > -0.1) {
      ctx.fillStyle = look.beard;
      ctx.beginPath();
      ctx.ellipse(p.x * 1.05, p.y + R * 0.2, R * 0.62, R * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ink(0.6);
      ctx.stroke();
    }
  }
  const m = at(0, o.look.beard ? -0.33 : -0.4);
  if (m.z > 0.02) {
    const w = clamp(m.z * 1.15, 0.45, 1);
    const open = f.mouthOpen;
    const hole = (rw: number, rh: number, y = 0) => {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(m.x, m.y + y, R * rw * w, R * rh, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#4a1420';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#e0566a';
      ctx.beginPath();
      ctx.ellipse(m.x, m.y + y + R * rh * 0.85, R * rw * 0.8 * w, R * rh * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(m.x - R * rw * w, m.y + y - R * rh, R * rw * 2 * w, R * rh * 0.42);
      ctx.restore();
      ink(0.6);
      ctx.stroke();
      ctx.restore();
    };
    const curve = (bend: number, half = 0.16) => {
      ink(0.75);
      ctx.beginPath();
      ctx.moveTo(m.x - R * half * w, m.y - R * bend * 0.5);
      ctx.quadraticCurveTo(m.x, m.y + R * bend, m.x + R * half * w, m.y - R * bend * 0.5);
      ctx.stroke();
    };
    const teeth = (half: number, h: number, smile: number) => {
      ctx.beginPath();
      ctx.moveTo(m.x - R * half * w, m.y - R * h * smile);
      ctx.quadraticCurveTo(m.x, m.y - R * h * (1 - smile), m.x + R * half * w, m.y - R * h * smile);
      ctx.quadraticCurveTo(m.x + R * half * 0.8 * w, m.y + R * h, m.x, m.y + R * h * (1 + smile * 0.4));
      ctx.quadraticCurveTo(m.x - R * half * 0.8 * w, m.y + R * h, m.x - R * half * w, m.y - R * h * smile);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ink(0.6);
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ink(0.24);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(m.x + i * R * half * 0.36 * w, m.y - R);
        ctx.lineTo(m.x + i * R * half * 0.36 * w, m.y + R);
        ctx.stroke();
      }
      ctx.restore();
    };
    if (open > 0.12 && f.mouth !== 'gasp') hole(0.1 + open * 0.07, 0.05 + open * 0.13, R * open * 0.03);
    else if (f.mouth === 'grin') teeth(0.3, 0.12, 0.9);
    else if (f.mouth === 'grit') teeth(0.2, 0.1, 0.12);
    else if (f.mouth === 'gasp') hole(0.12, 0.17, R * 0.04);
    else if (f.mouth === 'open') hole(0.24, 0.2, R * 0.02);
    else if (f.mouth === 'smile') curve(0.14, 0.18);
    else if (f.mouth === 'frown') curve(-0.13, 0.14);
    else if (f.mouth === 'worry') {
      ink(0.7);
      ctx.beginPath();
      ctx.moveTo(m.x - R * 0.15 * w, m.y + R * 0.03);
      ctx.bezierCurveTo(m.x - R * 0.07 * w, m.y - R * 0.12, m.x + R * 0.03 * w, m.y + R * 0.13, m.x + R * 0.15 * w, m.y - R * 0.03);
      ctx.stroke();
    } else curve(0.012, 0.085);
    if (look.moustache) {
      const y = m.y - R * 0.13;
      ctx.fillStyle = look.moustache;
      ctx.beginPath();
      ctx.moveTo(m.x, y - R * 0.05);
      ctx.bezierCurveTo(m.x + R * 0.14 * w, y - R * 0.13, m.x + R * 0.28 * w, y + R * 0.02, m.x + R * 0.4 * w, y - R * 0.07);
      ctx.bezierCurveTo(m.x + R * 0.34 * w, y + R * 0.14, m.x + R * 0.1 * w, y + R * 0.13, m.x, y + R * 0.04);
      ctx.bezierCurveTo(m.x - R * 0.1 * w, y + R * 0.13, m.x - R * 0.34 * w, y + R * 0.14, m.x - R * 0.4 * w, y - R * 0.07);
      ctx.bezierCurveTo(m.x - R * 0.28 * w, y + R * 0.02, m.x - R * 0.14 * w, y - R * 0.13, m.x, y - R * 0.05);
      ctx.fill();
      ink(0.4);
      ctx.stroke();
    }
  }
}

export function drawCharacter(ctx: CanvasRenderingContext2D, pose: Pose, look: Look, view: View, area: Area, o: { lightFrom?: number } = {}): void {
  const H0 = ctx.canvas.height;
  const M = ctx.canvas.width / area.w; // pixels per metre
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, H0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const px = (p: Vec3): P2 & { k: number } => {
    const q = view.project(p);
    return { x: (q.x - area.x) * M, y: H0 - (q.y - area.y) * M, k: q.k };
  };
  const b = pose.build;
  const skin = look.skin ?? '#fffaf6';
  const lit = (o.lightFrom ?? -1) < 0 ? -1 : 1;
  const depth = (p: Vec3) => dot(sub(p, pose.hips), view.n);
  const inkFor = (d: number) => (d < -0.035 ? FAR_INK : INK);
  const line = 0.0225 * M;
  const scale = px(pose.torsoTop).k;

  /** A limb is one smooth curve through its joint, ending exactly on the hand or foot. */
  const limb = (a: Vec3, mid: Vec3, end: Vec3, width: number, color: string) => {
    const A = px(a);
    const B = px(mid);
    const C = px(end);
    const cx = B.x * 1.4 - (A.x + C.x) * 0.2;
    const cy = B.y * 1.4 - (A.y + C.y) * 0.2;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * M * B.k;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.quadraticCurveTo(cx, cy, C.x, C.y);
    return C;
  };

  const drawLeg = (s: 'L' | 'R') => {
    const l = s === 'L' ? pose.legL : pose.legR;
    const f = s === 'L' ? pose.footL : pose.footR;
    const color = inkFor(depth(l.a) * 1.4 + depth(f.ankle) * 0.25);
    limb(l.a, l.mid, l.end, 0.042, color);
    const t = px(f.toe);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
  };
  const handFront = (s: 'L' | 'R') => {
    const a = s === 'L' ? pose.armL : pose.armR;
    return depth(a.end) + depth(a.a) * 0.8 > depth(pose.torsoTop) * 0.7 - 0.015;
  };
  const drawArm = (s: 'L' | 'R') => {
    const a = s === 'L' ? pose.armL : pose.armR;
    const color = handFront(s) ? INK : inkFor(depth(a.a) - 0.02);
    const h = limb(a.a, a.mid, a.end, 0.04, color);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 0.036 * M * h.k, 0, Math.PI * 2);
    ctx.fill();
  };

  // ------------------------------------------------------------ torso
  const hip = px(pose.hips);
  const top = px(pose.torsoTop);
  const drawTorso = () => {
    const phi = wrap(pose.torsoYaw - view.yaw);
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    const fat = 1 / Math.sqrt(pose.squash);
    const wide = (w: number, d: number) => Math.hypot(w * c, d * s) * M * scale * fat;
    const wb = wide(b.waist, b.depth * (b.waist / 0.165) * 1.12);
    const wt = wide(b.chest, b.depth * 0.86);
    const H = Math.max(0.12 * M, Math.hypot(top.x - hip.x, top.y - hip.y));
    ctx.save();
    ctx.translate(hip.x, hip.y);
    ctx.rotate(Math.atan2(top.x - hip.x, hip.y - top.y));
    const y0 = 0.035 * M;
    const y1 = -H - 0.02 * M;
    const path = () => {
      const r = wb * 0.62;
      ctx.beginPath();
      ctx.moveTo(-wt, y1 + wt * 0.6);
      ctx.quadraticCurveTo(-wt * 0.95, y1, 0, y1);
      ctx.quadraticCurveTo(wt * 0.95, y1, wt, y1 + wt * 0.6);
      ctx.bezierCurveTo(wb * 0.92, y1 + H * 0.5, wb, -H * 0.3, wb, y0 - r);
      ctx.quadraticCurveTo(wb, y0, wb - r, y0);
      ctx.lineTo(-wb + r, y0);
      ctx.quadraticCurveTo(-wb, y0, -wb, y0 - r);
      ctx.bezierCurveTo(-wb, -H * 0.3, -wb * 0.92, y1 + H * 0.5, -wt, y1 + wt * 0.6);
      ctx.closePath();
    };
    /** A spot on the clothing: angle around the body, and height from waist (0) to neck (1). */
    const at = (az: number, h: number) => {
      const w = lerp(wb, wt, Math.max(0, h) ** 1.3) * 0.98;
      return { x: w * Math.sin(phi + az), y: y0 + (y1 - y0) * h, z: Math.cos(phi + az) };
    };
    const strip = (az0: number, az1: number, h0: number, h1: number) => {
      const p0 = at(az0, h0);
      const p1 = at(az1, h0);
      if (Math.max(p0.z, p1.z, at((az0 + az1) / 2, h0).z) <= 0.02) return false;
      const q0 = at(az0, h1);
      const q1 = at(az1, h1);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(q1.x, q1.y);
      ctx.lineTo(q0.x, q0.y);
      ctx.closePath();
      return true;
    };
    const O = look.outfit;
    const base = O.color;
    const accent = O.accent ?? shade(base, -0.4);
    path();
    ctx.fillStyle = base;
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (O.pants) {
      ctx.fillStyle = O.pants;
      ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * 0.17, wb * 2.4, H);
    }
    const g = ctx.createLinearGradient(-wb * lit * -1, 0, wb * lit * -1, 0);
    // Light side first, shaded side last.
    g.addColorStop(0, 'rgba(20,10,50,0.42)');
    g.addColorStop(0.34, 'rgba(20,10,50,0.2)');
    g.addColorStop(0.5, 'rgba(20,10,50,0)');
    g.addColorStop(0.8, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,248,225,0.4)');
    ctx.lineWidth = line * 0.5;
    ctx.strokeStyle = INK;
    const dotAt = (az: number, h: number, r: number, col: string) => {
      const p = at(az, h);
      if (p.z < 0.1) return;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * M * Math.max(0.35, p.z), r * M, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const vee = (depthH: number, w: number, fill: string) => {
      const a = at(-w, 1.03);
      const z = at(0, 1 - depthH);
      const e = at(w, 1.03);
      if (z.z < -0.15) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(z.x, z.y);
      ctx.lineTo(e.x, e.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    const seam = (az: number, h0: number, h1: number) => {
      const p = at(az, h0);
      const q = at(az, h1);
      if (p.z < 0.05) return;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    };
    if (O.style === 'stripes' || O.style === 'vest') {
      ctx.fillStyle = accent;
      const bands = O.style === 'vest' ? [0.34, 0.6] : [0.2, 0.4, 0.6, 0.8];
      for (const h of bands) ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * h - 0.02 * M, wb * 2.4, 0.045 * M);
      if (O.style === 'vest') seam(0, 0, 1);
    }
    if (O.style === 'hoodie') {
      if (strip(-0.75, 0.75, 0.16, 0.42)) {
        ctx.fillStyle = shade(base, -0.12);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 0.62;
      seam(-0.22, 0.98, 0.7);
      seam(0.22, 0.98, 0.74);
    }
    if (O.style === 'polo') {
      vee(0.12, 0.6, accent);
      seam(0, 0.9, 0.74);
      dotAt(0, 0.8, 0.011, '#ffffff');
    }
    if (O.style === 'shirt' || O.style === 'kurta') {
      vee(0.16, 0.55, '#ffffff');
      seam(0, 0.84, O.style === 'kurta' ? 0.5 : 0);
      for (const h of [0.7, 0.56, 0.42]) dotAt(0.12, h, 0.012, accent);
    }
    if (O.style === 'suit') {
      vee(0.42, 0.75, '#ffffff');
      const t = at(0, 0.97);
      const e = at(0, 0.62);
      if (t.z > 0.05) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = line * 0.95;
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(e.x, e.y);
        ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = line * 0.5;
      }
      for (const h of [0.46, 0.3]) dotAt(0.16, h, 0.015, INK);
    }
    if (O.style === 'labcoat' || O.style === 'jacket') {
      // Open front showing the shirt underneath.
      if (strip(-0.3, 0.3, -0.05, 1.05)) {
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.stroke();
      }
      for (const s of [-1, 1]) {
        const a = at(s * 0.3, 1);
        const m = at(s * 0.78, 0.8);
        const e = at(s * 0.3, 0.62);
        if (m.z < 0.05) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(m.x, m.y);
        ctx.lineTo(e.x, e.y);
        ctx.closePath();
        ctx.fillStyle = shade(base, O.style === 'jacket' ? 0.12 : -0.08);
        ctx.fill();
        ctx.stroke();
      }
      if (O.style === 'labcoat' && strip(0.6, 1.05, 0.4, 0.56)) ctx.stroke();
    }
    if (O.style === 'armor') {
      for (const h of [0.08, 0.28, 0.48, 0.68]) {
        ctx.fillStyle = shade(base, h * 0.25);
        ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * (h + 0.17), wb * 2.4, 0.075 * M);
        ctx.beginPath();
        ctx.moveTo(-wb * 1.2, y0 + (y1 - y0) * h);
        ctx.lineTo(wb * 1.2, y0 + (y1 - y0) * h);
        ctx.stroke();
        for (let i = 0; i < 12; i++) dotAt((i / 12) * Math.PI * 2, h + 0.09, 0.011, accent);
      }
    }
    if (O.style === 'uniform') {
      seam(0, 0.2, 1);
      vee(0.12, 0.6, shade(base, -0.25));
      ctx.fillStyle = INK;
      ctx.fillRect(-wb * 1.2, y0 + (y1 - y0) * 0.24, wb * 2.4, 0.045 * M);
      for (const h of [0.78, 0.62, 0.46]) dotAt(0.1, h, 0.011, accent);
      dotAt(0.62, 0.72, 0.026, accent);
      if (strip(-0.85, -0.4, 0.58, 0.7)) ctx.stroke();
    }
    if (O.style === 'overalls') {
      ctx.fillStyle = accent;
      ctx.fillRect(-wb * 1.2, y1 - 4, wb * 2.4, (y0 - y1) * 0.64 + 4);
      ctx.strokeRect(-wb * 1.3, y1 - 40, wb * 2.6, (y0 - y1) * 0.64 + 40);
      if (strip(-0.6, 0.6, 0.34, 0.72)) {
        ctx.fillStyle = base;
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = base;
      ctx.lineWidth = line * 1.6;
      for (const az of [-0.5, 0.5, Math.PI - 0.5, Math.PI + 0.5]) seam(az, 0.36, 1.02);
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * 0.5;
      dotAt(-0.5, 0.7, 0.014, '#f2c33d');
      dotAt(0.5, 0.7, 0.014, '#f2c33d');
    }
    if (O.style === 'sash') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      const s = Math.cos(phi) >= 0 ? 1 : -1;
      ctx.moveTo(-wb * s, y1 + H * 0.08);
      ctx.lineTo(-wb * s, y1 + H * 0.26);
      ctx.lineTo(wb * s, y0 - H * 0.08);
      ctx.lineTo(wb * s, y0 - H * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (O.style === 'apron') {
      if (strip(-0.95, 0.95, -0.02, 0.72)) {
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.stroke();
      }
      seam(-0.8, 0.72, 1);
      seam(0.8, 0.72, 1);
      if (strip(-0.42, 0.42, 0.18, 0.4)) ctx.stroke();
    }
    ctx.fillStyle = g;
    ctx.fillRect(-wb * 1.3, y1 - 20, wb * 2.6, H * 1.3);
    ctx.fillStyle = 'rgba(15,8,30,0.26)';
    ctx.beginPath();
    ctx.ellipse(0, y1 + 0.015 * M, wt * 1.2, 0.06 * M, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    path();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke();
    ctx.restore();
  };

  // ------------------------------------------------------------ head
  const drawHead = () => {
    const c0 = px(pose.headCenter);
    const real = wrap(pose.headYaw - view.yaw);
    // Cartoon faces stay turned a little toward the viewer, so both eyes read for longer.
    const mag = Math.abs(real);
    const phi = Math.sign(real) * (mag < 1.9 ? mag * 0.7 : 1.33 + ((mag - 1.9) * (Math.PI - 1.33)) / (Math.PI - 1.9));
    const pop = 1 + pose.headPop;
    const R = b.head * M * scale * pop;
    const rx = R * 0.985;
    const ry = R;
    const pitch = pose.headPitch;
    ctx.save();
    ctx.translate(c0.x, c0.y);
    ctx.rotate(Math.sin(real) * pitch * 0.75 + pose.headRoll * Math.cos(real) * -1);
    const nod = pitch * Math.cos(real) * 0.8;
    /** A spot on the head: azimuth from the nose, elevation from the ears. */
    const at = (az: number, el: number, r = 1) => {
      const a = phi + az;
      const e = el - nod * Math.cos(az);
      return { x: rx * r * Math.cos(e) * Math.sin(a), y: -ry * r * Math.sin(e), z: Math.cos(e) * Math.cos(a) };
    };
    const oval = () => {
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    };
    /** Everything above a line around the head, as the viewer sees it. */
    const above = (edge: (az: number) => number, r: number, wobble?: (i: number) => number) => {
      ctx.beginPath();
      const n = 36;
      let first: P2 | null = null;
      let last: P2 = { x: 0, y: 0 };
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / n;
        const p = at(wrap(a - phi), edge(wrap(a - phi)) + (wobble ? wobble(i) : 0), r);
        if (first) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y), (first = p);
        last = p;
      }
      const a1 = Math.atan2(last.y / ry, last.x / rx);
      const a0 = Math.atan2(first!.y / ry, first!.x / rx);
      ctx.ellipse(0, 0, rx * r, ry * r, 0, a1, a0 <= a1 ? a0 : a0 - Math.PI * 2, true);
      ctx.closePath();
    };
    const inked = (fill: string, w = 0.85) => {
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * w;
      ctx.stroke();
    };
    const H = look.hair;
    const back = Math.cos(phi) < 0;

    // Hair and hat parts behind the head
    if (H.style === 'afro') {
      ctx.beginPath();
      for (let i = 0; i <= 44; i++) {
        const a = (i / 44) * Math.PI * 2;
        const r = R * (1.3 + 0.05 * Math.sin(i * 2.9));
        ctx.lineTo(Math.cos(a) * r, -R * 0.22 + Math.sin(a) * r * 0.95);
      }
      ctx.closePath();
      inked(H.color);
    }
    if (H.style === 'ponytail' && !back) drawTail(at, R, H.color, inked);
    if (H.style === 'bun' || H.style === 'long') {
      const p = at(Math.PI, H.style === 'bun' ? 1.0 : -0.35, H.style === 'bun' ? 1.2 : 1);
      if (!back) {
        ctx.beginPath();
        if (H.style === 'bun') ctx.arc(p.x + pose.hairLag * R * 0.15, p.y, R * 0.3, 0, Math.PI * 2);
        else ctx.ellipse(p.x * 0.45, R * 0.42, R * 0.92, R * 0.95, 0, 0, Math.PI * 2);
        inked(H.color);
      }
    }

    oval();
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const g = ctx.createRadialGradient(lit * R * 0.32, -R * 0.3, R * 0.5, lit * R * 0.1, -R * 0.08, R * 1.22);
    g.addColorStop(0, 'rgba(150,120,170,0)');
    g.addColorStop(0.66, 'rgba(160,125,165,0.07)');
    g.addColorStop(1, 'rgba(110,80,140,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(-R * 1.1, -R * 1.1, R * 2.2, R * 2.2);
    paintFace(ctx, { face: pose.face, look, at, R, line, lit });
    if (H.style !== 'none') {
      const wave = H.style === 'curly' ? (i: number) => Math.sin(i * 1.9) * 0.09 : (i: number) => Math.sin(i * 1.3) * 0.025;
      const front = H.style === 'bald' ? 1.25 : 0.62;
      const edge = (az: number) => {
        const a = Math.abs(az);
        const side = H.style === 'long' ? -0.5 : -0.12;
        return a < 0.75 ? front : a < 1.35 ? lerp(front, side, (a - 0.75) / 0.6) : lerp(side, -0.55, clamp((a - 1.35) / 0.7, 0, 1));
      };
      if (H.style === 'bald') {
        ctx.fillStyle = H.color;
        for (const az of [-1.75, 1.75, Math.PI]) {
          const p = at(az, 0.02);
          if (p.z < -0.35) continue;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, R * (az === Math.PI ? 0.8 : 0.24), R * 0.3, 0, 0, Math.PI * 2);
          inked(H.color, 0.6);
        }
      } else {
        above(edge, 1, wave);
        inked(H.color, 0.6);
        ctx.strokeStyle = shade(H.color, 0.22);
        ctx.lineWidth = line * 0.35;
        for (const az of [-0.7, -0.2, 0.35]) {
          const p = at(az, 0.95);
          const q = at(az + 0.12, 0.74);
          if (p.z < 0) continue;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
    oval();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 1.12;
    ctx.stroke();
    if (H.style === 'bun' && back) {
      const p = at(Math.PI, 0.8, 1.05);
      ctx.beginPath();
      ctx.arc(p.x, p.y, R * 0.3, 0, Math.PI * 2);
      inked(H.color);
    }
    if (H.style === 'spiky') {
      ctx.beginPath();
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI * (0.08 + (0.84 * i) / n);
        ctx.lineTo(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98);
        if (i === n) break;
        const m = a - (Math.PI * 0.42) / n;
        ctx.lineTo(Math.cos(m + 0.06) * R * 1.3, Math.sin(m + 0.06) * R * 1.3);
      }
      const inner = Math.PI * 0.08;
      ctx.ellipse(0, 0, R * 0.9, R * 0.78, 0, -Math.PI + inner, -inner, false);
      ctx.closePath();
      inked(H.color, 0.8);
    }
    if (H.style === 'ponytail' && back) drawTail(at, R, H.color, inked);
    drawHat(at, above, inked, R, phi);
    if (look.headset) {
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.05, R * 1.07, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = INK;
      ctx.lineWidth = line * 2;
      ctx.stroke();
      for (const s of [-1, 1]) {
        const p = at(s * 1.5, 0.02, 1.02);
        if (p.z < -0.25) continue;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, R * 0.13, R * 0.22, 0, 0, Math.PI * 2);
        inked('#3c4660', 0.8);
      }
    }
    drawSweat(R);
    ctx.restore();
  };

  const drawTail = (at: At, R: number, color: string, inked: (fill: string, w?: number) => void) => {
    const p = at(Math.PI, 0.35, 1.02);
    const swing = p.x + Math.sign(p.x || 1) * R * 0.22 + pose.hairLag * R * 0.5;
    ctx.beginPath();
    ctx.moveTo(p.x - R * 0.1, p.y - R * 0.12);
    ctx.quadraticCurveTo(swing + R * 0.3 * Math.sign(p.x || 1), p.y + R * 0.1, swing, p.y + R * 1.05);
    ctx.quadraticCurveTo(swing - R * 0.32 * Math.sign(p.x || 1), p.y + R * 0.5, p.x - R * 0.12 * Math.sign(p.x || 1), p.y + R * 0.16);
    ctx.closePath();
    inked(color, 0.85);
  };

  const drawHat = (
    at: At,
    above: (edge: (az: number) => number, r: number, wobble?: (i: number) => number) => void,
    inked: (fill: string, w?: number) => void,
    R: number,
    phi: number,
  ) => {
    const T = look.hat;
    if (T.style === 'none') return;
    const accent = T.accent ?? shade(T.color, -0.35);
    const tilt = pose.hairLag * 0.12;
    ctx.save();
    ctx.rotate(tilt);
    const band = (el0: number, el1: number, r: number, fill: string) => {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const p = at(wrap(-Math.PI / 2 + (Math.PI * i) / 24 - phi), el0, r);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      for (let i = 24; i >= 0; i--) {
        const p = at(wrap(-Math.PI / 2 + (Math.PI * i) / 24 - phi), el1, r);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      inked(fill, 0.75);
    };
    /** A flat brim seen slightly from above. */
    const brim = (el: number, r: number, fill: string) => {
      const y = at(0, el, 1).y * 0.5 + at(Math.PI, el, 1).y * 0.5;
      ctx.beginPath();
      ctx.ellipse(0, y, R * r, R * 0.17, 0, 0, Math.PI * 2);
      inked(fill, 0.9);
      return y;
    };
    const sheen = () => {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.ellipse(lit * R * 0.5, -R * 0.95, R * 0.26, R * 0.42, lit * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(10,5,30,0.24)';
      ctx.fillRect(lit < 0 ? R * 0.35 : -R * 1.5, -R * 2, R * 1.15, R * 3);
      ctx.restore();
    };
    if (T.style === 'cap') {
      const visor = () => {
        ctx.beginPath();
        const n = 14;
        for (let i = 0; i <= n; i++) {
          const p = at(-0.95 + (1.9 * i) / n, 0.56, 1.03);
          if (i) ctx.lineTo(p.x, p.y);
          else ctx.moveTo(p.x, p.y);
        }
        for (let i = n; i >= 0; i--) {
          const a = -0.95 + (1.9 * i) / n;
          const p = at(a, 0.45, 1.1 + 0.52 * Math.cos(a * 1.35));
          ctx.lineTo(p.x, p.y + Math.max(0, p.z) * R * 0.02);
        }
        ctx.closePath();
        inked(accent, 0.9);
      };
      if (Math.cos(phi) < 0) visor();
      above(() => 0.56, 1.05);
      inked(T.color, 1);
      above(() => 0.56, 1.05);
      sheen();
      if (Math.cos(phi) >= 0) visor();
    } else if (T.style === 'beanie') {
      above(() => 0.45, 1.06);
      inked(T.color, 1);
      ctx.save();
      above(() => 0.45, 1.06);
      ctx.clip();
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 0.35;
      for (let i = 0; i < 16; i++) {
        const az = (i / 16) * Math.PI * 2;
        const p = at(az, 0.45, 1.06);
        if (p.z < 0) continue;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x * 0.8, -R * 0.95, 0, -R * 1.08);
        ctx.stroke();
      }
      ctx.restore();
      band(0.36, 0.6, 1.08, shade(T.color, 0.1));
    } else if (T.style === 'bowler') {
      above(() => 0.52, 1.14);
      inked(T.color, 1);
      above(() => 0.52, 1.14);
      sheen();
      band(0.5, 0.66, 1.13, accent);
      brim(0.5, 1.32, T.color);
    } else if (T.style === 'tophat') {
      const y = brim(0.55, 1.3, accent);
      ctx.beginPath();
      ctx.moveTo(-R * 0.74, y - R * 0.02);
      ctx.lineTo(-R * 0.8, y - R * 0.98);
      ctx.quadraticCurveTo(0, y - R * 1.12, R * 0.8, y - R * 0.98);
      ctx.lineTo(R * 0.74, y - R * 0.02);
      ctx.quadraticCurveTo(0, y + R * 0.14, -R * 0.74, y - R * 0.02);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      ctx.beginPath();
      ctx.moveTo(-R * 0.745, y - R * 0.04);
      ctx.quadraticCurveTo(0, y + R * 0.12, R * 0.745, y - R * 0.04);
      ctx.lineTo(R * 0.76, y - R * 0.24);
      ctx.quadraticCurveTo(0, y - R * 0.08, -R * 0.76, y - R * 0.24);
      ctx.closePath();
      inked(accent, 0.7);
    } else if (T.style === 'police') {
      above(() => 0.5, 1.02);
      inked(accent, 0.9);
      const y = at(0, 0.62, 1).y;
      ctx.beginPath();
      ctx.moveTo(-R * 0.86, y);
      ctx.quadraticCurveTo(-R * 1.24, y - R * 0.3, -R * 1.02, y - R * 0.46);
      ctx.quadraticCurveTo(0, y - R * 0.78, R * 1.02, y - R * 0.46);
      ctx.quadraticCurveTo(R * 1.24, y - R * 0.3, R * 0.86, y);
      ctx.quadraticCurveTo(0, y + R * 0.16, -R * 0.86, y);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      band(0.42, 0.56, 1.03, accent);
      const p = at(0, 0.82, 1.04);
      if (p.z > -0.1) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, R * 0.12, 0, Math.PI * 2);
        inked('#f2c33d', 0.6);
      }
    } else if (T.style === 'cowboy') {
      const y = at(0, 0.55, 1).y * 0.5 + at(Math.PI, 0.55, 1).y * 0.5;
      ctx.beginPath();
      ctx.moveTo(-R * 1.55, y - R * 0.2);
      ctx.quadraticCurveTo(0, y + R * 0.42, R * 1.55, y - R * 0.2);
      ctx.quadraticCurveTo(R * 0.9, y - R * 0.12, 0, y - R * 0.12);
      ctx.quadraticCurveTo(-R * 0.9, y - R * 0.12, -R * 1.55, y - R * 0.2);
      ctx.closePath();
      inked(T.color, 1);
      ctx.beginPath();
      ctx.moveTo(-R * 0.82, y + R * 0.02);
      ctx.bezierCurveTo(-R * 0.86, y - R * 0.7, -R * 0.5, y - R * 0.86, 0, y - R * 0.62);
      ctx.bezierCurveTo(R * 0.5, y - R * 0.86, R * 0.86, y - R * 0.7, R * 0.82, y + R * 0.02);
      ctx.quadraticCurveTo(0, y + R * 0.2, -R * 0.82, y + R * 0.02);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      ctx.beginPath();
      ctx.moveTo(-R * 0.82, y);
      ctx.quadraticCurveTo(0, y + R * 0.18, R * 0.82, y);
      ctx.lineTo(R * 0.83, y - R * 0.16);
      ctx.quadraticCurveTo(0, y + R * 0.02, -R * 0.83, y - R * 0.16);
      ctx.closePath();
      inked(accent, 0.6);
    } else if (T.style === 'hardhat') {
      above(() => 0.46, 1.12);
      inked(T.color, 1);
      above(() => 0.46, 1.12);
      sheen();
      const p = at(0, 0.5, 1.12);
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 2.2;
      ctx.beginPath();
      ctx.moveTo(p.x * 0.6, p.y - R * 0.12);
      ctx.quadraticCurveTo(p.x * 0.4, -R * 1.1, 0, -R * 1.1);
      ctx.stroke();
      brim(0.44, 1.2, T.color);
    } else if (T.style === 'crown') {
      ctx.beginPath();
      const y = at(0, 0.62, 1).y;
      ctx.moveTo(-R * 0.76, y);
      for (let i = 0; i <= 4; i++) {
        ctx.lineTo(-R * 0.84 + i * R * 0.42, y - R * 0.66);
        if (i < 4) ctx.lineTo(-R * 0.63 + i * R * 0.42, y - R * 0.34);
      }
      ctx.lineTo(R * 0.76, y);
      ctx.quadraticCurveTo(0, y + R * 0.2, -R * 0.76, y);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      for (const az of [-0.7, 0, 0.7]) {
        const p = at(az, 0.72, 1);
        if (p.z < 0.05) continue;
        ctx.beginPath();
        ctx.arc(p.x, y - R * 0.1, R * 0.075, 0, Math.PI * 2);
        inked(accent, 0.5);
      }
    } else if (T.style === 'chef') {
      const y = at(0, 0.6, 1).y;
      ctx.beginPath();
      ctx.moveTo(-R * 0.76, y - R * 0.2);
      ctx.bezierCurveTo(-R * 1.5, y - R * 0.5, -R * 0.95, y - R * 1.15, -R * 0.42, y - R * 0.95);
      ctx.bezierCurveTo(-R * 0.2, y - R * 1.35, R * 0.2, y - R * 1.35, R * 0.42, y - R * 0.95);
      ctx.bezierCurveTo(R * 0.95, y - R * 1.15, R * 1.5, y - R * 0.5, R * 0.76, y - R * 0.2);
      ctx.closePath();
      inked(T.color, 1);
      sheen();
      band(0.5, 0.82, 1.02, shade(T.color, -0.06));
    } else if (T.style === 'headband') {
      band(0.42, 0.62, 1.03, T.color);
      const p = at(Math.PI, 0.5, 1.03);
      if (Math.abs(p.x) > R * 0.25 || p.z > 0) {
        const s = Math.sign(p.x || 1);
        for (const k of [0.15, 0.42]) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo(p.x + s * R * 0.3, p.y + R * k * 0.4, p.x + s * R * (0.55 + pose.hairLag * 0.3), p.y + R * k);
          ctx.lineTo(p.x + s * R * 0.42, p.y + R * (k + 0.13));
          ctx.closePath();
          inked(T.color, 0.6);
        }
      }
    } else if (T.style === 'turban') {
      above((az) => 0.4 + 0.12 * Math.cos(az), 1.13);
      inked(T.color, 1);
      ctx.save();
      above((az) => 0.4 + 0.12 * Math.cos(az), 1.13);
      ctx.clip();
      ctx.strokeStyle = accent;
      ctx.lineWidth = line * 0.45;
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const p = at(s * 1.4, 0.45 + i * 0.2, 1.12);
          const q = at(0, 0.75 + i * 0.22, 1.12);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo((p.x + q.x) / 2, Math.min(p.y, q.y) - R * 0.1, q.x, q.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  };

  const drawSweat = (R: number) => {
    const s = clamp(pose.face.sweat, 0, 1);
    if (s < 0.05) return;
    const x = lit * R * 0.74;
    const y = -R * 0.2 + ((pose.frame * 0.012) % 0.3) * R;
    ctx.beginPath();
    ctx.moveTo(x, y - R * 0.17 * s);
    ctx.quadraticCurveTo(x + R * 0.12 * s, y + R * 0.02, x, y + R * 0.1 * s);
    ctx.quadraticCurveTo(x - R * 0.12 * s, y + R * 0.02, x, y - R * 0.17 * s);
    ctx.fillStyle = '#8fd4ff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 0.5;
    ctx.stroke();
  };

  // ------------------------------------------------------------ back to front
  const legs: ('L' | 'R')[] = depth(pose.legL.a) + depth(pose.footL.ankle) * 0.2 < depth(pose.legR.a) + depth(pose.footR.ankle) * 0.2 ? ['L', 'R'] : ['R', 'L'];
  const arms: ('L' | 'R')[] = depth(pose.armL.end) < depth(pose.armR.end) ? ['L', 'R'] : ['R', 'L'];
  for (const s of arms) if (!handFront(s)) drawArm(s);
  for (const s of legs) drawLeg(s);
  drawTorso();
  drawHead();
  for (const s of arms) if (handFront(s)) drawArm(s);
}
