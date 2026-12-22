/** One component for both styles, and the setting that chooses between them. */
import React, { createContext, useContext, useMemo } from 'react';
import type { Actor } from './actor';
import { Character, StageContext, useStage, type CharacterProps } from './Character';
import { Character3D } from './Character3D';
import type { Art } from './draw';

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
export function useFigureStyle(actor?: Actor, style?: FigureStyle): FigureStyle {
  const near = useContext(StyleContext);
  const stage = useStage();
  return style ?? actor?.style ?? near ?? stage.style ?? '2d';
}

/** A character in either style: `<Figure actor={hero} frame={f} style="3d" />`. */
export const Figure: React.FC<CharacterProps & { style?: FigureStyle }> = ({ style, ...props }) =>
  useFigureStyle(props.actor, style) === '3d' ? <Character3D {...props} /> : <Character {...props} />;
