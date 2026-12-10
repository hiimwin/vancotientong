import { SfxBus } from "./audio.js";
import { UnifiedInputManager } from "./input.js";
import { CombatEntity, resolveHits } from "./combat.js";
import { WorldMapScene } from "./world.js";
import { COMBAT_SCALE, SPAWN_HALF_GAP } from "./combatScale.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d", { alpha: false });
ctx.imageSmoothingEnabled = false;

const hud = {
  p1hp: document.querySelector("#p1-hud .bar.hp > i"),
  p1mp: document.querySelector("#p1-hud .bar.mp > i"),
  p1burst: document.querySelector("#p1-hud .bar.burst > i"),
  p1name: document.querySelector("#p1-hud .name"),
  p1meta: document.querySelector("#p1-hud .meta"),
  p1icon: document.querySelector("#p1-hud img.icon"),
  p2hp: document.querySelector("#p2-hud .bar.hp > i"),
  p2mp: document.querySelector("#p2-hud .bar.mp > i"),
  p2burst: document.querySelector("#p2-hud .bar.burst > i"),
  p2name: document.querySelector("#p2-hud .name"),
  p2meta: document.querySelector("#p2-hud .meta"),
  p2icon: document.querySelector("#p2-hud img.icon"),
};

const toastEl = document.getElementById("toast");
const fpsEl = document.getElementById("fps-readout");

const input = new UnifiedInputManager();
const sfx = new SfxBus();
const world = new WorldMapScene(2400, 1400);

let manifest = null;
let images = {};
let entities = [];
let p1 = null;
let p2 = null;
let mode = "p1_vs_bot"; // p1_vs_bot | local_2p | p1_vs_dummy
let debug = { hitbox: false, hurtbox: false, foot: false, fps: true };
let lastT = performance.now();
let fps = 60;
let fpsAccum = 0;
let fpsFrames = 0;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("fail " + src));
    img.src = src;
  });
}

async function boot() {
  manifest = await fetch("assets/fire_tier3/manifest.json").then((r) => r.json());
  await sfx.init(manifest.audio);

  const paths = new Set();
  for (const f of manifest.combat.frames || []) if (f?.file) paths.add(f.file);
  // Multi move-set frames (idle / normal_attack / skill_1 / skill_2 / skill_3)
  for (const ms of Object.values(manifest.moveSets || {})) {
    for (const fr of ms.frames || []) if (fr?.file) paths.add(fr.file);
    for (const idx of ms.frameIndices || []) {
      const fr = ms.frames?.[idx] || manifest.combat.frames?.[idx];
      if (fr?.file) paths.add(fr.file);
    }
  }
  // Skill VFX frames (linked to skill_1 / skill_2 / skill_3)
  for (const pack of Object.values((manifest.vfx && manifest.vfx.bySkill) || {})) {
    for (const fr of pack.frames || []) if (fr?.file) paths.add(fr.file);
  }
  for (const t of (manifest.ui && manifest.ui.tiers) || []) {
    paths.add(t.portrait);
    paths.add(t.icon);
  }
  const entries = await Promise.all(
    [...paths].map(async (p) => {
      try {
        return [p, await loadImage(p)];
      } catch {
        console.warn("Missing image", p);
        return [p, null];
      }
    })
  );
  images = Object.fromEntries(entries);

  const t3 = manifest.ui.tiers.find((t) => t.id === "tier3");
  if (t3 && images[t3.icon]) {
    hud.p1icon.src = t3.icon;
    hud.p2icon.src = t3.icon;
  }

  resize();
  spawnMode(mode);
  bindUi();
  requestAnimationFrame(frame);
  const map = manifest.inputMap || {};
  toast(
    `P1: WASD | J=${map.LightAttack?.moveSet || "normal_attack"} | K=${map.HeavyAttack?.moveSet || "skill_1"} | U=${map.Skill?.moveSet || "skill_2"} | I=${map.Burst?.moveSet || "skill_3"}`
  );
}

