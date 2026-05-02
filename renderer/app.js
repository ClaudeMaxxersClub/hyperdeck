/* =========================================================
   Deck Editor — renderer/app.js  v3
   Architecture: direct frame.contentDocument DOM access.
   No postMessage, no eval, no injected scripts.
   ========================================================= */

'use strict';

// ─── STATE ────────────────────────────────────────────────────────────────────

let currentFilePath  = null;
let currentSlideIdx  = 0;
let totalSlides      = 0;
let isDirty          = false;
let editModeOn       = false;
let selectedElId     = null;

// Live slide elements inside the iframe (refreshed by initDeck on each load)
let _slides    = [];
let _idCounter = 0;

// Undo / Redo — each entry is { undo: fn, redo: fn }
const undoStack = [];
const redoStack = [];
const MAX_UNDO  = 50;

// ─── VOICE FEEDBACK STATE ─────────────────────────────────────────────────────

const slideNotes    = {};   // { [slideIndex]: string }
const pinnedChanges = [];   // { slideIndex, find, replace, description }
let isRecording          = false;
let recognition          = null;
let lastCodeChanges      = [];
let lastClaudeCodePrompt = '';

// ─── DOM REFERENCES ───────────────────────────────────────────────────────────

const frame            = document.getElementById('deck-frame');
const noFileOverlay    = document.getElementById('no-file-overlay');
const fileListEl       = document.getElementById('file-list');
const fileListEmpty    = document.getElementById('file-list-empty');
const slideListEl      = document.getElementById('slide-list');
const folderLabel      = document.getElementById('folder-label');
const currentFileName  = document.getElementById('current-file-name');
const dirtyDot         = document.getElementById('dirty-dot');
const slideCounter     = document.getElementById('slide-counter');
const toggleEdit       = document.getElementById('toggle-edit');
const btnSave          = document.getElementById('btn-save');
const btnSaveAs        = document.getElementById('btn-save-as');
const btnPrev          = document.getElementById('btn-prev');
const btnNext          = document.getElementById('btn-next');
const btnUndo          = document.getElementById('btn-undo');
const btnRedo          = document.getElementById('btn-redo');
const propPanel        = document.getElementById('prop-panel');
const propEmpty        = document.getElementById('prop-empty');
const propSizeRange    = document.getElementById('prop-size-range');
const propSizeVal      = document.getElementById('prop-size-val');
const propColor        = document.getElementById('prop-color');
const propColorHex     = document.getElementById('prop-color-hex');
const propBg           = document.getElementById('prop-bg');
const propBgHex        = document.getElementById('prop-bg-hex');
const propBgClear      = document.getElementById('prop-bg-clear');
const propWeight       = document.getElementById('prop-weight');
const propBold         = document.getElementById('prop-bold');
const propItalic       = document.getElementById('prop-italic');
const propAlignBtns    = document.querySelectorAll('.align-btn');
const propLhRange      = document.getElementById('prop-lh-range');
const propLhVal        = document.getElementById('prop-lh-val');
const propElementTag   = document.getElementById('prop-element-tag');
const themeSection     = document.getElementById('theme-section');
const themeVarsEl      = document.getElementById('theme-vars');
const frFind           = document.getElementById('fr-find');
const frReplace        = document.getElementById('fr-replace');
const btnReplaceAll    = document.getElementById('btn-replace-all');
const frResult         = document.getElementById('fr-result');

// ─── VOICE FEEDBACK DOM REFS ──────────────────────────────────────────────────

const btnMic              = document.getElementById('btn-mic');
const btnReview           = document.getElementById('btn-review');
const noteStrip           = document.getElementById('note-strip');
const noteStripLabel      = document.getElementById('note-strip-label');
const noteInput           = document.getElementById('note-input');
const btnMicFill          = document.getElementById('btn-mic-fill');
const btnSaveNote         = document.getElementById('btn-save-note');
const btnCancelNote       = document.getElementById('btn-cancel-note');
const feedbackModal       = document.getElementById('feedback-modal');
const feedbackBackdrop    = document.getElementById('feedback-modal-backdrop');
const btnCloseModal       = document.getElementById('btn-close-modal');
const feedbackNotesList   = document.getElementById('feedback-notes-list');
const feedbackNotesEmpty  = document.getElementById('feedback-notes-empty');
const btnGeneratePlan     = document.getElementById('btn-generate-plan');
const feedbackStatus      = document.getElementById('feedback-status');
const feedbackTriageSection = document.getElementById('feedback-triage-section');
const feedbackApplyList   = document.getElementById('feedback-apply-list');
const feedbackApplyEmpty  = document.getElementById('feedback-apply-empty');
const feedbackCodeList    = document.getElementById('feedback-code-list');
const feedbackCodeEmpty   = document.getElementById('feedback-code-empty');
const btnCopyPrompt       = document.getElementById('btn-copy-prompt');

// ─── EDITOR CSS (injected into iframe head on each load) ──────────────────────

const EDITOR_CSS = [
  '.slide { display:none!important; visibility:hidden!important; }',
  '.__deck-active {',
  '  display:flex!important;',
  '  position:fixed!important;',
  '  top:0!important; left:0!important; right:0!important; bottom:0!important;',
  '  opacity:1!important; visibility:visible!important;',
  '  transform:none!important; transition:none!important;',
  '  pointer-events:all!important; z-index:1!important;',
  '}',
  /* Decks animate children in via .fi (opacity:0 → 1) only when .slide.active is present.
     Force all such children visible immediately since we are a static viewer. */
  '.__deck-active .fi {',
  '  opacity:1!important; transform:none!important; transition:none!important;',
  '}',
  /* Hide every known nav shell the decks use */
  '#topbar,#botnav,.topbar,.botnav,.top-bar,.bot-nav,' +
  '#controls,.nav-controls,.slide-nav,.progress-bar,#progress { display:none!important; }',
  '[contenteditable="true"] {',
  '  outline:2px solid #0077C8!important; outline-offset:2px!important;',
  '  cursor:text!important; border-radius:2px!important;',
  '}',
  '[contenteditable="true"]:hover { outline-color:#0d94f3!important; }',
  '.__deck-hover { outline:1px dashed rgba(0,119,200,0.5)!important; cursor:pointer!important; border-radius:2px!important; }',
  '.__deck-selected { outline:2px solid #0077C8!important; outline-offset:2px!important; border-radius:2px!important; }',
  '.__deck-media-host { position:relative!important; }',
  '.__deck-replace-btn {',
  '  position:absolute!important; top:50%!important; left:50%!important;',
  '  transform:translate(-50%,-50%)!important;',
  '  background:rgba(0,0,0,0.72)!important; color:#fff!important;',
  '  border:1px solid rgba(255,255,255,0.25)!important; border-radius:6px!important;',
  '  padding:6px 13px!important; font-size:12px!important; font-weight:600!important;',
  '  cursor:pointer!important; z-index:9999!important; white-space:nowrap!important;',
  '  opacity:0!important; transition:opacity 0.18s!important; pointer-events:none!important;',
  '}',
  '.__deck-media-host:hover .__deck-replace-btn { opacity:1!important; pointer-events:all!important; }',
].join('\n');

// ─── DECK INIT ────────────────────────────────────────────────────────────────

