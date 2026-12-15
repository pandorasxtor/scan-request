/* AINFill: fills the practice's own fillable PDFs (Output/v<ver>/*.pdf) on the user's device, with pdf-lib.
 *
 * How it works
 * - The online pages (patient forms, scan request) collect answers keyed on the PDF field names in fields.json
 *   (the same names the paper forms use), so the result is the practice's real form, filled in, not a look-alike.
 * - fill(bytes, values, sigs, sigRects): sets text fields (cut to a comb's max length), ticks check boxes, stamps
 *   drawn signatures (PNG) into the signature boxes listed in fields.json "signatures", then flattens the form so
 *   the PDF reads the same in every viewer and cannot be changed by accident.
 * - merge(docs): joins several filled forms into one PDF (one file to send).
 * - Runs in the browser (window.AINFill, needs window.PDFLib) and in Node for tests (module.exports).
 * - Nothing leaves the device here: the page then hands the PDF to the share sheet / download.
 * Built 2 Dec 2026 for Dr Ismail's practice (Tools/build_web.py copies this file into the site).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('pdf-lib'));
  else root.AINFill = factory(root.PDFLib);
})(typeof self !== 'undefined' ? self : this, function (PDFLib) {
  const { PDFDocument, StandardFonts, PDFCheckBox, PDFTextField } = PDFLib;
  const MM = 72 / 25.4;

  // Helvetica (WinAnsi) cannot draw every character: swap the common ones, drop the rest.
  const SWAP = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...',
    ' ': ' ', '•': '-', '\t': ' ' };
  function clean(s, multiline) {
    s = String(s).normalize('NFC').replace(/[‘’“”–—… •\t]/g, c => SWAP[c]);
    s = multiline ? s.replace(/\r\n?/g, '\n') : s.replace(/[\r\n]+/g, ', ');
    // keep printable Latin-1 (which WinAnsi covers) and newlines
    return s.replace(/[^\n\x20-\x7E¡-ÿ]/g, '');
  }

  async function fill(bytes, values, sigs, sigRects) {
    const doc = await PDFDocument.load(bytes);
    const form = doc.getForm();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const missing = [];
    for (const [name, v] of Object.entries(values || {})) {
      if (v === '' || v === null || v === undefined || v === false) continue;
      let f;
      try { f = form.getField(name); } catch (e) { missing.push(name); continue; }
      if (f instanceof PDFCheckBox) { f.check(); continue; }
      if (f instanceof PDFTextField) {
        let s = clean(v, f.isMultiline());
        const max = f.getMaxLength();
        if (max && s.length > max) s = s.slice(0, max);
        f.setText(s);
        // auto-size fields (table cells, DA "0 Tf") would draw short text huge: use the forms' 9.5 pt when it fits
        const da = f.acroField.getDefaultAppearance() || '';
        if (/\s0(\.0+)?\s+Tf/.test(da) && !f.isMultiline()) {
          const w = f.acroField.getWidgets()[0].getRectangle().width - 4;
          if (font.widthOfTextAtSize(s, 9.5) <= w) f.setFontSize(9.5);
        }
      }
    }
    form.updateFieldAppearances(font);
    for (const r of sigRects || []) {
      const png = sigs && sigs[r.name];
      if (!png) continue;
      const img = await doc.embedPng(png);
      const page = doc.getPage(r.page - 1);
      const [x, y, w, h] = r.rect_mm.map(v => v * MM);
      const pad = 1.5;
      const scale = Math.min((w - 2 * pad) / img.width, (h - 2 * pad) / img.height);
      const iw = img.width * scale, ih = img.height * scale;
      page.drawImage(img, { x: x + pad, y: page.getHeight() - y - h + (h - ih) / 2, width: iw, height: ih });
    }
    form.flatten();
    // pdf-lib leaves the flattened widgets' references in each page's /Annots (seen with these PyMuPDF-made
    // fields, 2 Dec 2026): drop references that no longer resolve, or copying pages into one PDF breaks it.
    const { PDFName, PDFArray } = PDFLib;
    for (const page of doc.getPages()) {
      const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      if (!annots) continue;
      const keep = annots.asArray().filter(ref => doc.context.lookup(ref) !== undefined);
      if (keep.length) page.node.set(PDFName.of('Annots'), doc.context.obj(keep));
      else page.node.delete(PDFName.of('Annots'));
    }
    return { doc, missing };
  }

  async function merge(docs, meta) {
    const out = await PDFDocument.create();
    for (const d of docs) {
      const pages = await out.copyPages(d, d.getPageIndices());
      pages.forEach(p => out.addPage(p));
    }
    if (meta) {
      if (meta.title) out.setTitle(meta.title);
      if (meta.author) out.setAuthor(meta.author);
      if (meta.subject) out.setSubject(meta.subject);
      out.setCreator('Online forms (pdf-lib, on the sender\'s device)');
    }
    return out.save();
  }

  return { fill, merge, clean };
});
