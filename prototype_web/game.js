/* ===========================================================================
   VAN CO TIEN TONG — Ngu Hanh Phong Than (Idle RPG 2.5D, PixiJS 8)
   - Doc assets/database.json; moi muc co co "available".
   - Tai nguyen chua tao ra se dung ban ve thay the (procedural), nho vay
     game chay duoc NGAY va tu dep len khi them anh that.
   =========================================================================== */
'use strict';

const W = 1600, H = 900;
const GROUND_TOP = 560, GROUND_BOT = 830;   // vung dat de xep doi hinh
const PICK = 5;

const EL_COLOR = { kim: 0xE8E8F0, moc: 0x4FBF6A, thuy: 0x4FA8E0, hoa: 0xE8452A, tho: 0xA87B4A };
const EL_LABEL = { kim: 'Kim', moc: 'Mộc', thuy: 'Thủy', hoa: 'Hỏa', tho: 'Thổ' };

let app, DB;
let layerFar, layerNear, layerField, layerFx, layerWeather;
let allies = [], enemies = [], wave = 1, mapIdx = 0;
let shake = 0, scrolling = false, battleOn = false, hitStop = 0;
const textures = new Map();

const $ = (s) => document.querySelector(s);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------- luu / doc tien trinh */
/* Toan bo tien trinh do progression.js quan ly (co checksum). */
function saveGame() { Prog.setRun(picked, mapIdx, wave); }
function loadSave() {
  if (!Prog.load()) return null;
  const s = Prog.S;
  if (!Array.isArray(s.picked) || s.picked.length !== PICK) return null;
  if (!s.picked.every(id => DB.characters.some(c => c.id === id))) return null;
  return { picked: s.picked, map: s.map, wave: s.wave };
}
function wipeSave() { Prog.wipe(); }

/* ---- thanh tai nguyen + thong bao roi do ---- */
function refreshRes() {
  const r = Prog.S.res;
  const frags = Object.values(r.frag || {}).reduce((a, b) => a + b, 0);
  $('#rLT').textContent = r.linhthach.toLocaleString('vi-VN');
  $('#rDD').textContent = r.danduoc.toLocaleString('vi-VN');
  $('#rFR').textContent = frags;
}

function showLoot(g) {
  const bits = [`+${g.linhthach} Linh Thạch`, `+${g.danduoc} Đan Dược`];
  for (const k in g.frags) {
    const sl = Prog.SLOTS.find(s => s.key === k);
    bits.push(`+${g.frags[k]} mảnh ${sl ? sl.name : k}`);
  }
  if (g.shardFor) bits.push('+1 mảnh hồn tướng');
  const t = $('#lootToast');
  t.textContent = 'Vượt ải: ' + bits.join(' · ');
  t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2600);
  refreshRes();
}

/* ---- dong bo lai 1 tuong sau khi nang cap trong bang chi tiet ---- */
function syncHeroFromProgression(evolved) {
  for (const u of allies) {
    const h = Prog.hero(u.data.id);
    const st = Prog.stats(u.data.id, u.data);
    const ratio = u.maxHp ? u.hp / u.maxHp : 1;
    u.maxHp = st.hp; u.hp = Math.round(st.hp * ratio);
    u.atk = st.atk; u.def = st.def; u.speed = st.spd;
    const newTier = Prog.tierOf(h.stage);
    if (newTier !== u.tier) {
      u.tier = newTier;
      u.sprite.texture = spriteFor(u, 'idle');
      burstVfx(u.x, u.y - 120, u.element, true);
      shake = Math.max(shake, 18);
    }
  }
  if (evolved) banner('NGOẠI HÌNH TIẾN HÓA');
  refreshRes(); buildCards();
}


