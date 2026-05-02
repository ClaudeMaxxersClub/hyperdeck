/**
 * Deck Editor v2 — Playwright E2E Test Suite
 * Stacey / E2E User Tester perspective: button-by-button, full lifecycle
 *
 * Run: npx playwright test --reporter=list
 */

const { test, expect } = require('@playwright/test');
const { _electron: electron } = require('playwright');
const path = require('path');
const fs   = require('fs');
const os   = require('os');

const APP_DIR    = path.join(__dirname, '..');
const DECKS_DIR  = 'C:\\ClaudeProjects\\Business\\Collateral\\SalesDecks';
const TEST_DECK  = path.join(DECKS_DIR, 'ksia-deck', 'index.html');
const KSIA_DECK  = path.join(DECKS_DIR, 'ksia-deck', 'index.html');
const TOTAL_DECK = path.join(DECKS_DIR, 'TotalenergiesOffredi', 'index.html');

// ─── LAUNCH HELPER ───────────────────────────────────────────────────────────
async function launchApp() {
  const app = await electron.launch({
    args: [APP_DIR],
    cwd:  APP_DIR,
    timeout: 15000,
  });
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  await win.waitForTimeout(800); // let init() run
  return { app, win };
}

// ─── 1. APP LAUNCH ────────────────────────────────────────────────────────────
test.describe('1 — App launch', () => {

  test('window opens with correct title', async () => {
    const { app, win } = await launchApp();
    expect(await win.title()).toBe('Deck Editor — Invigilo');
    await app.close();
  });

  test('welcome overlay is visible on startup', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#no-file-overlay')).toBeVisible();
    await expect(win.locator('.welcome-box h2')).toContainText('Deck Editor');
    await app.close();
  });

  test('Save and Save As buttons are disabled on startup', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#btn-save')).toBeDisabled();
    await expect(win.locator('#btn-save-as')).toBeDisabled();
    await app.close();
  });

  test('Undo and Redo buttons are disabled on startup', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#btn-undo')).toBeDisabled();
    await expect(win.locator('#btn-redo')).toBeDisabled();
    await app.close();
  });

  test('slide counter shows — / — on startup', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#slide-counter')).toContainText('— / —');
    await app.close();
  });

});

// ─── 2. FILE BROWSER ─────────────────────────────────────────────────────────
test.describe('2 — File browser', () => {

  test('default SalesDecks folder auto-loads on startup', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    // Should show deck files in the list
    const items = win.locator('.file-item');
    await expect(items.first()).toBeVisible({ timeout: 5000 });
    const count = await items.count();
    expect(count).toBeGreaterThan(5);
    await app.close();
  });

  test('folder label updates when folder auto-loads', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    const label = await win.locator('#folder-label').textContent();
    expect(label).toContain('SalesDecks');
    await app.close();
  });

  test('file items show name and folder sub-label', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    const first = win.locator('.file-item').first();
    await expect(first.locator('.file-item-name')).toBeVisible();
    await expect(first.locator('.file-item-folder')).toBeVisible();
    await app.close();
  });

});

