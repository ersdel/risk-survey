(function () {
  'use strict';
  const C = window.RiskCore;
  const P = window.PublicData;
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
  const SDK_HASH = 'sha384-A97u3Qnt9GZHURO9YJZRe7VQgGUeFzcv6I1oIGnUTxQrCxnpQMwR0/G8F2zt9abZ';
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

  function authFailure(code, fallback) {
    if (code === 'otp_expired' || code === 'flow_state_expired' || code === 'flow_state_not_found') {
      return `Холбоос хүчингүй эсвэл хугацаа нь дууссан байна. Шинэ холбоос авна уу. (${code})`;
    }
    if (code === 'bad_code_verifier' || code === 'pkce_code_verifier_not_found') {
      return `Шинэ холбоос хүсэж, хүсэлт илгээсэн хөтчөөрөө нээнэ үү. (${code})`;
    }
    return /^[a-z][a-z0-9_]{0,63}$/.test(code ?? '') ? `${fallback} (${code})` : fallback;
  }

  function loadSdk() {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(failed, 15000);
      function failed() {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('Supabase SDK unavailable'));
      }
      script.src = SDK_URL;
      script.integrity = SDK_HASH;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        clearTimeout(timeout);
        if (window.supabase?.createClient) resolve(window.supabase);
        else failed();
      };
      script.onerror = failed;
      document.head.append(script);
    });
  }

  function invalidSubmission(field, message) {
    return Object.assign(new Error(message), { field });
  }

  function submission(draft, soum) {
    if (!soum) throw invalidSubmission('location', 'Илгээхийн өмнө сум, дүүргээ сонгоно уу.');
    const year = draft.year ? Number(draft.year) : null;
    const thresholds = draft.thresholds ?? null;
    if (year !== null && (!Number.isInteger(year) || year < 2000 || year > 2100)) {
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

  function init({ getDraft, setDraftLocation, showValidation, clearValidation, showDashboard,
    onPublicChange, h, icon, tableRegion, download, reportView, publicReport }) {
    const dashboardStatus = $('dashboard-status');
    const retry = $('dashboard-retry');
    const filterStatus = $('filter-status');
    const filterRetry = $('filter-retry');
    const results = $('dashboard-results');
    const aimagSelect = $('filter-aimag');
    const filterSoum = $('filter-soum');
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
    const confirmLink = $('publisher-confirm-link');
    const signOut = $('publisher-sign-out');
    const publish = $('assessment-publish');
    const soumSelect = $('assessment-soum');
    const submissionStatus = $('submission-status');
    const locationStatus = $('survey-location-status');
    const locationRetry = $('survey-location-retry');
    const surveySignIn = $('survey-sign-in');
    const here = new URL(location.href);
    const hash = new URLSearchParams(here.hash.slice(1));
    const authCode = here.searchParams.get('code');
    let linkToken = hash.get('token_hash');
    const errorParams = ['error', 'error_code', 'error_description'];
    const hashError = errorParams.some((name) => hash.has(name));
    const authError = hashError || errorParams.some((name) => here.searchParams.has(name));
    const callbackErrorCode = here.searchParams.get('error_code') || hash.get('error_code');
    if (authCode || authError || linkToken) {
      for (const name of ['code', ...errorParams]) here.searchParams.delete(name);
      if (hashError || linkToken) here.hash = '';
      history.replaceState(history.state, '', here);
    }

    let client, connection, catalogRequest, catalogueSource;
    let userId = null, access = {}, publisherBusy = false, permissionRequest = 0, pendingSubmission;
    let soums = [], areas = [], aimag = '', soum = '', latest = false;
    let areaLoad, areasKnown = false;
    let page = 0, listRequest = 0, dashboardRequest = 0, areaRequest = 0;
    let selectedId, selectedRow, renderedRow, sourceRequest, downloadRequest;

    function scopeLabel() {
      const area = areas.find((entry) => entry.soum_id === soum);
      return area ? title(area) : aimag || 'Бүх нутаг дэвсгэр';
    }

    function withScope(query) {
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
        const { data, error } = await client.from('published_assessment_areas')
          .select('soum_id,' + LOCATION_FIELDS).order('aimag').order('soum_name');
        if (error) throw error;
        if (request !== areaRequest) return;
        areas = data;
        areasKnown = true;
        const previousAimag = aimag, previousSoum = soum;
        renderFilters();
        if (aimag !== previousAimag || soum !== previousSoum) changeScope();
      } catch {
        if (request === areaRequest && client) {
          areasKnown = false;
          filterStatus.textContent = 'Нутаг дэвсгэрийн шүүлтүүрийг ачаалж чадсангүй.';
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
            return h('td', { class: rating ? 's' + rating : '' }, rating || '—');
          })));
        section.append(
          h('p', { class: 'scroll-hint muted' }, 'Бусад аюулын баганыг харахын тулд хүснэгтийг хажуу тийш гүйлгэнэ үү.'),
          tableRegion(sheet.title, h('table', {}, header, h('tbody', {}, answers))),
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
      const report = window.GeographyData.supported(row) ? publicReport(C.compute(draft.inputs), {
        title: heading, note, thresholds: draft.thresholds, count: 1,
        areaCount: window.DashboardMetrics.countAreas([row]), metadata: P.publishedMetadata([row]),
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
          const { data, error } = await client.rpc('get_assessment_average', {
            aimag_filter: aimag || null, soum_filter: soum || null,
          });
          if (error) throw error;
          if (data.count) await areaLoad;
          if (request !== dashboardRequest) return;
          setDashboardState(data.count ? 'ready' : 'empty',
            data.count ? '' : 'Мэдээлэл байхгүй. Сонгосон хүрээнд нийтлэгдсэн үнэлгээ алга.');
          if (data.count) {
            const scopedAreas = areas.filter((entry) => (!aimag || entry.aimag === aimag) && (!soum || entry.soum_id === soum));
            const metadataRequest = P.readRecords(client, { aimag, soum }, { signal }).then(P.publishedMetadata);
            results.replaceChildren(...publicReport(C.computeAverage(data.rating_totals, data.count), {
              title: 'Нийтлэгдсэн үнэлгээний дундаж',
              note: scopeLabel() + ' · ' + data.count.toLocaleString('mn-MN') + ' нийтлэгдсэн үнэлгээнд үндэслэв.',
              count: data.count, ratingTotals: data.rating_totals, metadataRequest, aggregation: 'all',
              areaCount: areasKnown ? window.DashboardMetrics.countAreas(scopedAreas) : null,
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
      areaLoad = loadAreas();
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
        onPublicChange();
        reloadPublicData();
        loadList();
      } catch {
        message.textContent = 'Үнэлгээг устгаж чадсангүй. Дахин оролдоно уу.';
      } finally {
        button.disabled = false;
      }
    }

    function updateLocation() {
      const draft = getDraft();
      const match = soums.find((entry) => entry.id === draft.soumId)
        || soums.find((entry) => normalizeArea(locationName(entry)) === normalizeArea(draft.area));
      soumSelect.value = match?.id ?? '';
    }

    function renderPublisher() {
      publisherLabel.textContent = userId ? 'Миний бүртгэл' : 'Нэвтрэх';
      signIn.hidden = !!userId || !!linkToken;
      confirmLink.hidden = !!userId || !linkToken;
      confirmLink.disabled = publisherBusy;
      surveySignIn.hidden = !!userId;
      signIn.querySelector('button').disabled = publisherBusy;
      $('publisher-actions').hidden = !userId;
      signOut.disabled = publisherBusy;
      publish.hidden = !access.can_publish;
      publish.disabled = publisherBusy || !soums.length;
      soumSelect.disabled = publisherBusy || !soums.length;
    }

    async function checkPermission() {
      const request = ++permissionRequest;
      access = {};
      renderPublisher();
      publisherStatus.textContent = 'Илгээх эрхийг шалгаж байна…';
      try {
        const { data, error } = await client.rpc('can_publish_assessments');
        if (error) throw error;
        if (request !== permissionRequest) return;
        access = { can_publish: data === true };
        publisherStatus.textContent = access.can_publish ? 'Үнэлгээ илгээх эрхтэй.' : 'Энэ бүртгэлд үнэлгээ илгээх эрх олгоогүй байна.';
        if (soums.length) submissionStatus.textContent = access.can_publish ? '' : publisherStatus.textContent;
      } catch {
        if (request === permissionRequest) publisherStatus.textContent = 'Илгээх эрхийг шалгаж чадсангүй. Дахин оролдоно уу.';
      } finally {
        if (request === permissionRequest) renderPublisher();
      }
    }

    function setSession(session) {
      const id = session?.user?.id ?? null;
      if (id === userId) return;
      userId = id;
      pendingSubmission = undefined;
      if (id) checkPermission();
      else {
        permissionRequest++;
        access = {};
        publisherStatus.textContent = '';
        submissionStatus.textContent = 'Үнэлгээ илгээхийн тулд нэвтэрнэ үү.';
        renderPublisher();
      }
      updateDeleteButton();
    }

    function readCatalogue(refresh = false) {
      if (refresh) catalogueSource = undefined;
      if (!catalogueSource) {
        const request = (async () => {
          await ensureConnection();
          const { data, count, error } = await client.from('soums').select('id,aimag,name', { count: 'exact' })
            .order('aimag').order('name').order('id');
          if (error) throw error;
          return { rows: data, complete: count === data.length };
        })();
        catalogueSource = request;
        request.catch(() => { if (catalogueSource === request) catalogueSource = undefined; });
      }
      return catalogueSource;
    }

    async function prepareSurvey() {
      if (userId && !access.can_publish) checkPermission();
      if (catalogRequest) return catalogRequest;
      locationRetry.hidden = true;
      locationStatus.textContent = 'Сум, дүүргийн жагсаалтыг ачаалж байна…';
      submissionStatus.textContent = locationStatus.textContent;
      catalogRequest = (async () => {
        try {
          const { rows } = await readCatalogue();
          soums = rows;
          soumSelect.replaceChildren(h('option', { value: '' }, 'Сум, дүүрэг сонгох'),
            ...soums.map((entry) => h('option', { value: entry.id }, locationName(entry))));
          updateLocation();
          locationStatus.textContent = soums.length ? '' : 'Сум, дүүргийн жагсаалт хоосон байна.';
          if (!soums.length) submissionStatus.textContent = locationStatus.textContent;
          else submissionStatus.textContent = userId ? publisherStatus.textContent : 'Үнэлгээ илгээхийн тулд нэвтэрнэ үү.';
          renderPublisher();
        } catch {
          catalogRequest = undefined;
          locationStatus.textContent = 'Сум, дүүргийн жагсаалтыг ачаалж чадсангүй. Үнэлгээний хариултаа үргэлжлүүлэн бөглөж болно.';
          locationRetry.hidden = false;
          submissionStatus.textContent = '«Ерөнхий мэдээлэл» хэсэгт сум, дүүргийн жагсаалтыг дахин ачаална уу.';
        }
      })();
      return catalogRequest;
    }

    async function connect() {
      const config = window.RISK_SURVEY_SUPABASE;
      if (!config?.url || !config.publishableKey?.startsWith('sb_publishable_')) {
        throw new Error('Нийтийн сангийн холболт тохируулаагүй байна.');
      }
      if (!window.isSecureContext || !['http:', 'https:'].includes(location.protocol)) {
        throw new Error('Судалгааг HTTPS эсвэл http://localhost:8000 хаягаар нээнэ үү.');
      }
      try {
        const endpoint = new URL(config.url);
        const local = endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname);
        if (endpoint.protocol !== 'https:' && !local) throw new Error('Invalid Supabase URL');
        const sdk = await loadSdk();
        const connected = sdk.createClient(endpoint.href, config.publishableKey, {
          auth: { flowType: 'pkce', detectSessionInUrl: false },
          db: { timeout: 12000, retry: false },
          global: { fetch: (url, options) => fetch(url, { ...options, signal: options?.signal || AbortSignal.timeout(12000) }) },
        });
        let callbackError = authError ? { code: callbackErrorCode } : null;
        if (authCode) {
          const { error } = await connected.auth.exchangeCodeForSession(authCode);
          callbackError = error;
        }
        const { data, error } = await connected.auth.getSession();
        client = connected;
        publisherStatus.textContent = '';
        setSession(data.session);
        renderPublisher();
        client.auth.onAuthStateChange((event, session) => {
          if (event !== 'INITIAL_SESSION') setTimeout(() => setSession(session), 0);
        });
        if (callbackError || error) publisherStatus.textContent = authFailure((callbackError || error).code,
          'Нэвтэрч чадсангүй. Шинэ холбоосыг энэ хөтчөөр дахин нээнэ үү.');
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

    signIn.onsubmit = async (event) => {
      event.preventDefault();
      if (publisherBusy) return;
      publisherBusy = true;
      renderPublisher();
      publisherStatus.textContent = 'Нэвтрэх холбоос хүсэж байна…';
      try {
        await ensureConnection();
        const redirect = new URL(location.pathname, location.origin);
        const { error } = await client.auth.signInWithOtp({
          email: $('publisher-email').value.trim(),
          options: { shouldCreateUser: false, emailRedirectTo: redirect.href },
        });
        if (error) throw error;
        publisherStatus.textContent = 'Имэйлээ шалгаж, холбоосыг энэ хөтчөөр нээнэ үү.';
      } catch (error) {
        publisherStatus.textContent = authFailure(error.code,
          'Нэвтрэх холбоос хүсэж чадсангүй. Имэйлээ шалгаад дахин оролдоно уу.');
      } finally {
        publisherBusy = false;
        renderPublisher();
      }
    };

    confirmLink.onclick = async () => {
      if (!linkToken || publisherBusy || userId) return;
      publisherBusy = true;
      renderPublisher();
      publisherStatus.textContent = 'Нэвтрэлтийг баталгаажуулж байна…';
      try {
        await ensureConnection();
        if (userId) return;
        const { data, error } = await client.auth.verifyOtp({ token_hash: linkToken, type: 'email' });
        linkToken = null;
        if (error) throw error;
        if (!data.session) throw new Error('Supabase returned no session');
        setSession(data.session);
      } catch (error) {
        publisherStatus.textContent = authFailure(error.code,
          'Нэвтэрч чадсангүй. Дахин оролдоно уу.');
      } finally {
        publisherBusy = false;
        renderPublisher();
      }
    };

    signOut.onclick = async () => {
      publisherBusy = true;
      renderPublisher();
      try {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw error;
        setSession(null);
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
      const year = payload.year ? ' · ' + payload.year + ' он' : ' · Он тэмдэглээгүй';
      if (!confirm(payload.area + year + '\n' + filled + ' / ' + total + ' хариулт бөглөсөн.\n\n'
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
        latest = false;
        if (!areas.some((area) => area.soum_id === soum)) {
          areas = [...areas, { aimag, soum_id: soum, soum_name: location.name }];
        }
        renderFilters();
        submissionStatus.textContent = 'Үнэлгээг илгээлээ.';
        onPublicChange();
        showPublisher(false);
        showDashboard();
        loadDashboard(true);
        loadList();
        areaLoad = loadAreas();
      } catch (error) {
        if (error.code === '42501') access.can_publish = false;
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
      const scope = all ? {} : { aimag, soum };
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
      if (opening && userId && !access.can_publish) checkPermission();
      showPublisher(opening);
      if (opening) (userId ? signOut : linkToken ? confirmLink : $('publisher-email')).focus();
    };
    publisherPanel.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      showPublisher(false);
      publisherToggle.focus();
    });
    surveySignIn.onclick = () => {
      showPublisher(true);
      (linkToken ? confirmLink : $('publisher-email')).focus();
    };
    locationRetry.onclick = prepareSurvey;
    soumSelect.onchange = () => {
      const match = soums.find((entry) => entry.id === soumSelect.value);
      setDraftLocation(match?.id, match ? locationName(match) : '');
    };

    renderFilters();
    renderPublisher();
    if (authCode || authError || linkToken) showPublisher(true);
    reloadPublicData();
    return {
      updateLocation, prepareSurvey, readCatalogue, openPublished, publicationTime,
      publicClient: async () => { await ensureConnection(); return client; },
      openArchive: () => {
        library.open = true;
      },
    };
  }

  window.AssessmentLibrary = { init };
})();
