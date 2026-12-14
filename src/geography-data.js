/* Geographical analysis based on the public assessment columns and reporting catalogue. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./risk-core.js'));
  else root.GeographyData = factory(root.RiskCore);
})(globalThis, function (C) {
  'use strict';

  const WORKBOOK = 'excel-v1';
  const collator = new Intl.Collator('mn');
  const normalize = (name) => String(name ?? '').replace(/^ +| +$/g, '').toLowerCase();
  const supported = (row) => row.methodology_id === WORKBOOK;

  function index(catalog, assessments) {
    const soums = new Map(catalog.map((row) => [row.id, row]));
    const names = [...new Set(catalog.map((row) => row.aimag))];
    const aimags = new Map(names.map((name) => [normalize(name), name]));
    const rows = assessments.flatMap((row) => {
      const soum = soums.get(row.soum_id);
      if (soum) return [{ ...row, aimag: soum.aimag, soum_name: soum.name }];
      // The existing public view recognizes legacy, aimag-only text by this same match.
      const aimag = row.soum_id ? undefined : aimags.get(normalize(row.area));
      return aimag ? [{ ...row, aimag }] : [];
    });
    return {
      catalog, rows, aimags: names.sort(collator.compare),
      unlocated: assessments.length - rows.length,
    };
  }

  function filter(items, { aimag, soum, period }) {
    return items.filter((row) => (!aimag || row.aimag === aimag)
      && (!soum || row.soum_id === soum)
      && (!period || (period === 'undated' ? row.year == null : row.year === Number(period))));
  }

  function coverage(eligible, records, complete) {
    const ids = new Set(eligible.map((row) => row.id));
    const assessed = new Set(records.map((row) => row.soum_id).filter((id) => ids.has(id))).size;
    return { assessed, eligible: complete && ids.size ? ids.size : null };
  }

  function recent(a, b) {
    // PostgREST emits UTC timestamps. The string comparison preserves sub-millisecond precision.
    return Date.parse(b.created_at) - Date.parse(a.created_at)
      || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);
  }

  function recordsForScore(records, latest) {
    if (!latest) return records.filter(supported);
    const newest = records.reduce((result, row) => !result || recent(row, result) < 0 ? row : result, null);
    return newest && supported(newest) ? [newest] : [];
  }

  function snapshot(records, details, latest) {
    const selected = recordsForScore(records, latest);
    if (!selected.length) return null;
    const totals = new Map();
    const hazards = new Set();

    for (const row of selected) {
      const { inputs } = details.get(row.id);
      for (const sheet of C.SHEET_ORDER) {
        for (const indicator of Object.keys(inputs[sheet] ?? {})) {
          for (const hazard of Object.keys(inputs[sheet][indicator])) {
            const value = C.getRating(inputs, sheet, indicator, hazard);
            if (value) {
              const key = sheet + '/' + indicator + '/' + hazard;
              totals.set(key, (totals.get(key) ?? 0) + value);
              hazards.add(hazard);
            }
          }
        }
      }
    }

    const ratingTotals = Array.from(totals, ([key, sum]) => [...key.split('/'), sum]);
    const single = latest ? details.get(selected[0].id) : null;
    const { inputs, thresholds } = single ?? {};
    const report = single ? C.compute(inputs) : C.computeAverage(ratingTotals, selected.length);
    const bands = thresholds ?? C.defaultThresholds();
    return {
      report, date: selected[0].created_at, count: selected.length, thresholds: bands, inputs, ratingTotals,
      overall: hazards.size ? report.idx.risk : null,
      hazards: new Map(report.rows.filter((row) => hazards.has(row.id)).map((row) => [
        row.id, { index: row.risk, level: C.riskLevel(row.risk, bands) },
      ])),
    };
  }

  function directory(data, scope, level, records) {
    const locations = level === 'aimag'
      ? data.aimags.filter((name) => !scope.aimag || scope.aimag === name).map((aimag) => ({ key: aimag, name: aimag, aimag }))
      : data.catalog.filter((row) => (!scope.aimag || row.aimag === scope.aimag) && (!scope.soum || row.id === scope.soum))
        .map((row) => ({ key: row.id, name: row.name, aimag: row.aimag, soum: row.id }));
    const groups = new Map();
    for (const row of records) {
      const key = level === 'aimag' ? row.aimag : row.soum_id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return locations.sort((a, b) => collator.compare(a.aimag, b.aimag) || collator.compare(a.name, b.name)
      || collator.compare(a.key, b.key)).map((place) => ({ ...place, records: groups.get(place.key) ?? [] }));
  }

  function comparableHistory(records, latest) {
    const years = new Map();
    for (const row of records) {
      if (!Number.isInteger(row.year)) continue;
      if (!years.has(row.year)) years.set(row.year, []);
      years.get(row.year).push(row);
    }
    const groups = new Map();
    for (const [year, rows] of years) {
      const selected = recordsForScore(rows, latest);
      if (!selected.length) continue;
      const footprint = JSON.stringify([...new Set(selected.map((row) => row.soum_id ?? row.aimag))].sort(collator.compare));
      if (!groups.has(footprint)) groups.set(footprint, []);
      groups.get(footprint).push({ year, records: selected });
    }
    // Use the longest series with identical reporting areas and prefer the most recent series on a tie.
    const series = [...groups.values()].map((points) => points.sort((a, b) => a.year - b.year))
      .sort((a, b) => b.length - a.length || b.at(-1).year - a.at(-1).year)[0] ?? [];
    return series.length > 1 ? series : [];
  }

  return { index, filter, coverage, recent, supported, recordsForScore, snapshot, directory, comparableHistory };
});
