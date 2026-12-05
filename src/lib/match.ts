import type { Evidence, ParsedCv, Requirement, SectionName } from "./types";
import { contentLines } from "./cv";
import { findSkills, skillSurfaceForms } from "./skills";
import { contentWords } from "./text";

/** Sections where a skill counts as used, not just listed. */
const USAGE_SECTIONS: (SectionName | null)[] = ["experience", "projects", "volunteering"];

type Line = { index: number; text: string; section: SectionName | null };

const DEGREE_RE = /\b(bachelor'?s?|master'?s?|b\.?\s?sc|m\.?\s?sc|b\.?\s?a\b|m\.?\s?a\b|b\.?\s?s\b|m\.?\s?s\b|ph\.?\s?d|degree|diploma)\b/i;

function isOrRequirement(text: string): boolean {
  return /\bor\b|\/|\beither\b|\bone of\b|\bsimilar\b|\bequivalent\b|\blike\b|\bsuch as\b|\be\.g\./i.test(text);
}

function yearsText(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const ys = `${y} year${y === 1 ? "" : "s"}`;
  return m ? `${ys} ${m} month${m === 1 ? "" : "s"}` : ys;
}

export function matchRequirement(req: Requirement, cv: ParsedCv, jobText: string): Evidence {
  const lines = contentLines(cv);
  const evidence: Evidence = {
    requirementId: req.id,
    status: "check",
    quotes: [],
    missingSkills: [],
    explanation: "",
    spellingNotes: [],
    method: "rules",
  };

  // 1. Skill-based requirements
  if (req.skills.length > 0) {
    const perSkill = req.skills.map((skill) => {
      const hits = lines.filter((l) => findSkills(l.text).includes(skill));
      const usage = hits.filter((l) => USAGE_SECTIONS.includes(l.section));
      return { skill, hits, usage };
    });

    const present = perSkill.filter((s) => s.hits.length > 0);
    const used = perSkill.filter((s) => s.usage.length > 0);
    const orMode = req.skills.length > 1 && isOrRequirement(req.text);
    evidence.missingSkills = perSkill.filter((s) => s.hits.length === 0).map((s) => s.skill);

    // Quote the best line per present skill, preferring lines that show usage.
    const quoted = new Map<number, Line>();
    for (const s of present) {
      const best = s.usage[0] ?? s.hits[0];
      quoted.set(best.index, best);
    }
    evidence.quotes = [...quoted.values()].slice(0, 3).map((l) => ({ lineIndex: l.index, text: l.text, section: l.section }));

    const enough = orMode ? present.length > 0 : present.length === perSkill.length;
    const enoughUsed = orMode ? used.length > 0 : used.length === perSkill.length;

    if (enough && enoughUsed) {
      evidence.status = "found";
      evidence.explanation = orMode
        ? `Your CV shows ${used.map((s) => s.skill).join(", ")} in your experience or projects, which covers this "or" requirement.`
        : `Your CV shows ${perSkill.map((s) => s.skill).join(", ")} in your experience or projects.`;
    } else if (enough) {
      const listedOnly = (orMode ? present : perSkill).filter((s) => s.usage.length === 0).map((s) => s.skill);
      evidence.status = "listed-only";
      evidence.explanation = `${listedOnly.join(", ")} ${listedOnly.length > 1 ? "appear" : "appears"} only in a skills list or summary. Add a bullet in Experience or Projects that shows where you used ${listedOnly.length > 1 ? "them" : "it"}.`;
    } else if (present.length > 0) {
      evidence.status = "partial";
      evidence.explanation = `Found ${present.map((s) => s.skill).join(", ")}. Not found anywhere in your CV: ${evidence.missingSkills.join(", ")}.`;
    } else {
      evidence.status = "missing";
      evidence.explanation = `Not found anywhere in your CV: ${evidence.missingSkills.join(", ")}. Only add it if it is true.`;
    }

    // Exact-spelling check: recruiter keyword search is often exact-match.
    for (const s of present) {
      const jobForms = skillSurfaceForms(jobText, s.skill);
      const cvForms = skillSurfaceForms(cv.text, s.skill);
      const cvLower = new Set(cvForms.map((f) => f.toLowerCase()));
      const jobForm = jobForms.find((f) => !cvLower.has(f.toLowerCase()));
      if (jobForm && !jobForms.some((f) => cvLower.has(f.toLowerCase()))) {
        evidence.spellingNotes.push({ skill: s.skill, jobForm, cvForms });
      }
    }
  }

  // 2. Years of experience
  if (req.minYears !== null) {
    const months = cv.experienceMonths;
    if (months === null) {
      const note = `The post asks for ${req.minYears}+ years, but no date ranges were found under an Experience heading, so years could not be checked.`;
      evidence.explanation = [evidence.explanation, note].filter(Boolean).join(" ");
      if (req.skills.length === 0) evidence.status = "check";
    } else if (months >= req.minYears * 12) {
      const note = `Your Experience dates add up to ${yearsText(months)} (overlaps counted once); the post asks for ${req.minYears}+.`;
      evidence.explanation = [evidence.explanation, note].filter(Boolean).join(" ");
      if (req.skills.length === 0) evidence.status = "found";
    } else {
      const note = `Your Experience dates add up to ${yearsText(months)}; the post asks for ${req.minYears}+. Projects, freelance work and internships count only if you list them with dates under Experience.`;
      evidence.explanation = [evidence.explanation, note].filter(Boolean).join(" ");
      if (req.skills.length === 0) evidence.status = "missing";
      else if (evidence.status === "found") evidence.status = "partial";
    }
    if (req.skills.length > 0) {
      evidence.explanation += " Years per specific skill cannot be verified from a CV; this checks total experience only.";
    }
  }

  // 3. Degree requirements
  if (req.skills.length === 0 && req.minYears === null && DEGREE_RE.test(req.text)) {
    const edu = lines.filter((l) => DEGREE_RE.test(l.text) && (l.section === "education" || l.section === null));
    if (edu.length) {
      evidence.status = "found";
      evidence.quotes = edu.slice(0, 2).map((l) => ({ lineIndex: l.index, text: l.text, section: l.section }));
      evidence.explanation = "A degree appears in your Education section. Check the field of study matches what the post asks for.";
    } else {
      evidence.status = "missing";
      evidence.explanation = "No degree found in an Education section. If the post allows equivalent experience, say so in your summary.";
    }
    return evidence;
  }

  // 4. Everything else: word-overlap suggestion that the user must judge.
  if (req.skills.length === 0 && req.minYears === null) {
    const reqWords = [...new Set(contentWords(req.text))];
    let best: { line: Line; score: number } | null = null;
    if (reqWords.length > 0) {
      for (const l of lines) {
        const words = new Set(contentWords(l.text));
        const overlap = reqWords.filter((w) => words.has(w)).length;
        const score = overlap / reqWords.length;
        if (overlap >= 2 && (!best || score > best.score)) best = { line: l, score };
      }
    }
    evidence.status = "check";
    if (best && best.score >= 0.4) {
      evidence.quotes = [{ lineIndex: best.line.index, text: best.line.text, section: best.line.section }];
      evidence.explanation = "No skill keyword to match, but this line uses similar wording. Decide yourself whether it proves the requirement.";
    } else {
      evidence.explanation = "This requirement has no skill keyword and no similar wording in your CV. Read it and decide whether your CV shows it.";
    }
  }

  return evidence;
}
