/* Public assessment report. Drafts and the methodology example retain their existing report. */
(function () {
  'use strict';
  const C = window.RiskCore;
  const M = window.DashboardMetrics;
  const P = window.PublicData;
  const LEVELS = ['low', 'mid', 'high'];
  const HAZARD_ICON = {
    wildfire: 'flame', objfire: 'building', epizootic: 'livestock', storm: 'wind', dzud: 'snow',
    drought: 'sun', flood: 'flood', water: 'water', quake: 'quake',
  };
  const integer = (value) => value.toLocaleString('mn-MN');

  function create({ h, fmt, icon, badge, tableRegion, download, levelNames }) {
    const missing = 'Мэдээлэл байхгүй';
    const threshold = (value) => String(value);
    const pct = (fraction) => fraction * 100 + '%';
    const scale = (value, min, max) => pct(M.rangePosition(value, min, max));
    const boundaries = (th) => [
      'Индекс < ' + threshold(th[0]),
      threshold(th[0]) + ' ≤ индекс < ' + threshold(th[1]),
      'Индекс ≥ ' + threshold(th[1]),
    ];

    function riskScale(score, th) {
      const { min, max } = C.riskRange();
      const position = (value) => M.rangePosition(value, min, max);
      const stops = [0, position(th[0]), position(th[1]), 1];
      const outside = score < min ? 'lower' : score > max ? 'upper' : '';
      return h('div', { class: 'risk-scale' },
        h('h3', {}, 'Эрсдэлийн түвшний хуваарь'),
        h('div', { class: 'scale-track', 'aria-hidden': 'true' },
          LEVELS.map((level, i) => h('span', {
            class: 'scale-interval ' + level, style: 'width:' + pct(stops[i + 1] - stops[i]),
          })),
          h('span', { class: 'scale-marker ' + outside, style: 'left:' + pct(position(score)) })),
        h('div', { class: 'scale-range muted' }, h('span', {}, fmt(min)), h('span', {}, fmt(max))),
        h('ul', { class: 'scale-legend' }, boundaries(th).map((range, i) =>
          h('li', {}, badge(LEVELS[i]), h('small', {}, range)))),
        outside ? h('p', { class: 'muted' }, 'Тооцоолсон индекс нь бүх нүдийг бөглөсөн үеийн онолын хүрээнээс '
          + (outside === 'lower' ? 'доогуур' : 'дээгүүр') + ' байна. Тэмдэглэгээ нь хүрээний захыг зааж байна.') : null);
    }

    function summary(idx, metrics, options, th) {
      const { title, note, count, areaCount, single, idPrefix = 'public' } = options;
      const hasScore = metrics.ranked.length > 0;
      const highest = metrics.highest;
      return [
        h('section', { class: 'panel risk-summary', 'aria-labelledby': idPrefix + '-risk-title' },
          h('div', { class: 'main-score' },
            h('h2', { id: idPrefix + '-risk-title', tabindex: '-1' }, title),
            h('p', { class: 'muted' }, note),
            h('p', { class: 'main-score-label' }, single ? 'Нэгдсэн эрсдэлийн индекс' : 'Нэгдсэн эрсдэлийн дундаж индекс'),
            hasScore ? h('div', { class: 'main-score-value', title: String(idx.risk) }, fmt(idx.risk)) : h('p', { class: 'missing-value' }, missing),
            hasScore ? badge(C.riskLevel(idx.risk, th)) : null,
            h('small', { class: 'muted' }, 'Арга зүйн дагуу тооцсон индекс (оноо).')),
          hasScore ? riskScale(idx.risk, th) : null),
        h('dl', { class: 'dashboard-kpis' },
          h('div', { class: 'card' }, h('dt', { class: 'k' }, 'Нийтлэгдсэн үнэлгээний тоо'), h('dd', { class: 'v' }, integer(count))),
          h('div', { class: 'card' }, h('dt', { class: 'k' }, 'Танигдсан нутаг дэвсгэр'),
            areaCount ? h('dd', { class: 'v' }, integer(areaCount)) : h('dd', { class: 'missing-value' }, 'Тодорхойгүй'),
            h('dd', { class: 'kpi-note muted' }, 'Сум, дүүрэг болон зөвхөн аймаг, нийслэлээр танигдсан нутаг дэвсгэр.')),
          h('div', { class: 'card' }, h('dt', { class: 'k' }, 'Хамгийн өндөр индекстэй аюул'),
            highest.length ? h('dd', { class: 'v' }, fmt(highest[0].risk)) : null,
            h('dd', { class: highest.length ? 'kpi-hazard' : 'missing-value' },
              highest.length > 1 ? highest.length + ' аюул ижил оноотой' : highest[0]?.name || missing)),
          h('div', { class: 'card' }, h('dt', { class: 'k' }, 'Аюулын тоо, түвшнээр'),
            h('dd', { class: 'kpi-levels' }, LEVELS.map((level) => h('span', {},
              badge(level), h('strong', {}, metrics.counts[level])))),
            metrics.ranked.length < metrics.rows.length ? h('dd', { class: 'kpi-note muted' },
              'Мэдээлэлгүй аюул: ' + (metrics.rows.length - metrics.ranked.length)) : null)),
      ];
    }

    function axis(min, max) {
      return h('div', { class: 'plot-axis muted', 'aria-hidden': 'true' },
        h('div', {}, h('span', {}, fmt(min)), h('span', {}, fmt(max))));
    }

    function ranking(metrics, th, idPrefix) {
      const { min, max } = C.riskRange();
      const floor = Math.min(min, ...metrics.ranked.map((row) => row.risk));
      const ceiling = Math.max(max, ...metrics.ranked.map((row) => row.risk));
      const ticks = th.filter((value) => value >= floor && value <= ceiling);
      const rows = [...metrics.ranked, ...metrics.rows.filter((row) => !row.level)];
      return h('section', { class: 'panel dashboard-ranking' },
        h('h3', {}, 'Аюулын эрсдэлийн эрэмбэ'),
        h('p', { class: 'muted chart-note' }, ticks.length ? 'Тасархай шугам нь хуваарьт багтсан эрсдэлийн босгыг заана.' : 'Бүх аюулын индексийг ижил хуваариар харуулав.'),
        h('ol', { class: 'rank-rows' }, rows.map((row) => {
          const score = row.level ? fmt(row.risk) : missing;
          const level = row.level ? levelNames[row.level] + ' эрсдэл' : '';
          const tooltipId = idPrefix + '-rank-tip-' + row.id;
          return h('li', { class: 'rank-row' },
            h('span', { class: 'rank-name' }, row.rank ? h('span', { class: 'rank' }, row.rank) : null, row.name),
            h('span', { class: 'plot-track', 'aria-hidden': 'true' },
              ticks.map((value) => h('i', { class: 'plot-tick', style: 'left:' + scale(value, floor, ceiling) })),
              h('i', { class: 'plot-tick zero', style: 'left:' + scale(0, floor, ceiling) }),
              row.level ? h('span', { class: 'plot-bar ' + row.level + (row.risk === 0 ? ' zero-value' : ''), style:
                'left:' + scale(Math.min(0, row.risk), floor, ceiling) + ';right:'
                + pct(1 - M.rangePosition(Math.max(0, row.risk), floor, ceiling)) }) : null),
            row.level ? h('span', { class: 'rank-result', tabindex: '0', 'aria-describedby': tooltipId },
              h('strong', {}, score), h('small', {}, level),
              h('span', { class: 'chart-tooltip', id: tooltipId, role: 'tooltip' },
                row.name + ' · Эрэмбэ ' + row.rank + ' · Тоймлоогүй индекс ' + row.risk))
              : h('span', { class: 'rank-result muted' }, score));
        })),
        axis(floor, ceiling));
    }

    function waterfall(score, steps) {
      const heading = h('h3', {}, 'Эрсдэлийн индексийн бүрэлдэхүүн');
      if (!steps) return h('section', { class: 'panel waterfall' }, heading,
        h('p', { class: 'muted' }, 'Бүрэлдэхүүн хэсгүүдийн нийлбэр нэгдсэн индекстэй тохироогүй тул график харуулах боломжгүй.'));
      const endpoints = steps.map((step) => step.end);
      const floor = Math.min(0, ...endpoints);
      const max = Math.max(0, ...endpoints);
      const ceiling = max === floor ? 1 : max;
      const rows = [...steps, { label: 'Нэгдсэн индекс', start: 0, end: score, value: score }];
      return h('section', { class: 'panel waterfall' }, heading,
        h('p', { class: 'muted chart-note' }, 'Чадавхын жигнэсэн оноог бусад бүрэлдэхүүний нийлбэрээс хасна.'),
        h('ol', { class: 'waterfall-rows' }, rows.map((row) => {
          const total = !row.id;
          const value = (row.value > 0 && !total ? '+' : '') + fmt(row.value);
          const left = M.rangePosition(Math.min(row.start, row.end), floor, ceiling);
          const right = M.rangePosition(Math.max(row.start, row.end), floor, ceiling);
          return h('li', { class: 'waterfall-row' + (total ? ' waterfall-total' : '') },
            h('span', {}, h('strong', {}, row.label),
              row.id ? h('small', { class: 'muted' }, ' × ' + threshold(C.COMPONENT_WEIGHT)) : null),
            h('span', { class: 'plot-track', 'aria-hidden': 'true' },
              h('i', { class: 'plot-tick zero', style: 'left:' + scale(0, floor, ceiling) }),
              h('span', { class: 'plot-bar weighted' + (row.id === 'capacity' ? ' reduction' : '')
                + (row.value === 0 ? ' zero-value' : ''), style:
                'left:' + pct(left) + ';right:' + pct(1 - right) }),
              total ? null : h('i', { class: 'waterfall-connector', style: 'left:' + scale(row.end, floor, ceiling) })),
            h('strong', { class: 'waterfall-number', title: 'Хуримтлагдсан индекс ' + fmt(row.end) }, value));
        })),
        axis(floor, ceiling),
        h('p', { class: 'muted chart-note' }, 'Утгуудыг тоймлон харуулав. Нийлбэрийг тоймлоогүй утгаар тооцов.'));
    }

    function insights(metrics, steps, { count, areaCount }) {
      const { ranked, highest, lowest, counts, missingMin, missingMax, rows } = metrics;
      const findings = [];
      const extremes = (items, description) => description + ' ' + items.map((row) => row.name).join(', ')
        + ' (' + fmt(items[0].risk) + ').';
      if (ranked.length && highest.length === ranked.length) {
        findings.push(ranked.length === 1 ? extremes(highest, 'Индекс тооцох хариулт зөвхөн энэ аюулд байна.')
          : 'Мэдээлэлтэй бүх аюул ижил индекстэй (' + fmt(highest[0].risk) + ').');
      } else if (ranked.length) {
        findings.push(extremes(highest, 'Хамгийн өндөр индекстэй аюул:'));
        findings.push(extremes(lowest, 'Хамгийн бага индекстэй аюул:'));
      }
      if (ranked.length) {
        findings.push('Эрсдэлийн түвшнээр бага ' + counts.low + ', дунд ' + counts.mid + ', их ' + counts.high + ' аюул байна.');
      }
      if (ranked.length < rows.length) {
        findings.push((rows.length - ranked.length) + ' аюулд үнэлсэн үзүүлэлт байхгүй тул тэдгээрийг эрэмбэ, түвшний тоонд оруулаагүй.');
      }
      if (steps) {
        const positive = Math.max(...steps.map((step) => step.value));
        if (positive > 0) findings.push('Нэгдсэн индексийг хамгийн их нэмэгдүүлсэн бүрэлдэхүүн: '
          + steps.filter((step) => M.sameScore(step.value, positive)).map((step) => step.label).join(', ')
          + ' (+' + fmt(positive) + ' оноо).');
      }
      if (count === 1) findings.push('Харагдаж буй дүн нэг нийтлэгдсэн үнэлгээнд үндэслэсэн.');
      else if (areaCount === 1) findings.push('Танигдсан бүх үнэлгээ нэг нутаг дэвсгэрт хамаарна.');
      if (missingMin > 0) {
        const amount = missingMin === missingMax ? integer(missingMin) : 'дор хаяж ' + integer(missingMin);
        findings.push('Бөглөөгүй ' + amount + ' нүд байна. Арга зүйн дагуу тэдгээрийг 0 гэж тооцсон.');
      } else if (missingMax > 0) {
        findings.push('Зэрэглэлийн нийлбэрээс бүх нүд бөглөгдсөн эсэхийг тогтоох боломжгүй. Бөглөөгүй нүдийг 0 гэж тооцсон.');
      }
      return h('section', { class: 'panel analytical-insights' }, h('h3', {}, 'Үнэлгээнээс харагдах дүгнэлт'),
        h('ul', {}, findings.map((text) => h('li', {}, text))));
    }

    function profiles(metrics, single) {
      const cards = metrics.rows.map((row) => {
        const details = h('details', { class: 'hz hazard-profile', 'data-hazard': row.id },
          h('summary', {},
            h('span', { class: 'hazard-name' }, h('span', { class: 'empty-icon' }, icon(HAZARD_ICON[row.id])), row.name),
            h('span', { class: 'hazard-stat' }, row.level
              ? [h('strong', {}, fmt(row.risk)), badge(row.level)] : h('small', { class: 'muted' }, missing)),
            h('span', { class: 'hazard-action' }, 'Дэлгэрэнгүй', icon('chevron'))));
        details.addEventListener('toggle', () => {
          if (!details.open || details.querySelector('.hazard-details')) return;
          details.append(h('div', { class: 'hazard-details' },
            h('p', { class: 'muted' }, single ? 'Үзүүлэлт тус бүрийн өгсөн зэрэглэл (1–3).'
              : 'Үзүүлэлт тус бүрийн 1–3 зэрэглэлийн дундаж. Бөглөөгүй нүдийг 0 гэж тооцсон.'),
            row.groups.map((group) => h('section', {},
              h('h4', {}, C.SHEETS[group.id].indexLabel,
                h('span', {}, group.available ? fmt(row[group.id]) : '—')),
              h('dl', {}, group.indicators.map((indicator) => h('div', {}, h('dt', {}, indicator.name),
                h('dd', { class: indicator.rating === null ? 'muted' : '' },
                  indicator.rating === null ? 'Бөглөөгүй' : single ? indicator.rating : fmt(indicator.rating)))))))));
        });
        return details;
      });
      return h('section', { class: 'dashboard-profiles' }, h('h3', { class: 'section-title' }, 'Аюул тус бүрийн үнэлгээ'),
        h('div', { class: 'hz-grid' }, cards));
    }

    const columns = [
      ['name', 'Аюулын төрөл'], ['hazard', 'Аюул'], ['exposure', 'Өртөнгө'],
      ['vulnerability', 'Эмзэг байдал'], ['capacity', 'Чадавх'], ['risk', 'Эрсдэлийн индекс'],
      ['level', 'Түвшин'], ['rank', 'Эрэмбэ'],
    ];
    const rowValue = (row, key) => {
      if (key === 'name' || key === 'level' || key === 'rank') return row[key];
      if (key === 'risk') return row.level ? row.risk : null;
      return row.groups.find((group) => group.id === key).available ? row[key] : null;
    };

    function tableRow(row) {
      return h('tr', {}, columns.map(([column]) => {
        const value = rowValue(row, column);
        if (column === 'name') return h('th', { scope: 'row' }, value);
        return h('td', { title: column === 'risk' && value !== null ? String(value) : null },
          value === null ? '—' : column === 'level' ? badge(value) : column === 'rank' ? value : fmt(value));
      }));
    }

    function tableFooter(idx, level) {
      return h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Нэгдсэн индекс'),
        C.SHEET_ORDER.map((id) => h('td', {}, level ? fmt(idx[id]) : '—')),
        h('td', {}, level ? fmt(idx.risk) : '—'), h('td', {}, level ? badge(level) : '—'), h('td', {}, '')));
    }

    function resultsTable(report, metrics, th, { actions, status }, print) {
      const { idx } = report;
      const body = h('tbody');
      let key = 'risk', ascending = false;
      const headings = columns.map(([column, label]) => h('th', { scope: 'col' },
        h('button', { type: 'button', class: 'sort-button', onclick: () => {
          ascending = key === column ? !ascending : column !== 'risk';
          key = column;
          renderRows();
        } }, label, h('span', { 'aria-hidden': 'true' }))));
      const indexLevel = metrics.ranked.length ? C.riskLevel(idx.risk, th) : null;
      function renderRows() {
        headings.forEach((header, i) => {
          const active = columns[i][0] === key;
          if (active) header.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
          else header.removeAttribute('aria-sort');
          header.querySelector('span').textContent = active ? ascending ? '↑' : '↓' : '↕';
        });
        const sorted = [...metrics.rows].sort((a, b) => {
          const left = rowValue(a, key), right = rowValue(b, key);
          if (left === null || right === null) return Number(left === null) - Number(right === null);
          const order = key === 'name' ? left.localeCompare(right, 'mn')
            : key === 'level' ? LEVELS.indexOf(left) - LEVELS.indexOf(right)
              : key === 'risk' && a.rank === b.rank ? 0 : left - right;
          return ascending ? order : -order;
        });
        body.replaceChildren(...sorted.map(tableRow));
      }
      renderRows();
      const csv = () => download('ersdeliin-unelgee.csv',
        P.csv([P.RESULT_HEADER, ...P.resultRows(report, metrics, th)]), P.CSV_TYPE);
      return h('section', { class: 'panel report-table dashboard-table' },
        h('div', { class: 'table-heading' }, h('h3', {}, 'Дэлгэрэнгүй дүн ба татах файл'),
          h('div', { class: 'actions' }, h('button', { type: 'button', onclick: csv }, icon('download'), 'Дүнг CSV файлаар татах'),
            h('button', { type: 'button', onclick: print }, icon('print'), 'Тайлан хэвлэх'), actions)),
        status,
        h('p', { class: 'muted' }, 'Баганын гарчгийг сонгож эрэмбэлнэ. «—» нь хариулт байхгүйг, 0.00 нь тооцоолсон тэг утгыг заана. Эрсдэлийн түвшнийг тоймлоогүй утгаар тогтоосон.'),
        h('p', { class: 'scroll-hint muted' }, 'Бүх баганыг харахын тулд хүснэгтийг хажуу тийш гүйлгэнэ үү.'),
        tableRegion('Аюул тус бүрийн дэлгэрэнгүй үр дүн', h('table', {},
          h('thead', {}, h('tr', {}, headings)), body, tableFooter(idx, indexLevel))));
    }

    function sourceFacts(meta, metrics, count, fallbackAreaCount) {
      const blanks = metrics.missingMin === metrics.missingMax ? integer(metrics.missingMin)
        : integer(metrics.missingMin) + '–' + integer(metrics.missingMax);
      const completion = metrics.missingMax
        ? (metrics.missingMin ? 'Дутуу · ' : 'Бүрэн эсэх тодорхойгүй · ') + blanks + ' нүд бөглөөгүй'
        : 'Бүрэн';
      const answers = count === 1 ? 'Хариултын бүрэн байдал' : 'Нийлбэр хариултын бүрэн байдал';
      if (!meta) return [[answers, completion]];
      const years = [meta.years.length ? meta.years.join(', ') : '',
        meta.undated ? integer(meta.undated) + ' үнэлгээнд он тэмдэглээгүй' : ''].filter(Boolean).join(' · ');
      const areas = meta.areaCount || fallbackAreaCount;
      return [
        ['Судалгааны он', years || 'Тодорхойгүй'],
        ['Хамгийн сүүлд нийтэлсэн огноо', meta.latest ? P.publicationTime(meta.latest) + ' (Улаанбаатарын цаг)' : 'Тодорхойгүй'],
        ['Арга зүйн хувилбар', meta.methods.map(P.methodLabel).join(', ') || 'Тодорхойгүй'],
        ['Танигдсан нутаг дэвсгэрийн тоо', areas ? integer(areas) : 'Тодорхойгүй'],
        [answers, completion],
      ];
    }

    function sourceView(options, metrics) {
      const status = h('p', { class: 'muted', role: 'status' });
      const detail = h('dl', { class: 'source-facts' });
      const basis = options.aggregation === 'all'
        ? 'Шүүлтүүрт таарсан нийтлэлт бүрийг ижил жинтэй тооцно. Нэг нутаг дэвсгэрийн давтан нийтлэлт тус бүр орно. Судалгааны он, арга зүйн хувилбараар энэ дундажийг ялгахгүй.'
        : options.single ? 'Энэ дүнг нэг нийтлэгдсэн үнэлгээ болон түүнд хадгалсан босгоор тооцсон. Хадгалсан босго байхгүй бол анхдагч босгыг хэрэглэнэ.'
          : 'Дундажид сонгосон хүрээний Excel арга зүйн нийтлэлт бүр ижил жинтэй орно.';
      const facts = () => sourceFacts(options.metadata, metrics, options.count, options.areaCount);
      function render() {
        detail.replaceChildren(...facts().map(([label, value]) =>
          h('div', {}, h('dt', {}, label), h('dd', {}, value))));
      }
      render();
      if (options.metadataRequest) {
        status.textContent = 'Нийтлэлийн мэдээллийг ачаалж байна…';
        options.metadataRequest.then((meta) => {
          if (meta.count !== options.count) {
            status.textContent = 'Эх өгөгдөл шинэчлэгдсэн байна. Нийцтэй дүн харахын тулд хуудсыг дахин ачаална уу.';
            return;
          }
          options.metadata = meta;
          status.textContent = options.aggregation === 'all' && meta.methods.length > 1
            ? 'Энэ дундажид хэд хэдэн арга зүйн хувилбарын нийтлэлт багтсан.' : '';
          render();
        }).catch(() => { status.textContent = 'Нийтлэлийн он, огноо эсвэл арга зүйн мэдээллийг ачаалж чадсангүй.'; });
      }
      return {
        section: h('section', { class: 'panel report-source' }, h('h3', {}, 'Дүнгийн эх өгөгдөл'),
          h('p', { class: 'muted' }, basis), detail, status),
        facts, basis, status,
      };
    }

    function printReport(report, options, metrics, th, source) {
      const level = metrics.ranked.length ? C.riskLevel(report.idx.risk, th) : null;
      const output = document.getElementById('public-print');
      output.replaceChildren(
        h('h1', {}, options.title), h('p', {}, options.note),
        h('p', {}, 'Нэгдсэн эрсдэлийн индекс ', h('strong', {}, level ? fmt(report.idx.risk) : missing),
          level ? ' · ' + levelNames[level] + ' эрсдэл' : null),
        h('p', {}, source.basis),
        h('dl', { class: 'source-facts' }, source.facts().map(([label, value]) =>
          h('div', {}, h('dt', {}, label), h('dd', {}, value)))),
        source.status.textContent ? h('p', {}, source.status.textContent) : null,
        h('p', {}, 'Бөглөөгүй хариултыг тооцоонд 0 гэж үзнэ. Хүснэгтийн «—» нь хариулт байхгүйг заана.'),
        h('table', {}, h('thead', {}, h('tr', {}, columns.map(([, label]) => h('th', { scope: 'col' }, label)))),
          h('tbody', {}, metrics.rows.map(tableRow)), tableFooter(report.idx, level)));
      document.body.classList.add('printing-public-report');
      window.addEventListener('afterprint', () => {
        document.body.classList.remove('printing-public-report');
        output.replaceChildren();
      }, { once: true });
      window.print();
    }

    return (report, options) => {
      const th = options.thresholds ?? C.defaultThresholds();
      const metrics = M.summarize(report, { ...options, thresholds: th });
      const steps = metrics.ranked.length ? M.contributions(report.idx) : null;
      const source = sourceView(options, metrics);
      return [
        ...summary(report.idx, metrics, options, th),
        source.section,
        h('div', { class: 'dashboard-charts' }, ranking(metrics, th, options.idPrefix ?? 'public'),
          metrics.ranked.length ? waterfall(report.idx.risk, steps) : null),
        insights(metrics, steps, options),
        profiles(metrics, options.single),
        resultsTable(report, metrics, th, options, () => printReport(report, options, metrics, th, source)),
      ];
    };
  }

  window.PublicDashboard = { create };
})();
