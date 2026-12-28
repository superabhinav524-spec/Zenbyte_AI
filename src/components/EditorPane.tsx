import React, { useEffect, useRef } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import { FilePlus2, Upload } from 'lucide-react';
import { CursorPosition, ThemeMode, WorkspaceFile } from '../types/workspace';

interface EditorPaneProps {
  file: WorkspaceFile | null;
  theme: ThemeMode;
  fontSize: number;
  highlightLine: number | null;
  onChange: (value: string) => void;
  onCursorChange: (pos: CursorPosition) => void;
  onSelectionChange: (selectedText: string) => void;
  onNewFile: () => void;
  onImportFile: () => void;
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  file,
  theme,
  fontSize,
  highlightLine,
  onChange,
  onCursorChange,
  onSelectionChange,
  onNewFile,
  onImportFile,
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

  if (!file) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white dark:bg-zinc-950 p-6 select-none">
        <div className="max-w-sm w-full text-center space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              No file open
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Create a new file, insert local files from disk, or drop supported files directly into this workspace.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onNewFile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium bg-accent-600 hover:bg-accent-500 text-white transition"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New File
            </button>
            <button
              type="button"
              onClick={onImportFile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Insert File
            </button>
          </div>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
            Ctrl+N New &middot; Ctrl+K Commands &middot; F5 Run
          </p>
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
          wordWrap: 'off',
          lineNumbers: 'on',
          glyphMargin: true,
          folding: true,
          bracketPairColorization: { enabled: true },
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
