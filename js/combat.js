/** CombatEntity: physics + fighting-game state machine, independent of world scene. */

import { BODY_RADIUS, CHAR_DRAW_SIZE, COMBAT_SCALE } from "./combatScale.js";

export const CombatState = {
  Idle: "Idle",
  Move: "Move",
  Dash: "Dash",
  Startup: "Startup",
  Active: "Active",
  Recovery: "Recovery",
  Block: "Block",
  Hitstun: "Hitstun",
  Burst: "Burst",
};

let NEXT_ID = 1;

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export class CombatEntity {
  /**
   * @param {object} opts
   * @param {'player'|'enemy'|'dummy'|'farm'} opts.kind
   * @param {number} opts.x
   * @param {number} opts.y
   * @param {1|-1} opts.facing
   * @param {object} opts.manifest fire_tier3 manifest
   * @param {Record<string, HTMLImageElement>} opts.images
   * @param {string} [opts.name]
   * @param {boolean} [opts.ai]
   */
  constructor(opts) {
    this.id = NEXT_ID++;
    this.kind = opts.kind || "player";
    this.name = opts.name || opts.kind;
    this.manifest = opts.manifest;
    this.images = opts.images;
    this.ai = !!opts.ai;

    const st = opts.manifest.stats || {};
    this.maxHp = st.hp || 100;
    this.hp = this.maxHp;
    this.maxMp = st.mp || 80;
    this.mp = this.maxMp;
    this.moveSpeed = st.moveSpeed || 160;
    this.dashSpeed = st.dashSpeed || 420;
    this.dashDuration = st.dashDuration || 0.16;
    this.burstCfg = st.burst || { duration: 6, damageMul: 1.45, speedMul: 1.25, mpCost: 35 };

    this.x = opts.x;
    this.y = opts.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = opts.facing || 1;
    this.radius = opts.radius != null ? opts.radius : BODY_RADIUS;
    this.state = CombatState.Idle;
    this.stateTime = 0;
    this.hitstop = 0;
    this.invuln = 0;
    this.burstTimer = 0;
    this.combo = 0;
    this.alive = true;

    this.animName = "idle";
    this.animTime = 0;
    this.frameIndex = 0;
    this.attackId = 0;
    this.hitList = new Set(); // entity ids already hit by current attack
    this.pendingSfx = null;
    this._lastSfxFrame = -1;

    this.team = opts.team || 0;
    this.color = opts.color || "#ff6a2a";
  }

  get inBurst() {
    return this.burstTimer > 0;
  }

  get damageMul() {
    return this.inBurst ? this.burstCfg.damageMul || 1.45 : 1;
  }

  get speedMul() {
    return this.inBurst ? this.burstCfg.speedMul || 1.25 : 1;
  }

  /** Attack / skill / burst phases where facing must stay locked. */
  get facingLocked() {
    return [
      CombatState.Startup,
      CombatState.Active,
      CombatState.Recovery,
      CombatState.Burst,
    ].includes(this.state);
  }

  get canMoveFace() {
    return [CombatState.Idle, CombatState.Move].includes(this.state);
  }

  /** True when standing still (not attacking / dashing / hit). */
  get isCalmIdle() {
    return this.alive && [CombatState.Idle, CombatState.Block].includes(this.state);
  }

  /**
   * Gentle vertical breath/bob for idle ("nhún nhún") — visual only.
   * Attack / move / hit states stay flat so swing arcs read cleanly.
   */
  get idleBobY() {
    if (!this.isCalmIdle) return 0;
    const hz = this.inBurst ? 1.35 : 1.05;
    const amp = (this.inBurst ? 2.2 : 1.6) * Math.min(COMBAT_SCALE, 3);
    return Math.sin(this.animTime * Math.PI * 2 * hz) * amp;
  }

  /**
   * Facing from horizontal intent only.
   * vx/MoveX < 0 face left, > 0 face right, ~0 keep current (no flicker).
   */
  setFacingFromAxis(axis) {
    if (this.facingLocked) return;
    if (Math.abs(axis) < 0.15) return;
    this.facing = axis > 0 ? 1 : -1;
  }

  /**
   * Face the direction player is pressing; if no axis, face nearest opponent.
   * @param {number|null|undefined} preferredAxis MoveX at skill press
   * @param {object} [world]
   */
  lockFacingAtActionStart(preferredAxis, world) {
    if (preferredAxis != null && Math.abs(preferredAxis) >= 0.12) {
      this.facing = preferredAxis > 0 ? 1 : -1;
      return;
    }
    const opp = world && typeof world.findOpponent === "function" ? world.findOpponent(this) : null;
    if (opp) {
      this.facing = opp.x >= this.x ? 1 : -1;
    }
  }

  currentAnim() {
    const anims = this.manifest.combat.animations;
    if (this.inBurst && this.state === CombatState.Idle) return anims.burst_idle || anims.idle;
    return anims[this.animName] || anims.idle;
  }

  resolveMoveSetId(anim) {
    if (!anim) return "normal_attack";
    if (anim.moveSet) return anim.moveSet;
    if (anim.set) return anim.set;
    // Fallbacks by anim name
    const map = {
      idle: "idle",
      burst_idle: "idle",
      move: "normal_attack",
      light: "normal_attack",
      block: "normal_attack",
      hit: "normal_attack",
      dash: "normal_attack",
      heavy: "skill_1",
      skill: "skill_2",
      burst: "skill_3",
    };
    return map[this.animName] || "normal_attack";
  }

  currentFrameMeta() {
    const anim = this.currentAnim();
    const frames = anim.frames || [0];
    const idx = frames[Math.min(this.frameIndex, frames.length - 1)];
    const setId = this.resolveMoveSetId(anim);
    const ms = (this.manifest.moveSets && this.manifest.moveSets[setId]) || null;
    if (ms && Array.isArray(ms.frames) && ms.frames[idx]) return ms.frames[idx];
    // Legacy flat combat.frames
    return (this.manifest.combat && this.manifest.combat.frames && this.manifest.combat.frames[idx]) || null;
  }

  /** Active skill id that should play linked VFX (skill_1/2/3), or null. */
  currentVfxSkillId() {
    const vfxRoot = this.manifest?.vfx;
    if (!vfxRoot?.enabled || !vfxRoot?.bySkill) return null;
    if (
      ![CombatState.Startup, CombatState.Active, CombatState.Recovery, CombatState.Burst].includes(
        this.state
      )
    ) {
      return null;
    }
    const setId = this.resolveMoveSetId(this.currentAnim());
    if (!setId || !vfxRoot.bySkill[setId]) return null;
    return setId;
  }

  /** Frame-locked VFX meta synced to current skill frame index. */
  currentVfxMeta() {
    const setId = this.currentVfxSkillId();
    if (!setId) return null;
    const pack = this.manifest.vfx.bySkill[setId];
    const anim = this.currentAnim();
    const frames = anim.frames || [0];
    const idx = frames[Math.min(this.frameIndex, frames.length - 1)];
    const list = pack.frames || [];
    return list[idx] || list[Math.min(idx, list.length - 1)] || null;
  }

  currentVfxDraw() {
    const setId = this.currentVfxSkillId();
    if (!setId) return null;
    return this.manifest.vfx.bySkill[setId]?.draw || null;
  }

  /** Idle frame native size — used so skill frames don't shrink/grow vs idle. */
  idleNativeSize() {
    const idle = this.manifest?.moveSets?.idle;
    const f0 = idle?.frames?.[0]?.file;
    const img = f0 ? this.images?.[f0] : null;
    if (img?.complete && img.naturalWidth > 0) {
      this._idleNative = { w: img.naturalWidth, h: img.naturalHeight };
      return this._idleNative;
    }
    if (this._idleNative) return this._idleNative;
    const w = idle?.frameSize || CHAR_DRAW_SIZE;
    const h = idle?.frameHeight || w;
    return { w, h };
  }

  /**
   * World draw size for current frame (preserve aspect, normalize to idle height).
   * Fixes J/K/U/I skill looking smaller than idle when sheet canvases differ.
   */
  drawSize() {
    const dim = this.drawDim();
    return Math.max(dim.w, dim.h);
  }

  drawDim() {
    const meta = this.currentFrameMeta();
    const file = meta?.file;
    const img = file ? this.images?.[file] : null;
    const nw = img?.naturalWidth || this.manifest?.moveSets?.[this.resolveMoveSetId(this.currentAnim())]?.frameSize || CHAR_DRAW_SIZE;
    const nh = img?.naturalHeight || nw;
    const idle = this.idleNativeSize();
    // Map this frame's canvas height relative to idle so body stays same on-screen size
    const drawH = CHAR_DRAW_SIZE * (nh / Math.max(1, idle.h));
    const drawW = drawH * (nw / Math.max(1, nh));
    return { w: drawW, h: drawH };
  }

  worldBox(normBox) {
    if (!normBox) return null;
    const dim = this.drawDim();
    const foot = this.currentFrameMeta()?.footAnchor || { x: 0.5, y: 0.92 };
    // Sprite drawn so footAnchor sits on (x,y) — same as world draw
    const left = this.x - foot.x * dim.w;
    const top = this.y - foot.y * dim.h;
    const bx = left + normBox.x * dim.w;
    const by = top + normBox.y * dim.h;
    const bw = normBox.w * dim.w;
    const bh = normBox.h * dim.h;
    // Mirror hit/hurt around foot when facing left
    if (this.facing < 0) {
      const mirroredX = this.x - ((bx + bw) - this.x);
      return { x: mirroredX, y: by, w: bw, h: bh, raw: normBox };
    }
    return { x: bx, y: by, w: bw, h: bh, raw: normBox };
  }

  hurtbox() {
    const meta = this.currentFrameMeta();
    return this.worldBox(meta?.hurtbox);
  }

  hitbox() {
    if (this.state !== CombatState.Active && this.state !== CombatState.Burst) return null;
    const meta = this.currentFrameMeta();
    return this.worldBox(meta?.hitbox);
  }

  setState(next) {
    if (this.state === next) return;
    this.state = next;
    this.stateTime = 0;
  }

  tryAttack(kind, sfx, facingHint, world) {
    if (!this.alive) return;
    if ([CombatState.Startup, CombatState.Active, CombatState.Recovery, CombatState.Hitstun, CombatState.Dash].includes(this.state)) {
      return;
    }
    if (this.state === CombatState.Block) return;

    this.lockFacingAtActionStart(facingHint, world);
    // Light→normal_attack, Heavy→skill_1, Skill→skill_2 (see manifest.inputMap)
    const map = { light: "light", heavy: "heavy", skill: "skill" };
    this.animName = map[kind] || "light";
    this.animTime = 0;
    this.frameIndex = 0;
    this.attackId += 1;
    this.hitList = new Set();
    this._lastSfxFrame = -1;
    this.setState(CombatState.Startup);
    const anim = this.currentAnim();
    this._phase = {
      startup: (anim.startup ?? 1) / (anim.fps || 12),
      activeFrames: new Set(anim.active || [1]),
      recovery: (anim.recovery ?? 1) / (anim.fps || 12),
      kind,
      moveSet: anim.moveSet || anim.set || this.resolveMoveSetId(anim),
    };
    // Prefer anim-declared startup SFX when caller didn't pass one
    if (sfx) this.pendingSfx = sfx;
    else if (anim.sfx?.startup) this.pendingSfx = anim.sfx.startup;
  }

  tryDash(dx, dy) {
    if (!this.alive) return;
    if ([CombatState.Startup, CombatState.Active, CombatState.Recovery, CombatState.Hitstun, CombatState.Dash].includes(this.state)) {
      return;
    }
    let x = dx;
    let y = dy;
    if (Math.hypot(x, y) < 0.1) {
      x = this.facing;
      y = 0;
    }
    const mag = Math.hypot(x, y) || 1;
    this._dashDir = { x: x / mag, y: y / mag };
    // Lock facing to dash horizontal intent at start
    this.lockFacingAtActionStart(this._dashDir.x);
    this.invuln = Math.max(this.invuln, this.dashDuration * 0.7);
    this.animName = "dash";
    this.animTime = 0;
    this.frameIndex = 0;
    this.setState(CombatState.Dash);
    this.pendingSfx = "dash";
  }

  tryBlock(on) {
    if (!this.alive) return;
    if (on) {
      if ([CombatState.Idle, CombatState.Move, CombatState.Block].includes(this.state)) {
        this.animName = "block";
        this.setState(CombatState.Block);
      }
    } else if (this.state === CombatState.Block) {
      this._enterCalmIdle();
    }
  }

  tryBurst(sfx, facingHint, world) {
    if (!this.alive) return;
    if (this.inBurst) return;
    if (this.mp < (this.burstCfg.mpCost || 35)) return;
    if ([CombatState.Hitstun].includes(this.state)) return;
    this.lockFacingAtActionStart(facingHint, world);
    this.mp -= this.burstCfg.mpCost || 35;
    this.burstTimer = this.burstCfg.duration || 6;
    // Burst keeps buff state; animation/SFX come from skill_3 set (manifest.inputMap)
    this.animName = "burst";
    this.animTime = 0;
    this.frameIndex = 0;
    this._lastSfxFrame = -1;
    this.setState(CombatState.Burst);
    const anim = this.currentAnim();
    this.pendingSfx = sfx || anim?.sfx?.onEnter || "burst_on";
  }

  applyHit(dmg, knockback, fromX, attackerFacing) {
    if (!this.alive || this.invuln > 0) return false;
    if (this.state === CombatState.Block) {
      this.hp = Math.max(0, this.hp - dmg * 0.2);
      this.vx += attackerFacing * 40;
      this.pendingSfx = "block";
      return true;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.setState(CombatState.Hitstun);
    this.animName = "hit";
    this.animTime = 0;
    this.frameIndex = 0;
    this.stateTime = 0;
    this._hitstun = 0.35;
    const dir = Math.sign(this.x - fromX) || attackerFacing;
    this.vx = dir * (knockback || 120);
    this.vy = -40;
    this.pendingSfx = "hit";
    if (this.hp <= 0) {
      this.alive = false;
      this.hp = 0;
    }
    return true;
  }

  /**
   * @param {number} dt
   * @param {object} input unified action state or null for AI
   * @param {object} world bounds helpers
   */
  update(dt, input, world) {
    if (!this.alive) return;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return;
    }

    this.stateTime += dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.burstTimer > 0) this.burstTimer -= dt;
    this.mp = Math.min(this.maxMp, this.mp + dt * 4);

    if (this.ai) this._updateAi(dt, world);
    else if (input) this._handleInput(input, world);

    this._updateState(dt);
    this._integrate(dt, world);
    this._updateAnim(dt);
  }

  _handleInput(input, world) {
    if (this.state === CombatState.Hitstun || this.state === CombatState.Dash) return;

    // Attacks / burst / dash ONLY on edge-triggered presses — never held auto-fire.
    const faceHint = input.MoveX;
    if (input.BurstPressed) this.tryBurst("burst_on", faceHint, world);
    if (input.DashPressed) this.tryDash(input.MoveX, input.MoveY);
    if (input.LightAttackPressed) this.tryAttack("light", null, faceHint, world);
    if (input.HeavyAttackPressed) this.tryAttack("heavy", null, faceHint, world);
    if (input.SkillPressed) this.tryAttack("skill", null, faceHint, world);
    this.tryBlock(!!input.Block);

    // Never flip mid-combo from MoveX; only Idle/Move may change facing.
    if (this.canMoveFace) {
      const sp = this.moveSpeed * this.speedMul;
      this.vx = input.MoveX * sp;
      this.vy = input.MoveY * sp;
      this.setFacingFromAxis(input.MoveX);
      if (Math.hypot(input.MoveX, input.MoveY) > 0.15) {
        this.setState(CombatState.Move);
        this.animName = "move";
      } else {
        this._enterCalmIdle();
        this.vx = 0;
        this.vy = 0;
      }
    }
  }

  /** Belt-scroller AI profiles — approach, wait, occasional deliberate hits. */
  _aiProfile() {
    if (this.kind === "farm") {
      return {
        engage: 140,
        strike: 72,
        retreat: 42,
        moveMul: 0.55,
        cdMin: 2.4,
        cdVar: 2.2,
        // Mostly wait / light; never burst
        light: 0.28,
        heavy: 0.06,
        skill: 0.0,
        dash: 0.08,
        burst: 0.0,
      };
    }
    // Default enemy bot — Cadillacs-style readable pacing
    return {
      engage: 160,
      strike: 88,
      retreat: 48,
      moveMul: 0.65,
      cdMin: 1.6,
      cdVar: 1.5,
      light: 0.38,
      heavy: 0.12,
      skill: 0.05,
      dash: 0.1,
      burst: 0.03,
    };
  }

  _enterCalmIdle() {
    this.setState(CombatState.Idle);
    this.animName = this.inBurst ? "burst_idle" : "idle";
  }

  _armAiCooldown(profile, mul = 1) {
    const p = profile || this._aiProfile();
    this._aiTimer = (p.cdMin + Math.random() * p.cdVar) * mul;
  }

  _updateAi(dt, world) {
    const target = world?.findOpponent?.(this);
    if (!target) return;
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;

    if (this.state === CombatState.Hitstun || this.state === CombatState.Dash) return;

    // Dummy stands still — keep initial facing, calm idle only (never attacks)
    if (this.kind === "dummy") {
      this.vx = 0;
      this.vy = 0;
      this._enterCalmIdle();
      return;
    }

    const profile = this._aiProfile();

    // Face + move only when not mid-attack (facing locked during swings)
    if (this.canMoveFace) {
      let desired = 0;
      if (dist > profile.engage) {
        desired = 0; // far: idle / hold lane
      } else if (dist > profile.strike) {
        desired = 0.85; // approach
      } else if (dist < profile.retreat) {
        desired = -0.35; // slight backstep
      } else {
        desired = 0.08; // hold spacing, small drift
      }

      const sp = this.moveSpeed * profile.moveMul * this.speedMul;
      this.vx = (dx / dist) * sp * desired;
      this.vy = (dy / dist) * sp * desired * 0.65;
      // Facing from move direction only (not from target while standing still)
      if (Math.abs(this.vx) > 12) this.setFacingFromAxis(this.vx);
      else if (desired > 0.2) this.setFacingFromAxis(dx);

      if (Math.hypot(this.vx, this.vy) > 10) {
        this.setState(CombatState.Move);
        this.animName = "move";
      } else {
        this._enterCalmIdle();
      }
    }

    // Cooldown only ticks while free to act — no attack spam during recovery
    if (!this.facingLocked) {
      this._aiTimer = (this._aiTimer ?? 1.2) - dt;
    }

    if (this._aiTimer > 0 || this.facingLocked) return;
    if (dist > profile.strike) {
      // Not in range yet — short recheck, keep approaching
      this._aiTimer = 0.35 + Math.random() * 0.4;
      return;
    }

    const r = Math.random();
    const faceHint = dx;
    let light = profile.light;
    let heavy = light + profile.heavy;
    let skill = heavy + profile.skill;
    let dash = skill + profile.dash;
    let burst = dash + profile.burst;
    // Remainder = deliberate wait (readable beat-em-up pacing)

    if (r < light) {
      this.tryAttack("light", null, faceHint, world);
      this._armAiCooldown(profile, 1);
    } else if (r < heavy) {
      this.tryAttack("heavy", null, faceHint, world);
      this._armAiCooldown(profile, 1.15);
    } else if (r < skill) {
      this.tryAttack("skill", null, faceHint, world);
      this._armAiCooldown(profile, 1.25);
    } else if (r < dash) {
      this.tryDash(dx, dy);
      this._armAiCooldown(profile, 0.9);
    } else if (r < burst) {
      this.tryBurst("burst_on", faceHint, world);
      this._armAiCooldown(profile, 1.4);
    } else {
      // Hold idle / circle — do nothing this beat
      this._armAiCooldown(profile, 0.75);
    }
  }

  _updateState(dt) {
    if (this.state === CombatState.Dash) {
      this.vx = this._dashDir.x * this.dashSpeed * this.speedMul;
      this.vy = this._dashDir.y * this.dashSpeed * this.speedMul;
      if (this.stateTime >= this.dashDuration) {
        this.vx *= 0.2;
        this.vy *= 0.2;
        this._enterCalmIdle();
      }
      return;
    }

    if (this.state === CombatState.Hitstun) {
      this.vx *= 0.9;
      this.vy *= 0.9;
      if (this.stateTime >= (this._hitstun || 0.35)) {
        this._enterCalmIdle();
      }
      return;
    }

    if (this.state === CombatState.Burst && this.stateTime > 0.45) {
      this._enterCalmIdle();
    }

    if ([CombatState.Startup, CombatState.Active, CombatState.Recovery].includes(this.state)) {
      this.vx *= 0.85;
      this.vy *= 0.85;
      const anim = this.currentAnim();
      const fps = anim.fps || 12;
      const frames = anim.frames || [0];
      const frameDur = 1 / fps;
      const localFrame = Math.min(frames.length - 1, Math.floor(this.animTime * fps));
      this.frameIndex = localFrame;

      if (this.state === CombatState.Startup) {
        if (this.stateTime >= (this._phase?.startup || frameDur)) {
          this.setState(CombatState.Active);
        }
      } else if (this.state === CombatState.Active) {
        const activeSet = this._phase?.activeFrames || new Set([1]);
        if (!activeSet.has(localFrame) && localFrame > Math.max(...activeSet)) {
          this.setState(CombatState.Recovery);
        }
        // end active when anim nearly done
        if (this.animTime >= frames.length * frameDur * 0.85) {
          this.setState(CombatState.Recovery);
        }
      } else if (this.state === CombatState.Recovery) {
        if (this.animTime >= frames.length * frameDur) {
          this._enterCalmIdle();
          this.frameIndex = 0;
          this.animTime = 0;
        }
      }
    }
  }

  _integrate(dt, world) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (world?.clampEntity) world.clampEntity(this);
  }

  _updateAnim(dt) {
    if ([CombatState.Startup, CombatState.Active, CombatState.Recovery, CombatState.Burst, CombatState.Hitstun, CombatState.Dash, CombatState.Move, CombatState.Idle, CombatState.Block].includes(this.state)) {
      this.animTime += dt;
      const anim = this.currentAnim();
      const fps = anim.fps || 8;
      const frames = anim.frames || [0];
      if (anim.loop) {
        this.frameIndex = Math.floor(this.animTime * fps) % frames.length;
      } else {
        this.frameIndex = Math.min(frames.length - 1, Math.floor(this.animTime * fps));
      }
    }
  }

  consumeSfx() {
    const s = this.pendingSfx;
    this.pendingSfx = null;
    if (s) return s;
    // Frame-enter SFX during Startup / Active / Burst (WAV slots via manifest)
    const sfxStates = [CombatState.Startup, CombatState.Active, CombatState.Burst];
    if (sfxStates.includes(this.state)) {
      const meta = this.currentFrameMeta();
      const idx = meta?.index ?? this.frameIndex;
      if (meta?.sfx?.onEnter && idx !== this._lastSfxFrame) {
        this._lastSfxFrame = idx;
        return meta.sfx.onEnter;
      }
    } else {
      this._lastSfxFrame = -1;
    }
    return null;
  }
}

export function resolveHits(entities, onHit) {
  for (const atk of entities) {
    if (!atk.alive) continue;
    const hb = atk.hitbox();
    if (!hb || !hb.raw) continue;
    for (const def of entities) {
      if (def === atk || !def.alive) continue;
      if (def.team === atk.team) continue;
      if (atk.hitList.has(def.id)) continue;
      const hurt = def.hurtbox();
      if (!hurt) continue;
      if (!rectsOverlap(hb, hurt)) continue;
      atk.hitList.add(def.id);
      const dmg = Math.round((hb.raw.damage || 6) * atk.damageMul);
      const kb = hb.raw.knockback || 120;
      const landed = def.applyHit(dmg, kb, atk.x, atk.facing);
      if (landed) {
        atk.hitstop = 0.06;
        def.hitstop = 0.08;
        atk.combo += 1;
        if (onHit) onHit(atk, def, dmg);
      }
    }
  }
}
