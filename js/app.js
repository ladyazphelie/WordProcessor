/* ═══════════════════════════════════════════════════════════
   WordForge — app.js
   Core state management and application initialization
═══════════════════════════════════════════════════════════ */

'use strict';

const App = (() => {

  // ── State ────────────────────────────────────────────────
  const STORAGE_KEY = 'wordforge_v1';

  const defaultSettings = {
    theme: 'light',
    font: '',
    fontSize: 16,
    lineHeight: 1.7,
    letterSpacing: 0,
    wordSpacing: 0,
    spellcheck: true,
    autosave: true,
  };

  let state = {
    documents: [],
    folders: [],
    currentDocId: null,
    settings: { ...defaultSettings },
  };

  // ── Persistence ──────────────────────────────────────────
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('WordForge: could not save to localStorage', e);
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      state = {
        documents: parsed.documents || [],
        folders: parsed.folders || [],
        currentDocId: parsed.currentDocId || null,
        settings: { ...defaultSettings, ...(parsed.settings || {}) },
      };
    } catch (e) {
      console.warn('WordForge: could not load state', e);
    }
  }

  // ── ID generation ────────────────────────────────────────
  function genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ── Document CRUD ────────────────────────────────────────
  function createDoc(folderId = null, title = 'Untitled Document') {
    const doc = {
      id: genId(),
      title,
      content: '<p><br></p>',
      folderId,
      created: Date.now(),
      modified: Date.now(),
    };
    state.documents.push(doc);
    save();
    return doc;
  }

  function getDoc(id) {
    return state.documents.find(d => d.id === id) || null;
  }

  function updateDoc(id, changes) {
    const doc = getDoc(id);
    if (!doc) return;
    Object.assign(doc, changes, { modified: Date.now() });
    save();
  }

  function deleteDoc(id) {
    state.documents = state.documents.filter(d => d.id !== id);
    if (state.currentDocId === id) {
      state.currentDocId = state.documents.length ? state.documents[0].id : null;
    }
    save();
  }

  function duplicateDoc(id) {
    const src = getDoc(id);
    if (!src) return null;
    const copy = {
      ...src,
      id: genId(),
      title: src.title + ' (copy)',
      created: Date.now(),
      modified: Date.now(),
    };
    state.documents.push(copy);
    save();
    return copy;
  }

  // ── Folder CRUD ──────────────────────────────────────────
  function createFolder(name = 'New Folder') {
    const folder = {
      id: genId(),
      name,
      collapsed: false,
      created: Date.now(),
    };
    state.folders.push(folder);
    save();
    return folder;
  }

  function getFolder(id) {
    return state.folders.find(f => f.id === id) || null;
  }

  function updateFolder(id, changes) {
    const folder = getFolder(id);
    if (!folder) return;
    Object.assign(folder, changes);
    save();
  }

  function deleteFolder(id) {
    // Move docs in this folder to root
    state.documents.forEach(d => {
      if (d.folderId === id) d.folderId = null;
    });
    state.folders = state.folders.filter(f => f.id !== id);
    save();
  }

  // ── Settings ─────────────────────────────────────────────
  function applySettings(settings) {
    Object.assign(state.settings, settings);
    save();
    renderSettings();
  }

  function renderSettings() {
    const s = state.settings;

    // Theme
    document.documentElement.setAttribute('data-theme', s.theme);

    // Editor styles
    const editor = document.getElementById('editor');
    const title  = document.getElementById('doc-title');
    if (editor) {
      editor.style.fontFamily    = s.font ? `'${s.font}', sans-serif` : '';
      editor.style.fontSize      = s.fontSize + 'px';
      editor.style.lineHeight    = s.lineHeight;
      editor.style.letterSpacing = s.letterSpacing + 'px';
      editor.style.wordSpacing   = s.wordSpacing + 'px';
    }
    if (title) {
      title.style.fontFamily = s.font ? `'${s.font}', sans-serif` : '';
    }

    // Spellcheck
    if (editor) {
      editor.setAttribute('spellcheck', s.spellcheck ? 'true' : 'false');
    }

    // Theme toggle button label
    const themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) {
      themeBtn.querySelector('i').className = s.theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
      themeBtn.querySelector('span').textContent = s.theme === 'dark' ? 'Light Mode' : 'Dark Mode';
    }
  }

  // ── Search ───────────────────────────────────────────────
  function searchDocs(query) {
    if (!query) return null;
    const q = query.toLowerCase();
    return state.documents.filter(d =>
      d.title.toLowerCase().includes(q) ||
      (d.content || '').replace(/<[^>]+>/g, ' ').toLowerCase().includes(q)
    );
  }

  // ── Init ─────────────────────────────────────────────────
  function init() {
    load();

    // Seed a welcome document on first launch
    if (state.documents.length === 0) {
      const doc = createDoc(null, 'Welcome to WordForge');
      doc.content = `
        <h2>Welcome to WordForge! 👋</h2>
        <p>This is your personal word processor. Here's what you can do:</p>
        <ul>
          <li><strong>Organize</strong> documents using the sidebar — create folders and drag documents around.</li>
          <li><strong>Format</strong> your text with the rich toolbar above.</li>
          <li><strong>Dyslexia-friendly</strong> fonts and spacing available in Settings (⚙).</li>
          <li><strong>Check spelling &amp; grammar</strong> with the spell-check button (✓).</li>
          <li><strong>Export</strong> to .txt, .pdf, .doc, or .epub using the Export button.</li>
        </ul>
        <p>Start writing. Everything is auto-saved to your browser.</p>
      `.trim();
      state.currentDocId = doc.id;
      save();
    }

    if (!state.currentDocId && state.documents.length > 0) {
      state.currentDocId = state.documents[0].id;
    }

    renderSettings();
    return state;
  }

  // ── Public API ───────────────────────────────────────────
  return {
    genId,
    save,
    get state() { return state; },
    createDoc,
    getDoc,
    updateDoc,
    deleteDoc,
    duplicateDoc,
    createFolder,
    getFolder,
    updateFolder,
    deleteFolder,
    applySettings,
    renderSettings,
    searchDocs,
    init,
  };
})();

// ── Toast notifications ───────────────────────────────────
function showToast(msg, type = '', duration = 2800) {
  const t = document.createElement('div');
  t.className = 'toast' + (type ? ' ' + type : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), duration);
}