function initDeck() {
  const doc = frame.contentDocument;
  if (!doc) return;

  // Inject editor CSS directly into iframe head
  if (!doc.getElementById('__deck-editor-css')) {
    const style = doc.createElement('style');
    style.id = '__deck-editor-css';
    style.textContent = EDITOR_CSS;
    doc.head.appendChild(style);
  }

  assignIds(doc);
  setupFrameListeners(doc);
  injectMediaOverlays(doc);

  btnSave.disabled   = false;
  btnSaveAs.disabled = false;
  btnMic.disabled    = false;
  updateReviewButton();
  noFileOverlay.style.display = 'none';
  setDirty(false);

  // Collect slide elements — may be zero for brochure/document-style files
  _slides = Array.from(doc.querySelectorAll('.slide'));

  if (!_slides.length) {
    // No slides: hide slide UI, still allow text editing
    totalSlides     = 0;
    currentSlideIdx = 0;
    updateCounter();
    slideListEl.innerHTML = '';
    buildThemePanel();
    return;
  }

  // Activate slide 0
  _slides.forEach(s => s.classList.remove('__deck-active', 'active'));
  _slides[0].classList.add('__deck-active', 'active');

  totalSlides     = _slides.length;
  currentSlideIdx = 0;
  updateCounter();
  buildSlideList(getSlideInfos());
  buildThemePanel();
}

function assignIds(doc) {
  doc.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,td,th,span,div,section,img,video').forEach(el => {
    if (!el.dataset.deckId) el.dataset.deckId = 'de' + (_idCounter++);
  });
}

function getSlideInfos() {
  return _slides.map((s, i) => {
    const t = s.querySelector('h1,h2,h3,.slide-title,[class*="title"],[class*="Title"]');
    const e = s.querySelector('.eyebrow,[class*="eyebrow"]');
    return {
      index:   i,
      title:   t ? t.textContent.trim().slice(0, 64) : 'Slide ' + (i + 1),
      eyebrow: e ? e.textContent.trim().slice(0, 32) : '',
    };
  });
}

function refreshSlidesDirect() {
  const doc = frame.contentDocument;
  if (!doc) return;
  _slides     = Array.from(doc.querySelectorAll('.slide'));
  totalSlides = _slides.length;
  assignIds(doc);
}

// ─── FRAME EVENT LISTENERS ────────────────────────────────────────────────────

function setupFrameListeners(doc) {
  if (doc.__deckListenersAttached) return;
  doc.__deckListenersAttached = true;
  // Click → select element in edit mode
  doc.addEventListener('mousedown', function(e) {
    if (!editModeOn) return;
    const el = e.target;
    if (el.contentEditable !== 'true') return;
    const prev = doc.querySelector('.__deck-selected');
    if (prev && prev !== el) prev.classList.remove('__deck-selected');
    el.classList.add('__deck-selected');
    selectedElId = el.dataset.deckId || null;
    const cs   = getComputedStyle(el);
    const fsPx = parseFloat(cs.fontSize);
    showPropertyPanel({
      id:         el.dataset.deckId || '',
      tagName:    el.tagName,
      fontSize:   fsPx,
      color:      rgbToHex(cs.color) || '#1a2240',
      bg:         rgbToHex(cs.backgroundColor),
      weight:     cs.fontWeight,
      italic:     cs.fontStyle === 'italic',
      align:      cs.textAlign,
      lineHeight: cs.lineHeight === 'normal' ? null : parseFloat(cs.lineHeight) / fsPx,
    });
  });

  // Text-edit undo: snapshot on focus, push undo entry on blur if changed
  doc.addEventListener('focusin', function(e) {
    const el = e.target;
    if (el.contentEditable === 'true') el.dataset.deckUndoSnap = el.innerHTML;
  });
  doc.addEventListener('focusout', function(e) {
    const el = e.target;
    if (el.contentEditable !== 'true') return;
    const before = el.dataset.deckUndoSnap || '';
    const after  = el.innerHTML;
    if (before !== after) {
      const id = el.dataset.deckId;
      pushUndo({
        undo: () => {
          const d = frame.contentDocument;
          const t = d && d.querySelector(`[data-deck-id="${id}"]`);
          if (t) t.innerHTML = before;
        },
        redo: () => {
          const d = frame.contentDocument;
          const t = d && d.querySelector(`[data-deck-id="${id}"]`);
          if (t) t.innerHTML = after;
        },
      });
    }
    delete el.dataset.deckUndoSnap;
  });

  doc.addEventListener('input', function() { setDirty(true); });
}

// ─── MEDIA REPLACE OVERLAYS ───────────────────────────────────────────────────

function injectMediaOverlays(doc) {
  doc.querySelectorAll('video, img').forEach(function(el) {
    if (el.dataset.deckMediaDone) return;
    el.dataset.deckMediaDone = '1';
    if (!el.dataset.deckId) el.dataset.deckId = 'de' + (_idCounter++);

    const src          = (el.getAttribute('src') || '').toLowerCase();
    const isVideo      = el.tagName === 'VIDEO';
    const savedSrc = el.getAttribute('src') || '';
    if (!isVideo && !el.getAttribute('src')) return;

    const type   = isVideo ? 'video' : 'image';
    const parent = el.parentElement;
    if (!parent) return;

    parent.classList.add('__deck-media-host');

    const deckId   = el.dataset.deckId;

    const btn = doc.createElement('button');
    btn.className = '__deck-replace-btn';
    btn.textContent = '⟳ Replace';
    btn.addEventListener('click', async function(e) {
      e.stopPropagation();
      e.preventDefault();

      const filePath = await window.api.openMediaFile();
      if (!filePath) return;

      const fileName = filePath.split(/[/\\]/).pop();
      const destDir  = getMediaDestDir(savedSrc, type) || getDeckDir();
      if (!destDir) return;

      const result = await window.api.copyFile(filePath, destDir + '\\' + fileName);
      if (!result || !result.ok) { console.error('copyFile failed:', result?.error); return; }

      let relPath;
      if (destDir.endsWith('\\logos'))         relPath = 'logos/' + fileName;
      else if (destDir.endsWith('\\branding')) relPath = 'branding/' + fileName;
      else                                     relPath = 'Deck/' + fileName;

      const d      = frame.contentDocument;
      const target = d && d.querySelector(`[data-deck-id="${deckId}"]`);
      if (!target) return;

      if (type === 'video') {
        const source = target.tagName === 'VIDEO' ? target.querySelector('source') : null;
        if (source) { source.setAttribute('src', relPath); target.load(); target.play().catch(() => {}); }
      } else {
        target.setAttribute('src', relPath);
      }

      const oldSrc = savedSrc;
      pushUndo({
        undo: () => {
          const d2 = frame.contentDocument;
          const t2 = d2 && d2.querySelector(`[data-deck-id="${deckId}"]`);
          if (!t2) return;
          if (type === 'video') {
            const s2 = t2.querySelector('source');
            if (s2) { s2.setAttribute('src', oldSrc); t2.load(); }
          } else { t2.setAttribute('src', oldSrc); }
        },
        redo: () => {
          const d2 = frame.contentDocument;
          const t2 = d2 && d2.querySelector(`[data-deck-id="${deckId}"]`);
          if (!t2) return;
          if (type === 'video') {
            const s2 = t2.querySelector('source');
            if (s2) { s2.setAttribute('src', relPath); t2.load(); }
          } else { t2.setAttribute('src', relPath); }
        },
      });
      setDirty(true);
    });
    parent.appendChild(btn);
  });
}

// ─── EDIT MODE ────────────────────────────────────────────────────────────────

// Tags that should never be made editable directly
const SKIP_EDIT_TAGS = new Set([
  'HTML','BODY','HEAD','SCRIPT','STYLE','NOSCRIPT','IFRAME',
  'VIDEO','AUDIO','CANVAS','SVG','IMG','INPUT','BUTTON','SELECT','TEXTAREA',
  'TEMPLATE','OBJECT','EMBED',
]);

