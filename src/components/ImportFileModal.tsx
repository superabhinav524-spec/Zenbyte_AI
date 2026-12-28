import React, { useEffect, useRef, useState } from 'react';
import { Upload, X, AlertTriangle, CheckCircle2, XCircle, FileText, Loader2 } from 'lucide-react';
import {
  DuplicateResolution,
  ImportCandidate,
  MAX_IMPORT_BATCH,
  formatBytes,
  validateAndPrepareFile,
} from '../utils/fileImport';
import { RECOGNIZED_EXTENSIONS } from '../utils/languages';

interface ImportFileModalProps {
  isOpen: boolean;
  initialFiles: File[];
  existingNames: Set<string>;
  onClose: () => void;
  onImport: (candidates: ImportCandidate[]) => void;
}

export const ImportFileModal: React.FC<ImportFileModalProps> = ({
  isOpen,
  initialFiles,
  existingNames,
  onClose,
  onImport,
}) => {
  const [candidates, setCandidates] = useState<ImportCandidate[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [batchWarning, setBatchWarning] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    setIsLoading(true);
    setBatchWarning(null);

    const limited = fileList.slice(0, MAX_IMPORT_BATCH);
    if (fileList.length > MAX_IMPORT_BATCH) {
      setBatchWarning(`Only the first ${MAX_IMPORT_BATCH} files were staged to keep the workspace responsive.`);
    }

    const prepared: ImportCandidate[] = [];
    const seenNames = new Set(existingNames);

    for (const f of limited) {
      const item = await validateAndPrepareFile(f, seenNames);
      prepared.push(item);
      if (item.status !== 'error') {
        seenNames.add(item.targetName);
      }
    }

    setCandidates((prev) => [...prev, ...prepared]);
    const firstValid = prepared.find((p) => p.status !== 'error');
    if (firstValid) setPreviewId(firstValid.id);
    setIsLoading(false);
  };

  useEffect(() => {
    if (!isOpen) {
      setCandidates([]);
      setPreviewId(null);
      setBatchWarning(null);
      return;
    }
    if (initialFiles.length > 0) {
      void processFiles(initialFiles);
    }
  }, [isOpen, initialFiles]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateResolution = (id: string, resolution: DuplicateResolution) => {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, resolution } : c)));
  };

  const removeCandidate = (id: string) => {
    setCandidates((prev) => prev.filter((c) => c.id !== id));
    if (previewId === id) setPreviewId(null);
  };

  const importable = candidates.filter(
    (c) => c.status === 'ready' || (c.status === 'duplicate' && c.resolution !== 'skip')
  );
  const previewItem = candidates.find((c) => c.id === previewId) ?? importable[0] ?? null;

  const handleConfirm = () => {
    if (importable.length === 0) return;
    onImport(importable);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-file-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-fade-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 id="import-file-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Insert / Upload Files
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Add local source or text files to the current workspace (max 2 MB each).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const dropped = Array.from(e.dataTransfer.files);
              void processFiles(dropped);
            }}
            className={`rounded-lg border border-dashed p-5 text-center transition ${
              dragActive
                ? 'border-accent-500 bg-accent-500/10'
                : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 bg-zinc-50/70 dark:bg-zinc-950/40'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={RECOGNIZED_EXTENSIONS.join(',')}
              className="hidden"
              onChange={(e) => {
                const chosen = e.target.files ? Array.from(e.target.files) : [];
                void processFiles(chosen);
                e.target.value = '';
              }}
            />
            <Upload className="w-5 h-5 mx-auto text-zinc-400 mb-2" />
            <p className="text-xs text-zinc-700 dark:text-zinc-300">
              Drag and drop files here, or{' '}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="text-accent-600 dark:text-accent-400 font-medium hover:underline"
              >
                browse local files
              </button>
            </p>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-500 mt-1 font-mono">
              .py .java .c .cpp .js .ts .jsx .tsx .html .css .sql .json .txt .md .csv .yaml .yml .ipynb
            </p>
          </div>

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Reading and validating files...
            </div>
          )}

          {batchWarning && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">{batchWarning}</p>
          )}

          {/* Staged file list */}
          {candidates.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Staged files ({candidates.length})
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 max-h-48 overflow-y-auto">
                {candidates.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => c.status !== 'error' && setPreviewId(c.id)}
                    className={`p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs cursor-pointer transition ${
                      previewItem?.id === c.id
                        ? 'bg-accent-500/5'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {c.status === 'ready' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : c.status === 'duplicate' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="font-mono text-zinc-900 dark:text-zinc-100 truncate">
                          {c.originalName}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                          {c.languageLabel} &middot; {formatBytes(c.sizeBytes)}
                          {c.error && (
                            <span className="text-rose-600 dark:text-rose-400 ml-1.5">— {c.error}</span>
                          )}
                          {c.status === 'duplicate' && c.resolution === 'rename' && (
                            <span className="text-amber-600 dark:text-amber-400 ml-1.5">
                              Will import as {c.targetName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {c.status === 'duplicate' && (
                        <select
                          aria-label={`Conflict resolution for ${c.originalName}`}
                          value={c.resolution}
                          onChange={(e) => updateResolution(c.id, e.target.value as DuplicateResolution)}
                          className="text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-zinc-700 dark:text-zinc-200"
                        >
                          <option value="rename">Rename ({c.targetName})</option>
                          <option value="replace">Replace existing</option>
                          <option value="skip">Skip</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => removeCandidate(c.id)}
                        aria-label={`Remove ${c.originalName}`}
                        className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Content preview */}
          {previewItem && previewItem.status !== 'error' && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                <FileText className="w-3.5 h-3.5" />
                <span>Preview:</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">{previewItem.originalName}</span>
              </div>
              <pre className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 max-h-36 overflow-auto whitespace-pre-wrap">
                {previewItem.content.slice(0, 1200) || '(Empty file)'}
                {previewItem.content.length > 1200 ? '\n... (preview truncated)' : ''}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-500">
            {importable.length} file(s) ready to import
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importable.length === 0 || isLoading}
              onClick={handleConfirm}
              className="px-4 py-1.5 rounded-md text-xs font-medium bg-accent-600 hover:bg-accent-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              Import {importable.length > 0 ? `(${importable.length})` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
