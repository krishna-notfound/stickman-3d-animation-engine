/** Demos and reference sheets. Remotion is used only here, never inside src/engine. */
import React from 'react';
import { Composition, Folder } from 'remotion';
import { Actions, CastSheet, GALLERY_FRAMES, Turnaround } from './sheets/Sheets';

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="Sheets">
      <Composition id="Cast" component={CastSheet} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} />
      <Composition id="Turnaround" component={Turnaround} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} />
      <Composition id="Actions" component={Actions} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} />
    </Folder>
  </>
);
