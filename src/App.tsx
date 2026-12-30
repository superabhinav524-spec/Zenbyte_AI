import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import {
  ClosedTabEntry,
  CursorPosition,
  DiagnosticItem,
  ExecutionRecord,
  ExplanationMode,
  FlowStep,
  RightDrawerMode,
  ThemeMode,
  ToastMessage,
  WorkspaceFile,
  WorkspaceSnapshot,
} from './types/workspace';
import { PROJECT_TEMPLATES } from './data/starterFiles';
import { detectLanguageByFilename } from './utils/languages';
import {
  ImportCandidate,
  downloadTextFile,
  exportWorkspaceJson,
  suggestUniqueName,
} from './utils/fileImport';
import { executeWorkspaceFile } from './utils/execution';
import { traceWorkspaceCode } from './utils/flowTracer';
import { createZipBlob, readZipBuffer } from './utils/zip';
import { Header } from './components/Header';
import { TabBar } from './components/TabBar';
import { EditorPane } from './components/EditorPane';
import { OutputPanel } from './components/OutputPanel';
import { VisualizeDrawer } from './components/VisualizeDrawer';
import { AIAssistantDrawer } from './components/AIAssistantDrawer';
import { NewFileModal } from './components/NewFileModal';
import { ImportFileModal } from './components/ImportFileModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { RenameDialog } from './components/RenameDialog';
import { CommandPalette, PaletteCommand } from './components/CommandPalette';
import { StatusBar } from './components/StatusBar';
import { ToastContainer } from './components/ToastContainer';

const STORAGE_KEY = 'zenbyte-ai-workspace-v2';

