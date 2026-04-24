/* ═══════════════════════════════════════════════════════════
   WordForge — editor.js
   Rich text editing, toolbar, auto-save, word count
═══════════════════════════════════════════════════════════ */

'use strict';

const Editor = (() => {

  let autoSaveTimer = null;
  const AUTO_SAVE_DELAY = 1500;

  // ── execCommand wrapper ───────────────────────────────────
  function cmd(command, value = null) {
    document.getElementById('editor').focus();
    document.execCommand(command, false, value);
    updateToolbarState();
  }

  // ── Save current editor content back to state ─────────────
  function saveCurrentToState() {
    const id = App.state.currentDocId;
    if (!id) return;
    const content = document.getElementById('editor').innerHTML;
    const title   = document.getElementById('doc-title').textContent.trim() || 'Untitled';
    App.updateDoc(id, { content, title });
  }

  // ── Auto-save ─────────────────────────────────────────────
  function scheduleAutoSave() {
    if (!App.state.settings.autosave) return;
    clearTimeout(autoSaveTimer);
    setSaveStatus('saving');
    autoSaveTimer = setTimeout(() => {
      saveCurrentToState();
      setSaveStatus('saved');
    }, AUTO_SAVE_DELAY);
  }

  function setSaveStatus(status) {
    const el = document.getElementById('st-save');
    if (status === 'saving') {
      el.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Saving…';
      el.className = 'save-saving';
    } else {
      el.innerHTML = '<i class="fas fa-check-circle"></i> Saved';
      el.className = 'save-ok';
    }
  }

  // ── Word / character count ────────────────────────────────
  function updateWordCount() {
    const editor = document.getElementById('editor');
    const text   = editor.innerText || '';
    const words  = text.trim() === '' ? 0 : text.trim().split(/\s+/).filter(w => w).length;
    const chars  = text.length;
    const sents  = (text.match(/[^.!?]*[.!?]+/g) || []).length;
    const paras  = (editor.querySelectorAll('p, h1, h2, h3, h4, blockquote, pre').length) || 1;
    const readMin = Math.max(1, Math.round(words / 238));

    document.getElementById('st-words').textContent = words + ' word' + (words !== 1 ? 's' : '');
    document.getElementById('st-chars').textContent = chars + ' char' + (chars !== 1 ? 's' : '');
    document.getElementById('st-read').textContent  = '~' + readMin + ' min read';

    // Update stats panel if open
    const statsBody = document.getElementById('stats-body');
    if (!document.getElementById('stats-panel').classList.contains('hidden')) {
      statsBody.innerHTML = `
        <div class="stat-row"><span class="stat-label">Words</span><span class="stat-value">${words.toLocaleString()}</span></div>
        <div class="stat-row"><span class="stat-label">Characters</span><span class="stat-value">${chars.toLocaleString()}</span></div>
        <div class="stat-row"><span class="stat-label">Characters (no spaces)</span><span class="stat-value">${text.replace(/\s/g,'').length.toLocaleString()}</span></div>
        <div class="stat-row"><span class="stat-label">Sentences</span><span class="stat-value">${sents.toLocaleString()}</span></div>
        <div class="stat-row"><span class="stat-label">Paragraphs</span><span class="stat-value">${paras.toLocaleString()}</span></div>
        <div class="stat-row"><span class="stat-label">Reading time</span><span class="stat-value">${readMin} min</span></div>
        <div class="stat-row"><span class="stat-label">Avg. word length</span><span class="stat-value">${
          words > 0
            ? (text.replace(/\s+/g,'').length / words).toFixed(1)
            : '—'
        } chars</span></div>
      `;
    }
  }

  // ── Toolbar state reflection ──────────────────────────────
  function updateToolbarState() {
    const cmds = [
      ['bold',         'bold-btn'],
      ['italic',       'italic-btn'],
      ['underline',    'underline-btn'],
      ['strikeThrough','strike-btn'],
    ];
    cmds.forEach(([c, id]) => {
      document.getElementById(id)?.classList.toggle('active', document.queryCommandState(c));
    });

    // Alignment
    ['Left','Center','Right','Justify'].forEach(dir => {
      document.getElementById('align-' + dir.toLowerCase() + '-btn')
        ?.classList.toggle('active', document.queryCommandState('justify' + dir));
    });
  }

  // ── Heading / block format ────────────────────────────────
  function applyBlockFormat(tag) {
    const editor = document.getElementById('editor');
    editor.focus();
    if (tag === 'p' || tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      document.execCommand('formatBlock', false, tag);
    } else if (tag === 'pre') {
      document.execCommand('formatBlock', false, 'pre');
    } else if (tag === 'blockquote') {
      document.execCommand('formatBlock', false, 'blockquote');
    }
  }

  // ── Insert table ──────────────────────────────────────────
  function insertTable(rows, cols) {
    let html = '<table><tbody>';
    for (let r = 0; r < rows; r++) {
      html += '<tr>';
      for (let c = 0; c < cols; c++) {
        html += r === 0 ? '<th>&nbsp;</th>' : '<td>&nbsp;</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    document.getElementById('editor').focus();
    document.execCommand('insertHTML', false, html);
  }

  // ── Insert link ───────────────────────────────────────────
  function insertLink(text, url) {
    const editor = document.getElementById('editor');
    editor.focus();
    const sel = window.getSelection();
    const hasSelection = sel && sel.toString().length > 0;
    if (hasSelection) {
      document.execCommand('createLink', false, url);
    } else {
      const linkHtml = `<a href="${encodeURI(url)}">${text || url}</a>`;
      document.execCommand('insertHTML', false, linkHtml);
    }
  }

  // ── Init ──────────────────────────────────────────────────
  function init() {
    const editor  = document.getElementById('editor');
    const titleEl = document.getElementById('doc-title');

    // ── Toolbar bindings ──────────────────────────────────
    document.getElementById('undo-btn').addEventListener('click',   () => cmd('undo'));
    document.getElementById('redo-btn').addEventListener('click',   () => cmd('redo'));
    document.getElementById('bold-btn').addEventListener('click',   () => cmd('bold'));
    document.getElementById('italic-btn').addEventListener('click', () => cmd('italic'));
    document.getElementById('underline-btn').addEventListener('click', () => cmd('underline'));
    document.getElementById('strike-btn').addEventListener('click', () => cmd('strikeThrough'));
    document.getElementById('sub-btn').addEventListener('click',    () => cmd('subscript'));
    document.getElementById('sup-btn').addEventListener('click',    () => cmd('superscript'));

    document.getElementById('align-left-btn').addEventListener('click',    () => cmd('justifyLeft'));
    document.getElementById('align-center-btn').addEventListener('click',  () => cmd('justifyCenter'));
    document.getElementById('align-right-btn').addEventListener('click',   () => cmd('justifyRight'));
    document.getElementById('align-justify-btn').addEventListener('click', () => cmd('justifyFull'));

    document.getElementById('ul-btn').addEventListener('click',      () => cmd('insertUnorderedList'));
    document.getElementById('ol-btn').addEventListener('click',      () => cmd('insertOrderedList'));
    document.getElementById('indent-btn').addEventListener('click',  () => cmd('indent'));
    document.getElementById('outdent-btn').addEventListener('click', () => cmd('outdent'));

    document.getElementById('clear-format-btn').addEventListener('click', () => {
      cmd('removeFormat');
      cmd('formatBlock', 'p');
    });

    document.getElementById('insert-hr-btn').addEventListener('click', () => {
      cmd('insertHTML', '<hr>');
    });

    // Font family
    document.getElementById('font-family-select').addEventListener('change', e => {
      const val = e.target.value;
      if (val) {
        cmd('fontName', val);
      } else {
        document.execCommand('removeFormat', false, null);
      }
    });

    // Font size (applies to selected text via inline span)
    document.getElementById('font-size-select').addEventListener('change', e => {
      const size = e.target.value + 'px';
      const sel  = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        try {
          const span = document.createElement('span');
          span.style.fontSize = size;
          sel.getRangeAt(0).surroundContents(span);
        } catch {
          // Selection spans partial elements — fall back to execCommand font size mapping
          const sizeMap = { 12:1, 14:2, 16:3, 18:4, 24:5, 32:6, 48:7 };
          const closest = Object.keys(sizeMap).reduce((a,b) =>
            Math.abs(b - parseInt(e.target.value)) < Math.abs(a - parseInt(e.target.value)) ? b : a);
          document.execCommand('fontSize', false, sizeMap[closest] || 3);
        }
      }
    });

    // Heading select
    document.getElementById('heading-select').addEventListener('change', e => {
      applyBlockFormat(e.target.value);
      e.target.value = 'p'; // reset visual
    });

    // Text color
    const textColorInput = document.getElementById('text-color-input');
    document.getElementById('text-color-btn').addEventListener('click', () => textColorInput.click());
    textColorInput.addEventListener('input', e => {
      document.getElementById('text-color-bar').style.background = e.target.value;
    });
    textColorInput.addEventListener('change', e => {
      cmd('foreColor', e.target.value);
    });

    // Highlight color
    const highlightInput = document.getElementById('highlight-input');
    document.getElementById('highlight-btn').addEventListener('click', () => highlightInput.click());
    highlightInput.addEventListener('input', e => {
      document.getElementById('highlight-bar').style.background = e.target.value;
    });
    highlightInput.addEventListener('change', e => {
      cmd('hiliteColor', e.target.value);
    });

    // Insert link dialog
    document.getElementById('insert-link-btn').addEventListener('click', () => {
      const sel = window.getSelection();
      document.getElementById('link-text-input').value = sel ? sel.toString() : '';
      document.getElementById('link-url-input').value  = '';
      document.getElementById('link-dialog').classList.remove('hidden');
      document.getElementById('link-url-input').focus();
    });

    document.getElementById('link-confirm-btn').addEventListener('click', () => {
      const text = document.getElementById('link-text-input').value.trim();
      const url  = document.getElementById('link-url-input').value.trim();
      if (!url) return;
      insertLink(text, url);
      document.getElementById('link-dialog').classList.add('hidden');
    });

    document.getElementById('link-url-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('link-confirm-btn').click();
      if (e.key === 'Escape') document.getElementById('link-dialog').classList.add('hidden');
    });

    // Insert table dialog
    document.getElementById('insert-table-btn').addEventListener('click', () => {
      document.getElementById('table-dialog').classList.remove('hidden');
    });

    document.getElementById('table-confirm-btn').addEventListener('click', () => {
      const rows = parseInt(document.getElementById('table-rows').value) || 3;
      const cols = parseInt(document.getElementById('table-cols').value) || 3;
      insertTable(rows, cols);
      document.getElementById('table-dialog').classList.add('hidden');
    });

    // Grammar check button
    document.getElementById('grammar-btn').addEventListener('click', () => {
      const panel = document.getElementById('grammar-panel');
      if (panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        GrammarCheck.run();
      } else {
        panel.classList.add('hidden');
      }
    });

    // Stats button
    document.getElementById('wordcount-btn').addEventListener('click', () => {
      const panel = document.getElementById('stats-panel');
      panel.classList.toggle('hidden');
      if (!panel.classList.contains('hidden')) updateWordCount();
    });

    // Export dropdown
    document.getElementById('export-btn').addEventListener('click', e => {
      e.stopPropagation();
      document.getElementById('export-menu').classList.toggle('open');
    });

    document.querySelectorAll('#export-menu .dd-item').forEach(item => {
      item.addEventListener('click', () => {
        document.getElementById('export-menu').classList.remove('open');
        saveCurrentToState();
        const doc = App.getDoc(App.state.currentDocId);
        if (!doc) return;
        Exporter.exportAs(item.dataset.fmt, doc);
      });
    });

    // Close export dropdown on outside click
    document.addEventListener('click', () => {
      document.getElementById('export-menu').classList.remove('open');
    });

    // ── Editor events ─────────────────────────────────────
    editor.addEventListener('input', () => {
      updateWordCount();
      scheduleAutoSave();
    });

    editor.addEventListener('keyup',    updateToolbarState);
    editor.addEventListener('mouseup',  updateToolbarState);
    editor.addEventListener('selectionchange', updateToolbarState);

    // Keyboard shortcuts
    editor.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key.toLowerCase()) {
          case 'b': e.preventDefault(); cmd('bold');          break;
          case 'i': e.preventDefault(); cmd('italic');        break;
          case 'u': e.preventDefault(); cmd('underline');     break;
          case 'z': if (!e.shiftKey) { e.preventDefault(); cmd('undo'); } break;
          case 'y': e.preventDefault(); cmd('redo');          break;
          case 's': e.preventDefault(); saveCurrentToState(); setSaveStatus('saved'); showToast('Document saved.', 'success', 1500); break;
        }
      }

      // Tab key for indent in code blocks
      if (e.key === 'Tab') {
        const sel = window.getSelection();
        if (sel && sel.focusNode) {
          const pre = sel.focusNode.parentElement?.closest('pre');
          if (pre) {
            e.preventDefault();
            document.execCommand('insertText', false, '  ');
          }
        }
      }
    });

    // Title changes
    titleEl.addEventListener('input', () => {
      scheduleAutoSave();
    });

    titleEl.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        editor.focus();
      }
    });

    // Keep toolbar state fresh on focus
    editor.addEventListener('focus', updateToolbarState);

    updateWordCount();
    updateToolbarState();
  }

  return { init, saveCurrentToState, updateWordCount, setSaveStatus };
})();
