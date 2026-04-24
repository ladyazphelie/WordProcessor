/* ═══════════════════════════════════════════════════════════
   WordForge — spellcheck.js
   Grammar checking (browser handles spell check natively)
═══════════════════════════════════════════════════════════ */

'use strict';

const GrammarCheck = (() => {

  // ── Grammar rules ─────────────────────────────────────────
  // Each rule: { id, label, pattern, type, suggestion? }
  // type: 'error' | 'warning' | 'style'
  const RULES = [
    // Repeated words (the the, and and, etc.)
    {
      id: 'repeated-word',
      label: 'Repeated word',
      pattern: /\b(\w+)\s+\1\b/gi,
      type: 'error',
      suggestion: m => m.split(/\s+/)[0],
    },

    // Wrong word: could/would/should of → have
    {
      id: 'could-of',
      label: '"could of" → "could have"',
      pattern: /\bcould of\b/gi,
      type: 'error',
      suggestion: 'could have',
    },
    {
      id: 'would-of',
      label: '"would of" → "would have"',
      pattern: /\bwould of\b/gi,
      type: 'error',
      suggestion: 'would have',
    },
    {
      id: 'should-of',
      label: '"should of" → "should have"',
      pattern: /\bshould of\b/gi,
      type: 'error',
      suggestion: 'should have',
    },

    // Common misspellings / non-words
    {
      id: 'alot',
      label: '"alot" → "a lot"',
      pattern: /\balot\b/gi,
      type: 'error',
      suggestion: 'a lot',
    },
    {
      id: 'irregardless',
      label: '"irregardless" → "regardless"',
      pattern: /\birregardless\b/gi,
      type: 'error',
      suggestion: 'regardless',
    },
    {
      id: 'cant-hardly',
      label: '"can\'t hardly" — double negative',
      pattern: /\bcan't hardly\b/gi,
      type: 'error',
      suggestion: "can hardly",
    },
    {
      id: 'could-care-less',
      label: '"could care less" → "couldn\'t care less"',
      pattern: /\bcould care less\b/gi,
      type: 'warning',
      suggestion: "couldn't care less",
    },
    {
      id: 'supposably',
      label: '"supposably" → "supposedly"',
      pattern: /\bsupposably\b/gi,
      type: 'error',
      suggestion: 'supposedly',
    },

    // Spacing / punctuation issues
    {
      id: 'double-space',
      label: 'Double space',
      pattern: /\S {2,}\S/g,
      type: 'warning',
      suggestion: m => m.replace(/ {2,}/, ' '),
    },
    {
      id: 'space-before-punct',
      label: 'Space before punctuation',
      pattern: / [,\.\!\?;:]/g,
      type: 'warning',
      suggestion: m => m.trim(),
    },
    {
      id: 'missing-space-after-punct',
      label: 'Missing space after punctuation',
      pattern: /[,\.\!\?;:][A-Z]/g,
      type: 'warning',
    },

    // Style suggestions
    {
      id: 'passive-voice',
      label: 'Possible passive voice',
      pattern: /\b(is|are|was|were|be|been|being)\s+\w+ed\b/gi,
      type: 'style',
    },
    {
      id: 'very',
      label: '"very" — consider a stronger word',
      pattern: /\bvery\b/gi,
      type: 'style',
    },
    {
      id: 'utilize',
      label: '"utilize" → "use"',
      pattern: /\butilize\b/gi,
      type: 'style',
      suggestion: 'use',
    },
    {
      id: 'commence',
      label: '"commence" → "begin" or "start"',
      pattern: /\bcommence\b/gi,
      type: 'style',
      suggestion: 'begin',
    },
    {
      id: 'in-order-to',
      label: '"in order to" → "to"',
      pattern: /\bin order to\b/gi,
      type: 'style',
      suggestion: 'to',
    },
    {
      id: 'due-to-the-fact',
      label: '"due to the fact that" → "because"',
      pattern: /\bdue to the fact that\b/gi,
      type: 'style',
      suggestion: 'because',
    },
  ];

  // Long sentence check (>50 words per sentence)
  function checkLongSentences(text) {
    const issues = [];
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [];
    sentences.forEach(s => {
      const wordCount = s.trim().split(/\s+/).length;
      if (wordCount > 50) {
        issues.push({
          match: s.trim().slice(0, 60) + '…',
          message: `Very long sentence (${wordCount} words) — consider splitting`,
          type: 'style',
          suggestion: null,
        });
      }
    });
    return issues;
  }

  // ── Run check ─────────────────────────────────────────────
  function run() {
    const editor   = document.getElementById('editor');
    const text     = editor.innerText || '';
    const panel    = document.getElementById('grammar-body');
    const issues   = [];

    // Run regex rules
    RULES.forEach(rule => {
      const re = new RegExp(rule.pattern.source, rule.pattern.flags);
      let m;
      while ((m = re.exec(text)) !== null) {
        const suggestion = typeof rule.suggestion === 'function'
          ? rule.suggestion(m[0])
          : (rule.suggestion || null);
        issues.push({
          match: m[0],
          index: m.index,
          message: rule.label,
          type: rule.type,
          suggestion,
        });
      }
    });

    // Long sentence check
    issues.push(...checkLongSentences(text));

    // Render results
    if (issues.length === 0) {
      panel.innerHTML = `
        <div class="grammar-clean">
          <i class="fas fa-check-circle"></i>
          <strong>All clear!</strong>
          <p style="font-size:13px;color:var(--text-secondary);margin-top:8px;">
            No grammar issues found.
          </p>
        </div>`;
      return;
    }

    // Group by type
    const errors   = issues.filter(i => i.type === 'error');
    const warnings = issues.filter(i => i.type === 'warning');
    const styles   = issues.filter(i => i.type === 'style');

    let html = '';
    const summary = `<div style="padding:10px 12px 6px;font-size:12.5px;color:var(--text-secondary);">
      Found <strong>${issues.length}</strong> issue${issues.length !== 1 ? 's' : ''}
      (${errors.length} error${errors.length !== 1 ? 's' : ''},
       ${warnings.length} warning${warnings.length !== 1 ? 's' : ''},
       ${styles.length} style suggestion${styles.length !== 1 ? 's' : ''})
    </div>`;
    html += summary;

    if (errors.length)   html += renderGroup('Errors',       errors,   'error');
    if (warnings.length) html += renderGroup('Warnings',     warnings, 'warning');
    if (styles.length)   html += renderGroup('Style',        styles,   'style');

    panel.innerHTML = html;

    // Click to find in text
    panel.querySelectorAll('.grammar-issue').forEach((el, i) => {
      el.addEventListener('click', () => {
        const issue = issues[parseInt(el.dataset.index)];
        if (!issue || issue.index === undefined) return;
        highlightInEditor(issue.index, issue.match.length);
      });
    });
  }

  function renderGroup(title, items, cls) {
    const startIdx = 0; // indices are rebuilt per group — store globally instead
    let html = `<div style="padding:8px 12px 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.7px;color:var(--text-secondary);">${title}</div>`;
    items.forEach((issue, i) => {
      const safeMatch = esc(issue.match);
      html += `
        <div class="grammar-issue ${cls}" data-index="${i}" title="Click to locate in document">
          <div class="issue-text">${safeMatch}</div>
          <div class="issue-msg">${esc(issue.message)}</div>
          ${issue.suggestion
            ? `<div class="issue-suggestion">Suggestion: ${esc(issue.suggestion)}</div>`
            : ''}
        </div>`;
    });
    return html;
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // ── Highlight text in editor at character position ────────
  function highlightInEditor(charIndex, length) {
    const editor = document.getElementById('editor');
    const range  = getCharRange(editor, charIndex, charIndex + length);
    if (!range) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    editor.focus();
    // Scroll into view
    const rect = range.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      range.startContainer.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // Walk text nodes to build a character-position range
  function getCharRange(root, start, end) {
    let charCount = 0;
    let startNode = null, startOffset = 0;
    let endNode   = null, endOffset   = 0;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const len = node.textContent.length;
      if (startNode === null && charCount + len > start) {
        startNode   = node;
        startOffset = start - charCount;
      }
      if (endNode === null && charCount + len >= end) {
        endNode   = node;
        endOffset = end - charCount;
        break;
      }
      charCount += len;
    }

    if (!startNode || !endNode) return null;
    const range = document.createRange();
    try {
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endOffset);
    } catch {
      return null;
    }
    return range;
  }

  return { run };
})();
