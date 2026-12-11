/**
 * The position codes accepted in match files. This list mirrors the keys of
 * `positionCoords` in frontend/src/utils/formation.ts.
 * It is as exhaustive as possible in footballing terms.
 */
export const ALLOWED_POSITIONS: ReadonlySet<string> = new Set([
  "GK",
  "LB", "LCB", "CB", "RCB", "RB", "LWB", "RWB",
  "LDM", "CDM", "RDM",
  "LCM", "CM", "RCM",
  "LAM", "CAM", "RAM",
  "LM", "RM",
  "LW", "RW",
  "LS", "ST", "RS", "CF", "SS",
]);
