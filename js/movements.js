/* Настройки движений (п. 4 справочника). Данные, а не код: формулы по полу, диапазон повторов, профили. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OneRMMovements = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // options = null → текстовое поле
  const P = (id, label, options) => ({ id, label, options: options ? options.map(([v, l]) => ({ v, label: l })) : null });

  const list = [
    {
      id: 'bench', name: 'Жим лёжа',
      formulas: { m: ['lombardi', 'mayhew', 'wathan'], f: ['brown', 'brzycki', 'lander'] },
      rMin: 1, rMax: 10, rpe: true, reynolds: true, kind: 'compound',
      profiles: [
        P('pause', 'Техника', [['pause', 'С паузой'], ['tng', 'Касание-отбив']]),
        P('arch', 'Положение', [['flat', 'Плоско'], ['arch', 'С мостом']]),
        P('equip', 'Экипировка', [['raw', 'Без'], ['soft', 'Софт'], ['shirt', 'Жим-майка']])
      ],
      conversions: [
        { label: 'Жим гантелей (сумма двух)', factor: 0.83, src: 'Paes 2017, 10 тренированных мужчин' },
        { label: 'Наклонная скамья 45°', factor: 0.97, src: 'Marques 2025, у нетренированных' }
      ],
      note: 'Точнее всего при 3–6 повторах. Пауза и касание-отбив — разные профили.'
    },
    {
      id: 'squat', name: 'Приседание',
      formulas: { m: ['lombardi', 'wathan'], f: ['brown', 'brzycki', 'lander'] },
      rMin: 1, rMax: 8, rpe: true, kind: 'compound',
      profiles: [
        P('depth', 'Глубина', [['full', 'Полный'], ['parallel', 'До параллели']]),
        P('bar', 'Гриф', [['high', 'Высоко'], ['low', 'Низко']]),
        P('equip', 'Экипировка', [['raw', 'Без'], ['wraps', 'Бинты'], ['suit', 'Комбинезон']])
      ],
      note: '1–8 повторов. При большем числе повторов формулы завышают 1ПМ в приседе.'
    },
    {
      id: 'deadlift', name: 'Становая тяга',
      formulas: { all: ['mayhew', 'epley', 'wathan'] },
      rMin: 1, rMax: 5, rpe: true, rpeWeak: true, kind: 'compound',
      profiles: [
        P('style', 'Стиль', [['classic', 'Классика'], ['sumo', 'Сумо']]),
        P('start', 'Старт', [['stop', 'С остановкой'], ['tng', 'Касание-отбив']]),
        P('straps', 'Лямки', [['no', 'Без лямок'], ['yes', 'С лямками']])
      ],
      conversions: [
        { label: 'Другой стиль (классика ↔ сумо)', factor: 1.0, src: 'Gundersen 2025; индивидуально ±10 %' }
      ],
      note: 'Только 1–5 повторов. Лямки меняют профиль — считаются отдельно.'
    },
    {
      id: 'ohp', name: 'Жим стоя',
      formulas: { all: ['epley', 'brzycki', 'lander'] },
      rMin: 1, rMax: 8, rpe: true, kind: 'compound',
      profiles: [
        P('style', 'Вариант', [['strict', 'Строгий'], ['push', 'Push press']]),
        P('impl', 'Снаряд', [['barbell', 'Штанга'], ['db', 'Гантели']])
      ],
      conversions: [
        { label: 'Жим гантелей стоя', factor: 0.93, src: 'Saeterbakken & Fimland 2013', when: { impl: 'barbell' } }
      ],
      note: 'Армейский жим и push press — разные профили.'
    },
    {
      id: 'pullup', name: 'Подтягивания',
      formulas: { m: ['epley', 'brzycki'], f: ['brzycki', 'epley'] },
      rMin: 1, rMax: 8, rMaxF: 10, rpe: true, bw: true, assist: true, kind: 'compound',
      profiles: [
        P('grip', 'Хват', [['pron', 'Прямой'], ['sup', 'Обратный']]),
        P('form', 'Форма', [['strict', 'Строгая'], ['train', 'Тренировочная']])
      ],
      bwRef: {
        m: { label: 'студенты 1,16 ± 0,15; спортсмены 1,43 ± 0,15 (Johnson 2009, Coyne 2015)' },
        f: { label: 'студентки 0,73 ± 0,09 (Johnson 2009)' },
        warnAbove: { m: 2.0, f: 1.4 }
      },
      note: 'Вес тела — в день подхода. Гравитрон: укажите противовес. Резиновые петли не подходят.'
    },
    {
      id: 'dips', name: 'Брусья',
      formulas: { all: ['epley', 'brzycki'] },
      rMin: 1, rMax: 8, rpe: true, bw: true, kind: 'compound',
      profiles: [],
      bwRef: { all: { label: '1,59 ± 0,23 (Coyne 2015)' }, warnAbove: { all: 2.3 } },
      note: 'Нагрузка = вес тела + отягощение. Брусья на скамье — другое движение.'
    },
    {
      id: 'row', name: 'Тяга штанги',
      formulas: { all: ['epley', 'brzycki'] },
      rMin: 1, rMax: 10, rpe: true, kind: 'compound',
      profiles: [
        P('type', 'Вариант', [['bent', 'В наклоне'], ['chest', 'К груди лёжа']])
      ],
      note: '1–10 повторов.'
    },
    {
      id: 'olympic', name: 'Олимпийские',
      formulas: { all: ['epleyAdj', 'brzycki'] },
      rMin: 1, rMax: 3, hardMax: 3, rpe: false, kind: 'olympic',
      profiles: [
        P('lift', 'Движение', [['snatch', 'Рывок'], ['cj', 'Толчок (взятие + толчок)'], ['clean', 'Взятие на грудь'], ['jerk', 'Толчок от груди']])
      ],
      note: 'Только 1–3 повтора. Больше — расчёт не делается.'
    },
    {
      id: 'curl', name: 'Бицепс со штангой',
      formulas: { all: ['mayhew', 'wathan'] },
      rMin: 3, rMax: 8, rpe: false, needsCalib: true, kind: 'single',
      profiles: [
        P('bar', 'Гриф', [['straight', 'Прямой'], ['ez', 'EZ']]),
        P('style', 'Положение', [['wall', 'У стены'], ['free', 'Свободно']])
      ],
      note: 'Строгий подъём стоя, без раскачки, 3–8 повторов.'
    },
    {
      id: 'hip', name: 'Хип-траст / мостик',
      formulas: { all: ['epley', 'brzycki'] },
      rMin: 3, rMax: 10, rpe: true, needsCalib: true, kind: 'compound',
      profiles: [
        P('type', 'Вариант', [['thrust', 'Хип-траст'], ['floor', 'Мостик с пола'], ['machine', 'Тренажёр']])
      ],
      note: 'Хип-траст, мостик и тренажёр — разные движения, не смешивайте.'
    },
    {
      id: 'machine', name: 'Тренажёры и изоляция',
      formulas: { all: ['epley', 'brzycki'] },
      rMin: 1, rMax: 12, rpe: false, kind: 'isolation',
      profiles: [P('name', 'Упражнение', null)],
      note: 'Грубая оценка. Калибровка хранится отдельно для каждого названия упражнения.'
    }
  ];

  const byId = {};
  list.forEach(m => { byId[m.id] = m; });
  return { list, byId };
});
