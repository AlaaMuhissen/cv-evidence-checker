import type { ParsedCv, QualityCheck, QualityReport, SectionName } from "./types";
import { contentLines, stripDateRange } from "./cv";
import { findSkills } from "./skills";

/**
 * CV checks that need no job post. Each one is a plain rule with a stated reason,
 * applied to lines the user can see. None of them is combined into a score.
 */

const USAGE_SECTIONS: (SectionName | null)[] = ["experience", "projects", "volunteering"];
const DATE_RANGE = /(19|20)\d{2}\s*(?:-|to|–|—)\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*)?(?:(19|20)\d{2}|present|current|now)/i;

const WEAK_STARTS = [
  "responsible for", "worked on", "working on", "helped", "assisted", "involved in", "participated in",
  "tasked with", "duties included", "in charge of", "was part of", "took part in", "handled",
];
const CLICHES = [
  "hardworking", "hard-working", "team player", "passionate", "self-motivated", "detail-oriented", "go-getter",
  "results-driven", "think outside the box", "synergy", "dynamic", "fast learner", "quick learner", "motivated",
];

type Line = { index: number; text: string; section: SectionName | null };

/** Achievement lines inside Experience, Projects or Volunteering (not job titles, company names or date lines). */
export function bulletLines(cv: ParsedCv): Line[] {
  return contentLines(cv).filter(
    (l) => USAGE_SECTIONS.includes(l.section) && l.text.split(/\s+/).length >= 6 && !DATE_RANGE.test(l.text) && !l.text.includes(" | "),
  );
}

const quote = (lines: Line[], n = 3) => lines.slice(0, n).map((l) => ({ lineIndex: l.index, text: l.text }));

