(function () {
  'use strict';

  const C = window.RiskCore;
  const G = window.GeographyData;
  const $ = (id) => document.getElementById(id);
  const LIST_SIZE = 8;
  const TABLE_SIZE = 12;
  const HISTORY_SIZE = 8;
  const METADATA_BATCH = 200;
  const RATING_BATCH = 24;
  const number = new Intl.NumberFormat('mn-MN');
  const percent = new Intl.NumberFormat('mn-MN', { style: 'percent', maximumFractionDigits: 1 });

  function publicSource(publicClient) {
    async function metadata(signal) {
      const client = await publicClient();
      const records = [];
      let cursor;
      do {
        let query = client.from('assessments').select('id,created_at,area,year,soum_id,methodology_id')
          .order('id').limit(METADATA_BATCH);
        if (cursor) query = query.gt('id', cursor);
        const { data, error } = await query.abortSignal(signal);
        if (error) throw error;
        if (!data.length) return records;
        const next = data.at(-1).id;
        if (next === cursor) throw new Error('Assessment pagination did not advance');
        records.push(...data);
        cursor = next;
      } while (cursor);
      return records;
    }

    const cache = new Map();
    async function ratings(records, signal) {
      const needed = [...new Map(records.map((row) => [row.id, row])).values()]
        .filter((row) => !cache.has(row.id));
      if (!needed.length) return cache;
      const client = await publicClient();
      const batches = [];
      for (let start = 0; start < needed.length; start += RATING_BATCH) batches.push(needed.slice(start, start + RATING_BATCH));
      for (let start = 0; start < batches.length; start += 3) {
        await Promise.all(batches.slice(start, start + 3).map(async (batch) => {
          const { data, error } = await client.from('assessments').select('id,inputs,thresholds,methodology_id')
            .in('id', batch.map((row) => row.id)).abortSignal(signal);
          if (error) throw error;
          const received = new Map(data.map((row) => [row.id, row]));
          if (batch.some((row) => received.get(row.id)?.methodology_id !== row.methodology_id)) {
            throw new Error('The published records changed during the request');
          }
          if (!signal.aborted) for (const row of data) cache.set(row.id, row);
        }));
      }
      return cache;
    }
    return { metadata, ratings, clear: () => cache.clear() };
  }

  function init({ h, svg, fmt, icon, badge, tableRegion, publicReport, levelNames,
    readCatalogue, publicClient, openPublished, publicationTime }) {
    const controls = {
      aimag: $('geo-aimag'), soum: $('geo-soum'), period: $('geo-period'),
      level: $('geo-level'), mode: $('geo-mode'),
    };
    const status = $('geo-status'), refreshButton = $('geo-refresh');
    const directory = $('geo-directory'), comparison = $('geo-comparison');
    const coverage = $('geo-coverage'), profile = $('geo-profile');
    const source = publicSource(publicClient);
    const scope = () => ({ aimag: controls.aimag.value, soum: controls.soum.value, period: controls.period.value });
    const latest = () => controls.mode.value === 'latest';
    let data, completeCatalogue, metadataRequest, scopeRequest, profileRequest;
    let activePlace = '';
    let sort = 'overall';
    const figureNumber = (n) => number.format(n);
    const locationName = (place) => place.soum ? place.aimag + ', ' + place.name : place.name;

    function setStatus(message) {
      status.textContent = message;
      status.hidden = !message;
    }

    function options(control, values, fallback) {
      const selected = control.value;
      control.replaceChildren(h('option', { value: '' }, fallback),
        ...values.map(([value, label]) => h('option', { value }, label)));
      if (values.some(([value]) => String(value) === selected)) control.value = selected;
    }

    function updateOptions() {
      const years = [...new Set(data.rows.map((row) => row.year).filter(Number.isInteger))].sort((a, b) => b - a);
      options(controls.aimag, data.aimags.map((aimag) => [aimag, aimag]), 'Бүгд');
      options(controls.period, [
        ...years.map((year) => [year, String(year)]),
        ...(data.rows.some((row) => row.year == null) ? [['undated', 'Он тэмдэглээгүй']] : []),
      ], 'Бүх он');
      updateSoums();
    }

    function updateSoums() {
      const aimag = controls.aimag.value;
      options(controls.soum, data.catalog.filter((row) => !aimag || row.aimag === aimag)
        .map((row) => [row.id, aimag ? row.name : row.aimag + ', ' + row.name]), 'Бүгд');
    }

    function paginate(container, items, size, name, render) {
      let page = 0;
      const pages = Math.max(1, Math.ceil(items.length / size));
      const body = h('div');
      const label = h('span', { role: 'status' });
      const previous = h('button', { type: 'button', onclick: () => show(page - 1) }, 'Өмнөх');
      const next = h('button', { type: 'button', onclick: () => show(page + 1) }, 'Дараах');
      const nav = h('nav', { class: 'geo-pager', 'aria-label': name, hidden: pages < 2 }, previous, label, next);
      function show(current) {
        page = Math.min(pages - 1, Math.max(0, current));
        body.replaceChildren(render(items.slice(page * size, (page + 1) * size)));
        label.textContent = (page + 1) + ' / ' + pages;
        previous.disabled = page === 0;
        next.disabled = page === pages - 1;
        if (document.activeElement === next && next.disabled) previous.focus();
        if (document.activeElement === previous && previous.disabled) next.focus();
      }
      container.replaceChildren(body, nav);
      show(0);
    }

    function showCoverage(selectedScope, records) {
      const eligible = data.catalog.filter((row) => (!selectedScope.aimag || row.aimag === selectedScope.aimag)
        && (!selectedScope.soum || row.id === selectedScope.soum));
      const count = G.coverage(eligible, records, completeCatalogue);
      const ratio = count.eligible === null ? null : count.assessed / count.eligible;
      coverage.replaceChildren(h('section', { class: 'panel geo-coverage' },
        h('div', {}, h('h2', {}, 'Газар зүйн хамралт'),
          h('p', { class: 'muted' }, 'Сонгосон судалгааны хугацаанд үнэлгээтэй сум, дүүргийг бүртгэлийн кодоор давхардалгүй тооцов.')),
        h('div', { class: 'geo-coverage-number' },
          h('strong', {}, figureNumber(count.assessed) + (count.eligible === null ? '' : ' / ' + figureNumber(count.eligible))),
          h('span', {}, ratio === null ? 'үнэлгээтэй сум, дүүрэг' : 'сум, дүүрэг · ' + percent.format(ratio)))));
    }

    function showDirectory(places) {
      const list = h('div');
      directory.replaceChildren(h('h2', { id: 'geo-directory-title', tabindex: '-1' }, 'Нутаг дэвсгэрийн жагсаалт'), list);
      paginate(list, places, LIST_SIZE, 'Нутаг дэвсгэрийн жагсаалтын хуудас', (items) => {
        if (!items.length) return h('p', { class: 'muted' }, 'Энэ хүрээнд нутаг дэвсгэр олдсонгүй.');
        return h('ul', { class: 'geo-places' }, items.map((place) => h('li', {},
          h('button', { type: 'button', 'data-place': place.key, 'aria-pressed': String(activePlace === place.key),
            onclick: () => showProfile(place) },
          h('span', {}, h('strong', {}, place.name), place.soum ? h('small', {}, place.aimag) : null),
          h('span', { class: 'geo-place-count' }, place.records.length
            ? figureNumber(place.records.length) + ' үнэлгээ' : 'Мэдээлэлгүй')))));
      });
    }

    function comparisonHead() {
      return h('h2', { id: 'geo-comparison-title', tabindex: '-1' }, 'Нутаг дэвсгэрийн эрсдэлийн харьцуулалт');
    }

    function showComparison(places, details) {
      const table = h('div');
      const records = places.filter((place) => place.records.length)
        .map((place) => ({ ...place, score: G.snapshot(place.records, details, latest()) }));
      const sortChoices = [['overall', 'Нэгдсэн индекс'], ...C.HAZARDS.map((hazard) => [hazard.id, hazard.name])];
      const sortControl = h('select', { id: 'geo-sort', onchange: (event) => { sort = event.target.value; renderTable(); } },
        sortChoices.map(([key, title]) => h('option', { value: key, selected: key === sort }, title)));
      const excluded = records.some((place) => place.records.some((row) => !G.supported(row)));
      comparison.replaceChildren(comparisonHead(),
        h('p', { class: 'muted' }, latest()
          ? 'Нутаг дэвсгэр бүрийн хамгийн сүүлд нийтэлсэн үнэлгээний индекс, тухайн үнэлгээний босгыг харуулав.'
          : 'Нутаг дэвсгэр бүрийн нийтлэгдсэн үнэлгээний дундаж индекс, арга зүйн анхдагч босгыг ашиглав.'),
        excluded ? h('p', { class: 'notice' }, 'Өөр арга зүйн үнэлгээг индексийн харьцуулалтад оруулаагүй.') : null,
        h('div', { class: 'geo-comparison-tools' },
          h('label', {}, 'Ихээс бага руу эрэмбэлэх', sortControl),
          h('ul', { class: 'geo-legend', 'aria-label': 'Графикийн тайлбар' },
            ['low', 'mid', 'high'].map((level) => h('li', {}, badge(level))),
            h('li', { class: 'geo-missing' }, 'Мэдээлэлгүй'))),
        h('p', { class: 'muted geo-scroll-hint' }, 'Бүх аюулыг харахын тулд хүснэгтийг хажуу тийш гүйлгэнэ үү.'),
        table);

      function renderTable() {
        const value = (place) => sort === 'overall' ? place.score?.overall : place.score?.hazards.get(sort)?.index;
        const ordered = [...records].sort((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity));
        if (!ordered.length) {
          table.replaceChildren(h('p', { class: 'geo-empty' }, 'Сонгосон хүрээнд нийтлэгдсэн үнэлгээ байхгүй.'));
          return;
        }
        paginate(table, ordered, TABLE_SIZE, 'Харьцуулалтын хүснэгтийн хуудас', (items) => {
          const header = (key, label) => h('th', { scope: 'col', 'aria-sort': key === sort ? 'descending' : null }, label);
          return tableRegion('Нутаг дэвсгэрийн эрсдэлийн харьцуулалт', h('table', { class: 'geo-heatmap' },
            h('thead', {}, h('tr', {}, header('', 'Нутаг дэвсгэр'), header('overall', 'Нэгдсэн индекс'),
              C.HAZARDS.map((hazard) => header(hazard.id, hazard.name)))),
            h('tbody', {}, items.map((place) => {
              const overall = place.score?.overall;
              return h('tr', {},
                h('th', { scope: 'row' }, h('button', { type: 'button', class: 'geo-area-link',
                  onclick: () => showProfile(place, null, 'geo-comparison-title') },
                  place.name, place.soum ? h('small', {}, place.aimag) : null)),
                cell(place, 'Нэгдсэн индекс', overall == null ? null : {
                  index: overall, level: C.riskLevel(overall, place.score.thresholds),
                }),
                C.HAZARDS.map((hazard) => cell(place, hazard.name, place.score?.hazards.get(hazard.id), hazard.id)));
            }))));
        });
      }
      function cell(place, label, score, hazard) {
        if (!score) return h('td', { class: 'geo-missing', 'aria-label': label + ' · Мэдээлэлгүй' }, '—');
        const text = label + ' · ' + fmt(score.index) + ' · ' + levelNames[score.level] + ' эрсдэл';
        return h('td', { class: 'geo-heat-cell ' + score.level },
          h('button', { type: 'button', 'aria-label': locationName(place) + ' · ' + text, title: text,
            onclick: () => showProfile(place, hazard, 'geo-comparison-title') }, fmt(score.index)));
      }
      renderTable();
    }

    function showTrend(series, useLatest) {
      const section = h('section', { class: 'panel geo-trend' }, h('h3', {}, 'Эрсдэлийн индексийн өөрчлөлт'));
      if (series.length < 2) {
        section.append(h('p', { class: 'muted' }, 'Харьцуулж болох хоёр буюу түүнээс олон судалгааны оны үнэлгээ одоогоор алга.'));
        return section;
      }
      const first = series[0].year, last = series.at(-1).year;
      const values = series.map(({ score }) => score.overall);
      const low = Math.min(0, ...values), high = Math.max(1, ...values);
      const x = (year) => 72 + (year - first) / (last - first) * 540;
      const y = (index) => 168 - (index - low) / (high - low) * 132;
      const graph = svg('svg', { class: 'geo-trend-chart', viewBox: '0 0 682 208', role: 'img',
        'aria-label': 'Судалгааны оноор харьцуулсан эрсдэлийн нэгдсэн индекс' },
        [low, high].flatMap((index) => [
          svg('line', { x1: 72, x2: 612, y1: y(index), y2: y(index), class: 'trend-grid' }),
          svg('text', { x: 64, y: y(index) + 4, 'text-anchor': 'end' }, fmt(index)),
        ]),
        svg('polyline', { class: 'trend-line', fill: 'none',
          points: series.map(({ year, score }) => x(year) + ',' + y(score.overall)).join(' ') }),
        series.map(({ year, score }) => svg('circle', { cx: x(year), cy: y(score.overall), r: 4, class: 'trend-dot' },
          svg('title', {}, year + ' он · ' + fmt(score.overall)))),
        [first, last].map((year) => svg('text', { x: x(year), y: 194, 'text-anchor': 'middle' }, String(year))));
      section.append(h('p', { class: 'muted' },
        (useLatest ? 'Он бүрийн сүүлд нийтэлсэн үнэлгээний индексийг харьцуулав. '
          : 'Он бүрийн нийтлэгдсэн үнэлгээний дундаж индексийг харьцуулав. ')
          + 'Ижил арга зүй, ижил нутаг дэвсгэрийн бүрэлдэхүүнтэй онуудыг харуулав.'),
        graph,
        tableRegion('Судалгааны оны дүн', h('table', { class: 'geo-trend-table' },
          h('thead', {}, h('tr', {}, ['Судалгааны он', 'Нэгдсэн индекс', 'Үнэлгээний тоо'].map((label) => h('th', { scope: 'col' }, label)))),
          h('tbody', {}, series.map(({ year, score }) => h('tr', {}, h('th', { scope: 'row' }, year),
            h('td', {}, fmt(score.overall)), h('td', {}, figureNumber(score.count))))))));
      return section;
    }

    function showAssessmentHistory(records) {
      const list = h('div');
      const section = h('section', { class: 'panel geo-history' }, h('h3', {}, 'Нийтлэгдсэн үнэлгээ ба огноо'), list);
      const sorted = [...records].sort(G.recent);
      paginate(list, sorted, HISTORY_SIZE, 'Нийтлэгдсэн үнэлгээний огнооны хуудас', (items) => {
        if (!items.length) return h('p', { class: 'muted' }, 'Сонгосон онд нийтлэгдсэн үнэлгээ байхгүй.');
        return h('ul', { class: 'geo-assessments' }, items.map((row) => h('li', {},
          h('div', {}, h('strong', {}, row.year == null ? 'Судалгааны он тэмдэглээгүй' : row.year + ' оны судалгаа'),
            h('time', { datetime: row.created_at }, publicationTime(row.created_at) + ' · Улаанбаатарын цаг')),
          G.supported(row) ? h('button', { type: 'button', onclick: () => openPublished(row.id) },
            'Үнэлгээ, JSON файл', icon('arrow')) : h('span', { class: 'muted' }, 'Өөр арга зүйн үнэлгээ'))));
      });
      return section;
    }

    function focusProfile(target) {
      if ($('geography-page').hidden) return;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    }

    async function showProfile(place, hazard, origin = 'geo-directory-title') {
      profileRequest?.abort();
      const request = profileRequest = new AbortController();
      activePlace = place.key;
      directory.querySelectorAll('[data-place]').forEach((button) =>
        button.setAttribute('aria-pressed', String(button.dataset.place === activePlace)));
      const useLatest = latest();
      const heading = h('h2', { id: 'geo-profile-title', tabindex: '-1' }, locationName(place));
      const content = h('div', { 'aria-busy': 'true' }, h('p', { class: 'panel', role: 'status' }, 'Нутаг дэвсгэрийн дэлгэрэнгүйг ачаалж байна…'));
      profile.replaceChildren(h('div', { class: 'geo-profile-heading' }, heading,
        h('button', { type: 'button', onclick: () => focusProfile($(origin)) },
          origin === 'geo-comparison-title' ? 'Харьцуулалт руу буцах' : 'Жагсаалт руу буцах')), content);
      profile.hidden = false;
      focusProfile(heading);

      try {
        const selected = G.recordsForScore(place.records, useLatest);
        const history = G.comparableHistory(G.filter(data.rows, { aimag: place.aimag, soum: place.soum }), useLatest);
        const details = await source.ratings([...selected, ...history.flatMap((point) => point.records)], request.signal);
        if (request.signal.aborted) return;
        const score = G.snapshot(place.records, details, useLatest);
        const series = history.map(({ year, records }) => ({ year, score: G.snapshot(records, details, useLatest) }))
          .filter(({ score }) => score?.overall != null);
        const footer = [showTrend(series, useLatest), showAssessmentHistory(place.records)];
        const exclusions = place.records.some((row) => !G.supported(row))
          ? h('p', { class: 'notice' }, 'Өөр арга зүйн үнэлгээг индексийн тооцоонд оруулаагүй.') : null;
        const report = score ? publicReport(score.report, {
          idPrefix: 'geo', title: useLatest ? 'Сүүлийн үнэлгээ' : 'Нийтлэгдсэн үнэлгээний дундаж',
          note: figureNumber(score.count) + ' үнэлгээнд үндэслэв.' + (useLatest
            ? ' Нийтэлсэн огноо ' + publicationTime(score.date) + ' (Улаанбаатарын цаг).' : ''),
          count: score.count,
          areaCount: window.DashboardMetrics.countAreas(selected), thresholds: score.thresholds,
          metadata: window.PublicData.publishedMetadata(selected),
          inputs: score.inputs, ratingTotals: score.ratingTotals, single: useLatest,
        }) : [h('p', { class: 'panel' }, 'Энэ хүрээнд харьцуулж болох үнэлгээний мэдээлэл байхгүй.')];
        content.replaceChildren(exclusions ?? '', ...report, ...footer);
        if (hazard) {
          const details = content.querySelector('[data-hazard="' + hazard + '"]');
          if (details) {
            details.open = true;
            focusProfile(details.querySelector('summary'));
          }
        }
      } catch {
        if (!request.signal.aborted) content.replaceChildren(h('p', { class: 'panel', role: 'status' },
          'Дэлгэрэнгүйг ачаалж чадсангүй. Өгөгдлийг шинэчлээд дахин оролдоно уу.'));
      } finally {
        content.setAttribute('aria-busy', 'false');
      }
    }

    async function loadScope() {
      scopeRequest?.abort();
      profileRequest?.abort();
      const request = scopeRequest = new AbortController();
      activePlace = '';
      profile.hidden = true;
      profile.replaceChildren();
      const selectedScope = scope();
      const useLatest = latest();
      const records = G.filter(data.rows, selectedScope);
      const places = G.directory(data, selectedScope, controls.level.value, records);
      showCoverage(selectedScope, records);
      showDirectory(places);
      comparison.setAttribute('aria-busy', 'true');
      comparison.replaceChildren(comparisonHead(), h('p', { role: 'status', class: 'muted' }, 'Эрсдэлийн индексийг ачаалж байна…'));
      try {
        const details = await source.ratings(places.flatMap((place) => G.recordsForScore(place.records, useLatest)), request.signal);
        if (!request.signal.aborted) showComparison(places, details);
      } catch {
        if (!request.signal.aborted) comparison.replaceChildren(comparisonHead(),
          h('p', { role: 'status' }, 'Харьцуулалтын өгөгдлийг ачаалж чадсангүй.'),
          h('button', { type: 'button', onclick: loadScope }, 'Дахин ачаалах'));
      } finally {
        if (!request.signal.aborted) comparison.setAttribute('aria-busy', 'false');
      }
    }

    async function refresh(force = false) {
      if (metadataRequest) return;
      const request = metadataRequest = new AbortController();
      scopeRequest?.abort();
      profileRequest?.abort();
      source.clear();
      data = undefined;
      for (const section of [coverage, directory, comparison, profile]) section.replaceChildren();
      profile.hidden = true;
      setStatus('Нутаг дэвсгэрийн бүртгэл болон үнэлгээний түүхийг ачаалж байна…');
      refreshButton.disabled = true;
      Object.values(controls).forEach((control) => { control.disabled = true; });
      try {
        const [catalogue, records] = await Promise.all([readCatalogue(force), source.metadata(request.signal)]);
        if (request.signal.aborted) return;
        completeCatalogue = catalogue.complete;
        data = G.index(catalogue.rows, records);
        updateOptions();
        setStatus(data.unlocated ? figureNumber(data.unlocated)
          + ' үнэлгээний нутаг дэвсгэрийг бүртгэлтэй тулгаж таних боломжгүй байна.' : '');
        loadScope();
      } catch {
        if (!request.signal.aborted) setStatus('Нутаг дэвсгэрийн мэдээллийг ачаалж чадсангүй. Өгөгдлийг дахин шинэчилнэ үү.');
      } finally {
        if (metadataRequest === request) {
          refreshButton.disabled = false;
          Object.values(controls).forEach((control) => { control.disabled = !data; });
          metadataRequest = undefined;
        }
      }
    }

    controls.aimag.onchange = () => { controls.soum.value = ''; updateSoums(); loadScope(); };
    controls.level.onchange = () => { if (controls.level.value === 'aimag') controls.soum.value = ''; loadScope(); };
    controls.soum.onchange = () => { if (controls.soum.value) controls.level.value = 'soum'; loadScope(); };
    controls.mode.onchange = controls.period.onchange = loadScope;
    refreshButton.onclick = () => refresh(true);
    return {
      activate() { if (!data) refresh(); },
      invalidate() {
        metadataRequest?.abort();
        metadataRequest = undefined;
        scopeRequest?.abort();
        profileRequest?.abort();
        data = undefined;
      },
    };
  }

  window.Geography = { init };
})();
