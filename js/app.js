/* Интерфейс калькулятора. */
(function () {
  'use strict';
  const C = window.OneRMCalc, MV = window.OneRMMovements, S = window.G1Storage;
  const CFG = window.SITE_CONFIG || {};
  const LB = 0.45359237;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c); };

  const saved = S.getSettings();
  const pick = id => (id && MV.byId[id] ? id : null);
  const state = {
    movementId: pick(location.hash.slice(1)) || pick(saved.movementId) || 'bench',
    profiles: saved.profiles && typeof saved.profiles === 'object' ? saved.profiles : {},
    sex: saved.sex === 'f' ? 'f' : 'm',
    level: saved.level === 'novice' ? 'novice' : 'exp',
    unit: saved.unit === 'lb' ? 'lb' : 'kg',
    mode: saved.mode === 'expert' ? 'expert' : 'simple',
    bwMode: 'added',
    shown: false,
    last: null
  };
  const mv = () => MV.byId[state.movementId];

  /* ---------- единицы ---------- */
  const toKg = x => (state.unit === 'lb' ? x * LB : x);
  const fromKg = x => (state.unit === 'lb' ? x / LB : x);
  const plate = () => (state.unit === 'lb' ? 5 : 2.5);
  const U = () => (state.unit === 'lb' ? 'lb' : 'кг');
  const fmtW = kg => nf.format(C.roundTo(fromKg(kg), plate()));        // до шага блинов
  const fmtRaw = kg => nf.format(Math.round(fromKg(kg) * 10) / 10);     // до 0,1
  const fmtAdded = kg => (kg >= 0 ? '+' + fmtW(kg) : 'помощь ' + fmtW(-kg));
  function readNum(sel) {
    const el = $(sel);
    if (!el) return null;
    const n = parseFloat(String(el.value).replace(',', '.').replace(/\s/g, ''));
    return isFinite(n) ? n : null;
  }

  /* ---------- профиль ---------- */
  function getProfile() {
    const m = mv(), sv = state.profiles[m.id] || {};
    const out = {};
    m.profiles.forEach(p => { out[p.id] = sv[p.id] != null ? sv[p.id] : (p.options ? p.options[0].v : ''); });
    return out;
  }
  function profileKey(prof, method) {
    const m = mv();
    return [m.id, ...m.profiles.map(p => String(prof[p.id] || '').trim().toLowerCase()), method].join('|');
  }
  function profileLabel(prof) {
    return mv().profiles.map(p => {
      if (!p.options) return String(prof[p.id] || '').trim();
      const o = p.options.find(x => x.v === prof[p.id]);
      return o ? o.label : '';
    }).filter(Boolean).join(', ');
  }

  function persist() {
    const bw = readNum('#bw');
    S.setSettings({
      movementId: state.movementId, profiles: state.profiles, sex: state.sex, level: state.level,
      unit: state.unit, mode: state.mode, bwKg: bw != null ? toKg(bw) : saved.bwKg
    });
  }

  /* ---------- сегментные переключатели ---------- */
  function setSeg(el, value) {
    $$('button', el).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === value)));
  }
  function bindSeg(el, onPick) {
    el.addEventListener('click', e => {
      const b = e.target.closest('button[data-v]');
      if (!b) return;
      setSeg(el, b.dataset.v);
      onPick(b.dataset.v);
    });
  }

  /* ---------- рендер шагов ---------- */
  function renderMoves() {
    $('#moves').innerHTML = MV.list.map(m =>
      `<button type="button" class="chip" data-id="${m.id}" aria-pressed="${m.id === state.movementId}">${esc(m.name)}</button>`).join('');
  }

  function renderProfile() {
    const m = mv(), prof = getProfile();
    const box = $('#profile');
    if (!m.profiles.length) { box.innerHTML = '<p class="note">Для этого движения отдельных вариантов нет.</p>'; return; }
    box.innerHTML = m.profiles.map(p => {
      if (!p.options) {
        return `<label class="field"><span class="lbl">${esc(p.label)}</span><input type="text" data-prof="${p.id}" value="${esc(prof[p.id])}" placeholder="например, разгибания ног"></label>`;
      }
      if (p.options.length > 3) {
        return `<label class="field"><span class="lbl">${esc(p.label)}</span><select data-prof="${p.id}">${
          p.options.map(o => `<option value="${o.v}"${o.v === prof[p.id] ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
      }
      return `<div class="field"><span class="lbl">${esc(p.label)}</span><div class="seg wide" data-prof="${p.id}">${
        p.options.map(o => `<button type="button" data-v="${o.v}" aria-pressed="${o.v === prof[p.id]}">${esc(o.label)}</button>`).join('')}</div></div>`;
    }).join('');
  }

  function setProfileValue(id, v) {
    const m = mv();
    state.profiles[m.id] = Object.assign({}, state.profiles[m.id] || {}, { [id]: v });
    persist();
    if (state.shown) compute();
  }

  function renderSetup() {
    const m = mv();
    $('#moveNote').textContent = m.note || '';
    $('#bwField').hidden = !m.bw;
    $('#bwModeField').hidden = !m.assist;
    if (!m.assist) state.bwMode = 'added';
    setSeg($('#bwModeSeg'), state.bwMode);
    $('#wLabel').textContent = m.bw ? (state.bwMode === 'assist' ? 'Противовес гравитрона' : 'Отягощение (0 — без веса)') : 'Вес снаряда';
    $('#w').placeholder = m.bw ? '0' : '100';
    $('#rpeField').hidden = !m.rpe;
    const rMax = (state.sex === 'f' && m.rMaxF) || m.rMax;
    $('#rHint').textContent = `Рекомендуется ${m.rMin}–${rMax}` + (m.hardMax ? ', больше — не считается' : '');
    const r = parseInt($('#r').value, 10);
    const hard = m.hardMax || 15;
    if (r > hard) $('#r').value = hard;
    document.title = `${m.name}: калькулятор 1ПМ — Your 1 Rep Max Calculator`;
  }

  function selectMovement(id, fromHash) {
    if (!MV.byId[id]) return;
    state.movementId = id;
    $$('#moves .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    if (!fromHash && location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
    renderProfile();
    renderSetup();
    persist();
    if (state.shown) compute();
  }

  /* ---------- расчёт ---------- */
  function compute() {
    const m = mv();
    const prof = getProfile();
    const w = readNum('#w');
    const r = parseInt($('#r').value, 10);
    const rpe = m.rpe ? parseFloat($('#rpe').value) : 10;
    const bw = readNum('#bw');
    const method = m.rpe && rpe < 10 ? 'rpe' : 'reps';
    const key = profileKey(prof, method);
    const cal = S.calibration(key);
    const res = C.estimate({
      w: w == null ? (m.bw ? 0 : NaN) : toKg(w), r, rpe,
      bw: bw == null ? NaN : toKg(bw), bwMode: state.bwMode,
      sex: state.sex, level: state.level, profile: prof, k: cal.k, hasK: cal.has
    }, m);
    state.last = { res, key, cal, prof, m, w, r, rpe, bw, method };
    state.shown = true;
    renderResult();
  }

  const CONF = { high: 'высокая', medium: 'средняя', low: 'низкая' };

  function renderResult() {
    const box = $('#result');
    const { res, cal, m, prof } = state.last;
    box.hidden = false;
    if (!res.ok) {
      box.innerHTML = `<p class="error">${esc(res.error)}</p>`;
      $('#adResult').hidden = true;
      return;
    }
    const u = U();
    const isBW = m.bw;
    const primaryName = C.FORMULAS[res.primaryKey].name;
    const big = isBW
      ? (res.added >= 0 ? `+${fmtW(res.added)}` : `<span class="neg">помощь ${fmtW(-res.added)}</span>`)
      : fmtW(res.total);
    const lo = isBW ? res.range.min - res.bw : res.range.min;
    const hi = isBW ? res.range.max - res.bw : res.range.max;
    const rangeTxt = fmtW(lo) === fmtW(hi) ? '' : `Диапазон ${isBW ? fmtAdded(lo) : fmtW(lo)} — ${isBW ? fmtAdded(hi) : fmtW(hi)} ${u}`;

    let methodTxt;
    if (res.method === 'rpe') methodTxt = `По таблице RPE: ${nf.format(state.last.r)} повт. + ${nf.format(10 - res.rpe)} в запасе → ${nf.format(res.rpePct)} % от 1ПМ`;
    else if (state.last.r === 1) methodTxt = 'Одиночка до отказа — это и есть ваш 1ПМ';
    else methodTxt = `Основная формула: ${primaryName}`;

    const calTxt = cal.has
      ? `Калибровка: k = ${nf2.format(cal.k)} (${cal.n} ${plural(cal.n, 'тест', 'теста', 'тестов')})` + (cal.warn ? ' <span class="warn-t">— расхождение вне 0,85–1,20, проверьте ввод</span>' : '')
      : 'Без калибровки (k = 1)';

    const flags = res.flags.length
      ? `<ul class="flags">${res.flags.map(f => `<li class="${f.level}">${esc(f.text)}</li>`).join('')}</ul>` : '';

    const pctRows = C.percentTable(res.total).map(x =>
      `<tr><td>${x.p} %</td><td>${isBW ? fmtAdded(x.kg - res.bw) : fmtW(x.kg)}</td></tr>`).join('');
    const repRows = C.repsTable(res.primaryKey, res.total, 10).map(x =>
      `<tr><td>${x.n}</td><td>${isBW ? fmtAdded(x.kg - res.bw) : fmtW(x.kg)}</td></tr>`).join('');

    let html = `
      <div class="res-head">
        <div class="res-label">${esc(m.name)}${profileLabel(prof) ? ' · ' + esc(profileLabel(prof)) : ''}</div>
        <div class="big">${big}<small>${u}</small></div>
        ${isBW ? `<div class="sub">Отягощение на 1 повтор. Общая нагрузка ${fmtW(res.total)} ${u} (вес тела + отягощение)</div>` : ''}
        <div class="sub">${rangeTxt ? rangeTxt + ' · ' : ''}<span class="badge ${res.confidence}">Точность: ${CONF[res.confidence]}</span></div>
        <div class="sub muted">${methodTxt}</div>
        <div class="sub muted">${calTxt}</div>
      </div>
      ${flags}
      <div class="tables">
        <div><h3>Рабочие веса</h3><table><thead><tr><th>% 1ПМ</th><th>${isBW ? 'Отягощение' : 'Вес'}, ${u}</th></tr></thead><tbody>${pctRows}</tbody></table></div>
        <div><h3>Вес на N повторов до отказа</h3><table><thead><tr><th>Повторы</th><th>${isBW ? 'Отягощение' : 'Вес'}, ${u}</th></tr></thead><tbody>${repRows}</tbody></table></div>
      </div>
      <div class="row-btns">
        <button type="button" class="ghost" id="saveSet">Сохранить подход</button>
        <button type="button" class="ghost" id="openTest">Я проверил реальный 1ПМ</button>
      </div>
      <form id="testForm" class="test-form" hidden novalidate>
        <p class="note">Введите результат реального теста 1ПМ, сделанного рядом по времени с этим подходом. Калькулятор сравнит его с расчётом и уточнит коэффициент для «${esc(m.name)}${profileLabel(prof) ? ', ' + esc(profileLabel(prof)) : ''}».</p>
        <label class="field"><span class="lbl">${isBW ? 'Реальный 1ПМ: отягощение (минус — если в гравитроне)' : 'Реальный 1ПМ'}</span>
          <span class="inputu"><input id="fact" type="text" inputmode="decimal"><em class="u">${u}</em></span></label>
        <button class="primary" type="submit">Сохранить тест</button>
      </form>`;

    if (state.mode === 'expert') html += renderExpert(res, cal, m);
    box.innerHTML = html;

    const ad = $('#adResult');
    ad.hidden = false;
    if (window.G1Ads) window.G1Ads.mount(ad);
  }

  function renderExpert(res, cal, m) {
    const u = U();
    const row = x => `<tr class="${x.primary ? 'prim' : ''}"><td>${x.primary ? '★ ' : ''}${esc(x.name)}</td><td>${x.value == null ? '—' : fmtRaw(x.value)}</td></tr>`;
    let h = `<div class="expert"><h3>Все оценки (до калибровки), ${u}</h3>
      <p class="note">Нагрузка в расчёте: ${fmtRaw(res.load)} ${u}${res.method === 'rpe' ? `, эквивалент повторов до отказа n = ${nf.format(res.n)}` : ''}.</p>
      <table><tbody>${res.movRows.map(row).join('')}`;
    if (res.reynolds != null) h += `<tr><td>Reynolds 2006 (по 5ПМ)</td><td>${fmtRaw(res.reynolds)}</td></tr>`;
    if (res.rpeEst != null) h += `<tr class="prim"><td>★ RPE (Tuchscherer)</td><td>${fmtRaw(res.rpeEst)}</td></tr>`;
    h += `</tbody></table>
      <details><summary>Другие формулы — для сравнения, для этого движения не используются</summary>
      <table><tbody>${res.otherRows.map(row).join('')}</tbody></table></details>`;

    if (res.bwRatio) {
      h += `<p class="note">1ПМ (общий) / вес тела = <b>${nf2.format(res.bwRatio.ratio)}</b>. Ориентиры: ${esc(res.bwRatio.label)}.</p>`;
    }
    if (res.conversions.length) {
      h += `<h3>Пересчёт на другие варианты <span class="badge low">грубо</span></h3><table><tbody>${
        res.conversions.map(c => `<tr><td>${esc(c.label)}<br><small class="muted">${esc(c.src)}</small></td><td>≈ ${fmtW(c.value)}</td></tr>`).join('')
      }</tbody></table><p class="note">Только стартовая оценка до первого теста в этом варианте.</p>`;
    }
    h += `<h3>Калибровка</h3>`;
    if (cal.has) {
      h += `<table><thead><tr><th>Дата</th><th>Расчёт</th><th>Факт</th><th>k</th></tr></thead><tbody>${
        cal.tests.map(t => `<tr><td>${new Date(t.date).toLocaleDateString('ru-RU')}</td><td>${fmtRaw(t.estimate)}</td><td>${fmtRaw(t.fact)}</td><td>${nf2.format(t.fact / t.estimate)}</td></tr>`).join('')
      }</tbody></table>
      <p class="note">Итоговый k = ${nf2.format(cal.k)}${cal.rawK !== cal.k ? ` (без ограничения ${nf2.format(cal.rawK)})` : ''}. Значения — общая нагрузка, ${u}. Калибровка своя для каждого профиля и метода (повторы / RPE).</p>
      <button type="button" class="ghost danger" id="resetCal">Сбросить калибровку</button>`;
    } else {
      h += `<p class="note">Тестов для этого профиля пока нет. Нажмите «Я проверил реальный 1ПМ» после теста.</p>`;
    }
    h += `<p class="note"><a href="#sources" id="toSources">Источники</a></p></div>`;
    return h;
  }

  /* ---------- история ---------- */
  function renderHistory() {
    const sets = S.getSets().slice().reverse().slice(0, 50);
    const box = $('#history');
    if (!sets.length) {
      box.innerHTML = '<p class="note">Пока пусто. Сохраняйте подходы — история появится здесь.</p>';
      return;
    }
    const u = U();
    box.innerHTML = '<ul class="hist">' + sets.map(s => {
      const m = MV.byId[s.movementId] || { name: s.movementId };
      const load = m.bw
        ? `вес тела ${fmtRaw(s.bwKg)} ${s.bwMode === 'assist' ? '−' : '+'} ${fmtRaw(s.wKg)} ${u}`
        : `${fmtRaw(s.wKg)} ${u}`;
      const rpe = s.rpe && s.rpe < 10 ? ` @ RPE ${nf.format(s.rpe)}` : '';
      const out = s.addedKg != null ? fmtAdded(s.addedKg) : fmtW(s.totalKg);
      return `<li><div><b>${esc(m.name)}</b>${s.profileLabel ? ' <span class="muted">· ' + esc(s.profileLabel) + '</span>' : ''}
        <br><span class="muted">${new Date(s.date).toLocaleDateString('ru-RU')}</span> · ${load} × ${s.r}${rpe} → <b>${out} ${u}</b></div>
        <button type="button" class="x" data-del="${esc(s.id)}" aria-label="Удалить">✕</button></li>`;
    }).join('') + '</ul>';
  }

  /* ---------- уведомления ---------- */
  let toastTimer;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }

  /* ---------- события ---------- */
  function bind() {
    $('#moves').addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (b) selectMovement(b.dataset.id);
    });

    const prof = $('#profile');
    prof.addEventListener('click', e => {
      const b = e.target.closest('.seg[data-prof] button');
      if (!b) return;
      const seg = b.parentElement;
      setSeg(seg, b.dataset.v);
      setProfileValue(seg.dataset.prof, b.dataset.v);
    });
    prof.addEventListener('change', e => {
      const el = e.target.closest('[data-prof]');
      if (el && (el.tagName === 'SELECT' || el.tagName === 'INPUT')) setProfileValue(el.dataset.prof, el.value);
    });

    bindSeg($('#sexSeg'), v => { state.sex = v; renderSetup(); persist(); if (state.shown) compute(); });
    bindSeg($('#levelSeg'), v => { state.level = v; persist(); if (state.shown) compute(); });
    bindSeg($('#bwModeSeg'), v => { state.bwMode = v; renderSetup(); if (state.shown) compute(); });
    bindSeg($('#modeSeg'), v => { state.mode = v; document.body.dataset.mode = v; persist(); if (state.shown) renderResult(); });
    bindSeg($('#unitSeg'), v => {
      if (v === state.unit) return;
      const conv = v === 'lb' ? (x => x / LB) : (x => x * LB);
      ['#w', '#bw', '#fact'].forEach(sel => {
        const n = readNum(sel);
        if (n != null) $(sel).value = String(Math.round(conv(n) * 2) / 2).replace('.', ',');
      });
      state.unit = v;
      $$('.u').forEach(el => { el.textContent = U(); });
      persist();
      renderHistory();
      if (state.shown) compute();
    });

    $('.stepper').addEventListener('click', e => {
      const b = e.target.closest('button[data-d]');
      if (!b) return;
      const hard = mv().hardMax || 15;
      const r = Math.min(hard, Math.max(1, (parseInt($('#r').value, 10) || 0) + Number(b.dataset.d)));
      $('#r').value = r;
      if (state.shown) compute();
    });

    const form = $('#setForm');
    form.addEventListener('input', () => { if (state.shown) compute(); });
    form.addEventListener('change', e => { if (e.target.id === 'bw') persist(); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      compute();
      if (window.G1Ads) window.G1Ads.goal('calculate');
      $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Делегирование для кнопок внутри результата
    $('#result').addEventListener('click', e => {
      const id = e.target.id;
      const L = state.last;
      if (!L || !L.res.ok) return;
      if (id === 'saveSet') {
        S.addSet({
          movementId: L.m.id, profileLabel: profileLabel(L.prof), key: L.key,
          wKg: L.w == null ? 0 : toKg(L.w), r: L.r, rpe: L.m.rpe ? L.rpe : 10,
          bwKg: L.m.bw ? L.res.bw : null, bwMode: L.m.bw ? state.bwMode : null,
          totalKg: L.res.total, addedKg: L.res.added, confidence: L.res.confidence
        });
        renderHistory();
        toast('Подход сохранён');
      } else if (id === 'openTest') {
        const f = $('#testForm');
        f.hidden = !f.hidden;
        if (!f.hidden) $('#fact').focus();
      } else if (id === 'resetCal') {
        if (confirm('Удалить все тесты 1ПМ для этого профиля?')) { S.resetCalibration(L.key); compute(); toast('Калибровка сброшена'); }
      } else if (id === 'toSources') {
        $('#sources').open = true;
      }
    });
    $('#result').addEventListener('submit', e => {
      if (e.target.id !== 'testForm') return;
      e.preventDefault();
      const L = state.last;
      const fact = readNum('#fact');
      if (fact == null) { toast('Введите результат теста'); return; }
      const factTotal = toKg(fact) + (L.m.bw ? L.res.bw : 0);
      if (!(factTotal > 0)) { toast('Проверьте введённое значение'); return; }
      const ratio = factTotal / L.res.totalRaw;
      S.addTest({ key: L.key, movementId: L.m.id, method: L.method, estimate: L.res.totalRaw, fact: factTotal });
      compute();
      toast(ratio < 0.85 || ratio > 1.2
        ? 'Тест сохранён, но расхождение больше −15…+20 % — проверьте ввод'
        : 'Тест сохранён, калибровка обновлена');
    });

    $('#history').addEventListener('click', e => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      S.deleteSet(b.dataset.del);
      renderHistory();
    });
    $('#clearBtn').addEventListener('click', () => {
      if (!S.getSets().length) return;
      if (confirm('Удалить всю историю подходов? Калибровка сохранится.')) { S.clearSets(); renderHistory(); }
    });
    $('#exportBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(S.exportData(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `get1repmax-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('#importFile').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      file.text().then(txt => {
        const r = S.importData(JSON.parse(txt));
        renderHistory();
        if (state.shown) compute();
        toast(`Импортировано: подходов ${r.sets}, тестов ${r.tests}`);
      }).catch(() => toast('Не удалось прочитать файл'));
      e.target.value = '';
    });

    window.addEventListener('hashchange', () => {
      const id = location.hash.slice(1);
      if (MV.byId[id] && id !== state.movementId) selectMovement(id, true);
    });

    // PWA: установка
    let deferred = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; });
    $('#installBtn').addEventListener('click', () => {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.finally(() => { deferred = null; $('#installBtn').hidden = true; });
    });
  }

  /* ---------- запуск ---------- */
  function init() {
    document.body.dataset.mode = state.mode;
    setSeg($('#unitSeg'), state.unit);
    setSeg($('#modeSeg'), state.mode);
    setSeg($('#sexSeg'), state.sex);
    setSeg($('#levelSeg'), state.level);
    $$('.u').forEach(el => { el.textContent = U(); });
    if (saved.bwKg > 0) $('#bw').value = String(Math.round(fromKg(saved.bwKg) * 10) / 10).replace('.', ',');
    $('#donateLink').href = CFG.boostyUrl || '#';
    // Сноска показывается, пока её не закроют; текст остаётся в «Как считаем»
    if (saved.introHidden) $('#intro').hidden = true;
    $('#introClose').addEventListener('click', () => { $('#intro').hidden = true; S.setSettings({ introHidden: true }); });
    renderMoves();
    renderProfile();
    renderSetup();
    renderHistory();
    bind();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  init();
})();
