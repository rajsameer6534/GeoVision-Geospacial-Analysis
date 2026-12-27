import { createGoogleGenerativeAI } from "@ai-sdk/google";

const getGeminiApiKey = () =>
  process.env.GEMINI_API_KEY ||
  process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
  "";

// Cache thoughtSignature per tool call so @ai-sdk/google@1.0.x preserves it
// across multi-step tool calls (`maxSteps > 1`) on Gemini 3.x models.
const thoughtSignatureCache = new Map<string, string>();
const MAX_SIGNATURE_CACHE = 500;

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
    .join(",")}}`;
}

function signatureKey(name: string, args: unknown): string {
  return `${name}:${stableStringify(args ?? {})}`;
}

function rememberThoughtSignature(name: string, args: unknown, sig: string) {
  if (thoughtSignatureCache.size >= MAX_SIGNATURE_CACHE) {
    const oldestKey = thoughtSignatureCache.keys().next().value;
    if (oldestKey !== undefined) {
      thoughtSignatureCache.delete(oldestKey);
    }
  }
  thoughtSignatureCache.set(signatureKey(name, args), sig);
}

function collectSignaturesFromPayload(payload: any) {
  const candidates = payload?.candidates;
  if (!Array.isArray(candidates)) return;

  for (const candidate of candidates) {
    const parts = candidate?.content?.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (part?.functionCall?.name && typeof part?.thoughtSignature === "string") {
        rememberThoughtSignature(
          part.functionCall.name,
          part.functionCall.args,
          part.thoughtSignature
        );
      }
    }
  }
}

function injectThoughtSignatures(requestBody: string): string {
  try {
    const parsed = JSON.parse(requestBody);
    if (!Array.isArray(parsed?.contents)) return requestBody;

    let modified = false;
    for (const content of parsed.contents) {
      if (content?.role !== "model" || !Array.isArray(content.parts)) continue;
      for (const part of content.parts) {
        if (part?.functionCall?.name && !part.thoughtSignature) {
          const cached = thoughtSignatureCache.get(
            signatureKey(part.functionCall.name, part.functionCall.args)
          );
          part.thoughtSignature = cached || "skip_thought_signature_validator";
          modified = true;
        }
      }
    }
    return modified ? JSON.stringify(parsed) : requestBody;
  } catch {
    return requestBody;
  }
}

const geminiFetchWithThoughtSignatures: typeof fetch = async (input, init) => {
  let updatedInit = init;
  if (typeof init?.body === "string") {
    const nextBody = injectThoughtSignatures(init.body);
    if (nextBody !== init.body) {
      updatedInit = { ...init, body: nextBody };
    }
  }

  const response = await fetch(input, updatedInit);
  const contentType = response.headers.get("content-type") || "";

  if (response.ok && response.body && contentType.includes("text/event-stream")) {
    const [passThroughStream, inspectStream] = response.body.tee();

    // Background inspect SSE chunks without delaying stream delivery
    (async () => {
      const reader = inspectStream.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText || jsonText === "[DONE]") continue;
            try {
              collectSignaturesFromPayload(JSON.parse(jsonText));
            } catch {
              // Ignore partial/non-JSON SSE lines
            }
          }
        }
      } catch {
        // Ignore reader teardown errors
      }
    })();

    return new Response(passThroughStream, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }

  if (response.ok && contentType.includes("application/json")) {
    const cloned = response.clone();
    cloned
      .json()
      .then(collectSignaturesFromPayload)
      .catch(() => {});
  }

  return response;
};

export const googleAI = createGoogleGenerativeAI({
  apiKey: getGeminiApiKey(),
  fetch: geminiFetchWithThoughtSignatures,
});

export const getGeminiChatModel = () =>
  googleAI(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite");

export const getGeminiFastModel = () =>
  googleAI(process.env.GEMINI_FAST_MODEL || "gemini-3.5-flash-lite");

export const getGeminiEmbeddingModel = () =>
  googleAI.textEmbeddingModel(
    process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001"
  );
