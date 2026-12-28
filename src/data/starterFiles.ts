import { WorkspaceFile } from '../types/workspace';
import { detectLanguageByFilename } from '../utils/languages';

const makeFile = (id: string, name: string, content: string): WorkspaceFile => {
  const lang = detectLanguageByFilename(name);
  return {
    id,
    name,
    path: name,
    content,
    savedContent: content,
    languageId: lang.id,
    monacoLanguage: lang.monacoLanguage,
    extension: lang.extensions[0] ?? '',
    updatedAt: Date.now(),
    origin: 'starter',
  };
};

export const STARTER_FILES: WorkspaceFile[] = [
  makeFile(
    'starter-js-flow',
    'welcome.js',
    `// Welcome to ZENBYTE AI — Intelligent Visual Compiler & Coding Workspace
// Try pressing Run (F5) to execute safely in a browser Web Worker,
// or open Visualize to step through variables and loop iterations.

const numbers = [3, 6, 9, 12, 15];
let total = 0;

for (let i = 0; i < numbers.length; i++) {
  total += numbers[i];
  console.log("index:", i, "value:", numbers[i], "total:", total);
}

console.log("Final Total:", total);
`
  ),
  makeFile(
    'starter-py-demo',
    'main.py',
    `# ZENBYTE AI — Python Example
# Note: Python editing & syntax highlighting are ready.
# Isolated server-side execution will be enabled in a later milestone.

def binary_search(nums, target):
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1

if __name__ == "__main__":
    data = [2, 5, 8, 12, 16, 23, 38, 56]
    print("Index of 23:", binary_search(data, 23))
`
  ),
  makeFile(
    'starter-java-demo',
    'Main.java',
    `// ZENBYTE AI — Java Example
// Rule: A public class must match the exact filename (Main.java).
public class Main {
    public static void main(String[] args) {
        int[] values = {4, 8, 15, 16, 23, 42};
        int sum = 0;
        for (int v : values) {
            sum += v;
        }
        System.out.println("Sum: " + sum);
    }
}
`
  ),
  makeFile(
    'starter-html-demo',
    'index.html',
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>ZENBYTE AI Web Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      font-family: Inter, system-ui, sans-serif;
      background: #09090b;
      color: #f4f4f5;
    }
    .panel {
      width: 340px;
      padding: 24px;
      border-radius: 12px;
      border: 1px solid #27272a;
      background: #18181b;
    }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 13px; color: #a1a1aa; margin: 0 0 16px; }
    button {
      width: 100%;
      padding: 10px 14px;
      border: 0;
      border-radius: 8px;
      background: #6366f1;
      color: #ffffff;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #4f46e5; }
  </style>
</head>
<body>
  <main class="panel">
    <h1>Sandboxed Live Preview</h1>
    <p id="msg">Click below to test DOM interaction inside the isolated iframe.</p>
    <button id="action">Increment Counter (0)</button>
  </main>
  <script>
    let count = 0;
    const btn = document.getElementById("action");
    const msg = document.getElementById("msg");
    btn.addEventListener("click", () => {
      count += 1;
      btn.textContent = "Increment Counter (" + count + ")";
      msg.textContent = "Preview is interactive. Count is now " + count + ".";
    });
  </script>
</body>
</html>
`
  ),
];