/* ---------------------------------------------------------------- khoi tao */
async function boot() {
  DB = await (await fetch('../assets/database.json?v=' + Date.now())).json();

  app = new PIXI.Application();
  await app.init({ canvas: $('#stage'), width: W, height: H, antialias: true,
                   background: 0x05070b, resolution: 1, autoDensity: false });

  layerFar = new PIXI.Container();
  layerNear = new PIXI.Container();
  layerField = new PIXI.Container(); layerField.sortableChildren = true;
  layerFx = new PIXI.Container();
  layerWeather = new PIXI.Container();
  app.stage.addChild(layerFar, layerNear, layerField, layerFx, layerWeather);

  await preload();
  fitCanvas(); window.addEventListener('resize', fitCanvas);

  HeroPanel.init(() => DB, syncHeroFromProgression);
  refreshRes();
  buildMapButtons();
  buildRoster();
  setMap(0);

  $('#btnFormation').onclick = () => $('#formation').classList.remove('hidden');
  $('#loading').classList.add('hidden');
  app.ticker.add(tick);

  // ----- man hinh khoi dong + doc tien trinh da luu -----
  const save = loadSave();
  if (save) {
    picked = save.picked.slice();
    document.querySelectorAll('.hero').forEach((el, k) =>
      el.classList.toggle('on', picked.includes(DB.characters[k].id)));
    $('#pickCount').textContent = `Đã chọn ${picked.length}/${PICK}`;
    $('#btnStart').disabled = false;
    const names = picked.map(id => DB.characters.find(c => c.id === id).name).join(', ');
    $('#saveInfo').textContent =
      `Tiếp tục: Wave ${save.wave} · Map ${save.map + 1} · ${names}`;
    $('#btnWipe').classList.remove('hidden');
  } else {
    $('#saveInfo').textContent = 'Chưa có tiến trình — bắt đầu hành trình mới.';
  }

  $('#btnPlay').onclick = () => {
    $('#start').classList.add('hidden');
    restart(save || null);
  };
  $('#btnPickHero').onclick = () => {
    $('#start').classList.add('hidden');
    $('#formation').classList.remove('hidden');
  };
  $('#btnWipe').onclick = () => {
    wipeSave();
    $('#saveInfo').textContent = 'Đã xoá tiến trình.';
    $('#btnWipe').classList.add('hidden');
  };
}

/* Tai truoc moi texture co san (available === true) */
async function preload() {
  const urls = new Set();
  for (const c of DB.characters) {
    for (const t of Object.values(c.tiers)) if (t.available) urls.add(t.sprite);
    if (c.skill_pose.available) urls.add(c.skill_pose.sprite);
  }
  for (const g of [...DB.summons, ...DB.vfx, ...DB.minions, ...DB.backgrounds])
    if (g.available) urls.add(g.sprite);

  await Promise.all([...urls].map(async (u) => {
    try { textures.set(u, await PIXI.Assets.load(u)); }
    catch (e) { console.warn('Khong tai duoc', u, e); }
  }));
  console.log('Da tai', textures.size, 'texture that');
}

function fitCanvas() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  const c = $('#stage');
  c.style.width = (W * s) + 'px';
  c.style.height = (H * s) + 'px';
  c.style.left = ((window.innerWidth - W * s) / 2) + 'px';
  c.style.top = ((window.innerHeight - H * s) / 2) + 'px';
  c.style.position = 'absolute'; c.style.inset = 'auto';
}

/* =======================================================================
   NEN: dung anh that neu co, neu chua co thi ve bang code
   ======================================================================= */
function makeBackdropTexture(bg) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const tint = bg.tint || '#88a';

  const sky = g.createLinearGradient(0, 0, 0, GROUND_TOP + 60);
  sky.addColorStop(0, shade(tint, -0.45));
  sky.addColorStop(0.55, tint);
  sky.addColorStop(1, shade(tint, 0.34));
  g.fillStyle = sky; g.fillRect(0, 0, W, GROUND_TOP + 60);

  // nui xa
  for (let layer = 0; layer < 3; layer++) {
    g.fillStyle = hexA(shade(tint, -0.2 - layer * 0.16), 0.75);
    g.beginPath(); g.moveTo(0, H);
    const base = GROUND_TOP - 40 - layer * 52;
    for (let x = 0; x <= W; x += 40) {
      const y = base - Math.sin((x + layer * 260) / 290) * (70 + layer * 34)
                     - Math.sin(x / 83) * 14;
      g.lineTo(x, y);
    }
    g.lineTo(W, H); g.closePath(); g.fill();
  }

  // mat san
  const gr = g.createLinearGradient(0, GROUND_TOP, 0, H);
  gr.addColorStop(0, shade(tint, -0.58));
  gr.addColorStop(1, shade(tint, -0.78));
  g.fillStyle = gr; g.fillRect(0, GROUND_TOP, W, H - GROUND_TOP);

  // ke gach phoi canh cho cam giac 2.5D
  g.strokeStyle = 'rgba(255,255,255,.075)'; g.lineWidth = 2;
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, y = GROUND_TOP + Math.pow(t, 1.7) * (H - GROUND_TOP);
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
  }
  for (let i = -8; i <= 24; i++) {
    g.beginPath(); g.moveTo(W / 2 + i * 70, GROUND_TOP);
    g.lineTo(W / 2 + i * 230, H); g.stroke();
  }
  return PIXI.Texture.from(cv);
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => clamp(Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt), 0, 255);
  return '#' + [f(n >> 16 & 255), f(n >> 8 & 255), f(n & 255)]
    .map(v => v.toString(16).padStart(2, '0')).join('');
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}

