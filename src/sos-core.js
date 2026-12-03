/* Байршил илгээх хуудасны цэвэр функцүүд (браузер + Node). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SosCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const round5 = (x) => Math.round(x * 1e5) / 1e5;

  /** Градус-минут-секунд (радио/утсаар уншиж өгөхөд) */
  function fmtDMS(deg, isLat) {
    const hemi = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
    const a = Math.abs(deg), d = Math.floor(a), mFull = (a - d) * 60, m = Math.floor(mFull), s = (mFull - m) * 60;
    return `${d}°${m}'${s.toFixed(1)}"${hemi}`;
  }

  function mapLink(lat, lng) { return `https://maps.google.com/?q=${round5(lat)},${round5(lng)}`; }

  /** Богино (SMS-д тохирсон) мессеж */
  function buildMessage({ lat, lng, acc, name, note }) {
    const parts = [`ТУСЛАМЖ ХЭРЭГТЭЙ! Байршил: ${round5(lat)}, ${round5(lng)}`];
    if (Number.isFinite(acc)) parts[0] += ` (±${Math.round(acc)}м)`;
    parts.push(mapLink(lat, lng));
    const who = [name && String(name).trim(), note && String(note).trim()].filter(Boolean).join(', ');
    if (who) parts.push(who);
    return parts.join(' ');
  }

  /** Утасны дугаар: зөвхөн цифр ба тэргүүн + үлдээнэ. Хүчингүй бол ''. */
  function cleanPhone(s) {
    const t = String(s || '').trim();
    const plus = t.startsWith('+') ? '+' : '';
    const digits = t.replace(/\D/g, '');
    return digits.length >= 3 && digits.length <= 15 ? plus + digits : '';
  }

  /** ?to=99112233:Сумын ОБ,88001122 → [{phone,name}] (дээд тал нь 5) */
  function parseContacts(query) {
    const out = [];
    const to = new URLSearchParams(query || '').get('to');
    if (!to) return out;
    for (const item of to.split(',')) {
      const i = item.indexOf(':');
      const phone = cleanPhone(i < 0 ? item : item.slice(0, i));
      const name = i < 0 ? '' : item.slice(i + 1).trim().slice(0, 40);
      if (phone && !out.some((c) => c.phone === phone)) out.push({ phone, name });
      if (out.length >= 5) break;
    }
    return out;
  }

  function smsHref(phone, body, ios) {
    return `sms:${phone}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`;
  }

  /** Нарийвчлалын түвшин: good <30м, ok <100м, bad */
  function accuracyLevel(acc) {
    if (!Number.isFinite(acc)) return 'none';
    return acc < 30 ? 'good' : acc < 100 ? 'ok' : 'bad';
  }

  return { fmtDMS, mapLink, buildMessage, cleanPhone, parseContacts, smsHref, accuracyLevel, round5 };
});
