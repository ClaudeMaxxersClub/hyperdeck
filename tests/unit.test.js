/**
 * DeckEditor v2 — Unit Tests (Node.js, no browser)
 * Run: node tests/unit.test.js
 */

'use strict';

// ─── Minimal test harness ─────────────────────────────────────────────────────
let passed = 0, failed = 0, total = 0;

function test(name, fn) {
  total++;
  try {
    fn();
    console.log(`  ✓  ${name}`);
    passed++;
  } catch (e) {
    console.log(`  ✘  ${name}`);
    console.log(`       ${e.message}`);
    failed++;
  }
}

function describe(label, fn) {
  console.log(`\n${label}`);
  fn();
}

function expect(val) {
  return {
    toBe:             (x) => { if (val !== x) throw new Error(`expected ${JSON.stringify(val)} to be ${JSON.stringify(x)}`); },
    toEqual:          (x) => { if (JSON.stringify(val) !== JSON.stringify(x)) throw new Error(`expected ${JSON.stringify(val)} to equal ${JSON.stringify(x)}`); },
    toBeGreaterThan:  (x) => { if (!(val > x)) throw new Error(`expected ${val} > ${x}`); },
    toBeTruthy:       ()  => { if (!val) throw new Error(`expected ${JSON.stringify(val)} to be truthy`); },
    toBeFalsy:        ()  => { if (val) throw new Error(`expected ${JSON.stringify(val)} to be falsy`); },
    toContain:        (x) => { if (!String(val).includes(x)) throw new Error(`expected "${val}" to contain "${x}"`); },
    not: {
      toContain:      (x) => { if (String(val).includes(x)) throw new Error(`expected "${val}" not to contain "${x}"`); },
      toBe:           (x) => { if (val === x) throw new Error(`expected not ${JSON.stringify(x)}`); },
    },
  };
}

// ─── Functions extracted from app.js for unit testing ─────────────────────────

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

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractCssVarsFromSource(html) {
  const result  = {};
  const hexRe   = /^#[0-9a-fA-F]{3,8}$/;
  const rootRe  = /:root\s*\{([^}]+)\}/g;
  const varRe   = /--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/g;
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

function stripEditorInjection(html) {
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
  return html;
}

// ─── TEST SUITES ──────────────────────────────────────────────────────────────

describe('1 — normalizeHex', () => {
  test('6-digit hex with # passes through lowercase', () => {
    expect(normalizeHex('#0077C8')).toBe('#0077c8');
  });
  test('6-digit hex without # adds #', () => {
    expect(normalizeHex('0077C8')).toBe('#0077c8');
  });
  test('lowercase hex unchanged', () => {
    expect(normalizeHex('#0077c8')).toBe('#0077c8');
  });
  test('invalid 3-digit hex returns null', () => {
    expect(normalizeHex('#abc')).toBe(null);
  });
  test('invalid string returns null', () => {
    expect(normalizeHex('red')).toBe(null);
  });
  test('empty string returns null', () => {
    expect(normalizeHex('')).toBe(null);
  });
  test('rgb() string returns null', () => {
    expect(normalizeHex('rgb(0,0,0)')).toBe(null);
  });
});

describe('2 — cssColorToHex', () => {
  test('3-digit hex expands correctly', () => {
    expect(cssColorToHex('#abc')).toBe('#aabbcc');
  });
  test('rgb() converts correctly', () => {
    expect(cssColorToHex('rgb(0, 119, 200)')).toBe('#0077c8');
  });
  test('rgb() with spaces converts', () => {
    expect(cssColorToHex('rgb(255, 87, 34)')).toBe('#ff5722');
  });
  test('null input returns null', () => {
    expect(cssColorToHex(null)).toBe(null);
  });
  test('6-digit hex not handled (returns null — normalizeHex handles it)', () => {
    expect(cssColorToHex('#0077c8')).toBe(null);
  });
  test('rgba() returns null (only solid colors shown in picker)', () => {
    expect(cssColorToHex('rgba(0,0,0,0.5)')).toBe(null);
  });
});

