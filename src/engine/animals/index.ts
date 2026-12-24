/** Animals: classes, gaits, looks, gear and everything between them and people. */
export { Creature, ANIMAL_CHANNELS, ANIMAL_MOODS, defineAnimalMood, animalDesign, type AnimalChannel, type AnimalClass, type AnimalMood, type AnimalOptions, type AnimalSound, type AnimalStep, SPOTS, type AnimalSpot, type Hold, type Footfall, type Point } from './creature';
export * from './together';
export { Quadruped, Walker } from './quadruped';
export { Bird, perchOn, type FlyOptions } from './bird';
export { Hoofed, Pawed } from './families';
export { ANIMAL_GAITS, defineGait, type AnimalGait, type AnimalGaitName, type LegName } from './gaits';
export { coatColor, mergeAnimal, mixAnimals, ringAt, young, type AnimalBuild, type AnimalChanges, type AnimalDesign, type AnimalGear, type AnimalPart, type AnimalPartInfo, type BoneName, type Coat, type CoatPaint, type CoatPattern, type CoatPlace, type FinishedAnimal, type Ring } from './design';
export { defineGear, drawPoint, gearNames, sheetOn, strapOn, trunkAt, type GearDef, type GearInfo } from './gear';
export { boneAt, onBone, skinAt, stationAt, turnBone, type AnimalLeg, type AnimalPose, type Bone, type Station } from './pose';
export { Loft, type Hoop, type LoftPaint } from './loft';
export { boneOf, drawAnimal, onHead, smoothLine } from './skin';
export { Beast, type BeastProps } from './Beast';
export * from './kinds/horse';
export { riderAt, standBeside, type Ride, type RideOptions } from './ride';
export * from './kinds/index';
export { Cart, Plough, Trailer, cart, plough, type CartOptions, type SharePoint, type TrailPoint, type WheelPoint } from './cart';
export { CartFigure, LoftMesh, PloughFigure, Rope } from './Pulled';
export { herd, type HerdOptions } from './herd';
