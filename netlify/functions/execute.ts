// Netlify Function: /.netlify/functions/execute
// Routes multi-file code execution to an isolated sandbox API (Piston v2 or configured endpoint).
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

const LANGUAGE_MAP: Record<string, { language: string; version: string }> = {
  java: { language: 'java', version: '15.0.2' },
  python: { language: 'python', version: '3.10.0' },
  c: { language: 'c', version: '10.2.0' },
  cpp: { language: 'c++', version: '10.2.0' },
  javascript: { language: 'javascript', version: '18.15.0' },
  typescript: { language: 'typescript', version: '5.0.3' },
};

const MAX_FILES = 15;
const MAX_TOTAL_BYTES = 250_000;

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
    const spec = LANGUAGE_MAP[langKey];

    if (!spec) {
      return Response.json(
        { error: `Language "${langKey}" is not supported by the remote sandbox.` },
        { status: 400 }
      );
    }

    const files = Array.isArray(body.files) ? body.files : [];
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

    const sandboxUrl = process.env.PISTON_API_URL || 'https://emkc.org/api/v2/piston/execute';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);

    try {
      const upstream = await fetch(sandboxUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          language: spec.language,
          version: spec.version,
          files: sanitizedFiles,
          stdin: String(body.stdin ?? '').slice(0, 10_000),
          compile_timeout: 10_000,
          run_timeout: 5_000,
        }),
      });

      if (!upstream.ok) {
        const text = await upstream.text();
        return Response.json(
          { error: `Sandbox service returned HTTP ${upstream.status}`, details: text.slice(0, 400) },
          { status: 502 }
        );
      }

      const result = await upstream.json();
      return Response.json(result, { status: 200 });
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