function setMap(i) {
  mapIdx = i;
  const bg = DB.backgrounds[i];
  layerFar.removeChildren(); layerNear.removeChildren(); layerWeather.removeChildren();

  const tex = bg.available ? textures.get(bg.sprite) : makeBackdropTexture(bg);
  for (const L of [layerFar, layerNear]) {
    for (let k = 0; k < 2; k++) {
      const s = new PIXI.Sprite(tex);
      s.width = W; s.height = H; s.x = k * W;
      if (L === layerNear) { s.alpha = 0.001; }  // lop gan chi dung khi cuon
      L.addChild(s);
    }
  }
  spawnWeather(bg.weather);
  $('#mapLabel').textContent = 'Map ' + (i + 1) + ' · ' + bg.name;
  document.querySelectorAll('#mapBtns button')
    .forEach((b, k) => b.classList.toggle('on', k === i));
  if (allies.length) saveGame();
}

function buildMapButtons() {
  const host = $('#mapBtns');
  DB.backgrounds.forEach((bg, i) => {
    const b = document.createElement('button');
    b.textContent = String(i + 1); b.title = bg.name;
    b.onclick = () => setMap(i);
    host.appendChild(b);
  });
}

/* ------------------------------------------------------- hat thoi tiet */
const weatherDefs = {
  spirit:  { n: 46, color: 0xFFF0B0, size: [2, 5],  vx: [-18, 18],  vy: [-26, -8], spin: 0 },
  leaf:    { n: 40, color: 0x9BD4A0, size: [5, 11], vx: [-52, -16], vy: [16, 44],  spin: 3 },
  ember:   { n: 60, color: 0xFF7A33, size: [2, 5],  vx: [-14, 22],  vy: [-70, -26], spin: 0 },
  snow:    { n: 70, color: 0xFFFFFF, size: [2, 5],  vx: [-22, 10],  vy: [26, 58],  spin: 0 },
  dust:    { n: 44, color: 0xC8BFA8, size: [2, 6],  vx: [-34, -8],  vy: [-12, 12], spin: 0 },
  feather: { n: 34, color: 0xFFE9A8, size: [6, 13], vx: [-26, -6],  vy: [12, 32],  spin: 2 },
};

function spawnWeather(kind) {
  const d = weatherDefs[kind] || weatherDefs.spirit;
  for (let i = 0; i < d.n; i++) {
    const g = new PIXI.Graphics();
    const r = rnd(d.size[0], d.size[1]);
    if (kind === 'leaf' || kind === 'feather') g.ellipse(0, 0, r, r * 0.46).fill(d.color);
    else g.circle(0, 0, r).fill(d.color);
    g.x = rnd(0, W); g.y = rnd(0, H);
    g.alpha = rnd(0.25, 0.8);
    g.vx = rnd(d.vx[0], d.vx[1]); g.vy = rnd(d.vy[0], d.vy[1]);
    g.spin = d.spin ? rnd(-d.spin, d.spin) : 0;
    layerWeather.addChild(g);
  }
}

function stepWeather(dt) {
  for (const p of layerWeather.children) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.spin) p.rotation += p.spin * dt;
    if (p.y < -20) p.y = H + 20; else if (p.y > H + 20) p.y = -20;
    if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
  }
}

/* =======================================================================
   NHAN VAT
   ======================================================================= */
function placeholderTexture(unit, pose) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const g = cv.getContext('2d');
  const col = '#' + (EL_COLOR[unit.element] || 0x999999).toString(16).padStart(6, '0');

  g.save();
  if (pose === 'skill') { g.translate(128, 128); g.rotate(-0.22); g.translate(-128, -128); }
  // than
  g.fillStyle = col; g.strokeStyle = '#111'; g.lineWidth = 7;
  g.beginPath(); g.roundRect(84, 104, 88, 112, 16); g.fill(); g.stroke();
  // dau
  g.beginPath(); g.arc(128, 74, 46, 0, 7); g.fill(); g.stroke();
  // chan
  g.beginPath(); g.roundRect(94, 212, 26, 36, 9); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(136, 212, 26, 36, 9); g.fill(); g.stroke();
  // vu khi
  g.strokeStyle = '#222'; g.lineWidth = 11; g.beginPath();
  g.moveTo(176, 196); g.lineTo(224, 108); g.stroke();
  g.restore();

  g.fillStyle = 'rgba(0,0,0,.72)'; g.font = 'bold 19px sans-serif';
  g.textAlign = 'center'; g.fillText(EL_LABEL[unit.element] || '?', 128, 80);
  return PIXI.Texture.from(cv);
}

function spriteFor(unit, pose) {
  if (pose === 'skill') {
    const sp = unit.data.skill_pose;
    if (sp && sp.available && textures.get(sp.sprite)) return textures.get(sp.sprite);
    // chua co anh tung chieu -> dung anh cap hien tai, nghieng + phong to khi ve
    const t = unit.data.tiers['t' + unit.tier];
    if (t.available && textures.get(t.sprite)) return textures.get(t.sprite);
    return placeholderTexture(unit, 'skill');
  }
  const t = unit.data.tiers['t' + unit.tier];
  if (t.available && textures.get(t.sprite)) return textures.get(t.sprite);
  return placeholderTexture(unit, 'idle');
}

