/* Гамшгийн эрсдэлийн судалгаа — интерфейс */
(function () {
  'use strict';
  const C = window.RiskCore;
  const KEY = 'risk-survey-v1';
  const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('mn-MN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  let state = { area: '', year: '', inputs: C.emptyInputs() };
  let tab = C.SHEET_ORDER[0];

  // ---------- хадгалалт ----------
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.inputs) state = Object.assign(state, s, { inputs: Object.assign(C.emptyInputs(), s.inputs) });
    } catch (e) { /* хадгалалт ашиглах боломжгүй — санах ойд ажиллана */ }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // ---------- туслах ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }
  const $ = (s, r) => (r || document).querySelector(s);

  // ---------- табууд ----------
  const TABS = C.SHEET_ORDER.map((id) => ({ id, label: C.SHEETS[id].short }))
    .concat([{ id: 'summary', label: 'Нооргийн дүн' }]);

  function showPage(page) {
    for (const name of ['dashboard', 'survey', 'method']) {
      $(`#${name}-page`).hidden = name !== page;
      const button = $(`#show-${name}`);
      if (name === page) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    if (page === 'survey') {
      if (!$('#view').hasChildNodes()) { renderTabs(); renderView(); }
      $('#survey-title').focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }

  function renderTabs() {
    const nav = $('#tabs');
    nav.replaceChildren(...TABS.map((t) => {
      const p = C.SHEETS[t.id] ? C.progress(state.inputs, t.id) : null;
      return h('button', { class: 'tab', role: 'tab', 'aria-selected': String(tab === t.id), onclick: () => { tab = t.id; renderTabs(); renderView(); window.scrollTo(0, 0); } },
        t.label, p ? h('span', { class: 'pct' }, Math.round(100 * p.filled / p.total) + '%') : null);
    }));
  }

  function renderView() {
    const v = $('#view');
    if (tab !== 'summary') {
      v.replaceChildren(...sheetView(tab));
      return;
    }
    const p = C.progress(state.inputs);
    const title = ['Нооргийн дүн', state.area, state.year].filter(Boolean).join(' · ');
    const note = `Бөглөсөн: ${p.filled} / ${p.total} нүд (${Math.round(100 * p.filled / p.total)}%). Бөглөөгүй нүд 0 гэж тооцогдоно.`;
    v.replaceChildren(...reportView(C.compute(state.inputs), { title, note, thresholds: thr() }), thresholdEditor());
  }

  // ---------- эрсдэл (нэгдсэн дүгнэлт) ----------
  const LEVEL = { high: 'Их', mid: 'Дунд', low: 'Бага' };
  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, ...kids) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }
  const thr = () => (state.thresholds && state.thresholds.length === 2 ? state.thresholds : C.defaultThresholds());
  const badge = (level) => h('span', { class: 'badge ' + level }, LEVEL[level] + ' эрсдэл');

  function radar(rows, th, lvl) {
    const R = 150, cx = 210, cy = 215, n = rows.length;
    const top = Math.max(90, Math.ceil(Math.max(...rows.map((r) => r.risk)) / 10) * 10);
    const pt = (i, v) => { const a = (-90 + i * 360 / n) * Math.PI / 180; const r = R * Math.max(0, v) / top; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const ring = (v, cls, dash) => svg('polygon', { points: rows.map((_, i) => pt(i, v).join(',')).join(' '), class: 'ring ' + cls, 'stroke-dasharray': dash || '' });
    const g = svg('svg', { viewBox: '-70 0 640 440', class: 'radar', role: 'img', 'aria-label': 'Аюул бүрийн эрсдэлийн радар график' });
    g.append(ring(top, 'r0'), ring(th[1], 'rhi', '5 4'), ring(th[0], 'rmid', '5 4'));
    rows.forEach((r, i) => { const [x, y] = pt(i, top); g.append(svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'axis' })); });
    g.append(svg('polygon', { points: rows.map((r, i) => pt(i, r.risk).join(',')).join(' '), class: 'shape' }));
    rows.forEach((r, i) => {
      const [x, y] = pt(i, r.risk);
      g.append(svg('circle', { cx: x, cy: y, r: 5.5, class: 'dot ' + lvl(r.risk) }, svg('title', {}, `${r.name}: ${fmt(r.risk)} (${LEVEL[lvl(r.risk)]})`)));
      const [lx, ly] = pt(i, top * 1.13);
      const anchor = lx < cx - 8 ? 'end' : lx > cx + 8 ? 'start' : 'middle';
      g.append(svg('text', { x: lx, y: ly + 4, 'text-anchor': anchor, class: 'lbl' }, r.name));
    });
    g.append(svg('text', { x: cx + 4, y: cy - R * th[0] / top - 3, class: 'rlbl' }, String(th[0])),
      svg('text', { x: cx + 4, y: cy - R * th[1] / top - 3, class: 'rlbl' }, String(th[1])));
    return g;
  }

  const COMPONENTS = [
    { key: 'hazard', label: 'Аюул', sid: 'hazard' }, { key: 'exposure', label: 'Өртөнгө', sid: 'exposure' },
    { key: 'vulnerability', label: 'Эмзэг байдал', sid: 'vulnerability' }, { key: 'capacity', label: 'Чадавх', sid: 'capacity', note: 'эрсдэлийг бууруулна' },
  ];

  function reportView({ rows, idx }, { title, note, thresholds: th = C.defaultThresholds(), actions }) {
    const lvl = (value) => C.riskLevel(value, th);
    const out = [h('h2', { tabindex: '-1' }, title), h('p', { class: 'muted' }, note)];
    if (actions) out.push(actions);

    // Нэгдсэн индекс
    const total = lvl(idx.risk);
    const counts = { high: 0, mid: 0, low: 0 }; rows.forEach((r) => counts[lvl(r.risk)]++);
    const card = (k, v) => h('div', { class: 'card' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, fmt(v)));
    out.push(h('div', { class: 'cards' },
      h('div', { class: 'card risk ' + total }, h('div', { class: 'k' }, 'Нэгдсэн эрсдэлийн индекс'), h('div', { class: 'v' }, fmt(idx.risk)), badge(total)),
      card('Аюулын индекс', idx.hazard), card('Өртөнгийн индекс', idx.exposure),
      card('Эмзэг байдлын индекс', idx.vulnerability), card('Чадавхын индекс', idx.capacity),
      h('div', { class: 'card' }, h('div', { class: 'k' }, 'Аюулын тоо (түвшнээр)'),
        h('div', { class: 'cnt' }, ['high', 'mid', 'low'].map((l) => h('span', { class: 'badge ' + l }, `${LEVEL[l]}: ${counts[l]}`))))));

    // Радар + эрэмбэ
    const sorted = [...rows].sort((a, b) => a.rank - b.rank);
    const top = Math.max(90, Math.ceil(Math.max(...rows.map((r) => r.risk)) / 10) * 10);
    out.push(h('div', { class: 'two' },
      h('div', { class: 'panel' }, h('h2', {}, 'Радар график'), radar(rows, th, lvl),
        h('p', { class: 'muted' }, `Тасархай дугуй: бага/дунд (${th[0]}) ба дунд/их (${th[1]}) босго.`)),
      h('div', { class: 'panel' }, h('h2', {}, 'Аюулын эрэмбэ'),
        h('div', { class: 'bars' }, sorted.map((r) => h('div', { class: 'bar' },
          h('div', { class: 'nm' }, h('span', {}, '#' + r.rank), r.name),
          h('div', { class: 'track' }, h('div', { class: 'fill ' + lvl(r.risk), style: `width:${Math.min(100, Math.max(0, r.risk) / top * 100)}%` }),
            h('i', { class: 'tick', style: `left:${th[0] / top * 100}%` }), h('i', { class: 'tick', style: `left:${th[1] / top * 100}%` })),
          h('div', { class: 'n' }, fmt(r.risk)))))
        , h('div', { class: 'legend' }, ['low', 'mid', 'high'].map((l) => h('span', {}, h('i', { class: 'sw ' + l }), LEVEL[l] + (l === 'low' ? ` (< ${th[0]})` : l === 'mid' ? ` (${th[0]}–${th[1]})` : ` (≥ ${th[1]})`)))))));

    // Аюул тус бүрийн карт
    out.push(h('h2', {}, 'Аюул тус бүрийн эрсдэл'));
    out.push(h('div', { class: 'hz-grid' }, rows.map((r) => {
      const l = lvl(r.risk);
      return h('div', { class: 'hz ' + l },
        h('div', { class: 'hz-top' }, h('b', {}, r.name), badge(l)),
        h('div', { class: 'hz-v' }, fmt(r.risk), h('small', {}, ` эрсдэл · #${r.rank}`)),
        COMPONENTS.map((c) => {
          const max = C.weightSum(c.sid) * 3;
          return h('div', { class: 'mini' + (c.key === 'capacity' ? ' cap' : '') },
            h('span', { class: 'ml', title: c.note || '' }, c.label), h('span', { class: 'mt' }, h('span', { class: 'mf', style: `width:${r[c.key] / max * 100}%` })),
            h('span', { class: 'mn' }, Number.isInteger(r[c.key]) ? r[c.key] : fmt(r[c.key])));
        }));
    })));

    // Хүснэгт
    const thh = (t) => h('th', {}, t);
    out.push(h('div', { class: 'panel' }, h('h2', {}, 'Дэлгэрэнгүй хүснэгт'),
      h('table', {},
        h('thead', {}, h('tr', {}, thh('Аюулын төрөл'), thh('Аюул'), thh('Өртөнгө'), thh('Эмзэг байдал'), thh('Чадавх'), thh('Эрсдэл'), thh('Түвшин'), thh('Эрэмбэ'))),
        h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.name), h('td', {}, fmt(r.hazard)), h('td', {}, fmt(r.exposure)),
          h('td', {}, fmt(r.vulnerability)), h('td', {}, fmt(r.capacity)), h('td', {}, h('b', {}, fmt(r.risk))), h('td', {}, badge(lvl(r.risk))), h('td', {}, r.rank)))),
        h('tfoot', {}, h('tr', {}, h('td', {}, 'Дундаж (индекс)'), h('td', {}, fmt(idx.hazard)), h('td', {}, fmt(idx.exposure)),
          h('td', {}, fmt(idx.vulnerability)), h('td', {}, fmt(idx.capacity)), h('td', {}, fmt(idx.risk)), h('td', {}, badge(total)), h('td', {}, ''))))));

    return out;
  }

  function thresholdEditor() {
    const ti = (i) => h('input', { type: 'number', step: '0.1', value: thr()[i], 'aria-label': i ? 'Дунд/Их босго' : 'Бага/Дунд босго', onchange: (e) => {
      const t = thr().slice(); t[i] = +e.target.value;
      if (t[0] >= t[1]) { alert('Бага/Дунд босго нь Дунд/Их босгоос бага байх ёстой.'); renderView(); return; }
      state.thresholds = t; save(); renderView(); } });
    const rg = C.riskRange();
    return h('div', { class: 'panel' }, h('h2', {}, 'Эрсдэлийн түвшний босго'),
      h('p', { class: 'muted' }, `Excel файлд түвшний босго өгөөгүй. Онолын боломжит хүрээг (${rg.min.toFixed(2)} … ${rg.max.toFixed(2)}) гурав тэнцүү хувааж анхдагч босго болгосон.`),
      h('div', { class: 'thr' }, h('label', {}, 'Бага → Дунд хил ', ti(0)), h('label', {}, 'Дунд → Их хил ', ti(1)),
        h('button', { onclick: () => { delete state.thresholds; save(); renderView(); } }, 'Анхдагч болгох')));
  }

  // ---------- үнэлгээний хуудас ----------
  function sheetView(sid) {
    const S = C.SHEETS[sid];
    const out = [];
    out.push(h('h2', {}, `${S.title} (${S.appendix})`));
    out.push(h('p', { class: 'muted' }, 'Үзүүлэлт бүрийг аюул бүрээр 1–3 зэрэглэлээр үнэлнэ. Оноо = жин × зэрэглэл. ' + (S.note || '')));
    const capacity = sid === 'capacity' ? ' capacity-ratings' : '';
    out.push(h('div', { class: 'legend' + capacity },
      [3, 2, 1].map((n) => h('span', {}, h('i', { style: `background:var(--c${n})` }), `${n} — ${S.scaleNames[n]}`))));
    const ws = C.weightSum(sid);
    if (ws !== 33) out.push(h('div', { class: 'warn' }, `Анхаар: энэ хуудасны жингийн нийлбэр ${ws} (Excel-ийн «Нийт» нүдэнд 33 гэж бичигдсэн). Тооцоонд бодит жингүүдийг ашиглана.`));

    const thead = h('thead', {}, h('tr', {}, h('th', {}, 'Үзүүлэлт'), h('th', { class: 'w' }, 'Жин'),
      C.HAZARDS.map((hz) => h('th', { class: 'hz' }, hz.name))));
    const tbody = h('tbody');
    let lastGroup = null;
    for (const ind of S.indicators) {
      if (ind.group !== lastGroup) {
        tbody.append(h('tr', { class: 'grp' }, h('td', { colspan: C.HAZARDS.length + 2 }, ind.group)));
        lastGroup = ind.group;
      }
      const crit = sid === 'capacity' ? null : h('details', { class: 'crit' }, h('summary', {}, 'Шалгуур'),
        h('ul', {}, [3, 2, 1].map((n) => h('li', {}, `${n} (${S.scaleNames[n]}): ${ind.levels[n]}`))));
      tbody.append(h('tr', {},
        h('td', { class: 'name' }, ind.name, ind.unit ? h('div', { class: 'u' }, ind.unit) : null, crit),
        h('td', { class: 'w' }, ind.weight),
        C.HAZARDS.map((hz) => {
          const cur = C.getRating(state.inputs, sid, ind.id, hz.id);
          const sel = h('select', { 'aria-label': `${ind.name} — ${hz.name}`, class: cur ? 's' + cur : '', onchange: (e) => setRating(sid, ind.id, hz.id, +e.target.value, e.target) },
            h('option', { value: 0 }, '—'),
            [3, 2, 1].map((n) => h('option', { value: n, selected: cur === n }, `${n} ${S.scaleNames[n]}`)));
          return h('td', { class: 'pick' }, sel);
        })));
    }
    const tfoot = h('tfoot', {}, h('tr', {}, h('td', {}, 'Нийт оноо'), h('td', { class: 'w' }, ws),
      C.HAZARDS.map((hz) => h('td', { 'data-total': hz.id }, ''))));
    const table = h('table', { class: 'grid' + capacity }, thead, tbody, tfoot);
    out.push(h('div', { class: 'panel' }, table));
    out.push(h('div', { class: 'cards', id: 'sheet-index' }));
    queueMicrotask(() => refreshSheetTotals(sid));
    return out;
  }

  function setRating(sid, iid, hid, val, selEl) {
    state.inputs[sid] = state.inputs[sid] || {};
    const row = (state.inputs[sid][iid] = state.inputs[sid][iid] || {});
    if (val) row[hid] = val; else delete row[hid];
    selEl.className = val ? 's' + val : '';
    save();
    refreshSheetTotals(sid);
    renderTabs();
  }

  function refreshSheetTotals(sid) {
    const S = C.SHEETS[sid];
    const totals = C.HAZARDS.map((hz) => C.sheetTotal(state.inputs, sid, hz.id));
    document.querySelectorAll('[data-total]').forEach((td) => {
      const i = C.HAZARDS.findIndex((x) => x.id === td.dataset.total);
      td.textContent = totals[i];
    });
    const idx = totals.reduce((s, x) => s + x, 0) / totals.length;
    const box = $('#sheet-index');
    if (box) box.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'k' }, S.indexLabel + ' (9 аюулын дундаж)'), h('div', { class: 'v' }, fmt(idx))));
  }

  // ---------- арга зүй ----------
  function methodView() {
    const rows = C.SHEET_ORDER.map((id) => C.SHEETS[id]);
    return [h('div', { class: 'prose' },
      h('h2', {}, 'Арга зүй'),
      h('p', {}, 'Программ нь «Гамшгийн эрсдэлийн ерөнхий судалгаа» Excel файлын (Хавсралт А, Б, В, Г болон «Эрсдэл» хуудас) тооцоог яг дагана.'),
      h('ol', {},
        h('li', {}, 'Үзүүлэлт бүрийг аюул бүрээр 1, 2, 3 зэрэглэлээр үнэлнэ.'),
        h('li', {}, 'Нэг аюулын оноо = Σ (үзүүлэлтийн жин × зэрэглэл). Дөрвөн үнэлгээ тус бүрээр тооцно.'),
        h('li', {}, 'Индекс = 9 аюулын оноонуудын арифметик дундаж.'),
        h('li', {}, 'Аюул тус бүрийн эрсдэл = (Аюул + Өртөнгө + Эмзэг байдал) × 0.33 − Чадавх × 0.33.'),
        h('li', {}, 'Эрсдэлийн индекс = индексүүдээс нь мөн ижил томьёогоор тооцно.')),
      h('p', {}, 'Бөглөөгүй нүд 0 гэж тооцогдоно (Excel дээр хоосон нүд 0 болдогтой адил).'),
      h('h2', {}, 'Үнэлгээнүүд'),
      h('ul', {}, rows.map((s) => h('li', {}, `${s.appendix} — ${s.title}: ${s.indicators.length} үзүүлэлт, жингийн нийлбэр ${C.weightSum(s.id)}.`))),
      h('p', { class: 'muted' }, 'Тэмдэглэл: Excel-ийн «Эмзэг байдлын үнэлгээ» хуудасны «Нийт» нүдэнд жин 33 гэж бичигдсэн боловч үзүүлэлтүүдийн жингийн нийлбэр 30. Энэ нь тооцоонд нөлөөлөхгүй (тооцоо бодит жингээр явна).'))];
  }

  // ---------- экспорт / импорт ----------
  function download(name, text, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  const stamp = () => (state.area || 'erdsel').replace(/[^\p{L}\p{N}_-]+/gu, '_') + '_' + (state.year || new Date().getFullYear());

  function wire(updateLocation) {
    function updateFields() {
      $('#year').value = state.year || '';
      updateLocation();
    }
    updateFields();
    $('#year').addEventListener('input', (e) => {
      state.year = e.target.value;
      save();
    });
    $('#year').addEventListener('change', () => { if (tab === 'summary') renderView(); });
    $('#btn-export').onclick = () => download(stamp() + '.json', JSON.stringify(state, null, 2), 'application/json');
    $('#btn-import').onclick = () => $('#file').click();
    $('#file').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const s = JSON.parse(await f.text());
        if (!s?.inputs || typeof s.inputs !== 'object' || Array.isArray(s.inputs)) throw new Error('bad');
        state = { area: s.area || '', year: s.year || '', thresholds: Array.isArray(s.thresholds) && s.thresholds.length === 2 ? s.thresholds : undefined, inputs: Object.assign(C.emptyInputs(), s.inputs) };
        if (typeof s.soumId === 'string' && /^\d{5}$/.test(s.soumId)) state.soumId = s.soumId;
        save(); updateFields(); renderTabs(); renderView();
      } catch (err) { alert('Файлыг уншиж чадсангүй. Энэ программаас хадгалсан JSON файл эсэхийг шалгана уу.'); }
      e.target.value = '';
    };
    $('#btn-csv').onclick = () => {
      const { rows, idx } = C.compute(state.inputs);
      const lvl = (value) => C.riskLevel(value, thr());
      const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
      const lines = [['Аюул', 'Аюул', 'Өртөнгө', 'Эмзэг байдал', 'Чадавх', 'Эрсдэл', 'Түвшин', 'Эрэмбэ'].map(q).join(',')]
        .concat(rows.map((r) => [q(r.name), r.hazard, r.exposure, r.vulnerability, r.capacity, +r.risk.toFixed(4), q(LEVEL[lvl(r.risk)]), r.rank].join(',')))
        .concat([[q('Индекс'), +idx.hazard.toFixed(4), +idx.exposure.toFixed(4), +idx.vulnerability.toFixed(4), +idx.capacity.toFixed(4), +idx.risk.toFixed(4), q(LEVEL[lvl(idx.risk)]), ''].join(',')]);
      download(stamp() + '_dun.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    };
    $('#btn-print').onclick = () => { tab = 'summary'; renderTabs(); renderView(); window.print(); };
  }

  load();
  const library = window.AssessmentLibrary.init({
    getDraft: () => state,
    setDraftLocation: (id, area) => {
      state.area = area;
      if (id) state.soumId = id;
      else delete state.soumId;
      save();
      if (tab === 'summary') renderView();
    },
    showDashboard: () => showPage('dashboard'),
    h, download, reportView,
  });
  wire(library.updateLocation);
  $('#show-dashboard').onclick = () => showPage('dashboard');
  $('#show-survey').onclick = () => { showPage('survey'); library.prepareSurvey(); };
  $('#show-method').onclick = () => showPage('method');
  $('#method-page').replaceChildren(...methodView());
})();
