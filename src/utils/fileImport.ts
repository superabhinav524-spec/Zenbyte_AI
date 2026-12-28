import { isRecognizedExtension, extractExtension, detectLanguageByFilename } from './languages.ts';
import type { WorkspaceFile } from '../types/workspace.ts';

export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per file
export const MAX_IMPORT_BATCH = 20;

export type DuplicateResolution = 'skip' | 'rename' | 'replace';

export interface ImportCandidate {
  id: string;
  originalName: string;
  targetName: string;
  sizeBytes: number;
  content: string;
  languageLabel: string;
  extension: string;
  status: 'ready' | 'duplicate' | 'error';
  error?: string;
  resolution: DuplicateResolution;
}

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const suggestUniqueName = (fileName: string, existingNames: Set<string>): string => {
  const lowerExisting = new Set(Array.from(existingNames).map((n) => n.toLowerCase()));
  if (!lowerExisting.has(fileName.toLowerCase())) return fileName;

  const ext = extractExtension(fileName);
  const base = ext ? fileName.slice(0, -ext.length) : fileName;

  let counter = 1;
  while (counter < 999) {
    const candidate = `${base} (${counter})${ext}`;
    if (!lowerExisting.has(candidate.toLowerCase())) return candidate;
    counter++;
  }
  return `${base}-${Date.now()}${ext}`;
};

export const isLikelyBinary = (content: string): boolean => {
  const sample = content.slice(0, 2000);
  if (sample.includes('\u0000')) return true;
  let suspicious = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if ((code < 9 || (code > 13 && code < 32)) && code !== 27) {
      suspicious++;
    }
  }
  return sample.length > 0 && suspicious / sample.length > 0.1;
};

export const validateAndPrepareFile = async (
  file: File,
  existingNames: Set<string>
): Promise<ImportCandidate> => {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ext = extractExtension(file.name);
  const lang = detectLanguageByFilename(file.name);

  if (ext === '.zip') {
    return {
      id,
      originalName: file.name,
      targetName: file.name,
      sizeBytes: file.size,
      content: '',
      languageLabel: 'ZIP Archive',
      extension: ext,
      status: 'error',
      error: 'Safe ZIP archive inspection is scheduled for a future milestone. Extract and import individual text files for now.',
      resolution: 'skip',
    };
  }

  if (!isRecognizedExtension(file.name)) {
    return {
      id,
      originalName: file.name,
      targetName: file.name,
      sizeBytes: file.size,
      content: '',
      languageLabel: ext ? ext.toUpperCase() : 'Unknown',
      extension: ext,
      status: 'error',
      error: `Unsupported file type "${ext || '(none)'}". Import a recognized source, config, or text file.`,
      resolution: 'skip',
    };
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      id,
      originalName: file.name,
      targetName: file.name,
      sizeBytes: file.size,
      content: '',
      languageLabel: lang.label,
      extension: ext,
      status: 'error',
      error: `File exceeds the 2 MB limit (${formatBytes(file.size)}).`,
      resolution: 'skip',
    };
  }

  try {
    const content = await file.text();
    if (isLikelyBinary(content)) {
      return {
        id,
        originalName: file.name,
        targetName: file.name,
        sizeBytes: file.size,
        content: '',
        languageLabel: lang.label,
        extension: ext,
        status: 'error',
        error: 'File appears to contain binary data and cannot be imported as text.',
        resolution: 'skip',
      };
    }

    const lowerExisting = new Set(Array.from(existingNames).map((n) => n.toLowerCase()));
    const isDuplicate = lowerExisting.has(file.name.toLowerCase());

    return {
      id,
      originalName: file.name,
      targetName: isDuplicate ? suggestUniqueName(file.name, existingNames) : file.name,
      sizeBytes: file.size,
      content,
      languageLabel: lang.label,
      extension: ext,
      status: isDuplicate ? 'duplicate' : 'ready',
      resolution: isDuplicate ? 'rename' : 'replace',
    };
  } catch {
    return {
      id,
      originalName: file.name,
      targetName: file.name,
      sizeBytes: file.size,
      content: '',
      languageLabel: lang.label,
      extension: ext,
      status: 'error',
      error: 'Unable to read this file. It may be locked or unreadable.',
      resolution: 'skip',
    };
  }
};

export const downloadTextFile = (fileName: string, content: string, mimeType = 'text/plain;charset=utf-8'): void => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 500);
};

export const exportWorkspaceJson = (files: WorkspaceFile[]): void => {
  const payload = {
    application: 'ZENBYTE AI',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    files: files.map((f) => ({
      name: f.name,
      path: f.path,
      languageId: f.languageId,
      content: f.content,
    })),
  };
  downloadTextFile(
    `zenbyte-workspace-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
};