describe('3 — escapeRegex', () => {
  test('escapes dot', () => {
    expect(escapeRegex('.')).toBe('\\.');
  });
  test('escapes star', () => {
    expect(escapeRegex('*')).toBe('\\*');
  });
  test('escapes braces', () => {
    expect(escapeRegex('{}')).toBe('\\{\\}');
  });
  test('plain string unchanged', () => {
    expect(escapeRegex('hello')).toBe('hello');
  });
  test('parens escaped', () => {
    expect(escapeRegex('(a)')).toBe('\\(a\\)');
  });
  test('backslash escaped', () => {
    expect(escapeRegex('\\')).toBe('\\\\');
  });
  test('escaped pattern usable in RegExp', () => {
    const re = new RegExp(escapeRegex('1+1=2'));
    expect(re.test('1+1=2')).toBeTruthy();
    expect(re.test('1+1x2')).toBeFalsy();
  });
});

describe('4 — escHtml', () => {
  test('escapes &', () => {
    expect(escHtml('a & b')).toBe('a &amp; b');
  });
  test('escapes <', () => {
    expect(escHtml('<script>')).toBe('&lt;script&gt;');
  });
  test('escapes "', () => {
    expect(escHtml('"quoted"')).toBe('&quot;quoted&quot;');
  });
  test('plain text unchanged', () => {
    expect(escHtml('hello world')).toBe('hello world');
  });
  test('all together', () => {
    expect(escHtml('<a href="x&y">')).toBe('&lt;a href=&quot;x&amp;y&quot;&gt;');
  });
});

describe('5 — extractCssVarsFromSource', () => {
  const ksia = `
  <style>
  :root{
    --client:#1B3E8A;--client-lt:#EAF0FB;
    --accent:#0077C8;--accent-lt:#E8F4FD;
    --bg:#F5F6FA;
    --ink:#1A2240;
    --teal:#00A898;
    --red:#E04545;
  }
  </style>`;

  const total = `
  <style>
  :root{
    --bg:#F5F6FA;--bg-white:#FFFFFF;
    --navy:#2D3A5C;
    --accent:#0077C8;
    --teal:#00A898;
    --red:#E04545;--fire:#D94E1F;
    --border:rgba(30,42,69,0.08);
  }
  </style>`;

  const noRoot = `<style>body { color: red; }</style>`;

  const minified = `<style>:root{--client:#E9232B;--bg:#111}</style>`;

  test('extracts --client from KSIA-style HTML', () => {
    const v = extractCssVarsFromSource(ksia);
    expect(v['--client']).toBe('#1B3E8A');
  });
  test('extracts --accent from KSIA HTML', () => {
    const v = extractCssVarsFromSource(ksia);
    expect(v['--accent']).toBe('#0077C8');
  });
  test('extracts --teal from KSIA HTML', () => {
    const v = extractCssVarsFromSource(ksia);
    expect(v['--teal']).toBe('#00A898');
  });
  test('extracts --bg from KSIA HTML', () => {
    const v = extractCssVarsFromSource(ksia);
    expect(v['--bg']).toBe('#F5F6FA');
  });
  test('does NOT extract rgba() vars (border)', () => {
    const v = extractCssVarsFromSource(total);
    expect(Object.keys(v)).not.toContain('--border');
  });
  test('extracts --navy from TotalEnergies-style HTML', () => {
    const v = extractCssVarsFromSource(total);
    expect(v['--navy']).toBe('#2D3A5C');
  });
  test('returns empty object when no :root block', () => {
    const v = extractCssVarsFromSource(noRoot);
    expect(Object.keys(v).length).toBe(0);
  });
  test('handles minified single-line :root', () => {
    const v = extractCssVarsFromSource(minified);
    expect(v['--client']).toBe('#E9232B');
  });
  test('3-digit hex in minified', () => {
    const v = extractCssVarsFromSource(minified);
    expect(v['--bg']).toBe('#111');
  });
  test('returns multiple vars from single deck', () => {
    const v = extractCssVarsFromSource(ksia);
    expect(Object.keys(v).length).toBeGreaterThan(4);
  });
});

