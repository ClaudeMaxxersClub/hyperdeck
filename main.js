const { app, BrowserWindow, ipcMain, dialog, session, protocol } = require('electron');
const path = require('path');
const fs = require('fs');

// Load .env file if present
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    fs.readFileSync(envPath, 'utf-8').split('\n').forEach(line => {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    });
  }
} catch {}

// Register 'app://' as a privileged secure scheme so Web Speech API works
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { secure: true, standard: true, supportFetchAPI: true, corsEnabled: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1680,
    height: 1000,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#111827',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,        // allows iframe.contentDocument access for file:// URLs
    },
  });

  win.loadURL('app://renderer/index.html');
}

app.whenReady().then(() => {
  // Serve renderer files via app:// so it's a secure context (needed for Web Speech API)
  protocol.registerFileProtocol('app', (request, callback) => {
    let urlPath = request.url.slice('app://'.length);
    const q = urlPath.indexOf('?');
    if (q !== -1) urlPath = urlPath.slice(0, q);
    callback({ path: path.join(__dirname, urlPath) });
  });

  // Grant microphone permission for Web Speech API
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'microphone' || permission === 'media');
  });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Open a single HTML file
ipcMain.handle('open-file', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Open Deck File',
    properties: ['openFile'],
    filters: [{ name: 'HTML Decks', extensions: ['html', 'htm'] }],
  });
  return result.canceled ? null : result.filePaths[0];
});

// Open a folder to browse
ipcMain.handle('open-folder', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Decks Folder',
    properties: ['openDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

// Scan folder for HTML files (2 levels deep)
ipcMain.handle('list-files', async (_e, folderPath) => {
  const results = [];
  function scan(dir, depth) {
    if (depth > 2) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scan(full, depth + 1);
      } else if (entry.isFile() && /\.html?$/i.test(entry.name)) {
        const stat = fs.statSync(full);
        results.push({
          path: full,
          name: entry.name,
          folder: path.basename(dir),
          modified: stat.mtime.toISOString(),
          size: stat.size,
        });
      }
    }
  }
  scan(folderPath, 0);
  return results.sort((a, b) => b.modified.localeCompare(a.modified));
});

// Read a file
ipcMain.handle('read-file', async (_e, filePath) => {
  return fs.readFileSync(filePath, 'utf-8');
});

// Save file (overwrite)
ipcMain.handle('save-file', async (_e, filePath, content) => {
  fs.writeFileSync(filePath, content, 'utf-8');
  return { ok: true };
});

// Save file as dialog
ipcMain.handle('save-file-as', async (_e, defaultPath, content) => {
  const result = await dialog.showSaveDialog({
    defaultPath,
    filters: [{ name: 'HTML Files', extensions: ['html'] }],
  });
  if (result.canceled) return null;
  fs.writeFileSync(result.filePath, content, 'utf-8');
  return result.filePath;
});

// Open a media file (video, gif, or image)
ipcMain.handle('open-media-file', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Replace Media',
    properties: ['openFile'],
    filters: [{ name: 'Media', extensions: ['mp4','webm','gif','png','jpg','jpeg','svg','webp'] }],
  });
  return result.canceled ? null : result.filePaths[0];
});

// Copy a file to a destination (creates dest dir if missing)
ipcMain.handle('copy-file', async (_e, src, dest) => {
  try {
    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    fs.copyFileSync(src, dest);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Save a companion file alongside the deck (e.g. _editor_notes.md)
ipcMain.handle('save-companion-file', async (_e, deckPath, filename, content) => {
  try {
    const dir = path.dirname(deckPath);
    fs.writeFileSync(path.join(dir, filename), content, 'utf-8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Read a companion file alongside the deck — returns null if not found
ipcMain.handle('read-companion-file', async (_e, deckPath, filename) => {
  try {
    const filePath = path.join(path.dirname(deckPath), filename);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
});

// Transcribe audio via OpenAI Whisper — receives base64 webm blob from renderer
ipcMain.handle('transcribe-audio', async (_e, base64Audio) => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { ok: false, error: 'OPENAI_API_KEY not set' };
  try {
    const audioBuffer = Buffer.from(base64Audio, 'base64');
    const blob = new Blob([audioBuffer], { type: 'audio/webm' });
    const fd   = new FormData();
    fd.append('file', blob, 'audio.webm');
    fd.append('model', 'whisper-1');
    fd.append('language', 'en');
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: fd,
    });
    if (!res.ok) return { ok: false, error: await res.text() };
    const data = await res.json();
    return { ok: true, text: data.text };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Call Claude API for AI triage — reads ANTHROPIC_API_KEY from env
ipcMain.handle('call-claude', async (_e, messages, systemPrompt) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, error: 'ANTHROPIC_API_KEY not set in environment' };
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 2048,
        system: systemPrompt,
        messages,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, error: errText };
    }
    const data = await res.json();
    return { ok: true, text: data.content[0].text };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
