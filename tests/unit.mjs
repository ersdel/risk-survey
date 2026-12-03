// Excel-гүйгээр ажиллах хурдан шалгалт (CI-д ашиглана).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const C = createRequire(import.meta.url)('../src/risk-core.js');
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
