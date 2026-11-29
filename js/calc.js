/* Ядро расчёта 1ПМ. Без интерфейса: работает в браузере (window.OneRMCalc) и в Node (require).
   Все веса внутри — в килограммах. Основа: claude/1RM_formulas.md (v3). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OneRMCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ratio(r) = 1ПМ / w
  const FORMULAS = {
    epley:    { name: 'Epley (1985)',    ratio: r => 1 + r / 30 },
    epleyAdj: { name: 'Epley скорр.',    ratio: r => 1 + (r - 1) / 30 },
    brzycki:  { name: 'Brzycki (1993)',  ratio: r => 36 / (37 - r), maxR: 37 },
    lander:   { name: 'Lander (1985)',   ratio: r => 100 / (101.3 - 2.67123 * r), maxR: 37.9 },
    lombardi: { name: 'Lombardi (1989)', ratio: r => Math.pow(r, 0.10) },
    mayhew:   { name: 'Mayhew (1992)',   ratio: r => 100 / (52.2 + 41.9 * Math.exp(-0.055 * r)) },
    oconner:  { name: "O'Conner (1989)", ratio: r => 1 + 0.025 * r },
    wathan:   { name: 'Wathan (1994)',   ratio: r => 100 / (48.8 + 53.8 * Math.exp(-0.075 * r)) },
    brown:    { name: 'Brown',           ratio: r => 0.9849 + 0.0328 * r }
  };
  const ORDER = ['epley', 'epleyAdj', 'brzycki', 'lander', 'lombardi', 'mayhew', 'oconner', 'wathan', 'brown'];

  // Tuchscherer: %1ПМ при RPE 10 для n = 1..12
  const RPE_TABLE = [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0];

  const PERCENTS = [100, 95, 90, 85, 80, 75, 70];

  function formulaValue(key, w, r) {
    if (r === 1) return w; // правило: одиночка до отказа = 1ПМ
    const f = FORMULAS[key];
    if (f.maxR && r >= f.maxR) return null;
    return w * f.ratio(r);
  }

  function weightForReps(key, oneRM, n) {
    if (n <= 1) return oneRM;
    return oneRM / FORMULAS[key].ratio(n);
  }

  function rpePercent(n) {
    if (n <= 1) return 100;
    if (n <= 12) {
      const lo = Math.floor(n), hi = Math.ceil(n);
      const a = RPE_TABLE[lo - 1], b = RPE_TABLE[hi - 1];
      return a + (b - a) * (n - lo);
    }
    // n > 12: таблица не определена. Продолжаем по форме Epley от точки n = 12,
    // чтобы не было скачка (чистая 100/(1+n/30) дала бы 69,8 % при n = 13 > 68 % при n = 12).
    return RPE_TABLE[11] * (1 + 12 / 30) / (1 + n / 30);
  }

  function roundTo(x, step) {
    return Math.round(x / step) * step;
  }

  const fail = error => ({ ok: false, error });

  function movementFlags(m, inp, ctx) {
    const f = [];
    const add = (level, text) => f.push({ level, text });
    const p = inp.profile || {};
    switch (m.id) {
      case 'deadlift':
        if (!inp.hasK) add('info', 'У нетренированных формулы занижали становую на 9–14 % (LeSuer 1997). Для тренированных данных нет — уточните через калибровку.');
        break;
      case 'curl':
        if (ctx.sex === 'm' && !inp.hasK) add('warn', 'У мужчин ни одна формула не дала точного прогноза для бицепса (Ribeiro 2024) — нужна калибровка.');
        add('info', 'Повторы с читингом не засчитывайте.');
        break;
      case 'hip':
        if (!inp.hasK) add('info', 'Формулы для хип-траста и мостика не валидированы — калибровка обязательна.');
        break;
      case 'machine':
        add('warn', 'Тренажёры и изоляция: формулы дают только грубую оценку.');
        break;
      case 'pullup':
        if (ctx.sex === 'f') add('info', 'У женщин Epley завышает 1ПМ в подтягиваниях примерно на 8 % (Johnson 2009), поэтому основная формула — Brzycki.');
        if (inp.bwMode === 'assist') add('info', 'Считается только гравитрон. Резиновые петли не подходят: их помощь нелинейна.');
        break;
      case 'dips':
        add('info', 'Какую долю веса тела перемещают руки, не изучено — берётся весь вес тела, остальное уйдёт в калибровку.');
        break;
      case 'row':
        if (p.type === 'chest') add('info', 'В тяге к груди лёжа формулы по повторам переоценивали 1ПМ на 3–4 % (García-Ramos 2019).');
        break;
    }
    if (m.bw && ctx.w === 0) add('info', 'Точнее — подход с отягощением на 3–6 повторов.');
    if (p.equip && p.equip !== 'raw') add('info', 'Как экипировка меняет связь «повторы — %1ПМ», не изучено — уточните калибровкой.');
    return f;
  }

  /**
   * inp: { w, r, rpe|null, bw, bwMode: 'added'|'assist', sex: 'm'|'f', level: 'novice'|'exp',
   *        profile: {}, k, hasK }
   * m:   объект движения из movements.js
   */
  function estimate(inp, m) {
    const sex = inp.sex === 'f' ? 'f' : 'm';
    const r = Number(inp.r);
    let w = Number(inp.w);
    const k = inp.hasK && inp.k > 0 ? inp.k : 1;
    const hardMax = m.hardMax || 15;
    const rMax = (sex === 'f' && m.rMaxF) || m.rMax;

    if (!Number.isInteger(r) || r < 1) return fail('Введите число повторов — целое, от 1.');
    if (m.bw) {
      if (!(inp.bw > 0)) return fail('Для этого движения нужен вес тела в день подхода.');
      if (!isFinite(w)) w = 0;
      if (w < 0) return fail('Отягощение не может быть отрицательным.');
    } else if (!(w > 0)) {
      return fail('Введите вес снаряда.');
    }
    if (r > hardMax) {
      return fail(m.id === 'olympic'
        ? 'Для олимпийских движений расчёт только по 1–3 повторам.'
        : `Больше ${hardMax} повторов — расчёт ненадёжен. Возьмите вес тяжелее, чтобы выходило 3–8 повторов.`);
    }
    if (m.bw && w === 0 && r > 12) return fail('Только с весом тела — не больше 12 повторов. Лучше подход с отягощением на 3–6 повторов.');

    let L = w;
    if (m.bw) {
      L = inp.bwMode === 'assist' ? inp.bw - w : inp.bw + w;
      if (L <= 0) return fail('Противовес должен быть меньше веса тела.');
    }

    const rpe = m.rpe && inp.rpe != null && isFinite(inp.rpe) ? Number(inp.rpe) : 10;
    const usesRpe = rpe < 10;
    const n = r + (10 - rpe);

    const keys = m.formulas[sex] || m.formulas.all;
    const rowOf = key => ({ key, name: FORMULAS[key].name, value: formulaValue(key, L, n), primary: key === keys[0] });
    const movRows = keys.map(rowOf);
    const otherRows = ORDER.filter(key => !keys.includes(key)).map(rowOf);

    // Reynolds 2006 по 5ПМ — только жим, только кг (у нас всё в кг)
    const reynolds = m.reynolds && r === 5 && !usesRpe ? 1.1307 * L + 0.70 : null;
    const rpePct = usesRpe ? rpePercent(n) : null;
    const rpeEst = usesRpe ? L / (rpePct / 100) : null;

    const primaryVal = movRows[0].value;
    const totalRaw = usesRpe ? rpeEst : primaryVal;

    const pool = movRows.map(x => x.value).filter(v => v != null);
    if (rpeEst != null) pool.push(rpeEst);
    if (reynolds != null) pool.push(reynolds);
    const min = Math.min(...pool), max = Math.max(...pool);
    const mean = pool.reduce((a, b) => a + b, 0) / pool.length;

    // Флаги
    const flags = [];
    const outOfRange = r < m.rMin || r > rMax;
    if (outOfRange) flags.push({ level: 'warn', text: `Для этого движения рекомендуется ${m.rMin}–${rMax} повторов — точность ниже.` });
    else if (n > 10) flags.push({ level: 'warn', text: 'Больше 10 повторов — точность формул заметно падает.' });
    if (usesRpe) {
      if (r > 6 || rpe < 7) flags.push({ level: 'warn', text: 'Метод RPE надёжен при 1–6 повторах и RPE не ниже 7.' });
      if (inp.level === 'novice') flags.push({ level: 'warn', text: 'Новички часто ошибаются в оценке запаса на 2–3 повтора — надёжнее подход до технического отказа.' });
      if (n > 12) flags.push({ level: 'warn', text: 'Таблица RPE определена до 12 повторов — значение экстраполировано.' });
      if (m.rpeWeak) flags.push({ level: 'info', text: 'Для становой RPE откалиброван хуже, чем для приседа и жима.' });
    }
    flags.push(...movementFlags(m, inp, { sex, w }));

    const total = totalRaw * k;

    // Проверка по ориентирам 1ПМ / вес тела
    let bwRatio = null;
    if (m.bw) {
      const ratio = total / inp.bw;
      const ref = m.bwRef || {};
      bwRatio = { ratio, label: (ref[sex] || ref.all || {}).label || '' };
      const limit = (ref.warnAbove || {})[sex] || (ref.warnAbove || {}).all;
      if (limit && ratio > limit) flags.push({ level: 'warn', text: 'Результат выше типичных значений — проверьте вес тела и отягощение.' });
    }

    // Уровень доверия (п. 7.8)
    let confidence = 'medium';
    if (r === 1 && !usesRpe) confidence = 'high';
    else if (n > 10 || m.kind === 'isolation' || outOfRange || (m.needsCalib && !inp.hasK) ||
             (m.id === 'curl' && sex === 'm' && !inp.hasK)) confidence = 'low';
    else if (n >= 2 && n <= 5 && inp.hasK) confidence = 'high';
    if (confidence === 'high' && usesRpe && inp.level === 'novice') confidence = 'medium';

    // Пересчёт на другие варианты (грубо)
    const conversions = (m.conversions || [])
      .filter(c => !c.when || Object.keys(c.when).every(key => (inp.profile || {})[key] === c.when[key]))
      .map(c => ({ label: c.label, src: c.src, value: total * c.factor }));
    if (m.id === 'olympic') {
      const q = sex === 'f' ? 0.82 : 0.80;
      const lift = (inp.profile || {}).lift;
      const src = `Flores & Redondo 2020: рывок ≈ ${String(q).replace('.', ',')} толчка`;
      if (lift === 'snatch') conversions.push({ label: 'Толчок (взятие + толчок)', src, value: total / q });
      if (lift === 'cj') conversions.push({ label: 'Рывок', src, value: total * q });
    }

    return {
      ok: true,
      method: usesRpe ? 'rpe' : 'reps',
      n, rpe, load: L, bw: m.bw ? inp.bw : null,
      k, hasK: !!inp.hasK,
      totalRaw, total,
      added: m.bw ? total - inp.bw : null,
      range: { min: min * k, max: max * k, mean: mean * k },
      primaryKey: keys[0],
      movRows, otherRows, reynolds, rpePct, rpeEst,
      flags, confidence, conversions, bwRatio
    };
  }

  function percentTable(total) {
    return PERCENTS.map(p => ({ p, kg: total * p / 100 }));
  }

  function repsTable(key, total, maxN) {
    const out = [];
    for (let n = 1; n <= (maxN || 10); n++) out.push({ n, kg: weightForReps(key, total, n) });
    return out;
  }

  return { FORMULAS, ORDER, RPE_TABLE, formulaValue, weightForReps, rpePercent, roundTo, estimate, percentTable, repsTable };
});