function setEditable(root, enable) {
  if (!root) return;
  const doc = root.ownerDocument || frame.contentDocument;
  if (!doc) return;
  // Walk every text node; make its immediate parent editable.
  // This catches any tag (div.stat, span.label, custom classes) without a whitelist.
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const seen   = new Set();
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || el === root || seen.has(el)) continue;
    if (SKIP_EDIT_TAGS.has(el.tagName)) continue;
    seen.add(el);
    el.contentEditable = enable ? 'true' : 'false';
    if (!enable) el.classList.remove('__deck-selected', '__deck-hover');
  }
}

toggleEdit.addEventListener('change', function() {
  editModeOn = this.checked;
  const editRoot = _slides.length ? _slides[currentSlideIdx] : (frame.contentDocument && frame.contentDocument.body);
  setEditable(editRoot, editModeOn);
  if (!editModeOn) {
    hidePropertyPanel();
    selectedElId = null;
    const doc = frame.contentDocument;
    if (doc) doc.querySelectorAll('.__deck-selected').forEach(el => el.classList.remove('__deck-selected'));
  }
});

// ─── NAVIGATION ───────────────────────────────────────────────────────────────

function gotoSlide(index) {
  if (index < 0 || index >= _slides.length) return;
  if (editModeOn && _slides[currentSlideIdx]) setEditable(_slides[currentSlideIdx], false);
  _slides.forEach(s => s.classList.remove('__deck-active', 'active'));
  currentSlideIdx = index;
  _slides[index].classList.add('__deck-active', 'active');
  if (editModeOn) setEditable(_slides[index], true);
  updateCounter();
  highlightSlideThumb(index);
}

btnPrev.addEventListener('click', function() {
  if (currentSlideIdx > 0) gotoSlide(currentSlideIdx - 1);
});
btnNext.addEventListener('click', function() {
  if (currentSlideIdx < _slides.length - 1) gotoSlide(currentSlideIdx + 1);
});

// ─── KEYBOARD SHORTCUTS ───────────────────────────────────────────────────────

document.addEventListener('keydown', function(e) {
  if (!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') gotoSlide(currentSlideIdx + 1);
    if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')   gotoSlide(currentSlideIdx - 1);
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (e.shiftKey) saveAs(); else save();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
    e.preventDefault();
    const change = undoStack.pop();
    if (change) { change.undo(); redoStack.push(change); setDirty(true); }
    updateUndoRedo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
    e.preventDefault();
    const change = redoStack.pop();
    if (change) { change.redo(); undoStack.push(change); setDirty(true); }
    updateUndoRedo();
    return;
  }
});

// ─── UNDO / REDO ──────────────────────────────────────────────────────────────

function pushUndo(change) {
  undoStack.push(change);
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  redoStack.length = 0;
  updateUndoRedo();
}

function updateUndoRedo() {
  btnUndo.disabled = undoStack.length === 0;
  btnRedo.disabled = redoStack.length === 0;
}

btnUndo.addEventListener('click', function() {
  const change = undoStack.pop();
  if (change) { change.undo(); redoStack.push(change); setDirty(true); }
  updateUndoRedo();
});

btnRedo.addEventListener('click', function() {
  const change = redoStack.pop();
  if (change) { change.redo(); undoStack.push(change); setDirty(true); }
  updateUndoRedo();
});

// ─── SLIDE OPERATIONS ─────────────────────────────────────────────────────────

function duplicateSlide(n) {
  const doc = frame.contentDocument;
  if (!doc) return;
  const original = _slides[n];
  if (!original) return;
  const clone = original.cloneNode(true);
  if (clone.id) clone.id = clone.id + '-copy';
  clone.querySelectorAll('[id]').forEach(el => { el.id = el.id + '-copy'; });
  clone.querySelectorAll('[data-deck-id]').forEach(el => { delete el.dataset.deckId; });
  clone.classList.remove('__deck-active');
  original.parentNode.insertBefore(clone, original.nextSibling);
  refreshSlidesDirect();
  injectMediaOverlays(doc);
  buildSlideList(getSlideInfos());
  setDirty(true);
}

function deleteSlide(n) {
  const doc = frame.contentDocument;
  if (!doc || _slides.length <= 1) return;
  const target = _slides[n];
  if (!target) return;
  const wasActive = target.classList.contains('__deck-active');
  target.parentNode.removeChild(target);
  refreshSlidesDirect();
  if (wasActive || currentSlideIdx >= _slides.length) {
    const newIdx = Math.min(n, _slides.length - 1);
    _slides.forEach(s => s.classList.remove('__deck-active', 'active'));
    if (_slides[newIdx]) _slides[newIdx].classList.add('__deck-active', 'active');
    currentSlideIdx = newIdx;
  } else {
    const ai = _slides.findIndex(s => s.classList.contains('__deck-active'));
    if (ai >= 0) currentSlideIdx = ai;
  }
  updateCounter();
  buildSlideList(getSlideInfos());
  highlightSlideThumb(currentSlideIdx);
  setDirty(true);
}

function restoreSlide(savedHtml, afterIdx) {
  const doc = frame.contentDocument;
  if (!doc) return;
  const tmp = doc.createElement('div');
  tmp.innerHTML = savedHtml;
  const el = tmp.firstElementChild;
  if (!el) return;
  const current = Array.from(doc.querySelectorAll('.slide'));
  const ref = current[afterIdx] || null;
  const par = current.length ? current[0].parentNode : doc.body;
  if (ref) par.insertBefore(el, ref);
  else par.appendChild(el);
  refreshSlidesDirect();
  injectMediaOverlays(doc);
  gotoSlide(Math.min(afterIdx, _slides.length - 1));
  buildSlideList(getSlideInfos());
  setDirty(true);
}

function reorderSlide(from, to) {
  const doc = frame.contentDocument;
  if (!doc) return;
  const current = Array.from(doc.querySelectorAll('.slide'));
  const moving  = current[from];
  const ref     = current[to];
  if (!moving || !ref) return;
  if (from < to) ref.parentNode.insertBefore(moving, ref.nextSibling);
  else           ref.parentNode.insertBefore(moving, ref);
  doc.querySelectorAll('.slide').forEach((s, i) => {
    if (s.dataset.slide !== undefined) s.dataset.slide = i + 1;
  });
  refreshSlidesDirect();
  const ai = _slides.findIndex(s => s.classList.contains('__deck-active'));
  if (ai >= 0) currentSlideIdx = ai;
  updateCounter();
  buildSlideList(getSlideInfos());
  highlightSlideThumb(currentSlideIdx);
}

// ─── FILE LOADING ─────────────────────────────────────────────────────────────

