/** Normalize keyboard + any HTML5 gamepad into shared action axes/buttons. */
export const ACTIONS = [
  "MoveX",
  "MoveY",
  "Dash",
  "Block",
  "LightAttack",
  "HeavyAttack",
  "Skill",
  "Burst",
];

const DEFAULT_BINDINGS = {
  p1: {
    device: "keyboard",
    keyboard: {
      MoveLeft: "KeyA",
      MoveRight: "KeyD",
      MoveUp: "KeyW",
      MoveDown: "KeyS",
      Dash: "ShiftLeft",
      Block: "KeyL",
      LightAttack: "KeyJ",
      HeavyAttack: "KeyK",
      Skill: "KeyU",
      Burst: "KeyI",
    },
    gamepadIndex: null,
    gamepad: {
      // standard mapping indices + axis
      axisX: 0,
      axisY: 1,
      Dash: 0, // A / Cross
      Block: 1, // B / Circle
      LightAttack: 2, // X / Square
      HeavyAttack: 3, // Y / Triangle
      Skill: 5, // RB
      Burst: 4, // LB
    },
  },
  p2: {
    device: "keyboard",
    keyboard: {
      MoveLeft: "ArrowLeft",
      MoveRight: "ArrowRight",
      MoveUp: "ArrowUp",
      MoveDown: "ArrowDown",
      Dash: "Numpad0",
      Block: "Numpad1",
      LightAttack: "Numpad4",
      HeavyAttack: "Numpad5",
      Skill: "Numpad7",
      Burst: "Numpad8",
    },
    gamepadIndex: 0,
    gamepad: {
      axisX: 0,
      axisY: 1,
      Dash: 0,
      Block: 1,
      LightAttack: 2,
      HeavyAttack: 3,
      Skill: 5,
      Burst: 4,
    },
  },
};

function blankState() {
  return {
    MoveX: 0,
    MoveY: 0,
    Dash: false,
    Block: false,
    LightAttack: false,
    HeavyAttack: false,
    Skill: false,
    Burst: false,
    // edge triggers
    DashPressed: false,
    BlockPressed: false,
    LightAttackPressed: false,
    HeavyAttackPressed: false,
    SkillPressed: false,
    BurstPressed: false,
  };
}

export class UnifiedInputManager {
  constructor() {
    this.bindings = this._load();
    this.keys = new Set();
    this.prev = { p1: blankState(), p2: blankState() };
    this.state = { p1: blankState(), p2: blankState() };
    this.pads = new Map();
    this.listening = null; // { player, actionKey }
    this.onBindingsChanged = null;

    window.addEventListener("keydown", (e) => {
      this.keys.add(e.code);
      if (this.listening) {
        e.preventDefault();
        this._assignKey(this.listening.player, this.listening.actionKey, e.code);
        this.listening = null;
        return;
      }
      // prevent page scroll for arrows/space during play
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());

    window.addEventListener("gamepadconnected", (e) => {
      this.pads.set(e.gamepad.index, e.gamepad);
      this._autoAssignPad(e.gamepad.index);
    });
    window.addEventListener("gamepaddisconnected", (e) => {
      this.pads.delete(e.gamepad.index);
      for (const p of ["p1", "p2"]) {
        if (this.bindings[p].gamepadIndex === e.gamepad.index) {
          this.bindings[p].gamepadIndex = null;
          if (this.bindings[p].device === "gamepad") this.bindings[p].device = "keyboard";
        }
      }
      this._save();
    });
  }

  _load() {
    try {
      const raw = localStorage.getItem("2dbattle.input.v1");
      if (raw) return { ...structuredClone(DEFAULT_BINDINGS), ...JSON.parse(raw) };
    } catch (_) {}
    return structuredClone(DEFAULT_BINDINGS);
  }

  _save() {
    localStorage.setItem("2dbattle.input.v1", JSON.stringify(this.bindings));
    if (this.onBindingsChanged) this.onBindingsChanged(this.bindings);
  }

  resetDefaults() {
    this.bindings = structuredClone(DEFAULT_BINDINGS);
    this._save();
  }

  setDevice(player, device) {
    this.bindings[player].device = device;
    this._save();
  }

  setGamepadIndex(player, index) {
    this.bindings[player].gamepadIndex = index;
    this.bindings[player].device = "gamepad";
    this._save();
  }

  beginRemap(player, actionKey) {
    this.listening = { player, actionKey };
  }

  _assignKey(player, actionKey, code) {
    this.bindings[player].keyboard[actionKey] = code;
    this.bindings[player].device = "keyboard";
    this._save();
  }

  _autoAssignPad(index) {
    // Prefer free P2, then P1
    for (const p of ["p2", "p1"]) {
      const b = this.bindings[p];
      if (b.gamepadIndex == null || b.device !== "gamepad") {
        b.gamepadIndex = index;
        b.device = "gamepad";
        this._save();
        return;
      }
    }
  }

  getPadList() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    const out = [];
    for (const gp of list) {
      if (gp) out.push({ index: gp.index, id: gp.id, mapping: gp.mapping, buttons: gp.buttons.length });
    }
    return out;
  }

