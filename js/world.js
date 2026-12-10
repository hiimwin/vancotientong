/** WorldMapScene: real-time map, camera follow, props/colliders, farm targets. */

import {
  ARENA_CLEAR_RADIUS,
  CHAR_DRAW_SIZE,
  VFX_DRAW_SIZE,
  VFX_OFFSET_X,
  VFX_OFFSET_Y,
} from "./combatScale.js";

export class WorldMapScene {
  constructor(width = 2400, height = 1400) {
    this.width = width;
    this.height = height;
    this.camera = { x: 0, y: 0, w: 960, h: 540 };
    this.entities = [];
    this.props = this._buildProps();
    this.landmarks = [
      { x: 400, y: 320, label: "Lò Hỏa Cốc" },
      { x: 1700, y: 980, label: "Bãi luyện đan" },
      { x: 1200, y: 500, label: "Cột mốc PK" },
    ];
    this.focus = null;
    /** @type {import('./background.js').ArenaBackground|null} */
    this.background = null;
  }

  setBackground(bg) {
    this.background = bg;
  }

  rebuildProps() {
    this.props = this._buildProps();
  }

  _buildProps() {
    const rocks = [];
    const rng = (s) => {
      let x = s;
      return () => {
        x = (x * 16807) % 2147483647;
        return (x - 1) / 2147483646;
      };
    };
    const rnd = rng(42);
    for (let i = 0; i < 28; i++) {
      rocks.push({
        x: 120 + rnd() * (this.width - 240),
        y: 120 + rnd() * (this.height - 240),
        r: 22 + rnd() * 28,
        kind: rnd() > 0.7 ? "pillar" : "rock",
      });
    }
    // Arena-ish clear zone in center for PK (scaled for larger fighters)
    return rocks.filter(
      (p) => Math.hypot(p.x - this.width / 2, p.y - this.height / 2) > ARENA_CLEAR_RADIUS
    );
  }

  setCameraSize(w, h) {
    this.camera.w = w;
    this.camera.h = h;
  }

  setEntities(list) {
    this.entities = list;
  }