function spawnMode(nextMode) {
  mode = nextMode;
  const cx = world.width / 2;
  const cy = world.height / 2;
  // Wider spawn for x3–x4 fighters so 1v1 / Local 2P don't overlap
  const gap = SPAWN_HALF_GAP;
  p1 = new CombatEntity({
    kind: "player",
    name: "P1 Hỏa Tu",
    x: cx - gap,
    y: cy,
    facing: 1,
    team: 1,
    manifest,
    images,
    color: "#ff6a2a",
  });

  if (mode === "local_2p") {
    p2 = new CombatEntity({
      kind: "player",
      name: "P2 Hỏa Tu",
      x: cx + gap,
      y: cy,
      facing: -1,
      team: 2,
      manifest,
      images,
      color: "#4da3ff",
    });
  } else if (mode === "p1_vs_dummy") {
    p2 = new CombatEntity({
      kind: "dummy",
      name: "Bù nhìn",
      x: cx + gap + Math.round(20 * COMBAT_SCALE * 0.3),
      y: cy,
      facing: -1,
      team: 2,
      manifest,
      images,
      ai: true,
      color: "#9aa4bf",
    });
  } else {
    p2 = new CombatEntity({
      kind: "enemy",
      name: "Bot Hỏa",
      x: cx + gap + Math.round(20 * COMBAT_SCALE * 0.3),
      y: cy,
      facing: -1,
      team: 2,
      manifest,
      images,
      ai: true,
      color: "#c44dff",
    });
  }

  // Farm targets for map-flow verification
  const farm = [
    new CombatEntity({
      kind: "farm",
      name: "Yêu Hỏa (farm)",
      x: cx - 520,
      y: cy - 260,
      facing: 1,
      team: 9,
      manifest,
      images,
      ai: true,
      color: "#d9782c",
    }),
    new CombatEntity({
      kind: "farm",
      name: "Yêu Hỏa (farm)",
      x: cx + 560,
      y: cy + 300,
      facing: -1,
      team: 9,
      manifest,
      images,
      ai: true,
      color: "#d9782c",
    }),
  ];
  for (const f of farm) {
    f.maxHp = 40;
    f.hp = 40;
    f.moveSpeed = 90;
  }

  entities = [p1, p2, ...farm];
  world.setEntities(entities);
  world.focus = p1;
  highlightModeButtons();
}

function highlightModeButtons() {
  for (const btn of document.querySelectorAll("[data-mode]")) {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  }
}

function bindUi() {
  document.getElementById("btn-sfx").addEventListener("click", (e) => {
    sfx.setEnabled(!sfx.enabled);
    e.currentTarget.classList.toggle("active", sfx.enabled);
    e.currentTarget.textContent = sfx.enabled ? "SFX: Bật" : "SFX: Tắt";
  });

  const helpBtn = document.getElementById("btn-help");
  const panel = document.getElementById("panel");
  helpBtn.addEventListener("click", () => {
    const open = panel.hasAttribute("hidden");
    if (open) {
      panel.removeAttribute("hidden");
      panel.classList.remove("collapsed");
      helpBtn.setAttribute("aria-expanded", "true");
      helpBtn.textContent = "Điều khiển ▴";
    } else {
      panel.setAttribute("hidden", "");
      panel.classList.add("collapsed");
      helpBtn.setAttribute("aria-expanded", "false");
      helpBtn.textContent = "Điều khiển ▾";
    }
    resize();
  });

  for (const key of ["hitbox", "hurtbox", "foot", "fps"]) {
    const el = document.getElementById(`dbg-${key}`);
    if (!el) continue;
    el.addEventListener("click", () => {
      debug[key] = !debug[key];
      el.classList.toggle("active", debug[key]);
    });
    el.classList.toggle("active", !!debug[key]);
  }

  for (const btn of document.querySelectorAll("[data-mode]")) {
    btn.addEventListener("click", () => spawnMode(btn.dataset.mode));
  }

  const restartBtn = document.getElementById("btn-restart");
  if (restartBtn) {
    restartBtn.addEventListener("click", () => {
      spawnMode(mode);
      toast("Đánh lại!");
    });
  }

  document.getElementById("btn-reset-input").addEventListener("click", () => {
    input.resetDefaults();
    renderRemapTable();
    toast("Đã reset gán phím mặc định");
  });

  document.getElementById("p1-device").addEventListener("change", (e) => {
    input.setDevice("p1", e.target.value);
    renderPadSelects();
  });
  document.getElementById("p2-device").addEventListener("change", (e) => {
    input.setDevice("p2", e.target.value);
    renderPadSelects();
  });

  canvas.addEventListener("pointerdown", () => sfx.resume());
  window.addEventListener("resize", resize);
  input.onBindingsChanged = () => renderRemapTable();
  renderRemapTable();
  renderPadSelects();
  setInterval(renderPadSelects, 1000);
}

function renderPadSelects() {
  const pads = input.getPadList();
  const info = document.getElementById("pad-info");
  info.textContent = pads.length
    ? pads.map((p) => `#${p.index} ${p.id} (${p.mapping || "raw"})`).join(" | ")
    : "Chưa phát hiện tay cầm — cắm USB/Bluetooth rồi nhấn nút bất kỳ.";

  for (const player of ["p1", "p2"]) {
    const sel = document.getElementById(`${player}-pad`);
    const cur = input.bindings[player].gamepadIndex;
    sel.innerHTML = `<option value="">(none)</option>` + pads.map((p) =>
      `<option value="${p.index}" ${cur === p.index ? "selected" : ""}>#${p.index}</option>`
    ).join("");
    sel.onchange = () => {
      const v = sel.value;
      if (v === "") return;
      input.setGamepadIndex(player, Number(v));
      document.getElementById(`${player}-device`).value = "gamepad";
    };
    document.getElementById(`${player}-device`).value = input.bindings[player].device;
  }
}

