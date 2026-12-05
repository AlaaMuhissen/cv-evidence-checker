import type { Coverage, Evidence, Report, Requirement } from "./types";
import { parseCv } from "./cv";
import { parseJobPost } from "./jobPost";
import { matchRequirement } from "./match";
import { findRisks } from "./risks";
import { checkQuality } from "./quality";
import { summarize } from "./summary";
import { findSkills } from "./skills";
import { refineWithLlm, type LlmConfig } from "./llm";
import type { Extraction } from "./extract";

export interface AnalyzeOptions {
  llm?: LlmConfig | null;
  today?: Date;
}

const HAS_EVIDENCE = new Set(["found", "listed-only"]);

export function coverage(requirements: Requirement[], evidence: Evidence[]): Coverage {
  const count = (p: "required" | "preferred") => {
    const reqs = requirements.filter((r) => r.priority === p);
    return {
      total: reqs.length,
      withEvidence: reqs.filter((r) => HAS_EVIDENCE.has(evidence.find((e) => e.requirementId === r.id)?.status ?? "")).length,
    };
  };
  return { required: count("required"), preferred: count("preferred") };
}

export async function analyze(
  extraction: Pick<Extraction, "text" | "boldLines" | "kind" | "pageCount" | "unmappedChars"> & { links?: string[] },
  jobText: string,
  options: AnalyzeOptions = {},
): Promise<Report> {
  const cv = parseCv(extraction.text, extraction.boldLines, options.today, extraction.links ?? []);
  const requirements = jobText.trim() ? parseJobPost(jobText) : [];
  let evidence = requirements.map((r) => matchRequirement(r, cv, jobText));

  let llmUsed = false;
  if (options.llm && requirements.length) {
    try {
      evidence = await refineWithLlm(requirements, evidence, cv, options.llm);
      llmUsed = true;
    } catch {
      llmUsed = false; // rules-only result is still valid
    }
  }

  const jobSkills = findSkills(jobText);
  const missingKeywords = jobSkills.filter((s) => !cv.skills.includes(s));

  const quality = checkQuality(cv);
  const risks = findRisks(cv, extraction);

  return {
    summary: summarize(cv, risks, quality),
    cv,
    quality,
    requirements,
    evidence,
    coverage: coverage(requirements, evidence),
    risks,
    missingKeywords,
    llmUsed,
  };
}
