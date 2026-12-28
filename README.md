# ZENBYTE AI — Intelligent Visual Compiler & Coding Workspace

A minimal, modern coding workspace built with React, TypeScript, Tailwind CSS, Vite, and Monaco Editor.

## Milestone 1 Features

- **Minimal Interface**: Maximum editor space with **no permanent left-side settings panel**, neutral zinc surfaces, one subtle indigo accent, and light/dark themes.
- **Four Primary Navigation Actions**: `File`, `Run`, `Visualize`, and `AI Assistant`.
- **Intelligent New File Modal**: Automatic language detection across 18 extensions (`.py`, `.java`, `.c`, `.cpp`, `.js`, `.ts`, `.jsx`, `.tsx`, `.html`, `.css`, `.sql`, `.json`, `.txt`, `.md`, `.csv`, `.yaml`, `.yml`, `.ipynb`), optional starter templates, duplicate-filename protection, Java public class naming rules, and a `?` **File Extension Guide**.
- **Safe File Insertion & Drag-and-Drop**: Multi-file upload, live preview, type/size validation (2 MB cap, binary rejection), and duplicate conflict resolution (`Rename`, `Replace`, `Skip`).
- **Monaco Code Editor**: Multi-tab bar, unsaved-change indicators, restore closed tabs (`Ctrl+Shift+T`), font-size controls, cursor tracking, keyboard shortcuts (`Ctrl+N`, `Ctrl+S`, `Ctrl+K`, `F5`), fullscreen mode, and resizable output panel.
- **Honest Execution & Preview**:
  - **JavaScript (`.js`)**: Isolated browser Web Worker with a 3-second timeout (no DOM or filesystem access).
  - **HTML (`.html`)**: Sandboxed `iframe` (`allow-scripts` only).
  - **JSON (`.json`) & `.ipynb`**: Local syntax validation.
  - **CSV (`.csv`) & Markdown (`.md`)**: Read-only preview.
  - **Python, Java, C, C++, SQL, TypeScript, React, YAML**: Edit & syntax highlighting only in Milestone 1 (isolated server-side execution is planned for a later milestone).
- **ZENBYTE Flow (Visualize)**: Modular step-by-step tracer for basic JavaScript statements (variables, arrays with `push`/`pop`, `for`/`while`/`if`, and `console.log`), with Play/Pause/Step/Reset/Timeline/Speed controls and active line highlighting.
- **AI Assistant Context Panel**: Captures active file, language, selection, latest error, and explanation mode (`Beginner`, `Intermediate`, `Advanced`, `Simple English`, `Hinglish`). Live LLM backend integration is scheduled for a future milestone so API keys never reach the browser.
- **Command Palette (`Ctrl+K`)**: Keyboard-accessible commands and quick file switching.
- **Local Auto-Save**: Persists files, open tabs, recent files, closed tabs, theme, and font size in `localStorage`.

## Scripts

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```

## Security Note

Arbitrary user code is never sent to or executed on a backend server. In-browser JavaScript runs inside a disposable Web Worker with timeout termination, and HTML previews run inside an iframe with `sandbox="allow-scripts"`.
