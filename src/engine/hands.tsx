/** Objects held in hands. In 3D they sit in the real hand; in 2D they stand just in front of the card, or just behind it when the arm is behind the body. */
import React from 'react';
import { toolAngle, type Actor, type Give, type Side, type Strike, type Throw } from './actor';
import { onCard, useStage } from './Character';
import { heldBehind } from './draw';
import { useFigureStyle, type FigureStyle } from './Figure';
import { add, mul, ramp, type Vec3 } from './math';
import { solidHand } from './solid/limbs';
import { Gripped, type GripKind } from './held/Grip';
import { dressedFor } from './Character';
import { dressedArt } from './wear';

export interface HeldProps {
  actor: Actor;
  frame: number;
  camera?: Vec3;
  /** Moves the object, in metres: right, up and toward the camera in 2D; world directions in 3D. */
  offset?: Vec3;
  style?: FigureStyle;
  /** How the fingers take hold. Chosen from the thickness of the thing when left out; `false` draws none. */
  grip?: GripKind;
  /**
   * Only for drawn people. Before the body or behind it: by itself the thing goes with the arm, so a lamp in the far hand is hidden by
   * chest and head and never lies on the face. Say it when a thing must be seen all the same.
   */
  layer?: 'front' | 'behind';
  children: React.ReactNode;
}

/**
 * Says that a group goes with a person, or on a way of its own: whoever blurs quick movement moves it along between two frames, so that a thing
 * in a hand does not smear while the arm stands still. `frame` is the frame it was drawn at.
 */
export const goesWith = (way: { rootAt: (f: number) => Vec3 } | ((f: number) => Vec3), frame: number) => ({ goes: { way, frame } });

/** World position of a hand as it is drawn. In 3D a hand resting on a round belly lies on it, not inside it. */
export const handAt = (actor: Actor, frame: number, side: Side, style: FigureStyle): Vec3 =>
  style === '3d' ? solidHand(actor.pose(frame), side) : actor.handPoint(frame, side);

/**
 * Attach any 3D object to a hand. Draw it upright with the grip at the origin and its front toward +Z.
 * In 2D it faces the camera; in 3D it turns with the character, unless `face="camera"`.
 */
export const InHand: React.FC<HeldProps & { side: Side; face?: 'body' | 'camera'; /** 0 centres the thing on the hand, 1 lays it in the palm: used while it changes hands. */ settle?: number }> = ({ actor, frame, side, camera: own, offset = [0, 0, 0], style, face = 'body', grip = 'auto', layer, settle, children }) => {
  const stage = useStage();
  const pose = actor.pose(frame);
  const art = dressedArt(dressedFor(pose, actor.look), stage.art);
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
      <group position={at} rotation={[0, face === 'camera' ? view : yaw, 0]} userData={goesWith(actor, frame)}>
        <group rotation={[-1.75 * actor.tipAt(frame, side), 0, 0]}><Gripped kind={grip} pose={pose} side={side} hand={p} turn={face === 'camera' ? view : yaw} art={art} flat={false} settle={settle}>{children}</Gripped></group>
      </group>
    );
  }
  const tip = actor.tipAt(frame, side) * (Math.sin(yaw - view) < 0 ? -1.75 : 1.75);
  const behind = layer ? layer === 'behind' : heldBehind(pose, [side], camera);
  return (
    <group {...onCard(actor, frame, camera, at, behind)} userData={goesWith(actor, frame)}>
      <group rotation={[0, view, 0]}><group rotation={[0, 0, tip]}><Gripped kind={grip} pose={pose} side={side} hand={p} turn={view} art={art} flat>{children}</Gripped></group></group>
    </group>
  );
};

/** An object passed with `give()`: in the giver's hand first, in the taker's hand after. */
export const Handed: React.FC<{ from: Actor; to: Actor; frame: number; give: Give; style?: FigureStyle; layer?: HeldProps['layer']; children: React.ReactNode }> = ({ from, to, frame, give, style, layer, children }) =>
  frame < give.take
    ? <InHand actor={from} frame={frame} side={give.from} style={style} layer={layer} settle={1 - ramp(frame, give.take - 7, give.take - 1)}>{children}</InHand>
    : <InHand actor={to} frame={frame} side={give.side} style={style} layer={layer} settle={ramp(frame, give.take, give.take + 7)}>{children}</InHand>;

