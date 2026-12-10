/** Mobile virtual joystick + action buttons → same action schema as keyboard/gamepad. */

function blank() {
  return {
    MoveX: 0,
    MoveY: 0,
    Dash: false,
    Block: false,
    LightAttack: false,
    HeavyAttack: false,
    Skill: false,
    Burst: false,
    DashPressed: false,
    BlockPressed: false,
    LightAttackPressed: false,
    HeavyAttackPressed: false,
    SkillPressed: false,
    BurstPressed: false,
  };
}

export class TouchControls {
  /**
   * @param {{ root: HTMLElement, joystick: HTMLElement, stick: HTMLElement, buttons: Record<string, HTMLElement> }} els
   */
  constructor(els) {
    this.root = els.root;
    this.joystick = els.joystick;
    this.stick = els.stick;
    this.buttons = els.buttons || {};
    this.enabled = false;
    this.state = blank();
    this.prev = blank();
    this._joyId = null;
    this._origin = { x: 0, y: 0 };
    this._radius = 54;
    this._held = new Set();
    this._bind();
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.root) this.root.classList.toggle("active", this.enabled);
    if (!this.enabled) {
      this.state = blank();
      this._held.clear();
      this._joyId = null;
      this._resetStick();
    }
  }

  _bind() {
    if (!this.joystick) return;
    const joy = this.joystick;
    joy.addEventListener("pointerdown", (e) => this._joyDown(e), { passive: false });
    window.addEventListener("pointermove", (e) => this._joyMove(e), { passive: false });
    window.addEventListener("pointerup", (e) => this._joyUp(e));
    window.addEventListener("pointercancel", (e) => this._joyUp(e));

    for (const [action, el] of Object.entries(this.buttons)) {
      if (!el) continue;
      el.addEventListener(
        "pointerdown",
        (e) => {
          e.preventDefault();
          el.setPointerCapture?.(e.pointerId);
          this._held.add(action);
          el.classList.add("pressed");
        },
        { passive: false }
      );
      const up = (e) => {
        this._held.delete(action);
        el.classList.remove("pressed");
        try {
          el.releasePointerCapture?.(e.pointerId);
        } catch (_) {}
      };
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("pointerleave", () => {
        // keep held if still capturing; ignore leave while pressed
      });
    }
  }

  _joyDown(e) {
    if (!this.enabled) return;
    e.preventDefault();
    this._joyId = e.pointerId;
    const r = this.joystick.getBoundingClientRect();
    this._origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    this._radius = Math.min(r.width, r.height) * 0.38;
    this.joystick.setPointerCapture?.(e.pointerId);
    this._joyMove(e);
  }

  _joyMove(e) {
    if (!this.enabled || this._joyId !== e.pointerId) return;
    e.preventDefault();
    let dx = e.clientX - this._origin.x;
    let dy = e.clientY - this._origin.y;
    const mag = Math.hypot(dx, dy) || 1;
    const max = this._radius;
    if (mag > max) {
      dx = (dx / mag) * max;
      dy = (dy / mag) * max;
    }
    this.stick.style.transform = `translate(${dx}px, ${dy}px)`;
    this.state.MoveX = dx / max;
    this.state.MoveY = dy / max;
  }

  _joyUp(e) {
    if (this._joyId !== e.pointerId) return;
    this._joyId = null;
    this.state.MoveX = 0;
    this.state.MoveY = 0;
    this._resetStick();
  }

  _resetStick() {
    if (this.stick) this.stick.style.transform = "translate(0px, 0px)";
  }

  /** Call once per frame after keyboard sampling to produce edge presses. */
  update() {
    this.prev = { ...this.state };
    const s = this.state;
    s.LightAttack = this._held.has("LightAttack");
    s.HeavyAttack = this._held.has("HeavyAttack");
    s.Skill = this._held.has("Skill");
    s.Burst = this._held.has("Burst");
    s.Dash = this._held.has("Dash");
    s.Block = this._held.has("Block");
    for (const btn of ["Dash", "Block", "LightAttack", "HeavyAttack", "Skill", "Burst"]) {
      s[`${btn}Pressed`] = s[btn] && !this.prev[btn];
    }
    const mag = Math.hypot(s.MoveX, s.MoveY);
    if (mag < 0.18) {
      s.MoveX = 0;
      s.MoveY = 0;
    } else if (mag > 1) {
      s.MoveX /= mag;
      s.MoveY /= mag;
    }
    return s;
  }

  get() {
    return this.state;
  }
}

/** Merge touch over keyboard for P1 on mobile (OR axes / buttons). */
export function mergeInput(base, touch) {
  if (!touch) return base;
  const out = { ...base };
  if (Math.abs(touch.MoveX) > 0.05 || Math.abs(touch.MoveY) > 0.05) {
    out.MoveX = touch.MoveX;
    out.MoveY = touch.MoveY;
  }
  for (const btn of ["Dash", "Block", "LightAttack", "HeavyAttack", "Skill", "Burst"]) {
    out[btn] = !!(base[btn] || touch[btn]);
    out[`${btn}Pressed`] = !!(base[`${btn}Pressed`] || touch[`${btn}Pressed`]);
  }
  return out;
}
