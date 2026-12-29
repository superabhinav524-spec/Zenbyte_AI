import type { DiagnosticItem, WorkspaceFile } from '../types/workspace.ts';

export interface WebBundleResult {
  html: string;
  linkedFiles: string[];
  diagnostics: DiagnosticItem[];
}

const normalizeRef = (ref: string): string => {
  return ref
    .trim()
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .split('?')[0]
    .split('#')[0];
};

const findWorkspaceFile = (files: WorkspaceFile[], ref: string): WorkspaceFile | undefined => {
  const clean = normalizeRef(ref);
  return (
    files.find((f) => f.path === clean || f.name === clean) ||
    files.find((f) => f.path.toLowerCase() === clean.toLowerCase() || f.name.toLowerCase() === clean.toLowerCase())
  );
};

/**
 * Bundles an HTML entry file with any referenced local CSS and JS files
 * from the workspace (including multiple CSS files like layout.css + theme.css).
 * Injects an isolated console bridge so logs and runtime errors appear in Output.
 */
export const bundleWebProject = (
  entryHtml: WorkspaceFile,
  workspaceFiles: WorkspaceFile[]
): WebBundleResult => {
  let html = entryHtml.content;
  const linkedFiles: string[] = [];
  const diagnostics: DiagnosticItem[] = [];

  // Inline <link rel="stylesheet" href="...">
  const linkRegex = /<link\b([^>]*?)\bhref=["']([^"']+)["']([^>]*)>/gi;
  html = html.replace(linkRegex, (fullMatch, before: string, href: string, after: string) => {
    const attrs = `${before} ${after}`.toLowerCase();
    if (!attrs.includes('stylesheet')) return fullMatch;
    if (/^(?:https?:|data:|\/\/)/i.test(href)) return fullMatch;

    const target = findWorkspaceFile(workspaceFiles, href);
    if (!target) {
      const lineNum = entryHtml.content.slice(0, entryHtml.content.indexOf(fullMatch)).split(/\r?\n/).length;
      diagnostics.push({
        id: `web-css-${href}-${Date.now()}`,
        fileName: entryHtml.name,
        line: lineNum,
        column: 1,
        severity: 'warning',
        category: 'Web Bundler',
        message: `Linked stylesheet "${href}" was not found in the workspace.`,
        raw: fullMatch,
      });
      return `<!-- Missing stylesheet: ${href} -->`;
    }

    linkedFiles.push(target.path);
    return `<style data-zenbyte-file="${target.path}">\n${target.content}\n</style>`;
  });

  // Inline <script src="..."></script>
  const scriptRegex = /<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi;
  html = html.replace(scriptRegex, (fullMatch, _before: string, src: string) => {
    if (/^(?:https?:|data:|\/\/)/i.test(src)) return fullMatch;

    const target = findWorkspaceFile(workspaceFiles, src);
    if (!target) {
      const lineNum = entryHtml.content.slice(0, entryHtml.content.indexOf(fullMatch)).split(/\r?\n/).length;
      diagnostics.push({
        id: `web-js-${src}-${Date.now()}`,
        fileName: entryHtml.name,
        line: lineNum,
        column: 1,
        severity: 'warning',
        category: 'Web Bundler',
        message: `Linked script "${src}" was not found in the workspace.`,
        raw: fullMatch,
      });
      return `<!-- Missing script: ${src} -->`;
    }

    linkedFiles.push(target.path);
    return `<script data-zenbyte-file="${target.path}">\n${target.content}\n</script>`;
  });

  // Inject safe console/error postMessage bridge into <head> or start of HTML
  const bridgeScript = `
<script>
(function () {
  function send(level, args) {
    try {
      var text = Array.prototype.slice.call(args).map(function (a) {
        if (typeof a === "string") return a;
        try { return JSON.stringify(a); } catch (e) { return String(a); }
      }).join(" ");
      window.parent.postMessage({ source: "zenbyte-preview", level: level, text: text }, "*");
    } catch (e) {}
  }
  var origLog = console.log;
  var origWarn = console.warn;
  var origErr = console.error;
  console.log = function () { send("log", arguments); origLog && origLog.apply(console, arguments); };
  console.warn = function () { send("warn", arguments); origWarn && origWarn.apply(console, arguments); };
  console.error = function () { send("error", arguments); origErr && origErr.apply(console, arguments); };
  window.addEventListener("error", function (ev) {
    send("error", [ev.message + (ev.lineno ? " (line " + ev.lineno + ")" : "")]);
  });
})();
</script>`;

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}${bridgeScript}`);
  } else {
    html = `${bridgeScript}\n${html}`;
  }

  return { html, linkedFiles, diagnostics };
};
