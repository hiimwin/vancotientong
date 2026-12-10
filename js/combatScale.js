/**
 * Single knob for PK arena fighter / VFX display size.
 * Change COMBAT_SCALE to retune all elements (fire/wood/thunder/frost) at once.
 * 1.0 = legacy ~96px draw; 3–4 = requested PK zoom.
 */
export const COMBAT_SCALE = 3.5;

export const BASE_CHAR_DRAW = 96;
export const BASE_VFX_DRAW = 128;
export const BASE_RADIUS = 18;
export const BASE_SPAWN_GAP = 120;
export const BASE_VFX_OFFSET_X = 28;
export const BASE_VFX_OFFSET_Y = -18;

export const CHAR_DRAW_SIZE = Math.round(BASE_CHAR_DRAW * COMBAT_SCALE);
export const VFX_DRAW_SIZE = Math.round(BASE_VFX_DRAW * COMBAT_SCALE);
export const BODY_RADIUS = Math.round(BASE_RADIUS * COMBAT_SCALE * 0.55);
/** Horizontal half-gap from arena center for 1v1 / Local 2P spawns. */
export const SPAWN_HALF_GAP = Math.round(BASE_SPAWN_GAP * COMBAT_SCALE * 0.85);
export const VFX_OFFSET_X = Math.round(BASE_VFX_OFFSET_X * COMBAT_SCALE);
export const VFX_OFFSET_Y = Math.round(BASE_VFX_OFFSET_Y * COMBAT_SCALE);

/** Clear props farther from center so big fighters have room. */
export const ARENA_CLEAR_RADIUS = Math.round(220 * Math.max(1, COMBAT_SCALE * 0.55));
