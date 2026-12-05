import type { Evidence, ParsedCv, Requirement } from "./types";
import { contentLines } from "./cv";

/**
 * Optional LLM pass for requirements the rules could not decide ("check" or "missing" without skills).
 * Works with any OpenAI-compatible chat completions API (OpenAI, Gemini, Groq, local Ollama).
 *
 * Grounding rule: the model must return a quote, and we keep its answer only if that quote
 * is found verbatim in the CV. Anything else is discarded, so the model cannot invent evidence.
 */

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export function llmConfigFromEnv(env: Record<string, string | undefined> = process.env): LlmConfig | null {
  if (!env.LLM_API_KEY) return null;
  return {
    baseUrl: (env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    apiKey: env.LLM_API_KEY,
    model: env.LLM_MODEL ?? "gpt-5.4-nano",
  };
}

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Returns the CV line that contains the quote, or null if the quote is not verbatim in the CV. */
export function verifyQuote(quote: string, cv: ParsedCv): { lineIndex: number; text: string } | null {
  const q = squash(quote);
  if (q.length < 8) return null;
  for (const l of contentLines(cv)) {
    if (squash(l.text).includes(q)) return { lineIndex: l.index, text: l.text };
  }
  return null;
}

interface LlmAnswer {
  id: string;
  status: "found" | "missing";
  quote?: string;
  reason?: string;
}

type FetchLike = (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export async function refineWithLlm(
  requirements: Requirement[],
  evidence: Evidence[],
  cv: ParsedCv,
  config: LlmConfig,
  fetchImpl: FetchLike = fetch,
): Promise<Evidence[]> {
  const undecided = evidence.filter((e) => {
    const req = requirements.find((r) => r.id === e.requirementId);
    return req && req.skills.length === 0 && req.minYears === null && (e.status === "check" || e.status === "missing");
  });
  if (undecided.length === 0) return evidence;

  const cvText = contentLines(cv)
    .map((l) => l.text)
    .join("\n")
    // Remove contact details before sending: the model does not need them.
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone]");

  const items = undecided.map((e) => {
    const r = requirements.find((x) => x.id === e.requirementId)!;
    return { id: r.id, requirement: r.text };
  });

  const prompt = `You check whether a CV contains evidence for job requirements.
For each requirement, answer "found" only if a line of the CV clearly shows it, and copy that line's words exactly as "quote".
Otherwise answer "missing". Never paraphrase quotes. Never assume.
Return JSON: {"answers":[{"id":"...","status":"found"|"missing","quote":"...","reason":"one short sentence"}]}

REQUIREMENTS:
${JSON.stringify(items)}

CV:
${cvText}`;

  const res = await fetchImpl(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) throw new Error(`LLM request failed with status ${res.status}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content ?? "{}";

  let answers: LlmAnswer[] = [];
  try {
    answers = (JSON.parse(content) as { answers?: LlmAnswer[] }).answers ?? [];
  } catch {
    return evidence;
  }

  return evidence.map((e) => {
    const a = answers.find((x) => x.id === e.requirementId);
    if (!a || !undecided.includes(e)) return e;
    if (a.status === "found" && a.quote) {
      const line = verifyQuote(a.quote, cv);
      if (!line) return e; // not verbatim: discard the model's claim
      const section = cv.lines[line.lineIndex]?.section ?? null;
      return {
        ...e,
        status: "found",
        method: "llm",
        quotes: [{ lineIndex: line.lineIndex, text: line.text, section }],
        explanation: `${a.reason ?? "The model found a matching line."} The quoted line was verified to exist in your CV.`,
      };
    }
    return e;
  });
}
