import React, { useEffect, useState } from 'react';
import { X, HelpCircle, AlertTriangle, Check, ArrowLeft } from 'lucide-react';
import {
  LANGUAGE_SPECS,
  detectLanguageByFilename,
  extractExtension,
  validateFileName,
} from '../utils/languages';
import { suggestUniqueName } from '../utils/fileImport';

interface NewFileModalProps {
  isOpen: boolean;
  existingNames: Set<string>;
  onClose: () => void;
  onCreate: (fileName: string, content: string, replaceExisting: boolean) => void;
}

export const NewFileModal: React.FC<NewFileModalProps> = ({
  isOpen,
  existingNames,
  onClose,
  onCreate,
}) => {
  const [fileName, setFileName] = useState('');
  const [useTemplate, setUseTemplate] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFileName('');
      setUseTemplate(true);
      setShowGuide(false);
      setConfirmReplace(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showGuide) setShowGuide(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, showGuide, onClose]);

  if (!isOpen) return null;

  const trimmed = fileName.trim();
  const validation = trimmed ? validateFileName(trimmed) : { valid: false };
  const detected = detectLanguageByFilename(trimmed || 'notes.txt');
  const ext = extractExtension(trimmed);
  const lowerExisting = new Set(Array.from(existingNames).map((n) => n.toLowerCase()));
  const isDuplicate = trimmed !== '' && lowerExisting.has(trimmed.toLowerCase());
  const suggestedName = isDuplicate ? suggestUniqueName(trimmed, existingNames) : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || !validation.valid) return;
    if (isDuplicate && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    const content = useTemplate ? detected.starterTemplate(trimmed) : '';
    onCreate(trimmed, content, isDuplicate && confirmReplace);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-file-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden animate-fade-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {showGuide && (
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Back to New File form"
                className="p-1 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 id="new-file-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {showGuide ? 'File Extension Guide' : 'New File'}
            </h2>
          </div>

          <div className="flex items-center gap-1">
            {!showGuide && (
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                title="File extension guide"
                aria-label="Open file extension help guide"
                className="p-1.5 rounded-md text-zinc-500 hover:text-accent-600 dark:hover:text-accent-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showGuide ? (
          <div className="p-5 max-h-[70vh] overflow-y-auto space-y-4">
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Type a filename with an extension to automatically detect the language and syntax highlighting. Editable files are not all executable in the browser — each row shows what <strong className="text-zinc-800 dark:text-zinc-200">Run</strong> currently supports.
            </p>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong>Java naming rule:</strong> If your file declares a <code className="font-mono">public class</code>, the filename must match it exactly (for example, <code className="font-mono">Main.java</code> must contain <code className="font-mono">public class Main</code>).
            </div>

            <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-zinc-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-3 py-2 font-medium">Language</th>
                    <th className="px-3 py-2 font-medium">Ext</th>
                    <th className="px-3 py-2 font-medium">Example</th>
                    <th className="px-3 py-2 font-medium">Run Support</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {LANGUAGE_SPECS.map((spec) => (
                    <tr key={spec.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="px-3 py-1.5 text-zinc-800 dark:text-zinc-200 font-medium">{spec.label}</td>
                      <td className="px-3 py-1.5 font-mono text-zinc-600 dark:text-zinc-400">
                        {spec.extensions.join(', ')}
                      </td>
                      <td className="px-3 py-1.5 font-mono">
                        <button
                          type="button"
                          onClick={() => {
                            setFileName(spec.exampleFilename);
                            setShowGuide(false);
                          }}
                          className="text-accent-600 dark:text-accent-400 hover:underline"
                        >
                          {spec.exampleFilename}
                        </button>
                      </td>
                      <td className="px-3 py-1.5 text-zinc-500 dark:text-zinc-400">
                        {spec.executionSupport === 'sandbox'
                          ? 'Sandbox'
                          : spec.executionSupport === 'preview'
                          ? 'Preview'
                          : spec.executionSupport === 'validate'
                          ? 'Validate'
                          : 'Edit only'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 transition"
              >
                Back to New File
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="new-file-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Filename
              </label>
              <input
                id="new-file-name"
                type="text"
                autoFocus
                value={fileName}
                onChange={(e) => {
                  setFileName(e.target.value);
                  setConfirmReplace(false);
                }}
                placeholder="e.g. script.js, main.py, Main.java, index.html"
                className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:border-accent-500"
              />
              {trimmed && validation.error && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{validation.error}</p>
              )}
              {trimmed && validation.valid && validation.warning && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">{validation.warning}</p>
              )}
            </div>

            {/* Detection summary */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Detected language</div>
                <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-2 mt-0.5">
                  <span>{trimmed ? detected.label : 'Waiting for filename'}</span>
                  {trimmed && ext && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      {ext}
                    </span>
                  )}
                </div>
              </div>
              {trimmed && (
                <span
                  className={`text-[10px] font-medium px-2 py-1 rounded shrink-0 ${
                    detected.executionSupport === 'sandbox'
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : detected.executionSupport === 'preview' || detected.executionSupport === 'validate'
                      ? 'bg-accent-500/10 text-accent-700 dark:text-accent-300'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {detected.executionLabel}
                </span>
              )}
            </div>

            {trimmed && detected.namingRule && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">Rule:</span> {detected.namingRule}
              </p>
            )}

            {/* Quick examples */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-wider text-zinc-400 mr-1">Examples:</span>
              {['main.py', 'Main.java', 'index.html', 'style.css', 'script.js', 'query.sql'].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setFileName(ex);
                    setConfirmReplace(false);
                  }}
                  className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-300 hover:border-accent-500/50 hover:text-accent-600 dark:hover:text-accent-300 transition"
                >
                  {ex}
                </button>
              ))}
            </div>

            {/* Starter template toggle */}
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useTemplate}
                onChange={(e) => setUseTemplate(e.target.checked)}
                className="rounded border-zinc-300 dark:border-zinc-700 text-accent-600 focus:ring-accent-500"
              />
              <span>Include starter template</span>
            </label>

            {/* Duplicate warning */}
            {isDuplicate && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">
                      A file named <span className="font-mono">{trimmed}</span> already exists.
                    </p>
                    <p className="text-[11px] opacity-85 mt-0.5">
                      {confirmReplace
                        ? 'Click "Replace Existing" to overwrite it, or rename below.'
                        : 'To avoid accidental data loss, choose a unique name or confirm replacement.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFileName(suggestedName);
                      setConfirmReplace(false);
                    }}
                    className="px-2.5 py-1 rounded text-[11px] font-medium bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Use {suggestedName}
                  </button>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!trimmed || !validation.valid}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium text-white disabled:opacity-40 disabled:cursor-not-allowed transition ${
                  isDuplicate && confirmReplace
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-accent-600 hover:bg-accent-500'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isDuplicate ? (confirmReplace ? 'Replace Existing' : 'Continue') : 'Create'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
