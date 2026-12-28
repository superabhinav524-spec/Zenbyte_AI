import type { ExecutionRecord, ExplanationMode, WorkspaceFile } from '../types/workspace.ts';

export type VoiceLanguage = 'en-IN' | 'hi-IN';

export interface AIRequestContext {
  prompt: string;
  mode: ExplanationMode;
  voiceLang: VoiceLanguage;
  activeFile: WorkspaceFile | null;
  selectedCode: string;
  latestResult: ExecutionRecord | null;
  geminiApiKey?: string;
}

export interface AIResponse {
  text: string;
  speechText: string;
  source: 'gemini' | 'local';
  suggestedCode?: string;
  suggestedLabel?: string;
  errorNote?: string;
}

type TargetLang = 'java' | 'python' | 'c' | 'cpp' | 'javascript' | 'typescript' | 'html' | 'sql';

const stripMarkdownForSpeech = (md: string): string => {
  return md
    .replace(/```[\s\S]*?```/g, ' Here is the code example. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const detectRequestedLanguage = (q: string, activeFile: WorkspaceFile | null): TargetLang => {
  if (/\bjava\b/.test(q) && !/\bjavascript\b/.test(q)) return 'java';
  if (/\b(python|py)\b/.test(q)) return 'python';
  if (/\b(c\+\+|cpp)\b/.test(q)) return 'cpp';
  if (/\bc\b/.test(q) || /\bc language\b|\bc program\b/.test(q)) return 'c';
  if (/\b(javascript|js|node)\b/.test(q)) return 'javascript';
  if (/\b(typescript|ts)\b/.test(q)) return 'typescript';
  if (/\b(html|webpage|website)\b/.test(q)) return 'html';
  if (/\bsql\b/.test(q)) return 'sql';

  const active = activeFile?.languageId;
  if (
    active === 'java' ||
    active === 'python' ||
    active === 'c' ||
    active === 'cpp' ||
    active === 'javascript' ||
    active === 'typescript' ||
    active === 'html' ||
    active === 'sql'
  ) {
    return active;
  }
  return 'python';
};

interface ProgramRecipe {
  match: RegExp;
  title: string;
  explainEn: string;
  explainHi: string;
  code: Partial<Record<TargetLang, string>>;
}

const PROGRAM_RECIPES: ProgramRecipe[] = [
  {
    match: /\b(add|sum|plus|addition)\b.*\b(two|2)\b|\b(two|2)\b.*\b(numbers?|nums?|integers?)\b/,
    title: 'Add Two Numbers',
    explainEn:
      'Declare two integer variables (`a` and `b`), store their sum in `sum = a + b`, and print the result.',
    explainHi:
      'Do integer variables (`a` aur `b`) banayein, unka sum `sum = a + b` mein store karein, aur result print karein.',
    code: {
      java: `public class Main {
    public static void main(String[] args) {
        int a = 12;
        int b = 8;
        int sum = a + b;
        System.out.println("Sum = " + sum);
    }
}`,
      python: `a = 12
b = 8
total = a + b
print("Sum =", total)`,
      c: `#include <stdio.h>

int main(void) {
    int a = 12, b = 8;
    int sum = a + b;
    printf("Sum = %d\\n", sum);
    return 0;
}`,
      cpp: `#include <iostream>

int main() {
    int a = 12, b = 8;
    int sum = a + b;
    std::cout << "Sum = " << sum << std::endl;
    return 0;
}`,
      javascript: `const a = 12;
const b = 8;
const sum = a + b;
console.log("Sum =", sum);`,
      typescript: `const a: number = 12;
const b: number = 8;
const sum: number = a + b;
console.log("Sum =", sum);`,
    },
  },
  {
    match: /\b(even|odd)\b/,
    title: 'Check Even or Odd',
    explainEn:
      'Use the modulo operator (`% 2`). If `n % 2 == 0`, the number is even; otherwise it is odd.',
    explainHi:
      'Modulo operator (`% 2`) use karein. Agar `n % 2 == 0` hai toh number Even hai, warna Odd hai.',
    code: {
      java: `public class Main {
    public static void main(String[] args) {
        int n = 15;
        if (n % 2 == 0) {
            System.out.println(n + " is Even");
        } else {
            System.out.println(n + " is Odd");
        }
    }
}`,
      python: `n = 15
if n % 2 == 0:
    print(n, "is Even")
else:
    print(n, "is Odd")`,
      c: `#include <stdio.h>

int main(void) {
    int n = 15;
    if (n % 2 == 0)
        printf("%d is Even\\n", n);
    else
        printf("%d is Odd\\n", n);
    return 0;
}`,
      cpp: `#include <iostream>

int main() {
    int n = 15;
    std::cout << n << (n % 2 == 0 ? " is Even" : " is Odd") << std::endl;
    return 0;
}`,
      javascript: `const n = 15;
console.log(n % 2 === 0 ? \`\${n} is Even\` : \`\${n} is Odd\`);`,
    },
  },
  {
    match: /\bprime\b/,
    title: 'Check Prime Number',
    explainEn:
      'Check divisibility from `2` up to `sqrt(n)`. If any number divides `n` evenly, it is not prime.',
    explainHi:
      '`2` se `sqrt(n)` tak divide karke check karein. Agar koi bhi number `n` ko divide kar de, toh woh prime nahi hai.',
    code: {
      java: `public class Main {
    public static void main(String[] args) {
        int n = 29;
        boolean isPrime = n > 1;
        for (int i = 2; i * i <= n; i++) {
            if (n % i == 0) {
                isPrime = false;
                break;
            }
        }
        System.out.println(n + (isPrime ? " is Prime" : " is Not Prime"));
    }
}`,
      python: `n = 29
is_prime = n > 1
for i in range(2, int(n ** 0.5) + 1):
    if n % i == 0:
        is_prime = False
        break
print(n, "is Prime" if is_prime else "is Not Prime")`,
      javascript: `const n = 29;
let isPrime = n > 1;
for (let i = 2; i * i <= n; i++) {
  if (n % i === 0) {
    isPrime = false;
    break;
  }
}
console.log(n, isPrime ? "is Prime" : "is Not Prime");`,
    },
  },
  {
    match: /\bfactorial\b/,
    title: 'Factorial of a Number',
    explainEn:
      'Multiply numbers from `1` to `n` in a loop (or recursively). Time complexity is `O(n)`.',
    explainHi:
      '`1` se `n` tak sabhi numbers ko loop mein multiply karein. Iski time complexity `O(n)` hoti hai.',
    code: {
      java: `public class Main {
    public static void main(String[] args) {
        int n = 5;
        long fact = 1;
        for (int i = 2; i <= n; i++) {
            fact *= i;
        }
        System.out.println("Factorial = " + fact);
    }
}`,
      python: `n = 5
fact = 1
for i in range(2, n + 1):
    fact *= i
print("Factorial =", fact)`,
      javascript: `const n = 5;
let fact = 1;
for (let i = 2; i <= n; i++) {
  fact *= i;
}
console.log("Factorial =", fact);`,
    },
  },
  {
    match: /\bfibonacci\b/,
    title: 'Fibonacci Series',
    explainEn:
      'Start with `a = 0, b = 1` and repeatedly compute `next = a + b`, shifting `a = b` and `b = next`.',
    explainHi:
      '`a = 0, b = 1` se start karein aur har step par `next = a + b` nikal kar `a = b` aur `b = next` update karein.',
    code: {
      java: `public class Main {
    public static void main(String[] args) {
        int n = 8, a = 0, b = 1;
        for (int i = 0; i < n; i++) {
            System.out.print(a + " ");
            int next = a + b;
            a = b;
            b = next;
        }
    }
}`,
      python: `n = 8
a, b = 0, 1
for _ in range(n):
    print(a, end=" ")
    a, b = b, a + b`,
      javascript: `let n = 8, a = 0, b = 1;
const seq = [];
for (let i = 0; i < n; i++) {
  seq.push(a);
  [a, b] = [b, a + b];
}
console.log(seq.join(" "));`,
    },
  },
  {
    match: /\b(reverse|palindrome)\b/,
    title: 'Reverse String / Palindrome Check',
    explainEn:
      'Compare characters from both ends moving inward (`left` and `right` pointers) in `O(n)` time.',
    explainHi:
      'Start aur end dono taraf se pointers (`left` aur `right`) compare karein. Time complexity `O(n)` hai.',
    code: {
      java: `public class Main {
    public static void main(String[] args) {
        String s = "level";
        String rev = new StringBuilder(s).reverse().toString();
        System.out.println("Reversed: " + rev);
        System.out.println("Palindrome: " + s.equals(rev));
    }
}`,
      python: `s = "level"
rev = s[::-1]
print("Reversed:", rev)
print("Palindrome:", s == rev)`,
      javascript: `const s = "level";
const rev = s.split("").reverse().join("");
console.log("Reversed:", rev);
console.log("Palindrome:", s === rev);`,
    },
  },
  {
    match: /\b(binary search)\b/,
    title: 'Binary Search',
    explainEn:
      'On a sorted array, compare `target` with `arr[mid]` and halve the search range each step (`O(log n)`).',
    explainHi:
      'Sorted array mein `arr[mid]` ko `target` se compare karein aur har step mein search range aadhi kar dein (`O(log n)`).',
    code: {
      java: `public class Main {
    static int binarySearch(int[] arr, int target) {
        int left = 0, right = arr.length - 1;
        while (left <= right) {
            int mid = left + (right - left) / 2;
            if (arr[mid] == target) return mid;
            if (arr[mid] < target) left = mid + 1;
            else right = mid - 1;
        }
        return -1;
    }

    public static void main(String[] args) {
        int[] nums = {2, 5, 8, 12, 16, 23, 38};
        System.out.println("Index: " + binarySearch(nums, 23));
    }
}`,
      python: `def binary_search(arr, target):
    left, right = 0, len(arr) - 1
    while left <= right:
        mid = (left + right) // 2
        if arr[mid] == target:
            return mid
        if arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1

print("Index:", binary_search([2, 5, 8, 12, 16, 23, 38], 23))`,
      javascript: `function binarySearch(arr, target) {
  let left = 0, right = arr.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}
console.log("Index:", binarySearch([2, 5, 8, 12, 16, 23, 38], 23));`,
    },
  },
  {
    match: /\b(bubble sort|sort)\b/,
    title: 'Bubble Sort',
    explainEn:
      'Repeatedly swap adjacent elements if they are in the wrong order until the array is sorted (`O(n^2)`).',
    explainHi:
      'Paas wale elements ko compare karke swap karein jab tak poora array sort na ho jaye (`O(n^2)`).',
    code: {
      java: `import java.util.Arrays;

public class Main {
    public static void main(String[] args) {
        int[] arr = {5, 1, 4, 2, 8};
        for (int i = 0; i < arr.length - 1; i++) {
            for (int j = 0; j < arr.length - 1 - i; j++) {
                if (arr[j] > arr[j + 1]) {
                    int tmp = arr[j];
                    arr[j] = arr[j + 1];
                    arr[j + 1] = tmp;
                }
            }
        }
        System.out.println(Arrays.toString(arr));
    }
}`,
      python: `arr = [5, 1, 4, 2, 8]
for i in range(len(arr) - 1):
    for j in range(len(arr) - 1 - i):
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]
print(arr)`,
      javascript: `const arr = [5, 1, 4, 2, 8];
for (let i = 0; i < arr.length - 1; i++) {
  for (let j = 0; j < arr.length - 1 - i; j++) {
    if (arr[j] > arr[j + 1]) {
      [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
    }
  }
}
console.log(arr);`,
    },
  },
  {
    match: /\bhello world\b|\bbasic\b.*\bprogram\b/,
    title: 'Hello World Program',
    explainEn: 'Minimal entry point program that prints a greeting to standard output.',
    explainHi: 'Ek basic starter program jo screen par greeting print karta hai.',
    code: {
      java: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from ZENBYTE AI!");
    }
}`,
      python: `print("Hello from ZENBYTE AI!")`,
      c: `#include <stdio.h>

int main(void) {
    printf("Hello from ZENBYTE AI!\\n");
    return 0;
}`,
      cpp: `#include <iostream>

int main() {
    std::cout << "Hello from ZENBYTE AI!" << std::endl;
    return 0;
}`,
      javascript: `console.log("Hello from ZENBYTE AI!");`,
    },
  },
];

const analyzeCodeStructure = (code: string) => {
  const lines = code.split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const forLoops = (code.match(/\bfor\s*\(|\bfor\s+\w+\s+in\b/g) || []).length;
  const whileLoops = (code.match(/\bwhile\s*[\s(]/g) || []).length;
  const functions = (code.match(/\bfunction\s+\w+|\bdef\s+\w+|=>|\b(?:public|private|static)\s+\w+\s+\w+\s*\(/g) || []).length;
  const conditionals = (code.match(/\bif\s*[\s(]/g) || []).length;
  const logs = (code.match(/console\.log|print\(|System\.out\.println|printf\(/g) || []).length;

  let maxDepth = 0;
  let currentDepth = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/\b(for|while)\b/.test(trimmed)) {
      currentDepth += 1;
      maxDepth = Math.max(maxDepth, currentDepth);
    }
    if (trimmed === '}' && currentDepth > 0) {
      currentDepth -= 1;
    }
  }

  return {
    totalLines: lines.length,
    nonEmptyLines: nonEmpty.length,
    forLoops,
    whileLoops,
    functions,
    conditionals,
    logs,
    loopDepth: Math.max(maxDepth, forLoops + whileLoops > 0 ? 1 : 0),
  };
};

const describeCodeDetails = (code: string, isHindi: boolean): string => {
  const lines = code.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const varNames = Array.from(
    new Set(
      Array.from(code.matchAll(/\b(?:let|const|var|int|double|float|String|boolean)\s+([A-Za-z_]\w*)/g)).map(
        (m) => m[1]
      )
    )
  ).slice(0, 6);
  const fnNames = Array.from(
    new Set(
      Array.from(code.matchAll(/\b(?:function|def|void|int|static\s+\w+)\s+([A-Za-z_]\w*)\s*\(/g)).map(
        (m) => m[1]
      )
    )
  ).slice(0, 5);
  const hasLoop = /\b(for|while)\b/.test(code);
  const hasReturn = /\breturn\b/.test(code);

  const parts: string[] = [];
  if (fnNames.length > 0) {
    parts.push(isHindi ? `- **Functions:** \`${fnNames.join('`, `')}\`` : `- **Functions:** \`${fnNames.join('`, `')}\``);
  }
  if (varNames.length > 0) {
    parts.push(isHindi ? `- **Variables:** \`${varNames.join('`, `')}\`` : `- **Variables:** \`${varNames.join('`, `')}\``);
  }
  if (hasLoop) {
    parts.push(
      isHindi
        ? '- **Loop Logic:** Code ek loop chala kar values ko step-by-step process karta hai.'
        : '- **Loop Logic:** Iterates through values step-by-step to compute the result.'
    );
  }
  if (hasReturn) {
    parts.push(isHindi ? '- **Return:** Function computed result return karta hai.' : '- **Return:** Returns the computed output from the function.');
  }
  if (parts.length === 0 && lines.length > 0) {
    parts.push(isHindi ? `- **First statement:** \`${lines[0]}\`` : `- **Entry statement:** \`${lines[0]}\``);
  }
  return parts.join('\n');
};

