/**
 * Deck Editor — E2E diagnostic test
 * Runs against the real Electron app to diagnose iframe communication.
 */
const { test, expect } = require('@playwright/test');
const { _electron: electron } = require('@playwright/test');
const path = require('path');

const APP_DIR   = path.join('C:', 'ClaudeProjects', 'Products', 'DeckEditor');
const DECK_PATH = path.join('C:', 'ClaudeProjects', 'Business', 'Collateral', 'SalesDecks', 'veolia-deck', 'index.html');

let app, page;

test.beforeAll(async () => {
  app  = await electron.launch({ args: ['.'], cwd: APP_DIR });
  page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(500); // let file list populate
});

test.afterAll(async () => {
  await app.close().catch(() => {});
});

// ─── 1. App starts and shows file list ────────────────────────────────────────

test('file list shows decks', async () => {
  const items = await page.$$('.file-item');
  console.log(`  file list items: ${items.length}`);
  expect(items.length).toBeGreaterThan(0);
});

// ─── 2. Load the Veolia deck ──────────────────────────────────────────────────

test('counter starts at — / — before load', async () => {
  const counter = await page.textContent('#slide-counter');
  console.log(`  counter before load: "${counter}"`);
  expect(counter).toBe('— / —');
});

test('clicking veolia deck hides the overlay', async () => {
  // Click the veolia deck item
  await page.click(`.file-item[data-path*="veolia"]`);
  await page.waitForTimeout(300);

  const overlayVisible = await page.evaluate(() => {
    const el = document.getElementById('no-file-overlay');
    return el && el.style.display !== 'none';
  });
  console.log(`  overlay visible after click: ${overlayVisible}`);
  expect(overlayVisible).toBe(false);
});

// ─── 3. Diagnose iframe state ─────────────────────────────────────────────────

test('iframe has srcdoc set', async () => {
  await page.waitForTimeout(500);
  const state = await page.evaluate(() => {
    const f = document.getElementById('deck-frame');
    return {
      hasSrcdoc:     !!f.srcdoc,
      srcdocLength:  f.srcdoc ? f.srcdoc.length : 0,
    };
  });
  console.log(`  srcdoc set: ${state.hasSrcdoc}, length: ${state.srcdocLength}`);
  expect(state.hasSrcdoc).toBe(true);
  expect(state.srcdocLength).toBeGreaterThan(1000);
});

test('contentDocument is accessible and finds slides', async () => {
  const result = await page.evaluate(() => {
    const f = document.getElementById('deck-frame');
    try {
      const doc = f.contentDocument;
      if (!doc) return { accessible: false, reason: 'null' };
      return {
        accessible:    true,
        readyState:    doc.readyState,
        slideCount:    doc.querySelectorAll('.slide').length,
        editorInstalled: !!(doc.defaultView && doc.defaultView.__deckEditorInstalled),
      };
    } catch(e) {
      return { accessible: false, reason: e.message };
    }
  });
  console.log(`  contentDocument:`, JSON.stringify(result));
  expect(result.accessible).toBe(true);
  expect(result.slideCount).toBeGreaterThan(0);
});

test('postMessage from iframe reaches parent', async () => {
  // Set up a listener on the parent, then have the iframe send a test message
  const received = await page.evaluate(() => {
    return new Promise(resolve => {
      const listener = (e) => {
        if (e.data && e.data.__diagTest) {
          window.removeEventListener('message', listener);
          resolve(true);
        }
      };
      window.addEventListener('message', listener);
      setTimeout(() => { window.removeEventListener('message', listener); resolve(false); }, 2000);

      // Inject test message send into the iframe
      const f = document.getElementById('deck-frame');
      try {
        // Use srcdoc frame's contentWindow.eval to trigger a postMessage
        f.contentWindow.eval('window.parent.postMessage({__diagTest:true},"*")');
      } catch(e) {
        resolve('eval-blocked:' + e.message);
      }
    });
  });
  console.log(`  postMessage from iframe→parent: ${received}`);
  // Not asserting pass/fail — logging for diagnosis
});

