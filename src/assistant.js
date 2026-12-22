(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const form = $('assistant-form');
  const question = $('assistant-question');
  const send = $('assistant-send');
  const reset = $('assistant-reset');
  const welcome = $('assistant-welcome');
  const transcript = $('assistant-messages');
  const status = $('assistant-status');
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && location.protocol === 'http:';
  const direct = document.currentScript?.dataset.direct === 'true';
  const base = direct ? location.origin : window.RISK_SURVEY_ASSISTANT_URL || (local ? 'http://127.0.0.1:8001' : '');
  const service = base.replace(/\/+$/, '');
  const endpoint = service ? service + '/chat' : '';
  let busy = false;
  let openedDirect = false;
  let history = [];

  function updateControls() {
    status.classList.toggle('assistant-loading', busy);
    send.disabled = busy || !endpoint || !question.value.trim();
    reset.disabled = busy || !history.length;
    question.disabled = busy || !endpoint;
  }

  function message(role, content, sources = []) {
    const entry = document.createElement('article');
    entry.className = 'assistant-message assistant-message-' + role;
    const label = document.createElement('strong');
    label.textContent = role === 'user' ? 'Та' : 'AI туслах';
    const text = document.createElement('p');
    text.textContent = role === 'assistant'
      ? content.replace(/^#{1,6}\s+/gm, '').replace(/\*\*([^*\n]+)\*\*/g, '$1')
      : content;
    entry.append(label, text);
    const usable = sources.filter((source) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(source.id || ''));
    if (usable.length) {
      const details = document.createElement('details');
      const heading = document.createElement('summary');
      heading.textContent = 'Эх сурвалжууд (' + usable.length + ')';
      const list = document.createElement('ul');
      for (const source of usable) {
        const item = document.createElement('li');
        const link = document.createElement('a');
        const url = new URL(direct ? $('survey-home').href : location.href);
        url.search = '';
        url.hash = '';
        url.searchParams.set('assessment', source.id);
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = [source.aimag, source.soum_name].filter(Boolean).join(', ') || 'Үнэлгээ';
        link.textContent += ' · ' + (source.year ? source.year + ' он' : 'Он тэмдэглээгүй');
        item.append(link);
        list.append(item);
      }
      details.append(heading, list);
      entry.append(details);
    }
    welcome.hidden = true;
    transcript.hidden = false;
    transcript.append(entry);
    transcript.scrollTop = transcript.scrollHeight;
    return entry;
  }

  function setStatus(text, error = false) {
    status.textContent = text;
    status.classList.toggle('survey-error', error);
  }

  function offerDirectChat() {
    if (direct || !window.RISK_SURVEY_ASSISTANT_URL) return;
    const link = document.createElement('a');
    link.href = service + '/';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.onclick = () => { openedDirect = true; };
    link.textContent = 'AI туслахыг шинэ цонхонд нээх';
    status.append(' ', link);
  }

  let pendingHealth;
  function checkHealth(timeout = 30000) {
    if (pendingHealth) return pendingHealth;
    pendingHealth = (async () => {
      const probe = new AbortController();
      const timer = setTimeout(() => probe.abort(), timeout);
      try {
        const response = await fetch(service + '/health', { signal: probe.signal, cache: 'no-store' });
        if (response.ok) return await response.json();
      } catch {
        // The host may return a loading page or a network timeout during startup.
      } finally {
        clearTimeout(timer);
      }
    })().finally(() => { pendingHealth = undefined; });
    return pendingHealth;
  }

  // Wake Render while the visitor types. Share the GET with an immediate submission.
  if (window.RISK_SURVEY_ASSISTANT_URL) {
    $('show-assistant').addEventListener('click', () => { if (!busy) checkHealth(); });
  }

  async function waitForHostedBackend() {
    if (!window.RISK_SURVEY_ASSISTANT_URL) return;
    const deadline = Date.now() + 150000;
    while (Date.now() < deadline) {
      const health = await checkHealth(Math.min(30000, deadline - Date.now()));
      if (openedDirect) throw new Error('Асуултыг үндсэн сайтаас илгээгээгүй.');
      if (health?.ready === true) return;
      if (health?.ready === false) throw new Error('AI туслахын API түлхүүр серверт тохируулаагүй байна.');
      setStatus('Сервертэй холбогдож байна. Хөтөч холболтыг хориглосон бол туслахыг тусад нь нээнэ үү.');
      offerDirectChat();
      if (Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    throw new Error('AI туслахын сервер бэлэн болсонгүй. Түр хүлээгээд дахин оролдоно уу.');
  }

  question.addEventListener('input', updateControls);
  for (const example of welcome.querySelectorAll('button')) {
    example.disabled = !endpoint;
    example.onclick = () => {
      question.value = example.textContent;
      question.focus();
      updateControls();
    };
  }
  reset.onclick = () => {
    history = [];
    transcript.replaceChildren();
    transcript.hidden = true;
    welcome.hidden = false;
    question.value = '';
    setStatus('');
    updateControls();
    question.focus();
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    const content = question.value.trim();
    if (!content || busy || !endpoint) return;
    const userMessage = { role: 'user', content };
    const entry = message('user', content);
    busy = true;
    openedDirect = false;
    question.value = '';
    updateControls();
    setStatus('AI туслахтай холбогдож байна…');
    let timeout;
    try {
      await waitForHostedBackend();
      setStatus('Хариулт бэлтгэж байна…');
      const controller = new AbortController();
      timeout = setTimeout(() => controller.abort(), 115000);
      const messages = [...history.slice(-12), userMessage];
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }), signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'AI туслах хариулж чадсангүй.');
      if (typeof result.answer !== 'string' || !result.answer.trim()) throw new Error('Хариулт хоосон байна.');
      message('assistant', result.answer, Array.isArray(result.sources) ? result.sources : []);
      history.push(userMessage, { role: 'assistant', content: result.answer.slice(0, 8000) });
      setStatus('');
    } catch (error) {
      entry.remove();
      if (!transcript.hasChildNodes()) {
        welcome.hidden = false;
        transcript.hidden = true;
      }
      question.value = content;
      setStatus(error.name === 'AbortError' ? 'Хариулт хэт удаж байна. Дахин оролдоно уу.' :
        error instanceof TypeError || error instanceof SyntaxError ? 'AI туслахын сервертэй холбогдож чадсангүй. Дахин оролдоно уу.' : error.message, true);
      offerDirectChat();
    } finally {
      clearTimeout(timeout);
      busy = false;
      updateControls();
      if (!$('assistant-page').hidden) question.focus();
    }
  };

  if (!endpoint) setStatus('AI туслахын серверийн хаяг хараахан тохируулагдаагүй байна.');
  updateControls();
})();