async function loadFile(filePath) {
  currentFilePath    = filePath;
  currentSlideIdx    = 0;
  totalSlides        = 0;
  editModeOn         = false;
  toggleEdit.checked = false;
  _slides            = [];
  setDirty(false);
  hidePropertyPanel();
  themeSection.style.display = 'none';
  themeVarsEl.innerHTML      = '';
  slideListEl.innerHTML      = '';
  sourceCssVars              = {};
  undoStack.length           = 0;
  redoStack.length           = 0;
  updateUndoRedo();
  updateCounter();
  currentFileName.textContent = baseName(filePath);
  btnSave.disabled   = true;
  btnSaveAs.disabled = true;

  // Reset voice state for the new file
  Object.keys(slideNotes).forEach(k => delete slideNotes[k]);
  pinnedChanges.length   = 0;
  lastCodeChanges        = [];
  lastClaudeCodePrompt   = '';
  btnMic.disabled        = true;
  updateReviewButton();

  document.querySelectorAll('.file-item').forEach(el => {
    el.classList.toggle('active', el.dataset.path === filePath);
  });

  let rawHtml = '';
  try {
    rawHtml       = await window.api.readFile(filePath);
    sourceCssVars = extractCssVarsFromSource(rawHtml);
  } catch {}

  // Load companion notes file if it exists
  try {
    const companion = await window.api.readCompanionFile(filePath, '_editor_notes.md');
    if (companion) parseCompanionFile(companion);
  } catch {}

  const deckDirRaw = getDeckDir() || '';
  const deckDir    = deckDirRaw.replace(/\\/g, '/');
  const baseTag    = `<base data-deck-base="1" href="file:///${deckDir}/">`;

  let html = rawHtml;
  html = html.includes('<head>') ? html.replace('<head>', '<head>' + baseTag) : baseTag + html;

  noFileOverlay.style.display = 'none';
  frame.srcdoc = html;
  // initDeck() is called by the 'load' event below
}

frame.addEventListener('load', function() {
  if (!currentFilePath) return;
  initDeck();
});

// ─── SLIDE LIST ───────────────────────────────────────────────────────────────

function buildSlideList(slides) {
  slideListEl.innerHTML = '';
  slides.forEach(function(info) {
    const div = document.createElement('div');
    div.className = 'slide-thumb' + (info.index === currentSlideIdx ? ' active' : '');
    div.dataset.index = info.index;
    div.draggable = true;

    const noteDot = slideNotes[info.index] ? '<span class="slide-note-dot" title="Has voice note"></span>' : '';
    div.innerHTML = `
      <div class="slide-num">${info.index + 1}${noteDot}</div>
      <div class="slide-thumb-info">
        <div class="slide-thumb-title">${escHtml(info.title)}</div>
        ${info.eyebrow ? `<div class="slide-thumb-eyebrow">${escHtml(info.eyebrow)}</div>` : ''}
      </div>`;

    const actions = document.createElement('div');
    actions.className = 'slide-thumb-actions';

    const btnDupe = document.createElement('button');
    btnDupe.className = 'slide-thumb-action';
    btnDupe.title = 'Duplicate slide';
    btnDupe.textContent = '⧉';
    btnDupe.addEventListener('click', function(e) {
      e.stopPropagation();
      const n = info.index;
      duplicateSlide(n);
      pushUndo({
        undo: () => deleteSlide(n + 1),
        redo: () => duplicateSlide(n),
      });
    });

    const btnDel = document.createElement('button');
    btnDel.className = 'slide-thumb-action del';
    btnDel.title = 'Delete slide';
    btnDel.textContent = '✕';
    btnDel.addEventListener('click', function(e) {
      e.stopPropagation();
      if (!confirm(`Delete slide ${info.index + 1}?`)) return;
      const n        = info.index;
      const savedHtml = _slides[n] ? _slides[n].outerHTML : null;
      deleteSlide(n);
      if (savedHtml) {
        pushUndo({
          undo: () => restoreSlide(savedHtml, n),
          redo: () => deleteSlide(n),
        });
      }
    });

    actions.appendChild(btnDupe);
    actions.appendChild(btnDel);
    div.appendChild(actions);

    div.addEventListener('click', function() { gotoSlide(info.index); });

    div.addEventListener('dragstart', function(e) {
      e.dataTransfer.setData('text/plain', String(info.index));
      e.dataTransfer.effectAllowed = 'move';
      div.classList.add('dragging');
    });
    div.addEventListener('dragend', function() {
      div.classList.remove('dragging');
      slideListEl.querySelectorAll('.slide-thumb').forEach(el => el.classList.remove('drag-over'));
    });
    div.addEventListener('dragover', function(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      slideListEl.querySelectorAll('.slide-thumb').forEach(el => el.classList.remove('drag-over'));
      div.classList.add('drag-over');
    });
    div.addEventListener('dragleave', function() {
      div.classList.remove('drag-over');
    });
    div.addEventListener('drop', function(e) {
      e.preventDefault();
      div.classList.remove('drag-over');
      const from = parseInt(e.dataTransfer.getData('text/plain'));
      const to   = info.index;
      if (from === to) return;
      reorderSlide(from, to);
      pushUndo({
        undo: () => reorderSlide(to, from),
        redo: () => reorderSlide(from, to),
      });
    });

    slideListEl.appendChild(div);
  });
}

