(function () {
  'use strict';
  const Auth = window.SurveyAuth;
  const $ = (id) => document.getElementById(id);
  const status = $('admin-status');
  const login = $('admin-login');
  const signIn = $('admin-sign-in');
  const signOut = $('admin-sign-out');
  const content = $('admin-content');
  const create = $('admin-create');
  const list = $('admin-users');
  const assessmentPanel = $('admin-assessments');
  const assessmentList = $('admin-assessment-list');
  const prev = $('admin-assessments-prev'), next = $('admin-assessments-next');
  const PAGE_SIZE = 25;
  const date = new Intl.DateTimeFormat('mn-MN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ulaanbaatar' });
  let client, session, permitted = false, busy = false, generation = 0;
  let selectedUser, assessmentPage = 0;

  try { document.documentElement.dataset.theme = localStorage.getItem('risk-survey-theme') === 'dark' ? 'dark' : 'light'; } catch {}

  function render() {
    login.hidden = !!session;
    signOut.hidden = !session;
    content.hidden = !permitted;
    document.querySelectorAll('form button, #admin-refresh, #admin-users button, #admin-sign-out, #admin-assessments button')
      .forEach((button) => { button.disabled = busy; });
    assessmentPanel.hidden = !permitted || !selectedUser;
    if (!permitted) {
      list.replaceChildren();
      create.reset();
    }
  }

  function button(label, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.disabled = busy;
    control.onclick = action;
    return control;
  }

  function closeAssessments() {
    selectedUser = undefined;
    assessmentPage = 0;
    assessmentList.replaceChildren();
    assessmentPanel.hidden = true;
  }

  function renderUsers(users) {
    list.replaceChildren();
    $('admin-empty').hidden = users.length > 0;
    for (const user of users) {
      const row = document.createElement('tr');
      const email = row.insertCell();
      email.textContent = user.email;
      const state = row.insertCell();
      state.textContent = !user.active ? 'Идэвхгүй' : user.is_admin ? 'Админ' : 'Идэвхтэй';
      const count = user.assessment_count ?? 0;
      row.insertCell().append(button(`${count} үнэлгээ харах`, () => operation(async () => {
        selectedUser = user;
        assessmentPage = 0;
        assessmentList.replaceChildren();
        $('admin-assessments-title').textContent = user.email + ' — Үнэлгээ';
        $('admin-assessments-empty').hidden = true;
        prev.hidden = next.hidden = true;
        await loadAssessments();
        assessmentPanel.scrollIntoView({ block: 'start' });
      }, 'Үнэлгээний жагсаалтыг ачааллаа.')));
      const actions = row.insertCell();
      if (!user.is_admin) {
        const group = document.createElement('div');
        group.className = 'actions';
        group.append(button(user.active ? 'Идэвхгүй болгох' : 'Идэвхжүүлэх', () => operation(async () => {
          await Auth.accountAction(client, { action: 'set-active', id: user.id, active: !user.active });
          await loadUsers();
        }, 'Хэрэглэгчийн төлөвийг шинэчиллээ.')));
        group.append(button('Бүртгэл устгах', () => {
          if (count) {
            status.textContent = 'Бүртгэлийг устгахын өмнө хэрэглэгчийн үнэлгээг устгана уу.';
            return;
          }
          if (!confirm(`${user.email} хэрэглэгчийн бүртгэлийг бүрмөсөн устгах уу?`)) return;
          operation(async () => {
            await Auth.accountAction(client, { action: 'delete-user', id: user.id });
            await loadUsers();
          }, 'Хэрэглэгчийн бүртгэлийг устгалаа.');
        }));
        actions.append(group);
      }
      list.append(row);
    }
    if (selectedUser) {
      const updated = users.find((user) => user.id === selectedUser.id);
      if (updated) selectedUser = updated;
      else closeAssessments();
    }
  }

  async function loadAssessments(page = assessmentPage) {
    if (!selectedUser || !permitted) return;
    const current = generation;
    const target = selectedUser.id;
    const { data, error } = await client.rpc('admin_user_assessments', {
      target_id: target, assessment_offset: page * PAGE_SIZE,
    });
    if (error) throw error;
    if (current !== generation || selectedUser?.id !== target || !permitted) return;
    if (!data.length && page > 0) return loadAssessments(page - 1);
    assessmentPage = page;
    $('admin-assessments-title').textContent = selectedUser.email + ' — Үнэлгээ';
    assessmentPanel.hidden = false;
    assessmentList.replaceChildren();
    for (const assessment of data.slice(0, PAGE_SIZE)) {
      const row = document.createElement('tr');
      row.insertCell().textContent = assessment.area || '—';
      row.insertCell().textContent = assessment.year ?? '—';
      row.insertCell().textContent = date.format(new Date(assessment.created_at));
      const actions = document.createElement('div');
      actions.className = 'actions';
      const view = document.createElement('a');
      view.href = 'index.html?assessment=' + encodeURIComponent(assessment.id);
      view.textContent = 'Харах';
      actions.append(view, button('Устгах', () => {
        if (!confirm('Энэ нийтлэгдсэн үнэлгээг бүрмөсөн устгах уу?')) return;
        operation(async () => {
          const { data: removed, error: deleteError } = await client.from('assessments')
            .delete().eq('id', assessment.id).select('id').maybeSingle();
          if (deleteError || !removed) throw deleteError || new Error('Assessment unavailable');
          await loadUsers();
        }, 'Үнэлгээг устгалаа.');
      }));
      row.insertCell().append(actions);
      assessmentList.append(row);
    }
    $('admin-assessments-empty').hidden = data.length > 0;
    prev.hidden = assessmentPage === 0;
    next.hidden = data.length <= PAGE_SIZE;
  }

  async function loadUsers() {
    const current = generation;
    const { users } = await Auth.accountAction(client, { action: 'list' });
    if (current === generation && permitted) {
      renderUsers(users);
      if (selectedUser) await loadAssessments();
    }
  }

  async function checkSession(next) {
    const current = ++generation;
    if (session?.user.id !== next?.user.id) closeAssessments();
    session = next;
    permitted = false;
    render();
    if (!session) {
      status.textContent = 'Имэйл хаяг, нууц үгээр нэвтэрнэ үү.';
      return;
    }
    status.textContent = 'Админы эрхийг шалгаж байна…';
    try {
      const access = await Auth.readAccess(client);
      if (current !== generation) return;
      permitted = access.is_admin === true;
      render();
      if (!permitted) {
        closeAssessments();
        status.textContent = !access.password_session ? 'Гараад имэйл, нууц үгээр дахин нэвтэрнэ үү.'
          : 'Энэ бүртгэлд админы эрх олгоогүй байна.';
        return;
      }
      await loadUsers();
      if (current === generation) status.textContent = 'Админаар нэвтэрлээ.';
    } catch (error) {
      if (current === generation) {
        permitted = false;
        render();
        status.textContent = Auth.actionError(error);
      }
    }
  }

  async function operation(action, message) {
    if (busy || !permitted) return;
    busy = true;
    render();
    const current = generation;
    status.textContent = 'Түр хүлээнэ үү…';
    try {
      await action();
      if (current === generation) status.textContent = message;
    } catch (error) {
      if (current === generation) status.textContent = Auth.actionError(error);
      if (error.code === 'access_denied') await checkSession(session);
    } finally {
      busy = false;
      render();
    }
  }

  signIn.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    render();
    status.textContent = 'Нэвтэрч байна…';
    try {
      client = await Auth.getClient();
      await checkSession(await Auth.signIn(client, $('admin-email').value, $('admin-password').value));
    } catch (error) {
      status.textContent = Auth.loginError(error);
    } finally {
      $('admin-password').value = '';
      busy = false;
      render();
    }
  };

  signOut.onclick = async () => {
    busy = true;
    render();
    try {
      const { error } = await client.auth.signOut({ scope: 'local' });
      await checkSession(null);
      if (error) status.textContent = 'Энэ хөтчөөс гарлаа. Холболтыг шалгана уу.';
    } catch {
      status.textContent = 'Гарч чадсангүй. Дахин оролдоно уу.';
    } finally {
      busy = false;
      render();
    }
  };

  create.onsubmit = async (event) => {
    event.preventDefault();
    const password = $('new-account-password').value;
    if (password !== $('new-account-repeat').value) {
      status.textContent = 'Нууц үгнүүд таарахгүй байна.';
      return;
    }
    await operation(async () => {
      try {
        await Auth.accountAction(client, { action: 'create', email: $('new-account-email').value, password });
        create.reset();
        await loadUsers();
      } finally {
        $('new-account-password').value = '';
        $('new-account-repeat').value = '';
      }
    }, 'Хэрэглэгчийн бүртгэлийг үүсгэлээ.');
  };
  $('admin-refresh').onclick = () => operation(loadUsers, 'Жагсаалтыг шинэчиллээ.');
  $('admin-close-assessments').onclick = closeAssessments;
  prev.onclick = () => operation(() => loadAssessments(assessmentPage - 1), 'Үнэлгээний жагсаалтыг ачааллаа.');
  next.onclick = () => operation(() => loadAssessments(assessmentPage + 1), 'Үнэлгээний жагсаалтыг ачааллаа.');

  async function start() {
    try {
      client = await Auth.getClient();
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      client.auth.onAuthStateChange((event, next) => {
        if (event !== 'INITIAL_SESSION') setTimeout(() => {
          if (next?.user.id !== session?.user.id || event === 'TOKEN_REFRESHED') checkSession(next);
        }, 0);
      });
      await checkSession(data.session);
      window.addEventListener('focus', () => { if (session && !busy) checkSession(session); });
    } catch {
      status.textContent = 'Холбогдож чадсангүй. Хуудсаа дахин ачаална уу.';
    }
  }
  start();
})();
