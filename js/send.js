/* AINSend: the "your PDF is ready" sheet shared by the online pages (patient forms, scan request).
 *
 * How it works
 * - open({bytes, filename, shareText, waText, subject, P}) shows a dialog. On phones that can share files
 *   (Android Chrome, iPhone Safari 15+) the main button hands the PDF to the phone's share sheet, where the person
 *   picks WhatsApp (then the practice chat) or their email app. The share call runs straight from that tap, because
 *   browsers only allow sharing inside a tap (so the PDF is made first, then shown here).
 * - Without file sharing (most computers): Download PDF, then "Open WhatsApp" (wa.me chat to the practice with a
 *   short note) or "Open email" (to the practice address), and they attach the downloaded file.
 * - Nothing is uploaded by the page: the PDF goes only where the person sends it, from their own phone or email.
 * Built 2 Dec 2026 for Dr Ismail's practice; Tools/build_web.py copies it into the site.
 */
(function () {
  const intl = n => { const d = String(n).replace(/\D/g, ''); return d.startsWith('0') ? '27' + d.slice(1) : d; };
  let dlg;

  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); });
    kids.flat().forEach(k => e.append(k));
    return e;
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const a = el('a', { href: url, download: file.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function open(o) {
    const P = o.P;
    const file = new File([o.bytes], o.filename, { type: 'application/pdf' });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const kb = Math.max(1, Math.round(o.bytes.length / 1024));
    if (dlg) dlg.remove();
    const note = el('p', { class: 'dlg-status', role: 'status', 'aria-live': 'polite' });
    const wa = `https://wa.me/${intl(P.whatsapp_practice)}?text=${encodeURIComponent(o.waText || '')}`;
    const mail = `mailto:${P.email}?subject=${encodeURIComponent(o.subject || o.filename)}&body=${encodeURIComponent((o.waText || '') + '\n\n(PDF attached)')}`;
    const openUrl = url => { const w = window.open(url, '_blank', 'noopener'); if (!w) location.href = url; };

    const shareBtn = el('button', { type: 'button', class: 'primary', onclick: async () => {
      try { await navigator.share({ files: [file], title: o.filename, text: o.shareText || '' }); note.textContent = 'Sent to the app you chose. Check that it went through.'; }
      catch (e) { if (e && e.name !== 'AbortError') { note.textContent = 'Sharing did not work on this phone. Use Download PDF and attach it instead.'; } }
    } }, 'Send PDF (WhatsApp, email…)');
    const dlBtn = el('button', { type: 'button', class: canShare ? 'ghost' : 'primary', onclick: () => { download(file); note.textContent = 'Downloaded. Now attach it in WhatsApp or email (buttons below).'; } }, 'Download PDF');
    const waBtn = el('button', { type: 'button', class: 'ghost', onclick: () => openUrl(wa) }, 'Open WhatsApp');
    const mailBtn = el('button', { type: 'button', class: 'ghost', onclick: () => { location.href = mail; } }, 'Open email');

    const how = canShare
      ? el('ol', { class: 'dlg-steps' },
          el('li', {}, 'Press ', el('b', {}, 'Send PDF'), '.'),
          el('li', {}, 'Choose ', el('b', {}, 'WhatsApp'), ', then the practice: ', el('b', {}, P.whatsapp_practice), ' (save the number first if it is not in your contacts).'),
          el('li', {}, 'Or choose your email app and send it to ', el('b', {}, P.email), '.'))
      : el('ol', { class: 'dlg-steps' },
          el('li', {}, 'Press ', el('b', {}, 'Download PDF'), '.'),
          el('li', {}, 'Open WhatsApp (', el('b', {}, P.whatsapp_practice), ') or email (', el('b', {}, P.email), ') below, and attach the PDF you downloaded.'));

    dlg = el('dialog', { class: 'dlg', 'aria-labelledby': 'dlg-h' },
      el('h2', { id: 'dlg-h' }, 'Your PDF is ready'),
      el('p', { class: 'dlg-file' }, `${o.filename} · ${kb} KB`),
      how,
      el('div', { class: 'dlg-btns' }, canShare ? [shareBtn, dlBtn] : [dlBtn], waBtn, mailBtn),
      note,
      el('p', { class: 'dlg-small' }, 'The PDF was made on this device. It goes only where you send it.'),
      el('button', { type: 'button', class: 'ghost dlg-close', onclick: () => dlg.close() }, 'Close'));
    document.body.append(dlg);
    dlg.showModal();
    (canShare ? shareBtn : dlBtn).focus();
  }

  window.AINSend = { open, download };
})();
