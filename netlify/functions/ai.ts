// Netlify Function: /.netlify/functions/ai
// Server-side AI proxy keeping API keys out of browser bundles.

interface AIChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AIProxyRequest {
  prompt: string;
  mode?: string;
  systemPrompt?: string;
  history?: AIChatMessage[];
}

export default async (req: Request): Promise<Response> => {
  const requestId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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
    return Response.json({ error: 'Method not allowed', requestId }, { status: 405 });
  }

  const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    return Response.json(
      { error: 'AI_UNCONFIGURED', message: 'AI assistant service is not configured on the server.', requestId },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as AIProxyRequest;
    const prompt = String(body.prompt ?? '').trim();
    if (!prompt) {
      return Response.json({ error: 'Prompt is required.', requestId }, { status: 400 });
    }

    const systemPrompt = String(body.systemPrompt ?? '').slice(0, 7000);
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    try {
      if (geminiKey) {
        const contents = [
          ...history.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content.slice(0, 4000) }],
          })),
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\nUser request:\n${prompt}` }],
          },
        ];

        const models = [
          process.env.GEMINI_MODEL?.trim(),
          'gemini-2.5-flash',
          'gemini-2.0-flash',
          'gemini-flash-latest',
        ].filter(Boolean) as string[];

        let lastStatus = 502;
        let lastDetail = '';

        for (const model of models) {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                contents,
                generationConfig: { temperature: 0.35, maxOutputTokens: 1500 },
              }),
            }
          );

          if (res.ok) {
            const data = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
            if (text) {
              return Response.json({ text, provider: 'gemini-server', model, requestId }, { status: 200 });
            }
          }

          lastStatus = res.status;
          try {
            const errJson = (await res.json()) as { error?: { message?: string } };
            lastDetail = errJson.error?.message || `HTTP ${res.status}`;
          } catch {
            lastDetail = `HTTP ${res.status}`;
          }

          // Only retry another model on 404 (model unavailable) or 400
          if (res.status !== 404 && res.status !== 400) break;
        }

        return Response.json(
          { error: `AI provider returned HTTP ${lastStatus}`, detail: lastDetail.slice(0, 220), requestId },
          { status: lastStatus === 429 ? 429 : 502 }
        );
      }

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.map((m) => ({ role: m.role, content: m.content.slice(0, 4000) })),
            { role: 'user', content: prompt },
          ],
          temperature: 0.35,
          max_tokens: 1500,
        }),
      });

      if (!res.ok) {
        return Response.json(
          { error: `AI provider returned HTTP ${res.status}`, requestId },
          { status: res.status === 429 ? 429 : 502 }
        );
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() ?? '';
      return Response.json({ text, provider: 'openai-server', requestId }, { status: 200 });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'AI request failed', requestId },
      { status: 500 }
    );
  }
};