const addHelpfulComments = (code: string, languageId: string): string => {
  const commentPrefix = languageId === 'python' || languageId === 'yaml' ? '#' : languageId === 'sql' ? '--' : '//';
  const lines = code.split(/\r?\n/);
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const indent = line.match(/^\s*/)?.[0] ?? '';

    if (i === 0 && !trimmed.startsWith(commentPrefix)) {
      out.push(`${commentPrefix} Annotated by ZENBYTE AI`);
    }
    if (/^(?:function|def|public\s+class|class)\b/.test(trimmed)) {
      out.push(`${indent}${commentPrefix} Defines core program block`);
    } else if (/^(?:for|while)\b/.test(trimmed)) {
      out.push(`${indent}${commentPrefix} Iterates over elements/range`);
    } else if (/^(?:if|else\s+if|elif)\b/.test(trimmed)) {
      out.push(`${indent}${commentPrefix} Conditional branch check`);
    }
    out.push(line);
  }
  return out.join('\n');
};

export const runLocalAIAssistant = (ctx: AIRequestContext): AIResponse => {
  const q = ctx.prompt.trim().toLowerCase();
  const isHindi =
    ctx.mode === 'Hinglish' ||
    ctx.voiceLang === 'hi-IN' ||
    /\b(hindi|hinglish|samjhao|kya|kaise|batao|likho|madad|theek|karo)\b/.test(q);

  const targetCode = ctx.selectedCode.trim() || ctx.activeFile?.content || '';
  const fileName = ctx.activeFile?.name ?? 'workspace';
  const lang = ctx.activeFile?.languageId ?? 'plaintext';
  const stats = analyzeCodeStructure(targetCode);

  // 1. Check if user is asking how to write / generate a program
  const isHowToOrWrite =
    /\b(how to|write|create|make|program|code for|example|syntax|kaise|likhe|likho|banao)\b/.test(q);

  for (const recipe of PROGRAM_RECIPES) {
    if (recipe.match.test(q)) {
      const targetLang = detectRequestedLanguage(q, ctx.activeFile);
      const code = recipe.code[targetLang] ?? recipe.code.python ?? recipe.code.java ?? Object.values(recipe.code)[0]!;
      const explanation = isHindi ? recipe.explainHi : recipe.explainEn;
      const text = `**${recipe.title} (${targetLang.toUpperCase()})**\n\n${explanation}\n\n\`\`\`${targetLang}\n${code}\n\`\`\``;
      const canApply = ctx.activeFile && ctx.activeFile.languageId === targetLang;

      return {
        text,
        speechText: stripMarkdownForSpeech(`${recipe.title}. ${explanation}`),
        source: 'local',
        suggestedCode: canApply ? code : undefined,
        suggestedLabel: canApply ? `Insert into ${fileName}` : undefined,
      };
    }
  }

  if (isHowToOrWrite && !/\b(this|my|current|above)\b/.test(q)) {
    const targetLang = detectRequestedLanguage(q, ctx.activeFile);
    const text = isHindi
      ? `Main **${targetLang.toUpperCase()}** mein common programs (jaise *add two numbers*, *even/odd*, *prime*, *factorial*, *fibonacci*, *palindrome*, *binary search*, *bubble sort*) turant likh sakta hoon. Open-ended generative code ke liye upar **Key** icon par apni free **Gemini API Key** add karein.`
      : `I can generate common **${targetLang.toUpperCase()}** programs offline (such as *add two numbers*, *even/odd*, *prime*, *factorial*, *fibonacci*, *palindrome*, *binary search*, *bubble sort*). For any open-ended prompt, add a free **Gemini API Key** via the key icon above.`;
    return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
  }

  // 2. Error explanation & fix
  if (/\b(error|bug|fix|issue|wrong|fail|crash|galat|theek)\b/.test(q)) {
    if (ctx.latestResult?.stderr) {
      const errLine = ctx.latestResult.stderr.split('\n')[0];
      const text = isHindi
        ? `**Error Analysis (${fileName}):**\n\nLast run mein ye error aaya:\n\`${errLine}\`\n\n- **Kaaran:** Syntax mismatch, undefined variable, ya invalid JSON/runtime call ho sakta hai.\n- **Fix Tip:** Error line check karein aur brackets/quotes verify karein.`
        : `**Error Analysis (${fileName}):**\n\nLatest error:\n\`${errLine}\`\n\n- **Likely cause:** Check for undefined identifiers, missing brackets/quotes, or invalid input on the referenced line.\n- **Next step:** Fix the highlighted line and press **Run (F5)** again.`;
      return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
    }
    const text = isHindi
      ? `Abhi **${fileName}** mein koi runtime error record nahi hua hai. Pehle **Run (F5)** dabayein ya error message paste karein.`
      : `No runtime error is currently recorded for **${fileName}**. Press **Run (F5)** first or paste the error message here.`;
    return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
  }

  // 3. Time & Space Complexity
  if (/\b(complexity|big o|time|space|optimize|fast)\b/.test(q)) {
    const timeO =
      stats.loopDepth >= 2 ? 'O(n^2) (nested loops detected)' : stats.loopDepth === 1 ? 'O(n) (single loop)' : 'O(1) (no loops detected)';
    const spaceO = /\[\]|new Array|vector|dict|map|set/i.test(targetCode) ? 'O(n) (stores collection data)' : 'O(1) (constant auxiliary variables)';

    const text = isHindi
      ? `**Complexity Estimate (${fileName}):**\n\n- **Time Complexity:** \`${timeO}\`\n- **Space Complexity:** \`${spaceO}\`\n- **Summary:** Code mein ${stats.forLoops + stats.whileLoops} loop(s) aur ${stats.functions} function(s) hain.`
      : `**Complexity Estimate (${fileName}):**\n\n- **Time Complexity:** \`${timeO}\`\n- **Space Complexity:** \`${spaceO}\`\n- **Observed Structure:** ${stats.forLoops + stats.whileLoops} loop(s), ${stats.conditionals} conditional(s), ${stats.functions} function(s).`;
    return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
  }

  // 4. Add comments (with Diff / Apply preview)
  if (/\b(comments?|annotate|document|doc)\b/.test(q) && ctx.activeFile) {
    const commented = addHelpfulComments(ctx.activeFile.content, lang);
    const text = isHindi
      ? `Maine **${fileName}** ke liye helpful comments add kar diye hain. Neeche **Apply** click karke editor mein update karein ya **Reject** karein.`
      : `I prepared inline comments for **${fileName}**. Review the preview below and click **Apply** to update the file or **Reject** to discard.`;
    return {
      text,
      speechText: stripMarkdownForSpeech(text),
      source: 'local',
      suggestedCode: commented,
      suggestedLabel: `Add inline comments to ${fileName}`,
    };
  }

  // 5. Test cases
  if (/\b(test|cases|unit|input|edge)\b/.test(q)) {
    const text = isHindi
      ? `**Suggested Test Cases (${fileName}):**\n\n1. **Normal Case:** Standard valid input check karein.\n2. **Empty / Zero Case:** \`0\`, \`""\`, ya empty array \`[]\` pass karke edge behavior verify karein.\n3. **Boundary Case:** Negative numbers ya sorted/reverse-sorted data test karein.`
      : `**Suggested Test Cases (${fileName}):**\n\n1. **Standard input:** Verify expected output on typical values.\n2. **Boundary / empty input:** Test \`0\`, empty string \`""\`, or empty array \`[]\`.\n3. **Edge case:** Test duplicate values, negative numbers, or maximum bounds.`;
    return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
  }

  // 6. Dry run / Visualize hint
  if (/\b(dry run|step|trace|visualize|flow)\b/.test(q)) {
    const text = isHindi
      ? `**Dry Run Tip (${fileName}):**\n\nCode mein ${stats.nonEmptyLines} active lines aur ${stats.logs} output statement(s) hain. Agar ye JavaScript file hai, toh upar **Visualize** button click karein — **ZENBYTE Flow** har line aur variable ko step-by-step dikhayega!`
      : `**Dry Run Guide (${fileName}):**\n\nThis ${lang} snippet has ${stats.nonEmptyLines} non-empty lines and ${stats.logs} output statement(s). For JavaScript files, open **Visualize** in the top bar to step through variables and loop iterations live.`;
    return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
  }

  // 7. Explain open file / selection
  if (!targetCode.trim()) {
    const text = isHindi
      ? `Namaste! Main **ZENBYTE AI** hoon. Koi file open karein ya code ke baare mein poochein (jaise *"Java mein two numbers add karne ka program likho"*).`
      : `Hello! I'm **ZENBYTE AI**. Open a file or ask me to write a program (for example, *"Write a Java program to add two numbers"*).`;
    return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
  }

  const scopeLabel = ctx.selectedCode.trim() ? 'selected snippet' : fileName;
  const details = describeCodeDetails(targetCode, isHindi);
  const text = isHindi
    ? `**${scopeLabel} (${lang}) Explanation (${ctx.mode} Mode):**\n\n${details}\n\n- **Size:** ${stats.nonEmptyLines} active lines, ${stats.logs} print/log statement(s).`
    : `**${scopeLabel} (${lang}) Explanation (${ctx.mode} Mode):**\n\n${details}\n\n- **Summary:** ${stats.nonEmptyLines} active lines, ${stats.forLoops + stats.whileLoops} loop(s), ${stats.conditionals} conditional(s), ${stats.logs} output statement(s).`;

  return { text, speechText: stripMarkdownForSpeech(text), source: 'local' };
};

