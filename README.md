# ZENBYTE AI — Intelligent Visual Compiler & Coding Workspace

A minimal, multi-language online IDE, visual execution tracer, and context-aware AI coding workspace built with React, TypeScript, Tailwind CSS, Vite, Monaco Editor, and Netlify Functions.

## Architecture & Tech Stack

- **Frontend:** React 18, TypeScript (strict), Tailwind CSS, `lucide-react`, local Monaco Editor (`public/monaco/vs`)
- **Serverless Backend (Netlify Functions):**
  - `/.netlify/functions/execute` ([execute.ts](netlify/functions/execute.ts)): Validates and forwards multi-file execution payloads + `stdin` to an isolated Piston sandbox (`PISTON_API_URL`, defaults to Piston v2).
  - `/.netlify/functions/ai` ([ai.ts](netlify/functions/ai.ts)): Server-side AI proxy using `GEMINI_API_KEY` or `OPENAI_API_KEY` so secrets never reach the browser.
- **Browser Sandboxes:**
  - Web Worker (3s timeout) for standalone JavaScript.
  - Multi-file Web Bundler ([webBundler.ts](src/utils/webBundler.ts)) inlining local CSS (including multiple stylesheets like `layout.css` + `theme.css`) and JS into a `sandbox="allow-scripts"` `iframe`.

## Implemented Features

- **Real Multi-File Execution & `stdin`:** Java (including multi-file OOP like `Main.java` + `Student.java`), Python, C, C++, JavaScript, and multi-file HTML/CSS/JS web projects.
- **Diagnostics & Monaco Error Markers:** Parses compiler/runtime errors (`file:line:column`), highlights lines in Monaco, and provides a **Problems** panel with `Go to line`, `Explain with AI`, and **AI Error Replay**.
- **General-Purpose AI & Voice Assistant:** Context-aware chat (`English`, `Simple English`, `Intermediate`, `Advanced`, `Hinglish`), visible context indicator with multi-file selection, static Big-O complexity analyzer, multi-file code proposals, `Apply / Replace / Undo / Run`, and English/Hindi speech input + output.
- **ZENBYTE Flow Visualizer:** Step-by-step trace events (`start`, `var_create`, `var_update`, `loop`, `condition`, `output`, `complete`) for JavaScript, TypeScript, Python, Java, C, and C++ — including basic `print("Hello")` programs.
- **Workspace & ZIP Management:** Clean startup template launcher (`Java`, `Java OOP`, `Python`, `C`, `C++`, `JavaScript`, `Web Project`), multi-tabs, drag-and-drop file import, conflict resolution, and zero-dependency `.zip` import/export.

## Environment Variables (Netlify / Server)

- `GEMINI_API_KEY` *(recommended)* or `OPENAI_API_KEY` — enables full server-side AI responses without exposing keys to the browser.
- `PISTON_API_URL` *(optional)* — custom Piston execution endpoint (defaults to `https://emkc.org/api/v2/piston/execute`).

## Scripts

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```
