/** Demos and reference sheets. Remotion is used only here, never inside src/engine. */
import React from 'react';
import { Composition, Folder } from 'remotion';
import { Hello } from './examples/Hello';
import { OwnCharacter } from './examples/OwnCharacter';
import { Family } from './examples/Family';
import { Friends } from './examples/Friends';
import { Crowd } from './examples/Crowd';
import { TwoStyles } from './examples/TwoStyles';
import { Invented } from './examples/Invented';
import { Actions, CastSheet, GALLERY_FRAMES, Turnaround } from './sheets/Sheets';
import { Heads, Options, Poses, Talking, Wardrobe } from './sheets/Studio';
import { Loose, Pairs, Solo } from './sheets/Acting';

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="Examples">
      <Composition id="Hello" component={Hello} width={960} height={960} fps={30} durationInFrames={120} />
      <Composition id="OwnCharacter" component={OwnCharacter} width={960} height={960} fps={30} durationInFrames={120} />
      <Composition id="Family" component={Family} width={1280} height={960} fps={30} durationInFrames={170} />
      <Composition id="Friends" component={Friends} width={960} height={960} fps={30} durationInFrames={120} />
      <Composition id="Crowd" component={Crowd} width={1280} height={720} fps={30} durationInFrames={120} defaultProps={{ count: 30, style: '3d' as const }} />
      <Composition id="TwoStyles" component={TwoStyles} width={1280} height={720} fps={30} durationInFrames={150} />
      <Composition id="Invented" component={Invented} width={1280} height={960} fps={30} durationInFrames={150} defaultProps={{ style: '3d' as const }} />
      <Composition id="Invented2D" component={Invented} width={1280} height={960} fps={30} durationInFrames={150} defaultProps={{ style: '2d' as const }} />
    </Folder>
    <Folder name="Speed">
      {([1, 10, 30] as const).flatMap((count) => (["2d", "3d"] as const).map((style) => (
        <Composition key={`${count}${style}`} id={`Speed-${count}-${style}`} component={Crowd} width={1080} height={1920} fps={30} durationInFrames={60} defaultProps={{ count, style }} />
      )))}
    </Folder>
    <Folder name="Sheets">
      <Composition id="Cast" component={CastSheet} width={1920} height={1320} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Cast3D" component={CastSheet} width={1920} height={1320} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Turnaround" component={Turnaround} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Turnaround3D" component={Turnaround} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Actions" component={Actions} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Actions3D" component={Actions} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Poses" component={Poses} width={1920} height={800} fps={30} durationInFrames={90} defaultProps={{ style: '3d' as const, side: 0 }} />
      <Composition id="PosesSide" component={Poses} width={1920} height={800} fps={30} durationInFrames={90} defaultProps={{ style: '3d' as const, side: 0.9 }} />
      <Composition id="Heads2" component={Heads} width={1600} height={900} fps={30} durationInFrames={90} defaultProps={{ solid: true, who: 'tycoon,elder,officer', angle: 0.9 }} />
      <Composition id="Heads3" component={Heads} width={1600} height={900} fps={30} durationInFrames={90} defaultProps={{ solid: true, who: 'chef,dancer,cowboy', angle: 0.2 }} />
      <Composition id="Heads" component={Heads} width={1600} height={900} fps={30} durationInFrames={90} defaultProps={{ solid: true, who: 'shopkeeper,king,student', angle: 0.4 }} />
      {(['2d', '3d'] as const).map((style) => (
        <React.Fragment key={style}>
          {[0, 1, 2].map((page) => <Composition key={page} id={`Wardrobe-${page + 1}-${style}`} component={Wardrobe} width={1920} height={1320} fps={30} durationInFrames={60} defaultProps={{ style, page }} />)}
          <Composition id={`Talking-${style}`} component={Talking} width={1920} height={990} fps={30} durationInFrames={40} defaultProps={{ style }} />
          {(['hair', 'hat', 'outfit'] as const).map((part) => <Composition key={part} id={`${part}-${style}`} component={Options} width={1920} height={1000} fps={30} durationInFrames={60} defaultProps={{ style, part, facing: 0.5 }} />)}
          {(['hair', 'hat', 'outfit'] as const).map((part) => <Composition key={part} id={`${part}-back-${style}`} component={Options} width={1920} height={1000} fps={30} durationInFrames={60} defaultProps={{ style, part, facing: 2.5 }} />)}
          <Composition id={`WardrobeBack-${style}`} component={Wardrobe} width={1920} height={1320} fps={30} durationInFrames={60} defaultProps={{ style, page: 1, back: true }} />
          <Composition id={`Loose-${style}`} component={Loose} width={1920} height={720} fps={30} durationInFrames={90} defaultProps={{ style }} />
          <Composition id={`Solo-${style}`} component={Solo} width={1920} height={720} fps={30} durationInFrames={120} defaultProps={{ style }} />
          <Composition id={`Pairs-${style}`} component={Pairs} width={1920} height={720} fps={30} durationInFrames={120} defaultProps={{ style }} />
        </React.Fragment>
      ))}
    </Folder>
  </>
);
