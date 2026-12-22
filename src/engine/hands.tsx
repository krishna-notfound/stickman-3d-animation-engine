/** Objects held in hands. In 3D they sit in the real hand; in 2D they stand just in front of the card. */
import React from 'react';
import { toolAngle, type Actor, type Give, type Side, type Strike, type Throw } from './actor';
import { onCard, useStage } from './Character';
import { useFigureStyle, type FigureStyle } from './Figure';
import { add, mul, type Vec3 } from './math';
import { solidHand } from './solid/limbs';

export interface HeldProps {
  actor: Actor;
  frame: number;
  camera?: Vec3;
  /** Moves the object, in metres: right, up and toward the camera in 2D; world directions in 3D. */
  offset?: Vec3;
  style?: FigureStyle;
  children: React.ReactNode;
}

/** World position of a hand as it is drawn. In 3D a hand resting on a round belly lies on it, not inside it. */
export const handAt = (actor: Actor, frame: number, side: Side, style: FigureStyle): Vec3 =>
  style === '3d' ? solidHand(actor.pose(frame), side) : actor.handPoint(frame, side);

/**
 * Attach any 3D object to a hand. Draw it upright with the grip at the origin and its front toward +Z.
 * In 2D it faces the camera; in 3D it turns with the character, unless `face="camera"`.
 */
export const InHand: React.FC<HeldProps & { side: Side; face?: 'body' | 'camera' }> = ({ actor, frame, side, camera: own, offset = [0, 0, 0], style, face = 'body', children }) => {
  const stage = useStage();
  const kind = useFigureStyle(actor, style);
  const camera = own ?? stage.camera;
  const p = handAt(actor, frame, side, kind);
  const root = actor.rootAt(frame);
  const view = Math.atan2(camera[0] - root[0], camera[2] - root[2]);
  const yaw = actor.pose(frame).torsoYaw;
  const at: Vec3 = [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]];
  if (kind === '3d') {
    // When drinking, the top of the object tips back toward the mouth.
    return (
      <group position={at} rotation={[0, face === 'camera' ? view : yaw, 0]}>
        <group rotation={[-1.75 * actor.tipAt(frame, side), 0, 0]}>{children}</group>
      </group>
    );
  }
  const tip = actor.tipAt(frame, side) * (Math.sin(yaw - view) < 0 ? -1.75 : 1.75);
  return (
    <group {...onCard(actor, frame, camera, at)}>
      <group rotation={[0, view, 0]}><group rotation={[0, 0, tip]}>{children}</group></group>
    </group>
  );
};

/** An object passed with `give()`: in the giver's hand first, in the taker's hand after. */
export const Handed: React.FC<{ from: Actor; to: Actor; frame: number; give: Give; style?: FigureStyle; children: React.ReactNode }> = ({ from, to, frame, give, style, children }) =>
  frame < give.take
    ? <InHand actor={from} frame={frame} side={give.from} style={style}>{children}</InHand>
    : <InHand actor={to} frame={frame} side={give.side} style={style}>{children}</InHand>;

/**
 * A tool for `strike()`. Draw it standing upright with the grip at the origin; it follows the
 * hand and swings by itself. Anything that points forward, like an axe blade, goes on the +X side.
 */
export const HeldTool: React.FC<{ actor: Actor; frame: number; strike: Strike; style?: FigureStyle; children: React.ReactNode }> = ({ actor, frame, strike, style, children }) => {
  const stage = useStage();
  const kind = useFigureStyle(actor, style);
  const yaw = actor.pose(frame).yaw;
  const lean = toolAngle(strike, frame);
  if (kind === '3d') {
    return (
      <group position={handAt(actor, frame, strike.side, '3d')} rotation={[0, yaw - Math.PI / 2, 0]}>
        <group rotation={[0, 0, -lean]}>{children}</group>
      </group>
    );
  }
  const view = Math.atan2(stage.camera[0] - actor.rootAt(frame)[0], stage.camera[2] - actor.rootAt(frame)[2]);
  // Lean toward wherever the character faces, as seen by the camera.
  return (
    <InHand actor={actor} frame={frame} side={strike.side} style="2d">
      <group rotation={[0, 0, -lean * Math.sin(yaw - view)]}>{children}</group>
    </InHand>
  );
};

/** An object held in both hands, for `carry()`. Its centre is at the origin, its front toward +Z. */
export const Carried: React.FC<HeldProps> = ({ actor, frame, camera: own, offset = [0, 0, 0], style, children }) => {
  const stage = useStage();
  const kind = useFigureStyle(actor, style);
  const p = mul(add(handAt(actor, frame, 'L', kind), handAt(actor, frame, 'R', kind)), 0.5);
  const at: Vec3 = [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]];
  const where = kind === '3d' ? { position: at } : onCard(actor, frame, own ?? stage.camera, at);
  return <group {...where}><group rotation={[0, actor.pose(frame).torsoYaw, 0]}>{children}</group></group>;
};

/** An object thrown with `throwAt()`: in the hand, then flying, then resting where it landed. */
export const Thrown: React.FC<{ actor: Actor; frame: number; toss: Throw; spin?: number; style?: FigureStyle; children: React.ReactNode }> = ({ actor, frame, toss, spin = 0.35, style, children }) => {
  const kind = useFigureStyle(actor, style);
  if (frame <= toss.release) return <InHand actor={actor} frame={frame} side={toss.side} style={style}>{children}</InHand>;
  if (toss.caught && frame >= toss.land) return <InHand actor={toss.caught.by} frame={frame} side={toss.caught.side} style={style}>{children}</InHand>;
  const t = Math.min(frame, toss.land);
  return <group position={toss.at(frame, kind === '3d' ? handAt(actor, toss.release, toss.side, '3d') : undefined)} rotation={[(t - toss.release) * spin, 0, 0]}>{children}</group>;
};
