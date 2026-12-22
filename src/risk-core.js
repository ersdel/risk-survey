/* Гамшгийн эрсдэлийн ерөнхий үнэлгээ — өгөгдлийн бүтэц ба тооцооллын цөм.
   Excel-ийн (Хавсралт А, Б, В, Г + "Эрсдэл" хуудас) томьёог яг дагана.
   Браузер болон Node.js дээр ажиллана. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RiskCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Excel: Эрсдэл!B8 = (A*0.33 + Ө*0.33 + Э*0.33) - Ч*0.33
  const COMPONENT_WEIGHT = 0.33;

  const HAZARDS = [
    { id: 'wildfire', name: 'Ой, хээрийн түймэр' },
    { id: 'objfire', name: 'Объектын түймэр' },
    { id: 'epizootic', name: 'Малын халдварт өвчин' },
    { id: 'storm', name: 'Хүчтэй салхи шуурга' },
    { id: 'dzud', name: 'Зуд' },
    { id: 'drought', name: 'Ган' },
    { id: 'flood', name: 'Үер' },
    { id: 'water', name: 'Усны осол' },
    { id: 'quake', name: 'Газар хөдлөлт' },
  ];

  const L = (hi, mid, lo) => ({ 3: hi, 2: mid, 1: lo });
  const PCT = L('80 хувиас дээш', '50–80 хувь', '50 хүртэл хувь');
  const EXPO = L('60-аас дээш хувь', '20–59 хувь', '19 хүртэлх хувь');

  const SHEETS = {
    hazard: {
      id: 'hazard', short: 'Аюул', title: 'Аюулын үнэлгээ', appendix: 'Хавсралт А',
      scaleNames: { 3: 'Их', 2: 'Дунд', 1: 'Бага' },
      indexLabel: 'Аюулын индекс', sign: +1,
      indicators: [
        { id: 'freq', group: 'Давтамж', name: 'Аюулын тохиолдох давтамж', weight: 10,
          levels: L('Сард 1 буюу түүнээс дээш', '1–5 жилд 1 буюу түүнээс дээш', '5-аас дээш жилд 1') },
        { id: 'scope', group: 'Хамрах хүрээ', name: 'Аюул нутаг дэвсгэрийг хамрах байдал', weight: 8,
          levels: L('60 хувиас дээш', '30–60 хувь', '30 хувь хүртэл') },
        { id: 'duration', group: 'Үргэлжлэх хугацаа', name: 'Аюулын үргэлжлэх хугацаа', weight: 8,
          levels: L('7 хоногоос дээш', '1–7 хоног', '1 хоног хүртэл') },
        { id: 'predict', group: 'Эрт зарлан мэдээлэх боломж', name: 'Аюулыг урьдчилан таамаглах боломж', weight: 7,
          levels: L('Боломжгүй', 'Боломж дунд', 'Боломж ихтэй') },
      ],
    },
    exposure: {
      id: 'exposure', short: 'Өртөнгө', title: 'Өртөнгийн үнэлгээ', appendix: 'Хавсралт Б',
      scaleNames: { 3: 'Их', 2: 'Дунд', 1: 'Бага' },
      indexLabel: 'Өртөнгийн индекс', sign: +1,
      note: 'Өртөнгийн хувь: тухайн аюулд өртөх хүн ам, эд хөрөнгө, салбарын хувь.',
      indicators: [
        { id: 'pop_life', group: 'Хүн ам', name: 'Иргэдийн амь нас, эрүүл мэндийн өртөх байдал', weight: 5, levels: EXPO },
        { id: 'pop_prop', group: 'Хүн ам', name: 'Иргэдийн эд хөрөнгө өртөх байдал', weight: 5, levels: EXPO },
        { id: 'env_forest', group: 'Хүрээлэн буй орчин', name: 'Ой, ургамлан бүрхэвчийн өртөх байдал', weight: 2, levels: EXPO },
        { id: 'env_wsa', group: 'Хүрээлэн буй орчин', name: 'Ус, хөрс, агаар өртөх байдал', weight: 2, levels: EXPO },
        { id: 'eco_agri', group: 'Эдийн засаг', name: 'Газар тариалангийн салбарын өртөх байдал', weight: 2, levels: EXPO },
        { id: 'eco_ind', group: 'Эдийн засаг', name: 'Үйлдвэрлэл, үйлчилгээ', weight: 2, levels: EXPO },
        { id: 'eco_herd', group: 'Эдийн засаг', name: 'МАА-н салбарын өртөх байдал', weight: 3, levels: EXPO },
        { id: 'eco_mine', group: 'Эдийн засаг', name: 'Уул уурхайн салбарын өртөх байдал', weight: 1, levels: EXPO },
        { id: 'inf_water', group: 'Дэд бүтэц', name: 'Усан хангамж', weight: 2, levels: EXPO },
        { id: 'inf_comm', group: 'Дэд бүтэц', name: 'Холбоо', weight: 3, levels: EXPO },
        { id: 'inf_power', group: 'Дэд бүтэц', name: 'Цахилгаан', weight: 3, levels: EXPO },
        { id: 'inf_road', group: 'Дэд бүтэц', name: 'Зам, гүүр', weight: 3, levels: EXPO },
      ],
    },
    vulnerability: {
      id: 'vulnerability', short: 'Эмзэг байдал', title: 'Эмзэг байдлын үнэлгээ', appendix: 'Хавсралт В',
      scaleNames: { 3: 'Их', 2: 'Дунд', 1: 'Бага' },
      indexLabel: 'Эмзэг байдлын индекс', sign: +1,
      indicators: [
        { id: 'v_density', group: 'Хүн амын эмзэг байдал', name: 'Хүн амын нягтрал', unit: 'хүн/км²', weight: 3,
          levels: L('100-аас их', '1–100 хүртэл', '1-ээс бага') },
        { id: 'v_housing', group: 'Хүн амын эмзэг байдал', name: 'Орон, байрны эмзэг байдал', unit: 'сүйдлэх магадлал', weight: 3,
          levels: L('Сүйдлэх магадлал их', 'Сүйдлэх магадлал дунд', 'Сүйдлэх магадлал бага') },
        { id: 'v_unemp', group: 'Нийгмийн эмзэг байдал', name: 'Ажилгүйдэл, ядуурал', unit: 'ажилгүйдлийн хувь', weight: 3,
          levels: L('5.6%-аас их', '5.6%', '5.6%-аас бага') },
        { id: 'v_herder', group: 'Нийгмийн эмзэг байдал', name: 'Малчин өрхийн амьжиргааны түвшин', unit: 'сумын өрхийн сарын дундаж орлого', weight: 2,
          levels: L('300,000 төгрөг хүртэл', '300,000–900,000 төгрөг', '900,000 төгрөгөөс дээш') },
        { id: 'v_forest', group: 'Хүрээлэн буй орчны эмзэг байдал', name: 'Ой, ургамлан бүрхэвчийн эмзэг байдал', unit: 'газар нутгийн өртөж хохирох хувь', weight: 1,
          levels: L('Их', 'Дунд', 'Бага') },
        { id: 'v_pasture', group: 'Хүрээлэн буй орчны эмзэг байдал', name: 'Бэлчээрийн доройтол', unit: 'ургамлын арив, бодгаль хоорондын зай, см', weight: 2,
          levels: L('40-өөс их (сийрэг)', '21–40 (элбэг)', '20 хүртэл (маш элбэг)') },
        { id: 'v_watersoil', group: 'Хүрээлэн буй орчны эмзэг байдал', name: 'Ус, хөрсний эмзэг байдал', unit: 'ширгэх, татрах / элэгдэх магадлал', weight: 2,
          levels: L('Магадлал их', 'Магадлал дунд', 'Магадлал бага') },
        { id: 'v_landuse', group: 'Хүрээлэн буй орчны эмзэг байдал', name: 'Газар ашиглалт', unit: 'газар ашиглалтын байдал', weight: 1,
          levels: L('Муу', 'Дунд', 'Сайн') },
        { id: 'v_grazing', group: 'Хүрээлэн буй орчны эмзэг байдал', name: 'Бэлчээрийн нөөц', unit: 'бэлчээрийн даац хэтрэлтийн хувь', weight: 1,
          levels: L('Их даац хэтэрсэн', 'Дунд, бэлчээр хүрэлцээтэй', 'Бага, бэлчээрийн нөөцтэй') },
        { id: 'v_local', group: 'Эдийн засгийн эмзэг байдал', name: 'Орон нутгийн нөөц', unit: 'Засгийн газрын тогтоосон хэмжээнээс', weight: 2,
          levels: L('50 хүртэл хувийг бэлтгэсэн', '50–80 хувийг бэлтгэсэн', '80-аас дээш хувийг бэлтгэсэн') },
        { id: 'v_diverse', group: 'Эдийн засгийн эмзэг байдал', name: 'Эдийн засгийн олон талт байдал', unit: 'амьжиргааны нэг эх үүсвэртэй өрхийн хувь', weight: 2, levels: L('80 хувиас дээш', '50–80 хувь', '50 хүртэл хувь') },
        { id: 'v_water', group: 'Дэд бүтцийн эмзэг байдал', name: 'Усан хангамжийн эмзэг байдал', unit: 'усаар гачигдах магадлал', weight: 2, levels: PCT },
        { id: 'v_comm', group: 'Дэд бүтцийн эмзэг байдал', name: 'Холбооны эмзэг байдал', unit: 'тасалдах магадлал', weight: 2, levels: PCT },
        { id: 'v_power', group: 'Дэд бүтцийн эмзэг байдал', name: 'Цахилгааны эмзэг байдал', unit: 'тасалдах магадлал', weight: 2, levels: PCT },
        { id: 'v_road', group: 'Дэд бүтцийн эмзэг байдал', name: 'Зам, гүүрийн эмзэг байдал', unit: 'хаагдах магадлал', weight: 2, levels: PCT },
      ],
    },
    capacity: {
      id: 'capacity', short: 'Чадавх', title: 'Гамшгаас хамгаалах чадавхын үнэлгээ', appendix: 'Хавсралт Г',
      scaleNames: { 3: 'Сайн', 2: 'Дунд', 1: 'Муу' },
      indexLabel: 'Чадавхын индекс', sign: -1,
      note: 'Чадавх нь эрсдэлийг бууруулдаг тул эрсдэлийн томьёонд хасагдана.',
      indicators: [
        ['Институцийн чадавх ба менежмент', 'Эрсдэлийн менежмент / гамшгаас хамгаалах удирдлага', 1],
        ['Институцийн чадавх ба менежмент', 'Эрсдэлийн зураг', 1],
        ['Институцийн чадавх ба менежмент', 'Гамшгаас хамгаалах төлөвлөгөө', 2],
        ['Институцийн чадавх ба менежмент', 'Зарлан мэдээлэх систем', 2],
        ['Институцийн чадавх ба менежмент', 'Институцийн чадавх', 1],
        ['Институцийн чадавх ба менежмент', 'Харилцан ажиллагаа', 1],
        ['Төлөвлөлт, инженерийн арга хэмжээ', 'Газар ашиглалт, төлөвлөлт', 1],
        ['Төлөвлөлт, инженерийн арга хэмжээ', 'Аюулын сөрөг нөлөөллийг бууруулахад чиглэсэн хийц бүтээц барих, хүчитгэх байдал', 1],
        ['Төлөвлөлт, инженерийн арга хэмжээ', 'Урьдчилан сэрэмжлүүлэх бүтэц', 2],
        ['Төлөвлөлт, инженерийн арга хэмжээ', 'Байгаль орчны менежмент', 1],
        ['Нийгмийн чадавх', 'Олон нийтийг мэдээлэлжүүлэх хөтөлбөр', 2],
        ['Нийгмийн чадавх', 'Сургуулийн сургалтын төлөвлөгөө', 2],
        ['Нийгмийн чадавх', 'Гамшгаас хамгаалах сургалт', 2],
        ['Нийгмийн чадавх', 'Олон нийтийн оролцоо', 2],
        ['Нийгмийн чадавх', 'Гамшгаас хамгаалах сайн дурын бүлэг', 2],
        ['Эдийн засгийн чадавх', 'Орон нутгийн гамшгийн нөөц', 2],
        ['Эдийн засгийн чадавх', 'Улсын гамшгийн нөөцийг ашиглах боломж', 1],
        ['Эдийн засгийн чадавх', 'Олон улсын гамшгийн нөөцийг ашиглах боломж', 1],
        ['Эдийн засгийн чадавх', 'Эд хөрөнгийн даатгал', 1],
        ['Эдийн засгийн чадавх', 'Малын даатгал', 1],
        ['Эдийн засгийн чадавх', 'Газар тариалангийн даатгал', 1],
        ['Эдийн засгийн чадавх', 'Эмзэг байдлыг бууруулах зээл', 1],
        ['Эдийн засгийн чадавх', 'Сэргээн босгох зээл', 1],
        ['Эдийн засгийн чадавх', 'Эрсдэлийг бууруулах олон нийтийн ажил', 1],
      ].map(([group, name, weight], i) => ({
        id: 'c' + (i + 1), group, name, weight, levels: L('Сайн', 'Дунд', 'Муу'),
      })),
    },
  };
  const SHEET_ORDER = ['hazard', 'exposure', 'vulnerability', 'capacity'];

  /** Хоосон ввод: ratings[sheetId][indicatorId][hazardId] = 1|2|3 */
  function emptyInputs() {
    const r = {};
    for (const sid of SHEET_ORDER) r[sid] = {};
    return r;
  }

  function getRating(inputs, sid, iid, hid) {
    const v = inputs && inputs[sid] && inputs[sid][iid] && inputs[sid][iid][hid];
    return v === 1 || v === 2 || v === 3 ? v : 0; // хоосон нүд = 0 (Excel-тэй адил)
  }

  /** Нэг аюулын нэг үнэлгээний нийт оноо = Σ(жин × зэрэглэл) */
  function sheetTotal(inputs, sid, hid) {
    return weightedTotal(sid, (id) => getRating(inputs, sid, id, hid));
  }

  function weightedTotal(sid, rating) {
    return SHEETS[sid].indicators.reduce((sum, ind) => sum + ind.weight * rating(ind.id), 0);
  }

  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

  function compute(inputs) {
    return computeTotals((sid, hid) => sheetTotal(inputs, sid, hid));
  }

  function computeAverage(ratingTotals, count) {
    const totals = emptyInputs();
    for (const [sid, iid, hid, sum] of ratingTotals) (totals[sid][iid] ??= {})[hid] = sum;
    return computeTotals((sid, hid) => weightedTotal(sid, (iid) => totals[sid][iid]?.[hid] ?? 0) / count);
  }

  function computeTotals(total) {
    const rows = HAZARDS.map((h) => {
      const hazard = total('hazard', h.id);
      const exposure = total('exposure', h.id);
      const vulnerability = total('vulnerability', h.id);
      const capacity = total('capacity', h.id);
      const risk = (hazard * COMPONENT_WEIGHT + exposure * COMPONENT_WEIGHT + vulnerability * COMPONENT_WEIGHT) - capacity * COMPONENT_WEIGHT;
      return { id: h.id, name: h.name, hazard, exposure, vulnerability, capacity, risk };
    });
    const idx = {
      hazard: mean(rows.map((r) => r.hazard)),
      exposure: mean(rows.map((r) => r.exposure)),
      vulnerability: mean(rows.map((r) => r.vulnerability)),
      capacity: mean(rows.map((r) => r.capacity)),
    };
    idx.risk = (idx.hazard * COMPONENT_WEIGHT + idx.exposure * COMPONENT_WEIGHT + idx.vulnerability * COMPONENT_WEIGHT) - idx.capacity * COMPONENT_WEIGHT;
    const order = [...rows].sort((a, b) => b.risk - a.risk);
    rows.forEach((r) => { r.rank = order.indexOf(r) + 1; });
    return { rows, idx };
  }

  /** Бөглөлтийн явц: {filled, total} */
  function progress(inputs, sid) {
    const inds = sid ? SHEETS[sid].indicators : null;
    let filled = 0, total = 0;
    for (const s of sid ? [sid] : SHEET_ORDER) {
      for (const ind of SHEETS[s].indicators) {
        for (const h of HAZARDS) { total++; if (getRating(inputs, s, ind.id, h.id)) filled++; }
      }
    }
    return { filled, total };
  }

  /** Эрсдэлийн онолын хамгийн бага/их утга (бүх зэрэглэл 1 ба чадавх 3 → min; бүх зэрэглэл 3 ба чадавх 1 → max) */
  function riskRange() {
    const w = weightSum;
    const min = (w('hazard') + w('exposure') + w('vulnerability')) * 1 * COMPONENT_WEIGHT - w('capacity') * 3 * COMPONENT_WEIGHT;
    const max = (w('hazard') + w('exposure') + w('vulnerability')) * 3 * COMPONENT_WEIGHT - w('capacity') * 1 * COMPONENT_WEIGHT;
    return { min, max };
  }
  /** Анхдагч босго: онолын хүрээг гурав хуваана → [бага/дунд хил, дунд/их хил] */
  function defaultThresholds() {
    const { min, max } = riskRange();
    const r = (x) => Math.round(x * 10) / 10;
    return [r(min + (max - min) / 3), r(min + 2 * (max - min) / 3)];
  }
  /** 'low' | 'mid' | 'high' */
  function riskLevel(value, th) {
    const t = th && th.length === 2 ? th : defaultThresholds();
    return value < t[0] ? 'low' : value < t[1] ? 'mid' : 'high';
  }

  function weightSum(sid) { return SHEETS[sid].indicators.reduce((s, i) => s + i.weight, 0); }

  const currentYear = () => Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Ulaanbaatar' }).format(new Date()));

  return { currentYear, COMPONENT_WEIGHT, HAZARDS, SHEETS, SHEET_ORDER, emptyInputs, getRating, sheetTotal, compute, computeAverage, progress, weightSum, riskRange, defaultThresholds, riskLevel };
});
