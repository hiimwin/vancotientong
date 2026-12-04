/* ===========================================================================
   VAN CO TIEN TONG — He thong tu luyen (tai nguyen, ky nang, trang bi, tang bac)
   Nap TRUOC game.js. Xuat ra bien toan cuc: Prog
   =========================================================================== */
'use strict';

const Prog = (() => {

  /* --------------------------------------------------------------- hang so */
  const REALMS = ['Luyện Khí', 'Kim Đan', 'Hóa Thần'];   // 3 dai canh gioi
  const SUBRANKS = 3;                                     // moi canh gioi 3 bac: +0 +1 +2
  const MAX_STAGE = REALMS.length * SUBRANKS - 1;         // 8 = Hoa Than +2
  const MAX_LEVEL = 100;
  const SHARDS_NEED = 30;

  // 6 o trang bi
  const SLOTS = [
    { key: 'vukhi',   name: 'Vũ Khí',   stat: 'atk' },
    { key: 'giap',    name: 'Giáp',     stat: 'def' },
    { key: 'mu',      name: 'Mũ',       stat: 'hp'  },
    { key: 'hai',     name: 'Hài',      stat: 'spd' },
    { key: 'ngocboi', name: 'Ngọc Bội', stat: 'hp'  },
    { key: 'phapbao', name: 'Pháp Bảo', stat: 'atk' },
  ];

  // cap do yeu cau de duoc Tang Bac (theo bac hien tai 0..7)
  const STAGE_LEVEL_REQ = [5, 10, 16, 24, 34, 46, 60, 78];

  const SKILL_COST = (lv) => 120 + lv * 95;          // Linh Thach
  const LEVEL_COST = (lv) => 40 + lv * 26;           // Dan Duoc EXP

  /* ------------------------------------------------- bo ky nang theo he */
  const SKILLS_BY_ELEMENT = {
    kim: [
      { n: 'Vạn Kiếm Quy Tông', t: 'Tuyệt kỹ', d: 'Triệu vạn phi kiếm đâm xuyên toàn bộ địch.' },
      { n: 'Phá Giáp Trảm',     t: 'Chủ động', d: 'Chém một mục tiêu, bỏ qua phòng ngự.' },
      { n: 'Kiếm Quang Liên Hoàn', t: 'Chủ động', d: 'Ba nhát liên tiếp vào mục tiêu yếu nhất.' },
      { n: 'Kiếm Tâm Thông Minh',  t: 'Nội tại', d: 'Tăng tỉ lệ bạo kích vĩnh viễn.' },
    ],
    moc: [
      { n: 'Hồi Xuân Thuật',   t: 'Tuyệt kỹ', d: 'Hồi máu lớn cho toàn đội và giải độc.' },
      { n: 'Linh Mộc Chi Hộ',  t: 'Chủ động', d: 'Phủ lá chắn gỗ lên đồng đội máu thấp nhất.' },
      { n: 'Độc Chướng Phù',   t: 'Chủ động', d: 'Gây sát thương theo thời gian lên kẻ địch.' },
      { n: 'Sinh Sinh Bất Tức', t: 'Nội tại', d: 'Mỗi giây hồi một phần máu tối đa.' },
    ],
    thuy: [
      { n: 'Huyền Băng Phong Ấn', t: 'Tuyệt kỹ', d: 'Đóng băng toàn bộ kẻ địch trong giây lát.' },
      { n: 'Thủy Lao Thuật',      t: 'Chủ động', d: 'Giam cầm một mục tiêu, làm chậm nặng.' },
      { n: 'Băng Lăng Tiễn',      t: 'Chủ động', d: 'Bắn trụ băng xuyên hàng ngang.' },
      { n: 'Thượng Thiện Nhược Thủy', t: 'Nội tại', d: 'Giảm sát thương phép phải chịu.' },
    ],
    hoa: [
      { n: 'Phần Thiên Diệt Địa', t: 'Tuyệt kỹ', d: 'Biển lửa thiêu rụi toàn sân đấu.' },
      { n: 'Liệt Hỏa Thương',     t: 'Chủ động', d: 'Đâm xuyên, để lại vệt lửa thiêu đốt.' },
      { n: 'Hỏa Long Quyển',      t: 'Chủ động', d: 'Rồng lửa càn quét hàng địch phía trước.' },
      { n: 'Viêm Hồn',            t: 'Nội tại', d: 'Sát thương thiêu đốt cộng dồn mạnh hơn.' },
    ],
    tho: [
      { n: 'Bất Động Minh Vương', t: 'Tuyệt kỹ', d: 'Phủ khiên đá cực lớn, phản sát thương.' },
      { n: 'Trấn Sơn Ấn',         t: 'Chủ động', d: 'Đập đất gây choáng kẻ địch gần nhất.' },
      { n: 'Thạch Giáp Thuật',    t: 'Chủ động', d: 'Tăng phòng ngự bản thân trong thời gian ngắn.' },
      { n: 'Kim Chung Tráo',      t: 'Nội tại', d: 'Giảm sát thương vật lý phải chịu.' },
    ],
  };

  /* ------------------------------------------------------------- trang thai */
  const S = {
    res: { linhthach: 0, danduoc: 0, frag: {} },  // frag[slotKey] = so luong
    heroes: {},                                   // heroes[id] = {...}
    picked: [], map: 0, wave: 1,
  };

  function blankHero() {
    return {
      level: 1, exp: 0,
      stage: 0,                        // 0..8 -> Luyen Khi+0 .. Hoa Than+2
      equip: {},                       // equip[slotKey] = {lv}
      skills: [1, 1, 1, 1],
      shards: 0,
    };
  }

  function hero(id) {
    if (!S.heroes[id]) S.heroes[id] = blankHero();
    return S.heroes[id];
  }

  /* ----------------------------------------------------------- quy doi bac */
  const realmOf = (stage) => Math.floor(stage / SUBRANKS);          // 0,1,2
  const subOf = (stage) => stage % SUBRANKS;                        // 0,1,2
  const tierOf = (stage) => realmOf(stage) + 1;                     // 1,2,3 -> t1/t2/t3
  const stageLabel = (stage) => REALMS[realmOf(stage)] + ' +' + subOf(stage);

  /* ------------------------------------------------------- chi so & chien luc */
  function stats(id, base) {
    const h = hero(id);
    const t = base.tiers['t' + tierOf(h.stage)];
    const lvK = 1 + (h.level - 1) * 0.045;          // moi cap +4.5%
    const subK = 1 + subOf(h.stage) * 0.14;         // moi bac nho +14%

    let hp = t.hp * lvK * subK;
    let atk = t.atk * lvK * subK;
    let def = t.def * lvK * subK;
    let spd = base.speed;

    for (const sl of SLOTS) {
      const e = h.equip[sl.key];
      if (!e) continue;
      const g = 1 + e.lv * 0.06;
      if (sl.stat === 'hp') hp *= 1 + 0.07 * g;
      if (sl.stat === 'atk') atk *= 1 + 0.07 * g;
      if (sl.stat === 'def') def *= 1 + 0.09 * g;
      if (sl.stat === 'spd') spd *= 1 + 0.03 * g;
    }
    const skillK = 1 + (h.skills.reduce((a, b) => a + b, 0) - 4) * 0.012;
    atk *= skillK;

    return {
      hp: Math.round(hp), atk: Math.round(atk), def: Math.round(def),
      spd: Math.round(spd),
      power: Math.round(hp * 0.12 + atk * 2.4 + def * 1.6 + spd * 0.8),
    };
  }

  /* --------------------------------------------------------- dieu kien tang bac */
  function equippedCount(id) {
    const h = hero(id);
    return SLOTS.filter(s => h.equip[s.key]).length;
  }

  function canAscend(id) {
    const h = hero(id);
    if (h.stage >= MAX_STAGE) return { ok: false, why: 'Đã đạt đỉnh Hóa Thần +2' };
    if (equippedCount(id) < SLOTS.length)
      return { ok: false, why: `Cần đủ 6 trang bị (hiện ${equippedCount(id)}/6)` };
    const need = STAGE_LEVEL_REQ[h.stage];
    if (h.level < need) return { ok: false, why: `Cần đạt cấp ${need} (hiện ${h.level})` };
    return { ok: true, why: '' };
  }

  /** Tang bac: hap thu 6 trang bi, len 1 bac. Tra ve {evolved:true} neu doi ngoai hinh. */
  function ascend(id) {
    const c = canAscend(id);
    if (!c.ok) return { ok: false, why: c.why };
    const h = hero(id);
    const before = realmOf(h.stage);
    h.equip = {};                 // 6 mon duoc hap thu vao co the
    h.stage += 1;
    const after = realmOf(h.stage);
    save();
    return { ok: true, evolved: after > before, realm: REALMS[after], label: stageLabel(h.stage) };
  }

  /* ------------------------------------------------------------- tang cap */
  function levelUp(id, times) {
    const h = hero(id);
    let done = 0;
    for (let i = 0; i < (times || 1); i++) {
      if (h.level >= MAX_LEVEL) break;
      const cost = LEVEL_COST(h.level);
      if (S.res.danduoc < cost) break;
      S.res.danduoc -= cost; h.level += 1; done++;
    }
    if (done) save();
    return done;
  }

  /* ------------------------------------------------------- nang cap ky nang */
  function upgradeSkill(id, idx) {
    const h = hero(id);
    const lv = h.skills[idx];
    if (lv >= 10) return { ok: false, why: 'Kỹ năng đã đạt Lv.10' };
    // khong vuot qua bac canh gioi: moi bac mo them 1 cap ky nang + 2
    const cap = 2 + h.stage;
    if (lv >= cap) return { ok: false, why: `Cần Tăng Bậc để mở Lv.${lv + 1}` };
    const cost = SKILL_COST(lv);
    if (S.res.linhthach < cost) return { ok: false, why: `Thiếu Linh Thạch (cần ${cost})` };
    S.res.linhthach -= cost; h.skills[idx] += 1; save();
    return { ok: true };
  }

  /* -------------------------------------------------------- lap trang bi */
  function equipSlot(id, slotKey) {
    const h = hero(id);
    if (h.equip[slotKey]) return { ok: false, why: 'Ô này đã có trang bị' };
    const need = 4 + h.stage * 2;
    const have = S.res.frag[slotKey] || 0;
    if (have < need) return { ok: false, why: `Thiếu mảnh ${slotKey} (${have}/${need})` };
    S.res.frag[slotKey] = have - need;
    h.equip[slotKey] = { lv: h.stage + 1 };
    save();
    return { ok: true };
  }

  function fragNeed(id) { return 4 + hero(id).stage * 2; }

  /* ------------------------------------------------- roi tai nguyen khi vuot ai */
  function onStageClear(waveNum, pickedIds) {
    const w = Math.max(1, waveNum);
    const gain = {
      linhthach: 60 + w * 28 + Math.floor(Math.random() * 40),
      danduoc: 45 + w * 22 + Math.floor(Math.random() * 30),
      frags: {},
    };
    S.res.linhthach += gain.linhthach;
    S.res.danduoc += gain.danduoc;

    // moi ai rot 1-2 loai manh ngau nhien
    const nKinds = 1 + (w % 3 === 0 ? 1 : 0);
    for (let i = 0; i < nKinds; i++) {
      const sl = SLOTS[Math.floor(Math.random() * SLOTS.length)];
      const amt = 2 + Math.floor(Math.random() * 3);
      S.res.frag[sl.key] = (S.res.frag[sl.key] || 0) + amt;
      gain.frags[sl.key] = (gain.frags[sl.key] || 0) + amt;
    }
    // manh hon tuong cho 1 tuong ngau nhien trong doi
    if (pickedIds && pickedIds.length && w % 2 === 0) {
      const id = pickedIds[Math.floor(Math.random() * pickedIds.length)];
      const h = hero(id);
      if (h.shards < SHARDS_NEED) { h.shards += 1; gain.shardFor = id; }
    }
    save();
    return gain;
  }

  /* ------------------------------------------------------------ luu / doc */
  const KEY = 'vancotientong.save.v2';

  function checksum(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function save() {
    try {
      const body = JSON.stringify(S);
      localStorage.setItem(KEY, JSON.stringify({ v: 2, sum: checksum(body), body }));
    } catch (e) { /* localStorage co the bi chan */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return false;
      const pack = JSON.parse(raw);
      if (!pack || pack.v !== 2 || typeof pack.body !== 'string') return false;
      if (checksum(pack.body) !== pack.sum) {
        console.warn('Save hỏng checksum — bỏ qua, bắt đầu lại.');
        return false;
      }
      const d = JSON.parse(pack.body);
      Object.assign(S.res, d.res || {});
      S.res.frag = (d.res && d.res.frag) || {};
      S.heroes = d.heroes || {};
      S.picked = d.picked || [];
      S.map = d.map || 0;
      S.wave = d.wave || 1;
      return true;
    } catch (e) { return false; }
  }

  function wipe() { try { localStorage.removeItem(KEY); } catch (e) {}
    S.res = { linhthach: 0, danduoc: 0, frag: {} };
    S.heroes = {}; S.picked = []; S.map = 0; S.wave = 1; }

  function setRun(picked, map, wave) {
    S.picked = picked.slice(); S.map = map; S.wave = wave; save();
  }

  return {
    REALMS, SUBRANKS, MAX_STAGE, MAX_LEVEL, SHARDS_NEED, SLOTS,
    STAGE_LEVEL_REQ, SKILL_COST, LEVEL_COST, SKILLS_BY_ELEMENT,
    S, hero, realmOf, subOf, tierOf, stageLabel, stats,
    equippedCount, canAscend, ascend, levelUp, upgradeSkill, equipSlot, fragNeed,
    onStageClear, save, load, wipe, setRun,
  };
})();
