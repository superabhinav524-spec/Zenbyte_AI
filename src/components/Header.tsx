import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Play,
  GitBranch,
  Sparkles,
  FilePlus2,
  Upload,
  FolderOpen,
  Save,
  Copy,
  Edit3,
  Trash2,
  Download,
  Package,
  RotateCcw,
  Sun,
  Moon,
  Clock,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Command,
} from 'lucide-react';
import { ClosedTabEntry, RightDrawerMode, ThemeMode, WorkspaceFile } from '../types/workspace';

interface HeaderProps {
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  recentFiles: WorkspaceFile[];
  closedTabs: ClosedTabEntry[];
  theme: ThemeMode;
  isRunning: boolean;
  isFullscreen: boolean;
  rightDrawer: RightDrawerMode;
  onNewFile: () => void;
  onOpenImportModal: () => void;
  onSelectFile: (fileId: string) => void;
  onRenameActive: () => void;
  onDuplicateActive: () => void;
  onDeleteActive: () => void;
  onSaveActive: () => void;
  onSaveAll: () => void;
  onDownloadActive: () => void;
  onExportWorkspace: () => void;
  onExportZip: () => void;
  onImportZip: () => void;
  onShowTemplates: () => void;
  onRestoreClosedTab: (fileId?: string) => void;
  onToggleTheme: () => void;
  onToggleFullscreen: () => void;
  onOpenCommandPalette: () => void;
  onRun: () => void;
  onToggleRightDrawer: (mode: RightDrawerMode) => void;
}