describe('6 — extractCssVarsFromSource (real deck samples)', () => {
  const scanteak = `<style>
:root{
  --bg:#F5F6FA;--bg-white:#FFFFFF;--bg-soft:#EEF0F6;
  --navy:#2D3A5C;--navy-deep:#1A2240;
  --text:#1E2A45;--text-sec:#5A6580;--text-light:#8892A8;
  --accent:#0077C8;--accent-lt:#E8F4FD;
  --teal:#00A898;--teal-lt:#E6F7F5;
  --red:#E04545;--red-lt:#FDE8E8;
  --amber:#E8920D;--amber-lt:#FEF3E2;
  --green:#1EAF5C;--green-lt:#E6F7ED;
  --client:#7B4E2B;--client-lt:#FAF0E8;
  --border:rgba(30,42,69,0.08);
}
</style>`;

  test('scanteak: --client is #7B4E2B', () => {
    const v = extractCssVarsFromSource(scanteak);
    expect(v['--client']).toBe('#7B4E2B');
  });
  test('scanteak: --accent is #0077C8', () => {
    const v = extractCssVarsFromSource(scanteak);
    expect(v['--accent']).toBe('#0077C8');
  });
  test('scanteak: --teal is #00A898', () => {
    const v = extractCssVarsFromSource(scanteak);
    expect(v['--teal']).toBe('#00A898');
  });
  test('scanteak: rgba border NOT extracted', () => {
    const v = extractCssVarsFromSource(scanteak);
    expect(v['--border']).toBe(undefined);
  });
  test('scanteak: 9+ color vars extracted', () => {
    const v = extractCssVarsFromSource(scanteak);
    expect(Object.keys(v).length).toBeGreaterThan(8);
  });
});

describe('7 — stripEditorInjection', () => {
  const editorCss = '<style id="__deck-editor-css">body{color:red}</style>';
  const editorScript = '<script data-deck-editor="1">window.__x=1;</script>';
  const deckId = '<div data-deck-id="de123">text</div>';
  const mediaBtn = '<button class="__deck-replace-btn" data-x="y">⟳ Replace</button>';
  const activeClass = '<div class="slide __deck-active">content</div>';
  const selectedClass = '<div class="text __deck-selected">hi</div>';
  const hoverClass = '<div class="el __deck-hover">x</div>';
  const mediaHost = '<div class="wrap __deck-media-host"><img/></div>';
  const contentEditable = '<p contenteditable="true">text</p>';
  const contentEditableFalse = '<p contenteditable="false">text</p>';

  test('removes editor CSS style block', () => {
    expect(stripEditorInjection(editorCss)).not.toContain('__deck-editor-css');
  });
  test('removes editor script block', () => {
    expect(stripEditorInjection(editorScript)).not.toContain('data-deck-editor');
  });
  test('removes data-deck-id attributes', () => {
    expect(stripEditorInjection(deckId)).not.toContain('data-deck-id');
  });
  test('removes __deck-replace-btn button', () => {
    expect(stripEditorInjection(mediaBtn)).not.toContain('__deck-replace-btn');
  });
  test('removes __deck-active class', () => {
    const result = stripEditorInjection(activeClass);
    expect(result).not.toContain('__deck-active');
    expect(result).toContain('class="slide"');
  });
  test('removes __deck-selected class', () => {
    const result = stripEditorInjection(selectedClass);
    expect(result).not.toContain('__deck-selected');
    expect(result).toContain('class="text"');
  });
  test('removes __deck-hover class', () => {
    const result = stripEditorInjection(hoverClass);
    expect(result).not.toContain('__deck-hover');
  });
  test('removes __deck-media-host class', () => {
    const result = stripEditorInjection(mediaHost);
    expect(result).not.toContain('__deck-media-host');
  });
  test('removes contenteditable="true"', () => {
    expect(stripEditorInjection(contentEditable)).not.toContain('contenteditable');
  });
  test('removes contenteditable="false"', () => {
    expect(stripEditorInjection(contentEditableFalse)).not.toContain('contenteditable');
  });
  test('original slide content preserved after strip', () => {
    const html = `<div class="slide __deck-active" data-deck-id="de5">Hello</div>`;
    const result = stripEditorInjection(html);
    expect(result).toContain('Hello');
    expect(result).toContain('class="slide"');
    expect(result).not.toContain('data-deck-id');
  });
  test('does not strip unrelated script tags', () => {
    const html = `<script src="deck.js"></script>`;
    expect(stripEditorInjection(html)).toContain('src="deck.js"');
  });
  test('does not strip unrelated style tags', () => {
    const html = `<style id="deck-theme">body{}</style>`;
    expect(stripEditorInjection(html)).toContain('id="deck-theme"');
  });
  test('removes data-deck-media-done attribute', () => {
    const html = `<img data-deck-media-done="1" src="x.gif"/>`;
    expect(stripEditorInjection(html)).not.toContain('data-deck-media-done');
  });
  test('removes data-deck-undo-snap attribute', () => {
    const html = `<p data-deck-undo-snap="&lt;b&gt;old&lt;/b&gt;">new</p>`;
    expect(stripEditorInjection(html)).not.toContain('data-deck-undo-snap');
  });
  test('full round-trip: all markers removed', () => {
    const dirty = [
      '<html style="--client: #E92;">',
      editorCss,
      editorScript,
      deckId,
      mediaBtn,
      activeClass,
      selectedClass,
      contentEditable,
    ].join('\n');
    const clean = stripEditorInjection(dirty);
    const badTokens = [
      '__deck-editor-css', 'data-deck-editor', 'data-deck-id',
      '__deck-replace-btn', '__deck-active', '__deck-selected',
      'contenteditable',
    ];
    for (const tok of badTokens) {
      expect(clean).not.toContain(tok);
    }
  });
});

