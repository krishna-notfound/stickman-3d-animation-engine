/** Demos and reference sheets. Remotion is used only here, never inside src/engine. */
import React from 'react';
import { Composition, Folder } from 'remotion';
import { Actions, castHeight, CastSheet, GALLERY_FRAMES, Turnaround } from './sheets/Sheets';
import { Hair, Heads, Options, Poses, Talking, Wardrobe, wardrobeHeight } from './sheets/Studio';
import { Loose, Pairs, Solo } from './sheets/Acting';
import { GripSheet, HeldCrowd, HeldSheet, WearSheet } from './sheets/Wear';
import { CarrySheet, FightView, MobView, WEAPON_ROWS, WeaponSheet } from './sheets/Fights';
import { ArtSheet, ART_HIGH, ART_ROWS, LEVEL_HIGH, LevelSheet, TAKE_HIGH, TAKE_ROWS, TakeSheet } from './sheets/Arts';
import { HerdSpeed, RideCam, Strip, Turn, Zoo } from './sheets/Animals';
import { BeastFaces, BeastGrid, BeastRow, BeastSheet } from './sheets/Beasts';
import { Crowd } from './examples/Crowd';
import { Invented } from './examples/Invented';

/** Every file in src/examples that exports a `demo` appears by itself. */
type Demo = { id: string; width: number; height: number; frames: number; component: React.FC };
const files = (require as unknown as { context: (dir: string, deep: boolean, match: RegExp) => { keys: () => string[]; (key: string): { demo?: Demo } } }).context('./examples', false, /\.tsx$/);
const examples = files.keys().map((k) => files(k).demo).filter((d): d is Demo => !!d);