function highlightSlideThumb(index) {
  document.querySelectorAll('.slide-thumb').forEach(el => {
    el.classList.toggle('active', +el.dataset.index === index);
  });
  const active = slideListEl.querySelector('.slide-thumb.active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

// ─── FILE BROWSER ─────────────────────────────────────────────────────────────

async function openFolder(folderPath) {
  folderLabel.textContent = folderPath.split(/[\\/]/).slice(-2).join('/');
  const files = await window.api.listFiles(folderPath);
  fileListEmpty.style.display = files.length ? 'none' : '';
  fileListEl.innerHTML = '';
  files.forEach(function(f) {
    const div = document.createElement('div');
    div.className = 'file-item';
    div.dataset.path = f.path;
    const mod = new Date(f.modified).toLocaleDateString('en-SG', { day:'2-digit', month:'short' });
    div.innerHTML = `
      <div class="file-item-name">${escHtml(f.name)}</div>
      <div class="file-item-folder">${escHtml(f.folder)} &middot; ${mod}</div>`;
    div.addEventListener('click', function() { loadFile(f.path); });
    fileListEl.appendChild(div);
  });
}

// ─── IFRAME SCALING ───────────────────────────────────────────────────────────

function scaleViewer() {
  const area    = document.getElementById('editor-area');
  const wrapper = document.getElementById('iframe-wrapper');
  const pad = 32;
  const aw = area.clientWidth  - pad * 2;
  const ah = area.clientHeight - pad * 2;
  const scale = Math.min(aw / 1600, ah / 900, 1);
  wrapper.style.width  = (1600 * scale) + 'px';
  wrapper.style.height = (900  * scale) + 'px';
  frame.style.transform = `scale(${scale})`;
}

window.addEventListener('resize', scaleViewer);
scaleViewer();

// ─── SAVE ─────────────────────────────────────────────────────────────────────

btnSave.addEventListener('click',   async function() { await save(); });
btnSaveAs.addEventListener('click', async function() { await saveAs(); });

async function save() {
  if (!currentFilePath) return;
  const doc = frame.contentDocument;
  if (!doc) return;
  const html  = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  const clean = stripEditorInjection(html);
  await window.api.saveFile(currentFilePath, clean);
  // Write companion notes alongside the HTML
  if (Object.keys(slideNotes).length || pinnedChanges.length || lastCodeChanges.length) {
    await window.api.saveCompanionFile(currentFilePath, '_editor_notes.md', buildCompanionFile());
  }
  setDirty(false);
}

async function saveAs() {
  const doc = frame.contentDocument;
  if (!doc) return;
  const html    = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  const clean   = stripEditorInjection(html);
  const newPath = await window.api.saveFileAs(currentFilePath || 'deck.html', clean);
  if (newPath) {
    currentFilePath = newPath;
    currentFileName.textContent = baseName(newPath);
    setDirty(false);
  }
}

function stripEditorInjection(html) {
  html = html.replace(/<base[^>]+data-deck-base="1"[^>]*>/gi, '');
  html = html.replace(/<style id="__deck-editor-css"[\s\S]*?<\/style>/gi, '');
  html = html.replace(/<script\s+data-deck-editor="1"[\s\S]*?<\/script>/gi, '');
  html = html.replace(/\s+data-deck-id="de\d+"/g, '');
  html = html.replace(/\s+data-deck-media-done="[^"]*"/g, '');
  html = html.replace(/\s+data-deck-undo-snap="[^"]*"/g, '');
  html = html.replace(/<button[^>]*class="[^"]*__deck-replace-btn[^"]*"[^>]*>[\s\S]*?<\/button>/gi, '');
  html = html.replaceAll(' __deck-active', '');
  html = html.replaceAll(' __deck-selected', '');
  html = html.replaceAll(' __deck-hover', '');
  html = html.replaceAll('__deck-media-host ', '');
  html = html.replaceAll(' __deck-media-host', '');
  html = html.replace(/\s+contenteditable="(true|false)"/g, '');
  html = html.replace(/<div id="__deck-sel-overlay"[^>]*>(?:<div[^>]*><\/div>\s*)*<\/div>/gi, '');
  html = html.replaceAll(' __deck-sel-hover', '');
  html = html.replace(/\s+data-deck-pos-forced="[^"]*"/g, '');
  return html;
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function toFileUrl(filePath) {
  return 'file:///' + filePath.replace(/\\/g, '/');
}

function baseName(filePath) {
  return filePath.split(/[\\/]/).pop();
}

function getDeckDir() {
  if (!currentFilePath) return null;
  return currentFilePath.replace(/[/\\][^/\\]+$/, '');
}

function getMediaDestDir(currentSrc, type) {
  const dir = getDeckDir();
  if (!dir) return null;
  if (type === 'image' && currentSrc) {
    const s = currentSrc.replace(/\\/g, '/');
    if (s.includes('logos/') || s.startsWith('logos/')) return dir + '\\logos';
    if (s.includes('branding/') || s.startsWith('branding/')) return dir + '\\branding';
  }
  return dir + '\\Deck';
}

function setDirty(val) {
  isDirty = val;
  dirtyDot.classList.toggle('visible', val);
}

function updateCounter() {
  slideCounter.textContent = totalSlides > 0
    ? `${currentSlideIdx + 1} / ${totalSlides}`
    : '— / —';
  btnPrev.disabled = currentSlideIdx <= 0 || totalSlides === 0;
  btnNext.disabled = currentSlideIdx >= totalSlides - 1 || totalSlides === 0;
}

function rgbToHex(rgb) {
  if (!rgb || rgb === 'rgba(0, 0, 0, 0)' || rgb === 'transparent') return null;
  const m = rgb.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
  if (!m) return null;
  return '#' + [m[1], m[2], m[3]].map(n => (+n).toString(16).padStart(2, '0')).join('');
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeHex(val) {
  const m = String(val).trim().match(/^#?([0-9a-fA-F]{6})$/);
  return m ? '#' + m[1].toLowerCase() : null;
}

function cssColorToHex(val) {
  if (!val) return null;
  const s = String(val).trim();
  const short = s.match(/^#([0-9a-fA-F]{3})$/);
  if (short) return '#' + short[1].split('').map(c => c + c).join('');
  const rgb = s.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
  if (rgb) return '#' + [rgb[1], rgb[2], rgb[3]].map(n => (+n).toString(16).padStart(2, '0')).join('');
  return null;
}

// ─── PROPERTY PANEL ───────────────────────────────────────────────────────────

function showPropertyPanel(data) {
  propEmpty.style.display = 'none';
  propPanel.style.display = 'flex';
  selectedElId = data.id;
  propElementTag.textContent = `<${data.tagName.toLowerCase()}>`;

  const fs = Math.round(data.fontSize);
  propSizeRange.value = fs;
  propSizeVal.value   = fs;

  if (data.color) {
    propColor.value    = data.color;
    propColorHex.value = data.color;
  }
  if (data.bg) {
    propBg.value    = data.bg;
    propBgHex.value = data.bg;
  } else {
    propBg.value    = '#ffffff';
    propBgHex.value = '';
  }

  propWeight.value = Math.round(+data.weight / 100) * 100 || '400';
  propBold.classList.toggle('active', +data.weight >= 700);
  propItalic.classList.toggle('active', data.italic);

  propAlignBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.align === data.align);
  });

  if (data.lineHeight) {
    const lh = parseFloat(data.lineHeight.toFixed(2));
    propLhRange.value = lh;
    propLhVal.value   = lh;
  }
}

function hidePropertyPanel() {
  propEmpty.style.display    = '';
  propPanel.style.display    = 'none';
  propElementTag.textContent = '';
  selectedElId               = null;
}

function applyProp(cssProp, value) {
  const doc = frame.contentDocument;
  if (!doc || !selectedElId) return;
  const el = doc.querySelector(`[data-deck-id="${selectedElId}"]`);
  if (el) { el.style[cssProp] = value; setDirty(true); }
}

// Font size
propSizeRange.addEventListener('input', function() {
  propSizeVal.value = this.value;
  applyProp('fontSize', this.value + 'px');
});
propSizeVal.addEventListener('input', function() {
  propSizeRange.value = this.value;
  applyProp('fontSize', this.value + 'px');
});

// Text color
propColor.addEventListener('input', function() {
  propColorHex.value = this.value;
  applyProp('color', this.value);
});
propColorHex.addEventListener('change', function() {
  const hex = normalizeHex(this.value);
  if (hex) { propColor.value = hex; applyProp('color', hex); }
});

// Background
propBg.addEventListener('input', function() {
  propBgHex.value = this.value;
  applyProp('backgroundColor', this.value);
});
propBgHex.addEventListener('change', function() {
  const hex = normalizeHex(this.value);
  if (hex) { propBg.value = hex; applyProp('backgroundColor', hex); }
});
propBgClear.addEventListener('click', function() {
  propBgHex.value = '';
  propBg.value    = '#ffffff';
  applyProp('backgroundColor', 'transparent');
});

// Font weight
propWeight.addEventListener('change', function() {
  applyProp('fontWeight', this.value);
  propBold.classList.toggle('active', +this.value >= 700);
});

// Bold / Italic
propBold.addEventListener('click', function() {
  const isBold = this.classList.toggle('active');
  const w = isBold ? '700' : '400';
  propWeight.value = w;
  applyProp('fontWeight', w);
});
propItalic.addEventListener('click', function() {
  const isItalic = this.classList.toggle('active');
  applyProp('fontStyle', isItalic ? 'italic' : 'normal');
});

// Text align
propAlignBtns.forEach(btn => {
  btn.addEventListener('click', function() {
    propAlignBtns.forEach(b => b.classList.remove('active'));
    this.classList.add('active');
    applyProp('textAlign', this.dataset.align);
  });
});

// Line height
propLhRange.addEventListener('input', function() {
  propLhVal.value = parseFloat(this.value).toFixed(2);
  applyProp('lineHeight', this.value);
});
propLhVal.addEventListener('input', function() {
  propLhRange.value = this.value;
  applyProp('lineHeight', this.value);
});

// ─── THEME COLORS PANEL ──────────────────────────────────────────────────────

const THEME_VAR_LABELS = {
  '--client':    'client',
  '--accent':    'accent',
  '--bg':        'bg',
  '--ink':       'ink',
  '--teal':      'teal',
  '--client-lt': 'client-lt',
  '--primary':   'primary',
  '--secondary': 'secondary',
  '--brand':     'brand',
  '--highlight': 'highlight',
};

let sourceCssVars = {};

function extractCssVarsFromSource(html) {
  const result = {};
  const hexRe  = /^#[0-9a-fA-F]{3,8}$/;
  const rootRe = /:root\s*\{([^}]+)\}/g;
  const varRe  = /--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/g;
  let rm, vm;
  while ((rm = rootRe.exec(html)) !== null) {
    varRe.lastIndex = 0;
    while ((vm = varRe.exec(rm[1])) !== null) {
      const val = vm[2].trim();
      if (hexRe.test(val)) result['--' + vm[1]] = val;
    }
  }
  return result;
}

function buildThemePanel() {
  const vars = sourceCssVars;
  if (!Object.keys(vars).length) { themeSection.style.display = 'none'; return; }

  themeVarsEl.innerHTML      = '';
  themeSection.style.display = '';

  Object.entries(vars).forEach(([name, value]) => {
    const hexVal  = normalizeHex(value) || cssColorToHex(value) || '#000000';
    const row     = document.createElement('div');
    row.className = 'theme-var-row';

    const label       = document.createElement('span');
    label.className   = 'theme-var-label';
    label.textContent = THEME_VAR_LABELS[name] || name.replace(/^--/, '');
    label.title       = name;

    const picker = document.createElement('input');
    picker.type  = 'color';
    picker.className = 'prop-color';
    picker.value = hexVal;

    const hexInput      = document.createElement('input');
    hexInput.type       = 'text';
    hexInput.className  = 'prop-hex';
    hexInput.maxLength  = 7;
    hexInput.value      = hexVal;

    picker.addEventListener('input', function() {
      hexInput.value = this.value;
      applyCssVar(name, this.value, hexVal);
    });
    hexInput.addEventListener('change', function() {
      const hex = normalizeHex(this.value);
      if (hex) { picker.value = hex; applyCssVar(name, hex, hexVal); }
    });

    row.appendChild(label);
    row.appendChild(picker);
    row.appendChild(hexInput);
    themeVarsEl.appendChild(row);
  });
}

function applyCssVar(name, newValue, oldValue) {
  const doc = frame.contentDocument;
  if (doc) doc.documentElement.style.setProperty(name, newValue);
  setDirty(true);
  pushUndo({
    undo: () => {
      const d = frame.contentDocument;
      if (d) d.documentElement.style.setProperty(name, oldValue);
      syncThemePickerUI(name, oldValue);
    },
    redo: () => {
      const d = frame.contentDocument;
      if (d) d.documentElement.style.setProperty(name, newValue);
      syncThemePickerUI(name, newValue);
    },
  });
}

function syncThemePickerUI(name, value) {
  const hex = normalizeHex(value) || '#000000';
  themeVarsEl.querySelectorAll('.theme-var-row').forEach(function(row) {
    if (row.querySelector('.theme-var-label').title === name) {
      row.querySelector('input[type="color"]').value = hex;
      row.querySelector('.prop-hex').value = hex;
    }
  });
}

// ─── FIND & REPLACE ──────────────────────────────────────────────────────────

btnReplaceAll.addEventListener('click', async function() {
  if (!currentFilePath) return;
  const find    = frFind.value;
  const replace = frReplace.value;
  if (!find) { frResult.textContent = 'Enter find text'; return; }

  let html = await window.api.readFile(currentFilePath);
  const count = (html.match(new RegExp(escapeRegex(find), 'g')) || []).length;
  if (count === 0) {
    frResult.textContent = 'No matches found';
    frResult.style.color = '#f59e0b';
    return;
  }
  html = html.replaceAll(find, replace);
  await window.api.saveFile(currentFilePath, html);
  // Reload the saved file through loadFile so <base> tag is re-injected
  await loadFile(currentFilePath);
  frResult.textContent = `Replaced ${count} instance${count > 1 ? 's' : ''}`;
  frResult.style.color = '#10b981';
  setTimeout(() => { frResult.textContent = ''; }, 4000);
});

// ─── TOOLBAR BUTTONS ─────────────────────────────────────────────────────────

document.getElementById('btn-open-file').addEventListener('click', async function() {
  const path = await window.api.openFile();
  if (path) loadFile(path);
});
document.getElementById('btn-open-folder').addEventListener('click', async function() {
  const folder = await window.api.openFolder();
  if (folder) openFolder(folder);
});
document.getElementById('welcome-open-file').addEventListener('click', async function() {
  const path = await window.api.openFile();
  if (path) loadFile(path);
});
document.getElementById('welcome-open-folder').addEventListener('click', async function() {
  const folder = await window.api.openFolder();
  if (folder) openFolder(folder);
});

// ─── NOTE STRIP ───────────────────────────────────────────────────────────────

btnMic.addEventListener('click', openNoteStrip);
btnCancelNote.addEventListener('click', closeNoteStrip);
btnSaveNote.addEventListener('click', saveNote);
noteInput.addEventListener('keydown', function(e) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNote(); }
  if (e.key === 'Escape') closeNoteStrip();
});

