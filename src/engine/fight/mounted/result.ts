/** What every fight on horseback gives back: the same lists as `fight()`, and everybody and everything there is to draw. */
import type { Actor } from '../../actor.ts';
// The moves and answers of people on foot, and the lances. See the note in ../script.ts.
import '../all.ts';
import type { Creature } from '../../animals/creature.ts';
import type { Vec3 } from '../../math.ts';
import type { Tool } from '../blades/tool.ts';
import type { Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import type { Beat, Best } from '../script.ts';
import type { Rider } from './rider.ts';

/** A cloth on a pole. */
export interface Flag { tool: Tool; color: string; accent: string }
export interface MountedFight {
  hits: Hit[]; best: Best[]; beats: Beat[]; end: number;
  /** The beats as text. */
  script: string[];
  riders: Rider[];
  /** People on foot. */
  foes: Fighter[];
  actors: Actor[]; horses: Creature[];
  arms: Tool[]; flags: Flag[];
  /** A weapon is drawn on this frame. */
  shown: (tool: Tool, frame: number) => boolean;
}
/** Collects what happens. */
export class Book {
  hits: Hit[] = []; best: Best[] = []; beats: Beat[] = [];
  riders: Rider[] = []; foes: Fighter[] = [];
  arms: Tool[] = [];
  /** Work that needs to know everybody: where dropped weapons fly. */
  readonly later: (() => void)[] = [];
  private windows = new Map<Tool, [number, number]>();
  say(text: string, frame: number, end: number, by: string, hit?: number, power?: number): void { this.beats.push({ text, frame: Math.round(frame), end: Math.round(end), by, hit, power }); }
  hit(h: Hit): Hit { this.hits.push(h); return h; }
  moment(frame: number, at: Vec3, why: Best['why'], by: string, on: string, after = 14): void { this.best.push({ frame, from: frame - 6, to: frame + after, at, why, by, on }); }
  /** A thing that is drawn only for a time. */
  tool(t: Tool, from = -Infinity, to = Infinity): Tool { if (!this.arms.includes(t)) this.arms.push(t); this.windows.set(t, [from, to]); return t; }
  finish(end: number): MountedFight {
    for (const go of this.later.splice(0)) go();
    for (const r of this.riders) for (const t of r.windows.keys()) if (!this.windows.has(t)) this.tool(t, ...r.windows.get(t)!);
    this.hits.sort((a, b) => a.frame - b.frame);
    this.beats.sort((a, b) => a.frame - b.frame);
    this.best.sort((a, b) => a.frame - b.frame);
    const horses = [...new Set(this.riders.map((r) => r.horse))];
    const actors = [...new Set([...this.riders, ...this.foes].map((r) => r.actor))];
    const w = this.windows;
    return {
      hits: this.hits, best: this.best, beats: this.beats, end: Math.round(end), script: this.beats.map((b) => b.text), riders: this.riders, foes: this.foes, actors, horses, arms: this.arms,
      flags: this.arms.filter((t) => t.weapon.name === 'banner').map((tool) => ({ tool, color: tool.colors.accent ?? '#c23b32', accent: '#f4d35e' })),
      shown: (t, f) => { const [a, b] = w.get(t) ?? [-Infinity, Infinity]; return f >= a && f < b; },
    };
  }
}