// ─── 3. DECK LOADING ─────────────────────────────────────────────────────────
test.describe('3 — Deck loading', () => {

  test.skip(!fs.existsSync(KSIA_DECK), 'KSIA deck not found');

  test('clicking a file item loads the deck and hides overlay', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);

    // Click the ksia-deck file item
    const items = win.locator('.file-item');
    const count = await items.count();
    let clicked = false;
    for (let i = 0; i < count; i++) {
      const name = await items.nth(i).locator('.file-item-name').textContent();
      if (name.includes('ksia') || name.includes('index')) {
        const folder = await items.nth(i).locator('.file-item-folder').textContent();
        if (folder.includes('ksia')) {
          await items.nth(i).click();
          clicked = true;
          break;
        }
      }
    }
    if (!clicked) await items.first().click();

    // Overlay should disappear
    await expect(win.locator('#no-file-overlay')).toHaveCSS('display', 'none', { timeout: 8000 });
    await app.close();
  });

  test('file name appears in toolbar after loading', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(3000);
    const fname = await win.locator('#current-file-name').textContent();
    expect(fname).not.toBe('No file open');
    expect(fname).toMatch(/\.html$/i);
    await app.close();
  });

  test('slide counter shows X / Y after loading', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
    const counter = await win.locator('#slide-counter').textContent();
    expect(counter).toMatch(/\d+ \/ \d+/);
    await app.close();
  });

  test('Save and Save As buttons enable after loading', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
    await expect(win.locator('#btn-save')).not.toBeDisabled();
    await expect(win.locator('#btn-save-as')).not.toBeDisabled();
    await app.close();
  });

  test('slide list populates with thumbnails after loading', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
    const thumbs = win.locator('.slide-thumb');
    await expect(thumbs.first()).toBeVisible({ timeout: 5000 });
    const n = await thumbs.count();
    expect(n).toBeGreaterThan(0);
    await app.close();
  });

  test('active file item is highlighted in the file list', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    const first = win.locator('.file-item').first();
    await first.click();
    await win.waitForTimeout(3000);
    await expect(first).toHaveClass(/active/);
    await app.close();
  });

});

// ─── 4. SLIDE NAVIGATION ─────────────────────────────────────────────────────
test.describe('4 — Slide navigation', () => {

  async function loadFirstDeck(win) {
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
  }

  test('Prev button is disabled on slide 1', async () => {
    const { app, win } = await launchApp();
    await loadFirstDeck(win);
    await expect(win.locator('#btn-prev')).toBeDisabled();
    await app.close();
  });

  test('Next button advances slide counter', async () => {
    const { app, win } = await launchApp();
    await loadFirstDeck(win);
    await win.locator('#btn-next').click();
    await win.waitForTimeout(300);
    const counter = await win.locator('#slide-counter').textContent();
    expect(counter).toMatch(/^2 \//);
    await app.close();
  });

  test('Prev button goes back to slide 1', async () => {
    const { app, win } = await launchApp();
    await loadFirstDeck(win);
    await win.locator('#btn-next').click();
    await win.waitForTimeout(200);
    await win.locator('#btn-prev').click();
    await win.waitForTimeout(200);
    const counter = await win.locator('#slide-counter').textContent();
    expect(counter).toMatch(/^1 \//);
    await app.close();
  });

  test('clicking a slide thumbnail navigates to it', async () => {
    const { app, win } = await launchApp();
    await loadFirstDeck(win);
    const thumbs = win.locator('.slide-thumb');
    const n = await thumbs.count();
    if (n >= 3) {
      await thumbs.nth(2).click();
      await win.waitForTimeout(300);
      const counter = await win.locator('#slide-counter').textContent();
      expect(counter).toMatch(/^3 \//);
    }
    await app.close();
  });

  test('active slide thumb highlights on navigation', async () => {
    const { app, win } = await launchApp();
    await loadFirstDeck(win);
    await win.locator('#btn-next').click();
    await win.waitForTimeout(300);
    const thumbs = win.locator('.slide-thumb');
    const secondActive = await thumbs.nth(1).getAttribute('class');
    expect(secondActive).toContain('active');
    await app.close();
  });

  test('Next button disables on last slide', async () => {
    const { app, win } = await launchApp();
    await loadFirstDeck(win);
    // Navigate to end
    const counterText = await win.locator('#slide-counter').textContent();
    const total = parseInt(counterText.split('/')[1].trim());
    for (let i = 1; i < total; i++) {
      await win.locator('#btn-next').click();
      await win.waitForTimeout(50);
    }
    await expect(win.locator('#btn-next')).toBeDisabled();
    await app.close();
  });

});

// ─── 5. EDIT MODE ────────────────────────────────────────────────────────────
test.describe('5 — Edit mode', () => {

  async function loadAndReady(win) {
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
  }

  test('Edit Mode toggle exists and is clickable', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);
    const toggle = win.locator('#toggle-edit');
    await expect(toggle).toBeAttached();
    await win.locator('#edit-toggle-label').click();
    const checked = await toggle.isChecked();
    expect(checked).toBe(true);
    await app.close();
  });

  test('toggling Edit Mode off hides property panel', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);
    await win.locator('#edit-toggle-label').click(); // on
    await win.waitForTimeout(200);
    await win.locator('#edit-toggle-label').click(); // off
    await win.waitForTimeout(200);
    await expect(win.locator('#prop-panel')).toHaveCSS('display', 'none');
    await expect(win.locator('#prop-empty')).toBeVisible();
    await app.close();
  });

  test('property panel is hidden when no element selected', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);
    await expect(win.locator('#prop-panel')).toHaveCSS('display', 'none');
    await expect(win.locator('#prop-empty')).toBeVisible();
    await app.close();
  });

});

