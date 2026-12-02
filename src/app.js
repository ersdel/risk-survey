/* Гамшгийн эрсдэлийн судалгаа — интерфейс */
(function () {
  'use strict';
  const C = window.RiskCore;
  const KEY = 'risk-survey-v1';
  const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('mn-MN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  let state = { area: '', year: '', inputs: C.emptyInputs() };
  let tab = 'summary';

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
  const TABS = [{ id: 'summary', label: 'Нэгтгэл' }]
    .concat(C.SHEET_ORDER.map((id) => ({ id, label: C.SHEETS[id].short })))
    .concat([{ id: 'method', label: 'Арга зүй' }]);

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
    if (tab === 'summary') v.replaceChildren(...summaryView());
    else if (tab === 'method') v.replaceChildren(...methodView());
    else v.replaceChildren(...sheetView(tab));
  }

  // ---------- нэгтгэл ----------
  function summaryView() {
    const { rows, idx } = C.compute(state.inputs);
    const p = C.progress(state.inputs);
    const out = [];
    out.push(h('h2', {}, 'Эрсдэлийн нэгтгэл' + (state.area ? ' — ' + state.area : '') + (state.year ? ' (' + state.year + ')' : '')));
    out.push(h('p', { class: 'muted' }, `Бөглөсөн: ${p.filled} / ${p.total} нүд (${Math.round(100 * p.filled / p.total)}%). Бөглөөгүй нүд 0 гэж тооцогдоно.`));
    const card = (k, v, cls) => h('div', { class: 'card ' + (cls || '') }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, fmt(v)));
    out.push(h('div', { class: 'cards' },
      card('Аюулын индекс', idx.hazard), card('Өртөнгийн индекс', idx.exposure),
      card('Эмзэг байдлын индекс', idx.vulnerability), card('Чадавхын индекс', idx.capacity),
      card('Эрсдэлийн индекс', idx.risk, 'risk')));

    const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.risk)));
    const sorted = [...rows].sort((a, b) => a.rank - b.rank);
    out.push(h('div', { class: 'panel' }, h('h2', {}, 'Аюул тус бүрийн эрсдэл'),
      h('div', { class: 'bars' }, sorted.map((r) => h('div', { class: 'bar' },
        h('div', { class: 'nm' }, h('span', {}, '#' + r.rank), r.name),
        h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${Math.max(0, r.risk) / max * 100}%` })),
        h('div', { class: 'n' }, fmt(r.risk)))))));

    const th = (t) => h('th', {}, t);
    out.push(h('div', { class: 'panel' }, h('h2', {}, 'Дэлгэрэнгүй хүснэгт'),
      h('table', {},
        h('thead', {}, h('tr', {}, th('Аюулын төрөл'), th('Аюул'), th('Өртөнгө'), th('Эмзэг байдал'), th('Чадавх'), th('Эрсдэл'), th('Эрэмбэ'))),
        h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.name), h('td', {}, fmt(r.hazard)), h('td', {}, fmt(r.exposure)),
          h('td', {}, fmt(r.vulnerability)), h('td', {}, fmt(r.capacity)), h('td', {}, h('b', {}, fmt(r.risk))), h('td', {}, r.rank)))),
        h('tfoot', {}, h('tr', {}, h('td', {}, 'Дундаж (индекс)'), h('td', {}, fmt(idx.hazard)), h('td', {}, fmt(idx.exposure)),
          h('td', {}, fmt(idx.vulnerability)), h('td', {}, fmt(idx.capacity)), h('td', {}, fmt(idx.risk)), h('td', {}, ''))))));
    return out;
  }

  // ---------- үнэлгээний хуудас ----------
  function sheetView(sid) {
    const S = C.SHEETS[sid];
    const out = [];
    out.push(h('h2', {}, `${S.title} (${S.appendix})`));
    out.push(h('p', { class: 'muted' }, 'Үзүүлэлт бүрийг аюул бүрээр 1–3 зэрэглэлээр үнэлнэ. Оноо = жин × зэрэглэл. ' + (S.note || '')));
    out.push(h('div', { class: 'legend' },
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
    const table = h('table', { class: 'grid' }, thead, tbody, tfoot);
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

  function wire() {
    $('#area').value = state.area || ''; $('#year').value = state.year || '';
    $('#area').addEventListener('input', (e) => { state.area = e.target.value; save(); });
    $('#year').addEventListener('input', (e) => { state.year = e.target.value; save(); });
    $('#btn-export').onclick = () => download(stamp() + '.json', JSON.stringify(state, null, 2), 'application/json');
    $('#btn-import').onclick = () => $('#file').click();
    $('#file').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const s = JSON.parse(await f.text());
        if (!s || typeof s.inputs !== 'object') throw new Error('bad');
        state = { area: s.area || '', year: s.year || '', inputs: Object.assign(C.emptyInputs(), s.inputs) };
        save(); $('#area').value = state.area; $('#year').value = state.year; renderTabs(); renderView();
      } catch (err) { alert('Файлыг уншиж чадсангүй. Энэ программаас хадгалсан JSON файл эсэхийг шалгана уу.'); }
      e.target.value = '';
    };
    $('#btn-csv').onclick = () => {
      const { rows, idx } = C.compute(state.inputs);
      const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
      const lines = [['Аюул', 'Аюул', 'Өртөнгө', 'Эмзэг байдал', 'Чадавх', 'Эрсдэл', 'Эрэмбэ'].map(q).join(',')]
        .concat(rows.map((r) => [q(r.name), r.hazard, r.exposure, r.vulnerability, r.capacity, +r.risk.toFixed(4), r.rank].join(',')))
        .concat([[q('Индекс'), +idx.hazard.toFixed(4), +idx.exposure.toFixed(4), +idx.vulnerability.toFixed(4), +idx.capacity.toFixed(4), +idx.risk.toFixed(4), ''].join(',')]);
      download(stamp() + '_dun.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    };
    $('#btn-print').onclick = () => { tab = 'summary'; renderTabs(); renderView(); window.print(); };
    $('#btn-demo').onclick = () => {
      if (!confirm('Жишээ өгөгдөл одоогийн бөглөлтийг дарж бичнэ. Үргэлжлүүлэх үү?')) return;
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      state.inputs = C.emptyInputs();
      for (const sid of C.SHEET_ORDER) for (const ind of C.SHEETS[sid].indicators) {
        state.inputs[sid][ind.id] = {};
        for (const hz of C.HAZARDS) state.inputs[sid][ind.id][hz.id] = 1 + Math.floor(rnd() * 3);
      }
      save(); renderTabs(); renderView();
    };
    $('#btn-reset').onclick = () => {
      if (!confirm('Бүх бөглөлтийг устгах уу? Үүнийг буцаах боломжгүй.')) return;
      state = { area: '', year: '', inputs: C.emptyInputs() };
      save(); $('#area').value = ''; $('#year').value = ''; renderTabs(); renderView();
    };
  }

  load(); wire(); renderTabs(); renderView();
})();
