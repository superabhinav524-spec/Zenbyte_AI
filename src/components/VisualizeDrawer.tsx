import React, { useEffect, useState } from 'react';
import {
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  RefreshCw,
  GitBranch,
  AlertCircle,
} from 'lucide-react';
import { FlowTraceResult, WorkspaceFile } from '../types/workspace';
import { traceWorkspaceCode } from '../utils/flowTracer';

interface VisualizeDrawerProps {
  isOpen: boolean;
  activeFile: WorkspaceFile | null;
  onHighlightLine: (line: number | null) => void;
  onStepChange?: (step: FlowTraceResult['steps'][number] | null) => void;
  onClose: () => void;
}

export const VisualizeDrawer: React.FC<VisualizeDrawerProps> = ({
  isOpen,
  activeFile,
  onHighlightLine,
  onStepChange,
  onClose,
}) => {
  const [trace, setTrace] = useState<FlowTraceResult | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(650);

  const runTrace = () => {
    if (!activeFile) {
      setTrace(null);
      setStepIndex(0);
      setPlaying(false);
      onHighlightLine(null);
      return;
    }
    const result = traceWorkspaceCode(activeFile.languageId, activeFile.content, activeFile.name);
    setTrace(result);
    setStepIndex(0);
    setPlaying(false);
    onStepChange?.(result.supported ? result.steps[0] ?? null : null);
  };

  useEffect(() => {
    if (!isOpen) {
      setPlaying(false);
      onHighlightLine(null);
      return;
    }
    runTrace();
  }, [isOpen, activeFile?.id]);

  const currentStep = trace?.supported ? trace.steps[stepIndex] ?? null : null;

  useEffect(() => {
    if (isOpen && currentStep) {
      onHighlightLine(currentStep.line);
      onStepChange?.(currentStep);
    } else if (!isOpen) {
      onHighlightLine(null);
    }
  }, [isOpen, currentStep?.line, currentStep?.index]);

  useEffect(() => {
    if (!playing || !trace?.supported) return;
    if (stepIndex >= trace.steps.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIndex((i) => Math.min(i + 1, trace.steps.length - 1));
    }, speedMs);
    return () => clearTimeout(timer);
  }, [playing, stepIndex, speedMs, trace]);

  if (!isOpen) return null;

  const total = trace?.steps.length ?? 0;

  return (
    <aside
      aria-label="ZENBYTE Flow visualization panel"
      className="w-80 sm:w-96 shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-col min-h-0"
    >
      <div className="h-10 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          <GitBranch className="w-3.5 h-3.5 text-accent-500" />
          ZENBYTE Flow
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={runTrace}
            title="Re-trace active file"
            aria-label="Re-trace active file"
            className="p-1 rounded text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onHighlightLine(null);
              onClose();
            }}
            aria-label="Close Visualize drawer"
            className="p-1 rounded text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          Step-by-step browser execution tracing for <strong className="text-zinc-700 dark:text-zinc-300">JavaScript, Python, Java, C, C++, and TypeScript</strong> (variables, arrays, loops, conditions, and output).
        </p>

        {!activeFile ? (
          <p className="text-xs text-zinc-500">Open a JavaScript file such as <span className="font-mono">welcome.js</span> to inspect execution steps.</p>
        ) : !trace?.supported ? (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <div className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
              <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
              Tracing unavailable
            </div>
            <p className="text-[11px] leading-relaxed">{trace?.reason}</p>
          </div>
        ) : (
          <>
            {/* Playback controls */}
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-3 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span className="font-mono">
                  Step {stepIndex + 1} / {total}
                </span>
                <span className="font-mono">Line {currentStep?.line}</span>
              </div>

              <input
                type="range"
                min={0}
                max={Math.max(0, total - 1)}
                value={stepIndex}
                aria-label="Execution timeline"
                onChange={(e) => {
                  setPlaying(false);
                  setStepIndex(Number(e.target.value));
                }}
                className="w-full accent-accent-600"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setStepIndex(0);
                    }}
                    aria-label="Reset trace"
                    className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={stepIndex === 0}
                    onClick={() => {
                      setPlaying(false);
                      setStepIndex((i) => Math.max(0, i - 1));
                    }}
                    aria-label="Previous step"
                    className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (stepIndex >= total - 1) setStepIndex(0);
                      setPlaying((p) => !p);
                    }}
                    aria-label={playing ? 'Pause trace' : 'Play trace'}
                    className="px-2.5 py-1.5 rounded bg-accent-600 hover:bg-accent-500 text-white text-xs inline-flex items-center gap-1"
                  >
                    {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    {playing ? 'Pause' : 'Play'}
                  </button>
                  <button
                    type="button"
                    disabled={stepIndex >= total - 1}
                    onClick={() => {
                      setPlaying(false);
                      setStepIndex((i) => Math.min(total - 1, i + 1));
                    }}
                    aria-label="Next step"
                    className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-35"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>

                <select
                  aria-label="Playback speed"
                  value={speedMs}
                  onChange={(e) => setSpeedMs(Number(e.target.value))}
                  className="text-[11px] rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-1.5 py-1"
                >
                  <option value={1100}>0.5x</option>
                  <option value={650}>1x</option>
                  <option value={300}>2x</option>
                </select>
              </div>
            </div>

            {currentStep && (
              <>
                {/* Current explanation */}
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
                    Current Step
                  </div>
                  <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 space-y-1.5">
                    <code className="block text-[11px] font-mono text-accent-600 dark:text-accent-300 break-words">
                      {currentStep.statement}
                    </code>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {currentStep.explanation}
                    </p>
                  </div>
                </div>

                {/* Variables */}
                <div className="space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
                    Variables
                  </div>
                  <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800">
                    {Object.entries(currentStep.variables).map(([name, value]) => {
                      const changed = currentStep.changedVars.includes(name);
                      const prev = currentStep.prevVariables[name];
                      return (
                        <div
                          key={name}
                          className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono ${
                            changed ? 'bg-accent-500/10' : ''
                          }`}
                        >
                          <span className="text-zinc-700 dark:text-zinc-300 font-medium">{name}</span>
                          <span className="text-right truncate max-w-[180px]">
                            {changed && prev !== undefined && (
                              <span className="text-zinc-400 line-through mr-1.5">{prev}</span>
                            )}
                            <span className={changed ? 'text-accent-600 dark:text-accent-300 font-semibold' : 'text-zinc-600 dark:text-zinc-400'}>
                              {value}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Output so far */}
                <div className="space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">
                    Output So Far
                  </div>
                  <pre className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-2.5 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 min-h-[44px] whitespace-pre-wrap">
                    {currentStep.outputSoFar.length > 0
                      ? currentStep.outputSoFar.join('\n')
                      : '(No output yet)'}
                  </pre>
                </div>
              </>
            )}

            {trace.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1 text-[11px] text-amber-800 dark:text-amber-200">
                <div className="font-medium">Tracer notes</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {trace.warnings.slice(0, 4).map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