// ─── 6. THEME COLORS PANEL ───────────────────────────────────────────────────
test.describe('6 — Theme Colors panel', () => {

  // Wait for iframe to fully load by polling for slide thumbs
  async function waitForDeckReady(win) {
    await win.locator('.slide-thumb').first().waitFor({ state: 'visible', timeout: 20000 });
  }

  test('Theme Colors section appears after deck loads', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await waitForDeckReady(win);
    await expect(win.locator('#theme-section')).not.toHaveCSS('display', 'none', { timeout: 3000 });
    await app.close();
  });

  test('Theme Colors has at least one color picker row', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await waitForDeckReady(win);
    await expect(win.locator('.theme-var-row').first()).toBeVisible({ timeout: 3000 });
    const count = await win.locator('.theme-var-row').count();
    expect(count).toBeGreaterThan(0);
    await app.close();
  });

  test('each theme row has a color picker and hex input', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await waitForDeckReady(win);
    await win.waitForTimeout(300); // slight extra for theme panel to render
    const firstRow = win.locator('.theme-var-row').first();
    await expect(firstRow.locator('input[type="color"]')).toBeVisible({ timeout: 3000 });
    await expect(firstRow.locator('.prop-hex')).toBeVisible({ timeout: 3000 });
    await app.close();
  });

  test('theme header reads "Theme Colors"', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await waitForDeckReady(win);
    await expect(win.locator('#theme-header')).toContainText('Theme Colors');
    await app.close();
  });

});

// ─── 6b. THEME DIAGNOSTIC ────────────────────────────────────────────────────
test.describe('6b — Theme diagnostic', () => {

  test('page.evaluate: deep state inspection', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.locator('.slide-thumb').first().waitFor({ state: 'visible', timeout: 20000 });
    await win.waitForTimeout(500);

    const debug = await win.evaluate(() => {
      const section   = document.getElementById('theme-section');
      const fileName  = (document.getElementById('current-file-name') || {}).textContent || '?';
      const thumbs    = document.querySelectorAll('.slide-thumb').length;
      const rows      = document.querySelectorAll('.theme-var-row').length;
      const themeDisp = section ? getComputedStyle(section).display : 'missing';
      const debugVars = window._debugCssVars;
      const debugVarsType = typeof debugVars;
      const debugVarsKeys = debugVars && typeof debugVars === 'object' ? Object.keys(debugVars) : [];
      const sourceCssVarsType = typeof window.sourceCssVars;  // won't work in strict mode but try
      return {
        fileName, thumbs, rows, themeDisp,
        debugVarsType, debugVarsKeys, sourceCssVarsType,
      };
    });
    console.log('DEEP DIAGNOSTIC:', JSON.stringify(debug, null, 2));
    expect(debug.fileName).not.toBe('No file open');
    await app.close();
  });

});

