# Deck Editor

Local HTML editor for Invigilo pitch decks, sales decks, and proposals. Edit text, numbers, colors, and font styles directly — no Claude prompting needed.

## Start

```
npm install
npm start
```

Requires Node.js. On first run, npm downloads Electron (~150 MB).

## How to open a deck

**Option A — Open File:** Click "Open File" and pick any `.html` deck.

**Option B — Browse Folder:** Click "Open Folder" to load a folder. Automatically opens `Business/Collateral/SalesDecks/` on startup.

## Editing

1. Open a deck file.
2. Toggle **Edit Mode** (top toolbar) to enable in-place text editing.
3. **Click any text** — it becomes editable and the right panel shows its properties.
4. Type to change text, numbers, or bullet content.
5. Use the **Properties panel** to adjust font size, color, background, weight, and alignment.
6. Press **Ctrl+S** (or click Save) to overwrite the file. **Ctrl+Shift+S** for Save As.

## Find & Replace

Use the **Find & Replace** panel (bottom right) to swap text across the entire file — useful for updating client names, dates, or metrics without opening Edit Mode.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| `←` / `→` | Previous / next slide |
| `Ctrl+S` | Save |
| `Ctrl+Shift+S` | Save As |

## Notes

- The editor renders decks at 1600×900 and scales them to fit your window. Fonts and layout are pixel-accurate.
- Images, GIFs, and videos load correctly because the file is opened via `file://` URL with relative paths preserved.
- Edit Mode only affects text nodes. Layouts, animations, and images are not changed.
- **Save** strips the editor's injected CSS and attributes before writing — the saved file is identical to the original structure with only your text/style edits.
- Find & Replace operates on the raw HTML file. Use it for bulk text swaps (e.g., replacing a client name everywhere).
