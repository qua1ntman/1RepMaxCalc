/* Реклама и аналитика — в одном месте. Отключите в config.js, калькулятор продолжит работать.
   Офлайн и при file:// ничего не грузится. */
(function () {
  'use strict';
  const cfg = window.SITE_CONFIG || {};
  const online = location.protocol.startsWith('http') && navigator.onLine;

  function loadScript(src) {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    document.head.appendChild(s);
  }

  // Вызывается приложением, когда блок под результатом стал видимым
  window.G1Ads = {
    mount(slot) {
      if (!slot || slot.dataset.mounted) return;
      const r = cfg.rsya || {};
      if (!r.enabled || !r.blockId || !online) return; // остаётся заглушка с зарезервированной высотой
      slot.dataset.mounted = '1';
      slot.innerHTML = '';
      const id = 'yandex_rtb_' + r.blockId;
      const div = document.createElement('div');
      div.id = id;
      slot.appendChild(div);
      window.yaContextCb = window.yaContextCb || [];
      window.yaContextCb.push(() => { window.Ya.Context.AdvManager.render({ blockId: r.blockId, renderTo: id }); });
      if (!document.querySelector('script[src*="yandex.ru/ads/system/context.js"]')) loadScript('https://yandex.ru/ads/system/context.js');
    },
    // Цель Метрики, например нажатие «Рассчитать»
    goal(name) {
      const m = cfg.metrika || {};
      if (m.enabled && m.id && typeof window.ym === 'function') window.ym(m.id, 'reachGoal', name);
    }
  };

  // Яндекс Метрика: официальный код счётчика вставьте сюда из интерфейса Метрики,
  // когда будет номер счётчика (опция «Вебвизор» — выключена).
})();