function makeUnit(data, side, slot) {
  const u = {
    data, side, slot, element: data.element, tier: 1,
    name: data.name, speed: data.speed,
    state: 'idle', t: 0, atkCd: rnd(0.4, 1.6), rage: 0, alive: true,
    usingSkill: false,
  };
  if (side === 'ally') {
    const h = Prog.hero(data.id);
    u.tier = Prog.tierOf(h.stage);
    const st = Prog.stats(data.id, data);
    u.maxHp = st.hp; u.hp = st.hp; u.atk = st.atk; u.def = st.def; u.speed = st.spd;
  } else {
    const tier = data.tiers.t1;
    u.maxHp = tier.hp; u.hp = tier.hp; u.atk = tier.atk; u.def = tier.def;
  }

  const sp = new PIXI.Sprite(spriteFor(u, 'idle'));
  sp.anchor.set(0.5, 1);
  sp.scale.set(side === 'ally' ? 0.62 : -0.62, 0.62);
  u.sprite = sp;
  layerField.addChild(sp);

  // bong do gia lap 2.5D
  const sh = new PIXI.Graphics();
  sh.ellipse(0, 0, 46, 13).fill({ color: 0x000000, alpha: 0.32 });
  u.shadow = sh; layerField.addChild(sh);

  const row = slot % 2, col = Math.floor(slot / 2);
  const bx = side === 'ally' ? 300 - col * 104 : W - 300 + col * 104;
  u.homeX = bx + (side === 'ally' ? row * 38 : -row * 38);
  u.homeY = GROUND_TOP + 60 + slot * 46;
  u.x = u.homeX; u.y = u.homeY;
  return u;
}

function syncUnit(u) {
  u.sprite.x = u.x; u.sprite.y = u.y;
  u.sprite.zIndex = u.y;
  u.shadow.x = u.x; u.shadow.y = u.y + 2;
  u.shadow.zIndex = u.y - 0.5;
  u.shadow.visible = u.alive && u.state !== 'skill';
}

/* ------------------------------------------------------------- hieu ung */
function burstVfx(x, y, element, big) {
  const v = DB.vfx.find(v => v.element === element);
  if (v && v.available && textures.get(v.sprite)) {
    const s = new PIXI.Sprite(textures.get(v.sprite));
    s.anchor.set(0.5); s.x = x; s.y = y;
    s.scale.set(big ? 1.5 : 0.75);
    s.blendMode = 'add';                    // giu do ruc cua VFX nen den
    s.life = 0; s.maxLife = big ? 0.9 : 0.45;
    layerFx.addChild(s); return;
  }
  // chua co anh VFX -> ve vong sang bang code, van dung blend Additive
  const g = new PIXI.Graphics();
  const col = EL_COLOR[element] || 0xffffff;
  const R = big ? 190 : 78;
  g.circle(0, 0, R).fill({ color: col, alpha: 0.5 });
  g.circle(0, 0, R * 0.55).fill({ color: 0xffffff, alpha: 0.85 });
  for (let i = 0; i < (big ? 16 : 9); i++) {
    const a = (i / (big ? 16 : 9)) * Math.PI * 2;
    g.moveTo(0, 0).lineTo(Math.cos(a) * R * 1.5, Math.sin(a) * R * 1.5)
     .stroke({ color: col, width: big ? 8 : 4, alpha: 0.75 });
  }
  g.x = x; g.y = y; g.blendMode = 'add';
  g.life = 0; g.maxLife = big ? 0.85 : 0.4;
  layerFx.addChild(g);
}

function summonBeast(element) {
  const s = DB.summons.find(s => s.element === element);
  let node;
  if (s && s.available && textures.get(s.sprite)) {
    node = new PIXI.Sprite(textures.get(s.sprite));
    node.anchor.set(0.5); node.scale.set(1.5);
  } else {
    const g = new PIXI.Graphics();
    const col = EL_COLOR[element] || 0xffffff;
    g.roundRect(-230, -150, 460, 300, 40).fill({ color: col, alpha: 0.3 })
     .stroke({ color: col, width: 7 });
    node = g;
    const label = new PIXI.Text({
      text: (s ? s.name : 'Than Thu') + '\n(chua co anh)',
      style: { fill: 0xffffff, fontSize: 30, fontWeight: '800', align: 'center' },
    });
    label.anchor.set(0.5); node.addChild(label);
  }
  node.x = W / 2; node.y = GROUND_TOP + 120;
  node.alpha = 0; node.life = 0; node.maxLife = 2.4; node.isSummon = true;
  layerFx.addChild(node);
  shake = Math.max(shake, 26);
  banner('TRIỆU HỒI · ' + (s ? s.name : '').toUpperCase());

  // sat thuong dien rong
  const foes = (element && allies.some(a => a.element === element)) ? enemies : allies;
  for (const f of foes) if (f.alive) damage(null, f, 140 + wave * 24);
}

