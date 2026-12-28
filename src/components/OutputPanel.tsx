import React, { useState } from 'react';
import {
  Copy,
  Trash2,
  Download,
  RotateCw,
  X,
  Check,
  Terminal,
  History,
  Eye,
  Info,
} from 'lucide-react';
import { ExecutionRecord } from '../types/workspace';
import { downloadTextFile } from '../utils/fileImport';

interface OutputPanelProps {
  isOpen: boolean;
  height: number;
  activeResult: ExecutionRecord | null;
  history: ExecutionRecord[];
  onClose: () => void;
  onClear: () => void;
  onRetry: () => void;
  onSelectHistory: (record: ExecutionRecord) => void;
  onResizeStart: (e: React.MouseEvent) => void;
}

const renderCsvTable = (raw: string) => {
  const rows = raw
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split(',').map((cell) => cell.trim()));

  if (rows.length === 0) return <p className="text-xs text-zinc-500">No CSV rows found.</p>;
  const [header, ...body] = rows;

  return (
    <div className="overflow-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
            {header.map((col, idx) => (
              <th key={idx} className="px-3 py-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {body.map((row, rIdx) => (
            <tr key={rIdx}>
              {row.map((cell, cIdx) => (
                <td key={cIdx} className="px-3 py-1.5 font-mono text-zinc-600 dark:text-zinc-400">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const OutputPanel: React.FC<OutputPanelProps> = ({
  isOpen,
  height,
  activeResult,
  history,
  onClose,
  onClear,
  onRetry,
  onSelectHistory,
  onResizeStart,
}) => {
  const [tab, setTab] = useState<'output' | 'preview' | 'history'>('output');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const hasPreview = Boolean(activeResult?.previewHtml);
  const effectiveTab = tab === 'preview' && !hasPreview ? 'output' : tab;

  const combinedText = activeResult
    ? [activeResult.stdout, activeResult.stderr].filter(Boolean).join('\n') || activeResult.note || ''
    : '';

  const handleCopy = async () => {
    if (!combinedText) return;
    try {
      await navigator.clipboard.writeText(combinedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownload = () => {
    if (!combinedText) return;
    downloadTextFile(`output-${activeResult?.fileName ?? 'zenbyte'}.txt`, combinedText);
  };

  const statusBadge = () => {
    if (!activeResult) return null;
    const map: Record<ExecutionRecord['status'], string> = {
      success: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10',
      error: 'text-rose-700 dark:text-rose-400 bg-rose-500/10',
      timeout: 'text-amber-700 dark:text-amber-400 bg-amber-500/10',
      preview: 'text-accent-700 dark:text-accent-300 bg-accent-500/10',
      unsupported: 'text-zinc-600 dark:text-zinc-400 bg-zinc-200 dark:bg-zinc-800',
    };
    return (
      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium capitalize ${map[activeResult.status]}`}>
        {activeResult.status}
      </span>
    );
  };

  return (
    <section
      style={{ height }}
      aria-label="Output and execution panel"
      className="shrink-0 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-col relative"
    >
      {/* Drag resize handle */}
      <div
        onMouseDown={onResizeStart}
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize output panel"
        className="h-1.5 -mt-0.5 cursor-ns-resize hover:bg-accent-500/40 transition shrink-0"
      />

      {/* Panel toolbar */}
      <div className="h-9 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('output')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
              effectiveTab === 'output'
                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Output
          </button>

          {hasPreview && (
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
                effectiveTab === 'preview'
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
          )}

          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition ${
              effectiveTab === 'history'
                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            History ({history.length})
          </button>

          {activeResult && (
            <div className="hidden md:flex items-center gap-2 ml-2 pl-2 border-l border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
              {statusBadge()}
              <span className="font-mono">{activeResult.durationMs}ms</span>
              {activeResult.exitCode !== null && (
                <span className="font-mono">exit {activeResult.exitCode}</span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRetry}
            title="Run again"
            aria-label="Run again"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            disabled={!combinedText}
            title="Copy output"
            aria-label="Copy output"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!combinedText}
            title="Download output"
            aria-label="Download output"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClear}
            title="Clear output"
            aria-label="Clear output"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close output panel"
            aria-label="Close output panel"
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Content area */}
      <div className="flex-1 min-h-0 overflow-auto p-3">
        {effectiveTab === 'history' ? (
          history.length === 0 ? (
            <p className="text-xs text-zinc-500">No executions yet.</p>
          ) : (
            <div className="space-y-1">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectHistory(item);
                    setTab('output');
                  }}
                  className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 transition text-left"
                >
                  <span className="font-mono text-zinc-800 dark:text-zinc-200 truncate">{item.fileName}</span>
                  <span className="flex items-center gap-2 text-[10px] text-zinc-500 shrink-0">
                    <span className="capitalize">{item.status}</span>
                    <span className="font-mono">{item.durationMs}ms</span>
                    <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
                  </span>
                </button>
              ))}
            </div>
          )
        ) : effectiveTab === 'preview' && activeResult?.previewHtml ? (
          activeResult.previewKind === 'html' ? (
            <iframe
              title="Sandboxed HTML preview"
              sandbox="allow-scripts"
              srcDoc={activeResult.previewHtml}
              className="w-full h-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white"
            />
          ) : activeResult.previewKind === 'csv' ? (
            renderCsvTable(activeResult.previewHtml)
          ) : (
            <pre className="text-xs font-mono text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
              {activeResult.previewHtml}
            </pre>
          )
        ) : !activeResult ? (
          <p className="text-xs text-zinc-500">
            Press <strong className="text-zinc-700 dark:text-zinc-300">Run</strong> (or <kbd className="font-mono text-[10px] px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">F5</kbd>) to execute JavaScript in the browser sandbox, validate JSON, or preview HTML/CSV/Markdown files.
          </p>
        ) : (
          <div className="space-y-2.5">
            {activeResult.note && (
              <div className="flex items-start gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 px-2.5 py-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
                <span>{activeResult.note}</span>
              </div>
            )}

            {activeResult.stdout && (
              <pre className="text-xs font-mono text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap leading-relaxed">
                {activeResult.stdout}
              </pre>
            )}

            {activeResult.stderr && (
              <pre className="text-xs font-mono text-rose-600 dark:text-rose-400 whitespace-pre-wrap leading-relaxed">
                {activeResult.stderr}
              </pre>
            )}

            {activeResult.status === 'success' && !activeResult.stdout && !activeResult.stderr && (
              <p className="text-xs font-mono text-zinc-500">(Program finished with no console output.)</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
