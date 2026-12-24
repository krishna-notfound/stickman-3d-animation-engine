/** Fights: bodies with weight, moves and answers, whole choreographies, heroes, and one against many. */
import './strikes';
import './answers';
import './acts';

export * from './moves';
export { BODY, Fighter, type Aim, type FootAt, type Half, type Part } from './rig';
export { defineStance, guard, stanceNames, stanceOf, type Stance } from './stances';
export { circle, facing, plant, shuffle, spot, travel } from './steps';
export { bodySpot, dirTo, fitted, headSpot, legSpot, lunge, rightOfDir } from './strikes';
export { getUp, kneel, launch, lieFlat, limp, topple, tripped } from './falls';
export { depthIn, measure, rods, type Measured } from './check';
export { snapHead } from './answers';
export { answerFor, exchange, fight, fightWords, playBeats, Ring, type Beat, type Best, type Blow, type Fight, type FightOptions } from './script';
