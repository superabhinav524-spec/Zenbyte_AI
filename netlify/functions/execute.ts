// Netlify Function: /.netlify/functions/execute
// Routes multi-file code execution to a real isolated sandbox:
// - If PISTON_API_URL is configured, uses that Piston instance.
// - Otherwise uses Codapi (Java, Python with numpy/pandas, C/C++, Go, SQLite)
//   and Godbolt (C/C++ with stdin).
// Never executes arbitrary user code inside this serverless function process.

interface ExecuteFileInput {
  name: string;
  content: string;
}

interface ExecuteBody {
  language?: string;
  files?: ExecuteFileInput[];
  stdin?: string;
}

const MAX_FILES = 15;
const MAX_TOTAL_BYTES = 250_000;

const PISTON_MAP: Record<string, { language: string; version: string }> = {
  java: { language: 'java', version: '15.0.2' },
  python: { language: 'python', version: '3.10.0' },
  c: { language: 'c', version: '10.2.0' },
  cpp: { language: 'c++', version: '10.2.0' },
  go: { language: 'go', version: '1.16.2' },
};

const CODAPI_SANDBOX_MAP: Record<string, string> = {
  java: 'java',
  python: 'python',
  c: 'cpp',
  cpp: 'cpp',
  sql: 'sqlite',
  go: 'go',
};

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const body = (await req.json()) as ExecuteBody;
    const langKey = (body.language ?? '').toLowerCase();
    const files = Array.isArray(body.files) ? body.files : [];
    const stdin = String(body.stdin ?? '').slice(0, 10_000);

    if (files.length === 0 || files.length > MAX_FILES) {
      return Response.json(
        { error: `Provide between 1 and ${MAX_FILES} source files.` },
        { status: 400 }
      );
    }

    let totalBytes = 0;
    const sanitizedFiles = files.map((f) => {
      const safeName = String(f.name || 'main.txt').replace(/\.\./g, '').replace(/^[/\\]+/, '');
      const content = String(f.content ?? '');
      totalBytes += content.length;
      return { name: safeName, content };
    });

    if (totalBytes > MAX_TOTAL_BYTES) {
      return Response.json(
        { error: 'Total source payload exceeds 250 KB limit.' },
        { status: 413 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);

    try {
      // 1. Custom self-hosted Piston if explicitly configured
      const customPiston = process.env.PISTON_API_URL?.trim();
      if (customPiston && PISTON_MAP[langKey]) {
        const spec = PISTON_MAP[langKey];
        const upstream = await fetch(customPiston, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            language: spec.language,
            version: spec.version,
            files: sanitizedFiles,
            stdin,
            compile_timeout: 10_000,
            run_timeout: 5_000,
          }),
        });

        if (!upstream.ok) {
          return Response.json(
            { error: `Execution service unavailable (HTTP ${upstream.status}).` },
            { status: 502 }
          );
        }
        const data = await upstream.json();
        return Response.json({ provider: 'piston', ...data }, { status: 200 });
      }

      // 2. C / C++ with stdin -> Godbolt Compiler Explorer executor
      if ((langKey === 'c' || langKey === 'cpp') && stdin.trim().length > 0 && sanitizedFiles.length === 1) {
        const compilerId = langKey === 'c' ? 'cg141' : 'g141';
        const godboltRes = await fetch(`https://godbolt.org/api/compiler/${compilerId}/compile`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          signal: controller.signal,
          body: JSON.stringify({
            source: sanitizedFiles[0].content,
            options: {
              compilerOptions: { executorRequest: true },
              executeParameters: { stdin },
            },
          }),
        });

        if (godboltRes.ok) {
          const g = (await godboltRes.json()) as {
            code: number;
            didExecute?: boolean;
            stdout?: Array<{ text: string }>;
            stderr?: Array<{ text: string }>;
            buildResult?: { code: number; stderr?: Array<{ text: string }> };
          };
          const compileErr = (g.buildResult?.stderr ?? []).map((l) => l.text).join('\n');
          const runOut = (g.stdout ?? []).map((l) => l.text).join('\n');
          const runErr = (g.stderr ?? []).map((l) => l.text).join('\n');
          return Response.json(
            {
              provider: 'godbolt',
              compile: g.didExecute ? { code: 0, stderr: '' } : { code: g.buildResult?.code ?? 1, stderr: compileErr },
              run: { code: g.code, stdout: runOut, stderr: runErr },
            },
            { status: 200 }
          );
        }
      }

      // 3. Codapi public sandbox (Java, Python + numpy/pandas, C/C++, SQLite, Go)
      const sandbox = CODAPI_SANDBOX_MAP[langKey];
      if (!sandbox) {
        return Response.json(
          { error: `Language "${langKey}" is not supported by the remote sandbox.` },
          { status: 400 }
        );
      }

      const codapiFiles: Record<string, string> = {};
      sanitizedFiles.forEach((f, idx) => {
        // Codapi expects the entry file under key "" and additional files by filename
        if (idx === 0) {
          codapiFiles[''] = f.content;
        } else {
          codapiFiles[f.name] = f.content;
        }
      });

      const codapiRes = await fetch('https://api.codapi.org/v1/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          sandbox,
          command: 'run',
          files: codapiFiles,
        }),
      });

      if (!codapiRes.ok) {
        const txt = await codapiRes.text();
        return Response.json(
          { error: `Execution sandbox returned HTTP ${codapiRes.status}.`, details: txt.slice(0, 300) },
          { status: 502 }
        );
      }

      const c = (await codapiRes.json()) as {
        ok: boolean;
        stdout?: string;
        stderr?: string;
        duration?: number;
      };

      return Response.json(
        {
          provider: 'codapi',
          run: {
            code: c.ok ? 0 : 1,
            stdout: c.stdout ?? '',
            stderr: c.stderr ?? '',
          },
        },
        { status: 200 }
      );
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Execution proxy failed' },
      { status: 500 }
    );
  }
};
