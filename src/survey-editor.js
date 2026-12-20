/* Guided editor for the existing workbook inputs and browser draft format. */
(function () {
  'use strict';

  const C = window.RiskCore;
  const KEY = 'risk-survey-v1';
  const STEPS = [
    { id: 'info', label: 'Ерөнхий мэдээлэл' },
    ...C.SHEET_ORDER.map((id) => ({ id, label: C.SHEETS[id].title })),
    { id: 'summary', label: 'Үр дүнг хянах' },
  ];
  const RATINGS = [3, 2, 1];
  const percent = new Intl.NumberFormat('mn-MN', { style: 'percent', maximumFractionDigits: 1 });
  const $ = (id) => document.getElementById(id);

  function init({ h, fmt, icon, tableRegion, download, reportView, levelNames }) {
    let state = { area: '', year: '', inputs: C.emptyInputs() };
    let step = 'info', layout = 'guided', hazard = C.HAZARDS[0].id;
    let validation, saveMessage;
    let draftKey, draftGeneration = 0, syncDraftFields = () => {};
    const view = $('view');
    const saveStatus = $('draft-save-status');
    const printReport = () => {
      selectStep('summary', false);
      $('draft-result-details').open = true;
      window.print();
    };

    function showSaveStatus(status, message) {
      saveMessage = message;
      saveStatus.dataset.state = status;
      if (saveStatus.textContent !== message) saveStatus.textContent = message;
      if ($('review-draft-status').textContent !== message) $('review-draft-status').textContent = message;
    }

    function load() {
      try {
        if (!draftKey) return showSaveStatus('empty', 'Ноорог хадгалахын тулд нэвтэрнэ үү.');
        let stored = JSON.parse(localStorage.getItem(draftKey) || 'null');
        let claimedLegacy = false;
        if (stored === null) {
          const legacy = JSON.parse(localStorage.getItem(KEY) || 'null');
          if (legacy?.inputs && typeof legacy.inputs === 'object' && !Array.isArray(legacy.inputs)
            && confirm('Энэ хөтөч дээр өмнөх бүртгэлгүй ноорог байна. Энэ ноорог таны судалгаа мөн бол өөрийн бүртгэлд сэргээх үү?')) {
            stored = legacy;
            claimedLegacy = true;
          }
        }
        if (stored === null) {
          showSaveStatus('empty', 'Энэ хөтөч дээр хадгалсан ноорог алга.');
        } else if (stored.inputs && typeof stored.inputs === 'object' && !Array.isArray(stored.inputs)) {
          state = Object.assign(state, stored, { inputs: Object.assign(C.emptyInputs(), stored.inputs) });
          showSaveStatus('saved', 'Энэ хөтөч дээр хадгалсан нооргийг сэргээв.');
          if (claimedLegacy && save()) localStorage.removeItem(KEY);
        } else showSaveStatus('error', 'Хөтөч дээрх нооргийг уншиж чадсангүй.');
      } catch {
        showSaveStatus('error', 'Хөтөч дээрх нооргийг уншиж чадсангүй.');
      }
    }

    function save() {
      if (!draftKey) return false;
      try {
        localStorage.setItem(draftKey, JSON.stringify(state));
        showSaveStatus('saved', 'Ноорог энэ хөтөч дээр хадгалагдсан.');
        return true;
      } catch {
        showSaveStatus('error', 'Нооргийг хөтөч дээр хадгалж чадсангүй. «JSON хадгалах» товчоор файл болгон хадгална уу.');
        return false;
      }
    }

    const countLabel = ({ filled, total }) => filled + ' / ' + total + ' хариулт';
    const completion = ({ filled, total }) => percent.format(filled / total);
    const thresholds = () => state.thresholds?.length === 2 ? state.thresholds : C.defaultThresholds();

    const tabs = STEPS.map(({ id, label }, i) => {
      const detail = h('span', { class: 'step-detail' });
      const button = h('button', {
        id: 'tab-' + id, type: 'button', role: 'tab', class: 'tab', 'aria-controls': 'survey-step-panel',
        onclick: () => selectStep(id),
        onkeydown: (event) => {
          const previous = (i + STEPS.length - 1) % STEPS.length;
          const next = (i + 1) % STEPS.length;
          const target = { ArrowDown: next, ArrowRight: next, ArrowUp: previous, ArrowLeft: previous, Home: 0, End: STEPS.length - 1 }[event.key];
          if (target === undefined) return;
          event.preventDefault();
          selectStep(STEPS[target].id, false);
          tabs[target].button.focus();
        },
      }, h('span', { class: 'step-number', 'aria-hidden': 'true' }, i + 1),
      h('span', {}, h('span', { class: 'step-name' }, label), detail));
      return { id, button, detail };
    });
    $('tabs').replaceChildren(...tabs.map(({ button }) => button));

    function updateProgress() {
      const progress = C.progress(state.inputs);
      $('draft-progress').max = progress.total;
      $('draft-progress').value = progress.filled;
      $('draft-progress-count').textContent = countLabel(progress);
      $('draft-progress-percent').textContent = completion(progress);
      for (const { id, button, detail } of tabs) {
        button.setAttribute('aria-selected', String(id === step));
        button.tabIndex = id === step ? 0 : -1;
        if (C.SHEETS[id]) {
          const section = C.progress(state.inputs, id);
          const remaining = section.total - section.filled;
          detail.textContent = countLabel(section) + (remaining ? ' · ' + remaining + ' дутуу' : ' · Бүрэн');
        } else if (id === 'info') {
          detail.textContent = state.area ? state.area : 'Байршил, судалгааны он';
        }
      }
    }

    function focus(target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    }

    function selectStep(next, moveFocus = true, targetHazard = C.HAZARDS[0].id) {
      if (step !== next) {
        step = next;
        hazard = targetHazard;
        render();
      }
      if (moveFocus) focus(next === 'info' ? $('survey-area-title') : $('survey-step-title'));
    }

    function stepActions() {
      const index = STEPS.findIndex(({ id }) => id === step);
      const prev = STEPS[index - 1], next = STEPS[index + 1];
      const go = (item, prefix, style) => item ? h('button', {
        type: 'button', class: style, onclick: () => selectStep(item.id),
      }, prefix, h('small', {}, item.label)) : null;
      $('survey-step-actions').replaceChildren(
        go(prev, 'Өмнөх хэсэг', 'survey-previous') ?? '',
        go(next, 'Дараах хэсэг', 'primary survey-next') ?? '',
      );
    }

    function render() {
      $('survey-step-panel').setAttribute('aria-labelledby', 'tab-' + step);
      $('survey-info').hidden = step !== 'info';
      $('survey-publish').hidden = step !== 'summary';
      if (step === 'info') view.replaceChildren();
      else if (step === 'summary') renderReview();
      else view.replaceChildren(sheetView(step));
      updateProgress();
      renderValidation();
      stepActions();
    }

    function rating(sid, iid, hid, value) {
      const sheet = state.inputs[sid] && typeof state.inputs[sid] === 'object' && !Array.isArray(state.inputs[sid])
        ? state.inputs[sid] : (state.inputs[sid] = {});
      const row = sheet[iid] && typeof sheet[iid] === 'object' && !Array.isArray(sheet[iid]) ? sheet[iid] : (sheet[iid] = {});
      if (value) row[hid] = value;
      else delete row[hid];
      save();
      clearValidation('answers');
      updateProgress();
      $('sheet-index-value').textContent = sheetIndex(sid);
    }

    function question(sid, indicator, hz) {
      const sheet = C.SHEETS[sid];
      const key = 'question-' + sid + '-' + indicator.id + '-' + hz.id;
      const current = C.getRating(state.inputs, sid, indicator.id, hz.id);
      const describedBy = [indicator.unit && key + '-unit', 'survey-hazard-name'].filter(Boolean).join(' ');
      const options = RATINGS.map((value) => {
        const label = sheet.scaleNames[value];
        const criterion = indicator.levels[value];
        return h('label', { class: 'answer-option', 'data-rating': value },
          h('input', {
            type: 'radio', name: key, value, checked: current === value,
            onchange: () => {
              rating(sid, indicator.id, hz.id, value);
              clear.hidden = false;
            },
          }),
          h('span', {}, h('strong', {}, value + ' · ' + label),
            criterion !== label ? h('span', { class: 'answer-criterion' }, criterion) : null));
      });
      const clear = h('button', { type: 'button', class: 'clear-answer', hidden: !current, onclick: () => {
        rating(sid, indicator.id, hz.id, 0);
        const selected = fieldset.querySelector('input:checked');
        options[0].querySelector('input').focus();
        if (selected) selected.checked = false;
        clear.hidden = true;
      } }, 'Хариултыг арилгах');
      const fieldset = h('fieldset', { class: 'survey-question', id: key, tabindex: '-1', 'aria-describedby': describedBy },
        h('legend', {}, indicator.name),
        h('div', { class: 'question-context muted' },
          indicator.unit ? h('span', { id: key + '-unit' }, indicator.unit) : null,
          h('span', {}, 'Жин ' + indicator.weight)),
        h('div', { class: 'answer-options' }, options), clear);
      return fieldset;
    }

    function matrixView(sid) {
      const sheet = C.SHEETS[sid];
      const weight = C.weightSum(sid);
      const header = h('thead', {}, h('tr', {}, h('th', { scope: 'col', class: 'name' }, 'Үзүүлэлт'),
        h('th', { scope: 'col', class: 'w' }, 'Жин'),
        C.HAZARDS.map((hz) => h('th', { scope: 'col', class: 'hazard-col' }, hz.name))));
      const body = h('tbody');
      let group;
      for (const ind of sheet.indicators) {
        if (group !== ind.group) {
          group = ind.group;
          body.append(h('tr', { class: 'grp' }, h('td', { colspan: C.HAZARDS.length + 2 }, group)));
        }
        const criteria = sid === 'capacity' ? null : h('details', { class: 'crit' },
          h('summary', {}, 'Зэрэглэлийн шалгуур'),
          h('ul', {}, RATINGS.map((value) => h('li', {}, value + ' (' + sheet.scaleNames[value] + '): ' + ind.levels[value]))));
        body.append(h('tr', {},
          h('th', { scope: 'row', class: 'name' }, ind.name, ind.unit ? h('div', { class: 'u' }, ind.unit) : null, criteria),
          h('td', { class: 'w' }, ind.weight),
          C.HAZARDS.map((hz) => {
            const current = C.getRating(state.inputs, sid, ind.id, hz.id);
            return h('td', { class: 'pick' }, h('select', {
              'aria-label': ind.name + ' — ' + hz.name, 'data-rating': current || null,
              onchange: (event) => {
                const value = Number(event.target.value);
                rating(sid, ind.id, hz.id, value);
                if (value) event.target.dataset.rating = value;
                else delete event.target.dataset.rating;
                updateTotals();
              },
            }, h('option', { value: 0 }, 'Бөглөөгүй'),
            RATINGS.map((value) => h('option', { value, selected: current === value }, value + ' ' + sheet.scaleNames[value]))));
          })));
      }
      const totals = C.HAZARDS.map(() => h('td', {}));
      const footer = h('tfoot', {}, h('tr', {}, h('td', {}, 'Нийт оноо'), h('td', { class: 'w' }, weight), totals));
      function updateTotals() {
        C.HAZARDS.forEach((hz, i) => { totals[i].textContent = C.sheetTotal(state.inputs, sid, hz.id); });
      }
      updateTotals();
      return h('div', {},
        h('p', { class: 'muted scroll-hint' }, 'Бусад аюулын баганыг харахын тулд хүснэгтийг хажуу тийш гүйлгэнэ үү.'),
        tableRegion(sheet.title, h('table', { class: 'grid' }, header, body, footer)));
    }

    function guidedView(sid) {
      const sheet = C.SHEETS[sid];
      const chooser = h('select', { id: 'survey-hazard', onchange: () => showHazard(chooser.value) },
        C.HAZARDS.map((hz) => h('option', { value: hz.id, selected: hz.id === hazard }, hz.name)));
      const heading = h('h3', { id: 'survey-hazard-name', tabindex: '-1' });
      const questions = h('div', { class: 'guided-questions' });
      const previous = h('button', { type: 'button', onclick: () => adjacent(-1) }, 'Өмнөх аюул');
      const next = h('button', { type: 'button', onclick: () => adjacent(1) }, 'Дараах аюул');
      const position = h('span', { class: 'muted' });
      function adjacent(offset) {
        const i = C.HAZARDS.findIndex(({ id }) => id === hazard) + offset;
        showHazard(C.HAZARDS[i].id);
        focus(heading);
      }
      function showHazard(id) {
        hazard = id;
        chooser.value = id;
        const i = C.HAZARDS.findIndex((hz) => hz.id === id);
        const hz = C.HAZARDS[i];
        heading.textContent = hz.name;
        position.textContent = (i + 1) + ' / ' + C.HAZARDS.length;
        previous.disabled = i === 0;
        next.disabled = i === C.HAZARDS.length - 1;
        let group, box;
        questions.replaceChildren();
        for (const ind of sheet.indicators) {
          if (group !== ind.group) {
            group = ind.group;
            box = h('section', { class: 'question-group' }, h('h4', {}, group));
            questions.append(box);
          }
          box.append(question(sid, ind, hz));
        }
      }
      showHazard(hazard);
      return h('div', {}, h('div', { class: 'hazard-field' }, h('label', { for: 'survey-hazard' }, 'Аюулын төрөл'), chooser),
        heading, questions, h('div', { class: 'survey-hazard-actions' }, previous, position, next));
    }

    function sheetView(sid) {
      const sheet = C.SHEETS[sid];
      const weight = C.weightSum(sid);
      const body = h('div');
      const switcher = h('button', { type: 'button', onclick: () => {
        layout = layout === 'guided' ? 'matrix' : 'guided';
        showLayout();
      } });
      function showLayout() {
        switcher.textContent = layout === 'guided' ? 'Хүснэгтээр харах' : 'Аюулаар бөглөх';
        body.replaceChildren(layout === 'guided' ? guidedView(sid) : matrixView(sid));
      }
      showLayout();
      return h('section', { class: 'panel survey-sheet', 'data-sheet': sid },
        h('div', { class: 'sheet-intro' },
          h('div', {}, h('h2', { id: 'survey-step-title', tabindex: '-1' }, sheet.title),
            h('p', { class: 'muted' }, sheet.appendix)),
          h('div', { class: 'sheet-tools' },
            h('div', { id: 'sheet-index' }, h('span', { class: 'k' }, sheet.indexLabel),
              h('strong', { id: 'sheet-index-value' }, sheetIndex(sid))),
            switcher)),
        h('p', { class: 'muted' }, 'Үзүүлэлт бүрийг тухайн аюулаар 1–3 зэрэглэлээр үнэлнэ. Оноо нь жин ба зэрэглэлийн үржвэр юм.'),
        sheet.note ? h('p', { class: 'muted' }, sheet.note) : null,
        weight !== 33 ? h('p', { class: 'notice' },
          'Excel-ийн «Нийт» нүдэнд 33 гэж бичсэн ч үзүүлэлтүүдийн жингийн нийлбэр ' + weight + '. Тооцоонд бодит жинг ашиглана.') : null,
        body);
    }

    function sheetIndex(sid) {
      return fmt(C.HAZARDS.reduce((sum, hz) => sum + C.sheetTotal(state.inputs, sid, hz.id), 0) / C.HAZARDS.length);
    }

    function goToQuestion(sid, hz, indicator) {
      layout = 'guided';
      selectStep(sid, false, hz.id);
      focus($('question-' + sid + '-' + indicator.id + '-' + hz.id));
    }

    function unanswered() {
      return C.SHEET_ORDER.flatMap((sid) => {
        const groups = C.HAZARDS.flatMap((hz) => {
          const missing = C.SHEETS[sid].indicators.filter((ind) => !C.getRating(state.inputs, sid, ind.id, hz.id));
          return missing.length ? [{ hz, missing }] : [];
        });
        return groups.length ? [{ sid, groups }] : [];
      });
    }

    function unansweredView(sections) {
      const section = h('section', { class: 'panel review-unanswered' }, h('h3', {}, 'Бөглөөгүй хариултууд'));
      if (!sections.length) {
        section.append(h('p', {}, 'Бүх үзүүлэлтийг бөглөсөн байна.'));
        return section;
      }
      for (const { sid, groups } of sections) {
        const { hz, missing } = groups[0];
        const count = groups.reduce((sum, group) => sum + group.missing.length, 0);
        const details = h('details', {}, h('summary', {}, C.SHEETS[sid].title, h('span', {}, count + ' дутуу')));
        details.addEventListener('toggle', () => {
          if (!details.open || details.children.length > 1) return;
          details.append(h('div', { class: 'missing-groups' }, groups.map(({ hz: item, missing: questions }) => {
            const group = h('details', {}, h('summary', {}, item.name, h('span', {}, questions.length + ' дутуу')));
            group.addEventListener('toggle', () => {
              if (!group.open || group.children.length > 1) return;
              group.append(h('ul', {}, questions.map((ind) => h('li', {}, h('button', {
                type: 'button', onclick: () => goToQuestion(sid, item, ind),
              }, ind.name)))));
            });
            return group;
          })));
        });
        section.append(h('div', { class: 'missing-section' }, details, h('button', {
          type: 'button', onclick: () => goToQuestion(sid, hz, missing[0]),
          'aria-label': C.SHEETS[sid].title + ' хэсгийн эхний бөглөөгүй үзүүлэлт рүү очих',
        }, 'Эхний дутуу хариулт руу')));
      }
      return section;
    }

    function renderReview() {
      const progress = C.progress(state.inputs);
      const remaining = progress.total - progress.filled;
      view.replaceChildren(
        h('section', { class: 'panel survey-review' },
          h('h2', { id: 'survey-step-title', tabindex: '-1' }, 'Үр дүнг хянах'),
          h('dl', { class: 'review-facts' },
            h('div', {}, h('dt', {}, 'Байршил'), h('dd', {}, state.area || 'Сонгоогүй')),
            h('div', {}, h('dt', {}, 'Судалгааны он'), h('dd', {}, state.year || 'Оруулаагүй')),
            h('div', {}, h('dt', {}, 'Бөглөлт'), h('dd', {}, countLabel(progress) + ' · ' + completion(progress))),
          ),
          remaining ? h('div', { class: 'notice review-note' }, h('strong', {}, remaining + ' хариулт дутуу байна.'),
            h('p', {}, 'Бөглөөгүй хариултыг тооцоонд 0 гэж үзнэ. Илгээх эрхтэй хэрэглэгч сум, дүүргээ сонгож, дор хаяж нэг үзүүлэлт үнэлсэн бол дутуу үнэлгээг илгээж болно.')) : null,
          h('button', { type: 'button', onclick: () => selectStep('info') }, 'Ерөнхий мэдээлэл засах')),
        unansweredView(unanswered()),
        h('div', { id: 'draft-report' }),
        h('details', { id: 'draft-result-details', class: 'panel survey-result-details' },
          h('summary', {}, 'Дэлгэрэнгүй тооцоолол'), h('div', { id: 'draft-results-more' })),
        thresholdEditor(),
      );
      $('review-draft-status').textContent = saveMessage;
      renderCalculatedResults();
    }

    function renderCalculatedResults() {
      const [heading, cards, ...details] = reportView(C.compute(state.inputs), {
        title: 'Нооргийн тооцоолсон дүн',
        note: 'Бөглөөгүй хариултыг 0 гэж тооцсон.',
        thresholds: thresholds(),
      });
      $('draft-report').replaceChildren(heading, cards);
      $('draft-results-more').replaceChildren(...details);
    }

    function thresholdEditor() {
      const error = h('p', { class: 'survey-error', role: 'alert', hidden: true });
      const values = h('span', { class: 'muted' });
      const inputs = thresholds().map((value, i) => h('input', {
        id: 'draft-threshold-' + i, type: 'number', step: '0.1', value,
        onchange: (event) => {
          const current = thresholds();
          const next = current.slice();
          next[i] = +event.target.value;
          if (next[0] >= next[1]) {
            error.hidden = false;
            error.textContent = 'Багаас дунд эрсдэлд шилжих босго нь дундаас их эрсдэлд шилжих босгоос бага байх ёстой.';
            event.target.value = current[i];
            return;
          }
          state.thresholds = next;
          update();
        },
      }));
      function update() {
        error.hidden = true;
        error.textContent = '';
        save();
        clearValidation('thresholds');
        values.textContent = thresholds().join(' / ');
        renderCalculatedResults();
      }
      values.textContent = thresholds().join(' / ');
      const range = C.riskRange();
      return h('details', { id: 'review-thresholds', class: 'panel survey-result-details' },
        h('summary', {}, 'Эрсдэлийн түвшний босго', values),
        h('p', { class: 'muted' }, 'Excel файлд түвшний босго өгөөгүй тул онолын боломжит хүрээг ('
          + range.min.toFixed(2) + ' … ' + range.max.toFixed(2) + ') гурав тэнцүү хувааж анхдагч босгыг тогтоосон.'),
        h('div', { class: 'thr' },
          h('label', {}, 'Багаас дунд эрсдэлд шилжих босго', inputs[0]),
          h('label', {}, 'Дундаас их эрсдэлд шилжих босго', inputs[1]),
          h('button', { type: 'button', onclick: () => {
            delete state.thresholds;
            thresholds().forEach((value, i) => { inputs[i].value = value; });
            update();
          } }, 'Анхдагч утгыг сэргээх')), error);
    }

    function clearValidation(field) {
      if (validation && (!field || validation.field === field)) {
        validation = undefined;
        renderValidation();
      }
    }

    function showValidation(field, message) {
      validation = { field, message };
      renderValidation();
    }

    function renderValidation() {
      const general = validation?.field === 'location' || validation?.field === 'year';
      const message = validation?.message || '';
      const info = $('survey-info-error'), submit = $('publish-validation'), fix = $('publish-fix');
      info.hidden = !general;
      info.textContent = general ? message : '';
      submit.hidden = !validation;
      submit.textContent = message;
      fix.hidden = !validation;
      const locationField = $('assessment-aimag').value ? 'assessment-soum' : 'assessment-aimag';
      for (const [id, field, hint] of [
        ['assessment-aimag', 'location', 'survey-location-status'],
        ['assessment-soum', 'location', 'survey-location-status'],
        ['year', 'year', 'survey-year-hint'],
      ]) {
        const input = $(id);
        const invalid = field === validation?.field && (field !== 'location' || id === locationField);
        input.setAttribute('aria-describedby', hint + (invalid ? ' survey-info-error' : ''));
        if (invalid) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      }
      if (!validation) return;
      const field = validation.field;
      const labels = { location: 'Байршил сонгох', year: 'Судалгааны он засах',
        thresholds: 'Эрсдэлийн босго шалгах', answers: 'Эхний үзүүлэлт рүү очих' };
      if (!labels[field]) {
        fix.hidden = true;
        return;
      }
      fix.textContent = labels[field];
      fix.onclick = () => {
        if (field === 'location' || field === 'year') {
          selectStep('info', false);
          focus($(field === 'location' ? locationField : 'year'));
        } else if (field === 'thresholds') {
          $('review-thresholds').open = true;
          focus($('draft-threshold-0'));
        } else {
          const { sid, groups } = unanswered()[0];
          goToQuestion(sid, groups[0].hz, groups[0].missing[0]);
        }
      };
    }

    const stamp = () => (state.area || 'erdsel').replace(/[^\p{L}\p{N}_-]+/gu, '_') + '_' + (state.year || new Date().getFullYear());

    function wire(updateLocation) {
      function syncFields() {
        $('year').value = state.year || '';
        updateLocation();
      }
      syncDraftFields = syncFields;
      syncFields();
      $('year').oninput = (event) => {
        state.year = event.target.value;
        save();
        clearValidation('year');
      };
      $('btn-export').onclick = () => download(stamp() + '.json', JSON.stringify(state, null, 2), 'application/json');
      $('btn-import').onclick = () => $('file').click();
      $('file').onchange = async (event) => {
        const file = event.target.files[0];
        if (!file || !draftKey) return;
        const generation = draftGeneration;
        const status = $('draft-file-status');
        try {
          const imported = JSON.parse(await file.text());
          if (generation !== draftGeneration) return;
          if (!imported?.inputs || typeof imported.inputs !== 'object' || Array.isArray(imported.inputs)) throw new Error('Invalid draft');
          state = { area: imported.area || '', year: imported.year || '',
            thresholds: Array.isArray(imported.thresholds) && imported.thresholds.length === 2 ? imported.thresholds : undefined,
            inputs: Object.assign(C.emptyInputs(), imported.inputs) };
          if (typeof imported.soumId === 'string' && /^\d{5}$/.test(imported.soumId)) state.soumId = imported.soumId;
          save();
          syncFields();
          clearValidation();
          render();
          status.textContent = 'JSON файлаас нооргийг нээлээ.';
          status.classList.remove('survey-error');
        } catch {
          if (generation !== draftGeneration) return;
          status.classList.add('survey-error');
          status.textContent = 'Файлыг уншиж чадсангүй. Энэ программаас хадгалсан JSON файл эсэхийг шалгана уу.';
        } finally {
          event.target.value = '';
        }
      };
      $('btn-csv').onclick = () => {
        const { rows, idx } = C.compute(state.inputs);
        const level = (value) => C.riskLevel(value, thresholds());
        const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
        const lines = [['Аюул', 'Аюул', 'Өртөнгө', 'Эмзэг байдал', 'Чадавх', 'Эрсдэл', 'Түвшин', 'Эрэмбэ'].map(q).join(',')]
          .concat(rows.map((r) => [q(r.name), r.hazard, r.exposure, r.vulnerability, r.capacity, +r.risk.toFixed(4), q(levelNames[level(r.risk)]), r.rank].join(',')))
          .concat([[q('Индекс'), +idx.hazard.toFixed(4), +idx.exposure.toFixed(4), +idx.vulnerability.toFixed(4), +idx.capacity.toFixed(4), +idx.risk.toFixed(4), q(levelNames[level(idx.risk)]), ''].join(',')]);
        download(stamp() + '_dun.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
      };
      $('btn-print').onclick = printReport;
    }

    function setDraftLocation(id, area) {
      state.area = area;
      if (id) state.soumId = id;
      else delete state.soumId;
      save();
      clearValidation('location');
      updateProgress();
    }

    function setDraftAccount(userId) {
      const next = userId ? KEY + ':' + userId : undefined;
      if (next === draftKey) return;
      draftKey = next;
      draftGeneration++;
      state = { area: '', year: '', inputs: C.emptyInputs() };
      step = 'info';
      layout = 'guided';
      hazard = C.HAZARDS[0].id;
      validation = undefined;
      $('draft-file-status').textContent = '';
      $('draft-file-status').classList.remove('survey-error');
      $('file').value = '';
      load();
      syncDraftFields();
      render();
    }

    load();
    render();
    return { getDraft: () => state, setDraftLocation, setDraftAccount, wire, showValidation, clearValidation };
  }

  window.SurveyEditor = { init };
})();
