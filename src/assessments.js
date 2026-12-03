(function () {
  'use strict';
  const C = window.RiskCore;
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
  const SDK_HASH = 'sha384-A97u3Qnt9GZHURO9YJZRe7VQgGUeFzcv6I1oIGnUTxQrCxnpQMwR0/G8F2zt9abZ';
  const LIST_FIELDS = 'id,created_at,area,year,soum_id';
  const DETAIL_FIELDS = LIST_FIELDS + ',inputs,thresholds';
  const LOCATION_FIELDS = 'aimag,soum_name';
  const PAGE_SIZE = 20;
  const $ = (id) => document.getElementById(id);
  const dateFormat = new Intl.DateTimeFormat('mn-MN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ulaanbaatar' });
  const locationName = (soum) => [soum.aimag, soum.name].join(', ');
  const normalizeArea = (area) => String(area ?? '').trim().replace(/\s*,\s*/g, ', ').toLowerCase();
  const title = (row) => [[row.aimag, row.soum_name].filter(Boolean).join(', ') || row.area, row.year]
    .filter(Boolean).join(' · ') || 'Үнэлгээ';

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

  function submission(draft, soum) {
    if (!soum) throw new Error('Илгээхийн өмнө сум, дүүргээ сонгоно уу.');
    const year = draft.year ? Number(draft.year) : null;
    const thresholds = draft.thresholds ?? null;
    if (year !== null && (!Number.isInteger(year) || year < 2000 || year > 2100)) {
      throw new Error('Судалгааны оныг 2000–2100 хооронд оруулна уу.');
    }
    if (thresholds !== null && (!Array.isArray(thresholds) || thresholds.length !== 2 ||
        !thresholds.every(Number.isFinite) || thresholds[0] >= thresholds[1])) {
      throw new Error('Эрсдэлийн түвшний босгыг шалгана уу.');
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
    if (!filled) throw new Error('Илгээхийн өмнө дор хаяж нэг үзүүлэлт үнэлнэ үү.');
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

  function init({ getDraft, setDraftLocation, showDashboard, h, download, reportView }) {
    const dashboardStatus = $('dashboard-status');
    const retry = $('dashboard-retry');
    const filterStatus = $('filter-status');
    const filterRetry = $('filter-retry');
    const results = $('dashboard-results');
    const aimagSelect = $('filter-aimag');
    const filterSoum = $('filter-soum');
    const latestToggle = $('latest-only');
    const demoToggle = $('btn-demo');
    const library = $('assessment-library');
    const libraryStatus = $('library-status');
    const list = $('library-list');
    const refresh = $('library-refresh');
    const prev = $('library-prev');
    const next = $('library-next');
    const publisherToggle = $('publisher-toggle');
    const publisherPanel = $('publisher-panel');
    const publisherStatus = $('publisher-status');
    const signIn = $('publisher-sign-in');
    const signOut = $('publisher-sign-out');
    const publish = $('assessment-publish');
    const soumSelect = $('assessment-soum');
    const submissionStatus = $('submission-status');
    const here = new URL(location.href);
    const hash = new URLSearchParams(here.hash.slice(1));
    const authCode = here.searchParams.get('code');
    const errorParams = ['error', 'error_code', 'error_description'];
    const hashError = errorParams.some((name) => hash.has(name));
    const authError = hashError || errorParams.some((name) => here.searchParams.has(name));
    if (authCode || authError) {
      for (const name of ['code', ...errorParams]) here.searchParams.delete(name);
      if (hashError) here.hash = '';
      history.replaceState(history.state, '', here);
    }

    let client, connection, catalogRequest;
    let userId = null, access = {}, publisherBusy = false, permissionRequest = 0, pendingSubmission;
    let soums = [], areas = [], aimag = '', soum = '', demo = false, latest = false;
    let page = 0, listRequest = 0, dashboardRequest = 0, areaRequest = 0;
    let selectedId, selectedRow, renderedRow;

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
      aimagSelect.disabled = demo || !aimags.length;
      filterSoum.disabled = demo || !available.length;
      latestToggle.disabled = demo;
      latestToggle.setAttribute('aria-pressed', String(latest));
      demoToggle.setAttribute('aria-pressed', String(demo));
      library.hidden = demo || latest;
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
        const previousAimag = aimag, previousSoum = soum;
        renderFilters();
        if (aimag !== previousAimag || soum !== previousSoum) changeScope();
      } catch {
        if (request === areaRequest && client) {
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
          title(row), ' — ', dateFormat.format(new Date(row.created_at)), ' ',
          h('button', { type: 'button', onclick: () => {
            selectedId = row.id;
            showDashboard();
            loadDashboard(true);
          } }, 'Харах'))));
        libraryStatus.textContent = data.length ? '' : 'Энэ хуудсанд нийтлэгдсэн үнэлгээ алга.';
      } catch {
        if (request === listRequest) libraryStatus.textContent = 'Жагсаалтыг ачаалж чадсангүй. Дахин шинэчилнэ үү.';
      } finally {
        if (request === listRequest) refresh.disabled = prev.disabled = next.disabled = false;
      }
    }

    function answersView(inputs, sid) {
      const sheet = C.SHEETS[sid];
      const section = h('details', { class: sid === 'capacity' ? 'capacity-ratings' : '' }, h('summary', {}, sheet.title));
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
        section.append(h('table', {}, header, h('tbody', {}, answers)));
      });
      return section;
    }

    function renderPublished(row, focus) {
      renderedRow = row;
      const draft = { area: row.area ?? '', year: row.year === null ? '' : String(row.year), inputs: row.inputs };
      if (row.thresholds !== null) draft.thresholds = row.thresholds;
      if (row.soum_id) draft.soumId = row.soum_id;
      const message = h('p', { id: 'assessment-delete-status', role: 'status' });
      const buttons = h('div', { class: 'actions' },
        selectedId ? h('button', { type: 'button', onclick: () => {
          selectedId = selectedRow = undefined;
          loadDashboard();
        } }, 'Дундаж үнэлгээ рүү буцах') : null,
        h('button', { type: 'button', onclick: () =>
          download('assessment-' + row.id + '.json', JSON.stringify(draft, null, 2), 'application/json') }, 'JSON татах'),
        h('button', { id: 'assessment-delete', type: 'button', class: 'danger', hidden: true,
          onclick: (event) => deleteAssessment(row, event.currentTarget, message) }, 'Нийтэлсэн үнэлгээг устгах'));
      const heading = (latest ? 'Сүүлийн үнэлгээ' : 'Нийтлэгдсэн үнэлгээ') + ' — ' + title(row);
      const note = dateFormat.format(new Date(row.created_at)) + ' (Улаанбаатар)';
      results.replaceChildren(...reportView(C.compute(draft.inputs), {
        title: heading, note, thresholds: draft.thresholds, actions: h('div', {}, buttons, message),
      }), h('div', { class: 'panel published-answers' }, h('h2', {}, 'Судалгааны хариултууд'),
        C.SHEET_ORDER.map((sid) => answersView(draft.inputs, sid))));
      updateDeleteButton();
      if (focus) results.querySelector('h2').focus({ preventScroll: true });
    }

    async function loadDashboard(focus = false) {
      const request = ++dashboardRequest;
      dashboardStatus.textContent = '';
      retry.hidden = true;
      renderedRow = undefined;
      if (demo) {
        results.replaceChildren(...reportView(C.compute(exampleInputs()), {
          title: 'Жишээ өгөгдөл',
          note: 'Тооцооллыг үзүүлэх жишээ үнэлгээ.',
        }));
        return;
      }
      if (selectedRow && selectedRow.id === selectedId) {
        renderPublished(selectedRow, focus);
        return;
      }
      results.replaceChildren();
      dashboardStatus.textContent = 'Үнэлгээг ачаалж байна…';
      try {
        await ensureConnection();
        if (request !== dashboardRequest) return;
        if (selectedId || latest) {
          let query = client.from('published_assessments').select(DETAIL_FIELDS + ',' + LOCATION_FIELDS);
          query = selectedId ? query.eq('id', selectedId) : recent(withScope(query)).limit(1);
          const { data, error } = await query.maybeSingle();
          if (error) throw error;
          if (request !== dashboardRequest) return;
          dashboardStatus.textContent = data ? '' : 'Нийтлэгдсэн үнэлгээ олдсонгүй.';
          if (data) {
            if (selectedId) selectedRow = data;
            renderPublished(data, focus);
          }
        } else {
          const { data, error } = await client.rpc('get_assessment_average', {
            aimag_filter: aimag || null, soum_filter: soum || null,
          });
          if (error) throw error;
          if (request !== dashboardRequest) return;
          dashboardStatus.textContent = data.count ? '' : 'Энэ нутаг дэвсгэрт нийтлэгдсэн үнэлгээ алга.';
          if (data.count) {
            const area = areas.find((entry) => entry.soum_id === soum);
            const scope = area ? title(area) : aimag || 'Улсын хэмжээнд';
            results.replaceChildren(...reportView(C.computeAverage(data.rating_totals, data.count), {
              title: 'Дундаж үнэлгээ — ' + scope,
              note: data.count + ' нийтлэгдсэн үнэлгээний дундаж. Бөглөөгүй нүдийг 0 гэж тооцов.',
            }));
          }
        }
      } catch {
        if (request !== dashboardRequest) return;
        dashboardStatus.textContent = 'Үнэлгээг ачаалж чадсангүй. Дахин ачаална уу.';
        retry.hidden = false;
      }
    }

    function reloadPublicData() {
      loadAreas();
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

    function updateLocation() {
      const draft = getDraft();
      const match = soums.find((entry) => entry.id === draft.soumId)
        || soums.find((entry) => normalizeArea(locationName(entry)) === normalizeArea(draft.area));
      soumSelect.value = match?.id ?? '';
    }

    function renderPublisher() {
      publisherToggle.textContent = userId ? 'Миний бүртгэл' : 'Нэвтрэх';
      signIn.hidden = !!userId;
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

    async function prepareSurvey() {
      if (userId && !access.can_publish) checkPermission();
      if (catalogRequest) return catalogRequest;
      submissionStatus.textContent = 'Сум, дүүргийн жагсаалтыг ачаалж байна…';
      catalogRequest = (async () => {
        try {
          await ensureConnection();
          const { data, error } = await client.from('soums').select('id,aimag,name').order('aimag').order('name');
          if (error) throw error;
          soums = data;
          soumSelect.replaceChildren(h('option', { value: '' }, 'Сум, дүүрэг сонгох'),
            ...soums.map((entry) => h('option', { value: entry.id }, locationName(entry))));
          updateLocation();
          if (!soums.length) submissionStatus.textContent = 'Сум, дүүргийн жагсаалт хоосон байна.';
          else submissionStatus.textContent = userId ? publisherStatus.textContent : 'Үнэлгээ илгээхийн тулд нэвтэрнэ үү.';
          renderPublisher();
        } catch {
          catalogRequest = undefined;
          submissionStatus.textContent = 'Сум, дүүргийн жагсаалтыг ачаалж чадсангүй. «Судалгаа бөглөх» товчоор дахин оролдоно уу.';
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
        let callbackFailed = authError;
        if (authCode) {
          const { error } = await connected.auth.exchangeCodeForSession(authCode);
          callbackFailed = !!error;
        }
        const { data, error } = await connected.auth.getSession();
        client = connected;
        publisherStatus.textContent = '';
        setSession(data.session);
        renderPublisher();
        client.auth.onAuthStateChange((event, session) => {
          if (event !== 'INITIAL_SESSION') setTimeout(() => setSession(session), 0);
        });
        if (callbackFailed || error) publisherStatus.textContent =
          'Нэвтэрч чадсангүй. Шинэ холбоосоор энэ браузераас дахин оролдоно уу.';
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
        publisherStatus.textContent = 'Имэйлээ шалгаж, холбоосыг энэ браузераар нээнэ үү.';
      } catch {
        publisherStatus.textContent = 'Нэвтрэх холбоос хүсэж чадсангүй. Имэйлээ шалгаад дахин оролдоно уу.';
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
        submissionStatus.textContent = error.message;
        return;
      }
      if (!confirm('Нутаг дэвсгэр, он, хариулт болон босгыг нийтэд харуулахаар үнэлгээг илгээх үү?')) return;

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
        demo = latest = false;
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
        if (error.code === '42501') access.can_publish = false;
        submissionStatus.textContent = error.code === '42501'
          ? 'Үнэлгээ илгээх эрхгүй байна. Ноорог браузерт хадгалагдсан.'
          : 'Үнэлгээг илгээж чадсангүй. Ноорог браузерт хадгалагдсан. Дахин оролдоно уу.';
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

    aimagSelect.onchange = () => { aimag = aimagSelect.value; soum = ''; changeScope(); };
    filterSoum.onchange = () => { soum = filterSoum.value; changeScope(); };
    latestToggle.onclick = () => { latest = !latest; changeScope(); };
    demoToggle.onclick = () => {
      demo = !demo;
      renderFilters();
      loadDashboard();
      if (!demo) loadList();
    };
    retry.onclick = reloadPublicData;
    filterRetry.onclick = loadAreas;
    refresh.onclick = () => { reloadPublicData(); loadList(); };
    prev.onclick = () => loadList(page - 1);
    next.onclick = () => loadList(page + 1);
    library.addEventListener('toggle', () => loadList());
    publisherToggle.onclick = () => {
      if (publisherPanel.hidden && userId && !access.can_publish) checkPermission();
      showPublisher(publisherPanel.hidden);
    };
    soumSelect.onchange = () => {
      const match = soums.find((entry) => entry.id === soumSelect.value);
      setDraftLocation(match?.id, match ? locationName(match) : '');
    };

    if (authCode || authError) showPublisher(true);
    reloadPublicData();
    return { updateLocation, prepareSurvey };
  }

  window.AssessmentLibrary = { init };
})();
