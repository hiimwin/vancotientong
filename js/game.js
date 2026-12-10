import { SfxBus } from "./audio.js";
import { UnifiedInputManager } from "./input.js";
import { CombatEntity, CombatState, resolveHits } from "./combat.js";
import { WorldMapScene } from "./world.js";
import {
  COMBAT_SCALE,
  SPAWN_HALF_GAP,
  BODY_RADIUS,
  fitCombatScale,
} from "./combatScale.js";
import { ArenaBackground } from "./background.js";
import { TouchControls, mergeInput } from "./touchControls.js";

/** Bump this when sprite/audio assets change so browsers skip stale CDN/browser cache. */
const ASSET_CACHE_VER = "20251210v3";

const ELEMENT_META = {
  fire_tier3: { name: "Hỏa Tu", color: "#ff6a2a", short: "Hỏa" },
  wood_t3: { name: "Mộc Linh", color: "#3ecf8e", short: "Mộc" },
  thunder_t3: { name: "Lôi Tôn", color: "#b46bff", short: "Lôi" },
  frost_talisman_t3: { name: "Băng Tiên", color: "#5ad6ff", short: "Băng" },
};

function withCacheBust(src) {
  if (!src || typeof src !== "string") return src;
  if (/^https?:\/\//i.test(src) || src.startsWith("data:")) return src;
  const join = src.includes("?") ? "&" : "?";
  return `${src}${join}v=${ASSET_CACHE_VER}`;
}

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
  p1cds: document.getElementById("p1-cds"),
  p2hp: document.querySelector("#p2-hud .bar.hp > i"),
  p2mp: document.querySelector("#p2-hud .bar.mp > i"),
  p2burst: document.querySelector("#p2-hud .bar.burst > i"),
  p2name: document.querySelector("#p2-hud .name"),
  p2meta: document.querySelector("#p2-hud .meta"),
  p2icon: document.querySelector("#p2-hud img.icon"),
};

const toastEl = document.getElementById("toast");
const fpsEl = document.getElementById("fps-readout");
const rotateGate = document.getElementById("rotate-gate");

const input = new UnifiedInputManager();
const sfx = new SfxBus();
const world = new WorldMapScene(2400, 1400);

const touch = new TouchControls({
  root: document.getElementById("touch-ui"),
  joystick: document.getElementById("vjoy"),
  stick: document.getElementById("vjoy-stick"),
  buttons: {
    LightAttack: document.querySelector('.vbtn[data-action="LightAttack"]'),
    HeavyAttack: document.querySelector('.vbtn[data-action="HeavyAttack"]'),
    Skill: document.querySelector('.vbtn[data-action="Skill"]'),
    Burst: document.querySelector('.vbtn[data-action="Burst"]'),
    Dash: document.querySelector('.vbtn[data-action="Dash"]'),
  },
});

let manifests = {};
let manifest = null;
let images = {};
let entities = [];
let p1 = null;
let p2 = null;
let mode = "p1_vs_bot";
let p1Element = "fire_tier3";
let arenaBg = null;
let debug = { hitbox: false, hurtbox: false, foot: false, fps: true };
let lastT = performance.now();
let fps = 60;
let fpsAccum = 0;
let fpsFrames = 0;
let landscapeOk = false;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

async function loadImage(src) {
  const url = withCacheBust(src);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("fail " + url));
    img.src = url;
  });
}

function isMobileLike() {
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  );
}

function isLandscape() {
  return window.matchMedia("(orientation: landscape)").matches || window.innerWidth > window.innerHeight;
}

function updateRotateGate() {
  const mobile = isMobileLike();
  const ok = !mobile || isLandscape();
  landscapeOk = ok;
  if (rotateGate) {
    if (ok) rotateGate.setAttribute("hidden", "");
    else rotateGate.removeAttribute("hidden");
  }
  touch.setEnabled(mobile && ok);
  document.body.classList.toggle("mobile-play", mobile && ok);
}

async function collectImagePaths(man) {
  const paths = new Set();
  for (const f of man.combat?.frames || []) if (f?.file) paths.add(f.file);
  for (const ms of Object.values(man.moveSets || {})) {
    for (const fr of ms.frames || []) if (fr?.file) paths.add(fr.file);
  }
  for (const pack of Object.values(man.vfx?.bySkill || {})) {
    for (const fr of pack.frames || []) if (fr?.file) paths.add(fr.file);
  }
  for (const t of man.ui?.tiers || []) {
    if (t.portrait) paths.add(t.portrait);
    if (t.icon) paths.add(t.icon);
  }
  return paths;
}