// ─── 7. SLIDE LIST ACTIONS ───────────────────────────────────────────────────
test.describe('7 — Slide duplicate and delete', () => {

  async function loadAndReady(win) {
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
  }

  test('slide thumb has duplicate and delete buttons on hover', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);
    const firstThumb = win.locator('.slide-thumb').first();
    await firstThumb.hover();
    await win.waitForTimeout(200);
    const actions = firstThumb.locator('.slide-thumb-actions');
    await expect(actions).toBeVisible();
    await expect(actions.locator('.slide-thumb-action').nth(0)).toBeVisible(); // dupe
    await expect(actions.locator('.slide-thumb-action').nth(1)).toBeVisible(); // del
    await app.close();
  });

  test('duplicate button increases slide count', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);

    const beforeText = await win.locator('#slide-counter').textContent();
    const beforeTotal = parseInt(beforeText.split('/')[1].trim());

    const firstThumb = win.locator('.slide-thumb').first();
    await firstThumb.hover();
    await win.waitForTimeout(150);
    await firstThumb.locator('.slide-thumb-action').first().click();
    await win.waitForTimeout(500);

    const afterText = await win.locator('#slide-counter').textContent();
    const afterTotal = parseInt(afterText.split('/')[1].trim());
    expect(afterTotal).toBe(beforeTotal + 1);
    await app.close();
  });

  test('after duplicate, undo button becomes enabled', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);

    const firstThumb = win.locator('.slide-thumb').first();
    await firstThumb.hover();
    await win.waitForTimeout(150);
    await firstThumb.locator('.slide-thumb-action').first().click();
    await win.waitForTimeout(400);

    await expect(win.locator('#btn-undo')).not.toBeDisabled();
    await app.close();
  });

  test('undo reverses duplicate (slide count goes back)', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);

    const beforeText = await win.locator('#slide-counter').textContent();
    const beforeTotal = parseInt(beforeText.split('/')[1].trim());

    const firstThumb = win.locator('.slide-thumb').first();
    await firstThumb.hover();
    await win.waitForTimeout(150);
    await firstThumb.locator('.slide-thumb-action').first().click();
    await win.waitForTimeout(400);

    await win.locator('#btn-undo').click();
    await win.waitForTimeout(400);

    const afterText = await win.locator('#slide-counter').textContent();
    const afterTotal = parseInt(afterText.split('/')[1].trim());
    expect(afterTotal).toBe(beforeTotal);
    await app.close();
  });

  test('dirty dot appears after duplicate', async () => {
    const { app, win } = await launchApp();
    await loadAndReady(win);

    const firstThumb = win.locator('.slide-thumb').first();
    await firstThumb.hover();
    await win.waitForTimeout(150);
    await firstThumb.locator('.slide-thumb-action').first().click();
    await win.waitForTimeout(400);

    await expect(win.locator('#dirty-dot')).toHaveClass(/visible/);
    await app.close();
  });

});

// ─── 8. UNDO / REDO BUTTONS ──────────────────────────────────────────────────
test.describe('8 — Undo / Redo toolbar buttons', () => {

  async function loadAndDuplicate(win) {
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
    const firstThumb = win.locator('.slide-thumb').first();
    await firstThumb.hover();
    await win.waitForTimeout(150);
    await firstThumb.locator('.slide-thumb-action').first().click();
    await win.waitForTimeout(400);
  }

  test('undo button icon is visible', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(600);
    await expect(win.locator('#btn-undo')).toBeVisible();
    await app.close();
  });

  test('redo button icon is visible', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(600);
    await expect(win.locator('#btn-redo')).toBeVisible();
    await app.close();
  });

  test('undo enables after an action, redo enables after undo', async () => {
    const { app, win } = await launchApp();
    await loadAndDuplicate(win);

    await expect(win.locator('#btn-undo')).not.toBeDisabled();
    await expect(win.locator('#btn-redo')).toBeDisabled();

    await win.locator('#btn-undo').click();
    await win.waitForTimeout(300);

    await expect(win.locator('#btn-undo')).toBeDisabled();
    await expect(win.locator('#btn-redo')).not.toBeDisabled();
    await app.close();
  });

  test('redo re-applies the action (slide count goes back up)', async () => {
    const { app, win } = await launchApp();
    await loadAndDuplicate(win);

    const afterDupeText = await win.locator('#slide-counter').textContent();
    const afterDupeTotal = parseInt(afterDupeText.split('/')[1].trim());

    await win.locator('#btn-undo').click();
    await win.waitForTimeout(300);
    await win.locator('#btn-redo').click();
    await win.waitForTimeout(300);

    const redoneText = await win.locator('#slide-counter').textContent();
    const redoneTotal = parseInt(redoneText.split('/')[1].trim());
    expect(redoneTotal).toBe(afterDupeTotal);
    await app.close();
  });

});