function stepFx(dt) {
  for (const f of [...layerFx.children]) {
    f.life += dt;
    const k = f.life / f.maxLife;
    if (f.isSummon) {
      f.alpha = k < 0.18 ? k / 0.18 : (k > 0.75 ? (1 - k) / 0.25 : 1);
      f.y = GROUND_TOP + 120 - Math.sin(Math.min(k, 1) * Math.PI) * 26;
    } else if (f.isText) {
      f.y += f.vy * dt; f.x += f.vx * dt;
      f.vy += 165 * dt;                       // trong luc -> quy dao cong
      const hw = f.width / 2 + 8;
      if (f.x < hw) { f.x = hw; f.vx = Math.abs(f.vx); }
      if (f.x > W - hw) { f.x = W - hw; f.vx = -Math.abs(f.vx); }
      const pop = k < 0.17 ? 1 + (f.pop - 1) * (k / 0.17) : f.pop - (f.pop - 1) * ((k - 0.17) / 0.83);
      f.scale.set(pop);
      f.alpha = k > 0.6 ? (1 - k) / 0.4 : 1;
    } else if (f.isSlash) {
      f.alpha = 1 - k;
      f.rotation += dt * 7 * Math.sign(f.scale.x);
      f.scale.set(f.scale.x * (1 + dt * 1.1), f.scale.y * (1 + dt * 1.1));
    } else {
      f.alpha = 1 - k;
      f.scale.set(f.scale.x * (1 + dt * 1.5), f.scale.y * (1 + dt * 1.5));
    }
    if (f.life >= f.maxLife) layerFx.removeChild(f);
  }
}

function banner(text) {
  const b = $('#banner');
  b.textContent = text; b.classList.add('show');
  clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), 1250);
}

/* ------------------------------------------------------------ sat thuong */
function damage(src, dst, base) {
  if (!dst.alive) return;
  let mult = 1, counter = false;
  if (src) {
    if (DB.counter[src.element] === dst.element) { mult = 1 + DB.counter_bonus; counter = true; }
    else if (DB.counter[dst.element] === src.element) mult = 1 - DB.counter_bonus;
  }
  // bao kich
  const critChance = src ? 0.12 + (src.tier - 1) * 0.05 : 0;
  const crit = Math.random() < critChance;
  if (crit) mult *= 1.9;

  const dmg = Math.max(8, Math.round((base - dst.def * 0.35) * mult));
  dst.hp = Math.max(0, dst.hp - dmg);
  dst.rage = clamp(dst.rage + 7, 0, 100);

  // nan nhan bat sang tu the trung don
  if (dst.state !== 'skill') { dst.state = 'hurt'; dst.t = 0; }
  dst.sprite.tint = 0xffffff;
  dst.flash = 0.18;
  dst.knock = (dst.side === 'ally' ? -1 : 1) * (crit ? 34 : 20);

  // hit-stop: dung khung hinh tao luc va cham
  hitStop = Math.max(hitStop, crit ? 0.075 : 0.04);

  floatText(dst.x, dst.y - 150, dmg, crit ? 'crit' : counter ? 'counter' : 'normal');

  if (dst.hp <= 0) {
    dst.alive = false; dst.state = 'dead';
    dst.sprite.alpha = 0.25; dst.sprite.tint = 0x555555;
    dst.sprite.rotation = (dst.side === 'ally' ? -1 : 1) * 1.2;
  }
}

/* Vet chem cong phat sang truoc mat nhan vat */
function slashArc(u, tgt) {
  const g = new PIXI.Graphics();
  const dir = u.side === 'ally' ? 1 : -1;
  const col = EL_COLOR[u.element] || 0xffffff;
  const R = 108;
  for (let k = 0; k < 3; k++) {
    const w = 15 - k * 4.5, r = R - k * 11;
    g.arc(0, 0, r, -1.05, 1.05).stroke({
      color: k === 1 ? 0xffffff : col, width: w, alpha: 0.9 - k * 0.2, cap: 'round' });
  }
  g.x = tgt.x - dir * 46; g.y = tgt.y - 112;
  g.scale.x = dir;
  g.rotation = -0.5;
  g.blendMode = 'add';
  g.life = 0; g.maxLife = 0.26; g.isSlash = true;
  layerFx.addChild(g);
}

