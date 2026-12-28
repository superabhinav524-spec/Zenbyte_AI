import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { validateFileName } from '../utils/languages';

interface RenameDialogProps {
  isOpen: boolean;
  currentName: string;
  existingNames: Set<string>;
  onRename: (nextName: string) => void;
  onClose: () => void;
}

export const RenameDialog: React.FC<RenameDialogProps> = ({
  isOpen,
  currentName,
  existingNames,
  onRename,
  onClose,
}) => {
  const [name, setName] = useState(currentName);

  useEffect(() => {
    if (isOpen) setName(currentName);
  }, [isOpen, currentName]);

  if (!isOpen) return null;

  const trimmed = name.trim();
  const validation = validateFileName(trimmed);
  const unchanged = trimmed === currentName;
  const duplicate =
    !unchanged &&
    Array.from(existingNames).some((n) => n.toLowerCase() === trimmed.toLowerCase());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid || unchanged || duplicate) return;
    onRename(trimmed);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rename-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-5 space-y-4 animate-fade-in"
      >
        <div className="flex items-center justify-between">
          <h2 id="rename-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Rename File
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rename dialog"
            className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="rename-input" className="text-xs text-zinc-600 dark:text-zinc-400">
            New filename
          </label>
          <input
            id="rename-input"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-accent-500/40 focus:border-accent-500"
          />
          {!validation.valid && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{validation.error}</p>
          )}
          {duplicate && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">
              Another file already uses this name.
            </p>
          )}
          {validation.valid && !duplicate && validation.warning && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">{validation.warning}</p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!validation.valid || unchanged || duplicate}
            className="px-4 py-1.5 rounded-md text-xs font-medium bg-accent-600 hover:bg-accent-500 text-white disabled:opacity-40"
          >
            Rename
          </button>
        </div>
      </form>
    </div>
  );
};
