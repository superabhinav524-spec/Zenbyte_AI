import React from 'react';
import { X, Plus, RotateCcw } from 'lucide-react';
import { WorkspaceFile } from '../types/workspace';

interface TabBarProps {
  openFiles: WorkspaceFile[];
  activeTabId: string | null;
  hasClosedTabs: boolean;
  onSelectTab: (fileId: string) => void;
  onCloseTab: (fileId: string) => void;
  onNewFile: () => void;
  onRestoreClosedTab: () => void;
}

const getExtDotColor = (ext: string): string => {
  switch (ext) {
    case '.py': return 'bg-amber-400';
    case '.java': return 'bg-orange-400';
    case '.js':
    case '.jsx': return 'bg-yellow-400';
    case '.ts':
    case '.tsx': return 'bg-sky-400';
    case '.html': return 'bg-rose-400';
    case '.css': return 'bg-indigo-400';
    case '.c':
    case '.cpp': return 'bg-blue-400';
    case '.sql': return 'bg-emerald-400';
    case '.json':
    case '.ipynb': return 'bg-teal-400';
    case '.md':
    case '.txt': return 'bg-zinc-400';
    default: return 'bg-zinc-500';
  }
};

export const TabBar: React.FC<TabBarProps> = ({
  openFiles,
  activeTabId,
  hasClosedTabs,
  onSelectTab,
  onCloseTab,
  onNewFile,
  onRestoreClosedTab,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Open files"
      className="h-9 shrink-0 flex items-center bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto select-none"
    >
      <div className="flex items-center h-full min-w-0">
        {openFiles.map((file) => {
          const isActive = file.id === activeTabId;
          const isDirty = file.content !== file.savedContent;

          return (
            <div
              key={file.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() => onSelectTab(file.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTab(file.id);
                }
              }}
              className={`group h-full inline-flex items-center gap-2 px-3 border-r border-zinc-200 dark:border-zinc-800 text-xs font-mono cursor-pointer shrink-0 transition ${
                isActive
                  ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border-b-2 border-b-accent-500'
                  : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getExtDotColor(file.extension)}`} />
              <span className="max-w-[160px] truncate">{file.name}</span>
              {isDirty ? (
                <span
                  title="Unsaved changes"
                  className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0 group-hover:hidden"
                />
              ) : null}
              <button
                type="button"
                aria-label={`Close ${file.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(file.id);
                }}
                className={`p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition ${
                  isDirty ? 'hidden group-hover:inline-flex' : 'opacity-60 group-hover:opacity-100'
                }`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-0.5 px-1.5 h-full shrink-0">
        <button
          type="button"
          onClick={onNewFile}
          title="New File (Ctrl+N)"
          aria-label="New file"
          className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        {hasClosedTabs && (
          <button
            type="button"
            onClick={onRestoreClosedTab}
            title="Restore recently closed tab (Ctrl+Shift+T)"
            aria-label="Restore recently closed tab"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