function floatText(x, y, value, kind) {
  const style = {
    normal:  { fill: 0xffffff, size: 31, label: '' },
    counter: { fill: 0xffd95a, size: 37, label: 'KHẮC CHẾ!' },
    crit:    { fill: 0xff9a2e, size: 46, label: 'BẠO KÍCH!' },
    heal:    { fill: 0x86f0a8, size: 33, label: '' },
  }[kind] || { fill: 0xffffff, size: 31, label: '' };

  const txt = (kind === 'heal' ? '+' : '') + value + (style.label ? ' ' + style.label : '');
  const t = new PIXI.Text({ text: txt, style: {
    fill: style.fill, fontSize: style.size, fontWeight: '900',
    stroke: { color: 0x000000, width: 6, join: 'round' } } });
  t.anchor.set(0.5);
  // giu chu trong khung hinh, khong tran mep
  const half = t.width / 2 + 12;
  t.x = clamp(x + rnd(-22, 22), half, W - half);
  t.y = clamp(y, 60, H - 40);
  t.life = 0; t.maxLife = kind === 'crit' ? 1.15 : 0.9;
  t.vy = kind === 'crit' ? -118 : -84;
  t.vx = rnd(-34, 34);                 // bay cong
  t.pop = kind === 'crit' ? 1.6 : 1.15;
  t.isText = true;
  layerFx.addChild(t);
}

/* =======================================================================
   VONG LAP TRAN DAU
   ======================================================================= */
function tick(ticker) {
  const raw = Math.min(ticker.deltaMS / 1000, 0.05);
  // hit-stop: dong bang tran dau vai chuc ms de don danh co luc
  let dt = raw;
  if (hitStop > 0) { hitStop = Math.max(0, hitStop - raw); dt = 0; }

  stepWeather(raw);
  stepFx(raw);

  if (scrolling) { stepScroll(raw); }
  else if (battleOn && dt > 0) { stepBattle(dt); }

  for (const u of [...allies, ...enemies]) {
    if (u.flash > 0) { u.flash -= dt; if (u.flash <= 0) u.sprite.tint = 0xffffff; }
    syncUnit(u);
  }

  // rung man hinh
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 70);
    app.stage.x = rnd(-shake, shake); app.stage.y = rnd(-shake, shake) * 0.5;
  } else { app.stage.x = 0; app.stage.y = 0; }

  refreshCards();
}

function stepBattle(dt) {
  for (const u of [...allies, ...enemies]) {
    if (!u.alive) continue;
    u.t += dt;
    const dir = u.side === 'ally' ? 1 : -1;      // huong mat
    const S0 = 0.62;
    const setPose = (sx, sy, rot) => {
      u.sprite.scale.x = dir * S0 * sx;
      u.sprite.scale.y = S0 * sy;
      u.sprite.rotation = dir * (rot || 0);
    };

    if (u.state === 'idle') {
      // nhip tho + lac lu vu khi
      const b = Math.sin(u.t * 3.1 + u.slot);
      setPose(1 - b * 0.03, 1 + b * 0.035, Math.sin(u.t * 1.7 + u.slot) * 0.022);
      u.x += (u.homeX - u.x) * Math.min(1, dt * 7);
      u.y += (u.homeY - u.y) * Math.min(1, dt * 7);

      u.atkCd -= dt * (u.speed / 110);
      if (u.atkCd <= 0) {
        const tgt = pickTarget(u);
        if (tgt) { u.target = tgt; u.state = 'windup'; u.t = 0; }
      }
      if (u.side === 'enemy' && u.rage >= 100) doSkill(u);

    } else if (u.state === 'windup') {
      // lay da: nga ra sau, nhun xuong
      const k = Math.min(u.t / 0.12, 1);
      setPose(1 + k * 0.12, 1 - k * 0.1, -k * 0.26);
      u.x = u.homeX - dir * k * 26;
      if (u.t >= 0.12) { u.state = 'dash'; u.t = 0; }

    } else if (u.state === 'dash') {
      const tg = u.target;
      if (!tg || !tg.alive) { u.state = 'idle'; u.atkCd = rnd(0.5, 1.2); setPose(1, 1, 0); continue; }
      const tx = tg.x - dir * 96;
      u.x += (tx - u.x) * Math.min(1, dt * 16);
      u.y += (tg.y - u.y) * Math.min(1, dt * 13);
      setPose(1.1, 0.94, 0.2);                   // chom toi truoc
      if (Math.abs(u.x - tx) < 18 || u.t > 0.45) {
        u.state = 'strike'; u.t = 0;
        slashArc(u, tg);
        damage(u, tg, u.atk);
        burstVfx(tg.x - dir * 40, tg.y - 110, u.element, false);
        shake = Math.max(shake, 13);
        u.rage = clamp(u.rage + 16, 0, 100);
      }

    } else if (u.state === 'strike') {
      // vung manh: keo dai nguoi ve phia truoc roi thu ve
      const k = Math.min(u.t / 0.2, 1);
      const punch = Math.sin(k * Math.PI);
      setPose(1 + punch * 0.2, 1 - punch * 0.12, 0.34 - k * 0.3);
      u.x += dir * punch * 7;
      if (u.t >= 0.2) { u.state = 'back'; u.t = 0; }

    } else if (u.state === 'back') {
      u.x += (u.homeX - u.x) * Math.min(1, dt * 8);
      u.y += (u.homeY - u.y) * Math.min(1, dt * 8);
      setPose(1, 1, 0);
      if (u.t > 0.4) { u.state = 'idle'; u.atkCd = rnd(1.1, 2.3); u.t = 0; }

    } else if (u.state === 'hurt') {
      // giat lui, nga ngua
      const k = Math.min(u.t / 0.26, 1);
      const w = 1 - k;
      setPose(1 - w * 0.08, 1 + w * 0.06, -w * 0.3);
      u.x += (u.knock || 0) * w * dt * 9;
      u.x += (u.homeX - u.x) * Math.min(1, dt * 4);
      if (u.t >= 0.26) { u.state = 'idle'; u.t = 0; u.knock = 0; }

    } else if (u.state === 'skill') {
      const k = Math.min(u.t / 1.25, 1);
      u.y = u.homeY - Math.sin(k * Math.PI) * 150;
      setPose(1.16, 1.16, -Math.sin(k * Math.PI) * 0.22);
      if (!u.firedSkill && k > 0.42) {
        u.firedSkill = true;
        burstVfx(u.side === 'ally' ? W * 0.62 : W * 0.38, GROUND_TOP + 130, u.element, true);
        summonBeast(u.element);
      }
      if (k >= 1) {
        u.state = 'idle'; u.t = 0; u.firedSkill = false; u.usingSkill = false;
        u.sprite.texture = spriteFor(u, 'idle');
        u.atkCd = rnd(0.8, 1.5);
      }
    }
  }

  if (enemies.every(e => !e.alive)) { battleOn = false; nextWave(); }
  else if (allies.every(a => !a.alive)) { battleOn = false; banner('BẠI TRẬN'); setTimeout(() => restart(), 1600); }
}