describe('8 — getMediaDestDir logic', () => {
  // Extracted pure logic (mirrors app.js getMediaDestDir)
  function getMediaDestDir(deckFilePath, currentSrc, type) {
    const deckDir = deckFilePath.replace(/[/\\][^/\\]+$/, '');
    if (!deckDir) return null;
    if (type === 'image' && currentSrc) {
      const s = currentSrc.replace(/\\/g, '/');
      if (s.includes('logos/') || s.startsWith('logos/')) return deckDir + '\\logos';
      if (s.includes('branding/') || s.startsWith('branding/')) return deckDir + '\\branding';
    }
    return deckDir + '\\Deck';
  }

  const deckPath = 'C:\\Decks\\ksia-deck\\index.html';

  test('video → Deck subfolder', () => {
    expect(getMediaDestDir(deckPath, 'Deck/x.mp4', 'video')).toBe('C:\\Decks\\ksia-deck\\Deck');
  });
  test('gif → Deck subfolder', () => {
    expect(getMediaDestDir(deckPath, 'Deck/x.gif', 'gif')).toBe('C:\\Decks\\ksia-deck\\Deck');
  });
  test('logo image → logos subfolder', () => {
    expect(getMediaDestDir(deckPath, 'logos/aramco.png', 'image')).toBe('C:\\Decks\\ksia-deck\\logos');
  });
  test('branding image → branding subfolder', () => {
    expect(getMediaDestDir(deckPath, 'branding/logo.png', 'image')).toBe('C:\\Decks\\ksia-deck\\branding');
  });
  test('unknown image → Deck subfolder fallback', () => {
    expect(getMediaDestDir(deckPath, 'images/hero.jpg', 'image')).toBe('C:\\Decks\\ksia-deck\\Deck');
  });
});

