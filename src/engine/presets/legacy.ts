/**
 * COMPATIBILITY ONLY. Old names for the ready-made designs, kept so that older scenes keep working.
 * New code should use ROLES. Delete this file, and its line in ../index.ts, when nothing imports CAST.
 */
import { ROLES } from './roles.ts';

export const CAST = {
  ...ROLES,
  raju: ROLES.student,
  maya: ROLES.manager,
  chaiwala: ROLES.shopkeeper,
  inspector: ROLES.officer,
  seth: ROLES.tycoon,
  chacha: ROLES.elder,
  professor: ROLES.scientist,
  samurai: ROLES.warrior,
  engineer: ROLES.builder,
  kid: ROLES.child,
};
export type CastName = keyof typeof CAST;