export const Header: React.FC<HeaderProps> = ({
  files,
  activeFile,
  recentFiles,
  closedTabs,
  theme,
  isRunning,
  isFullscreen,
  rightDrawer,
  onNewFile,
  onOpenImportModal,
  onSelectFile,
  onRenameActive,
  onDuplicateActive,
  onDeleteActive,
  onSaveActive,
  onSaveAll,
  onDownloadActive,
  onExportWorkspace,
  onExportZip,
  onImportZip,
  onShowTemplates,
  onRestoreClosedTab,
  onToggleTheme,
  onToggleFullscreen,
  onOpenCommandPalette,
  onRun,
  onToggleRightDrawer,
}) => {
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [showFilesSub, setShowFilesSub] = useState<'none' | 'all' | 'recent'>('none');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
        setShowFilesSub('none');
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFileMenuOpen(false);
        setShowFilesSub('none');
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const closeAnd = (fn: () => void) => {
    setFileMenuOpen(false);
    setShowFilesSub('none');
    fn();
  };

  const menuItemClass =
    'w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 disabled:opacity-40 disabled:pointer-events-none transition text-left';

  const kbdClass =
    'text-[10px] font-mono text-zinc-400 dark:text-zinc-500 shrink-0';

  return (
    <header className="h-12 shrink-0 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 sm:px-4 flex items-center justify-between gap-3 select-none z-40">
      {/* Brand mark */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-900 border border-zinc-800 dark:border-zinc-700/80 shadow-sm flex items-center justify-center shrink-0 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-accent-500/20 via-transparent to-accent-600/10 pointer-events-none" />
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="relative"
          >
            <path
              d="M12 2.5L20.2 7.25V16.75L12 21.5L3.8 16.75V7.25L12 2.5Z"
              stroke="#6366f1"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M8 8.5H16L8 15.5H16"
              stroke="#f4f4f5"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="8.5" r="1.2" fill="#818cf8" />
            <circle cx="8" cy="15.5" r="1.2" fill="#818cf8" />
          </svg>
        </div>
        <div className="flex flex-col leading-none min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              ZENBYTE <span className="text-accent-600 dark:text-accent-400">AI</span>
            </span>
            <span className="hidden sm:inline-block text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent-500/10 text-accent-600 dark:text-accent-300 border border-accent-500/20">
              Studio
            </span>
          </div>
          <span className="hidden md:inline text-[10px] text-zinc-500 dark:text-zinc-500 tracking-wide mt-0.5">
            Intelligent Visual Compiler
          </span>
        </div>
      </div>

      {/* ONLY FOUR PRIMARY NAVIGATION ACTIONS: File, Run, Visualize, AI Assistant */}
      <nav aria-label="Primary workspace actions" className="flex items-center gap-1 sm:gap-1.5">
        {/* 1. File */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              setFileMenuOpen((v) => !v);
              setShowFilesSub('none');
            }}
            aria-expanded={fileMenuOpen}
            aria-haspopup="menu"
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition ${
              fileMenuOpen
                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>File</span>
          </button>

          {fileMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 sm:left-auto sm:right-auto mt-1.5 w-64 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl shadow-black/10 dark:shadow-black/50 p-1.5 z-50 animate-fade-in"
            >
              <button type="button" role="menuitem" onClick={() => closeAnd(onNewFile)} className={menuItemClass}>
                <span className="flex items-center gap-2">
                  <FilePlus2 className="w-3.5 h-3.5 text-zinc-400" />
                  New File...
                </span>
                <span className={kbdClass}>Ctrl+N</span>
              </button>

              <button type="button" role="menuitem" onClick={() => closeAnd(onOpenImportModal)} className={menuItemClass}>
                <span className="flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5 text-zinc-400" />
                  Insert / Upload Files...
                </span>
                <span className={kbdClass}>Drop</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => setShowFilesSub((s) => (s === 'all' ? 'none' : 'all'))}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5 text-zinc-400" />
                  Open Workspace File ({files.length})
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {showFilesSub === 'all' && (
                <div className="my-1 ml-2 pl-2 border-l border-zinc-200 dark:border-zinc-800 max-h-40 overflow-y-auto space-y-0.5">
                  {files.length === 0 ? (
                    <div className="px-2 py-1 text-[11px] text-zinc-500">No files in workspace.</div>
                  ) : (
                    files.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => closeAnd(() => onSelectFile(f.id))}
                        className={`w-full text-left px-2 py-1 rounded text-[11px] font-mono truncate transition ${
                          activeFile?.id === f.id
                            ? 'bg-accent-500/15 text-accent-600 dark:text-accent-300'
                            : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {f.name}
                      </button>
                    ))
                  )}
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                disabled={recentFiles.length === 0}
                onClick={() => setShowFilesSub((s) => (s === 'recent' ? 'none' : 'recent'))}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-zinc-400" />
                  Recent Files
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {showFilesSub === 'recent' && recentFiles.length > 0 && (
                <div className="my-1 ml-2 pl-2 border-l border-zinc-200 dark:border-zinc-800 max-h-36 overflow-y-auto space-y-0.5">
                  {recentFiles.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => closeAnd(() => onSelectFile(f.id))}
                      className="w-full text-left px-2 py-1 rounded text-[11px] font-mono text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 truncate"
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                disabled={closedTabs.length === 0}
                onClick={() => closeAnd(() => onRestoreClosedTab())}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
                  Restore Closed Tab
                </span>
                <span className={kbdClass}>Ctrl+Shift+T</span>
              </button>

              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />

              <button
                type="button"
                role="menuitem"
                disabled={!activeFile}
                onClick={() => closeAnd(onSaveActive)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Save className="w-3.5 h-3.5 text-zinc-400" />
                  Save
                </span>
                <span className={kbdClass}>Ctrl+S</span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={files.length === 0}
                onClick={() => closeAnd(onSaveAll)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Save className="w-3.5 h-3.5 text-zinc-400" />
                  Save All
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={!activeFile}
                onClick={() => closeAnd(onRenameActive)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Edit3 className="w-3.5 h-3.5 text-zinc-400" />
                  Rename File...
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={!activeFile}
                onClick={() => closeAnd(onDuplicateActive)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                  Duplicate File
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={!activeFile}
                onClick={() => closeAnd(onDeleteActive)}
                className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-40 disabled:pointer-events-none transition text-left"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete File...
                </span>
              </button>

              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />

              <button
                type="button"
                role="menuitem"
                disabled={!activeFile}
                onClick={() => closeAnd(onDownloadActive)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-zinc-400" />
                  Download Active File
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => closeAnd(onShowTemplates)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5 text-zinc-400" />
                  Starter Templates...
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => closeAnd(onImportZip)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5 text-zinc-400" />
                  Import Project (.zip)...
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={files.length === 0}
                onClick={() => closeAnd(onExportZip)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-zinc-400" />
                  Export Project (.zip)
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={files.length === 0}
                onClick={() => closeAnd(onExportWorkspace)}
                className={menuItemClass}
              >
                <span className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-zinc-400" />
                  Export Workspace (.json)
                </span>
              </button>

              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />

              <button type="button" role="menuitem" onClick={() => closeAnd(onOpenCommandPalette)} className={menuItemClass}>
                <span className="flex items-center gap-2">
                  <Command className="w-3.5 h-3.5 text-zinc-400" />
                  Command Palette
                </span>
                <span className={kbdClass}>Ctrl+K</span>
              </button>

              <button type="button" role="menuitem" onClick={() => closeAnd(onToggleFullscreen)} className={menuItemClass}>
                <span className="flex items-center gap-2">
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-zinc-400" /> : <Maximize2 className="w-3.5 h-3.5 text-zinc-400" />}
                  {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Editor'}
                </span>
              </button>

              <button type="button" role="menuitem" onClick={() => closeAnd(onToggleTheme)} className={menuItemClass}>
                <span className="flex items-center gap-2">
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-zinc-400" /> : <Moon className="w-3.5 h-3.5 text-zinc-400" />}
                  Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 2. Run */}
        <button
          type="button"
          onClick={onRun}
          disabled={!activeFile || isRunning}
          title="Run active file (F5)"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-accent-600 hover:bg-accent-500 text-white disabled:opacity-45 disabled:cursor-not-allowed transition"
        >
          {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <span>{isRunning ? 'Running' : 'Run'}</span>
        </button>

        {/* 3. Visualize */}
        <button
          type="button"
          onClick={() => onToggleRightDrawer(rightDrawer === 'visualize' ? 'none' : 'visualize')}
          aria-pressed={rightDrawer === 'visualize'}
          title="Open ZENBYTE Flow execution visualizer"
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition ${
            rightDrawer === 'visualize'
              ? 'bg-accent-500/15 text-accent-600 dark:text-accent-300 border border-accent-500/30'
              : 'text-zinc-600 dark:text-zinc-300 border border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Visualize</span>
        </button>

        {/* 4. AI Assistant */}
        <button
          type="button"
          onClick={() => onToggleRightDrawer(rightDrawer === 'assistant' ? 'none' : 'assistant')}
          aria-pressed={rightDrawer === 'assistant'}
          title="Open ZENBYTE AI Assistant"
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition ${
            rightDrawer === 'assistant'
              ? 'bg-accent-500/15 text-accent-600 dark:text-accent-300 border border-accent-500/30'
              : 'text-zinc-600 dark:text-zinc-300 border border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">AI Assistant</span>
        </button>
      </nav>
    </header>
  );
};