function openNoteStrip() {
  const slideLabel = _slides.length
    ? 'Slide ' + (currentSlideIdx + 1)
    : 'Note';
  noteStripLabel.textContent = slideLabel;
  noteInput.value = slideNotes[currentSlideIdx] || '';
  noteStrip.style.display = 'flex';
  noteInput.focus();
}

function closeNoteStrip() {
  noteStrip.style.display = 'none';
  stopMicFill();
}

function saveNote() {
  const text = noteInput.value.trim();
  stopMicFill();
  if (text) {
    slideNotes[currentSlideIdx] = text;
    updateSlideNoteIndicators();
    updateReviewButton();
    showToast('Note saved for slide ' + (currentSlideIdx + 1));
  } else {
    delete slideNotes[currentSlideIdx];
    updateSlideNoteIndicators();
    updateReviewButton();
  }
  closeNoteStrip();
}


// Mic dictation — MediaRecorder → Whisper transcription
let mediaRecorder  = null;
let audioChunks    = [];

btnMicFill.addEventListener('click', function() {
  if (isRecording) { stopMicFill(); return; }
  startMicFill();
});

async function startMicFill() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    showToast('Mic access denied: ' + err.message);
    return;
  }
  audioChunks  = [];
  mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
  mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
  mediaRecorder.onstop = async function() {
    stream.getTracks().forEach(t => t.stop());
    const blob   = new Blob(audioChunks, { type: 'audio/webm' });
    const buf   = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary  = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    const base64 = btoa(binary);
    btnMicFill.textContent = '…';
    btnMicFill.disabled    = true;
    const result = await window.api.transcribeAudio(base64);
    btnMicFill.disabled    = false;
    btnMicFill.textContent = '● Dictate';
    if (result.ok && result.text) {
      noteInput.value = (noteInput.value ? noteInput.value.trimEnd() + ' ' : '') + result.text;
      noteInput.focus();
    } else {
      showToast('Transcription failed: ' + (result.error || 'unknown error'));
    }
  };
  isRecording = true;
  btnMicFill.classList.add('listening');
  btnMicFill.textContent = '⏹ Stop';
  mediaRecorder.start();
}

function stopMicFill() {
  if (!isRecording) return;
  isRecording = false;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
  mediaRecorder = null;
  btnMicFill.classList.remove('listening');
}