// ─── 4. Counter and slide list after load ────────────────────────────────────

test('counter shows slide number after load', async () => {
  await page.waitForTimeout(500);  // let load handler and DOM fallback fire
  const counter = await page.textContent('#slide-counter');
  console.log(`  counter after load: "${counter}"`);
  expect(counter).not.toBe('— / —');
});

test('slide list is populated', async () => {
  const thumbCount = await page.$$eval('.slide-thumb', els => els.length);
  console.log(`  slide thumbnails: ${thumbCount}`);
  expect(thumbCount).toBeGreaterThan(0);
});

// ─── 5. Navigation ────────────────────────────────────────────────────────────

test('next button navigates to slide 2', async () => {
  const before = await page.textContent('#slide-counter');
  await page.click('#btn-next');
  await page.waitForTimeout(200);
  const after = await page.textContent('#slide-counter');
  console.log(`  counter: "${before}" → "${after}"`);
  expect(after).not.toBe(before);
  expect(after).toContain('2 /');
});

test('prev button navigates back to slide 1', async () => {
  await page.click('#btn-prev');
  await page.waitForTimeout(200);
  const counter = await page.textContent('#slide-counter');
  console.log(`  counter after prev: "${counter}"`);
  expect(counter).toContain('1 /');
});

test('clicking slide 5 in sidebar navigates there', async () => {
  const thumbs = await page.$$('.slide-thumb');
  if (thumbs.length >= 5) {
    await thumbs[4].click();
    await page.waitForTimeout(200);
    const counter = await page.textContent('#slide-counter');
    console.log(`  counter after sidebar click: "${counter}"`);
    expect(counter).toContain('5 /');
  } else {
    console.log('  skipped — fewer than 5 slides');
  }
});

// ─── 6. Editor CSS injected directly into iframe ─────────────────────────────

test('editor CSS injected into iframe head', async () => {
  await page.waitForTimeout(500);
  const result = await page.evaluate(() => {
    const f = document.getElementById('deck-frame');
    try {
      const style = f.contentDocument.getElementById('__deck-editor-css');
      return { found: !!style, hasHide: style ? style.textContent.includes('display:none') : false };
    } catch(e) { return { found: false, err: e.message }; }
  });
  console.log(`  editor CSS injected: ${JSON.stringify(result)}`);
  expect(result.found).toBe(true);
  expect(result.hasHide).toBe(true);
});

// ─── 7. Iframe slides actually visually switch ───────────────────────────────

test('__deck-active moves to correct slide when navigating', async () => {
  // Navigate to slide 2 (we're at 5, so go back to 1 first via sidebar)
  const thumbs = await page.$$('.slide-thumb');
  await thumbs[0].click();          // sidebar click → slide 1
  await page.waitForTimeout(200);

  const slide1Active = await page.evaluate(() => {
    const f = document.getElementById('deck-frame');
    try {
      const active = f.contentDocument.querySelector('.__deck-active');
      return active ? (active.dataset.t || `index:${Array.from(f.contentDocument.querySelectorAll('.slide')).indexOf(active)}`) : 'none';
    } catch(e) { return 'error:' + e.message; }
  });

  await page.click('#btn-next');    // → slide 2
  await page.waitForTimeout(200);

  const slide2Active = await page.evaluate(() => {
    const f = document.getElementById('deck-frame');
    try {
      const active = f.contentDocument.querySelector('.__deck-active');
      return active ? (active.dataset.t || `index:${Array.from(f.contentDocument.querySelectorAll('.slide')).indexOf(active)}`) : 'none';
    } catch(e) { return 'error:' + e.message; }
  });

  console.log(`  __deck-active: "${slide1Active}" → "${slide2Active}"`);
  expect(slide1Active).not.toBe('none');
  expect(slide2Active).not.toBe('none');
  expect(slide1Active).not.toBe(slide2Active);
});
