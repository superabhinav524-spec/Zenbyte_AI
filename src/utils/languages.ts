import type { ExecutionSupport } from '../types/workspace.ts';

export interface LanguageSpec {
  id: string;
  label: string;
  extensions: string[];
  monacoLanguage: string;
  executionSupport: ExecutionSupport;
  executionLabel: string;
  exampleFilename: string;
  description: string;
  namingRule?: string;
  starterTemplate: (fileName: string) => string;
}

const getBaseClassName = (fileName: string): string => {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_]/g, '');
  if (!base) return 'Main';
  const normalized = /^[0-9]/.test(base) ? `Class${base}` : base;
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

export const LANGUAGE_SPECS: LanguageSpec[] = [
  {
    id: 'javascript',
    label: 'JavaScript',
    extensions: ['.js'],
    monacoLanguage: 'javascript',
    executionSupport: 'sandbox',
    executionLabel: 'Runs in browser sandbox',
    exampleFilename: 'script.js',
    description: 'General-purpose scripting for web and Node.js. Executes safely in a sandboxed browser Web Worker.',
    starterTemplate: () => `// ZENBYTE AI — JavaScript Sandbox
const numbers = [4, 2, 7, 1, 9];
let sum = 0;

for (let i = 0; i < numbers.length; i++) {
  sum += numbers[i];
  console.log(\`Step \${i}: added \${numbers[i]}, sum = \${sum}\`);
}

console.log("Final sum:", sum);
`,
  },
  {
    id: 'python',
    label: 'Python',
    extensions: ['.py'],
    monacoLanguage: 'python',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (no runtime in M1)',
    exampleFilename: 'main.py',
    description: 'Clean scripting, data analytics, and AI/ML language. Full syntax highlighting; isolated server runtime planned.',
    starterTemplate: () => `# ZENBYTE AI — Python Template
def main():
    values = [i * 2 for i in range(5)]
    print("Values:", values)

if __name__ == "__main__":
    main()
`,
  },
  {
    id: 'java',
    label: 'Java',
    extensions: ['.java'],
    monacoLanguage: 'java',
    executionSupport: 'sandbox',
    executionLabel: 'Runs in browser Java subset',
    exampleFilename: 'Main.java',
    description: 'Object-oriented JVM language. Core Java syntax (variables, loops, arrays, conditionals, static methods, System.out) runs in the browser subset runner.',
    namingRule: 'Tip: Standard Java compilers require a public class name to match the filename (e.g. Main.java), though any valid .java filename works here.',
    starterTemplate: (fileName) => {
      const className = getBaseClassName(fileName);
      return `// ZENBYTE AI — Java Template
public class ${className} {
    public static void main(String[] args) {
        int sum = 0;
        for (int i = 1; i <= 5; i++) {
            sum += i;
            System.out.println("i = " + i + ", sum = " + sum);
        }
        System.out.println("Total: " + sum);
    }
}
`;
    },
  },
  {
    id: 'c',
    label: 'C',
    extensions: ['.c'],
    monacoLanguage: 'c',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (no compiler in M1)',
    exampleFilename: 'main.c',
    description: 'Systems programming language. Full syntax highlighting; isolated compiler planned.',
    starterTemplate: () => `// ZENBYTE AI — C Template
#include <stdio.h>

int main(void) {
    int sum = 0;
    for (int i = 1; i <= 5; i++) {
        sum += i;
        printf("i = %d, sum = %d\\n", i, sum);
    }
    return 0;
}
`,
  },
  {
    id: 'cpp',
    label: 'C++',
    extensions: ['.cpp'],
    monacoLanguage: 'cpp',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (no compiler in M1)',
    exampleFilename: 'solution.cpp',
    description: 'High-performance language commonly used in DSA and systems engineering.',
    starterTemplate: () => `// ZENBYTE AI — C++ Template
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {2, 4, 6, 8};
    int sum = 0;
    for (int n : nums) {
        sum += n;
    }
    std::cout << "Sum: " << sum << std::endl;
    return 0;
}
`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    extensions: ['.ts'],
    monacoLanguage: 'typescript',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (transpiler planned)',
    exampleFilename: 'app.ts',
    description: 'Statically typed superset of JavaScript with editor IntelliSense.',
    starterTemplate: () => `// ZENBYTE AI — TypeScript Template
interface Task {
  id: number;
  title: string;
  done: boolean;
}

const tasks: Task[] = [
  { id: 1, title: "Design workspace", done: true },
  { id: 2, title: "Trace algorithm", done: false },
];

console.log(tasks.filter((t) => !t.done));
`,
  },
  {
    id: 'react-jsx',
    label: 'React (JSX)',
    extensions: ['.jsx'],
    monacoLanguage: 'javascript',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (bundler planned)',
    exampleFilename: 'App.jsx',
    description: 'React UI component using JavaScript XML syntax.',
    namingRule: 'Component filenames conventionally use PascalCase (e.g., App.jsx).',
    starterTemplate: (fileName) => {
      const comp = getBaseClassName(fileName);
      return `import React, { useState } from "react";

export default function ${comp}() {
  const [count, setCount] = useState(0);

  return (
    <button onClick={() => setCount((c) => c + 1)}>
      Clicked {count} times
    </button>
  );
}
`;
    },
  },
  {
    id: 'react-tsx',
    label: 'React (TSX)',
    extensions: ['.tsx'],
    monacoLanguage: 'typescript',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (bundler planned)',
    exampleFilename: 'App.tsx',
    description: 'Typed React component with TypeScript checking in the editor.',
    namingRule: 'Component filenames conventionally use PascalCase (e.g., App.tsx).',
    starterTemplate: (fileName) => {
      const comp = getBaseClassName(fileName);
      return `import React, { useState } from "react";

interface ${comp}Props {
  title?: string;
}

export default function ${comp}({ title = "ZENBYTE AI" }: ${comp}Props) {
  const [count, setCount] = useState<number>(0);

  return (
    <section>
      <h1>{title}</h1>
      <button onClick={() => setCount((c) => c + 1)}>Count: {count}</button>
    </section>
  );
}
`;
    },
  },
  {
    id: 'html',
    label: 'HTML',
    extensions: ['.html'],
    monacoLanguage: 'html',
    executionSupport: 'preview',
    executionLabel: 'Live sandboxed preview',
    exampleFilename: 'index.html',
    description: 'Web document markup. Renders safely inside an isolated iframe preview.',
    starterTemplate: () => `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>ZENBYTE AI Preview</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      font-family: Inter, system-ui, sans-serif;
      background: #09090b;
      color: #f4f4f5;
    }
    .card {
      padding: 2rem;
      border: 1px solid #27272a;
      border-radius: 12px;
      text-align: center;
      max-width: 360px;
    }
    button {
      margin-top: 1rem;
      padding: 0.55rem 1.1rem;
      background: #6366f1;
      color: #fff;
      border: 0;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 500;
    }
  </style>
</head>
<body>
  <div class="card">
    <h2>ZENBYTE AI Live Preview</h2>
    <p id="status">Edit HTML, CSS, or JS and press Run.</p>
    <button id="btn">Test Interaction</button>
  </div>
  <script>
    let clicks = 0;
    document.getElementById("btn").addEventListener("click", () => {
      clicks++;
      document.getElementById("status").textContent = "Clicked " + clicks + " time(s).";
      console.log("Button clicked:", clicks);
    });
  </script>
</body>
</html>
`,
  },
  {
    id: 'css',
    label: 'CSS',
    extensions: ['.css'],
    monacoLanguage: 'css',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (link inside HTML)',
    exampleFilename: 'style.css',
    description: 'Stylesheet language for web layout, colors, and responsive typography.',
    starterTemplate: () => `/* ZENBYTE AI — Stylesheet */
:root {
  --accent: #6366f1;
  --surface: #09090b;
  --text: #f4f4f5;
}

body {
  margin: 0;
  font-family: Inter, system-ui, sans-serif;
  background: var(--surface);
  color: var(--text);
}
`,
  },
  {
    id: 'sql',
    label: 'SQL',
    extensions: ['.sql'],
    monacoLanguage: 'sql',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only (database runtime planned)',
    exampleFilename: 'query.sql',
    description: 'Structured Query Language for relational databases.',
    starterTemplate: () => `-- ZENBYTE AI — SQL Template
CREATE TABLE students (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  score INTEGER NOT NULL
);

INSERT INTO students (id, name, score) VALUES
  (1, 'Aarav', 92),
  (2, 'Diya', 88);

SELECT name, score
FROM students
WHERE score >= 85
ORDER BY score DESC;
`,
  },
  {
    id: 'json',
    label: 'JSON',
    extensions: ['.json'],
    monacoLanguage: 'json',
    executionSupport: 'validate',
    executionLabel: 'Validates JSON syntax',
    exampleFilename: 'data.json',
    description: 'Structured data interchange format. Press Run to validate syntax and inspect keys.',
    starterTemplate: () => `{
  "workspace": "ZENBYTE AI",
  "version": "0.1.0",
  "features": ["editor", "safe-sandbox", "zenbyte-flow"]
}
`,
  },
  {
    id: 'markdown',
    label: 'Markdown',
    extensions: ['.md'],
    monacoLanguage: 'markdown',
    executionSupport: 'preview',
    executionLabel: 'Renders text preview',
    exampleFilename: 'README.md',
    description: 'Lightweight markup language for documentation and notes.',
    starterTemplate: () => `# Project Notes

Welcome to **ZENBYTE AI**.

- Edit code with Monaco Editor
- Import local files safely
- Run JavaScript in an isolated browser sandbox
`,
  },
  {
    id: 'csv',
    label: 'CSV',
    extensions: ['.csv'],
    monacoLanguage: 'plaintext',
    executionSupport: 'preview',
    executionLabel: 'Previews as table',
    exampleFilename: 'dataset.csv',
    description: 'Comma-separated tabular data. Press Run to preview rows as a table.',
    starterTemplate: () => `name,language,score
Aarav,Python,94
Diya,JavaScript,91
Rohan,Java,88
`,
  },
  {
    id: 'yaml',
    label: 'YAML',
    extensions: ['.yaml', '.yml'],
    monacoLanguage: 'yaml',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only',
    exampleFilename: 'config.yaml',
    description: 'Human-readable configuration format used in CI/CD and containers.',
    starterTemplate: () => `project: zenbyte-ai
environment: development
editor:
  theme: dark
  tabSize: 2
`,
  },
  {
    id: 'ipynb',
    label: 'Jupyter Notebook',
    extensions: ['.ipynb'],
    monacoLanguage: 'json',
    executionSupport: 'validate',
    executionLabel: 'Validates notebook JSON',
    exampleFilename: 'notebook.ipynb',
    description: 'JSON-based notebook document. Editable as structured JSON; cell execution not enabled.',
    starterTemplate: () => JSON.stringify(
      {
        cells: [
          {
            cell_type: 'markdown',
            metadata: {},
            source: ['# ZENBYTE AI Notebook\n'],
          },
          {
            cell_type: 'code',
            execution_count: null,
            metadata: {},
            outputs: [],
            source: ['print("Hello from notebook JSON")\n'],
          },
        ],
        metadata: {
          kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
        },
        nbformat: 4,
        nbformat_minor: 5,
      },
      null,
      2
    ),
  },
  {
    id: 'plaintext',
    label: 'Plain Text',
    extensions: ['.txt'],
    monacoLanguage: 'plaintext',
    executionSupport: 'edit-only',
    executionLabel: 'Editor only',
    exampleFilename: 'notes.txt',
    description: 'Plain unformatted text file for notes, inputs, or documentation.',
    starterTemplate: () => `ZENBYTE AI notes\n`,
  },
];

