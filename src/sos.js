(function () {
  'use strict';
  const S = window.SosCore;
  const KEY = 'sos-v1';
  const $ = (id) => document.getElementById(id);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  let pos = null, watchId = null;
  let st = { name: '', note: '', contacts: [] };

  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  // ?to=99112233:Сумын ОБ,88001122 — урьдчилан бөглөсөн холбоос
  for (const c of S.parseContacts(location.search)) if (!st.contacts.some((x) => x.phone === c.phone)) st.contacts.push(c);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

  function msgText() {
    return pos ? S.buildMessage({ lat: pos.lat, lng: pos.lng, acc: pos.acc, name: st.name, note: st.note }) : '';
  }

  function renderContacts() {
    const box = $('contacts'); box.replaceChildren();
    if (!st.contacts.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Дугаар нэмээгүй байна.'; box.append(p); }
    st.contacts.forEach((c, i) => {
      const row = document.createElement('div'); row.className = 'contact';
      const label = document.createElement('div'); label.className = 'cl';
      const b = document.createElement('b'); b.textContent = c.name || 'Дугаар'; label.append(b, document.createElement('br'), document.createTextNode(c.phone));
      const sms = document.createElement('a'); sms.className = 'btn primary'; sms.textContent = 'SMS илгээх'; sms.dataset.role = 'sms'; sms.dataset.phone = c.phone;
      const call = document.createElement('a'); call.className = 'btn'; call.textContent = 'Залгах'; call.href = 'tel:' + c.phone;
      const del = document.createElement('button'); del.type = 'button'; del.className = 'x'; del.textContent = '✕'; del.setAttribute('aria-label', 'Устгах');
      del.onclick = () => { st.contacts.splice(i, 1); save(); renderContacts(); updateLinks(); };
      row.append(label, sms, call, del); box.append(row);
    });
    updateLinks();
  }

  function updateLinks() {
    const body = msgText();
    document.querySelectorAll('[data-role=sms]').forEach((a) => {
      if (body) { a.href = S.smsHref(a.dataset.phone, body, ios); a.classList.remove('off'); a.removeAttribute('aria-disabled'); }
      else { a.removeAttribute('href'); a.classList.add('off'); a.setAttribute('aria-disabled', 'true'); }
    });
    const ta = $('msg'); if (document.activeElement !== ta) ta.value = body;
  }

  function show(p) {
    pos = p; $('result').hidden = false;
    $('coords').textContent = `${S.round5(p.lat)}, ${S.round5(p.lng)}`;
    const lvl = S.accuracyLevel(p.acc);
    const acc = $('acc'); acc.className = 'acc ' + lvl;
    acc.textContent = `Нарийвчлал: ±${Math.round(p.acc)} м — ` + (lvl === 'good' ? 'сайн, илгээж болно' : lvl === 'ok' ? 'дунд, бага зэрэг хүлээвэл сайжирна' : 'муу, задгай газар гарч хүлээнэ үү');
    $('dms').textContent = `${S.fmtDMS(p.lat, true)}  ${S.fmtDMS(p.lng, false)}`;
    const ml = $('maplink'); ml.href = S.mapLink(p.lat, p.lng);
    updateLinks();
  }

  function stopWatch() { if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } }

  $('locate').onclick = () => {
    const status = $('status');
    if (!navigator.geolocation) { status.textContent = 'Таны хөтөч байршил тодорхойлохыг дэмжихгүй байна.'; return; }
    stopWatch(); status.textContent = 'Байршил тодорхойлж байна… задгай газар байвал илүү хурдан.';
    watchId = navigator.geolocation.watchPosition(
      (g) => { status.textContent = 'Байршил тодорхойлогдлоо. Нарийвчлал сайжирч байгаа тул хэдэн секунд хүлээж болно.'; show({ lat: g.coords.latitude, lng: g.coords.longitude, acc: g.coords.accuracy }); },
      (e) => { status.textContent = e.code === 1 ? 'Байршлын зөвшөөрөл өгөөгүй байна. Утасны тохиргооноос энэ хуудсад байршлыг зөвшөөрнө үү.' : 'Байршлыг тодорхойлж чадсангүй. Задгай газар гарч дахин оролдоно уу.'; stopWatch(); },
      { enableHighAccuracy: true, timeout: 60000, maximumAge: 0 });
    setTimeout(stopWatch, 120000); // батарей хэмнэх
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopWatch(); });

  for (const id of ['name', 'note']) {
    $(id).value = st[id] || '';
    $(id).addEventListener('input', (e) => { st[id] = e.target.value; save(); updateLinks(); });
  }
  $('msg').addEventListener('input', (e) => {
    const body = e.target.value;
    document.querySelectorAll('[data-role=sms]').forEach((a) => { if (body) a.href = S.smsHref(a.dataset.phone, body, ios); });
  });

  $('add').addEventListener('submit', (e) => {
    e.preventDefault();
    const phone = S.cleanPhone($('c-phone').value);
    if (!phone) { alert('Утасны дугаар буруу байна.'); return; }
    if (!st.contacts.some((c) => c.phone === phone)) st.contacts.push({ phone, name: $('c-name').value.trim().slice(0, 40) });
    $('c-phone').value = ''; $('c-name').value = ''; save(); renderContacts();
  });

  $('copy').onclick = async () => {
    const t = $('msg').value; if (!t) return;
    try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Хуулсан ✓'; } catch (e) { $('msg').select(); document.execCommand && document.execCommand('copy'); }
    setTimeout(() => { $('copy').textContent = 'Хуулах'; }, 1500);
  };
  $('share').onclick = async () => {
    const t = $('msg').value; if (!t) return;
    if (navigator.share) { try { await navigator.share({ text: t }); } catch (e) {} } else { $('copy').click(); }
  };

  renderContacts();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