describe('9 — slide reorder logic (index math)', () => {
  // Simulate the DOM reorder logic
  function simulateReorder(slides, from, to) {
    const arr = [...slides];
    const moving = arr.splice(from, 1)[0];
    arr.splice(to, 0, moving);
    return arr;
  }

  const s = ['A', 'B', 'C', 'D', 'E'];

  test('move 0→2: A ends up at index 2', () => {
    expect(simulateReorder(s, 0, 2)).toEqual(['B', 'C', 'A', 'D', 'E']);
  });
  test('move 4→0: E ends up at start', () => {
    expect(simulateReorder(s, 4, 0)).toEqual(['E', 'A', 'B', 'C', 'D']);
  });
  test('move 0→4: A ends up at end', () => {
    expect(simulateReorder(s, 0, 4)).toEqual(['B', 'C', 'D', 'E', 'A']);
  });
  test('move 2→2: no-op', () => {
    expect(simulateReorder(s, 2, 2)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });
  test('length preserved after reorder', () => {
    expect(simulateReorder(s, 1, 3).length).toBe(5);
  });
  test('reorder then reverse-reorder returns original', () => {
    const after = simulateReorder(s, 1, 3);
    const reverted = simulateReorder(after, 3, 1);
    expect(reverted).toEqual(s);
  });
});

describe('10 — undo stack behaviour (pure logic)', () => {
  function makeStack() {
    const undoStack = [];
    const redoStack = [];
    const MAX = 50;

    function pushUndo(change) {
      undoStack.push(change);
      if (undoStack.length > MAX) undoStack.shift();
      redoStack.length = 0;
    }

    function undo() {
      const c = undoStack.pop();
      if (c) { c.undo(); redoStack.push(c); }
    }

    function redo() {
      const c = redoStack.pop();
      if (c) { c.redo(); undoStack.push(c); }
    }

    return { undoStack, redoStack, pushUndo, undo, redo };
  }

  test('after push, undoStack length = 1', () => {
    const s = makeStack();
    s.pushUndo({ undo: () => {}, redo: () => {} });
    expect(s.undoStack.length).toBe(1);
  });

  test('after push + undo: undoStack empty, redoStack has 1', () => {
    const s = makeStack();
    let val = 1;
    s.pushUndo({ undo: () => { val = 0; }, redo: () => { val = 1; } });
    s.undo();
    expect(val).toBe(0);
    expect(s.undoStack.length).toBe(0);
    expect(s.redoStack.length).toBe(1);
  });

  test('redo after undo restores value', () => {
    const s = makeStack();
    let val = 1;
    s.pushUndo({ undo: () => { val = 0; }, redo: () => { val = 1; } });
    s.undo();
    s.redo();
    expect(val).toBe(1);
    expect(s.undoStack.length).toBe(1);
    expect(s.redoStack.length).toBe(0);
  });

  test('new push clears redoStack', () => {
    const s = makeStack();
    s.pushUndo({ undo: () => {}, redo: () => {} });
    s.undo();
    expect(s.redoStack.length).toBe(1);
    s.pushUndo({ undo: () => {}, redo: () => {} }); // new action
    expect(s.redoStack.length).toBe(0);
  });

  test('stack caps at MAX_UNDO (50)', () => {
    const s = makeStack();
    for (let i = 0; i < 55; i++) {
      s.pushUndo({ undo: () => {}, redo: () => {} });
    }
    expect(s.undoStack.length).toBe(50);
  });

  test('3 pushes + 3 undos in order', () => {
    const s = makeStack();
    const log = [];
    s.pushUndo({ undo: () => log.push('undo1'), redo: () => {} });
    s.pushUndo({ undo: () => log.push('undo2'), redo: () => {} });
    s.pushUndo({ undo: () => log.push('undo3'), redo: () => {} });
    s.undo(); s.undo(); s.undo();
    expect(log).toEqual(['undo3', 'undo2', 'undo1']);
  });
});

describe('11 — stripEditorInjection (saved file integrity)', () => {
  // Simulate save cycle: inject markers then strip — verify deck content survives
  const originalSlide = `
<div class="slide" id="s1">
  <h1>Welcome to Invigilo</h1>
  <p>Real-time safety monitoring for high-risk industries.</p>
  <img src="logos/aramco.png" alt="Aramco"/>
  <video><source src="Deck/person-c1.mp4" type="video/mp4"></video>
</div>`;

  const injected = originalSlide
    .replace('class="slide"', 'class="slide __deck-active"')
    .replace('<h1>', '<h1 data-deck-id="de0" contenteditable="true">')
    .replace('<p>', '<p data-deck-id="de1" contenteditable="false">') +
    '\n<button class="__deck-replace-btn">⟳ Replace</button>';

  test('h1 text content survives strip', () => {
    expect(stripEditorInjection(injected)).toContain('Welcome to Invigilo');
  });
  test('p text survives strip', () => {
    expect(stripEditorInjection(injected)).toContain('Real-time safety monitoring');
  });
  test('img src survives strip', () => {
    expect(stripEditorInjection(injected)).toContain('src="logos/aramco.png"');
  });
  test('video source survives strip', () => {
    expect(stripEditorInjection(injected)).toContain('src="Deck/person-c1.mp4"');
  });
  test('slide id preserved', () => {
    expect(stripEditorInjection(injected)).toContain('id="s1"');
  });
});

// ─── SUMMARY ──────────────────────────────────────────────────────────────────

console.log(`\n${'─'.repeat(60)}`);
console.log(`  ${passed}/${total} passed${failed > 0 ? `  (${failed} failed)` : ''}`);
if (failed > 0) process.exit(1);
