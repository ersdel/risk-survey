/* Гамшгийн эрсдэлийн ерөнхий үнэлгээ — интерфейс */
(function () {
  'use strict';
  const C = window.RiskCore;
  const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('mn-MN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
  function showPage(page, section = page) {
    for (const name of ['dashboard', 'survey', 'method', 'assistant']) $(`#${name}-page`).hidden = name !== page;
    for (const name of ['dashboard', 'data', 'survey', 'method', 'assistant']) {
      const button = $(`#show-${name}`);
      if (name === section) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const target = {
      dashboard: '#dashboard-title', data: '#open-data-title',
      survey: '#survey-title', method: '#method-title', assistant: '#assistant-title',
    }[section];
    $(target).focus({ preventScroll: true });
    if (section === 'data') $(target).scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }

  const LEVEL = { high: 'Их', mid: 'Дунд', low: 'Бага' };
  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, ...kids) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }
  const icon = (name) => svg('svg', { class: 'icon', 'aria-hidden': 'true' }, svg('use', { href: '#icon-' + name }));
  const tableRegion = (label, table) => h('div', { class: 'table-scroll', role: 'region', 'aria-label': label, tabindex: '0' }, table);
  const badge = (level) => h('span', { class: 'badge ' + level }, LEVEL[level] + ' эрсдэл');

  function radar(rows, th, lvl, position) {
    const radius = 120, cx = 250, cy = 174;
    const pt = (i, fraction) => {
      const angle = (-90 + i * 360 / rows.length) * Math.PI / 180;
      return [cx + radius * fraction * Math.cos(angle), cy + radius * fraction * Math.sin(angle)];
    };
    const polygon = (getFraction, cls) => svg('polygon', {
      points: rows.map((r, i) => pt(i, getFraction(r)).join(',')).join(' '), class: cls,
    });
    const g = svg('svg', { viewBox: '0 0 500 342', class: 'radar', role: 'img', 'aria-label': 'Аюул бүрийн эрсдэлийн радар график' });
    g.append(polygon(() => 1, 'ring'), polygon(() => position(th[1]), 'ring threshold'),
      polygon(() => position(th[0]), 'ring threshold'));
    rows.forEach((_, i) => {
      const [x, y] = pt(i, 1);
      g.append(svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'axis' }));
    });
    g.append(polygon((r) => position(r.risk), 'shape'));
    rows.forEach((r, i) => {
      const [x, y] = pt(i, position(r.risk));
      g.append(svg('circle', { cx: x, cy: y, r: 5.5, class: 'dot ' + lvl(r.risk) }, svg('title', {}, `${r.name}: ${fmt(r.risk)} (${LEVEL[lvl(r.risk)]})`)));
      const [lx, ly] = pt(i, 1.13);
      const anchor = lx < cx - 8 ? 'end' : lx > cx + 8 ? 'start' : 'middle';
      const lines = r.name.match(/.{1,12}(?:\s|$)|\S+/g).map((line) => line.trim());
      g.append(svg('text', { x: lx, y: ly + 4 - (lines.length - 1) * 8, 'text-anchor': anchor, class: 'lbl' },
        lines.map((line, index) => svg('tspan', { x: lx, dy: index ? 18 : 0 }, line))));
    });
    return g;
  }

  const COMPONENTS = [
    { key: 'hazard', label: 'Аюул', sid: 'hazard' }, { key: 'exposure', label: 'Өртөнгө', sid: 'exposure' },
    { key: 'vulnerability', label: 'Эмзэг байдал', sid: 'vulnerability' }, { key: 'capacity', label: 'Чадавх', sid: 'capacity', note: 'эрсдэлийг бууруулна' },
  ];

  function thresholdBands(th) {
    return [
      { level: 'low', range: `< ${th[0]}` },
      { level: 'mid', range: `${th[0]} ≤ оноо < ${th[1]}` },
      { level: 'high', range: `≥ ${th[1]}` },
    ];
  }

  function reportView({ rows, idx }, { title, note, thresholds: th = C.defaultThresholds(), actions, example }) {
    const lvl = (value) => C.riskLevel(value, th);
    const out = [h('header', { class: 'report-heading' + (example ? ' example-heading' : '') },
      h('div', {}, h('h2', { tabindex: '-1' }, title), h('p', { class: 'muted' }, note)), actions)];

    // Нэгдсэн индекс
    const total = lvl(idx.risk);
    const counts = { high: 0, mid: 0, low: 0 }; rows.forEach((r) => counts[lvl(r.risk)]++);
    const card = (label, value, level) => h('div', { class: 'card' + (level ? ' risk ' + level : '') },
      h('dt', { class: 'k' }, label), h('dd', { class: 'v' }, fmt(value)), level ? h('dd', {}, badge(level)) : null);
    out.push(h('dl', { class: 'cards report-cards' },
      card('Нэгдсэн эрсдэлийн индекс', idx.risk, total), card('Аюулын индекс', idx.hazard),
      card('Өртөнгийн индекс', idx.exposure), card('Эмзэг байдлын индекс', idx.vulnerability), card('Чадавхын индекс', idx.capacity)));

    // Эрэмбэ, радарын график
    const sorted = [...rows].sort((a, b) => a.rank - b.rank);
    const floor = Math.min(0, Math.floor(Math.min(...rows.map((r) => r.risk), th[0]) / 10) * 10);
    const ceiling = Math.max(90, Math.ceil(Math.max(...rows.map((r) => r.risk), th[1]) / 10) * 10);
    const position = (value) => (value - floor) / (ceiling - floor);
    const percent = (value) => position(value) * 100;
    const legend = thresholdBands(th);
    const heading = (name) => h('h3', {}, name);
    const bars = sorted.map((r) => {
      const level = lvl(r.risk);
      const left = percent(Math.min(0, r.risk));
      const width = percent(Math.max(0, r.risk)) - left;
      return h('div', { class: 'bar' },
        h('div', { class: 'nm' }, h('span', { class: 'rank' }, r.rank), r.name),
        h('div', { class: 'track', 'aria-hidden': 'true' },
          h('div', { class: 'fill ' + level, style: `left:${left}%;width:${width}%` }),
          h('i', { class: 'tick', style: `left:${percent(th[0])}%` }),
          h('i', { class: 'tick', style: `left:${percent(th[1])}%` }),
          floor < 0 ? h('i', { class: 'tick zero', style: `left:${percent(0)}%` }) : null),
        h('div', { class: 'n' }, h('strong', {}, fmt(r.risk)), h('small', {}, LEVEL[level])));
    });
    out.push(h('div', { class: 'two' },
      h('section', { class: 'panel ranking' }, heading('Аюулын эрэмбэ'),
        h('div', { class: 'bars' }, bars)),
      h('section', { class: 'panel radar-panel' }, heading('Радар график'), radar(rows, th, lvl, position),
        h('p', { class: 'muted' }, 'Тасархай шугам нь эрсдэлийн түвшний босгыг заана.'),
        h('ul', { class: 'risk-legend', 'aria-label': 'Аюулын тоо (түвшнээр)' },
          legend.map(({ level, range }) => h('li', {},
            h('span', { class: 'sw ' + level, 'aria-hidden': 'true' }),
            h('span', {}, LEVEL[level] + ' эрсдэл', h('small', {}, range)),
            h('strong', {}, counts[level] + ' аюул')))))));

    // Аюул тус бүрийн карт
    out.push(h('h3', { class: 'section-title' }, 'Аюул тус бүрийн эрсдэл'));
    out.push(h('div', { class: 'hz-grid' }, rows.map((r) => {
      const l = lvl(r.risk);
      return h('div', { class: 'hz ' + l },
        h('div', { class: 'hz-top' }, h('h4', {}, r.name), badge(l)),
        h('div', { class: 'hz-v' }, fmt(r.risk), h('small', {}, `Эрэмбэ ${r.rank}`)),
        COMPONENTS.map((c) => {
          const max = C.weightSum(c.sid) * 3;
          return h('div', { class: 'mini' + (c.key === 'capacity' ? ' cap' : '') },
            h('span', { class: 'ml', title: c.note }, c.label), h('span', { class: 'mt', 'aria-hidden': 'true' }, h('span', { class: 'mf', style: `width:${r[c.key] / max * 100}%` })),
            h('span', { class: 'mn' }, Number.isInteger(r[c.key]) ? r[c.key] : fmt(r[c.key])));
        }));
    })));

    // Хүснэгт
    const thh = (t) => h('th', { scope: 'col' }, t);
    out.push(h('section', { class: 'panel report-table' }, heading('Дэлгэрэнгүй хүснэгт'),
      h('p', { class: 'scroll-hint muted' }, 'Бүх баганыг харахын тулд хүснэгтийг хажуу тийш гүйлгэнэ үү.'),
      tableRegion('Аюул тус бүрийн дэлгэрэнгүй үр дүн',
      h('table', {},
        h('thead', {}, h('tr', {}, thh('Аюулын төрөл'), thh('Аюул'), thh('Өртөнгө'), thh('Эмзэг байдал'), thh('Чадавх'), thh('Эрсдэл'), thh('Түвшин'), thh('Эрэмбэ'))),
        h('tbody', {}, rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.name), h('td', {}, fmt(r.hazard)), h('td', {}, fmt(r.exposure)),
          h('td', {}, fmt(r.vulnerability)), h('td', {}, fmt(r.capacity)), h('td', {}, h('b', {}, fmt(r.risk))), h('td', {}, badge(lvl(r.risk))), h('td', {}, r.rank)))),
        h('tfoot', {}, h('tr', {}, h('td', {}, 'Дундаж (индекс)'), h('td', {}, fmt(idx.hazard)), h('td', {}, fmt(idx.exposure)),
          h('td', {}, fmt(idx.vulnerability)), h('td', {}, fmt(idx.capacity)), h('td', {}, fmt(idx.risk)), h('td', {}, badge(total)), h('td', {}, '')))))));

    return out;
  }

  function methodView() {
    const rows = C.SHEET_ORDER.map((id) => C.SHEETS[id]);
    return [h('header', { class: 'page-intro' }, h('div', {},
      h('h1', { id: 'method-title', tabindex: '-1' }, 'Арга зүй'),
      h('p', { class: 'muted' }, 'Индикаторын аргачлалаар аюул тус бүрийн эрсдэлийг оноогоор илэрхийлж, есөн аюулын дунджаар нэгдсэн индексийг гаргана.'))),
      h('section', { class: 'panel prose' },
      h('h2', {}, 'Эрсдэлийн индексийг тооцох'),
      h('p', { class: 'formula' }, 'Эрсдэл = (Аюул + Өртөнгө + Эмзэг байдал) × 0.33 − Чадавх × 0.33'),
      h('ol', {},
        h('li', {}, 'Аюул бүрээр үзүүлэлт тус бүрийг шалгуурын дагуу 1, 2 эсвэл 3 гэж үнэлнэ. Жишээлбэл, аюулын давтамжийн жин 10 тул 2 гэсэн зэрэглэл авбал 10 × 2 = 20 оноо нэмэгдэнэ.'),
        h('li', {}, 'Үзүүлэлт бүрийн жинг зэрэглэлээр нь үржүүлж, гарсан оноог бүрэлдэхүүн тус бүрээр нэмж бодно. Ингэснээр аюул, өртөнгө, эмзэг байдал, чадавх гэсэн дөрвөн оноо гарна.'),
        h('li', {}, 'Аюул, өртөнгө, эмзэг байдлын оноо өсөхөд эрсдэл нэмэгдэнэ. Харин гамшгийг даван туулах чадавх өндөр байх тусам эрсдэл буурах тул чадавхын оноог хасна. Зөрүүг 0.33-аар үржүүлнэ.'),
        h('li', {}, 'Нэгдсэн индексийг гаргахдаа есөн аюулын эрсдэлийн оноог нэмж, 9-д хуваана. Индекс нь гамшиг тохиолдох магадлалыг хувиар илэрхийлдэггүй.')),
      h('h3', {}, 'Тооцооны жишээ'),
      h('p', {}, 'Үерийн бүх үзүүлэлтийг 2 гэж үнэлсэн гэж үзье. Жингийн нийлбэрээр аюул 66, өртөнгө 66, эмзэг байдал 60, чадавх 66 оноо авна.'),
      h('p', { class: 'formula' }, '(66 + 66 + 60 − 66) × 0.33 = 41.58'),
      h('p', {}, 'Үерийн эрсдэл 41.58 оноотой тул анхдагч босгоор дунд түвшинд орно. Бүх үзүүлэлтийг үнэлсэн үеийн боломжит онооны хүрээг гурав тэнцүү хувааж, заагийг аравны нарийвчлалтай тоймлон босгыг тогтоодог.'),
      h('ul', {}, thresholdBands(C.defaultThresholds()).map(({ level, range }) =>
        h('li', {}, LEVEL[level] + ' эрсдэл · ' + range))),
      h('p', {}, 'Тухайн үнэлгээнд өөр босго хадгалсан бол түүнийг хэрэглэнэ. Босго өөрчлөгдөхөд түвшин өөрчлөгдөж болох ч индексийн утга хэвээр үлдэнэ.'),
      h('p', { class: 'muted' }, 'Бөглөөгүй нүдийг 0 гэж тооцно. Чадавхын хариулт дутвал эрсдэл өндөр, бусад бүрэлдэхүүний хариулт дутвал бага гарч болно. Огт үнэлээгүй аюулыг «Мэдээлэлгүй» гэж харуулдаг ч нэгдсэн индексийг бодохдоо 9-д хуваасан хэвээр байна.')),
      h('section', { class: 'panel prose' }, h('h2', {}, 'Нийтлэгдсэн дүнг унших'),
        h('p', {}, 'Сонгосон нутаг дэвсгэр, судалгааны онд тохирох үнэлгээ бүр дундажид ижил жинтэй орно. Нэг газрын давтан үнэлгээ бүрийг тусад нь тооцно. «Бүх он» сонголтод он тэмдэглээгүй үнэлгээ мөн багтана.'),
        h('p', {}, '«Зөвхөн сүүлийн үнэлгээ» горимд сонгосон хүрээнд хамгийн сүүлд нийтэлсэн нэг үнэлгээг харуулна. Энэ нь судалгааны хамгийн сүүлийн оныг сонгосон гэсэн үг биш.'),
        h('p', {}, 'Хариултгүй аюулыг «Мэдээлэлгүй» гэж тэмдэглэнэ. 0 нь бодож гаргасан индекс байж болно. Эрсдэлийн түвшнийг тоймлоогүй утгаар тогтооно.'),
        h('p', {}, 'Эдгээр индекс нь нийтлэгдсэн үнэлгээнд үндэслэнэ. Сайт нь шууд сэрэмжлүүлэг, гамшгийн таамаг гаргахгүй.')),
      h('section', { class: 'panel prose' }, h('h2', {}, 'Үнэлгээний бүрэлдэхүүн'),
        h('ul', { class: 'method-sheets' }, rows.map((s) => h('li', {},
          h('small', {}, s.appendix), h('h3', {}, s.title),
          h('p', {}, `${s.indicators.length} үзүүлэлт · Нийт жин ${C.weightSum(s.id)}`))))),
      h('section', { class: 'panel prose' }, h('h2', {}, 'Жишээ үнэлгээ'),
        h('details', { id: 'method-example' }, h('summary', {}, 'Жишээг үзэх'),
          h('div', { id: 'example-results' })))];
  }

  // ---------- экспорт / импорт ----------
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const themeToggle = $('#theme-toggle');
  function setTheme(dark) {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeToggle.setAttribute('aria-pressed', String(dark));
  }
  try { setTheme(localStorage.getItem('risk-survey-theme') === 'dark'); } catch {}
  themeToggle.onclick = () => {
    const dark = themeToggle.getAttribute('aria-pressed') !== 'true';
    setTheme(dark);
    try { localStorage.setItem('risk-survey-theme', dark ? 'dark' : 'light'); } catch {}
  };
  $('#method-page').replaceChildren(...methodView());
  const publicReport = window.PublicDashboard.create({ h, fmt, icon, badge, tableRegion, download, levelNames: LEVEL });
  const survey = window.SurveyEditor.init({ h, fmt, icon, tableRegion, download, reportView, levelNames: LEVEL });
  const library = window.AssessmentLibrary.init({
    ...survey,
    showDashboard: () => showPage('dashboard'),
    showSurvey: () => showPage('survey'),
    onSurveyAccessLost: () => { if (!$('#survey-page').hidden) showPage('dashboard'); },
    h, icon, tableRegion, download, reportView,
    publicReport,
  });
  survey.wire(library.updateLocation);
  $('#home-link').onclick = $('#show-dashboard').onclick = () => showPage('dashboard');
  $('#show-data').onclick = () => { library.openArchive(); showPage('dashboard', 'data'); };
  $('#show-survey').onclick = () => library.requestSurvey();
  $('#data-method').onclick = $('#show-method').onclick = () => showPage('method');
  $('#show-assistant').onclick = () => showPage('assistant');
  const assessmentId = new URLSearchParams(location.search).get('assessment');
  if (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(assessmentId || '')) library.openPublished(assessmentId);
})();
