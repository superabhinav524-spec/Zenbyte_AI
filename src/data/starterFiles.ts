import type { WorkspaceFile } from '../types/workspace.ts';
import { detectLanguageByFilename } from '../utils/languages.ts';

const makeFile = (id: string, path: string, content: string): WorkspaceFile => {
  const name = path.split('/').pop() || path;
  const lang = detectLanguageByFilename(name);
  return {
    id,
    name,
    path,
    content,
    savedContent: content,
    languageId: lang.id,
    monacoLanguage: lang.monacoLanguage,
    extension: lang.extensions[0] ?? '',
    updatedAt: Date.now(),
    origin: 'starter',
  };
};

export interface ProjectTemplate {
  id: string;
  label: string;
  badge: string;
  description: string;
  files: () => WorkspaceFile[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'java-basic',
    label: 'Java',
    badge: 'Main.java',
    description: 'Single-file Java project with real javac + JVM execution.',
    files: () => [
      makeFile(
        `tpl-java-${Date.now()}`,
        'Main.java',
        `public class Main {
    public static void main(String[] args) {
        int sum = 0;
        for (int i = 1; i <= 5; i++) {
            sum += i;
            System.out.println("i = " + i + ", sum = " + sum);
        }
        System.out.println("Total: " + sum);
    }
}
`
      ),
    ],
  },
  {
    id: 'java-oop',
    label: 'Java OOP (Multi-File)',
    badge: 'Main.java + Student.java',
    description: 'Two-file Java project demonstrating cross-file classes and objects.',
    files: () => {
      const ts = Date.now();
      return [
        makeFile(
          `tpl-java-main-${ts}`,
          'Main.java',
          `public class Main {
    public static void main(String[] args) {
        Student s = new Student("Alex", 20);
        s.display();
    }
}
`
        ),
        makeFile(
          `tpl-java-student-${ts}`,
          'Student.java',
          `public class Student {
    String name;
    int age;

    Student(String name, int age) {
        this.name = name;
        this.age = age;
    }

    void display() {
        System.out.println(name);
        System.out.println(age);
    }
}
`
        ),
      ];
    },
  },
  {
    id: 'python-basic',
    label: 'Python',
    badge: 'main.py',
    description: 'Python 3 workspace with real interpreter execution and stdin.',
    files: () => [
      makeFile(
        `tpl-py-${Date.now()}`,
        'main.py',
        `def greet(name):
    print(f"Hello, {name}!")

greet("ZENBYTE AI")
for i in range(1, 4):
    print("Step:", i)
`
      ),
    ],
  },
  {
    id: 'c-basic',
    label: 'C',
    badge: 'main.c',
    description: 'Standard C workspace compiled with GCC.',
    files: () => [
      makeFile(
        `tpl-c-${Date.now()}`,
        'main.c',
        `#include <stdio.h>

int main(void) {
    int sum = 0;
    for (int i = 1; i <= 5; i++) {
        sum += i;
        printf("i = %d, sum = %d\\n", i, sum);
    }
    return 0;
}
`
      ),
    ],
  },
  {
    id: 'cpp-basic',
    label: 'C++',
    badge: 'main.cpp',
    description: 'Modern C++ workspace with STL support.',
    files: () => [
      makeFile(
        `tpl-cpp-${Date.now()}`,
        'main.cpp',
        `#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {2, 4, 6, 8};
    int sum = 0;
    for (int n : nums) sum += n;
    std::cout << "Sum: " << sum << std::endl;
    return 0;
}
`
      ),
    ],
  },
  {
    id: 'js-basic',
    label: 'JavaScript',
    badge: 'main.js',
    description: 'Isolated browser Web Worker JavaScript runner.',
    files: () => [
      makeFile(
        `tpl-js-${Date.now()}`,
        'main.js',
        `const numbers = [3, 6, 9, 12];
let total = 0;

for (let i = 0; i < numbers.length; i++) {
  total += numbers[i];
  console.log("index:", i, "total:", total);
}
`
      ),
    ],
  },
  {
    id: 'web-multi',
    label: 'Web Project',
    badge: 'HTML + 2 CSS + JS',
    description: 'Multi-file frontend project linking layout.css, theme.css, and script.js.',
    files: () => {
      const ts = Date.now();
      return [
        makeFile(
          `tpl-web-html-${ts}`,
          'index.html',
          `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ZENBYTE Web Project</title>
  <link rel="stylesheet" href="layout.css">
  <link rel="stylesheet" href="theme.css">
</head>
<body>
  <header class="navbar">
    <h1>My Website</h1>
  </header>

  <main class="container">
    <div class="card">
      <h2>Welcome</h2>
      <p>This page uses <strong>layout.css</strong> for spacing and <strong>theme.css</strong> for colors.</p>
      <button id="actionBtn" class="btn">Click Me</button>
    </div>
  </main>

  <script src="script.js"></script>
</body>
</html>
`
        ),
        makeFile(
          `tpl-web-layout-${ts}`,
          'layout.css',
          `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: Arial, sans-serif;
  line-height: 1.6;
}

.navbar {
  padding: 20px;
  text-align: center;
}

.container {
  max-width: 600px;
  margin: 40px auto;
  padding: 0 20px;
}

.card {
  padding: 24px;
  border-radius: 8px;
}

.btn {
  margin-top: 16px;
  padding: 10px 20px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}
`
        ),
        makeFile(
          `tpl-web-theme-${ts}`,
          'theme.css',
          `body {
  background-color: #f4f6f8;
  color: #333333;
}

.navbar {
  background-color: #1e293b;
  color: #ffffff;
}

.card {
  background-color: #ffffff;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.1);
}

.btn {
  background-color: #2563eb;
  color: #ffffff;
}

.btn:hover {
  background-color: #1d4ed8;
}
`
        ),
        makeFile(
          `tpl-web-js-${ts}`,
          'script.js',
          `const btn = document.getElementById("actionBtn");
let count = 0;

if (btn) {
  btn.addEventListener("click", () => {
    count += 1;
    btn.textContent = "Clicked " + count + " time(s)";
    console.log("Button clicked:", count);
  });
}
`
        ),
      ];
    },
  },
];

export const STARTER_FILES: WorkspaceFile[] = PROJECT_TEMPLATES[0].files();