function renderRemapTable() {
  const tb = document.querySelector("#remap-table tbody");
  const rows = [
    ["MoveLeft", "Trái"],
    ["MoveRight", "Phải"],
    ["MoveUp", "Lên"],
    ["MoveDown", "Xuống"],
    ["Dash", "Lướt"],
    ["Block", "Đỡ"],
    ["LightAttack", "Đòn nhẹ"],
    ["HeavyAttack", "Trọng kích"],
    ["Skill", "Thương pháp"],
    ["Burst", "Bộc phát"],
  ];
  tb.innerHTML = "";
  for (const [key, label] of rows) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${label}</td>
      <td><button data-p="p1" data-k="${key}">${input.bindings.p1.keyboard[key] || "-"}</button></td>
      <td><button data-p="p2" data-k="${key}">${input.bindings.p2.keyboard[key] || "-"}</button></td>`;
    tb.appendChild(tr);
  }
  tb.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.beginRemap(btn.dataset.p, btn.dataset.k);
      btn.textContent = "...";
      toast(`Nhấn phím mới cho ${btn.dataset.p.toUpperCase()} / ${btn.dataset.k}`);
    });
  });
}

function resize() {
  const wrap = document.getElementById("stage-wrap");
  const w = Math.max(320, Math.floor(wrap.clientWidth || window.innerWidth || 960));
  const h = Math.max(240, Math.floor(wrap.clientHeight || window.innerHeight * 0.75 || 540));
  canvas.width = w;
  canvas.height = h;
  world.setCameraSize(w, h);
  ctx.imageSmoothingEnabled = false;
}

function updateHud() {
  const fill = (el, v) => {
    if (el) el.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`;
  };
  if (p1) {
    fill(hud.p1hp, p1.hp / p1.maxHp);
    fill(hud.p1mp, p1.mp / p1.maxMp);
    fill(hud.p1burst, p1.burstTimer / (p1.burstCfg.duration || 6));
    if (hud.p1name) hud.p1name.textContent = p1.name;
    hud.p1meta.textContent = `${p1.state} · c${p1.combo}${p1.inBurst ? " · BURST" : ""}`;
  }
  if (p2) {
    fill(hud.p2hp, p2.hp / p2.maxHp);
    fill(hud.p2mp, p2.mp / p2.maxMp);
    fill(hud.p2burst, p2.burstTimer / (p2.burstCfg.duration || 6));
    if (hud.p2name) hud.p2name.textContent = p2.name;
    hud.p2meta.textContent = `${p2.state} · ${p2.kind}${p2.inBurst ? " · BURST" : ""}`;
  }
}

function frame(t) {
  const dt = Math.min(0.033, (t - lastT) / 1000);
  lastT = t;
  fpsAccum += dt;
  fpsFrames += 1;
  if (fpsAccum >= 0.5) {
    fps = fpsFrames / fpsAccum;
    fpsAccum = 0;
    fpsFrames = 0;
  }

  input.update();
  const i1 = input.get("p1");
  const i2 = input.get("p2");

  for (const e of entities) {
    if (e === p1) e.update(dt, i1, world);
    else if (e === p2 && mode === "local_2p") e.update(dt, i2, world);
    else e.update(dt, null, world);

    const sound = e.consumeSfx();
    if (sound) sfx.play(sound);
  }

  resolveHits(entities, () => {});
  world.updateCamera(dt);
  updateHud();

  // Draw
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  world.draw(ctx, debug);

  if (debug.fps) {
    fpsEl.textContent = `${fps.toFixed(0)} FPS | ${mode} | scale×${COMBAT_SCALE}`;
  } else {
    fpsEl.textContent = `${mode} | ×${COMBAT_SCALE}`;
  }

  // Respawn farm when dead
  for (const e of entities) {
    if (e.kind === "farm" && !e.alive) {
      e._respawn = (e._respawn || 0) + dt;
      if (e._respawn > 4) {
        e.alive = true;
        e.hp = e.maxHp;
        e._respawn = 0;
      }
    }
  }

  // Round reset if both fighters down-ish
  if (p1 && p2 && (!p1.alive || !p2.alive)) {
    p1._deadT = (p1._deadT || 0) + dt;
    if (p1._deadT > 2.2) {
      spawnMode(mode);
      toast("Hiệp mới!");
    }
  } else if (p1) {
    p1._deadT = 0;
  }

  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  toast("Lỗi tải game — mở bằng local server (xem README)");
});