function pickTarget(u) {
  const pool = (u.side === 'ally' ? enemies : allies).filter(x => x.alive);
  if (!pool.length) return null;
  // uu tien muc tieu bi minh khac che
  const weak = pool.filter(x => DB.counter[u.element] === x.element);
  return (weak.length ? weak : pool)[Math.floor(Math.random() * (weak.length || pool.length))];
}

function doSkill(u) {
  if (!u.alive || u.rage < 100 || u.usingSkill) return;
  u.rage = 0; u.usingSkill = true; u.state = 'skill'; u.t = 0; u.firedSkill = false;
  u.sprite.texture = spriteFor(u, 'skill');
  banner(u.name.toUpperCase() + ' · TUNG TUYỆT KỸ');
}


/* --------------------------------------------------------------- wave */
function nextWave() {
  const gain = Prog.onStageClear(wave, picked);
  showLoot(gain);
  wave++;
  banner('WAVE ' + wave);
  scrolling = true; scrollT = 0;
}

let scrollT = 0;
function stepScroll(dt) {
  scrollT += dt;
  const sp = 420;
  for (const s of layerFar.children) {
    s.x -= sp * dt;
    if (s.x <= -W) s.x += W * 2;
  }
  // doi hinh chay tai cho
  for (const u of allies) if (u.alive) {
    u.t += dt;
    u.y = u.homeY - Math.abs(Math.sin(u.t * 9)) * 16;
    u.sprite.scale.y = 0.62 * (1 + Math.sin(u.t * 9) * 0.04);
  }
  if (scrollT > 2.1) {
    scrolling = false;
    spawnEnemies();
    battleOn = true;
    $('#waveLabel').textContent = 'Wave ' + wave;
    saveGame();
  }
}

function spawnEnemies() {
  for (const e of enemies) { layerField.removeChild(e.sprite); layerField.removeChild(e.shadow); }
  enemies = [];
  // chon 5 nhan vat lam quai, manh dan theo wave
  const pool = DB.characters.filter(c => c.tiers.t1.available);
  const src = pool.length >= 5 ? pool : DB.characters;
  for (let i = 0; i < 5; i++) {
    const data = src[(wave * 3 + i * 7) % src.length];
    const u = makeUnit(data, 'enemy', i);
    if (wave >= 4) { u.tier = 3; } else if (wave >= 2) { u.tier = 2; }
    const t = data.tiers['t' + u.tier];
    u.maxHp = Math.round(t.hp * (1 + wave * 0.12));
    u.hp = u.maxHp; u.atk = Math.round(t.atk * (1 + wave * 0.08)); u.def = t.def;
    u.sprite.texture = spriteFor(u, 'idle');
    enemies.push(u);
  }
}

/* =======================================================================
   GIAO DIEN
   ======================================================================= */
let picked = [];

