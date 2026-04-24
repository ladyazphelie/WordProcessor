/* ═══════════════════════════════════════════════════════════
   WordForge — export.js
   Export to .txt, .pdf, .doc, .epub
═══════════════════════════════════════════════════════════ */

'use strict';

const Exporter = (() => {

  // ── Helpers ───────────────────────────────────────────────
  function safeFilename(title) {
    return (title || 'document')
      .replace(/[^a-z0-9_\-\s]/gi, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'document';
  }

  function editorHTML() {
    return document.getElementById('editor').innerHTML;
  }

  function editorText() {
    return document.getElementById('editor').innerText || '';
  }

  function docTitle() {
    return document.getElementById('doc-title').textContent.trim() || 'Untitled';
  }

  // ── .txt export ───────────────────────────────────────────
  function exportTXT(doc) {
    const title    = doc.title || docTitle();
    const text     = document.getElementById('editor').innerText || '';
    const fullText = title + '\n' + '='.repeat(title.length) + '\n\n' + text;
    const blob     = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    saveAs(blob, safeFilename(title) + '.txt');
    showToast('Exported as .txt', 'success');
  }

  // ── .pdf export ───────────────────────────────────────────
  async function exportPDF(doc) {
    showToast('Generating PDF…');
    const title  = doc.title || docTitle();
    const paper  = document.getElementById('editor-paper');

    try {
      const canvas = await html2canvas(paper, {
        scale: 2,
        useCORS: true,
        backgroundColor: getComputedStyle(document.getElementById('editor-paper'))
          .backgroundColor || '#ffffff',
      });

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      const pageW  = pdf.internal.pageSize.getWidth();
      const pageH  = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const imgW   = pageW - margin * 2;
      const imgH   = (canvas.height / canvas.width) * imgW;

      const imgData = canvas.toDataURL('image/jpeg', 0.95);

      let yPos = margin;
      let heightLeft = imgH;
      let page = 0;

      while (heightLeft > 0) {
        const sliceH = Math.min(pageH - margin * 2, heightLeft);
        const srcY   = page * (pageH - margin * 2) * (canvas.height / imgH);
        const srcH   = sliceH * (canvas.height / imgH);

        // Create a slice canvas for multi-page support
        const sliceCanvas  = document.createElement('canvas');
        sliceCanvas.width  = canvas.width;
        sliceCanvas.height = Math.round(srcH);
        const ctx = sliceCanvas.getContext('2d');
        ctx.drawImage(canvas, 0, srcY, canvas.width, srcH, 0, 0, canvas.width, srcH);

        if (page > 0) pdf.addPage();
        pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', margin, margin, imgW, sliceH);

        heightLeft -= sliceH;
        page++;
      }

      pdf.save(safeFilename(title) + '.pdf');
      showToast('Exported as .pdf', 'success');
    } catch (err) {
      console.error('PDF export error:', err);
      showToast('PDF export failed: ' + err.message, 'error');
    }
  }

  // ── .doc export (HTML-in-Word format) ─────────────────────
  function exportDOC(doc) {
    const title   = doc.title || docTitle();
    const content = editorHTML();

    const html = `
<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8">
  <title>${esc(title)}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>90</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    body   { font-family: 'Calibri', 'Arial', sans-serif; font-size: 12pt; line-height: 1.6; color: #1a1a2e; margin: 1in; }
    h1     { font-size: 24pt; font-weight: bold; margin-bottom: 12pt; }
    h2     { font-size: 18pt; font-weight: bold; margin-bottom: 10pt; }
    h3     { font-size: 14pt; font-weight: bold; margin-bottom: 8pt; }
    h4     { font-size: 12pt; font-weight: bold; margin-bottom: 6pt; }
    p      { margin: 0 0 8pt; }
    ul, ol { padding-left: 24pt; margin: 6pt 0; }
    li     { margin: 3pt 0; }
    pre    { font-family: 'Courier New', monospace; background: #f5f5f5; padding: 8pt; border: 1pt solid #ddd; }
    blockquote { border-left: 4pt solid #5b6af0; padding-left: 12pt; color: #555; font-style: italic; }
    table  { border-collapse: collapse; width: 100%; }
    th, td { border: 1pt solid #ddd; padding: 6pt 8pt; }
    th     { background: #f5f5f5; font-weight: bold; }
    a      { color: #5b6af0; }
  </style>
</head>
<body>
  <h1>${esc(title)}</h1>
  ${content}
</body>
</html>`;

    const blob = new Blob(['﻿', html], { type: 'application/msword' });
    saveAs(blob, safeFilename(title) + '.doc');
    showToast('Exported as .doc', 'success');
  }

  // ── .epub export ──────────────────────────────────────────
  async function exportEPUB(doc) {
    if (typeof JSZip === 'undefined') {
      showToast('JSZip library not loaded.', 'error');
      return;
    }

    const title   = doc.title || docTitle();
    const content = editorHTML();
    const uid     = 'wf-' + Date.now();
    const now     = new Date().toISOString().slice(0, 10);

    // Clean content for XHTML
    const xhtmlContent = content
      .replace(/<br>/gi, '<br/>')
      .replace(/<hr>/gi, '<hr/>')
      .replace(/<img([^>]*)>/gi, '<img$1/>');

    const zip = new JSZip();

    // mimetype MUST be first and uncompressed
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

    // META-INF/container.xml
    zip.folder('META-INF').file('container.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf"
              media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`);

    const oebps = zip.folder('OEBPS');

    // content.opf
    oebps.file('content.opf',
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf"
         version="3.0"
         unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"
            xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>${esc(title)}</dc:title>
    <dc:identifier id="bookid">${uid}</dc:identifier>
    <dc:language>en</dc:language>
    <dc:date>${now}</dc:date>
    <meta property="dcterms:modified">${new Date().toISOString().slice(0,19)}Z</meta>
  </metadata>
  <manifest>
    <item id="nav"      href="nav.xhtml"     media-type="application/xhtml+xml" properties="nav"/>
    <item id="css"      href="style.css"     media-type="text/css"/>
    <item id="chapter1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chapter1"/>
  </spine>
</package>`);

    // Stylesheet
    oebps.file('style.css',
      `body   { font-family: Georgia, serif; font-size: 1em; line-height: 1.8; margin: 1.5em; color: #222; }
h1     { font-size: 2em;   margin: .5em 0 .4em; }
h2     { font-size: 1.5em; margin: .5em 0 .35em; }
h3     { font-size: 1.2em; margin: .5em 0 .3em; }
p      { margin: 0 0 .8em; }
ul, ol { padding-left: 2em; margin: .6em 0; }
li     { margin: .2em 0; }
blockquote { border-left: 4px solid #aaa; padding: .4em .4em .4em 1em; color: #555; font-style: italic; margin: .8em 0; }
pre    { font-family: monospace; background: #f4f4f4; padding: .8em; border-radius: 4px; overflow-x: auto; }
table  { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #ccc; padding: .5em .8em; }
th     { background: #f0f0f0; font-weight: bold; }
a      { color: #3355cc; }`);

    // nav.xhtml
    oebps.file('nav.xhtml',
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"
      xmlns:epub="http://www.idpf.org/2007/ops"
      xml:lang="en">
<head>
  <meta charset="UTF-8"/>
  <title>Navigation</title>
</head>
<body>
  <nav epub:type="toc">
    <h1>Contents</h1>
    <ol>
      <li><a href="chapter1.xhtml">${esc(title)}</a></li>
    </ol>
  </nav>
</body>
</html>`);

    // chapter1.xhtml
    oebps.file('chapter1.xhtml',
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en">
<head>
  <meta charset="UTF-8"/>
  <title>${esc(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <h1>${esc(title)}</h1>
  ${xhtmlContent}
</body>
</html>`);

    try {
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
        mimeType: 'application/epub+zip',
      });
      saveAs(blob, safeFilename(title) + '.epub');
      showToast('Exported as .epub', 'success');
    } catch (err) {
      console.error('EPUB export error:', err);
      showToast('EPUB export failed: ' + err.message, 'error');
    }
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Public dispatcher ─────────────────────────────────────
  function exportAs(fmt, doc) {
    switch (fmt) {
      case 'txt':  exportTXT(doc);  break;
      case 'pdf':  exportPDF(doc);  break;
      case 'doc':  exportDOC(doc);  break;
      case 'epub': exportEPUB(doc); break;
      default:
        showToast('Unknown export format: ' + fmt, 'error');
    }
  }

  return { exportAs };
})();
