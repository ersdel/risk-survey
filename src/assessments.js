(function () {
  'use strict';
  const C = window.RiskCore;
  const P = window.PublicData;
  const Auth = window.SurveyAuth;
  const LIST_FIELDS = 'id,created_at,area,year,soum_id';
  const DETAIL_FIELDS = LIST_FIELDS + ',inputs,thresholds';
  const LOCATION_FIELDS = 'aimag,soum_name';
  const PAGE_SIZE = 20;
  const $ = (id) => document.getElementById(id);
  const { publicationTime } = P;
  const locationName = (soum) => [soum.aimag, soum.name].join(', ');
  const normalizeArea = (area) => String(area ?? '').trim().replace(/\s*,\s*/g, ', ').toLowerCase();
  const title = (row) => [[row.aimag, row.soum_name].filter(Boolean).join(', ') || row.area, row.year]
    .filter(Boolean).join(' · ') || 'Үнэлгээ';

  function invalidSubmission(field, message) {
    return Object.assign(new Error(message), { field });
  }

  function submission(draft, soum) {
    if (!soum) throw invalidSubmission('location', 'Илгээхийн өмнө аймаг, нийслэл болон сум, дүүргээ сонгоно уу.');
    const year = String(draft.year ?? '').trim() ? Number(draft.year) : C.currentYear();
    const thresholds = draft.thresholds ?? null;
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw invalidSubmission('year', 'Судалгааны оныг 2000–2100 хооронд оруулна уу.');
    }
    if (thresholds !== null && (!Array.isArray(thresholds) || thresholds.length !== 2 ||
        !thresholds.every(Number.isFinite) || thresholds[0] >= thresholds[1])) {
      throw invalidSubmission('thresholds', 'Эрсдэлийн түвшний босгыг шалгана уу.');
    }

    const inputs = C.emptyInputs();
    let filled = 0;
    for (const sid of C.SHEET_ORDER) {
      for (const indicator of C.SHEETS[sid].indicators) {
        const ratings = {};
        for (const hazard of C.HAZARDS) {
          const value = C.getRating(draft.inputs, sid, indicator.id, hazard.id);
          if (value) {
            ratings[hazard.id] = value;
            filled++;
          }
        }
        if (Object.keys(ratings).length) inputs[sid][indicator.id] = ratings;
      }
    }
    if (!filled) throw invalidSubmission('answers', 'Илгээхийн өмнө дор хаяж нэг үзүүлэлт үнэлнэ үү.');
    return { area: locationName(soum), soum_id: soum.id, year, inputs, thresholds };
  }

  function exampleInputs() {
    let seed = 7;
    const inputs = C.emptyInputs();
    for (const sid of C.SHEET_ORDER) {
      for (const indicator of C.SHEETS[sid].indicators) {
        const ratings = inputs[sid][indicator.id] = {};
        for (const hazard of C.HAZARDS) {
          seed = (seed * 16807) % 2147483647;
          ratings[hazard.id] = 1 + Math.floor(seed / 2147483647 * 3);
        }
      }
    }
    return inputs;
  }

  function init({ getDraft, setDraftLocation, setDraftAccount, showValidation, clearValidation, showDashboard, showSurvey, onSurveyAccessLost,
    h, icon, tableRegion, download, reportView, publicReport }) {
    const dashboardStatus = $('dashboard-status');
    const retry = $('dashboard-retry');
    const filterStatus = $('filter-status');
    const filterRetry = $('filter-retry');
    const results = $('dashboard-results');
    const aimagSelect = $('filter-aimag');
    const filterSoum = $('filter-soum');
    const filterYear = $('filter-year');
    const latestToggle = $('latest-only');
    const library = $('assessment-library');
    const libraryStatus = $('library-status');
    const list = $('library-list');
    const refresh = $('library-refresh');
    const prev = $('library-prev');
    const next = $('library-next');
    const exportScope = $('export-scope');
    const exportHazard = $('export-hazard');
    const exportStatus = $('export-status');
    const exportJson = $('export-public-json');
    const exportCsv = $('export-public-csv');
    const exportCancel = $('export-cancel');
    const publisherToggle = $('publisher-toggle');
    const publisherLabel = publisherToggle.querySelector('span');
    const publisherPanel = $('publisher-panel');
    const publisherStatus = $('publisher-status');
    const signIn = $('publisher-sign-in');
    const signOut = $('publisher-sign-out');
    const publish = $('assessment-publish');
    const surveyAimag = $('assessment-aimag');
    const soumSelect = $('assessment-soum');
    const submissionStatus = $('submission-status');
    const locationStatus = $('survey-location-status');
    const locationRetry = $('survey-location-retry');
    const surveySignIn = $('survey-sign-in');
    let client, connection, catalogRequest;
    let userId = null, access = {}, publisherBusy = false, permissionRequest = 0, pendingSubmission;
    let requestedSurvey = false, permissionCheck, draftOwner = null;
    let soums = [], areas = [], aimag = '', soum = '', latest = false;
    let year = null;
    let page = 0, listRequest = 0, dashboardRequest = 0, areaRequest = 0;
    let selectedId, selectedRow, renderedRow, sourceRequest, downloadRequest;

    function scopeLabel() {
      const area = areas.find((entry) => entry.soum_id === soum);
      return (area ? title(area) : aimag || 'Бүх нутаг дэвсгэр') + (year ? ' · ' + year + ' он' : '');
    }

    function withScope(query) {
      if (year) query = query.eq('year', year);
      if (aimag) query = query.eq('aimag', aimag);
      if (soum) query = query.eq('soum_id', soum);
      return query;
    }

    function recent(query) {
      return query.order('created_at', { ascending: false }).order('id', { ascending: false });
    }

    function renderFilters() {
      const aimags = [...new Set(areas.map((area) => area.aimag))];
      if (aimag && !aimags.includes(aimag)) aimag = '';
      const available = areas.filter((area) => area.soum_id && (!aimag || area.aimag === aimag));
      if (soum && !available.some((area) => area.soum_id === soum)) soum = '';
      aimagSelect.replaceChildren(h('option', { value: '' }, 'Бүх аймаг, нийслэл'),
        ...aimags.map((name) => h('option', { value: name }, name)));
      filterSoum.replaceChildren(h('option', { value: '' }, 'Бүх сум, дүүрэг'),
        ...available.map((area) => h('option', { value: area.soum_id }, aimag ? area.soum_name : title(area))));
      aimagSelect.value = aimag;
      filterSoum.value = soum;
      aimagSelect.disabled = !aimags.length;
      filterSoum.disabled = !available.length;
      latestToggle.setAttribute('aria-pressed', String(latest));
      exportScope.textContent = scopeLabel();
    }

    async function loadAreas() {
      const request = ++areaRequest;
      filterStatus.textContent = '';
      filterRetry.hidden = true;
      try {
        await ensureConnection();
        const [{ data, error }, years] = await Promise.all([
          client.from('published_assessment_areas')
            .select('soum_id,' + LOCATION_FIELDS).order('aimag').order('soum_name'),
          P.publishedYears(client),
        ]);
        if (error) throw error;
        if (request !== areaRequest) return;
        areas = data;
        filterYear.replaceChildren(h('option', { value: '' }, 'Бүх он'),
          ...years.map((value) => h('option', { value }, String(value))));
        const previousYear = year;
        if (!years.includes(year)) year = null;
        filterYear.value = year || '';
        const previousAimag = aimag, previousSoum = soum;
        renderFilters();
        if (year !== previousYear || aimag !== previousAimag || soum !== previousSoum) changeScope();
      } catch {
        if (request === areaRequest && client) {
          filterStatus.textContent = 'Шүүлтүүрийг ачаалж чадсангүй.';
          filterRetry.hidden = false;
        }
      }
    }

    async function loadList(requestedPage = 0) {
      if (!library.open || library.hidden) return;
      const request = ++listRequest;
      refresh.disabled = prev.disabled = next.disabled = true;
      libraryStatus.textContent = 'Нийтлэгдсэн үнэлгээнүүдийг ачаалж байна…';
      list.replaceChildren();
      try {
        await ensureConnection();
        if (request !== listRequest) return;
        const offset = requestedPage * PAGE_SIZE;
        const { data, error } = await recent(withScope(client.from('published_assessments')
          .select(LIST_FIELDS + ',' + LOCATION_FIELDS))).range(offset, offset + PAGE_SIZE);
        if (error) throw error;
        if (request !== listRequest) return;
        page = requestedPage;
        prev.hidden = page === 0;
        next.hidden = data.length <= PAGE_SIZE;
        list.replaceChildren(...data.slice(0, PAGE_SIZE).map((row) => h('li', {},
          h('div', {}, h('strong', {}, title(row)),
            h('time', { datetime: row.created_at }, publicationTime(row.created_at))),
          h('button', { type: 'button', 'aria-label': title(row) + ' үнэлгээг харах',
            onclick: () => openPublished(row.id) }, 'Харах', icon('arrow')))));
        libraryStatus.textContent = data.length ? '' : 'Энэ хуудсанд нийтлэгдсэн үнэлгээ алга.';
      } catch {
        if (request === listRequest) libraryStatus.textContent = 'Жагсаалтыг ачаалж чадсангүй. Дахин шинэчилнэ үү.';
      } finally {
        if (request === listRequest) refresh.disabled = prev.disabled = next.disabled = false;
      }
    }

    function openPublished(id) {
      selectedId = id;
      selectedRow = undefined;
      latest = false;
      renderFilters();
      showDashboard();
      loadDashboard(true);
    }

    function answersView(inputs, sid) {
      const sheet = C.SHEETS[sid];
      const section = h('details', {}, h('summary', {}, sheet.title));
      section.addEventListener('toggle', () => {
        if (!section.open || section.querySelector('table')) return;
        const header = h('thead', {}, h('tr', {}, ['Үзүүлэлт', ...C.HAZARDS.map((hazard) => hazard.name)]
          .map((label) => h('th', { scope: 'col' }, label))));
        const answers = sheet.indicators.map((indicator) => h('tr', {},
          h('th', { scope: 'row' }, indicator.name),
          C.HAZARDS.map((hazard) => {
            const rating = C.getRating(inputs, sid, indicator.id, hazard.id);
            return h('td', { 'data-rating': rating || null }, rating || '—');
          })));
        section.append(
          h('p', { class: 'scroll-hint muted' }, 'Бусад аюулын баганыг харахын тулд хүснэгтийг хажуу тийш гүйлгэнэ үү.'),
          tableRegion(sheet.title, h('table', { 'data-sheet': sid }, header, h('tbody', {}, answers))),
        );
      });
      return section;
    }

    function renderPublished(row, focus) {
      renderedRow = row;
      const draft = { area: row.area ?? '', year: row.year === null ? '' : String(row.year), inputs: P.publicInputs(row.inputs) };
      if (row.thresholds !== null) draft.thresholds = row.thresholds;
      if (row.soum_id) draft.soumId = row.soum_id;
      const message = h('p', { id: 'assessment-delete-status', role: 'status' });
      const back = selectedId ? h('button', { type: 'button', onclick: () => {
        selectedId = selectedRow = undefined;
        loadDashboard(true);
      } }, 'Дундаж үнэлгээ рүү буцах') : null;
      const buttons = [
        h('button', { type: 'button', onclick: () =>
          download('assessment-' + row.id + '.json', JSON.stringify(draft, null, 2), 'application/json') }, icon('download'), 'JSON татах'),
        h('button', { id: 'assessment-delete', type: 'button', hidden: true,
          onclick: (event) => deleteAssessment(row, event.currentTarget, message) }, 'Нийтэлсэн үнэлгээг устгах'),
      ];
      const heading = title(row);
      const note = (latest ? 'Сүүлийн үнэлгээ' : 'Нийтлэгдсэн үнэлгээ') + ' · '
        + publicationTime(row.created_at) + ' (Улаанбаатарын цаг)';
      const report = P.supported(row) ? publicReport(C.compute(draft.inputs), {
        title: heading, note, thresholds: draft.thresholds, count: 1,
        metadata: P.publishedMetadata([row]),
        inputs: draft.inputs, single: true, actions: buttons, status: message,
      }) : [h('section', { class: 'panel' }, h('h2', { tabindex: '-1' }, heading), h('p', { class: 'muted' }, note),
        h('p', {}, row.methodology_id ? 'Арга зүйн хувилбар ' + row.methodology_id + '. Энэ хувилбарын индексийг тооцох боломжгүй.'
          : 'Арга зүйн хувилбарыг баталгаажуулж чадсангүй. Индексийн дүнг харахын тулд хуудсыг дахин ачаална уу.'),
        h('div', { class: 'actions' }, buttons), message)];
      results.replaceChildren(back ? h('div', { class: 'public-back' }, back) : '',
        ...report, h('section', { class: 'panel published-answers' }, h('h3', {}, 'Судалгааны хариултууд'),
        C.SHEET_ORDER.map((sid) => answersView(draft.inputs, sid))));
      updateDeleteButton();
      if (focus) focusReport();
    }

    function focusReport() {
      const title = results.querySelector('h2');
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: 'start' });
    }

    function setDashboardState(state, message = '') {
      dashboardStatus.textContent = message;
      dashboardStatus.closest('.dashboard-feedback').dataset.state = state;
      results.setAttribute('aria-busy', String(state === 'loading'));
      retry.hidden = state !== 'error';
    }

    async function loadDashboard(focus = false) {
      const request = ++dashboardRequest;
      sourceRequest?.abort();
      sourceRequest = new AbortController();
      const { signal } = sourceRequest;
      renderedRow = undefined;
      results.replaceChildren();
      setDashboardState('loading', 'Нийтлэгдсэн үнэлгээг ачаалж байна…');
      try {
        await ensureConnection();
        if (request !== dashboardRequest) return;
        if (selectedId || latest) {
          let row = selectedRow?.id === selectedId ? selectedRow : null;
          if (!row) {
            let query = client.from('published_assessments').select(DETAIL_FIELDS + ',' + LOCATION_FIELDS);
            query = selectedId ? query.eq('id', selectedId) : recent(withScope(query)).limit(1);
            const { data, error } = await query.maybeSingle();
            if (error) throw error;
            row = data;
          }
          if (request !== dashboardRequest) return;
          if (row && !row.methodology_id) {
            try {
              const methods = await P.readMethods(client, [row.id], signal);
              row.methodology_id = methods.get(row.id);
            } catch { /* The raw public snapshot remains available. */ }
          }
          if (request !== dashboardRequest) return;
          setDashboardState(row ? 'ready' : 'empty', row ? '' : 'Мэдээлэл байхгүй. Нийтлэгдсэн үнэлгээ олдсонгүй.');
          if (row) {
            if (selectedId) selectedRow = row;
            renderPublished(row, focus);
          }
        } else {
          const scope = { aimag, soum, year };
          const rows = year ? await P.readRecords(client, scope, { inputs: true, signal }) : null;
          const { data, error } = rows ? { data: P.averageData(rows) }
            : await client.rpc('get_assessment_average', {
              aimag_filter: aimag || null, soum_filter: soum || null,
            });
          if (error) throw error;
          if (request !== dashboardRequest) return;
          setDashboardState(data.count ? 'ready' : 'empty',
            data.count ? '' : 'Мэдээлэл байхгүй. Сонгосон хүрээнд нийтлэгдсэн үнэлгээ алга.');
          if (data.count) {
            const metadataRequest = rows ? Promise.resolve(P.publishedMetadata(rows))
              : P.readRecords(client, scope, { signal }).then(P.publishedMetadata);
            results.replaceChildren(...publicReport(C.computeAverage(data.rating_totals, data.count), {
              title: 'Нийтлэгдсэн үнэлгээний дундаж',
              note: scopeLabel() + ' · ' + data.count.toLocaleString('mn-MN') + ' нийтлэгдсэн үнэлгээнд үндэслэв.',
              count: data.count, ratingTotals: data.rating_totals, metadataRequest, aggregation: 'all',
            }));
            if (focus) focusReport();
          }
        }
      } catch {
        if (request !== dashboardRequest) return;
        setDashboardState('error', 'Үнэлгээг ачаалж чадсангүй. Дахин ачаална уу.');
      }
    }

    function reloadPublicData() {
      loadAreas();
      selectedRow = undefined;
      loadDashboard();
    }

    async function updateDeleteButton() {
      const button = $('assessment-delete');
      if (!button) return;
      button.hidden = true;
      if (!userId || !renderedRow) return;
      const caller = userId;
      const { data, error } = await client.rpc('can_delete_assessment', { assessment_id: renderedRow.id });
      if (button.isConnected && userId === caller) button.hidden = !!error || data !== true;
    }

    async function deleteAssessment(row, button, message) {
      if (!confirm('Энэ нийтлэгдсэн үнэлгээг устгах уу?')) return;
      button.disabled = true;
      message.textContent = 'Үнэлгээг устгаж байна…';
      try {
        const { data, error } = await client.from('assessments').delete().eq('id', row.id).select('id').maybeSingle();
        if (error) throw error;
        if (!data) {
          message.textContent = 'Үнэлгээ олдсонгүй эсвэл устгах эрхгүй байна.';
          return;
        }
        if (selectedId === row.id) selectedId = selectedRow = undefined;
        reloadPublicData();
        loadList();
      } catch {
        message.textContent = 'Үнэлгээг устгаж чадсангүй. Дахин оролдоно уу.';
      } finally {
        button.disabled = false;
      }
    }

    function renderSurveySoums(selected = '') {
      const available = soums.filter((entry) => entry.aimag === surveyAimag.value);
      soumSelect.replaceChildren(h('option', { value: '' }, 'Сум, дүүрэг сонгох'),
        ...available.map((entry) => h('option', { value: entry.id }, entry.name)));
      soumSelect.value = selected;
      soumSelect.disabled = publisherBusy || !available.length;
    }

    function updateLocation() {
      const draft = getDraft();
      const match = soums.find((entry) => entry.id === draft.soumId)
        || soums.find((entry) => normalizeArea(locationName(entry)) === normalizeArea(draft.area));
      const province = match?.aimag || soums.find((entry) => normalizeArea(entry.aimag) === normalizeArea(draft.area))?.aimag;
      surveyAimag.value = province ?? '';
      renderSurveySoums(match?.id);
    }

    function renderPublisher() {
      publisherLabel.textContent = userId ? 'Миний бүртгэл' : 'Нэвтрэх';
      signIn.hidden = !!userId;
      surveySignIn.hidden = !!userId;
      signIn.querySelector('button').disabled = publisherBusy;
      $('publisher-actions').hidden = !userId;
      signOut.disabled = publisherBusy;
      publish.hidden = !access.can_publish;
      publish.disabled = publisherBusy || !soums.length;
      surveyAimag.disabled = publisherBusy || !soums.length;
      soumSelect.disabled = publisherBusy || !surveyAimag.value || soumSelect.options.length < 2;
    }

    function closeDraft() {
      if (!draftOwner) return;
      draftOwner = null;
      setDraftAccount(null);
      onSurveyAccessLost();
    }

    function openRequestedSurvey() {
      if (!requestedSurvey || !access.can_publish || !userId) return;
      requestedSurvey = false;
      if (draftOwner !== userId) {
        draftOwner = userId;
        setDraftAccount(userId);
      }
      showPublisher(false);
      showSurvey();
      prepareSurvey();
    }

    function checkPermission() {
      if (!userId) return Promise.resolve();
      if (permissionCheck) return permissionCheck;
      const request = ++permissionRequest;
      publisherStatus.textContent = 'Илгээх эрхийг шалгаж байна…';
      const checking = (async () => {
        try {
          const data = await Auth.readAccess(client);
          if (request !== permissionRequest) return;
          access = data;
          publisherStatus.textContent = !access.password_session ? 'Гараад имэйл, нууц үгээр дахин нэвтэрнэ үү.'
            : access.can_publish ? 'Үнэлгээ илгээх эрхтэй.'
            : 'Энэ бүртгэлд үнэлгээ илгээх эрх олгоогүй байна.';
        } catch {
          if (request !== permissionRequest) return;
          access = {};
          publisherStatus.textContent = 'Илгээх эрхийг шалгаж чадсангүй. Дахин оролдоно уу.';
        }
        if (!access.can_publish) closeDraft();
        if (soums.length) submissionStatus.textContent = access.can_publish ? '' : publisherStatus.textContent;
        renderPublisher();
        openRequestedSurvey();
        updateDeleteButton();
      })();
      permissionCheck = checking;
      checking.finally(() => { if (permissionCheck === checking) permissionCheck = undefined; });
      return checking;
    }

    function setSession(session, refresh = false) {
      const id = session?.user?.id ?? null;
      if (id === userId) return refresh ? checkPermission() : permissionCheck || Promise.resolve();
      permissionRequest++;
      permissionCheck = undefined;
      access = {};
      closeDraft();
      userId = id;
      pendingSubmission = undefined;
      renderPublisher();
      if (id) return checkPermission();
      publisherStatus.textContent = '';
      submissionStatus.textContent = 'Үнэлгээ илгээхийн тулд нэвтэрнэ үү.';
      updateDeleteButton();
      return Promise.resolve();
    }

    async function prepareSurvey() {
      if (!access.can_publish) return;
      if (catalogRequest) return catalogRequest;
      locationRetry.hidden = true;
      locationStatus.textContent = 'Аймаг, нийслэл, сум, дүүргийн жагсаалтыг ачаалж байна…';
      submissionStatus.textContent = locationStatus.textContent;
      catalogRequest = (async () => {
        try {
          await ensureConnection();
          const { data, error } = await client.from('soums').select('id,aimag,name')
            .order('aimag').order('name').order('id');
          if (error) throw error;
          soums = data;
          const aimags = [...new Set(soums.map((entry) => entry.aimag))];
          surveyAimag.replaceChildren(h('option', { value: '' }, 'Аймаг, нийслэл сонгох'),
            ...aimags.map((name) => h('option', { value: name }, name)));
          updateLocation();
          locationStatus.textContent = soums.length ? '' : 'Аймаг, нийслэл, сум, дүүргийн жагсаалт хоосон байна.';
          if (!soums.length) submissionStatus.textContent = locationStatus.textContent;
          else submissionStatus.textContent = userId ? publisherStatus.textContent : 'Үнэлгээ илгээхийн тулд нэвтэрнэ үү.';
          renderPublisher();
        } catch {
          catalogRequest = undefined;
          locationStatus.textContent = 'Аймаг, нийслэл, сум, дүүргийн жагсаалтыг ачаалж чадсангүй. Үнэлгээний хариултаа үргэлжлүүлэн бөглөж болно.';
          locationRetry.hidden = false;
          submissionStatus.textContent = '«Ерөнхий мэдээлэл» хэсэгт байршлын жагсаалтыг дахин ачаална уу.';
        }
      })();
      return catalogRequest;
    }

    async function connect() {
      try {
        const connected = await Auth.getClient();
        const { data, error } = await connected.auth.getSession();
        if (error) throw error;
        client = connected;
        publisherStatus.textContent = '';
        client.auth.onAuthStateChange((event, session) => {
          if (event !== 'INITIAL_SESSION') setTimeout(() => setSession(session, event === 'TOKEN_REFRESHED'), 0);
        });
        await setSession(data.session);
      } catch {
        throw new Error('Нийтийн сантай холбогдож чадсангүй. Дахин оролдоно уу.');
      }
    }

    function ensureConnection() {
      if (!connection) {
        connection = connect().catch((error) => {
          connection = undefined;
          throw error;
        });
      }
      return connection;
    }

    async function showPublisher(open) {
      publisherPanel.hidden = !open;
      publisherToggle.setAttribute('aria-expanded', String(open));
      if (!open || client) return;
      publisherStatus.textContent = 'Нийтийн сантай холбогдож байна…';
      try {
        await ensureConnection();
      } catch (error) {
        publisherStatus.textContent = error.message;
      }
    }

    async function requestSurvey() {
      requestedSurvey = true;
      try {
        await ensureConnection();
        if (userId) await checkPermission();
        openRequestedSurvey();
        if (requestedSurvey) {
          await showPublisher(true);
          (userId ? signOut : $('publisher-email')).focus();
        }
      } catch {
        await showPublisher(true);
      }
    }

    signIn.onsubmit = async (event) => {
      event.preventDefault();
      if (publisherBusy) return;
      publisherBusy = true;
      renderPublisher();
      publisherStatus.textContent = 'Нэвтэрч байна…';
      try {
        await ensureConnection();
        const session = await Auth.signIn(client, $('publisher-email').value, $('publisher-password').value);
        await setSession(session, true);
      } catch (error) {
        publisherStatus.textContent = Auth.loginError(error);
      } finally {
        $('publisher-password').value = '';
        publisherBusy = false;
        renderPublisher();
      }
    };

    signOut.onclick = async () => {
      requestedSurvey = false;
      publisherBusy = true;
      renderPublisher();
      try {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw error;
        await setSession(null);
      } catch {
        publisherStatus.textContent = 'Гарч чадсангүй. Дахин оролдоно уу.';
      } finally {
        publisherBusy = false;
        renderPublisher();
      }
    };

    publish.onclick = async () => {
      if (!access.can_publish || publisherBusy) return;
      const location = soums.find((entry) => entry.id === soumSelect.value);
      let payload;
      try {
        payload = submission(getDraft(), location);
      } catch (error) {
        showValidation(error.field, error.message);
        return;
      }
      clearValidation();
      const { filled, total } = C.progress(payload.inputs);
      const yearLabel = ' · ' + payload.year + ' он';
      if (!confirm(payload.area + yearLabel + '\n' + filled + ' / ' + total + ' хариулт бөглөсөн.\n\n'
        + 'Нутаг дэвсгэр, он, хариулт болон эрсдэлийн босгыг нийтэд харуулахаар үнэлгээг илгээх үү?')) return;

      const snapshot = JSON.stringify(payload);
      if (pendingSubmission?.snapshot !== snapshot) pendingSubmission = { id: crypto.randomUUID(), snapshot };
      const id = pendingSubmission.id;
      publisherBusy = true;
      renderPublisher();
      submissionStatus.textContent = 'Үнэлгээг илгээж байна…';
      try {
        const { data, error } = await client.from('assessments').insert({ id, ...payload }).select(DETAIL_FIELDS).single();
        // If the first write committed but its response was lost, use the published snapshot on retry.
        if (error && error.code !== '23505') throw error;
        selectedRow = data ? { ...data, aimag: location.aimag, soum_name: location.name } : undefined;
        selectedId = id;
        pendingSubmission = undefined;
        aimag = location.aimag;
        soum = location.id;
        year = null;
        filterYear.value = '';
        latest = false;
        if (!areas.some((area) => area.soum_id === soum)) {
          areas = [...areas, { aimag, soum_id: soum, soum_name: location.name }];
        }
        renderFilters();
        submissionStatus.textContent = 'Үнэлгээг илгээлээ.';
        showPublisher(false);
        showDashboard();
        loadDashboard(true);
        loadList();
        loadAreas();
      } catch (error) {
        if (error.code === '42501') {
          access.can_publish = false;
          closeDraft();
          showPublisher(true);
          publisherStatus.textContent = 'Үнэлгээ илгээх эрхгүй байна.';
        }
        submissionStatus.textContent = error.code === '42501'
          ? 'Үнэлгээ илгээх эрхгүй байна.'
          : 'Үнэлгээг илгээж чадсангүй. Холболтоо шалгаад дахин оролдоно уу.';
      } finally {
        publisherBusy = false;
        renderPublisher();
      }
    };

    function changeScope() {
      selectedId = selectedRow = undefined;
      renderFilters();
      loadDashboard();
      loadList();
    }

    async function exportPublic(format) {
      if (downloadRequest) return;
      const request = downloadRequest = new AbortController();
      const all = format === 'json';
      const scope = all ? {} : { aimag, soum, year };
      const hazard = exportHazard.value;
      const label = all ? 'бүх нутаг дэвсгэр' : scopeLabel();
      exportJson.disabled = exportCsv.disabled = exportHazard.disabled = true;
      exportCancel.hidden = false;
      exportStatus.textContent = 'Татах файлыг бэлтгэж байна. Нутаг дэвсгэрийн хүрээ ' + label + '.';
      request.signal.addEventListener('abort', () => {
        exportStatus.textContent = 'Таталтыг цуцаллаа.';
        finishDownload(request);
      }, { once: true });
      try {
        await ensureConnection();
        if (request.signal.aborted) return;
        const rows = await P.readRecords(client, scope, { inputs: true, signal: request.signal });
        if (request.signal.aborted) return;
        if (!rows.length) {
          exportStatus.textContent = 'Энэ хүрээнд татах нийтлэгдсэн үнэлгээ байхгүй.';
          return;
        }
        if (all) download('ersdel-niitlegdsan-unelgee.json', JSON.stringify({
          format: 'risk-survey-public-v1', assessments: rows.map(P.snapshot),
        }, null, 2), 'application/json;charset=utf-8');
        else download('ersdel-shuusen-' + (hazard || 'buh-ayuul') + '.csv', P.assessmentsCsv(rows, hazard), P.CSV_TYPE);
        exportStatus.textContent = rows.length.toLocaleString('mn-MN') + ' үнэлгээний файл бэлэн боллоо. Хүрээ ' + label + '.';
      } catch {
        if (!request.signal.aborted) exportStatus.textContent = 'Файлыг бэлтгэж чадсангүй. Дахин оролдоно уу.';
      } finally {
        finishDownload(request);
      }
    }

    function finishDownload(request) {
      if (request !== downloadRequest) return;
      downloadRequest = undefined;
      exportJson.disabled = exportCsv.disabled = exportHazard.disabled = false;
      exportCancel.hidden = true;
    }

    aimagSelect.onchange = () => { aimag = aimagSelect.value; soum = ''; changeScope(); };
    filterSoum.onchange = () => { soum = filterSoum.value; changeScope(); };
    filterYear.onchange = () => { year = Number(filterYear.value) || null; changeScope(); };
    latestToggle.onclick = () => { latest = !latest; changeScope(); };
    const example = $('method-example');
    example.addEventListener('toggle', () => {
      const output = $('example-results');
      if (!example.open || output.hasChildNodes()) return;
      output.append(...reportView(C.compute(exampleInputs()), {
        title: 'Арга зүйн жишээ үнэлгээ',
        note: 'Энэ хэсэгт тооцооллыг жишээ өгөгдлөөр үзүүлэв.',
        example: true,
      }));
    });
    retry.onclick = reloadPublicData;
    filterRetry.onclick = reloadPublicData;
    refresh.onclick = () => { reloadPublicData(); loadList(); };
    prev.onclick = () => loadList(page - 1);
    next.onclick = () => loadList(page + 1);
    library.addEventListener('toggle', () => loadList());
    exportHazard.append(...C.HAZARDS.map((hazard) => h('option', { value: hazard.id }, hazard.name)));
    exportJson.onclick = () => exportPublic('json');
    exportCsv.onclick = () => exportPublic('csv');
    exportCancel.onclick = () => downloadRequest?.abort();
    publisherToggle.onclick = () => {
      const opening = publisherPanel.hidden;
      if (opening && userId) checkPermission();
      showPublisher(opening);
      if (opening) (userId ? signOut : $('publisher-email')).focus();
    };
    publisherPanel.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      showPublisher(false);
      requestedSurvey = false;
      publisherToggle.focus();
    });
    surveySignIn.onclick = () => {
      showPublisher(true);
      $('publisher-email').focus();
    };
    locationRetry.onclick = prepareSurvey;
    surveyAimag.onchange = () => {
      renderSurveySoums();
      setDraftLocation(undefined, surveyAimag.value);
    };
    soumSelect.onchange = () => {
      const match = soums.find((entry) => entry.id === soumSelect.value);
      setDraftLocation(match?.id, match ? locationName(match) : surveyAimag.value);
    };

    renderFilters();
    renderPublisher();
    window.addEventListener('focus', () => { if (userId) checkPermission(); });
    reloadPublicData();
    return {
      updateLocation, requestSurvey, openPublished,
      openArchive: () => {
        library.open = true;
      },
    };
  }

  window.AssessmentLibrary = { init };
})();
