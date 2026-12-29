import React, { useEffect, useRef } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import { FilePlus2, Upload, FolderPlus } from 'lucide-react';
import { CursorPosition, DiagnosticItem, ThemeMode, WorkspaceFile } from '../types/workspace';
import { PROJECT_TEMPLATES } from '../data/starterFiles';

interface EditorPaneProps {
  file: WorkspaceFile | null;
  theme: ThemeMode;
  fontSize: number;
  wordWrap: 'off' | 'on';
  highlightLine: number | null;
  diagnostics: DiagnosticItem[];
  onChange: (value: string) => void;
  onCursorChange: (pos: CursorPosition) => void;
  onSelectionChange: (selectedText: string) => void;
  onNewFile: () => void;
  onImportFile: () => void;
  onLoadTemplate: (templateId: string) => void;
  jumpRequest: { fileId: string; line: number; column: number; nonce: number } | null;
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  file,
  theme,
  fontSize,
  wordWrap,
  highlightLine,
  diagnostics,
  onChange,
  onCursorChange,
  onSelectionChange,
  onNewFile,
  onImportFile,
  onLoadTemplate,
  jumpRequest,
}) => {
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const decorationsRef = useRef<string[]>([]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    editor.onDidChangeCursorPosition((e) => {
      onCursorChange({ line: e.position.lineNumber, column: e.position.column });
    });

    editor.onDidChangeCursorSelection(() => {
      const model = editor.getModel();
      const selection = editor.getSelection();
      if (model && selection && !selection.isEmpty()) {
        onSelectionChange(model.getValueInRange(selection));
      } else {
        onSelectionChange('');
      }
    });
  };

  // Highlight active visualization line
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    if (highlightLine && highlightLine > 0) {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, [
        {
          range: new monaco.Range(highlightLine, 1, highlightLine, 1),
          options: {
            isWholeLine: true,
            className: 'flow-active-line',
            glyphMarginClassName: 'flow-active-glyph',
          },
        },
      ]);
      editor.revealLineInCenterIfOutsideViewport(highlightLine);
    } else {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);
    }
  }, [highlightLine, file?.id]);

  // Set real Monaco error & warning markers for the active file
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco || !file) return;
    const model = editor.getModel();
    if (!model) return;

    const matching = diagnostics.filter(
      (d) =>
        d.fileName.toLowerCase() === file.name.toLowerCase() ||
        d.fileName.toLowerCase() === file.path.toLowerCase()
    );

    const markers: Monaco.editor.IMarkerData[] = matching.map((d) => {
      const lineNum = Math.max(1, Math.min(d.line, model.getLineCount()));
      const maxCol = model.getLineMaxColumn(lineNum);
      const startCol = Math.max(1, Math.min(d.column, maxCol));
      return {
        severity:
          d.severity === 'warning'
            ? monaco.MarkerSeverity.Warning
            : monaco.MarkerSeverity.Error,
        message: d.message,
        source: d.category,
        startLineNumber: lineNum,
        startColumn: startCol,
        endLineNumber: lineNum,
        endColumn: maxCol,
      };
    });

    monaco.editor.setModelMarkers(model, 'zenbyte-diagnostics', markers);
  }, [diagnostics, file?.id, file?.name, file?.path]);

  // Jump to diagnostic line when user clicks [Go to line]
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !jumpRequest || !file || jumpRequest.fileId !== file.id) return;
    editor.revealLineInCenter(jumpRequest.line);
    editor.setPosition({ lineNumber: jumpRequest.line, column: jumpRequest.column || 1 });
    editor.focus();
  }, [jumpRequest, file?.id]);

  if (!file) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white dark:bg-zinc-950 p-6 overflow-y-auto select-none">
        <div className="max-w-2xl w-full space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              ZENBYTE AI Workspace
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Choose a language starter below, create a blank file, or drop local files into the editor.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {PROJECT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onLoadTemplate(tpl.id)}
                className="text-left p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-accent-500/60 hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition space-y-1"
              >
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{tpl.label}</div>
                <div className="text-[10px] font-mono text-accent-600 dark:text-accent-400 truncate">
                  {tpl.badge}
                </div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                  {tpl.description}
                </p>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onNewFile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium bg-accent-600 hover:bg-accent-500 text-white transition"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New Blank File
            </button>
            <button
              type="button"
              onClick={onImportFile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Insert / Upload Files
            </button>
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 font-mono">
              <FolderPlus className="w-3.5 h-3.5" />
              Ctrl+K Commands
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 relative bg-white dark:bg-zinc-950">
      <Editor
        path={file.id}
        language={file.monacoLanguage}
        value={file.content}
        theme={theme === 'dark' ? 'vs-dark' : 'vs'}
        onChange={(value) => onChange(value ?? '')}
        onMount={handleMount}
        loading={
          <div className="h-full flex items-center justify-center text-xs text-zinc-500">
            Loading editor...
          </div>
        }
        options={{
          fontSize,
          fontFamily: '"JetBrains Mono", "Fira Code", ui-monospace, monospace',
          fontLigatures: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 2,
          wordWrap,
          lineNumbers: 'on',
          glyphMargin: true,
          folding: true,
          bracketPairColorization: { enabled: true },
          autoClosingBrackets: 'always',
          autoClosingQuotes: 'always',
          autoIndent: 'full',
          smoothScrolling: true,
          renderLineHighlight: 'line',
          padding: { top: 12, bottom: 12 },
          cursorSmoothCaretAnimation: 'on',
          accessibilitySupport: 'auto',
        }}
      />
    </div>
  );
};
