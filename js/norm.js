/* AINNorm: tidies what people type and checks it, for the online pages (patient forms, scan request).
 *
 * How it works
 * - Fields carry data-norm="surname | name | upper | id | lower | initials". The page reads every value through
 *   AINNorm.apply(el), so the PDF and the WhatsApp text are always tidy, even when someone pastes text, turns on
 *   caps lock or bypasses the phone keyboard's auto-capitals. attach() also tidies the box itself when the person leaves it.
 *   surname  -> SURNAME IN CAPITALS
 *   name     -> First Names In Title Case. Only ALL CAPS or all lowercase is changed; mixed case (McDonald, van der Merwe,
 *               Dr J van Wyk) is left as typed apart from a capital first letter.
 *   upper    -> CAPITALS (ICD-10 codes)        id -> CAPITALS with no spaces (ID and passport numbers)
 *   lower    -> lowercase (email)              initials -> CAPITALS with no spaces or dots
 * - Checks (used by each page's check()): emailOk, phoneOk (10 digits, or +27 form), idOk (13 digits and the SA ID
 *   check digit, the Luhn sum), dobOk (a real date, not in the future, not before 1900), digitsOk.
 * - idInfo(id): date of birth (YYYY-MM-DD) and sex read from a valid SA ID number, or null (patient page fills them in if empty).
 * - ensureErr(el, text): puts a red message under a field if it has none yet (used for checks added after the first build).
 * Runs in the browser (window.AINNorm) and in Node for tests (module.exports).
 * Built 3 Dec 2026 for Dr Ismail's practice (Tools/build_web.py copies this file into the site).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AINNorm = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const squash = s => String(s || '').replace(/\s+/g, ' ').trim();
  const mixed = s => s !== s.toLowerCase() && s !== s.toUpperCase();
  const title = s => s.replace(/[^\s\-'’.]+/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const digits = s => String(s || '').replace(/\D/g, '');

  const KINDS = {
    surname: s => squash(s).toUpperCase(),
    name: s => { s = squash(s); if (!s) return s; return mixed(s) ? s[0].toUpperCase() + s.slice(1) : title(s); },
    upper: s => squash(s).toUpperCase(),
    id: s => String(s || '').replace(/\s+/g, '').toUpperCase(),
    lower: s => String(s || '').replace(/\s+/g, '').toLowerCase(),
    initials: s => String(s || '').replace(/[\s.\-]+/g, '').toUpperCase(),
  };
  const fix = (kind, s) => (KINDS[kind] ? KINDS[kind](s) : String(s || '').trim());
  const apply = el => (el ? fix(el.dataset.norm, el.value) : '');

  // tidy the box itself when the person leaves it (the value is also tidied again whenever it is read)
  function attach(root) {
    live(root);
    (root || document).querySelectorAll('[data-norm]').forEach(el => {
      el.addEventListener('change', () => { const v = apply(el); if (v !== el.value) el.value = v; });
    });
  }

  // live tidy while typing: surnames go to capitals, names get a capital at the start of each word (rest left alone; the full tidy
  // runs when the person leaves the box and whenever the value is read). Keeps the cursor where it was.
  function live(root) {
    (root || document).querySelectorAll('[data-norm=surname],[data-norm=name]').forEach(el => {
      el.addEventListener('input', e => {
        if (e.isComposing) return;
        const v = el.value;
        const f = el.dataset.norm === 'surname' ? v.toUpperCase() : v.replace(/(^|[\s\-'’.])([a-z])/g, (m, a, b) => a + b.toUpperCase());
        if (f !== v) { const p = el.selectionStart; el.value = f; try { el.setSelectionRange(p, p); } catch (x) {} }
      });
    });
  }

  const emailOk = s => !s || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s).trim());
  function phoneNorm(s) { let d = digits(s); if (d.startsWith('27') && d.length === 11) d = '0' + d.slice(2); return d; }
  const phoneOk = s => !String(s || '').trim() || phoneNorm(s).length === 10;
  const digitsOk = (s, n) => !String(s || '').trim() || digits(s).length === n;
  function luhn(d) {
    let sum = 0;
    for (let i = 0; i < d.length; i++) {
      let n = +d[d.length - 1 - i];
      if (i % 2) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
    }
    return sum % 10 === 0;
  }
  // SA ID: 13 digits, a real date of birth in the first six, and a valid check digit. Empty is fine (the page decides if it is required).
  function idOk(s) {
    const d = String(s || '').replace(/\s+/g, '');
    if (!d) return true;
    if (!/^\d{13}$/.test(d)) return false;
    const mm = +d.slice(2, 4), dd = +d.slice(4, 6);
    return mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && luhn(d);
  }
  // iso = "YYYY-MM-DD" from <input type=date>
  function dobOk(iso, now) {
    if (!iso) return true;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) return false;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return false;
    return d <= (now || new Date()) && +m[1] >= 1900;
  }
  // idInfo (15 Dec 2026): what a valid SA ID number says. Digits 1-6 = YYMMDD, 7-10 = 0000-4999 female / 5000-9999 male.
  // The century is guessed: a two-digit year later than this year is 19xx. Returns null for an invalid number.
  function idInfo(s, now) {
    const d = String(s || '').replace(/\s+/g, '');
    if (!/^\d{13}$/.test(d) || !idOk(d)) return null;
    const t = now || new Date(), yy = +d.slice(0, 2), cy = t.getFullYear() % 100;
    const iso = `${(yy > cy ? 1900 : 2000) + yy}-${d.slice(2, 4)}-${d.slice(4, 6)}`;
    if (!dobOk(iso, t)) return null;
    return { dob: iso, sex: +d.slice(6, 10) >= 5000 ? 'male' : 'female' };
  }
  function ensureErr(el, text) {
    const f = el.closest('.f'); if (!f) return;
    let e = [...f.children].find(c => c.classList && c.classList.contains('err'));
    if (!e) { e = document.createElement('span'); e.className = 'err'; f.append(e); }
    e.textContent = text;
  }

  return { fix, apply, attach, live, squash, digits, emailOk, phoneNorm, phoneOk, digitsOk, luhn, idOk, idInfo, dobOk, ensureErr };
});
