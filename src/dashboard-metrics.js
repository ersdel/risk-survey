/* Public dashboard statistics derived from the existing risk calculation and published ratings. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./risk-core.js'));
  else root.DashboardMetrics = factory(root.RiskCore);
})(globalThis, function (C) {
  'use strict';

  function sameScore(a, b) {
    return Math.abs(a - b) <= Number.EPSILON * 16 * Math.max(1, Math.abs(a), Math.abs(b));
  }

  function summarize(report, { count, thresholds, inputs, ratingTotals }) {
    const totals = new Map(ratingTotals?.map(([sheet, indicator, hazard, sum]) =>
      [sheet + '/' + indicator + '/' + hazard, sum]));
    let missingMin = 0;
    let missingMax = 0;
    const rows = report.rows.map((row) => {
      const groups = C.SHEET_ORDER.map((id) => {
        const indicators = C.SHEETS[id].indicators.map((indicator) => {
          const sum = inputs ? C.getRating(inputs, id, indicator.id, row.id)
            : totals.get(id + '/' + indicator.id + '/' + row.id) ?? 0;
          // An answered cell contributes an integer from 1 to 3. Aggregate sums bound the number of answers.
          missingMin += count - Math.min(count, sum);
          missingMax += count - Math.ceil(sum / 3);
          return { name: indicator.name, rating: sum ? sum / count : null };
        });
        return { id, indicators, available: indicators.some((indicator) => indicator.rating !== null) };
      });
      const available = groups.some((group) => group.available);
      return { ...row, groups, level: available ? C.riskLevel(row.risk, thresholds) : null, rank: null };
    });

    const ranked = rows.filter((row) => row.level).sort((a, b) => b.risk - a.risk);
    const counts = { low: 0, mid: 0, high: 0 };
    let leader;
    ranked.forEach((row, index) => {
      if (!leader || row.level !== leader.level || !sameScore(row.risk, leader.risk)) {
        leader = row;
        row.rank = index + 1;
      } else row.rank = leader.rank;
      counts[row.level]++;
    });
    return {
      rows, ranked, counts, missingMin, missingMax,
      highest: ranked.filter((row) => row.rank === 1),
      lowest: ranked.filter((row) => row.rank === leader?.rank),
    };
  }

  function contributions(indices) {
    let total = 0;
    const steps = C.SHEET_ORDER.map((id) => {
      const { short, sign } = C.SHEETS[id];
      const value = indices[id] * C.COMPONENT_WEIGHT * sign;
      const start = total;
      total += value;
      return { id, label: short, start, end: total, value };
    });
    return sameScore(total, indices.risk) ? steps : null;
  }

  function rangePosition(value, min, max) {
    return (Math.min(max, Math.max(min, value)) - min) / (max - min);
  }

  function countAreas(areas) {
    return new Set(areas.flatMap((area) => {
      if (area.soum_id) return ['soum/' + area.soum_id];
      if (area.aimag) return ['aimag/' + area.aimag];
      return [];
    })).size;
  }

  return { summarize, contributions, sameScore, rangePosition, countAreas };
});