function updateSlideNoteIndicators() {
  document.querySelectorAll('.slide-thumb').forEach(function(thumb) {
    const idx   = parseInt(thumb.dataset.index);
    const numEl = thumb.querySelector('.slide-num');
    if (!numEl) return;
    const dot   = numEl.querySelector('.slide-note-dot');
    if (slideNotes[idx]) {
      if (!dot) {
        const d = document.createElement('span');
        d.className = 'slide-note-dot';
        d.title = 'Has voice note';
        numEl.appendChild(d);
      }
    } else if (dot) {
      dot.remove();
    }
  });
}

function updateReviewButton() {
  const hasNotes = Object.keys(slideNotes).length > 0;
  btnReview.disabled = !currentFilePath || !hasNotes;
  btnReview.classList.toggle('has-notes', hasNotes);
}

function showToast(msg) {
  let toast = document.getElementById('__deck-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = '__deck-toast';
    toast.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);' +
      'background:#1f2937;border:1px solid #374151;color:#f9fafb;padding:8px 16px;' +
      'border-radius:8px;font-size:12px;z-index:99999;pointer-events:none;' +
      'transition:opacity 0.3s;white-space:nowrap;';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toast.style.opacity = '0'; }, 2500);
}

// ─── REVIEW MODAL ─────────────────────────────────────────────────────────────

btnReview.addEventListener('click', openReviewModal);
btnCloseModal.addEventListener('click', closeReviewModal);
feedbackBackdrop.addEventListener('click', closeReviewModal);

function openReviewModal() {
  feedbackTriageSection.style.display = 'none';
  renderNotesList();
  feedbackModal.style.display = 'flex';
}

function closeReviewModal() {
  feedbackModal.style.display = 'none';
}

function renderNotesList() {
  feedbackNotesList.innerHTML = '';
  const entries = Object.entries(slideNotes).sort((a, b) => +a[0] - +b[0]);
  if (!entries.length) {
    feedbackNotesEmpty.style.display = '';
    btnGeneratePlan.disabled = true;
    return;
  }
  feedbackNotesEmpty.style.display = 'none';
  btnGeneratePlan.disabled = false;

  entries.forEach(function([idx, note]) {
    const row = document.createElement('div');
    row.className = 'feedback-note-row';
    const info = getSlideInfos()[+idx];
    const slideLabel = info ? `Slide ${+idx + 1} — ${info.title}` : `Slide ${+idx + 1}`;
    row.innerHTML = `
      <div class="feedback-note-slide">${escHtml(slideLabel)}</div>
      <div class="feedback-note-text">${escHtml(note)}</div>
      <button class="feedback-note-del" title="Remove note">✕</button>`;
    row.querySelector('.feedback-note-del').addEventListener('click', function() {
      delete slideNotes[+idx];
      updateSlideNoteIndicators();
      updateReviewButton();
      renderNotesList();
    });
    feedbackNotesList.appendChild(row);
  });
}

// ─── CLAUDE TRIAGE ────────────────────────────────────────────────────────────

btnGeneratePlan.addEventListener('click', generatePlan);

async function generatePlan() {
  const entries = Object.entries(slideNotes);
  if (!entries.length) return;

  btnGeneratePlan.disabled = true;
  feedbackStatus.textContent = 'Asking Claude…';

  const slideInfos = getSlideInfos();
  const doc = frame.contentDocument;

  // Build per-slide context: note + visible text + heading styles from the actual slide DOM
  const slideContext = entries.sort((a, b) => +a[0] - +b[0]).map(([idx, note]) => {
    const info = slideInfos[+idx];
    const label = info ? `Slide ${+idx + 1} (${info.title})` : `Slide ${+idx + 1}`;
    let slideText = '';
    let elementInfo = '';
    if (doc && _slides[+idx]) {
      const walker = doc.createTreeWalker(_slides[+idx], NodeFilter.SHOW_TEXT);
      const texts = [];
      let n;
      while ((n = walker.nextNode())) {
        const t = n.nodeValue.trim();
        if (t) texts.push(t);
      }
      slideText = texts.join(' | ').slice(0, 800);
      // Collect heading/stat element info with computed font sizes
      const elInfoParts = [];
      _slides[+idx].querySelectorAll('h1,h2,h3,h4,[class*="title"],[class*="heading"],[class*="stat"],[class*="number"]').forEach(el => {
        const cs = doc.defaultView.getComputedStyle(el);
        const txt = el.textContent.trim().slice(0, 40);
        if (txt) elInfoParts.push(`${el.tagName.toLowerCase()} "${txt}" font-size:${cs.fontSize} color:${cs.color}`);
      });
      if (elInfoParts.length) elementInfo = '\n  Elements: ' + elInfoParts.slice(0, 8).join(' | ');
    }
    return `${label}:\n  Feedback: "${note}"\n  Slide text: ${slideText || '(not available)'}${elementInfo}`;
  }).join('\n\n');

  const system = `You are a presentation editor assistant. Given slide feedback, the slide's actual text, and element styles, identify what can be changed immediately vs what needs code.

Two types of immediate changes:
- text_replace: find exact text in the slide and replace it with new text
- style_change: change a CSS property on elements matching a selector within the slide

Respond ONLY with valid JSON:
{
  "applyNow": [
    { "slideIndex": 0, "type": "text_replace", "find": "exact text from slide", "replace": "new text", "description": "brief label" },
    { "slideIndex": 0, "type": "style_change", "selector": "h1", "property": "fontSize", "value": "32px", "description": "Smaller heading" }
  ],
  "codeChanges": ["Description of structural change"],
  "claudeCodePrompt": "Full prompt for Claude Code..."
}

Rules:
- slideIndex is 0-based.
- text_replace: "find" must be verbatim text from the slide — no guessing.
- style_change: "selector" is a CSS selector, "property" is camelCase, "value" is a concrete value. For font size reductions use ~75-80% of the current px size shown in Elements.
- Only include applyNow items where the change is specific and actionable — not "check" or "verify".
- Keep "description" under 8 words.`;

  const messages = [{ role: 'user', content: `Deck: ${baseName(currentFilePath || 'deck.html')}\n\n${slideContext}` }];

  const result = await window.api.callClaude(messages, system);
  if (!result.ok) {
    feedbackStatus.textContent = 'Error: ' + result.error;
    btnGeneratePlan.disabled = false;
    return;
  }

  let triage;
  try {
    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    triage = JSON.parse(jsonMatch ? jsonMatch[0] : result.text);
  } catch {
    feedbackStatus.textContent = 'Could not parse Claude response';
    btnGeneratePlan.disabled = false;
    return;
  }

  feedbackStatus.textContent = '';
  btnGeneratePlan.disabled = false;
  lastCodeChanges      = triage.codeChanges || [];
  lastClaudeCodePrompt = triage.claudeCodePrompt || '';
  renderTriage(triage.applyNow || [], lastCodeChanges);
}

