/** Demos and reference sheets. Remotion is used only here, never inside src/engine. */
import React from 'react';
import { Composition, Folder } from 'remotion';
import { Actions, CastSheet, GALLERY_FRAMES, Turnaround } from './sheets/Sheets';
import { Heads } from './sheets/Studio';
import { Pairs, Solo } from './sheets/Acting';

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="Sheets">
      <Composition id="Cast" component={CastSheet} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Cast3D" component={CastSheet} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Turnaround" component={Turnaround} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Turnaround3D" component={Turnaround} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Actions" component={Actions} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Actions3D" component={Actions} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Heads" component={Heads} width={1600} height={900} fps={30} durationInFrames={90} defaultProps={{ solid: true, who: 'chaiwala,king,raju', angle: 0.4 }} />
      {(['2d', '3d'] as const).map((style) => (
        <React.Fragment key={style}>
          <Composition id={`Solo-${style}`} component={Solo} width={1920} height={720} fps={30} durationInFrames={120} defaultProps={{ style }} />
          <Composition id={`Pairs-${style}`} component={Pairs} width={1920} height={720} fps={30} durationInFrames={120} defaultProps={{ style }} />
        </React.Fragment>
      ))}
    </Folder>
  </>
);