export const queryAIAssistant = async (ctx: AIRequestContext): Promise<AIResponse> => {
  const apiKey = ctx.geminiApiKey?.trim();
  if (!apiKey) {
    return runLocalAIAssistant(ctx);
  }

  const systemInstruction = [
    `You are ZENBYTE AI, a helpful, concise programming assistant inside the ZENBYTE AI IDE (like ChatGPT for coding).`,
    `Explanation mode: ${ctx.mode}.`,
    ctx.voiceLang === 'hi-IN' || ctx.mode === 'Hinglish'
      ? 'Respond in clear, natural Hinglish or Hindi so it is easy to understand and speak aloud.'
      : 'Respond in clear, concise English.',
    'Always provide complete, accurate code in fenced markdown blocks when asked to write code, plus a brief explanation.',
  ].join(' ');

  const codeContext = ctx.selectedCode.trim()
    ? `Selected code:\n\`\`\`${ctx.activeFile?.languageId ?? ''}\n${ctx.selectedCode}\n\`\`\``
    : ctx.activeFile
    ? `Active file (${ctx.activeFile.name}, ${ctx.activeFile.languageId}):\n\`\`\`${ctx.activeFile.languageId}\n${ctx.activeFile.content.slice(0, 6000)}\n\`\`\``
    : 'No file is currently open.';

  const errorContext = ctx.latestResult?.stderr
    ? `\nLatest stderr:\n${ctx.latestResult.stderr.slice(0, 1000)}`
    : '';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${systemInstruction}\n\n${codeContext}${errorContext}\n\nUser question: ${ctx.prompt}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 900,
          },
        }),
      }
    );

    if (!response.ok) {
      const localFallback = runLocalAIAssistant(ctx);
      return {
        ...localFallback,
        errorNote: `Gemini API returned HTTP ${response.status}; used built-in local assistant instead.`,
      };
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

    if (!reply) {
      const localFallback = runLocalAIAssistant(ctx);
      return {
        ...localFallback,
        errorNote: 'Gemini returned an empty response; used built-in local assistant.',
      };
    }

    return {
      text: reply,
      speechText: stripMarkdownForSpeech(reply),
      source: 'gemini',
    };
  } catch {
    const localFallback = runLocalAIAssistant(ctx);
    return {
      ...localFallback,
      errorNote: 'Gemini request timed out or failed offline; used built-in local assistant.',
    };
  } finally {
    clearTimeout(timeout);
  }
};
