import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import { siteFiles } from '../scripts/site-files.mjs';

const require = createRequire(import.meta.url);
const C = require('../src/risk-core.js');
const M = require('../src/dashboard-metrics.js');
const P = require('../src/public-data.js');

const weights = [
  [10, 8, 8, 7],
  [5, 5, 2, 2, 2, 2, 3, 1, 2, 3, 3, 3],
  [3, 3, 3, 2, 1, 2, 2, 1, 1, 2, 2, 2, 2, 2, 2],
  [1, 1, 2, 2, 1, 1, 1, 1, 2, 1, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1],
];
assert.deepEqual(C.SHEET_ORDER.map((id) => C.SHEETS[id].indicators.map(({ weight }) => weight)), weights);
assert.equal(C.COMPONENT_WEIGHT, 0.33);
assert.equal(C.HAZARDS.length, 9);

const a = C.emptyInputs(), b = C.emptyInputs();
const expectedA = C.HAZARDS.map(() => [0, 0, 0, 0]);
const expectedB = C.HAZARDS.map(() => [0, 0, 0, 0]);
const totals = [];
C.SHEET_ORDER.forEach((sheet, s) => {
  C.SHEETS[sheet].indicators.forEach(({ id }, i) => {
    a[sheet][id] = {};
    b[sheet][id] = {};
    C.HAZARDS.forEach(({ id: hazard }, j) => {
      const first = (s + i + j) % 4;
      const second = (2 * s + 3 * i + j + 1) % 4;
      if (first) a[sheet][id][hazard] = first;
      if (second) b[sheet][id][hazard] = second;
      expectedA[j][s] += first * weights[s][i];
      expectedB[j][s] += second * weights[s][i];
      if (first + second) totals.push([sheet, id, hazard, first + second]);
    });
  });
});

