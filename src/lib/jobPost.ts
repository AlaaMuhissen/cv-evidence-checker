import type { Priority, Requirement } from "./types";
import { isBullet, normalize, stripBullet } from "./text";
import { findSkills } from "./skills";

type JobSection = "required" | "preferred" | "ignore";

const REQUIRED_HEADINGS = [
  "requirements", "requirement", "qualifications", "required qualifications", "minimum qualifications", "basic qualifications",
  "what you'll need", "what you will need", "what we're looking for", "what we are looking for", "you have", "you should have",
  "must have", "must haves", "must-haves", "must-have", "who you are", "about you", "your profile", "skills and experience",
  "what you bring", "requirements and qualifications", "key requirements", "the ideal candidate", "you'll need", "you will need",
  "skills & experience", "experience", "required skills", "technical requirements", "job requirements", "what you need",
  "who we're looking for", "who we are looking for",
];
const PREFERRED_HEADINGS = [
  "preferred qualifications", "nice to have", "nice-to-have", "nice to haves", "bonus points", "bonus", "advantages",
  "it's a plus", "pluses", "extra credit", "would be great", "preferred", "desired qualifications", "additional qualifications",
  "preferred skills", "nice-to-haves", "good to have", "even better if", "bonus if you have", "it would be nice if",
];
const IGNORE_HEADINGS = [
  "about us", "about the company", "who we are", "benefits", "perks", "what we offer", "why join", "why join us",
  "compensation", "salary", "equal opportunity", "how to apply", "location", "responsibilities", "key responsibilities",
  "what you'll do", "what you will do", "the role", "your role", "day to day", "in this role", "about the role",
  "about the team", "our stack", "the team", "what you'll be doing", "your responsibilities", "role overview", "job description",
  "overview", "our culture", "eeo", "diversity",
];

function cleanHeading(line: string): string {
  return line
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[:!.?]+$/g, "")
    .replace(/^[#*\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function jobHeading(line: string): JobSection | null {
  if (isBullet(line)) return null;
  const c = cleanHeading(line);
  const words = c.split(" ").length;
  if (!c || words > 8) return null;
  const endsWithColon = /:\s*$/.test(line);
  const match = (list: string[]) => list.some((h) => c === h || (c.startsWith(h) && (endsWithColon || words <= 5)));
  // Check preferred first: "Preferred qualifications" also starts with a required-looking word.
  if (match(PREFERRED_HEADINGS)) return "preferred";
  if (match(IGNORE_HEADINGS)) return "ignore";
  if (match(REQUIRED_HEADINGS)) return "required";
  return null;
}

const PREFERRED_CUE = /\b(nice[\s-]to[\s-]have|preferred|preferably|is a plus|a plus|big plus|an advantage|advantage|advantageous|bonus|desired|desirable|ideally|would be great|good to have|is welcome|familiarity with .* is a plus)\b/i;

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

export function minYears(text: string): number | null {
  const m = text.match(/(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s*\+?\s*(?:(?:-|to|–)\s*\d{1,2}\s*)?\+?\s*(?:years?|yrs?)\b/i);
  if (!m) return null;
  const v = /\d/.test(m[1]) ? parseInt(m[1], 10) : NUMBER_WORDS[m[1].toLowerCase()];
  return v && v < 40 ? v : null;
}

const LOOKS_LIKE_REQUIREMENT = /\b(experience|years?|knowledge|proficien|familiar|degree|bachelor|master|b\.?sc|understanding|ability|skills?|expertise|background|hands-on|track record|fluent|english)\b/i;

export function parseJobPost(raw: string): Requirement[] {
  const text = normalize(raw);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  let section: JobSection | null = null;
  let sawRequirementSection = false;
  const picked: { text: string; section: JobSection | null }[] = [];

  for (const line of lines) {
    // Inline heading: "Requirements: 3+ years of React, TypeScript"
    const inline = line.match(/^([A-Za-z' -]{3,40}):\s+(.+)$/);
    if (inline) {
      const h = jobHeading(inline[1] + ":");
      if (h) {
        if (h !== "ignore") {
          sawRequirementSection = true;
          picked.push({ text: inline[2], section: h });
        }
        continue;
      }
    }
    const heading = jobHeading(line);
    if (heading) {
      section = heading;
      if (heading !== "ignore") sawRequirementSection = true;
      continue;
    }
    picked.push({ text: line, section });
  }

  const candidates = picked.filter((p) => {
    if (p.section === "ignore") return false;
    if (sawRequirementSection) return p.section === "required" || p.section === "preferred";
    // No headings at all: keep bullet-like lines that read like requirements.
    return LOOKS_LIKE_REQUIREMENT.test(p.text) || findSkills(p.text).length > 0;
  });

  const requirements: Requirement[] = [];
  for (const c of candidates) {
    const t = stripBullet(c.text);
    if (t.length < 4 || t.split(/\s+/).length > 60) continue;
    const { priority, reason } = classify(t, c.section);
    requirements.push({
      id: `r${requirements.length + 1}`,
      text: t,
      priority,
      priorityReason: reason,
      skills: findSkills(t),
      minYears: minYears(t),
    });
  }
  return requirements;
}

function classify(text: string, section: JobSection | null): { priority: Priority; reason: string } {
  const pref = text.match(PREFERRED_CUE);
  if (pref) return { priority: "preferred", reason: `The line says "${pref[0]}".` };
  const req = text.match(/\b(must|required|mandatory|essential)\b/i);
  if (req) return { priority: "required", reason: `The line says "${req[0]}".` };
  if (section === "preferred") return { priority: "preferred", reason: "Listed under a nice-to-have heading." };
  if (section === "required") return { priority: "required", reason: "Listed under a requirements heading." };
  return { priority: "required", reason: "No heading or wording marks it optional, so treated as required." };
}
