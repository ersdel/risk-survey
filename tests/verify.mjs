// Excel (LibreOffice-оор дахин тооцсон) ба JS цөмийн дүнг харьцуулна.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const C = require('../src/risk-core.js');
const [casesPath, excelJsonPath] = process.argv.slice(2);
const cases = JSON.parse(fs.readFileSync(casesPath));
const excel = JSON.parse(fs.readFileSync(excelJsonPath)); // {risk:[9], idx:{...}}
const inputs = C.emptyInputs();
for (const sid of C.SHEET_ORDER) C.SHEETS[sid].indicators.forEach((ind, i) => { inputs[sid][ind.id] = cases[sid][i] || {}; });
const { rows, idx } = C.compute(inputs);
let bad = 0;
const cmp = (label, a, b) => { if (Math.abs(a - b) > 1e-9) { bad++; console.log('ЗАЛИЛТТАЙ', label, a, b); } };
rows.forEach((r, i) => { cmp('risk ' + r.name, r.risk, excel.risk[i]); cmp('hazard ' + r.name, r.hazard, excel.hazard[i]); cmp('exposure ' + r.name, r.exposure, excel.exposure[i]); cmp('vuln ' + r.name, r.vulnerability, excel.vuln[i]); cmp('cap ' + r.name, r.capacity, excel.cap[i]); });
for (const k of ['hazard', 'exposure', 'vulnerability', 'capacity']) cmp('idx ' + k, idx[k], excel.idx[k]);
cmp('idx risk', idx.risk, excel.idx.risk);
console.log(bad ? `АЛДАА: ${bad} зөрүү` : 'OK: бүх ' + (rows.length * 5 + 5) + ' утга Excel-тэй тохирч байна');
process.exit(bad ? 1 : 0);
