// Excel-гүйгээр ажиллах хурдан шалгалт (CI-д ашиглана).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const C = require('../src/risk-core.js');
const M = require('../src/dashboard-metrics.js');
const G = require('../src/geography-data.js');
assert.deepEqual(C.SHEET_ORDER.map(C.weightSum), [33, 33, 30, 33]);
// Бүх нүд 3, чадавх 1 → гараар тооцсон утга
const inp = C.emptyInputs();
for (const s of C.SHEET_ORDER) for (const i of C.SHEETS[s].indicators) {
  inp[s][i.id] = {}; for (const h of C.HAZARDS) inp[s][i.id][h.id] = s === 'capacity' ? 1 : 3;
}
const { rows, idx } = C.compute(inp);
const expected = (99 + 99 + 90) * 0.33 - 33 * 0.33;
assert.ok(Math.abs(rows[0].risk - expected) < 1e-9);
assert.ok(Math.abs(idx.risk - expected) < 1e-9);
assert.equal(C.compute(C.emptyInputs()).idx.risk, 0);
const single = C.emptyInputs();
single.hazard.freq = { wildfire: 3 };
const singleReport = C.compute(single);
const average = C.computeAverage([['hazard', 'freq', 'wildfire', 3]], 2);
assert.equal(average.rows[0].hazard, singleReport.rows[0].hazard / 2);
assert.equal(average.rows[0].risk, singleReport.rows[0].risk / 2);
assert.equal(average.idx.risk, singleReport.idx.risk / 2);
assert.equal(average.rows[1].risk, 0);
console.log('unit OK');

const r = C.riskRange(); const th = C.defaultThresholds();
assert.ok(Math.abs(r.max - 84.15) < 1e-9 && Math.abs(r.min + 0.99) < 1e-9);
assert.deepEqual([C.riskLevel(th[0] - 0.1, th), C.riskLevel(th[0], th), C.riskLevel(th[1], th)], ['low', 'mid', 'high']);
console.log('levels OK', th);

const complete = M.summarize({ rows, idx }, { count: 1, inputs: inp, thresholds: th });
assert.deepEqual(complete.counts, { low: 0, mid: 0, high: 9 });
assert.deepEqual(complete.ranked.map((row) => row.rank), Array(9).fill(1));
assert.equal(complete.missingMax, 0);
assert.equal(complete.highest.length, 9);
assert.equal(complete.lowest.length, 9);

const partial = M.summarize(singleReport, { count: 1, inputs: single, thresholds: th });
assert.equal(partial.ranked.length, 1);
assert.equal(partial.ranked[0].id, 'wildfire');
assert.equal(partial.rows[1].level, null);
assert.equal(partial.rows[1].risk, singleReport.rows[1].risk);
assert.equal(partial.missingMin, C.progress(single).total - 1);
assert.equal(partial.missingMax, partial.missingMin);

const pooled = M.summarize(average, {
  count: 2, thresholds: th, ratingTotals: [['hazard', 'freq', 'wildfire', 3]],
});
assert.equal(pooled.ranked[0].groups[0].indicators[0].rating, 1.5);
assert.equal(pooled.missingMin, C.progress(single).total * 2 - 2);
assert.equal(pooled.missingMax, pooled.missingMin + 1);
assert.equal(M.summarize(C.compute(C.emptyInputs()), {
  count: 1, thresholds: th, inputs: C.emptyInputs(),
}).ranked.length, 0);

const mixed = C.emptyInputs();
mixed.hazard.freq = { wildfire: 3, objfire: 3, flood: 1, drought: 2 };
for (const indicator of C.SHEETS.capacity.indicators) mixed.capacity[indicator.id] = { storm: 3 };
const mixedReport = C.compute(mixed);
const mixedStats = M.summarize(mixedReport, { count: 1, inputs: mixed, thresholds: [4, 8] });
assert.deepEqual(mixedStats.ranked.map((row) => [row.id, row.rank, row.level]), [
  ['wildfire', 1, 'high'], ['objfire', 1, 'high'], ['drought', 3, 'mid'], ['flood', 4, 'low'], ['storm', 5, 'low'],
]);