const precise = (observed, expected) => assert.ok(Math.abs(observed - expected) < 1e-10, observed + ' != ' + expected);
const risk = ([hazard, exposure, vulnerability, capacity]) => (hazard + exposure + vulnerability - capacity) * 0.33;
const expectedMean = expectedA.map((row, i) => row.map((value, j) => (value + expectedB[i][j]) / 2));
for (const [actual, expected] of [[C.compute(a), expectedA], [C.compute(b), expectedB], [C.computeAverage(totals, 2), expectedMean]]) {
  actual.rows.forEach((row, i) => {
    assert.equal(row.id, C.HAZARDS[i].id);
    for (const [component, j] of C.SHEET_ORDER.map((id, j) => [id, j])) precise(row[component], expected[i][j]);
    precise(row.risk, risk(expected[i]));
  });
  C.SHEET_ORDER.forEach((component, j) => precise(actual.idx[component], expected.reduce((sum, row) => sum + row[j], 0) / 9));
  precise(actual.idx.risk, expected.reduce((sum, row) => sum + risk(row), 0) / 9);
  const ranked = [...actual.rows].sort((x, y) => y.risk - x.risk);
  assert.deepEqual(ranked.map((row) => row.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  precise(M.contributions(actual.idx).at(-1).end, actual.idx.risk);
}

const bands = C.defaultThresholds();
for (const [boundary, below, at] of [[bands[0], 'low', 'mid'], [bands[1], 'mid', 'high']]) {
  assert.equal((boundary - 0.000001).toFixed(2), boundary.toFixed(2));
  assert.equal(C.riskLevel(boundary - 0.000001, bands), below);
  assert.equal(C.riskLevel(boundary, bands), at);
  assert.equal(C.riskLevel(boundary + 0.000001, bands), at);
}

const zero = C.emptyInputs();
zero.hazard.freq = { wildfire: 1 };
for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']) zero.capacity[id] = { wildfire: 1 };
assert.equal(C.compute(zero).rows[0].risk, 0);
const record = {
  id: 'published', created_at: '2025-10-01T16:05:00+00:00', area: '   =example("текст")',
  year: null, soum_id: '18107', aimag: 'Завхан', soum_name: 'Асгат', methodology_id: 'excel-v1',
  inputs: { ...zero, private: { identifier: 5 } }, thresholds: null, owner_id: 'restricted',
  profile_id: 'restricted', email: 'restricted', access_token: 'restricted',
};
const publicRecord = P.snapshot(record);
assert.equal(P.supported(record), true);
assert.equal(P.supported({ ...record, methodology_id: 'different' }), false);
assert.deepEqual(Object.keys(publicRecord).sort(), [
  'aimag', 'area', 'id', 'inputs', 'methodologyId', 'publishedAt', 'soumId', 'soumName', 'thresholds', 'year',
]);
assert.deepEqual(publicRecord.inputs, zero);
assert.equal(P.publicationTime(record.created_at), '2025.10.02 00:05');
const wildfireCsv = P.assessmentsCsv([record], 'wildfire');
assert.equal(wildfireCsv.codePointAt(0), 0xfeff);
assert.match(wildfireCsv, /"'   =example\(""текст""\)"/u);
assert.match(wildfireCsv, /,"0","Бага","1","Тооцоолсон"\r\n$/u);
assert.doesNotMatch(wildfireCsv, /restricted|Объектын/u);
assert.match(P.assessmentsCsv([record], 'flood'), /,"Үер",,,,,,,,"Мэдээлэлгүй"\r\n$/u);
assert.match(P.assessmentsCsv([{ ...record, methodology_id: 'different' }], 'wildfire'),
  /,"Ой, хээрийн түймэр",,,,,,,,"Арга зүйн тооцоо байхгүй"\r\n$/u);
assert.equal(P.csv([[-33.660000000000004, '@sample', 'Ой, хээр']]),
  '\uFEFF"-33.660000000000004","\'@sample","Ой, хээр"\r\n');

const second = { ...record, id: 'second', year: 2024, methodology_id: 'different', created_at: '2026-01-01T00:00:00+00:00' };
assert.deepEqual(P.publishedMetadata([record, second]), {
  count: 2, areaCount: 1, years: [2024], undated: 1, methods: ['different', 'excel-v1'], latest: second.created_at,
});

assert.equal(P.methodLabel(record.methodology_id), 'Индикаторын аргачлал');
const sample = [record, second, { ...second, id: 'third', year: 2025 }, { ...second, id: 'fourth' }];
const mockClient = {
  from(table) {
    let data = sample;
    return {
      select() { return this; },
      order(field) { data = [...data].sort((a, b) => a[field].localeCompare(b[field])); return this; },
      limit() { return this; },
      gt(field, value) { data = data.filter(row => row[field] > value); return this; },
      eq(field, value) { data = data.filter(row => row[field] === value); return this; },
      in(field, values) { data = data.filter(row => values.includes(row[field])); return this; },
      then(resolve) { resolve({ data: table === 'assessments' ? data : data.slice(0, 2) }); },
    };
  },
};
assert.deepEqual(await P.publishedYears(mockClient), [2025, 2024]);
const filtered = await P.readRecords(mockClient, { year: 2024, soum: record.soum_id }, { inputs: true });
assert.deepEqual(filtered.map(row => row.id), ['fourth', 'second']);
assert.equal((await P.readRecords(mockClient, { year: 2024, aimag: 'Бусад' })).length, 0);
const yearTotals = P.averageData([...filtered, { inputs: C.emptyInputs() }]);
assert.equal(yearTotals.count, 3);
assert.equal(C.computeAverage(yearTotals.rating_totals, yearTotals.count).rows[0].hazard, 20 / 3);

const library = { window: { RiskCore: C, PublicData: P } };
const librarySource = await readFile(new URL('../src/assessments.js', import.meta.url), 'utf8');
runInNewContext(librarySource.replace('{ init };', '{ init, submission };'), library);
const submitYear = year => library.window.AssessmentLibrary.submission({ year, inputs: zero }, { id: '1', name: 'Сум', aimag: 'Аймаг' }).year;
assert.equal(submitYear(''), C.currentYear());
assert.equal(submitYear(null), C.currentYear());
assert.equal(submitYear('2024'), 2024);
assert.throws(() => submitYear('1999'), { field: 'year' });


// Check the deployment allowlist covers every relative runtime asset without including repository data.
for (const page of ['index.html', 'admin.html']) {
  assert.ok(siteFiles.includes(page));
  const html = await readFile(new URL('../' + page, import.meta.url), 'utf8');
  for (const [, asset] of html.matchAll(/<(?:script|link)\b[^>]+?(?:src|href)="([^"]+)"/g)) {
    assert.ok(siteFiles.includes(asset), asset);
  }
  assert.match(html, /type="password"/);
  assert.match(html, /<title>[^<]*Гамшгийн эрсдэлийн ерөнхий үнэлгээ<\/title>/u);
  if (page === 'index.html') {
    assert.match(html, /Үнэлгээ хийлгэх/u);
    assert.doesNotMatch(html, /id="(?:show-areas|geography-page)"/);
    assert.ok(html.indexOf('id="assessment-aimag"') < html.indexOf('id="assessment-soum"'));
  }
}
assert.ok(!siteFiles.some((name) => name.includes('geography')));
assert.ok(!siteFiles.some((name) => /(?:^|\/)(?:keys|tests|supabase|\.env)(?:\/|$)/.test(name)));
const config = { window: {} };
runInNewContext(await readFile(new URL('../src/supabase-config.js', import.meta.url), 'utf8'), config);
assert.deepEqual(Object.keys(config.window.RISK_SURVEY_SUPABASE).sort(), ['publishableKey', 'url']);
assert.ok(config.window.RISK_SURVEY_SUPABASE.publishableKey.startsWith('sb_publishable_'));

// A sleeping hosted API should wake before a paid chat request is made.
const assistantScript = await readFile(new URL('../src/assistant.js', import.meta.url), 'utf8');
function chatNode() {
  return {
    children: [], value: '', textContent: '', classList: { toggle(name, value) { this[name] = value; } },
    querySelectorAll: () => [], addEventListener(type, handler) { this['on' + type] = handler; }, focus() {},
    append(...items) { for (const item of items) { this.children.push(item); if (typeof item === 'object') item.parent = this; } },
    remove() { this.parent.children = this.parent.children.filter((item) => item !== this); },
    hasChildNodes() { return Boolean(this.children.length); },
  };
}
async function runHostedChat(fetch, openFirst = false, direct = false) {
  const nodes = new Map();
  const document = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, chatNode());
      return nodes.get(id);
    },
    createElement: chatNode,
  };
  const window = { RISK_SURVEY_ASSISTANT_URL: 'https://api.example.test' };
  if (direct) {
    delete window.RISK_SURVEY_ASSISTANT_URL;
    document.currentScript = { dataset: { direct: 'true' } };
  }
  runInNewContext(assistantScript, {
    document, window, fetch, AbortController, URL,
    location: new URL(direct ? 'https://api.example.test/' : 'https://ersdel.github.io/risk-survey/'),
    setTimeout: (callback, delay) => delay === 3000 ? setTimeout(callback, 0) : undefined,
    clearTimeout,
  });
  if (openFirst) document.getElementById('show-assistant').onclick();
  document.getElementById('assistant-question').value = 'Сайт ямар зорилготой вэ?';
  const submit = document.getElementById('assistant-form').onsubmit({ preventDefault() {} });
  const statusClasses = document.getElementById('assistant-status').classList;
  assert.equal(statusClasses['assistant-loading'], true);
  await submit;
  assert.equal(statusClasses['assistant-loading'], false);
  return nodes;
}
const requests = [];
const chatNodes = await runHostedChat(async (url, options) => {
  requests.push([url, options.method || 'GET']);
  if (requests.length === 1) throw new TypeError('Hosting instance is sleeping');
  if (requests.length === 2) return { ok: true, json: async () => ({ ready: true }) };
  assert.equal(options.method, 'POST');
  return { ok: true, json: async () => ({ answer: 'Судалгааны үнэлгээний сайт.', sources: [] }) };
});
assert.deepEqual(requests, [
  ['https://api.example.test/health', 'GET'],
  ['https://api.example.test/health', 'GET'],
  ['https://api.example.test/chat', 'POST'],
]);
assert.equal(chatNodes.get('assistant-messages').children.length, 2);
assert.equal(chatNodes.get('assistant-status').children[1].href, 'https://api.example.test/');
const directRequests = [];
const directChat = await runHostedChat(async (url, options) => {
  directRequests.push([url, options.method]);
  return { ok: true, json: async () => ({ answer: 'Хариулт' }) };
}, false, true);
assert.deepEqual(directRequests, [['https://api.example.test/chat', 'POST']]);
assert.equal(directChat.get('assistant-messages').children.length, 2);
const startup = [];
await runHostedChat(async (url, options) => {
  startup.push(options.method || 'GET');
  if (startup.length === 1) return { ok: false, status: 502 };
  return { ok: true, json: async () => ({ ready: true, answer: 'Хариулт' }) };
}, true);
assert.deepEqual(startup, ['GET', 'GET', 'POST']);
const notReady = await runHostedChat(async (url) => {
  assert.equal(url, 'https://api.example.test/health');
  return { ok: true, json: async () => ({ ready: false }) };
});
assert.match(notReady.get('assistant-status').textContent, /API түлхүүр/);
assert.equal(notReady.get('assistant-messages').children.length, 0);

// Older installations retire their legacy cache and unregister their service worker.
const events = {}, retired = [];
runInNewContext(await readFile(new URL('../sw.js', import.meta.url), 'utf8'), {
  self: {
    addEventListener: (type, handler) => { events[type] = handler; },
    skipWaiting: async () => { retired.push('skip'); },
    registration: { unregister: async () => { retired.push('unregister'); } },
  },
  caches: { delete: async (name) => { retired.push(name); } },
});
for (const type of ['install', 'activate']) {
  let pending;
  events[type]({ waitUntil: (value) => { pending = value; } });
  await pending;
}
assert.deepEqual(retired, ['skip', 'sos-v1', 'unregister']);
console.log('production readiness checks OK');