/**
 * A tool for `strike()`. Draw it standing upright with the grip at the origin; it follows the
 * hand and swings by itself. Anything that points forward, like an axe blade, goes on the +X side.
 */
export const HeldTool: React.FC<{ actor: Actor; frame: number; strike: Strike; style?: FigureStyle; grip?: GripKind; layer?: HeldProps['layer']; children: React.ReactNode }> = ({ actor, frame, strike, style, grip = 'handle', layer, children }) => {
  const stage = useStage();
  const kind = useFigureStyle(actor, style);
  const yaw = actor.pose(frame).yaw;
  const lean = toolAngle(strike, frame);
  if (kind === '3d') {
    return (
      <group position={handAt(actor, frame, strike.side, '3d')} rotation={[0, yaw - Math.PI / 2, 0]} userData={goesWith(actor, frame)}>
        <group rotation={[0, 0, -lean]}><Gripped kind={grip} pose={actor.pose(frame)} side={strike.side} hand={handAt(actor, frame, strike.side, '3d')} turn={yaw - Math.PI / 2} art={dressedArt(dressedFor(actor.pose(frame), actor.look), stage.art)} flat={false}>{children}</Gripped></group>
      </group>
    );
  }
  const view = Math.atan2(stage.camera[0] - actor.rootAt(frame)[0], stage.camera[2] - actor.rootAt(frame)[2]);
  // Lean toward wherever the character faces, as seen by the camera.
  return (
    <InHand actor={actor} frame={frame} side={strike.side} style="2d" grip={false} layer={layer}>
      <group rotation={[0, 0, -lean * Math.sin(yaw - view)]}><Gripped kind={grip} pose={actor.pose(frame)} side={strike.side} hand={actor.handPoint(frame, strike.side)} turn={view} art={dressedArt(dressedFor(actor.pose(frame), actor.look), stage.art)} flat>{children}</Gripped></group>
    </InHand>
  );
};

/** An object held in both hands, for `carry()`. Its centre is at the origin, its front toward +Z. */
export const Carried: React.FC<HeldProps> = ({ actor, frame, camera: own, offset = [0, 0, 0], style, grip = 'sides', layer, children }) => {
  const stage = useStage();
  const kind = useFigureStyle(actor, style);
  const p = mul(add(handAt(actor, frame, 'L', kind), handAt(actor, frame, 'R', kind)), 0.5);
  const at: Vec3 = [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]];
  const eye = own ?? stage.camera;
  // Seen from behind, a box before the chest is hidden by the back.
  const where = kind === '3d' ? { position: at } : onCard(actor, frame, eye, at, layer ? layer === 'behind' : heldBehind(actor.pose(frame), ['L', 'R'], eye));
  return <group {...where} userData={goesWith(actor, frame)}><group rotation={[0, actor.pose(frame).torsoYaw, 0]}><Gripped kind={grip} pose={actor.pose(frame)} side="R" hand={p} turn={actor.pose(frame).torsoYaw} art={dressedArt(dressedFor(actor.pose(frame), actor.look), stage.art)} flat={kind !== '3d'}>{children}</Gripped></group></group>;
};

/** An object thrown with `throwAt()`: in the hand, then flying, then resting where it landed. */
export const Thrown: React.FC<{ actor: Actor; frame: number; toss: Throw; spin?: number; style?: FigureStyle; layer?: HeldProps['layer']; children: React.ReactNode }> = ({ actor, frame, toss, spin = 0.35, style, layer, children }) => {
  const kind = useFigureStyle(actor, style);
  if (frame <= toss.release) return <InHand actor={actor} frame={frame} side={toss.side} style={style} layer={layer} settle={1 - ramp(frame, toss.release - 5, toss.release)}>{children}</InHand>;
  if (toss.caught && frame >= toss.land) return <InHand actor={toss.caught.by} frame={frame} side={toss.caught.side} style={style} layer={layer} settle={ramp(frame, toss.land, toss.land + 5)}>{children}</InHand>;
  const t = Math.min(frame, toss.land);
  const from = kind === '3d' ? handAt(actor, toss.release, toss.side, '3d') : undefined;
  return <group position={toss.at(frame, from)} rotation={[(t - toss.release) * spin, 0, 0]} userData={goesWith((f) => toss.at(f, from), frame)}>{children}</group>;
};
