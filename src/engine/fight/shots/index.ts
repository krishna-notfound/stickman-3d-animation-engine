/** Shots and hits: `shot()`, `hitThing()`, `target()`, `takeHit()`, `scare()`, drawn with `<Shots>` and `<Struck>`. */
export { hitThing, placeOf, shot, type HitThingOptions, type Heard, type How, type Landing, type Round, type Shot as ShotMade, type ShotOptions } from './shot';
export { target, Target as HitTarget, type Placed, type TargetOptions } from './target';
export { defineGun, GUN_COLORS, gunNames, gunOf, type Gun, type GunColors, type GunName } from '../../carry/guns';
export { defineStuff, stuffNames, stuffOf, type Stuff, type StuffName } from './stuff';
export { Gunner, gunnersOf, type GunnerOptions, type GunSpot } from './gunner';
export { HIT_ANSWERS, partAt, scare, takeHit, type HitAnswer, type HitPart, type ScareOptions, type Struck as StruckPerson, type TakeHitOptions } from './react';
export { checkShots } from './check';
export { Shots, Struck, type ShotsProps } from './Shots';
