"""Excel-ийн хуулбарт санамсаргүй зэрэглэл бөглөж cases.json үүсгэнэ."""
import json, random, sys, openpyxl
src, out_xlsx, out_json, seed = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
random.seed(seed)
wb = openpyxl.load_workbook(src)
COLS = {
  'hazard': ('Аюулын үнэлгээ', range(9, 13), list('EFGHIJKLM')),
  'exposure': ('Өртөнгийн үнэлгээ', range(9, 21), list('DEFGHIJKL')),
  'vulnerability': ('Эмзэг байдлын үнэлгээ', range(16, 31), list('EFGHIJKLM')),
  'capacity': ('Гамшгаас хамгаалах чадавхи', range(9, 33), list('DEFGHIJLM')),
}
HZ = ['wildfire','objfire','epizootic','storm','dzud','drought','flood','water','quake']
cases = {}
for sid, (sheet, rows, cols) in COLS.items():
    ws = wb[sheet]; cases[sid] = {}
    for i, r in enumerate(rows):
        cases[sid][i] = {}
        for hz, c in zip(HZ, cols):
            v = random.choice([None, 1, 2, 3, 3, 2, 1])  # заримыг нь хоосон үлдээнэ
            ws[f'{c}{r}'] = v
            if v: cases[sid][i][hz] = v
json.dump(cases, open(out_json, 'w'))
wb.save(out_xlsx)