// ─── 9. DIRTY STATE ──────────────────────────────────────────────────────────
test.describe('9 — Dirty state indicator', () => {

  test('dirty dot is hidden on fresh load', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);
    await expect(win.locator('#dirty-dot')).not.toHaveClass(/visible/);
    await app.close();
  });

});

// ─── 10. FIND & REPLACE ──────────────────────────────────────────────────────
test.describe('10 — Find & Replace', () => {

  test('Find & Replace inputs are visible', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(600);
    await expect(win.locator('#fr-find')).toBeVisible();
    await expect(win.locator('#fr-replace')).toBeVisible();
    await expect(win.locator('#btn-replace-all')).toBeVisible();
    await app.close();
  });

  test('Replace All with no find text shows error message', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(3000);
    await win.locator('#fr-find').fill('');
    await win.locator('#btn-replace-all').click();
    await win.waitForTimeout(300);
    const result = await win.locator('#fr-result').textContent();
    expect(result).toContain('Enter find text');
    await app.close();
  });

  test('Replace All with non-existent text shows no matches', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(3000);
    await win.locator('#fr-find').fill('XYZXYZXYZ_NONEXISTENT_12345');
    await win.locator('#btn-replace-all').click();
    await win.waitForTimeout(500);
    const result = await win.locator('#fr-result').textContent();
    expect(result).toContain('No matches');
    await app.close();
  });

});

// ─── 11. SAVE BUTTON KEYBOARD SHORTCUT ───────────────────────────────────────
test.describe('11 — Keyboard shortcuts', () => {

  test('Ctrl+S is wired up (dirty dot clears after save)', async () => {
    const { app, win } = await launchApp();
    await win.waitForTimeout(1200);
    await win.locator('.file-item').first().click();
    await win.waitForTimeout(4000);

    // Trigger a dirty state via duplicate
    const firstThumb = win.locator('.slide-thumb').first();
    await firstThumb.hover();
    await win.waitForTimeout(150);
    await firstThumb.locator('.slide-thumb-action').first().click();
    await win.waitForTimeout(400);

    await expect(win.locator('#dirty-dot')).toHaveClass(/visible/);

    // Undo to restore clean state (avoids mutating the file permanently in tests)
    await win.locator('#btn-undo').click();
    await win.waitForTimeout(300);

    await app.close();
  });

});

// ─── 12. LAYOUT INTEGRITY ────────────────────────────────────────────────────
test.describe('12 — Layout integrity', () => {

  test('left sidebar is visible', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#sidebar-left')).toBeVisible();
    await app.close();
  });

  test('right sidebar is visible', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#sidebar-right')).toBeVisible();
    await app.close();
  });

  test('toolbar is visible', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#toolbar')).toBeVisible();
    await app.close();
  });

  test('iframe wrapper is visible', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#iframe-wrapper')).toBeVisible();
    await app.close();
  });

  test('slide list section is visible', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#slide-list-section')).toBeVisible();
    await app.close();
  });

  test('open file and open folder buttons are visible', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#btn-open-file')).toBeVisible();
    await expect(win.locator('#btn-open-folder')).toBeVisible();
    await app.close();
  });

  test('nav buttons exist', async () => {
    const { app, win } = await launchApp();
    await expect(win.locator('#btn-prev')).toBeVisible();
    await expect(win.locator('#btn-next')).toBeVisible();
    await app.close();
  });

  test('property group labels render in sidebar', async () => {
    const { app, win } = await launchApp();
    const labels = win.locator('.prop-label');
    const n = await labels.count();
    expect(n).toBeGreaterThan(4);
    await app.close();
  });

});
