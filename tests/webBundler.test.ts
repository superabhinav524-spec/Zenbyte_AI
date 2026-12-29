import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bundleWebProject } from '../src/utils/webBundler.ts';
import type { WorkspaceFile } from '../src/types/workspace.ts';

const mk = (name: string, content: string): WorkspaceFile => ({
  id: name,
  name,
  path: name,
  content,
  savedContent: content,
  languageId: name.endsWith('.css') ? 'css' : name.endsWith('.js') ? 'javascript' : 'html',
  monacoLanguage: 'html',
  extension: '.' + name.split('.').pop()!,
  updatedAt: 0,
  origin: 'starter',
});

describe('multi-file web bundler', () => {
  it('inlines multiple CSS stylesheets (layout.css + theme.css) and script.js', () => {
    const html = mk(
      'index.html',
      `<!DOCTYPE html><html><head><link rel="stylesheet" href="layout.css"><link rel="stylesheet" href="theme.css"></head><body><script src="script.js"></script></body></html>`
    );
    const layout = mk('layout.css', '.card { padding: 24px; }');
    const theme = mk('theme.css', '.card { background-color: #ffffff; }');
    const js = mk('script.js', 'console.log("loaded");');

    const res = bundleWebProject(html, [html, layout, theme, js]);
    assert.deepEqual(res.linkedFiles, ['layout.css', 'theme.css', 'script.js']);
    assert.match(res.html, /\.card \{ padding: 24px; \}/);
    assert.match(res.html, /\.card \{ background-color: #ffffff; \}/);
    assert.match(res.html, /console\.log\("loaded"\);/);
    assert.equal(res.diagnostics.length, 0);
  });

  it('reports missing linked stylesheets as diagnostics', () => {
    const html = mk('index.html', '<link rel="stylesheet" href="missing.css">');
    const res = bundleWebProject(html, [html]);
    assert.equal(res.diagnostics.length, 1);
    assert.equal(res.diagnostics[0].severity, 'warning');
    assert.match(res.diagnostics[0].message, /missing\.css/);
  });
});