const loadSnapshot = (): Partial<WorkspaceSnapshot> | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('zenbyte-ai-workspace-v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
    if (parsed && Array.isArray(parsed.files)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
};

export const App: React.FC = () => {
  const initialSnapshot = useMemo(() => loadSnapshot(), []);

  // Returning users restore their previous workspace; first-time users see the clean template launcher (no unrelated files).
  const [files, setFiles] = useState<WorkspaceFile[]>(
    initialSnapshot?.files ? initialSnapshot.files : []
  );
  const [openTabIds, setOpenTabIds] = useState<string[]>(
    initialSnapshot?.openTabIds ? initialSnapshot.openTabIds : []
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(
    initialSnapshot?.activeTabId ?? null
  );
  const [recentFileIds, setRecentFileIds] = useState<string[]>(
    initialSnapshot?.recentFileIds ?? []
  );
  const [closedTabs, setClosedTabs] = useState<ClosedTabEntry[]>(
    initialSnapshot?.closedTabs ?? []
  );

  const [theme, setTheme] = useState<ThemeMode>(initialSnapshot?.theme ?? 'dark');
  const [fontSize, setFontSize] = useState<number>(initialSnapshot?.fontSize ?? 13);
  const [stdin, setStdin] = useState<string>(initialSnapshot?.stdin ?? '');
  const [aiLanguage, setAiLanguage] = useState<ExplanationMode>(() => {
    const saved = initialSnapshot?.aiLanguage;
    return saved === 'Hindi' || saved === 'Hinglish' || saved === 'English' ? saved : 'English';
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [rightDrawer, setRightDrawer] = useState<RightDrawerMode>('none');
  const [outputOpen, setOutputOpen] = useState(false);
  const [outputHeight, setOutputHeight] = useState(230);
  const [isRunning, setIsRunning] = useState(false);
  const [activeResult, setActiveResult] = useState<ExecutionRecord | null>(null);
  const [execHistory, setExecHistory] = useState<ExecutionRecord[]>([]);

  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, column: 1 });
  const [selectedCode, setSelectedCode] = useState('');
  const [flowHighlightLine, setFlowHighlightLine] = useState<number | null>(null);
  const [lastTraceStep, setLastTraceStep] = useState<FlowStep | null>(null);
  const [savedAtLabel, setSavedAtLabel] = useState('Draft saved locally');
  const [jumpRequest, setJumpRequest] = useState<{
    fileId: string;
    line: number;
    column: number;
    nonce: number;
  } | null>(null);
  const [externalAiPrompt, setExternalAiPrompt] = useState<{ prompt: string; nonce: number } | null>(
    null
  );

  // Undo stack for AI-applied edits
  const [undoStack, setUndoStack] = useState<Array<{ fileId: string; previousContent: string }>>([]);

  // Modals
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceFile | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const zipInputRef = useRef<HTMLInputElement>(null);
  const execAbortRef = useRef<AbortController | null>(null);

  // Global drag-and-drop overlay
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const dragDepthRef = useRef(0);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string, ttlMs = 3600) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      if (type !== 'loading' && ttlMs > 0) {
        window.setTimeout(() => dismissToast(id), ttlMs);
      }
      return id;
    },
    [dismissToast]
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const snapshot: WorkspaceSnapshot = {
          version: 2,
          files,
          folders: [],
          openTabIds,
          activeTabId,
          recentFileIds,
          closedTabs: closedTabs.slice(0, 15),
          theme,
          fontSize,
          stdin,
          aiLanguage,
          savedAt: Date.now(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
        setSavedAtLabel(`Auto-saved ${new Date(snapshot.savedAt).toLocaleTimeString()}`);
      } catch {
        setSavedAtLabel('Auto-save unavailable');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [files, openTabIds, activeTabId, recentFileIds, closedTabs, theme, fontSize, stdin, aiLanguage]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeTabId) ?? null,
    [files, activeTabId]
  );

  const openFiles = useMemo(
    () => openTabIds.map((id) => files.find((f) => f.id === id)).filter(Boolean) as WorkspaceFile[],
    [openTabIds, files]
  );

  const recentFiles = useMemo(
    () => recentFileIds.map((id) => files.find((f) => f.id === id)).filter(Boolean) as WorkspaceFile[],
    [recentFileIds, files]
  );

  const existingNames = useMemo(() => new Set(files.map((f) => f.name)), [files]);

  const selectFile = useCallback((fileId: string) => {
    setOpenTabIds((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
    setActiveTabId(fileId);
    setRecentFileIds((prev) => [fileId, ...prev.filter((id) => id !== fileId)].slice(0, 10));
    setSelectedCode('');
  }, []);

  const handleLoadTemplate = useCallback(
    (templateId: string) => {
      const tpl = PROJECT_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      const tplFiles = tpl.files();
      setFiles(tplFiles);
      setOpenTabIds(tplFiles.map((f) => f.id));
      setActiveTabId(tplFiles[0]?.id ?? null);
      setRecentFileIds(tplFiles.map((f) => f.id));
      setActiveResult(null);
      pushToast('success', `Loaded ${tpl.label} template`, tplFiles.map((f) => f.name).join(', '));
    },
    [pushToast]
  );

  const handleCloseTab = useCallback(
    (fileId: string) => {
      const target = files.find((f) => f.id === fileId);
      if (target) {
        setClosedTabs((prev) =>
          [
            { fileId: target.id, name: target.name, extension: target.extension, closedAt: Date.now() },
            ...prev.filter((c) => c.fileId !== target.id),
          ].slice(0, 15)
        );
      }
      setOpenTabIds((prev) => {
        const idx = prev.indexOf(fileId);
        const next = prev.filter((id) => id !== fileId);
        if (activeTabId === fileId) {
          const fallback = next[idx] ?? next[idx - 1] ?? null;
          setActiveTabId(fallback);
        }
        return next;
      });
    },
    [files, activeTabId]
  );

  const handleRestoreClosedTab = useCallback(
    (requestedId?: string) => {
      const entry = requestedId
        ? closedTabs.find((c) => c.fileId === requestedId)
        : closedTabs.find((c) => files.some((f) => f.id === c.fileId));
      if (!entry) {
        pushToast('info', 'No recently closed tabs available to restore.');
        return;
      }
      if (!files.some((f) => f.id === entry.fileId)) {
        setClosedTabs((prev) => prev.filter((c) => c.fileId !== entry.fileId));
        pushToast('warning', 'That file is no longer in the workspace.');
        return;
      }
      setClosedTabs((prev) => prev.filter((c) => c.fileId !== entry.fileId));
      selectFile(entry.fileId);
      pushToast('success', `Restored ${entry.name}`);
    },
    [closedTabs, files, selectFile, pushToast]
  );

  const handleEditorChange = useCallback(
    (value: string) => {
      if (!activeTabId) return;
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeTabId ? { ...f, content: value, updatedAt: Date.now() } : f
        )
      );
    },
    [activeTabId]
  );

  const handleCreateFile = useCallback(
    (fileName: string, content: string, replaceExisting: boolean) => {
      const lang = detectLanguageByFilename(fileName);
      if (replaceExisting) {
        const existing = files.find((f) => f.name.toLowerCase() === fileName.toLowerCase());
        if (existing) {
          setFiles((prev) =>
            prev.map((f) =>
              f.id === existing.id
                ? {
                    ...f,
                    name: fileName,
                    path: fileName,
                    content,
                    savedContent: content,
                    languageId: lang.id,
                    monacoLanguage: lang.monacoLanguage,
                    extension: lang.extensions[0] ?? '',
                    updatedAt: Date.now(),
                  }
                : f
            )
          );
          selectFile(existing.id);
          pushToast('success', `Replaced ${fileName}`, `Detected language: ${lang.label}`);
          return;
        }
      }

      const newFile: WorkspaceFile = {
        id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: fileName,
        path: fileName,
        content,
        savedContent: content,
        languageId: lang.id,
        monacoLanguage: lang.monacoLanguage,
        extension: lang.extensions[0] ?? '',
        updatedAt: Date.now(),
        origin: 'created',
      };
      setFiles((prev) => [...prev, newFile]);
      selectFile(newFile.id);
      pushToast('success', `Created ${fileName}`, `${lang.label} · ${lang.executionLabel}`);
    },
    [files, selectFile, pushToast]
  );

  const handleCreateOrUpdateFromAI = useCallback(
    (fileName: string, code: string) => {
      const existing = files.find((f) => f.name.toLowerCase() === fileName.toLowerCase());
      if (existing) {
        setUndoStack((prev) => [...prev, { fileId: existing.id, previousContent: existing.content }]);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === existing.id ? { ...f, content: code, updatedAt: Date.now() } : f
          )
        );
        selectFile(existing.id);
        pushToast('success', `Updated ${existing.name}`, 'Use Undo in AI panel to revert.');
      } else {
        handleCreateFile(fileName, code, false);
      }
    },
    [files, selectFile, handleCreateFile, pushToast]
  );

  const handleImportCandidates = useCallback(
    (candidates: ImportCandidate[]) => {
      let lastId: string | null = null;
      const nextFiles = [...files];
      let replacedCount = 0;
      let addedCount = 0;

      for (const c of candidates) {
        const chosenName =
          c.status === 'duplicate' && c.resolution === 'replace' ? c.originalName : c.targetName;
        const lang = detectLanguageByFilename(chosenName);

        if (c.status === 'duplicate' && c.resolution === 'replace') {
          const idx = nextFiles.findIndex((f) => f.name.toLowerCase() === c.originalName.toLowerCase());
          if (idx >= 0) {
            const existing = nextFiles[idx];
            nextFiles[idx] = {
              ...existing,
              content: c.content,
              savedContent: c.content,
              languageId: lang.id,
              monacoLanguage: lang.monacoLanguage,
              extension: lang.extensions[0] ?? '',
              updatedAt: Date.now(),
              origin: 'imported',
            };
            lastId = existing.id;
            replacedCount++;
            continue;
          }
        }

        const finalName = nextFiles.some((f) => f.name.toLowerCase() === chosenName.toLowerCase())
          ? suggestUniqueName(chosenName, new Set(nextFiles.map((f) => f.name)))
          : chosenName;

        const created: WorkspaceFile = {
          id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: finalName,
          path: finalName,
          content: c.content,
          savedContent: c.content,
          languageId: lang.id,
          monacoLanguage: lang.monacoLanguage,
          extension: lang.extensions[0] ?? '',
          updatedAt: Date.now(),
          origin: 'imported',
        };
        nextFiles.push(created);
        lastId = created.id;
        addedCount++;
      }

      setFiles(nextFiles);
      if (lastId) selectFile(lastId);
      setOpenTabIds((prev) => {
        const addedIds = nextFiles
          .filter((f) => !files.some((old) => old.id === f.id))
          .map((f) => f.id);
        return Array.from(new Set([...prev, ...addedIds]));
      });
      pushToast(
        'success',
        `Imported ${addedCount + replacedCount} file(s)`,
        replacedCount > 0 ? `${addedCount} added, ${replacedCount} replaced.` : undefined
      );
    },
    [files, selectFile, pushToast]
  );

  const handleSaveActive = useCallback(() => {
    if (!activeFile) return;
    setFiles((prev) =>
      prev.map((f) => (f.id === activeFile.id ? { ...f, savedContent: f.content } : f))
    );
    pushToast('success', `Saved ${activeFile.name}`, 'Stored in browser workspace.');
  }, [activeFile, pushToast]);

  const handleSaveAll = useCallback(() => {
    setFiles((prev) => prev.map((f) => ({ ...f, savedContent: f.content })));
    pushToast('success', 'Saved all open files');
  }, [pushToast]);

  const handleRenameActive = useCallback(
    (nextName: string) => {
      if (!activeFile) return;
      const lang = detectLanguageByFilename(nextName);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id
            ? {
                ...f,
                name: nextName,
                path: nextName,
                languageId: lang.id,
                monacoLanguage: lang.monacoLanguage,
                extension: lang.extensions[0] ?? '',
                updatedAt: Date.now(),
              }
            : f
        )
      );
      pushToast('success', `Renamed to ${nextName}`, `Language: ${lang.label}`);
    },
    [activeFile, pushToast]
  );

  const handleDuplicateActive = useCallback(() => {
    if (!activeFile) return;
    const dupName = suggestUniqueName(activeFile.name, existingNames);
    const dup: WorkspaceFile = {
      ...activeFile,
      id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: dupName,
      path: dupName,
      savedContent: activeFile.content,
      updatedAt: Date.now(),
      origin: 'created',
    };
    setFiles((prev) => [...prev, dup]);
    selectFile(dup.id);
    pushToast('success', `Duplicated as ${dupName}`);
  }, [activeFile, existingNames, selectFile, pushToast]);

  const handleConfirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setFiles((prev) => prev.filter((f) => f.id !== target.id));
    setClosedTabs((prev) => prev.filter((c) => c.fileId !== target.id));
    setRecentFileIds((prev) => prev.filter((id) => id !== target.id));
    setOpenTabIds((prev) => {
      const idx = prev.indexOf(target.id);
      const next = prev.filter((id) => id !== target.id);
      if (activeTabId === target.id) {
        setActiveTabId(next[idx] ?? next[idx - 1] ?? null);
      }
      return next;
    });
    pushToast('info', `Deleted ${target.name}`);
  }, [deleteTarget, activeTabId, pushToast]);

  const handleDownloadActive = useCallback(() => {
    if (!activeFile) return;
    downloadTextFile(activeFile.name, activeFile.content);
    pushToast('success', `Downloaded ${activeFile.name}`);
  }, [activeFile, pushToast]);

  const handleExportWorkspace = useCallback(() => {
    exportWorkspaceJson(files);
    pushToast('success', 'Workspace exported', `Bundled ${files.length} file(s) as JSON.`);
  }, [files, pushToast]);

  const handleExportZip = useCallback(() => {
    if (files.length === 0) return;
    const blob = createZipBlob(files.map((f) => ({ path: f.path || f.name, content: f.content })));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zenbyte-project-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 500);
    pushToast('success', 'Exported ZIP project', `${files.length} file(s) packaged.`);
  }, [files, pushToast]);

  const handleZipFileSelected = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const entries = await readZipBuffer(buf);
      const imported: WorkspaceFile[] = entries.map((e, idx) => {
        const name = e.path.split('/').pop() || e.path;
        const lang = detectLanguageByFilename(name);
        return {
          id: `zip-${Date.now()}-${idx}`,
          name,
          path: e.path,
          content: e.content,
          savedContent: e.content,
          languageId: lang.id,
          monacoLanguage: lang.monacoLanguage,
          extension: lang.extensions[0] ?? '',
          updatedAt: Date.now(),
          origin: 'imported',
        };
      });
      setFiles(imported);
      setOpenTabIds(imported.slice(0, 6).map((f) => f.id));
      setActiveTabId(imported[0]?.id ?? null);
      pushToast('success', `Imported ZIP (${imported.length} files)`);
    } catch (err) {
      pushToast('error', 'ZIP import failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleRun = useCallback(async () => {
    if (!activeFile || isRunning) return;
    setIsRunning(true);
    setOutputOpen(true);

    const controller = new AbortController();
    execAbortRef.current = controller;

    try {
      const result = await executeWorkspaceFile(activeFile, files, stdin, controller.signal);
      setActiveResult(result);
      setExecHistory((prev) => [result, ...prev].slice(0, 20));

      // Also capture last trace step silently for AI Error Replay when execution fails
      if (result.status === 'error') {
        const trace = traceWorkspaceCode(activeFile.languageId, activeFile.content, activeFile.name);
        if (trace.supported && trace.steps.length > 0) {
          setLastTraceStep(trace.steps[trace.steps.length - 1]);
        }
        pushToast('error', `${activeFile.name}: ${result.status}`, result.stderr.split('\n')[0]);
      } else if (result.status === 'timeout') {
        pushToast('warning', `${activeFile.name}: stopped`, result.stderr);
      } else if (result.status === 'unsupported') {
        pushToast('info', `${result.languageLabel} is not directly executable`);
      }
    } finally {
      execAbortRef.current = null;
      setIsRunning(false);
    }
  }, [activeFile, files, stdin, isRunning, pushToast]);

  const handleNavigateDiagnostic = useCallback(
    (diag: DiagnosticItem) => {
      const target =
        files.find((f) => f.name.toLowerCase() === diag.fileName.toLowerCase()) || activeFile;
      if (!target) return;
      selectFile(target.id);
      setJumpRequest({
        fileId: target.id,
        line: diag.line,
        column: diag.column || 1,
        nonce: Date.now(),
      });
    },
    [files, activeFile, selectFile]
  );

  const handleExplainDiagnostic = useCallback(
    (diag?: DiagnosticItem) => {
      setRightDrawer('assistant');
      const prompt = diag
        ? `Explain this ${diag.category} error in ${diag.fileName} on line ${diag.line} and show how to fix it:\n${diag.raw || diag.message}`
        : `Explain why my program failed and how to fix it.`;
      setExternalAiPrompt({ prompt, nonce: Date.now() });
    },
    []
  );

  const handleErrorReplay = useCallback(() => {
    setRightDrawer('assistant');
    setExternalAiPrompt({
      prompt:
        'AI Error Replay: Explain step-by-step what happened right before the program failed, which variables or lines caused the failure, and provide a corrected version I can preview and apply.',
      nonce: Date.now(),
    });
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      pushToast('warning', 'Fullscreen is not available in this browser context.');
    }
  }, [pushToast]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (mod && key === 'n') {
        e.preventDefault();
        setNewFileOpen(true);
      } else if (mod && key === 's') {
        e.preventDefault();
        handleSaveActive();
      } else if (mod && e.shiftKey && key === 't') {
        e.preventDefault();
        handleRestoreClosedTab();
      } else if (e.key === 'F5') {
        e.preventDefault();
        void handleRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveActive, handleRestoreClosedTab, handleRun]);

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startY = e.clientY;
      const startHeight = outputHeight;
      const onMove = (ev: MouseEvent) => {
        const delta = startY - ev.clientY;
        const next = Math.max(120, Math.min(window.innerHeight * 0.65, startHeight + delta));
        setOutputHeight(next);
      };
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    },
    [outputHeight]
  );

  const paletteCommands: PaletteCommand[] = useMemo(() => {
    const base: PaletteCommand[] = [
      { id: 'new', category: 'File', label: 'New File', shortcut: 'Ctrl+N', action: () => setNewFileOpen(true) },
      { id: 'import', category: 'File', label: 'Insert / Upload Files', action: () => { setDroppedFiles([]); setImportOpen(true); } },
      { id: 'zip-import', category: 'File', label: 'Import Project (.zip)', action: () => zipInputRef.current?.click() },
      { id: 'zip-export', category: 'File', label: 'Export Project (.zip)', action: handleExportZip },
      { id: 'templates', category: 'Project', label: 'Switch Starter Template', action: () => setActiveTabId(null) },
      { id: 'save', category: 'File', label: 'Save Active File', shortcut: 'Ctrl+S', action: handleSaveActive },
      { id: 'save-all', category: 'File', label: 'Save All Files', action: handleSaveAll },
      { id: 'restore', category: 'Tab', label: 'Restore Closed Tab', shortcut: 'Ctrl+Shift+T', action: () => handleRestoreClosedTab() },
      { id: 'run', category: 'Run', label: 'Run Active File', shortcut: 'F5', action: () => void handleRun() },
      { id: 'visualize', category: 'View', label: 'Toggle ZENBYTE Flow Visualizer', action: () => setRightDrawer((d) => (d === 'visualize' ? 'none' : 'visualize')) },
      { id: 'assistant', category: 'View', label: 'Toggle AI Assistant', action: () => setRightDrawer((d) => (d === 'assistant' ? 'none' : 'assistant')) },
      { id: 'theme', category: 'Theme', label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`, action: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) },
      { id: 'fullscreen', category: 'View', label: isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen', action: () => void handleToggleFullscreen() },
    ];
    const fileCmds: PaletteCommand[] = files.map((f) => ({
      id: `open-${f.id}`,
      category: 'Open',
      label: f.name,
      action: () => selectFile(f.id),
    }));
    return [...base, ...fileCmds];
  }, [
    files,
    theme,
    isFullscreen,
    handleExportZip,
    handleSaveActive,
    handleSaveAll,
    handleRestoreClosedTab,
    handleRun,
    handleToggleFullscreen,
    selectFile,
  ]);

  return (
    <div
      className="h-screen w-screen flex flex-col bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden relative"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        dragDepthRef.current += 1;
        setIsDraggingOver(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDraggingOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
        e.preventDefault();
        dragDepthRef.current = 0;
        setIsDraggingOver(false);
        const list = Array.from(e.dataTransfer.files);
        if (list.length === 1 && list[0].name.toLowerCase().endsWith('.zip')) {
          void handleZipFileSelected(list[0]);
        } else {
          setDroppedFiles(list);
          setImportOpen(true);
        }
      }}
    >
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleZipFileSelected(f);
          e.target.value = '';
        }}
      />

      <Header
        files={files}
        activeFile={activeFile}
        recentFiles={recentFiles}
        closedTabs={closedTabs}
        theme={theme}
        isRunning={isRunning}
        isFullscreen={isFullscreen}
        rightDrawer={rightDrawer}
        onNewFile={() => setNewFileOpen(true)}
        onOpenImportModal={() => {
          setDroppedFiles([]);
          setImportOpen(true);
        }}
        onSelectFile={selectFile}
        onRenameActive={() => activeFile && setRenameOpen(true)}
        onDuplicateActive={handleDuplicateActive}
        onDeleteActive={() => activeFile && setDeleteTarget(activeFile)}
        onSaveActive={handleSaveActive}
        onSaveAll={handleSaveAll}
        onDownloadActive={handleDownloadActive}
        onExportWorkspace={handleExportWorkspace}
        onExportZip={handleExportZip}
        onImportZip={() => zipInputRef.current?.click()}
        onShowTemplates={() => setActiveTabId(null)}
        onRestoreClosedTab={handleRestoreClosedTab}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onRun={() => void handleRun()}
        onToggleRightDrawer={setRightDrawer}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <TabBar
            openFiles={openFiles}
            activeTabId={activeTabId}
            hasClosedTabs={closedTabs.length > 0}
            onSelectTab={selectFile}
            onCloseTab={handleCloseTab}
            onNewFile={() => setNewFileOpen(true)}
            onRestoreClosedTab={() => handleRestoreClosedTab()}
          />

          <EditorPane
            file={activeFile}
            theme={theme}
            fontSize={fontSize}
            wordWrap="off"
            highlightLine={rightDrawer === 'visualize' ? flowHighlightLine : null}
            diagnostics={activeResult?.diagnostics ?? []}
            onChange={handleEditorChange}
            onCursorChange={setCursor}
            onSelectionChange={setSelectedCode}
            onNewFile={() => setNewFileOpen(true)}
            onImportFile={() => {
              setDroppedFiles([]);
              setImportOpen(true);
            }}
            onLoadTemplate={handleLoadTemplate}
            jumpRequest={jumpRequest}
          />

          <OutputPanel
            isOpen={outputOpen}
            height={outputHeight}
            isRunning={isRunning}
            stdin={stdin}
            onStdinChange={setStdin}
            activeResult={activeResult}
            history={execHistory}
            onClose={() => setOutputOpen(false)}
            onClear={() => setActiveResult(null)}
            onRetry={() => void handleRun()}
            onStop={() => execAbortRef.current?.abort()}
            onSelectHistory={setActiveResult}
            onNavigateDiagnostic={handleNavigateDiagnostic}
            onExplainDiagnostic={handleExplainDiagnostic}
            onErrorReplay={handleErrorReplay}
            onResizeStart={handleResizeStart}
          />
        </main>

        <VisualizeDrawer
          isOpen={rightDrawer === 'visualize'}
          activeFile={activeFile}
          onHighlightLine={setFlowHighlightLine}
          onStepChange={setLastTraceStep}
          onClose={() => setRightDrawer('none')}
        />

        <AIAssistantDrawer
          isOpen={rightDrawer === 'assistant'}
          files={files}
          activeFile={activeFile}
          selectedCode={selectedCode}
          latestResult={activeResult}
          lastTraceStep={lastTraceStep}
          aiLanguage={aiLanguage}
          onAiLanguageChange={setAiLanguage}
          externalPromptRequest={externalAiPrompt}
          onApplyCode={(fileId, nextCode) => {
            const target = files.find((f) => f.id === fileId);
            if (target) {
              setUndoStack((prev) => [...prev, { fileId, previousContent: target.content }]);
            }
            setFiles((prev) =>
              prev.map((f) =>
                f.id === fileId ? { ...f, content: nextCode, updatedAt: Date.now() } : f
              )
            );
            pushToast('success', 'Applied AI suggestion', 'Review changes and press Ctrl+S to save.');
          }}
          onReplaceSelection={(fileId, replacement) => {
            const target = files.find((f) => f.id === fileId);
            if (!target || !selectedCode) return;
            setUndoStack((prev) => [...prev, { fileId, previousContent: target.content }]);
            const nextContent = target.content.replace(selectedCode, replacement);
            setFiles((prev) =>
              prev.map((f) =>
                f.id === fileId ? { ...f, content: nextContent, updatedAt: Date.now() } : f
              )
            );
            pushToast('success', 'Replaced selected code');
          }}
          onCreateOrUpdateFile={handleCreateOrUpdateFromAI}
          onUndoLastApply={() => {
            const last = undoStack[undoStack.length - 1];
            if (!last) return;
            setUndoStack((prev) => prev.slice(0, -1));
            setFiles((prev) =>
              prev.map((f) =>
                f.id === last.fileId ? { ...f, content: last.previousContent, updatedAt: Date.now() } : f
              )
            );
            pushToast('info', 'Reverted last AI edit');
          }}
          canUndoApply={undoStack.length > 0}
          onRunActive={() => void handleRun()}
          onClose={() => setRightDrawer('none')}
        />
      </div>

      <StatusBar
        activeFile={activeFile}
        cursor={cursor}
        fontSize={fontSize}
        theme={theme}
        savedAtLabel={savedAtLabel}
        onFontSizeChange={(delta) => setFontSize((s) => Math.max(11, Math.min(22, s + delta)))}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />

      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-accent-600/10 backdrop-blur-[2px] border-2 border-dashed border-accent-500 flex items-center justify-center pointer-events-none">
          <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl px-6 py-5 text-center space-y-1.5">
            <Upload className="w-6 h-6 mx-auto text-accent-500" />
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop files or a .zip project into ZENBYTE AI
            </p>
            <p className="text-xs text-zinc-500">
              Files are validated and previewed before replacing anything.
            </p>
          </div>
        </div>
      )}

      <NewFileModal
        isOpen={newFileOpen}
        existingNames={existingNames}
        onClose={() => setNewFileOpen(false)}
        onCreate={handleCreateFile}
      />

      <ImportFileModal
        isOpen={importOpen}
        initialFiles={droppedFiles}
        existingNames={existingNames}
        onClose={() => {
          setImportOpen(false);
          setDroppedFiles([]);
        }}
        onImport={handleImportCandidates}
      />

      <RenameDialog
        isOpen={renameOpen}
        currentName={activeFile?.name ?? ''}
        existingNames={existingNames}
        onRename={handleRenameActive}
        onClose={() => setRenameOpen(false)}
      />

      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title={`Delete ${deleteTarget?.name ?? 'file'}?`}
        description="This removes the file from your local ZENBYTE AI workspace. Download or export it first if you want a backup copy."
        confirmLabel="Delete File"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <CommandPalette
        isOpen={paletteOpen}
        commands={paletteCommands}
        onClose={() => setPaletteOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
