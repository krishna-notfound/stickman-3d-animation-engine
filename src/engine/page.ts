/**
 * One switch for everything that a page draws: do bald heads without a word of their own (`hair.fringe`) get the full fringe of hair? Off, unless the
 * page says so before anything is drawn. Parts that know no scene can ask here.
 */
let drawn = false;
export const solidPage = (): boolean => drawn;
export const setSolidPage = (now: boolean): void => { drawn = now; };