export function checkQuality(cv: ParsedCv): QualityReport {
  const bullets = bulletLines(cv);
  const lines = contentLines(cv);
  const checks: QualityCheck[] = [];

  // 1. Skills shown in real work, not only listed
  const usageText = lines.filter((l) => USAGE_SECTIONS.includes(l.section)).map((l) => l.text).join("\n");
  const shown = new Set(findSkills(usageText));
  const listedOnlySkills = cv.skills.filter((s) => !shown.has(s));
  if (cv.skills.length) {
    checks.push(
      listedOnlySkills.length
        ? {
            id: "listed-only-skills",
            status: "improve",
            title: `${listedOnlySkills.length} of ${cv.skills.length} skills are only listed`,
            detail: `${listedOnlySkills.join(", ")} ${listedOnlySkills.length > 1 ? "appear" : "appears"} in your skills list or summary but in no Experience or Projects bullet. A recruiter reading the CV sees no proof. Add a bullet that shows where you used ${listedOnlySkills.length > 1 ? "the important ones" : "it"}, or remove what you cannot back up.`,
            examples: [],
          }
        : { id: "listed-only-skills", status: "pass", title: "Every listed skill is shown in your experience or projects", detail: "Each skill you list also appears in a bullet that shows where you used it.", examples: [] },
    );
  }

  // 1b. Role lines: title and company in one consistent, predictable format
  const roleCheck = checkRoleLines(cv);
  if (roleCheck) checks.push(roleCheck);

  if (bullets.length === 0) {
    checks.push({
      id: "no-bullets",
      status: "improve",
      title: "No achievement bullets found",
      detail: "No lines with six or more words were found under Experience, Projects or Volunteering. Describe what you built or changed in each role, one line per achievement.",
      examples: [],
    });
    return { bullets: 0, bulletsWithNumbers: 0, skillsTotal: cv.skills.length, skillsShown: shown.size, listedOnlySkills, checks };
  }

  // 2. Numbers in bullets
  const NUMBER = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|fifty|hundreds?|thousands?|millions?|dozens?|percent|half|halved|doubled|tripled)\b/i;
  const withNumbers = bullets.filter((b) => NUMBER.test(b.text));
  const without = bullets.filter((b) => !withNumbers.includes(b));
  const share = withNumbers.length / bullets.length;
  checks.push({
    id: "numbers",
    status: share >= 0.4 ? "pass" : "improve",
    title: `${withNumbers.length} of ${bullets.length} bullets include a number`,
    detail:
      share >= 0.4
        ? "Numbers (users, time saved, size of team, percent change) make impact concrete. You use them well."
        : "Numbers make impact concrete: users served, time saved, team size, percent change. Add one where you honestly know it. Bullets without a number include:",
    examples: share >= 0.4 ? [] : quote(without),
  });

  // 3. Weak openings
  const weak = bullets.filter((b) => WEAK_STARTS.some((w) => b.text.toLowerCase().startsWith(w)));
  checks.push(
    weak.length
      ? {
          id: "weak-openings",
          status: "improve",
          title: `${weak.length} bullet${weak.length > 1 ? "s start" : " starts"} with a weak phrase`,
          detail: 'Phrases like "Responsible for" or "Helped" describe duties, not results. Start with what you did: "Built", "Cut", "Led", "Designed".',
          examples: quote(weak),
        }
      : { id: "weak-openings", status: "pass", title: "Bullets start with what you did", detail: 'No bullets start with duty phrases like "Responsible for" or "Worked on".', examples: [] },
  );

  // 4. Repeated opening verbs
  const firstWords = new Map<string, Line[]>();
  for (const b of bullets) {
    const w = b.text.split(/\s+/)[0].toLowerCase().replace(/[^a-z-]/g, "");
    if (w.length > 2) firstWords.set(w, [...(firstWords.get(w) ?? []), b]);
  }
  const repeated = [...firstWords.entries()].filter(([, ls]) => ls.length >= 3).sort((a, b) => b[1].length - a[1].length);
  if (repeated.length) {
    const [word, ls] = repeated[0];
    checks.push({
      id: "repeated-verbs",
      status: "note",
      title: `"${word[0].toUpperCase() + word.slice(1)}" starts ${ls.length} bullets`,
      detail: "Varying the opening verb makes each bullet easier to tell apart when skimmed.",
      examples: quote(ls),
    });
  }

  // 5. Long bullets
  const long = bullets.filter((b) => b.text.split(/\s+/).length > 35);
  if (long.length) {
    checks.push({
      id: "long-bullets",
      status: "improve",
      title: `${long.length} bullet${long.length > 1 ? "s are" : " is"} longer than 35 words`,
      detail: "Recruiters skim. Split long bullets or cut them to the action and the result.",
      examples: quote(long, 2),
    });
  }

  // 6. First person
  const firstPerson = bullets.filter((b) => /\b(I|me|my)\b/.test(b.text));
  if (firstPerson.length) {
    checks.push({
      id: "first-person",
      status: "note",
      title: `${firstPerson.length} bullet${firstPerson.length > 1 ? "s use" : " uses"} "I" or "my"`,
      detail: 'CV bullets usually drop the pronoun: "Built..." rather than "I built...".',
      examples: quote(firstPerson, 2),
    });
  }

  // 7. Clichés
  const clicheLines = lines.filter((l) => CLICHES.some((c) => new RegExp(`\\b${c}\\b`, "i").test(l.text)));
  if (clicheLines.length) {
    const used = CLICHES.filter((c) => clicheLines.some((l) => new RegExp(`\\b${c}\\b`, "i").test(l.text)));
    checks.push({
      id: "cliches",
      status: "improve",
      title: `Generic phrases: ${used.join(", ")}`,
      detail: "Every CV says this, so readers skip it. Replace it with something you did that shows the quality.",
      examples: quote(clicheLines, 2),
    });
  }

  // 8. Profile links
  // Hidden (link-only) profiles are reported under readability, so only flag ones missing entirely.
  if (!cv.contact.linkedin || !cv.contact.github) {
    const missing = [!cv.contact.linkedin && "LinkedIn", !cv.contact.github && "GitHub"].filter(Boolean).join(" and ");
    checks.push({
      id: "links",
      status: "note",
      title: `No ${missing} link found`,
      detail: "For developer roles, recruiters often check these. Write them as plain text, for example github.com/yourname.",
      examples: [],
    });
  }

  return {
    bullets: bullets.length,
    bulletsWithNumbers: withNumbers.length,
    skillsTotal: cv.skills.length,
    skillsShown: cv.skills.length - listedOnlySkills.length,
    listedOnlySkills,
    checks,
  };
}