async function boot() {
  const ids = Object.keys(ELEMENT_META);
  const loaded = await Promise.all(
    ids.map(async (id) => {
      const man = await fetch(withCacheBust(`assets/${id}/manifest.json`)).then((r) => r.json());
      return [id, man];
    })
  );
  manifests = Object.fromEntries(loaded);
  manifest = manifests[p1Element];

  await sfx.init(manifest.audio || {});

  const paths = new Set([
    "assets/ui/bg/arena_far.jpg",
    "assets/ui/bg/arena_fx.jpg",
  ]);
  for (const id of ids) {
    for (const p of await collectImagePaths(manifests[id])) paths.add(p);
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

  arenaBg = new ArenaBackground({
    far: images["assets/ui/bg/arena_far.jpg"],
    fx: images["assets/ui/bg/arena_fx.jpg"],
  });
  world.setBackground(arenaBg);

  applyElementIcons();
  updateRotateGate();
  resize();
  spawnMode(mode);
  bindUi();
  requestAnimationFrame(frame);
  toast("Đấu trường sẵn sàng · WASD + J/K/U/I hoặc joystick mobile");
}

function applyElementIcons() {
  const man = manifests[p1Element] || manifest;
  const t3 = man?.ui?.tiers?.find((t) => t.id === "tier3");
  const icon = t3?.icon;
  if (icon && images[icon]) {
    if (hud.p1icon) hud.p1icon.src = icon;
    if (hud.p2icon) hud.p2icon.src = icon;
  }
}

function fighterName(prefix, elementId) {
  const meta = ELEMENT_META[elementId] || ELEMENT_META.fire_tier3;
  return `${prefix} ${meta.name}`;
}

function spawnMode(nextMode) {
  mode = nextMode || mode;
  const cx = world.width / 2;
  const cy = world.height / 2;
  const gap = SPAWN_HALF_GAP;
  const man = manifests[p1Element] || manifest;
  manifest = man;
  const color = ELEMENT_META[p1Element]?.color || "#ff6a2a";

  p1 = new CombatEntity({
    kind: "player",
    name: fighterName("P1", p1Element),
    x: cx - gap,
    y: cy,
    facing: 1,
    team: 1,
    manifest: man,
    images,
    color,
    radius: BODY_RADIUS,
  });

  if (mode === "local_2p") {
    p2 = new CombatEntity({
      kind: "player",
      name: fighterName("P2", p1Element),
      x: cx + gap,
      y: cy,
      facing: -1,
      team: 2,
      manifest: man,
      images,
      color: "#4da3ff",
      radius: BODY_RADIUS,
    });
  } else if (mode === "p1_vs_dummy") {
    p2 = new CombatEntity({
      kind: "dummy",
      name: "Bù nhìn",
      x: cx + gap + Math.round(18 * COMBAT_SCALE * 0.35),
      y: cy,
      facing: -1,
      team: 2,
      manifest: man,
      images,
      ai: true,
      color: "#9aa4bf",
      radius: BODY_RADIUS,
    });
  } else {
    p2 = new CombatEntity({
      kind: "enemy",
      name: `Bot ${ELEMENT_META[p1Element]?.short || "Hỏa"}`,
      x: cx + gap + Math.round(18 * COMBAT_SCALE * 0.35),
      y: cy,
      facing: -1,
      team: 2,
      manifest: man,
      images,
      ai: true,
      color: "#c44dff",
      radius: BODY_RADIUS,
    });
  }

  const farm = [
    new CombatEntity({
      kind: "farm",
      name: "Yêu linh (farm)",
      x: cx - 520,
      y: cy - 260,
      facing: 1,
      team: 9,
      manifest: man,
      images,
      ai: true,
      color: "#d9782c",
      radius: Math.round(BODY_RADIUS * 0.7),
    }),
    new CombatEntity({
      kind: "farm",
      name: "Yêu linh (farm)",
      x: cx + 560,
      y: cy + 300,
      facing: -1,
      team: 9,
      manifest: man,
      images,
      ai: true,
      color: "#d9782c",
      radius: Math.round(BODY_RADIUS * 0.7),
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
  applyElementIcons();
  highlightModeButtons();
  highlightElementButtons();
}

function highlightModeButtons() {
  for (const btn of document.querySelectorAll("[data-mode]")) {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  }
}

function highlightElementButtons() {
  for (const btn of document.querySelectorAll("[data-element]")) {
    btn.classList.toggle("active", btn.dataset.element === p1Element);
  }
}

function setElement(id) {
  if (!manifests[id]) {
    toast("Chưa có hệ này");
    return;
  }
  p1Element = id;
  manifest = manifests[id];
  sfx.init(manifest.audio || {}).catch(() => {});
  spawnMode(mode);
  toast(`Đổi hệ → ${ELEMENT_META[id]?.short || id}`);
}

function busyRatio(e) {
  if (!e) return 0;
  const busy = [CombatState.Startup, CombatState.Active, CombatState.Recovery, CombatState.Dash, CombatState.Hitstun];
  if (!busy.includes(e.state)) return 0;
  const phase = e._phase;
  if (!phase) return e.state === CombatState.Dash ? Math.min(1, e.stateTime / (e.dashDuration || 0.16)) : 0.5;
  const total = (phase.startup || 0) + 0.2 + (phase.recovery || 0);
  return Math.max(0, Math.min(1, 1 - e.stateTime / Math.max(0.05, total)));
}

function bindUi() {
  document.getElementById("btn-sfx")?.addEventListener("click", (e) => {
    sfx.setEnabled(!sfx.enabled);
    e.currentTarget.classList.toggle("active", sfx.enabled);
    e.currentTarget.textContent = sfx.enabled ? "SFX" : "SFX tắt";
  });

  const cfgBtn = document.getElementById("btn-cfg");
  const cfgPanel = document.getElementById("cfg-panel");
  cfgBtn?.addEventListener("click", () => {
    const open = cfgPanel.hasAttribute("hidden");
    if (open) {
      cfgPanel.removeAttribute("hidden");
      cfgPanel.classList.remove("collapsed");
      cfgBtn.setAttribute("aria-expanded", "true");
    } else {
      cfgPanel.setAttribute("hidden", "");
      cfgPanel.classList.add("collapsed");
      cfgBtn.setAttribute("aria-expanded", "false");
    }
    resize();
  });

  const helpBtn = document.getElementById("btn-help");
  const panel = document.getElementById("panel");
  helpBtn?.addEventListener("click", () => {
    const open = panel.hasAttribute("hidden");
    if (open) {
      panel.removeAttribute("hidden");
      panel.classList.remove("collapsed");
      helpBtn.setAttribute("aria-expanded", "true");
      helpBtn.textContent = "Phím ▴";
    } else {
      panel.setAttribute("hidden", "");
      panel.classList.add("collapsed");
      helpBtn.setAttribute("aria-expanded", "false");
      helpBtn.textContent = "Phím";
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
  for (const btn of document.querySelectorAll("[data-element]")) {
    btn.addEventListener("click", () => setElement(btn.dataset.element));
  }

  document.getElementById("btn-restart")?.addEventListener("click", () => {
    spawnMode(mode);
    toast("Đánh lại!");
  });

  document.getElementById("btn-reset-input")?.addEventListener("click", () => {
    input.resetDefaults();
    renderRemapTable();
    toast("Đã reset gán phím");
  });

  document.getElementById("p1-device")?.addEventListener("change", (e) => {
    input.setDevice("p1", e.target.value);
    renderPadSelects();
  });
  document.getElementById("p2-device")?.addEventListener("change", (e) => {
    input.setDevice("p2", e.target.value);
    renderPadSelects();
  });

  document.getElementById("btn-enter-landscape")?.addEventListener("click", () => {
    updateRotateGate();
    if (landscapeOk) {
      resize();
      toast("Vào trận!");
    } else {
      toast("Hãy xoay ngang máy trước");
    }
  });

  canvas.addEventListener("pointerdown", () => sfx.resume());
  window.addEventListener("resize", () => {
    updateRotateGate();
    resize();
  });
  window.addEventListener("orientationchange", () => {
    setTimeout(() => {
      updateRotateGate();
      resize();
    }, 180);
  });

  input.onBindingsChanged = () => renderRemapTable();
  renderRemapTable();
  renderPadSelects();
  setInterval(renderPadSelects, 1200);
}

function renderPadSelects() {
  const pads = input.getPadList();
  const info = document.getElementById("pad-info");
  if (info) {
    info.textContent = pads.length
      ? pads.map((p) => `#${p.index} ${p.id}`).join(" | ")
      : "Chưa có tay cầm — dùng bàn phím hoặc joystick mobile.";
  }
  for (const player of ["p1", "p2"]) {
    const sel = document.getElementById(`${player}-pad`);
    const dev = document.getElementById(`${player}-device`);
    if (!sel || !dev) continue;
    const cur = input.bindings[player].gamepadIndex;
    sel.innerHTML =
      `<option value="">(none)</option>` +
      pads
        .map(
          (p) =>
            `<option value="${p.index}" ${cur === p.index ? "selected" : ""}>#${p.index}</option>`
        )
        .join("");
    sel.onchange = () => {
      if (sel.value === "") return;
      input.setGamepadIndex(player, Number(sel.value));
      dev.value = "gamepad";
    };
    dev.value = input.bindings[player].device;
  }
}

function renderRemapTable() {
  const tb = document.querySelector("#remap-table tbody");
  if (!tb) return;
  const rows = [
    ["MoveLeft", "Trái"],
    ["MoveRight", "Phải"],
    ["MoveUp", "Lên"],
    ["MoveDown", "Xuống"],
    ["Dash", "Lướt"],
    ["Block", "Đỡ"],
    ["LightAttack", "ATK"],
    ["HeavyAttack", "Skill1"],
    ["Skill", "Skill2"],
    ["Burst", "Skill3"],
  ];
  tb.innerHTML = "";
  for (const [key, label] of rows) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${label}</td>
      <td><button type="button" data-p="p1" data-k="${key}">${input.bindings.p1.keyboard[key] || "-"}</button></td>
      <td><button type="button" data-p="p2" data-k="${key}">${input.bindings.p2.keyboard[key] || "-"}</button></td>`;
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
  const w = Math.max(320, Math.floor(wrap?.clientWidth || window.innerWidth || 960));
  const h = Math.max(240, Math.floor(wrap?.clientHeight || window.innerHeight * 0.75 || 540));
  canvas.width = w;
  canvas.height = h;
  const mobile = isMobileLike() && isLandscape();
  fitCombatScale(w, h, { mobile });
  world.setCameraSize(w, h);
  world.rebuildProps?.();
  ctx.imageSmoothingEnabled = false;
  if (p1) p1.radius = BODY_RADIUS;
  if (p2) p2.radius = BODY_RADIUS;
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
    if (hud.p1meta) {
      hud.p1meta.textContent = `${p1.state} · c${p1.combo}${p1.inBurst ? " · BURST" : ""}`;
    }
    const busy = busyRatio(p1);
    if (hud.p1cds) {
      for (const span of hud.p1cds.querySelectorAll("[data-cd]")) {
        const i = span.querySelector("i");
        if (!i) continue;
        // While attacking, show recovery as shared busy bar on all skills
        i.style.transform = `scaleX(${busy})`;
      }
    }
    // Touch button cooldown rings
    for (const [action, el] of Object.entries(touch.buttons || {})) {
      if (!el) continue;
      const cd = el.querySelector(".cd");
      if (cd) cd.style.setProperty("--cd", `${Math.round(busy * 100)}%`);
    }
  }
  if (p2) {
    fill(hud.p2hp, p2.hp / p2.maxHp);
    fill(hud.p2mp, p2.mp / p2.maxMp);
    fill(hud.p2burst, p2.burstTimer / (p2.burstCfg.duration || 6));
    if (hud.p2name) hud.p2name.textContent = p2.name;
    if (hud.p2meta) {
      hud.p2meta.textContent = `${p2.state} · ${p2.kind}${p2.inBurst ? " · BURST" : ""}`;
    }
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

  if (arenaBg) arenaBg.update(dt);

  input.update();
  const touchState = touch.enabled ? touch.update() : null;
  let i1 = input.get("p1");
  if (touch.enabled) i1 = mergeInput(i1, touchState);
  const i2 = input.get("p2");

  // Gate combat while rotate overlay is up
  if (!landscapeOk && isMobileLike()) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (arenaBg) arenaBg.draw(ctx, world.camera);
    requestAnimationFrame(frame);
    return;
  }

  for (const e of entities) {
    if (e === p1) e.update(dt, i1, world);
    else if (e === p2 && mode === "local_2p") e.update(dt, i2, world);
    else e.update(dt, null, world);

    const sound = e.consumeSfx();
    if (sound) sfx.play(sound);
  }

  resolveHits(entities, (atk) => {
    if (arenaBg) {
      const amp = atk.animName === "burst" ? 10 : atk.animName === "skill" ? 7 : 5;
      arenaBg.punch(amp);
    }
  });
  world.updateCamera(dt);
  updateHud();

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  world.draw(ctx, debug);

  if (debug.fps) {
    fpsEl.textContent = `${fps.toFixed(0)} FPS | ${mode} | ${ELEMENT_META[p1Element]?.short || p1Element} | ×${COMBAT_SCALE}`;
  } else {
    fpsEl.textContent = `${mode} | ×${COMBAT_SCALE}`;
  }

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
  toast("Lỗi tải game — mở bằng local server / Firebase");
});