  update() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of ["p1", "p2"]) {
      this.prev[p] = { ...this.state[p] };
      this.state[p] = this._samplePlayer(p, pads);
      for (const btn of ["Dash", "Block", "LightAttack", "HeavyAttack", "Skill", "Burst"]) {
        this.state[p][`${btn}Pressed`] = this.state[p][btn] && !this.prev[p][btn];
      }
    }
  }

  _samplePlayer(player, pads) {
    const b = this.bindings[player];
    const s = blankState();
    if (b.device === "gamepad" && b.gamepadIndex != null && pads[b.gamepadIndex]) {
      this._sampleGamepad(s, pads[b.gamepadIndex], b.gamepad);
    } else {
      this._sampleKeyboard(s, b.keyboard);
    }
    // Deadzone / clamp
    const mag = Math.hypot(s.MoveX, s.MoveY);
    if (mag < 0.2) {
      s.MoveX = 0;
      s.MoveY = 0;
    } else if (mag > 1) {
      s.MoveX /= mag;
      s.MoveY /= mag;
    }
    return s;
  }

  _sampleKeyboard(s, kb) {
    const down = (code) => this.keys.has(code);
    s.MoveX = (down(kb.MoveRight) ? 1 : 0) - (down(kb.MoveLeft) ? 1 : 0);
    s.MoveY = (down(kb.MoveDown) ? 1 : 0) - (down(kb.MoveUp) ? 1 : 0);
    s.Dash = down(kb.Dash);
    s.Block = down(kb.Block);
    s.LightAttack = down(kb.LightAttack);
    s.HeavyAttack = down(kb.HeavyAttack);
    s.Skill = down(kb.Skill);
    s.Burst = down(kb.Burst);
  }

  _sampleGamepad(s, gp, map) {
    const axis = (i) => (gp.axes[i] != null ? gp.axes[i] : 0);
    // Prefer standard left stick; also support d-pad buttons 12-15
    let x = axis(map.axisX ?? 0);
    let y = axis(map.axisY ?? 1);
    if (gp.buttons[15]?.pressed) x = 1;
    if (gp.buttons[14]?.pressed) x = -1;
    if (gp.buttons[13]?.pressed) y = 1;
    if (gp.buttons[12]?.pressed) y = -1;

    // Non-standard pads: if mapping empty, fall back to first axes + first buttons
    if (gp.mapping !== "standard" && gp.buttons.length) {
      // keep axis read; buttons remapped by index still work for common pads
    }

    s.MoveX = x;
    s.MoveY = y;
    const pressed = (idx) => !!(gp.buttons[idx] && (gp.buttons[idx].pressed || gp.buttons[idx].value > 0.4));
    s.Dash = pressed(map.Dash);
    s.Block = pressed(map.Block);
    s.LightAttack = pressed(map.LightAttack);
    s.HeavyAttack = pressed(map.HeavyAttack);
    s.Skill = pressed(map.Skill);
    s.Burst = pressed(map.Burst);

    // Hot remap capture while listening: first pressed button
    if (this.listening && this.bindings[this.listening.player].device === "gamepad") {
      for (let i = 0; i < gp.buttons.length; i++) {
        if (pressed(i)) {
          const action = this.listening.actionKey;
          const keyMap = {
            Dash: "Dash",
            Block: "Block",
            LightAttack: "LightAttack",
            HeavyAttack: "HeavyAttack",
            Skill: "Skill",
            Burst: "Burst",
          };
          if (keyMap[action]) {
            this.bindings[this.listening.player].gamepad[keyMap[action]] = i;
            this.listening = null;
            this._save();
          }
          break;
        }
      }
    }
  }

  get(player) {
    return this.state[player] || blankState();
  }
}
