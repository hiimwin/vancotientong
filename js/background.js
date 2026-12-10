/** Parallax animated arena background + controlled screen shake. */

export class ArenaBackground {
  /**
   * @param {{ far: HTMLImageElement|null, fx: HTMLImageElement|null }} layers
   */
  constructor(layers = {}) {
    this.far = layers.far || null;
    this.fx = layers.fx || null;
    this.t = 0;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  /** Trigger brief camera shake (skill hit / burst). amp ~ pixels. */
  punch(amp = 6) {
    this.shake = Math.max(this.shake, Math.min(14, amp));
  }

  update(dt) {
    this.t += dt;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 28);
      const a = this.shake;
      this.shakeX = (Math.random() * 2 - 1) * a;
      this.shakeY = (Math.random() * 2 - 1) * a * 0.65;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  /**
   * Draw parallax layers behind the arena (screen-space, before camera translate).
   * @param {CanvasRenderingContext2D} ctx
   * @param {{x:number,y:number,w:number,h:number}} cam
   */
  draw(ctx, cam) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(this.shakeX, this.shakeY);

    const w = cam.w;
    const h = cam.h;

    // Fallback gradient if images missing
    if (!this.far) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#2a1830");
      g.addColorStop(0.45, "#1a2238");
      g.addColorStop(1, "#0c1018");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else {
      const parallax = 0.18;
      const drift = Math.sin(this.t * 0.12) * 8;
      const ox = -((cam.x * parallax) % w) + drift;
      this._drawCover(ctx, this.far, ox, 0, w, h);
      this._drawCover(ctx, this.far, ox + w, 0, w, h);
    }

    // Soft vignette so sprites pop in center
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.55, h * 0.15, w * 0.5, h * 0.5, h * 0.85);
    vg.addColorStop(0, "#00000000");
    vg.addColorStop(1, "#00000055");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    if (this.fx) {
      const fxParallax = 0.35;
      const mist = Math.sin(this.t * 0.22) * 14 + Math.cos(this.t * 0.11) * 6;
      const ox = -((cam.x * fxParallax + this.t * 18) % w) + mist;
      ctx.globalAlpha = 0.42 + Math.sin(this.t * 0.9) * 0.06;
      this._drawCover(ctx, this.fx, ox, Math.sin(this.t * 0.17) * 4, w, h);
      this._drawCover(ctx, this.fx, ox + w, Math.sin(this.t * 0.17) * 4, w, h);
      ctx.globalAlpha = 1;
    }

    // Subtle spirit pulse on left/right (duel aura hint)
    ctx.globalAlpha = 0.12 + Math.sin(this.t * 1.4) * 0.04;
    const left = ctx.createRadialGradient(0, h * 0.55, 10, 0, h * 0.55, w * 0.35);
    left.addColorStop(0, "#ff7a3a");
    left.addColorStop(1, "#ff7a3a00");
    ctx.fillStyle = left;
    ctx.fillRect(0, 0, w * 0.4, h);
    const right = ctx.createRadialGradient(w, h * 0.55, 10, w, h * 0.55, w * 0.35);
    right.addColorStop(0, "#5ad6ff");
    right.addColorStop(1, "#5ad6ff00");
    ctx.fillStyle = right;
    ctx.fillRect(w * 0.6, 0, w * 0.4, h);
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  _drawCover(ctx, img, x, y, w, h) {
    if (!img || !img.complete) return;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
}
