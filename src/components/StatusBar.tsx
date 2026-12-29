import React from 'react';
import { Minus, Plus, Sun, Moon, Command } from 'lucide-react';
import { CursorPosition, ThemeMode, WorkspaceFile } from '../types/workspace';
import { detectLanguageByFilename } from '../utils/languages';

interface StatusBarProps {
  activeFile: WorkspaceFile | null;
  cursor: CursorPosition;
  fontSize: number;
  theme: ThemeMode;
  savedAtLabel: string;
  onFontSizeChange: (delta: number) => void;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  activeFile,
  cursor,
  fontSize,
  theme,
  savedAtLabel,
  onFontSizeChange,
  onToggleTheme,
  onOpenCommandPalette,
}) => {
  const langSpec = activeFile ? detectLanguageByFilename(activeFile.name) : null;
  const isDirty = activeFile ? activeFile.content !== activeFile.savedContent : false;

  return (
    <footer className="h-7 shrink-0 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 select-none">
      <div className="flex items-center gap-3 min-w-0">
        <span className="truncate font-medium text-zinc-700 dark:text-zinc-300">
          {langSpec ? langSpec.label : 'Ready'}
        </span>
        {langSpec && (
          <span
            className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
              langSpec.executionSupport === 'sandbox' || langSpec.executionSupport === 'remote'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : langSpec.executionSupport === 'preview' || langSpec.executionSupport === 'validate'
                ? 'bg-accent-500/10 text-accent-700 dark:text-accent-300'
                : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {langSpec.executionLabel}
          </span>
        )}
        <span className="hidden md:inline text-zinc-400 dark:text-zinc-500">
          {isDirty ? 'Unsaved changes' : savedAtLabel}
        </span>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {activeFile && (
          <span className="font-mono text-[10px] hidden sm:inline">
            Ln {cursor.line}, Col {cursor.column}
          </span>
        )}

        <div className="flex items-center gap-1" aria-label="Editor font size">
          <button
            type="button"
            onClick={() => onFontSizeChange(-1)}
            disabled={fontSize <= 11}
            title="Decrease font size"
            aria-label="Decrease font size"
            className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-35"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="font-mono text-[10px] w-7 text-center">{fontSize}px</span>
          <button
            type="button"
            onClick={() => onFontSizeChange(1)}
            disabled={fontSize >= 22}
            title="Increase font size"
            aria-label="Increase font size"
            className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-35"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          title="Command Palette (Ctrl+K)"
          aria-label="Open Command Palette"
          className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-[10px] font-mono"
        >
          <Command className="w-3 h-3" />K
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          aria-label="Toggle color theme"
          className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800"
        >
          {theme === 'dark' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
        </button>
      </div>
    </footer>
  );
};
