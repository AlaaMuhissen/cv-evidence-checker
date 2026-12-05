import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCv } from "@/lib/cv";
import { parseJobPost } from "@/lib/jobPost";
import { matchRequirement } from "@/lib/match";
import { llmConfigFromEnv, refineWithLlm, verifyQuote } from "@/lib/llm";
import { extractText } from "@/lib/extract";
import { findRisks } from "@/lib/risks";

const TODAY = new Date("2026-12-01");
const cv = parseCv(readFileSync("tests/fixtures/cv-sample.txt", "utf8"), new Set(), TODAY);

describe("LLM grounding", () => {
  const job = "Requirements\n- Experience working directly with clients";
  const reqs = parseJobPost(job);
  const evidence = reqs.map((r) => matchRequirement(r, cv, job));
  const config = { baseUrl: "https://example.test/v1", apiKey: "test", model: "test" };
  const fakeFetch = (answer: object) => async () => ({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(answer) } }] }),
  });

  it("is off unless an API key is configured", () => {
    expect(llmConfigFromEnv({})).toBeNull();
    expect(llmConfigFromEnv({ LLM_API_KEY: "k" })?.baseUrl).toBe("https://api.openai.com/v1");
  });

  it("keeps an answer whose quote is verbatim in the CV", async () => {
    const out = await refineWithLlm(reqs, evidence, cv, config, fakeFetch({
      answers: [{ id: "r1", status: "found", quote: "Hebrew RTL progressive web app in React and TypeScript for a surveying company" }],
    }));
    expect(out[0].status).toBe("found");
    expect(out[0].method).toBe("llm");
  });

  it("discards an answer whose quote is not in the CV", async () => {
    const out = await refineWithLlm(reqs, evidence, cv, config, fakeFetch({
      answers: [{ id: "r1", status: "found", quote: "Managed relationships with 20 enterprise clients" }],
    }));
    expect(out[0].status).toBe(evidence[0].status);
    expect(out[0].method).toBe("rules");
  });

  it("rejects very short quotes", () => {
    expect(verifyQuote("React", cv)).toBeNull();
  });
});

describe("file extraction", () => {
  it("reads a text PDF produced by Chrome", async () => {
    const f = "bench/files/frontend--classic--chrome.pdf";
    const ext = await extractText(new Uint8Array(readFileSync(f)), f);
    expect(ext.kind).toBe("pdf");
    const parsed = parseCv(ext.text, ext.boldLines, TODAY);
    expect(parsed.contact.email).toBe("noa.harel@example.com");
    expect(parsed.sectionsFound).toContain("experience");
  });

  it("reads a DOCX", async () => {
    const f = "bench/files/backend--word--docx.docx";
    const ext = await extractText(new Uint8Array(readFileSync(f)), f);
    expect(ext.kind).toBe("docx");
    expect(ext.text).toContain("omar.saleh@example.com");
  });

  it("flags an image-only PDF as unreadable", async () => {
    const f = "bench/files/frontend--image--chrome.pdf";
    const ext = await extractText(new Uint8Array(readFileSync(f)), f);
    const risks = findRisks(parseCv(ext.text, ext.boldLines, TODAY), ext);
    expect(risks[0].id).toBe("no-text");
  });

  it("rejects unsupported files", async () => {
    await expect(extractText(new Uint8Array([1, 2, 3]), "cv.png")).rejects.toThrow("Unsupported");
  });
});
