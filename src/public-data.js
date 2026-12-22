/* Read and export only fields already public in Supabase. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./risk-core.js'), require('./dashboard-metrics.js'));
  } else root.PublicData = factory(root.RiskCore, root.DashboardMetrics);
})(globalThis, function (C, M) {
  'use strict';

  const FIELDS = 'id,created_at,area,year,soum_id,aimag,soum_name';
  const LEVELS = { low: 'Бага', mid: 'Дунд', high: 'Их' };
  const CSV_TYPE = 'text/csv;charset=utf-8';
  const METHOD_BATCH_SIZE = 75;
  const supported = (row) => row.methodology_id === 'excel-v1';
  const dateFormat = new Intl.DateTimeFormat('mn-MN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    hourCycle: 'h23', numberingSystem: 'latn', timeZone: 'Asia/Ulaanbaatar',
  });

  function publicationTime(value) {
    const parts = Object.fromEntries(dateFormat.formatToParts(new Date(value))
      .filter(({ type }) => type !== 'literal').map((part) => [part.type, part.value]));
    return parts.year + '.' + parts.month + '.' + parts.day + ' ' + parts.hour + ':' + parts.minute;
  }

  function methodLabel(id) {
    if (!id) return 'Тодорхойгүй';
    return supported({ methodology_id: id }) ? 'Индикаторын аргачлал' : id;
  }

  function recent(a, b) {
    // PostgREST emits UTC timestamps. The string comparison preserves sub-millisecond precision.
    return Date.parse(b.created_at) - Date.parse(a.created_at)
      || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);
  }

  async function readMethods(client, ids, signal) {
    const methods = new Map();
    for (let i = 0; i < ids.length; i += METHOD_BATCH_SIZE) {
      let query = client.from('assessments').select('id,methodology_id').in('id', ids.slice(i, i + METHOD_BATCH_SIZE));
      if (signal) query = query.abortSignal(signal);
      const { data, error } = await query;
      if (error) throw error;
      for (const row of data) methods.set(row.id, row.methodology_id ?? null);
    }
    return methods;
  }

  async function publishedYears(client) {
    const years = new Set();
    let cursor;
    for (;;) {
      let query = client.from('published_assessments').select('id,year').order('id').limit(1000);
      if (cursor) query = query.gt('id', cursor);
      const { data, error } = await query;
      if (error) throw error;
      if (!data.length) return [...years].sort((a, b) => b - a);
      for (const row of data) if (Number.isInteger(row.year)) years.add(row.year);
      if (cursor && data.at(-1).id <= cursor) throw new Error('Year pagination did not advance');
      cursor = data.at(-1).id;
    }
  }

  function averageData(rows) {
    const rating_totals = [];
    for (const sid of C.SHEET_ORDER) for (const { id } of C.SHEETS[sid].indicators) {
      for (const hazard of C.HAZARDS) {
        const sum = rows.reduce((total, row) => total + C.getRating(row.inputs, sid, id, hazard.id), 0);
        if (sum) rating_totals.push([sid, id, hazard.id, sum]);
      }
    }
    return { count: rows.length, rating_totals };
  }

  async function readRecords(client, { aimag, soum, year } = {}, { inputs = false, signal } = {}) {
    const rows = [];
    const limit = inputs ? 50 : 150;
    let cursor;
    for (;;) {
      let query = client.from('published_assessments').select(FIELDS + (inputs ? ',inputs,thresholds' : ''))
        .order('id').limit(limit);
      if (year) query = query.eq('year', year);
      if (aimag) query = query.eq('aimag', aimag);
      if (soum) query = query.eq('soum_id', soum);
      if (cursor) query = query.gt('id', cursor);
      if (signal) query = query.abortSignal(signal);
      const { data, error } = await query;
      if (error) throw error;
      if (!data.length) return rows;
      const next = data.at(-1).id;
      if (cursor && next <= cursor) throw new Error('Published assessment pagination did not advance');
      const methods = await readMethods(client, data.map((row) => row.id), signal);
      if (data.some((row) => !methods.has(row.id))) throw new Error('Published assessments changed during retrieval');
      rows.push(...data.map((row) => ({ ...row, methodology_id: methods.get(row.id) })));
      cursor = next;
    }
  }

  function publishedMetadata(rows) {
    return {
      count: rows.length,
      areaCount: M.countAreas(rows),
      years: [...new Set(rows.map((row) => row.year).filter(Number.isInteger))].sort((a, b) => a - b),
      undated: rows.filter((row) => row.year == null).length,
      methods: [...new Set(rows.map((row) => row.methodology_id ?? null))].sort(),
      latest: rows.reduce((latest, row) => !latest || recent(row, latest) < 0 ? row : latest, null)?.created_at,
    };
  }

  function publicInputs(source) {
    const inputs = C.emptyInputs();
    for (const sid of C.SHEET_ORDER) {
      for (const indicator of C.SHEETS[sid].indicators) {
        const replies = {};
        for (const hazard of C.HAZARDS) {
          const value = C.getRating(source, sid, indicator.id, hazard.id);
          if (value) replies[hazard.id] = value;
        }
        if (Object.keys(replies).length) inputs[sid][indicator.id] = replies;
      }
    }
    return inputs;
  }

  function snapshot(row) {
    return {
      id: row.id,
      area: row.area ?? null,
      aimag: row.aimag ?? null,
      soumId: row.soum_id ?? null,
      soumName: row.soum_name ?? null,
      year: row.year ?? null,
      publishedAt: row.created_at ?? null,
      methodologyId: row.methodology_id ?? null,
      thresholds: row.thresholds ?? null,
      inputs: publicInputs(row.inputs),
    };
  }

  function csv(rows) {
    function cell(value) {
      if (value == null) return '';
      let text = String(value);
      // Text fields can contain legacy free text. Keep numeric values, including negatives, numeric.
      if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@＝＋－＠\t\r\n]/u.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  function resultRows(report, metrics, thresholds, hazard = '') {
    const byHazard = metrics.rows
      .filter((row) => !hazard || row.id === hazard)
      .map((row) => {
        const components = C.SHEET_ORDER.map((id) => row.groups.find((group) => group.id === id).available ? row[id] : null);
        return [row.id, row.name, ...components, row.level ? row.risk : null,
          LEVELS[row.level] ?? null, row.rank, row.level ? 'Тооцоолсон' : 'Мэдээлэлгүй'];
      });
    if (!hazard && metrics.ranked.length) byHazard.push([
      null, 'Нэгдсэн индекс', ...C.SHEET_ORDER.map((id) => report.idx[id]),
      report.idx.risk, LEVELS[C.riskLevel(report.idx.risk, thresholds)], null, 'Тооцоолсон',
    ]);
    return byHazard;
  }

  const RESULT_HEADER = ['Аюулын код', 'Аюулын төрөл', 'Аюул', 'Өртөнгө', 'Эмзэг байдал', 'Чадавх',
    'Эрсдэлийн индекс', 'Түвшин', 'Эрэмбэ', 'Дүнгийн төлөв'];

  function assessmentsCsv(records, hazard = '') {
    const header = ['Үнэлгээний дугаар', 'Нутаг дэвсгэр', 'Аймаг, нийслэл', 'Сум, дүүргийн код',
      'Сум, дүүрэг', 'Судалгааны он', 'Нийтэлсэн огноо (ISO 8601)', 'Арга зүйн код',
      'Бөглөсөн хариулт', 'Нийт хариултын байр', 'Багаас дунд босго', 'Дундаас их босго'];
    const lines = [[...header, ...RESULT_HEADER]];
    for (const row of records) {
      const src = snapshot(row);
      const valid = supported(row);
      const thresholds = src.thresholds ?? (valid ? C.defaultThresholds() : []);
      const progress = valid ? C.progress(src.inputs) : {};
      const fields = [src.id, src.area, src.aimag, src.soumId, src.soumName, src.year, src.publishedAt,
        src.methodologyId, progress.filled, progress.total, thresholds[0], thresholds[1]];
      if (valid) {
        const report = C.compute(src.inputs);
        const metrics = M.summarize(report, { count: 1, inputs: src.inputs, thresholds });
        for (const result of resultRows(report, metrics, thresholds, hazard)) lines.push([...fields, ...result]);
      } else {
        const hazards = hazard ? C.HAZARDS.filter((item) => item.id === hazard) : C.HAZARDS;
        for (const { id, name } of hazards) {
          lines.push([...fields, id, name, null, null, null, null, null, null, null, 'Арга зүйн тооцоо байхгүй']);
        }
      }
    }
    return csv(lines);
  }

  return { CSV_TYPE, RESULT_HEADER, publicationTime, methodLabel, supported, publishedYears, averageData, publishedMetadata, readMethods, readRecords,
    publicInputs, snapshot, csv, resultRows, assessmentsCsv };
});