function buildRoster() {
  const host = $('#roster');
  host.innerHTML = '';
  DB.characters.forEach((c) => {
    const have = Object.values(c.tiers).filter(t => t.available).length;
    const d = document.createElement('div');
    d.className = 'hero';
    d.innerHTML = `
      <div class="rar">${c.rarity}</div>
      <div class="hn"><span class="dot" style="background:${hex(EL_COLOR[c.element])}"></span>${c.name}</div>
      <div class="hr">${c.role}</div>
      <div class="st">HP ${c.tiers.t1.hp} · ATK ${c.tiers.t1.atk} · ${EL_LABEL[c.element]}</div>
      ${have < 3 ? `<div class="miss">Ảnh: ${have}/3 cấp — dùng hình thay thế</div>` : ''}`;
    d.onclick = () => {
      const i = picked.indexOf(c.id);
      if (i >= 0) picked.splice(i, 1);
      else if (picked.length < PICK) picked.push(c.id);
      d.classList.toggle('on', picked.includes(c.id));
      document.querySelectorAll('.hero').forEach((el, k) =>
        el.classList.toggle('on', picked.includes(DB.characters[k].id)));
      $('#pickCount').textContent = `Đã chọn ${picked.length}/${PICK}`;
      $('#btnStart').disabled = picked.length !== PICK;
    };
    host.appendChild(d);
  });

  // mac dinh: 5 nhan vat chu luc co day du anh
  picked = DB.characters.filter(c => c.id.endsWith('_01')).slice(0, 5).map(c => c.id);
  document.querySelectorAll('.hero').forEach((el, k) =>
    el.classList.toggle('on', picked.includes(DB.characters[k].id)));
  $('#pickCount').textContent = `Đã chọn ${picked.length}/${PICK}`;
  $('#btnStart').disabled = picked.length !== PICK;
  $('#btnStart').onclick = () => {
    $('#formation').classList.add('hidden');
    $('#start').classList.add('hidden');
    wipeSave(); restart();
  };
}

function hex(n) { return '#' + n.toString(16).padStart(6, '0'); }

function restart(save) {
  for (const u of [...allies, ...enemies]) {
    layerField.removeChild(u.sprite); layerField.removeChild(u.shadow);
  }
  allies = []; enemies = [];
  wave = save && save.wave ? save.wave : 1;

  picked.forEach((id, i) => {
    const u = makeUnit(DB.characters.find(c => c.id === id), 'ally', i);
    // khoi phuc cap canh gioi da dot pha
    const rec = save && save.tiers && save.tiers.find(t => t.id === id);
    if (rec && rec.tier > 1) {
      u.tier = rec.tier;
      const t = u.data.tiers['t' + u.tier];
      u.maxHp = t.hp; u.hp = t.hp; u.atk = t.atk; u.def = t.def;
      u.sprite.texture = spriteFor(u, 'idle');
    }
    allies.push(u);
  });

  if (save && typeof save.map === 'number') setMap(save.map);
  spawnEnemies();
  battleOn = true; scrolling = false;
  $('#waveLabel').textContent = 'Wave ' + wave;
  buildCards();
  banner('XUẤT TRẬN');
  saveGame();
}

function buildCards() {
  const host = $('#cards'); host.innerHTML = '';
  allies.forEach((u) => {
    const c = document.createElement('div');
    c.className = 'card el-' + u.element; c.dataset.slot = u.slot;
    c.innerHTML = `
      <div class="nm"><span class="dot" style="background:${hex(EL_COLOR[u.element])}"></span>${u.name}</div>
      <div class="sub"><span>${EL_LABEL[u.element]}</span><span class="rl">${DB.tier_names['t' + u.tier]}</span></div>
      <div class="bar hp"><i></i></div>
      <div class="bar rage"><i></i></div>
      <div class="acts">
        <button class="skill">Tung chiêu</button>
        <button class="info">Chi tiết</button>
      </div>`;
    c.querySelector('.skill').onclick = (e) => { e.stopPropagation(); doSkill(u); };
    c.querySelector('.info').onclick = (e) => { e.stopPropagation(); HeroPanel.open(u.data.id); };
    c.onclick = () => HeroPanel.open(u.data.id);
    host.appendChild(c);
  });
}

function refreshCards() {
  const cards = document.querySelectorAll('#cards .card');
  allies.forEach((u, i) => {
    const c = cards[i]; if (!c) return;
    c.classList.toggle('dead', !u.alive);
    c.querySelector('.hp > i').style.width = (u.hp / u.maxHp * 100) + '%';
    c.querySelector('.rage > i').style.width = u.rage + '%';
    c.querySelector('.rage').classList.toggle('full', u.rage >= 100);
    c.querySelector('.rl').textContent = DB.tier_names['t' + u.tier];
    c.querySelector('.skill').disabled = !(u.alive && u.rage >= 100 && !u.usingSkill);
  });
}

boot().catch(e => {
  console.error(e);
  $('#loading').textContent = 'Lỗi khởi động: ' + e.message;
});
