export type ThemeMode = 'dark' | 'light';

export type ExecutionSupport = 'sandbox' | 'preview' | 'validate' | 'edit-only';

export type RightDrawerMode = 'none' | 'visualize' | 'assistant';

export type ExplanationMode =
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Simple English'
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

export interface ExecutionRecord {
  id: string;
  fileName: string;
  languageLabel: string;
  status: 'success' | 'error' | 'timeout' | 'unsupported' | 'preview';
  stdout: string;
  stderr: string;
  durationMs: number;
  exitCode: number | null;
  previewHtml?: string;
  previewKind?: 'html' | 'markdown' | 'csv';
  timestamp: number;
  note?: string;
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'loading' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

export interface FlowStep {
  index: number;
  line: number;
  statement: string;
  explanation: string;
  variables: Record<string, string>;
  prevVariables: Record<string, string>;
  changedVars: string[];
  outputSoFar: string[];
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
  version: 1;
  files: WorkspaceFile[];
  openTabIds: string[];
  activeTabId: string | null;
  recentFileIds: string[];
  closedTabs: ClosedTabEntry[];
  theme: ThemeMode;
  fontSize: number;
  savedAt: number;
}
