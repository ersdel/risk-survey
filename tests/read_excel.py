import json, sys, openpyxl
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
e = wb['Эрсдэл']; cols = 'BCDEFGHIJ'
g = lambda ws, c: ws[c].value
out = {
 'hazard': [e[f'{c}4'].value for c in cols], 'exposure': [e[f'{c}5'].value for c in cols],
 'vuln': [e[f'{c}6'].value for c in cols], 'cap': [e[f'{c}7'].value for c in cols],
 'risk': [e[f'{c}8'].value for c in cols],
 'idx': {'hazard': wb['Аюулын үнэлгээ']['P1'].value, 'exposure': wb['Өртөнгийн үнэлгээ']['J1'].value,
         'vulnerability': wb['Эмзэг байдлын үнэлгээ']['W8'].value, 'capacity': wb['Гамшгаас хамгаалах чадавхи']['H1'].value,
         'risk': e['F1'].value}}
json.dump(out, open(sys.argv[2], 'w'))
