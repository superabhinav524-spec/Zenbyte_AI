export type ThemeMode = 'dark' | 'light';

export type ExecutionSupport = 'sandbox' | 'remote' | 'preview' | 'validate' | 'edit-only';

export type RightDrawerMode = 'none' | 'visualize' | 'assistant';

export type ExplanationMode =
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Simple English'
  | 'Hindi'
  | 'Hinglish';

export interface WorkspaceFile {
  id: string;
  name: string;
  path: string;
  content: string;
  savedContent: string;
  languageId: string;
  monacoLanguage: string;
  extension: string;
  updatedAt: number;
  origin: 'starter' | 'created' | 'imported';
}

export interface ClosedTabEntry {
  fileId: string;
  name: string;
  extension: string;
  closedAt: number;
}

export interface DiagnosticItem {
  id: string;
  fileName: string;
  line: number;
  column: number;
  severity: 'error' | 'warning';
  category: string;
  message: string;
  raw: string;
}

export interface ExecutionRecord {
  id: string;
  fileName: string;
  languageLabel: string;
  status: 'success' | 'error' | 'timeout' | 'unsupported' | 'preview';
  stdout: string;
  stderr: string;
  compileOutput?: string;
  diagnostics?: DiagnosticItem[];
  durationMs: number;
  exitCode: number | null;
  previewHtml?: string;
  previewKind?: 'html' | 'markdown' | 'csv';
  timestamp: number;
  note?: string;
  runtimeSource?: 'local-worker' | 'remote-sandbox' | 'browser-preview' | 'local-validator';
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'loading' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

export type FlowEventType =
  | 'start'
  | 'line'
  | 'var_create'
  | 'var_update'
  | 'output'
  | 'condition'
  | 'loop'
  | 'call'
  | 'return'
  | 'error'
  | 'complete';

export interface FlowStep {
  index: number;
  fileName?: string;
  line: number;
  eventType: FlowEventType;
  statement: string;
  explanation: string;
  variables: Record<string, string>;
  prevVariables: Record<string, string>;
  changedVars: string[];
  outputSoFar: string[];
  callStack?: string[];
  iteration?: { label: string; value: number };
}

export interface FlowTraceResult {
  supported: boolean;
  steps: FlowStep[];
  reason?: string;
  warnings: string[];
}

export interface CursorPosition {
  line: number;
  column: number;
}

export interface WorkspaceSnapshot {
  version: 2;
  files: WorkspaceFile[];
  folders: string[];
  openTabIds: string[];
  activeTabId: string | null;
  recentFileIds: string[];
  closedTabs: ClosedTabEntry[];
  theme: ThemeMode;
  fontSize: number;
  stdin: string;
  aiLanguage: ExplanationMode;
  selectedTemplateId?: string;
  savedAt: number;
}