function renderTriage(applyNow, codeChanges) {
  feedbackTriageSection.style.display = '';

  // Apply Now column
  feedbackApplyList.innerHTML = '';
  feedbackApplyEmpty.style.display = applyNow.length ? 'none' : '';
  applyNow.forEach(function(item, i) {
    const card = document.createElement('div');
    card.className = 'apply-card';
    card.dataset.idx = i;
    const diffHtml = item.type === 'style_change'
      ? `<div class="apply-card-diff">
           <span class="apply-card-find">${escHtml(item.selector)}</span>
           <span class="apply-card-arrow">→</span>
           <span class="apply-card-replace">${escHtml(item.property)}: ${escHtml(item.value)}</span>
         </div>`
      : `<div class="apply-card-diff">
           <span class="apply-card-find" title="${escHtml(item.find)}">${escHtml((item.find||'').slice(0,24))}${(item.find||'').length>24?'…':''}</span>
           <span class="apply-card-arrow">→</span>
           <span class="apply-card-replace" title="${escHtml(item.replace)}">${escHtml((item.replace||'').slice(0,24))}${(item.replace||'').length>24?'…':''}</span>
         </div>`;
    card.innerHTML = `
      <div class="apply-card-slide">Slide ${item.slideIndex + 1}</div>
      <div class="apply-card-desc">${escHtml(item.description)}</div>
      ${diffHtml}
      <div class="apply-card-btns">
        <button class="btn-apply-now">Apply</button>
        <button class="btn-skip-card">Skip</button>
      </div>`;
    card.querySelector('.btn-apply-now').addEventListener('click', function() {
      let ok = false;
      if (item.type === 'style_change') {
        ok = applyStyleChange(item.slideIndex, item.selector, item.property, item.value);
      } else {
        ok = applyTextReplace(item.slideIndex, item.find, item.replace);
      }
      if (ok) {
        card.classList.add('applied');
        card.querySelector('.btn-apply-now').disabled = true;
        card.querySelector('.btn-apply-now').textContent = 'Applied';
        pinnedChanges.push({ slideIndex: item.slideIndex, type: item.type || 'text_replace', find: item.find, replace: item.replace, selector: item.selector, property: item.property, value: item.value, description: item.description });
      } else {
        showToast('Could not apply change on slide ' + (item.slideIndex + 1));
      }
    });
    card.querySelector('.btn-skip-card').addEventListener('click', function() {
      card.classList.add('applied');
      card.querySelector('.btn-apply-now').disabled = true;
    });
    feedbackApplyList.appendChild(card);
  });

  // Claude Code column
  feedbackCodeList.innerHTML = '';
  feedbackCodeEmpty.style.display = codeChanges.length ? 'none' : '';
  codeChanges.forEach(function(task) {
    const item = document.createElement('div');
    item.className = 'code-task-item';
    item.innerHTML = `<span class="code-task-bullet">•</span><span>${escHtml(task)}</span>`;
    feedbackCodeList.appendChild(item);
  });

  btnCopyPrompt.style.display = lastClaudeCodePrompt ? '' : 'none';
}

const SKIP_TEXT_TAGS = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','TEXTAREA']);

function walkVisibleText(root, doc) {
  return doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: function(node) {
      let el = node.parentElement;
      while (el) {
        if (SKIP_TEXT_TAGS.has(el.tagName)) return NodeFilter.FILTER_SKIP;
        el = el.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
}

function applyTextReplace(slideIndex, find, replace) {
  const doc = frame.contentDocument;
  if (!doc) return false;
  const needle = (find || '').trim();
  if (!needle) return false;
  // Try the specified slide first, then fall back to adjacent slides
  const roots = [];
  if (_slides[slideIndex]) roots.push({ root: _slides[slideIndex], idx: slideIndex });
  _slides.forEach((s, i) => { if (i !== slideIndex) roots.push({ root: s, idx: i }); });
  if (!roots.length) roots.push({ root: doc.body, idx: 0 });
  for (const { root, idx } of roots) {
    const walker = walkVisibleText(root, doc);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue.includes(needle)) {
        const before = node.nodeValue;
        node.nodeValue = node.nodeValue.replace(needle, replace);
        const el = node.parentElement;
        if (el) el.dataset.pinned = '1';
        pushUndo({
          undo: () => { if (node.parentNode) node.nodeValue = before; if (el) delete el.dataset.pinned; },
          redo: () => { node.nodeValue = node.nodeValue.replace(needle, replace); if (el) el.dataset.pinned = '1'; },
        });
        setDirty(true);
        // Navigate to the slide where the change was made
        if (_slides[idx]) gotoSlide(idx);
        return true;
      }
    }
  }
  return false;
}

function applyStyleChange(slideIndex, selector, property, value) {
  const doc = frame.contentDocument;
  if (!doc) return false;
  // Try the specified slide first, then fall back to all slides
  const roots = [];
  if (_slides[slideIndex]) roots.push({ root: _slides[slideIndex], idx: slideIndex });
  _slides.forEach((s, i) => { if (i !== slideIndex) roots.push({ root: s, idx: i }); });
  if (!roots.length) roots.push({ root: doc.body, idx: 0 });
  for (const { root, idx } of roots) {
    const targets = Array.from(root.querySelectorAll(selector));
    if (targets.length) {
      targets.forEach(el => {
        const before = el.style[property];
        el.style[property] = value;
        el.dataset.pinned = '1';
        pushUndo({
          undo: () => { el.style[property] = before; delete el.dataset.pinned; },
          redo: () => { el.style[property] = value; el.dataset.pinned = '1'; },
        });
      });
      setDirty(true);
      if (_slides[idx]) gotoSlide(idx);
      return true;
    }
  }
  return false;
}

btnCopyPrompt.addEventListener('click', function() {
  if (!lastClaudeCodePrompt) return;
  navigator.clipboard.writeText(lastClaudeCodePrompt).then(() => showToast('Prompt copied to clipboard'));
});

// ─── COMPANION FILE ────────────────────────────────────────────────────────────

function buildCompanionFile() {
  const name = baseName(currentFilePath || 'deck.html');
  const now  = new Date().toISOString();
  const lines = [`# Editor Notes — ${name}`, `_Last updated: ${now}_`, ''];

  const entries = Object.entries(slideNotes).sort((a, b) => +a[0] - +b[0]);
  if (entries.length) {
    lines.push('## Slide Notes (Voice Feedback)');
    const infos = getSlideInfos();
    entries.forEach(([idx, note]) => {
      const info = infos[+idx];
      const label = info ? `Slide ${+idx + 1} (${info.title})` : `Slide ${+idx + 1}`;
      lines.push(`- **${label}:** ${note}`);
    });
    lines.push('');
  }

  if (pinnedChanges.length) {
    lines.push('## Applied Changes (data-pinned)');
    pinnedChanges.forEach(c => {
      lines.push(`- Slide ${c.slideIndex + 1}: text "${c.find}" → "${c.replace}"`);
    });
    lines.push('');
  }

  if (lastCodeChanges.length) {
    lines.push('## Claude Code Tasks');
    lastCodeChanges.forEach(t => lines.push('- ' + t));
    lines.push('');
  }

  if (lastClaudeCodePrompt) {
    lines.push('## Claude Code Prompt');
    lines.push(lastClaudeCodePrompt);
    lines.push('');
  }

  lines.push('---');
  lines.push('_Elements with `data-pinned="1"` in the HTML must not be rewritten._');
  lines.push('');
  lines.push(`<!-- SLIDE_NOTES_JSON: ${JSON.stringify(slideNotes)} -->`);

  return lines.join('\n');
}

function parseCompanionFile(content) {
  if (!content) return;
  const match = content.match(/<!--\s*SLIDE_NOTES_JSON:\s*(\{[\s\S]*?\})\s*-->/);
  if (!match) return;
  try {
    const parsed = JSON.parse(match[1]);
    Object.assign(slideNotes, parsed);
  } catch {}
}

// ─── STARTUP ─────────────────────────────────────────────────────────────────

// ─── STARTUP ─────────────────────────────────────────────────────────────────

(async function init() {
  const DEFAULT_FOLDER = 'C:\\ClaudeProjects\\Business\\Collateral\\SalesDecks';
  try { await openFolder(DEFAULT_FOLDER); } catch {}
})();
