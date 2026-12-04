/* ===========================================================================
   VAN CO TIEN TONG — Bang chi tiet tuong (2 cot)
   Trai : 4 ky nang + nut nang cap bang Linh Thach
   Phai : anh tuong, 6 o trang bi, canh gioi, cap, chien luc, manh hon tuong
   Nap SAU progression.js, TRUOC game.js. Xuat ra: HeroPanel
   =========================================================================== */
'use strict';

const HeroPanel = (() => {
  let host, current = null, onChange = null, getDB = null;

  function el(tag, cls, html) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }

  function init(dbGetter, changeCb) {
    getDB = dbGetter; onChange = changeCb;
    host = el('div', 'overlay hidden');
    host.id = 'heroPanel';
    host.addEventListener('click', (e) => { if (e.target === host) close(); });
    document.getElementById('app').appendChild(host);
  }

  function open(charId) { current = charId; render(); host.classList.remove('hidden'); }
  function close() { host.classList.add('hidden'); current = null; }
  function isOpen() { return !host.classList.contains('hidden'); }

  function toast(msg, good) {
    const t = el('div', 'ptoast' + (good ? ' good' : ''), msg);
    host.appendChild(t);
    setTimeout(() => t.remove(), 1700);
  }

  function render() {
    if (!current) return;
    const DB = getDB();
    const base = DB.characters.find(c => c.id === current);
    const h = Prog.hero(current);
    const st = Prog.stats(current, base);
    const skills = Prog.SKILLS_BY_ELEMENT[base.element];
    const res = Prog.S.res;
    const asc = Prog.canAscend(current);
    const elColor = DB.elements[base.element].color;

    host.innerHTML = '';
    const box = el('div', 'hp-box');

    // ---------- thanh tieu de ----------
    const head = el('div', 'hp-head');
    head.appendChild(el('div', 'hp-title',
      `<span class="dot" style="background:${elColor}"></span>${base.name}
       <span class="hp-el">${DB.elements[base.element].label} · ${base.rarity}</span>`));
    const x = el('button', 'hp-x', '✕');
    x.onclick = close; head.appendChild(x);
    box.appendChild(head);

    const cols = el('div', 'hp-cols');

    /* ================= COT TRAI: 4 KY NANG ================= */
    const left = el('div', 'hp-left');
    left.appendChild(el('h3', null, 'Kỹ Năng'));
    const capNow = 2 + h.stage;

    skills.forEach((sk, i) => {
      const lv = h.skills[i];
      const cost = Prog.SKILL_COST(lv);
      const maxed = lv >= 10;
      const gated = !maxed && lv >= capNow;
      const poor = !maxed && !gated && res.linhthach < cost;

      const row = el('div', 'sk');
      row.appendChild(el('div', 'sk-ic ' + base.element, sk.t[0]));
      row.appendChild(el('div', 'sk-body',
        `<div class="sk-n">${sk.n} <b>Lv.${lv}</b></div>
         <div class="sk-t">${sk.t}</div>
         <div class="sk-d">${sk.d}</div>`));

      const btn = el('button', 'sk-up' + (maxed || gated || poor ? ' off' : ''),
        maxed ? 'MAX' : '+');
      btn.title = maxed ? 'Đã tối đa'
        : gated ? `Cần Tăng Bậc để mở Lv.${lv + 1}`
        : `Nâng cấp — ${cost} Linh Thạch`;
      btn.onclick = () => {
        const r = Prog.upgradeSkill(current, i);
        if (!r.ok) return toast(r.why);
        toast(`${sk.n} → Lv.${h.skills[i]}`, true);
        render(); onChange && onChange();
      };
      row.appendChild(btn);
      left.appendChild(row);
    });
    cols.appendChild(left);

    /* ================= COT PHAI: TUONG + 6 O TRANG BI ================= */
    const right = el('div', 'hp-right');

    const stageTxt = Prog.stageLabel(h.stage);
    right.appendChild(el('div', 'hp-realm', stageTxt));

    const arena = el('div', 'hp-arena');

    // anh tuong (theo tier hien tai)
    const tier = base.tiers['t' + Prog.tierOf(h.stage)];
    const fig = el('div', 'hp-fig');
    if (tier.available) {
      const img = document.createElement('img');
      img.src = tier.sprite; img.alt = base.name;
      fig.appendChild(img);
    } else {
      fig.style.background = elColor + '22';
      fig.appendChild(el('div', 'hp-noimg', 'Chưa có ảnh<br>cấp này'));
    }
    arena.appendChild(fig);

    // 6 o trang bi bao quanh
    const need = Prog.fragNeed(current);
    const grid = el('div', 'hp-slots');
    Prog.SLOTS.forEach((sl) => {
      const got = h.equip[sl.key];
      const have = res.frag[sl.key] || 0;
      const ready = !got && have >= need;
      const cell = el('div', 'slot' + (got ? ' on' : ready ? ' ready' : ''));
      cell.innerHTML = got
        ? `<div class="slot-n">${sl.name}</div><div class="slot-lv">+${got.lv}</div>`
        : `<div class="slot-n">${sl.name}</div><div class="slot-fr">${have}/${need}</div>`;
      if (!got) {
        const plus = el('button', 'slot-plus' + (ready ? '' : ' off'), '+');
        plus.title = ready ? `Chế tạo ${sl.name}` : `Cần ${need} mảnh ${sl.name}`;
        plus.onclick = (e) => {
          e.stopPropagation();
          const r = Prog.equipSlot(current, sl.key);
          if (!r.ok) return toast(r.why);
          toast(`Đã trang bị ${sl.name}`, true);
          render(); onChange && onChange();
        };
        cell.appendChild(plus);
      }
      grid.appendChild(cell);
    });
    arena.appendChild(grid);
    right.appendChild(arena);

    // chi so
    right.appendChild(el('div', 'hp-stats',
      `<div><span>Cấp</span><b>${h.level}<i>/${Prog.MAX_LEVEL}</i></b></div>
       <div><span>Chiến Lực</span><b class="pw">${st.power.toLocaleString('vi-VN')}</b></div>
       <div><span>Công</span><b>${st.atk}</b></div>
       <div><span>Thủ</span><b>${st.def}</b></div>
       <div><span>Máu</span><b>${st.hp}</b></div>
       <div><span>Tốc</span><b>${st.spd}</b></div>`));

    // manh hon tuong
    const frac = Math.min(1, h.shards / Prog.SHARDS_NEED);
    right.appendChild(el('div', 'hp-shard',
      `<span>Mảnh hồn tướng</span>
       <div class="bar"><i style="width:${frac * 100}%"></i></div>
       <b>${h.shards}/${Prog.SHARDS_NEED}</b>`));

    // nut chuc nang
    const acts = el('div', 'hp-acts');

    const lvCost = Prog.LEVEL_COST(h.level);
    const bLv = el('button', 'pbtn lv' + (res.danduoc < lvCost || h.level >= Prog.MAX_LEVEL ? ' off' : ''),
      `Tăng Cấp<small>${h.level >= Prog.MAX_LEVEL ? 'MAX' : lvCost + ' Đan Dược'}</small>`);
    bLv.onclick = () => {
      const n = Prog.levelUp(current, 1);
      if (!n) return toast('Không đủ Đan Dược EXP');
      toast(`Lên cấp ${h.level}`, true); render(); onChange && onChange();
    };
    acts.appendChild(bLv);

    const bAsc = el('button', 'pbtn asc' + (asc.ok ? '' : ' off'),
      `Tăng Bậc<small>${asc.ok ? 'Sẵn sàng' : asc.why}</small>`);
    bAsc.onclick = () => {
      const r = Prog.ascend(current);
      if (!r.ok) return toast(r.why);
      if (r.evolved) {
        toast(`ĐỘT PHÁ ${r.realm.toUpperCase()} — ngoại hình tiến hóa!`, true);
        flash();
      } else {
        toast(`Tăng bậc → ${r.label}`, true);
      }
      render(); onChange && onChange(r.evolved);
    };
    acts.appendChild(bAsc);

    const sm = DB.summons.find(s => s.id === base.summon);
    const bBeast = el('button', 'pbtn beast',
      `Thần Thú<small>${sm ? sm.name : '—'}</small>`);
    bBeast.onclick = () => toast(sm ? sm.desc : 'Chưa gắn thần thú');
    acts.appendChild(bBeast);

    right.appendChild(acts);
    cols.appendChild(right);

    box.appendChild(cols);
    host.appendChild(box);
  }

  function flash() {
    const f = el('div', 'hp-flash');
    host.appendChild(f);
    setTimeout(() => f.remove(), 900);
  }

  return { init, open, close, render, isOpen };
})();