for (const indices of [idx, singleReport.idx, average.idx, mixedReport.idx, mixedReport.rows[3]]) {
  const contributions = M.contributions(indices);
  assert.ok(contributions);
  assert.ok(M.sameScore(contributions.at(-1).end, indices.risk));
  assert.ok(M.sameScore(contributions[3].value, -indices.capacity * C.COMPONENT_WEIGHT));
}
assert.equal(M.contributions({ ...idx, risk: idx.risk + 1 }), null);
assert.equal(M.rangePosition(mixedReport.rows[3].risk, r.min, r.max), 0);
assert.equal(M.rangePosition(r.max + 1, r.min, r.max), 1);
assert.equal(M.countAreas([{ soum_id: '26407' }, { soum_id: '26407' }, { aimag: 'Баянхонгор' }, {}]), 2);
console.log('dashboard metrics OK');

const catalogue = [
  { id: '18107', aimag: 'Завхан', name: 'Асгат' },
  { id: '42204', aimag: 'Сүхбаатар', name: 'Асгат' },
  { id: '26407', aimag: 'Баянхонгор', name: 'Баянбулаг' },
];
const entry = (id, soum_id, year, day, methodology_id = 'excel-v1', area = '') => ({
  id, soum_id, year, area, methodology_id, created_at: '2026-12-' + day + 'T08:00:00+00:00',
});
const geography = G.index(catalogue, [
  entry('a', '18107', 2024, '01'), entry('b', '18107', 2024, '02'), entry('c', '18107', 2025, '03'),
  entry('d', '42204', 2024, '04'), entry('e', '42204', 2025, '05', 'other-method'),
  entry('f', null, null, '06', 'excel-v1', ' Завхан '),
  entry('g', null, 2023, '07', 'excel-v1', 'Асгат'),
]);
assert.equal(geography.unlocated, 1);
assert.equal(geography.rows.at(-1).aimag, 'Завхан');
assert.equal(G.filter(geography.rows, { period: 'undated' }).length, 1);
assert.deepEqual(G.coverage(catalogue, G.filter(geography.rows, { period: '2024' }), true), { assessed: 2, eligible: 3 });
assert.deepEqual(G.coverage(catalogue, geography.rows, false), { assessed: 2, eligible: null });

const places = G.directory(geography, {}, 'soum', geography.rows);
assert.equal(places.find((place) => place.key === '18107').records.length, 3);
assert.equal(places.find((place) => place.key === '42204').records.length, 2);
assert.equal(places.find((place) => place.key === '26407').records.length, 0);
const aimagPlaces = G.directory(geography, {}, 'aimag', geography.rows);
assert.equal(aimagPlaces.find((place) => place.key === 'Завхан').records.length, 4);
const zavkhan = G.filter(geography.rows, { soum: '18107' });
const sukhbaatar = G.filter(geography.rows, { soum: '42204' });
assert.deepEqual(G.comparableHistory(zavkhan, false).map(({ year, records }) => [year, records.length]), [[2024, 2], [2025, 1]]);
assert.deepEqual(G.comparableHistory(zavkhan, true).map(({ records }) => records[0].id), ['b', 'c']);
assert.deepEqual(G.comparableHistory(sukhbaatar, false), []);
assert.deepEqual(G.recordsForScore(sukhbaatar, true), []);

const geographyRatings = new Map(zavkhan.map((row) => [row.id, { inputs: single, thresholds: [4, 9] }]));
const placeAverage = G.snapshot(zavkhan, geographyRatings, false);
assert.ok(M.sameScore(placeAverage.overall, singleReport.idx.risk));
assert.ok(M.sameScore(placeAverage.hazards.get('wildfire').index, singleReport.rows[0].risk));
assert.equal(placeAverage.hazards.has('flood'), false);
assert.deepEqual(placeAverage.thresholds, th);
assert.deepEqual(G.snapshot(zavkhan, geographyRatings, true).thresholds, [4, 9]);
const changedFootprint = geography.rows.filter((row) => row.year != null && G.supported(row));
assert.deepEqual(G.comparableHistory(changedFootprint, false), []);
console.log('geographical analysis OK');
await import('./production-readiness.mjs');