export const RECOGNIZED_EXTENSIONS: string[] = Array.from(
  new Set(LANGUAGE_SPECS.flatMap((spec) => spec.extensions))
);

export const extractExtension = (fileName: string): string => {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return '';
  return trimmed.slice(lastDot).toLowerCase();
};

export const detectLanguageByFilename = (fileName: string): LanguageSpec => {
  const ext = extractExtension(fileName);
  const found = LANGUAGE_SPECS.find((spec) => spec.extensions.includes(ext));
  return found ?? LANGUAGE_SPECS.find((spec) => spec.id === 'plaintext')!;
};

export const isRecognizedExtension = (fileName: string): boolean => {
  const ext = extractExtension(fileName);
  return ext !== '' && RECOGNIZED_EXTENSIONS.includes(ext);
};

export const validateFileName = (fileName: string): { valid: boolean; error?: string; warning?: string } => {
  const trimmed = fileName.trim();
  if (!trimmed) {
    return { valid: false, error: 'Enter a filename (for example, main.py or script.js).' };
  }
  if (/[\\/:*?"<>|]/.test(trimmed)) {
    return { valid: false, error: 'Filename cannot contain \\ / : * ? " < > | characters.' };
  }
  if (trimmed.length > 120) {
    return { valid: false, error: 'Filename must be 120 characters or fewer.' };
  }
  if (trimmed === '.' || trimmed === '..' || trimmed.endsWith('.')) {
    return { valid: false, error: 'Filename cannot end with a dot.' };
  }

  const ext = extractExtension(trimmed);
  if (!ext) {
    return {
      valid: true,
      warning: 'No extension detected — file will open as Plain Text.',
    };
  }
  if (!RECOGNIZED_EXTENSIONS.includes(ext)) {
    return {
      valid: true,
      warning: `Extension "${ext}" is not in the standard list — file will open as Plain Text.`,
    };
  }
  if (ext === '.java') {
    const base = trimmed.slice(0, -5);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(base) || base[0] !== base[0].toUpperCase()) {
      return {
        valid: true,
        warning: 'Tip: Standard javac prefers PascalCase class names (e.g., Main.java), but this filename is allowed here.',
      };
    }
  }
  return { valid: true };
};