  findOpponent(self) {
    let best = null;
    let bestD = Infinity;
    for (const e of this.entities) {
      if (e === self || !e.alive) continue;
      if (e.team === self.team) continue;
      const d = Math.hypot(e.x - self.x, e.y - self.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  clampEntity(e) {
    const m = 40;
    e.x = Math.max(m, Math.min(this.width - m, e.x));
    e.y = Math.max(m, Math.min(this.height - m, e.y));
    // Soft collide props
    for (const p of this.props) {
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      const min = (e.radius || 16) + p.r * 0.7;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / dist;
        e.x += dx * push;
        e.y += dy * push;
      }
    }
  }

  updateCamera(dt) {
    const targets = this.entities.filter((e) => e.alive && (e.kind === "player" || e === this.focus));
    if (!targets.length) return;
    let cx = 0;
    let cy = 0;
    for (const t of targets) {
      cx += t.x;
      cy += t.y;
    }
    cx /= targets.length;
    cy /= targets.length;
    const tx = cx - this.camera.w / 2;
    const ty = cy - this.camera.h / 2;
    const lerp = 1 - Math.pow(0.001, dt);
    this.camera.x += (tx - this.camera.x) * lerp;
    this.camera.y += (ty - this.camera.y) * lerp;
    this.camera.x = Math.max(0, Math.min(this.width - this.camera.w, this.camera.x));
    this.camera.y = Math.max(0, Math.min(this.height - this.camera.h, this.camera.y));
  }

  draw(ctx, debug = {}) {
    const cam = this.camera;
    ctx.imageSmoothingEnabled = false;

    // Screen-space parallax backdrop (+ shake)
    if (this.background) this.background.draw(ctx, cam);

    ctx.save();
    const sx = this.background?.shakeX || 0;
    const sy = this.background?.shakeY || 0;
    ctx.translate(-cam.x + sx, -cam.y + sy);

    // Semi-transparent arena floor over backdrop (keeps foot readable)
    this._drawGround(ctx);

    // Props (toned down so BG reads)
    for (const p of this.props) {
      this._drawProp(ctx, p);
    }

    // Entities sorted by y for depth
    const sorted = [...this.entities].sort((a, b) => a.y - b.y);
    for (const e of sorted) this._drawEntity(ctx, e, debug);

    ctx.restore();
  }

  _drawGround(ctx) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    // Soft stone platform ellipse
    ctx.fillStyle = "#1a1520aa";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 380, 160, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffc14d44";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 320, 120, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Center PK ring
    ctx.strokeStyle = "#ff6a2a66";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 200, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ff6a2a12";
    ctx.fill();
  }

  _drawProp(ctx, p) {
    if (p.kind === "pillar") {
      ctx.fillStyle = "#3a455c";
      ctx.fillRect(p.x - 10, p.y - 40, 20, 50);
      ctx.fillStyle = "#5b6a88";
      ctx.fillRect(p.x - 14, p.y - 48, 28, 10);
    } else {
      ctx.fillStyle = "#2f384c";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r * 0.9, p.r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#465372";
      ctx.beginPath();
      ctx.arc(p.x - 4, p.y - 6, p.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawEntity(ctx, e, debug) {
    const meta = e.currentFrameMeta();
    const dim =
      typeof e.drawDim === "function"
        ? e.drawDim()
        : { w: CHAR_DRAW_SIZE, h: CHAR_DRAW_SIZE };
    const size = Math.max(dim.w, dim.h);
    const foot = meta?.footAnchor || { x: 0.5, y: 0.92 };
    const imgKey = meta?.file;
    const img = imgKey ? e.images[imgKey] : null;
    const shadowRx = Math.max(18, dim.w * 0.22);
    const shadowRy = Math.max(7, dim.h * 0.08);

    // Shadow under foot anchor
    ctx.fillStyle = "#00000066";
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 2, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();

    if (e.inBurst) {
      const pulse = dim.w * 0.2 + Math.sin(performance.now() / 120) * (dim.w * 0.04);
      const cy = e.y - dim.h * 0.38;
      const grd = ctx.createRadialGradient(e.x, cy, 4, e.x, cy + 6, pulse + dim.w * 0.28);
      grd.addColorStop(0, "#ffb14a88");
      grd.addColorStop(1, "#ff6a2a00");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(e.x, cy, pulse + dim.w * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }

    const bobY = typeof e.idleBobY === "number" ? e.idleBobY : 0;

    if (img && img.complete) {
      ctx.save();
      ctx.translate(e.x, e.y + bobY);
      ctx.scale(e.facing < 0 ? -1 : 1, 1);
      ctx.imageSmoothingEnabled = false;
      const ox = -foot.x * dim.w;
      const oy = -foot.y * dim.h;
      const alpha = e.invuln > 0 ? 0.55 + Math.sin(performance.now() / 40) * 0.25 : 1;
      ctx.globalAlpha = Math.max(0.35, alpha);
      // Keep aspect + normalize vs idle so skill sheets don't shrink the fighter
      ctx.drawImage(img, ox, oy, dim.w, dim.h);
      ctx.restore();
    } else {
      ctx.fillStyle = e.color || "#f80";
      ctx.beginPath();
      ctx.arc(e.x, e.y - dim.h * 0.25 + bobY, size * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Skill VFX overlay (frame-locked, travels toward enemy / facing)
    const vfxMeta = typeof e.currentVfxMeta === "function" ? e.currentVfxMeta() : null;
    if (vfxMeta?.file) {
      const vfxImg = e.images[vfxMeta.file];
      if (vfxImg && vfxImg.complete) {
        const drawCfg = (typeof e.currentVfxDraw === "function" && e.currentVfxDraw()) || {};
        const baseV = drawCfg.worldSize || 128;
        const vsize = Math.round((baseV / 128) * VFX_DRAW_SIZE);
        const anchor = vfxMeta.anchor || { x: 0.32, y: 0.85 };
        const baseOffX = drawCfg.offsetX != null ? drawCfg.offsetX : 28;
        const baseOffY = drawCfg.offsetY != null ? drawCfg.offsetY : -18;
        const offX =
          Math.round((baseOffX / 28) * VFX_OFFSET_X) * (e.facing < 0 ? -1 : 1);
        const offY = Math.round((baseOffY / -18) * VFX_OFFSET_Y);
        ctx.save();
        ctx.translate(e.x + offX, e.y + bobY + offY);
        ctx.scale(e.facing < 0 ? -1 : 1, 1);
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = 0.95;
        ctx.drawImage(vfxImg, -anchor.x * vsize, -anchor.y * vsize, vsize, vsize);
        ctx.restore();
      }
    }

    // Nameplate above head (scaled)
    ctx.fillStyle = "#e8eefccc";
    ctx.font = `${Math.max(11, Math.round(dim.h * 0.04))}px monospace`;
    ctx.textAlign = "center";
    ctx.fillText(e.name, e.x, e.y - dim.h * 0.82 + bobY);
    ctx.textAlign = "left";

    if (debug.hurtbox) {
      const hurt = e.hurtbox();
      if (hurt) {
        ctx.strokeStyle = "#3ecf8e";
        ctx.lineWidth = 1;
        ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);
      }
    }
    if (debug.hitbox) {
      const hit = e.hitbox();
      if (hit) {
        ctx.strokeStyle = "#e23d3d";
        ctx.lineWidth = 1;
        ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      }
    }
    if (debug.foot) {
      ctx.fillStyle = "#ffc14d";
      ctx.beginPath();
      ctx.arc(e.x, e.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