type Separator = "|" | "at" | "," | "-" | "none";

export interface RoleLine {
  lineIndex: number;
  text: string;
  separator: Separator;
  parts: string[];
}

/** Experience lines that carry a date range and some text besides the dates (title, company). */
export function roleLines(cv: ParsedCv): RoleLine[] {
  const out: RoleLine[] = [];
  for (const l of cv.lines) {
    if (l.section !== "experience") continue;
    const { rest, hadRange } = stripDateRange(l.text);
    if (!hadRange || rest.split(/\s+/).length < 2 || /^[\u2022*-]/.test(l.text)) continue;
    let separator: Separator = "none";
    let parts = [rest];
    if (rest.includes(" | ")) [separator, parts] = ["|", rest.split(" | ")];
    else if (/\sat\s/i.test(rest)) [separator, parts] = ["at", rest.split(/\sat\s/i)];
    else if (rest.includes(", ")) [separator, parts] = [",", rest.split(", ")];
    else if (/\s[-\u2013\u2014]\s/.test(rest)) [separator, parts] = ["-", rest.split(/\s[-\u2013\u2014]\s/)];
    out.push({ lineIndex: l.index, text: l.text, separator, parts: parts.map((p) => p.trim()).filter(Boolean) });
  }
  return out;
}

/**
 * Parsers fill "job title" and "company" from each role line, so a role line should name both in
 * one predictable format. Note: in a live Lever test, fixing role lines did NOT make Lever fill
 * "Current company"; that field's logic is unknown. This check only claims that the format is
 * easier to split, not that it fixes any specific vendor field.
 */
export function checkRoleLines(cv: ParsedCv): QualityCheck | null {
  const roles = roleLines(cv);
  if (roles.length === 0) return null;

  const noCompany = roles.filter((r) => r.separator === "none" || r.parts.length < 2);
  const ambiguous = roles.filter((r) => r.separator === "," && r.parts.length > 2);
  const separators = new Set(roles.filter((r) => r.parts.length >= 2).map((r) => r.separator));
  const inconsistent = separators.size > 1;

  if (!noCompany.length && !ambiguous.length && !inconsistent) {
    return {
      id: "role-lines",
      status: "pass",
      title: "Role lines name the title and company in one format",
      detail: "Every role line has a job title and a company, written the same way, so parsers can fill both fields.",
      examples: [],
    };
  }

  const problems: string[] = [];
  if (noCompany.length) {
    problems.push(
      `${noCompany.length} role line${noCompany.length > 1 ? "s have" : " has"} no company name${
        noCompany.some((r) => r === roles[0]) ? ", including the first role listed" : ""
      }. For freelance work, write "Self-employed" or "Freelance" as the company.`,
    );
  }
  if (ambiguous.length) {
    problems.push(`${ambiguous.length} role line${ambiguous.length > 1 ? "s split" : " splits"} into three or more parts with commas, so a parser cannot tell which part is the company.`);
  }
  if (inconsistent) {
    const names: Record<Separator, string> = { "|": '"|"', at: '"at"', ",": "commas", "-": "dashes", none: "nothing" };
    problems.push(`Role lines use different separators (${[...separators].map((s) => names[s]).join(", ")}). Pick one.`);
  }

  const flagged = [...new Set([...noCompany, ...ambiguous, ...(inconsistent ? roles : [])])].sort((a, b) => a.lineIndex - b.lineIndex);
  return {
    id: "role-lines",
    status: "improve",
    title: "Role lines are hard for parsers to split into title and company",
    detail: `${problems.join(" ")} A format parsers read reliably: "Job Title | Company | Jan 2024 - Present" on every role.`,
    examples: flagged.slice(0, 3).map((r) => ({ lineIndex: r.lineIndex, text: r.text })),
  };
}
