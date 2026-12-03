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
console.log('unit OK');

const r = C.riskRange(); const th = C.defaultThresholds();
assert.ok(Math.abs(r.max - 84.15) < 1e-9 && Math.abs(r.min + 0.99) < 1e-9);
assert.deepEqual([C.riskLevel(th[0] - 0.1, th), C.riskLevel(th[0], th), C.riskLevel(th[1], th)], ['low', 'mid', 'high']);
console.log('levels OK', th);

const S = createRequire(import.meta.url)('../src/sos-core.js');
assert.equal(S.cleanPhone(' 9911-2233 '), '99112233'); assert.equal(S.cleanPhone('+976 9911 2233'), '+97699112233'); assert.equal(S.cleanPhone('ab'), '');
assert.deepEqual(S.parseContacts('?to=99112233:Сумын ОБ,88001122,99112233,xx'), [{ phone: '99112233', name: 'Сумын ОБ' }, { phone: '88001122', name: '' }]);
assert.equal(S.fmtDMS(47.5, true), `47°30'0.0"N`); assert.equal(S.fmtDMS(-106.25, false), `106°15'0.0"W`);
const m = S.buildMessage({ lat: 47.923456, lng: 106.92, acc: 12.4, name: 'Бат', note: '2 хүн' });
assert.ok(m.includes('47.92346, 106.92') && m.includes('±12м') && m.includes('maps.google.com/?q=47.92346,106.92') && m.endsWith('Бат, 2 хүн'));
assert.ok(S.smsHref('99112233', 'a b&c', false).startsWith('sms:99112233?body=a%20b%26c') && S.smsHref('1', 'x', true).includes('&body='));
assert.deepEqual(['good', 'ok', 'bad', 'none'], [S.accuracyLevel(5), S.accuracyLevel(50), S.accuracyLevel(500), S.accuracyLevel(NaN)]);
console.log('sos OK');
