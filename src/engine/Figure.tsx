/** One component for both styles, and the setting that chooses between them. */
import React, { createContext, useContext, useMemo } from 'react';
import type { Actor } from './actor';
import { SmokePuffs } from './Smoke';
import { Weapons } from './fight/blades/DrawWeapons';
import { Character, StageContext, useStage, type CharacterProps } from './Character';
import { Character3D } from './Character3D';
import type { Art } from './draw';
import { Beast } from './animals/Beast';
import { Creature } from './animals/creature';

export type FigureStyle = '2d' | '3d';
const StyleContext = createContext<FigureStyle | null>(null);

/** Everything inside uses this style, including objects in hands. `art` sets outline, limbs and shading for everyone. */
export const FigureSettings: React.FC<{ style?: FigureStyle; art?: Art; children: React.ReactNode }> = ({ style, art, children }) => {
  const stage = useStage();
  const outer = useContext(StyleContext);
  const value = useMemo(() => ({ ...stage, art: { ...stage.art, ...art } }), [stage, art]);
  const inner = <StyleContext.Provider value={style ?? outer}>{children}</StyleContext.Provider>;
  return art ? <StageContext.Provider value={value}>{inner}</StageContext.Provider> : inner;
};

/** The style for an actor: its own prop first, then the actor, then the nearest setting, then the stage. */
export function useFigureStyle(actor?: { style?: FigureStyle }, style?: FigureStyle): FigureStyle {
  const near = useContext(StyleContext);
  const stage = useStage();
  return style ?? actor?.style ?? near ?? stage.style ?? '2d';
}

/** A character or an animal in either style: `<Figure actor={hero} frame={f} style="3d" />`. */
export const Figure: React.FC<Omit<CharacterProps, 'actor'> & { actor: Actor | Creature; style?: FigureStyle }> = ({ style, actor, ...props }) => {
  const usual = useFigureStyle(actor, style), kind = !(actor instanceof Creature) && actor.closeAt?.(props.frame) ? '3d' : usual;
  if (actor instanceof Creature) return <Beast animal={actor} frame={props.frame} style={kind} tint={props.tint} shadow={props.shadow} light={props.light} />;
  const body = kind === '3d' ? <Character3D {...props} actor={actor} /> : <Character {...props} actor={actor} />;
  // A weapon that is worn and drawn with `draws()` is in the hand without another component.
  const drawn = actor.look.carry?.length || actor.wears().loose.length ? actor.wears().shown(props.frame) : [];
  if (!drawn.length && !actor.smokes.length) return body;
  const hidden = actor.hidden(props.frame);
  return <>
    {!hidden && body}
    {drawn.length > 0 && <Weapons of={hidden ? drawn.filter((t) => actor.wears().loose.includes(t)) : drawn} frame={props.frame} style={kind} shadow={props.shadow ?? true} />}
    {actor.smokes.map((s, i) => <SmokePuffs key={i} of={s} frame={props.frame} />)}
  </>;
};