export const RemotionRoot: React.FC = () => (
  <>
    <Folder name="Examples">
      {examples.map((d) => <Composition key={d.id} id={d.id} component={d.component} width={d.width} height={d.height} fps={30} durationInFrames={d.frames} />)}
      <Composition id="Invented2D" component={Invented} width={1280} height={960} fps={30} durationInFrames={150} defaultProps={{ style: '2d' as const }} />
    </Folder>
    <Folder name="Speed">
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Speed-held-${style}`} component={HeldCrowd} width={1080} height={1920} fps={30} durationInFrames={60} defaultProps={{ style }} />)}
      {([1, 10, 30] as const).flatMap((count) => (["2d", "3d"] as const).map((style) => (
        <Composition key={`${count}${style}`} id={`Speed-${count}-${style}`} component={Crowd} width={1080} height={1920} fps={30} durationInFrames={60} defaultProps={{ count, style }} />
      )))}
      {([1, 12] as const).flatMap((count) => (["2d", "3d"] as const).map((style) => (
        <Composition key={`h${count}${style}`} id={`Speed-herd-${count}-${style}`} component={HerdSpeed} width={1080} height={1920} fps={30} durationInFrames={60} defaultProps={{ count, style }} />
      )))}
      {(["2d", "3d"] as const).map((style) => <Composition key={`p${style}`} id={`Speed-people-12-${style}`} component={HerdSpeed} width={1080} height={1920} fps={30} durationInFrames={60} defaultProps={{ count: 12, style, people: true }} />)}
    </Folder>
    <Folder name="Animals">
      <Composition id="Turn" component={Turn} width={1920} height={560} fps={30} durationInFrames={300} defaultProps={{}} />
      <Composition id="BeastGrid" component={BeastGrid} width={1920} height={1200} fps={30} durationInFrames={300} defaultProps={{}} calculateMetadata={({ props }) => ({ height: Math.max(1, (props as { kinds?: string[] }).kinds?.length ?? 4) * 300 })} />
      <Composition id="BeastSheet" component={BeastSheet} width={2600} height={1750} fps={30} durationInFrames={300} defaultProps={{}} />
      <Composition id="BeastRow" component={BeastRow} width={1920} height={640} fps={30} durationInFrames={300} defaultProps={{}} />
      <Composition id="BeastFaces" component={BeastFaces} width={1600} height={800} fps={30} durationInFrames={300} defaultProps={{}} />
      <Composition id="Zoo" component={Zoo} width={1920} height={975} fps={30} durationInFrames={60} defaultProps={{}} />
      <Composition id="Strip" component={Strip} width={1920} height={500} fps={30} durationInFrames={2} defaultProps={{}} />
      <Composition id="RideCam" component={RideCam} width={900} height={900} fps={30} durationInFrames={600} defaultProps={{}} />
    </Folder>
    <Folder name="Fights">
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Fight-${style}`} component={FightView} width={960} height={640} fps={30} durationInFrames={900} defaultProps={{ style }} />)}
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Mob-${style}`} component={MobView} width={960} height={540} fps={30} durationInFrames={500} defaultProps={{ style }} />)}
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Weapons-${style}`} component={WeaponSheet} width={1600} height={WEAPON_ROWS * 400} fps={30} durationInFrames={60} defaultProps={{ style }} />)}
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Carry-${style}`} component={CarrySheet} width={1920} height={880} fps={30} durationInFrames={60} defaultProps={{ style }} />)}
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Arts-${style}`} component={ArtSheet} width={2100} height={ART_ROWS * ART_HIGH} fps={30} durationInFrames={2} defaultProps={{ style }} />)}
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Levels-${style}`} component={LevelSheet} width={2100} height={40 + 4 * LEVEL_HIGH} fps={30} durationInFrames={2} defaultProps={{ style }} />)}
      {(['2d', '3d'] as const).map((style) => <Composition key={style} id={`Takes-${style}`} component={TakeSheet} width={2100} height={TAKE_ROWS * TAKE_HIGH} fps={30} durationInFrames={2} defaultProps={{ style }} />)}
    </Folder>
    <Folder name="Sheets">
      <Composition id="GripSheet" component={GripSheet as never} width={2100} height={400} fps={30} durationInFrames={30} defaultProps={{ style: '2d' as const }} />
      <Composition id="HeldSheet" component={HeldSheet as never} width={1950} height={900} fps={30} durationInFrames={300} defaultProps={{ style: '2d' as const, act: 'jacket on', frames: [0, 12, 24, 40, 60, 80, 100] }} />
      <Composition id="WearSheet" component={WearSheet as never} width={1950} height={900} fps={30} durationInFrames={300} defaultProps={{ style: '2d' as const, rows: [[{ style: 'tshirt' }, { style: 'trousers' }, { style: 'boots' }]] }} />
      <Composition id="Cast" component={CastSheet} width={1920} height={castHeight()} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Cast3D" component={CastSheet} width={1920} height={castHeight()} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Turnaround" component={Turnaround} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Turnaround3D" component={Turnaround} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Actions" component={Actions} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: false }} />
      <Composition id="Actions3D" component={Actions} width={1920} height={1080} fps={30} durationInFrames={GALLERY_FRAMES} defaultProps={{ solid: true }} />
      <Composition id="Poses" component={Poses} width={1920} height={800} fps={30} durationInFrames={90} defaultProps={{ style: '3d' as const, side: 0 }} />
      <Composition id="PosesSide" component={Poses} width={1920} height={800} fps={30} durationInFrames={90} defaultProps={{ style: '3d' as const, side: 0.9 }} />
      {(['2d', '3d'] as const).flatMap((style) => ([['front', 0.35], ['side', 1.57], ['back', 2.7]] as const).map(([side, facing]) => <Composition key={style + side} id={`Hair-${style}-${side}`} component={Hair} width={1800} height={760} fps={30} durationInFrames={60} defaultProps={{ style, facing }} />))}
      <Composition id="Heads2" component={Heads} width={1600} height={900} fps={30} durationInFrames={90} defaultProps={{ solid: true, who: 'tycoon,elder,officer', angle: 0.9 }} />
      <Composition id="Heads3" component={Heads} width={1600} height={900} fps={30} durationInFrames={90} defaultProps={{ solid: true, who: 'chef,dancer,cowboy', angle: 0.2 }} />
      <Composition id="Heads" component={Heads} width={1600} height={900} fps={30} durationInFrames={90} defaultProps={{ solid: true, who: 'shopkeeper,king,student', angle: 0.4 }} />
      {(['2d', '3d'] as const).map((style) => (
        <React.Fragment key={style}>
          {[0, 1, 2, 3].map((page) => <Composition key={page} id={`Wardrobe-${page + 1}-${style}`} component={Wardrobe} width={1920} height={wardrobeHeight(page)} fps={30} durationInFrames={60} defaultProps={{ style, page }} />)}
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
