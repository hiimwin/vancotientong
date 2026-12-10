/**
 * Single knob for PK arena fighter / VFX display size.
 * Desktop default ~3.5x; mobile landscape auto-fits via fitCombatScale().
 */
export let COMBAT_SCALE = 3.5;

export const BASE_CHAR_DRAW = 96;
export const BASE_VFX_DRAW = 128;
export const BASE_RADIUS = 18;
export const BASE_SPAWN_GAP = 120;
export const BASE_VFX_OFFSET_X = 28;
export const BASE_VFX_OFFSET_Y = -18;

export function getCharDrawSize() {
  return Math.round(BASE_CHAR_DRAW * COMBAT_SCALE);
}
export function getVfxDrawSize() {
  return Math.round(BASE_VFX_DRAW * COMBAT_SCALE);
}
export function getBodyRadius() {
  return Math.round(BASE_RADIUS * COMBAT_SCALE * 0.55);
}
export function getSpawnHalfGap() {
  return Math.round(BASE_SPAWN_GAP * COMBAT_SCALE * 0.85);
}
export function getVfxOffsetX() {
  return Math.round(BASE_VFX_OFFSET_X * COMBAT_SCALE);
}
export function getVfxOffsetY() {
  return Math.round(BASE_VFX_OFFSET_Y * COMBAT_SCALE);
}
export function getArenaClearRadius() {
  return Math.round(220 * Math.max(1, COMBAT_SCALE * 0.55));
}

/** Legacy aliases (updated by fitCombatScale). */
export let CHAR_DRAW_SIZE = getCharDrawSize();
export let VFX_DRAW_SIZE = getVfxDrawSize();
export let BODY_RADIUS = getBodyRadius();
export let SPAWN_HALF_GAP = getSpawnHalfGap();
export let VFX_OFFSET_X = getVfxOffsetX();
export let VFX_OFFSET_Y = getVfxOffsetY();
export let ARENA_CLEAR_RADIUS = getArenaClearRadius();

function refreshExports() {
  CHAR_DRAW_SIZE = getCharDrawSize();
  VFX_DRAW_SIZE = getVfxDrawSize();
  BODY_RADIUS = getBodyRadius();
  SPAWN_HALF_GAP = getSpawnHalfGap();
  VFX_OFFSET_X = getVfxOffsetX();
  VFX_OFFSET_Y = getVfxOffsetY();
  ARENA_CLEAR_RADIUS = getArenaClearRadius();
}

/**
 * Fit character into viewport: large on desktop, still fully visible on mobile landscape.
 * Target ~42% of viewport height for sprite draw size.
 */
export function fitCombatScale(viewW, viewH, { mobile = false } = {}) {
  const target = mobile
    ? Math.min(viewH * 0.48, viewW * 0.28)
    : Math.min(viewH * 0.46, viewW * 0.26);
  const next = Math.max(2.2, Math.min(4.0, target / BASE_CHAR_DRAW));
  COMBAT_SCALE = Math.round(next * 100) / 100;
  refreshExports();
  return COMBAT_SCALE;
}

refreshExports();
