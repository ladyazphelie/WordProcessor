/* ═══════════════════════════════════════════════════════════
   WordForge — organization.js
   Sidebar, folder tree, document switching, context menu
═══════════════════════════════════════════════════════════ */

'use strict';

const Org = (() => {

  let ctxTarget = null; // { type: 'doc'|'folder', id }
  let savedRange = null; // for rename restore

  // ── Render sidebar tree ───────────────────────────────────
  function render(searchResults = null) {
    const tree   = document.getElementById('folder-tree');
    const docs   = searchResults !== null ? searchResults : App.state.documents;
    const folders = App.state.folders;
    const curId  = App.state.currentDocId;

    let html = '';

    if (searchResults !== null) {
      // Search results — flat list
      if (searchResults.length === 0) {
        html = '<div style="padding:16px 14px;color:var(--text-sidebar2);font-size:13px;">No results found.</div>';
      } else {
        html += '<div class="tree-section-label">Results</div>';
        searchResults.forEach(doc => {
          html += docItemHTML(doc, curId, true);
        });
      }
      tree.innerHTML = html;
      bindDocClicks();
      return;
    }

    // Recent (last 3 modified)
    const recent = [...App.state.documents]
      .sort((a, b) => b.modified - a.modified)
      .slice(0, 3);

    if (recent.length > 0) {
      html += '<div class="tree-section-label">Recent</div>';
      recent.forEach(doc => { html += docItemHTML(doc, curId, true); });
    }

    // Folders
    if (folders.length > 0) {
      html += '<div class="tree-section-label">Folders</div>';
      folders.forEach(folder => {
        const folderDocs = docs.filter(d => d.folderId === folder.id);
        const isOpen = !folder.collapsed;
        html += `
          <div class="folder-item${isOpen ? ' open' : ''}" data-folder-id="${folder.id}">
            <i class="fas fa-folder${isOpen ? '-open' : ''} folder-icon"></i>
            <span class="folder-name">${esc(folder.name)}</span>
            <i class="fas fa-chevron-right folder-chevron"></i>
          </div>
          <div class="folder-children${isOpen ? ' open' : ''}" data-folder-children="${folder.id}">
            ${folderDocs.map(d => docItemHTML(d, curId, false)).join('')}
            ${folderDocs.length === 0
              ? '<div style="padding:5px 28px;color:var(--text-sidebar2);font-size:12px;font-style:italic;">Empty folder</div>'
              : ''}
          </div>
        `;
      });
    }

    // Root documents
    const rootDocs = docs.filter(d => d.folderId === null);
    if (rootDocs.length > 0) {
      html += '<div class="tree-section-label">Documents</div>';
      rootDocs.forEach(doc => { html += docItemHTML(doc, curId, true); });
    }

    tree.innerHTML = html;
    bindFolderClicks();
    bindDocClicks();
  }

  function docItemHTML(doc, curId, rootLevel) {
    const active = doc.id === curId ? ' active' : '';
    const root   = rootLevel ? ' root-level' : '';
    return `
      <div class="doc-item${active}${root}" data-doc-id="${doc.id}">
        <i class="fas fa-file-alt"></i>
        <span class="doc-name">${esc(doc.title || 'Untitled')}</span>
      </div>`;
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Folder toggle ─────────────────────────────────────────
  function bindFolderClicks() {
    document.querySelectorAll('.folder-item').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.closest('.folder-chevron') || e.currentTarget === el) {
          const fid = el.dataset.folderId;
          const folder = App.getFolder(fid);
          if (!folder) return;
          App.updateFolder(fid, { collapsed: !folder.collapsed });
          render();
        }
      });

      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        ctxTarget = { type: 'folder', id: el.dataset.folderId };
        showCtxMenu(e.clientX, e.clientY, 'folder');
      });
    });
  }

  // ── Document click ────────────────────────────────────────
  function bindDocClicks() {
    document.querySelectorAll('.doc-item').forEach(el => {
      el.addEventListener('click', () => openDoc(el.dataset.docId));

      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        ctxTarget = { type: 'doc', id: el.dataset.docId };
        showCtxMenu(e.clientX, e.clientY, 'doc');
      });
    });
  }

  function openDoc(id) {
    // Save current doc before switching
    Editor.saveCurrentToState();

    App.state.currentDocId = id;
    App.save();

    const doc = App.getDoc(id);
    if (!doc) return;

    const editor  = document.getElementById('editor');
    const titleEl = document.getElementById('doc-title');
    editor.innerHTML  = doc.content || '<p><br></p>';
    titleEl.textContent = doc.title || '';

    Editor.updateWordCount();
    render();
  }

  // ── Context menu ──────────────────────────────────────────
  function showCtxMenu(x, y, type) {
    const menu   = document.getElementById('ctx-menu');
    const rename = document.getElementById('ctx-rename');
    const dup    = document.getElementById('ctx-duplicate');

    dup.style.display = type === 'doc' ? '' : 'none';

    menu.classList.remove('hidden');
    menu.style.left = Math.min(x, window.innerWidth - 180) + 'px';
    menu.style.top  = Math.min(y, window.innerHeight - 140) + 'px';
  }

  function hideCtxMenu() {
    document.getElementById('ctx-menu').classList.add('hidden');
    ctxTarget = null;
  }

  // ── Rename ────────────────────────────────────────────────
  function startRename() {
    if (!ctxTarget) return;
    const id   = ctxTarget.id;
    const type = ctxTarget.type;
    hideCtxMenu();

    const current = type === 'doc'
      ? (App.getDoc(id)?.title || '')
      : (App.getFolder(id)?.name || '');

    const dialog = document.getElementById('rename-dialog');
    document.getElementById('rename-dialog-title').textContent =
      type === 'doc' ? 'Rename Document' : 'Rename Folder';
    const input = document.getElementById('rename-input');
    input.value = current;
    dialog.classList.remove('hidden');
    input.focus();
    input.select();

    // Store target for confirm handler
    dialog.dataset.type = type;
    dialog.dataset.id   = id;
  }

  // ── Init ──────────────────────────────────────────────────
  function init() {
    // Sidebar toggle
    document.getElementById('sidebar-toggle').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('collapsed');
    });

    // New document
    document.getElementById('new-doc-btn').addEventListener('click', () => {
      const doc = App.createDoc(null);
      App.state.currentDocId = doc.id;
      render();
      const titleEl = document.getElementById('doc-title');
      document.getElementById('editor').innerHTML = '<p><br></p>';
      titleEl.textContent = '';
      titleEl.focus();
      Editor.updateWordCount();
    });

    // New folder
    document.getElementById('new-folder-btn').addEventListener('click', () => {
      const folder = App.createFolder('New Folder');
      render();
      // Immediately rename
      ctxTarget = { type: 'folder', id: folder.id };
      startRename();
    });

    // Search
    document.getElementById('search-input').addEventListener('input', e => {
      const q = e.target.value.trim();
      render(q ? App.searchDocs(q) : null);
    });

    // Context menu actions
    document.getElementById('ctx-rename').addEventListener('click', startRename);

    document.getElementById('ctx-duplicate').addEventListener('click', () => {
      if (!ctxTarget || ctxTarget.type !== 'doc') return;
      const copy = App.duplicateDoc(ctxTarget.id);
      hideCtxMenu();
      if (copy) { openDoc(copy.id); }
    });

    document.getElementById('ctx-delete').addEventListener('click', () => {
      if (!ctxTarget) return;
      const { type, id } = ctxTarget;
      hideCtxMenu();
      if (type === 'doc') {
        if (App.state.documents.length <= 1) {
          showToast('Cannot delete the only document.', 'error'); return;
        }
        App.deleteDoc(id);
        // Open first available doc
        if (App.state.currentDocId) openDoc(App.state.currentDocId);
        else render();
      } else {
        App.deleteFolder(id);
        render();
      }
    });

    // Rename confirm
    document.getElementById('rename-confirm-btn').addEventListener('click', () => {
      const dialog = document.getElementById('rename-dialog');
      const type   = dialog.dataset.type;
      const id     = dialog.dataset.id;
      const val    = document.getElementById('rename-input').value.trim();
      if (!val) return;

      if (type === 'doc') {
        App.updateDoc(id, { title: val });
        if (id === App.state.currentDocId) {
          document.getElementById('doc-title').textContent = val;
        }
      } else {
        App.updateFolder(id, { name: val });
      }

      dialog.classList.add('hidden');
      render();
    });

    document.getElementById('rename-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('rename-confirm-btn').click();
      if (e.key === 'Escape') document.getElementById('rename-dialog').classList.add('hidden');
    });

    // Close context menu on click outside
    document.addEventListener('click', e => {
      if (!e.target.closest('#ctx-menu')) hideCtxMenu();
    });

    // Theme toggle (sidebar footer button)
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      const next = App.state.settings.theme === 'dark' ? 'light' : 'dark';
      App.applySettings({ theme: next });
      // Sync settings modal toggle buttons
      document.querySelectorAll('#theme-toggle-group .tgl-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.val === next);
      });
    });

    // Settings modal
    document.getElementById('settings-btn').addEventListener('click', openSettings);
    document.getElementById('save-settings-btn').addEventListener('click', saveSettingsFromModal);

    // Dyslexic preset
    document.getElementById('dyslexic-preset-btn').addEventListener('click', () => {
      const inputs = {
        font: 'OpenDyslexic',
        fontSize: 18,
        lineHeight: 2.0,
        letterSpacing: 1,
        wordSpacing: 4,
      };
      // Update sliders/select in modal
      document.getElementById('s-font').value = inputs.font;
      setSlider('s-font-size', inputs.fontSize, 'px');
      setSlider('s-line-height', inputs.lineHeight, '');
      setSlider('s-letter-spacing', inputs.letterSpacing, 'px');
      setSlider('s-word-spacing', inputs.wordSpacing, 'px');
    });

    // Close modal buttons
    document.querySelectorAll('.close-modal-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.modal;
        if (id) document.getElementById(id)?.classList.add('hidden');
      });
    });

    // Close panels
    document.querySelectorAll('.close-panel-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.panel;
        if (id) document.getElementById(id)?.classList.add('hidden');
      });
    });

    // Modal overlay clicks
    document.querySelectorAll('.modal-overlay').forEach(ov => {
      ov.addEventListener('click', () => ov.closest('.modal')?.classList.add('hidden'));
    });

    render();

    // Load current document
    const curDoc = App.getDoc(App.state.currentDocId);
    if (curDoc) {
      document.getElementById('editor').innerHTML = curDoc.content || '<p><br></p>';
      document.getElementById('doc-title').textContent = curDoc.title || '';
    }
  }

  function openSettings() {
    const s = App.state.settings;
    document.getElementById('s-font').value = s.font;
    setSlider('s-font-size',       s.fontSize,      'px');
    setSlider('s-line-height',     s.lineHeight,     '');
    setSlider('s-letter-spacing',  s.letterSpacing,  'px');
    setSlider('s-word-spacing',    s.wordSpacing,    'px');
    document.getElementById('s-spellcheck').checked = s.spellcheck;
    document.getElementById('s-autosave').checked   = s.autosave;
    // Theme buttons
    document.querySelectorAll('#theme-toggle-group .tgl-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.val === s.theme);
    });
    document.getElementById('settings-modal').classList.remove('hidden');
  }

  function saveSettingsFromModal() {
    const theme = document.querySelector('#theme-toggle-group .tgl-btn.active')?.dataset.val || 'light';
    App.applySettings({
      theme,
      font:          document.getElementById('s-font').value,
      fontSize:      parseFloat(document.getElementById('s-font-size').value),
      lineHeight:    parseFloat(document.getElementById('s-line-height').value),
      letterSpacing: parseFloat(document.getElementById('s-letter-spacing').value),
      wordSpacing:   parseFloat(document.getElementById('s-word-spacing').value),
      spellcheck:    document.getElementById('s-spellcheck').checked,
      autosave:      document.getElementById('s-autosave').checked,
    });
    document.getElementById('settings-modal').classList.add('hidden');
    showToast('Settings saved.', 'success');
  }

  function setSlider(id, value, unit) {
    const el  = document.getElementById(id);
    const val = document.getElementById(id + '-val');
    if (el)  el.value = value;
    if (val) val.textContent = parseFloat(value) + unit;
  }

  // Wire slider labels once
  function wireSliders() {
    [
      ['s-font-size',      'px'],
      ['s-line-height',    ''],
      ['s-letter-spacing', 'px'],
      ['s-word-spacing',   'px'],
    ].forEach(([id, unit]) => {
      const el  = document.getElementById(id);
      const val = document.getElementById(id + '-val');
      if (!el || !val) return;
      el.addEventListener('input', () => { val.textContent = el.value + unit; });
    });

    // Theme toggle group
    document.querySelectorAll('#theme-toggle-group .tgl-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#theme-toggle-group .tgl-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  return { init, render, openDoc, wireSliders };
})();
