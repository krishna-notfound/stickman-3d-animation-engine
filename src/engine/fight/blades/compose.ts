/** Writing a fight with weapons: size up, test, exchange, bind, somebody loses the sword, and an end without a wound. */
import type { FightOptions, Ring } from '../script.ts';
export function composeBlades(ring: Ring, _o: FightOptions, _variant: number): void { ring.act(ring.a, 'circles'); }
