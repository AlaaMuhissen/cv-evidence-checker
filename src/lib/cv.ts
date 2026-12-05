import type { Contact, CvLine, DateRange, ParsedCv, SectionName } from "./types";
import { countWords, normalize, stripBullet } from "./text";
import { findSkills } from "./skills";

const SECTION_HEADINGS: Record<SectionName, string[]> = {
  summary: ["summary", "professional summary", "profile", "professional profile", "about", "about me", "objective", "career objective", "personal statement", "overview"],
  experience: ["experience", "work experience", "professional experience", "employment", "employment history", "work history", "career history", "relevant experience", "industry experience", "experience and projects"],
  education: ["education", "academic background", "education and training", "academic education", "studies"],
  skills: ["skills", "technical skills", "core skills", "key skills", "technologies", "tech stack", "technical stack", "competencies", "core competencies", "tools", "skills and tools", "tools and technologies", "skills & tools", "tools & technologies", "technical expertise"],
  projects: ["projects", "personal projects", "selected projects", "side projects", "key projects", "portfolio", "academic projects", "featured projects"],
  certifications: ["certifications", "certificates", "licenses", "licenses and certifications", "licenses & certifications", "courses", "training", "certifications and courses"],
  languages: ["languages", "spoken languages"],
  volunteering: ["volunteering", "volunteer experience", "volunteer work", "community", "community involvement", "leadership and volunteering", "leadership"],
  awards: ["awards", "honors", "honours", "achievements", "awards and honors", "awards & achievements"],
  publications: ["publications", "papers"],
  other: ["interests", "hobbies", "references", "additional information", "military service"],
};

const HEADING_LOOKUP = new Map<string, SectionName>();
for (const [section, names] of Object.entries(SECTION_HEADINGS) as [SectionName, string[]][]) {
  for (const n of names) HEADING_LOOKUP.set(n, section);
}

/** Returns the section a line introduces, or null if it is not a heading. */
export function headingSection(line: string, bold = false): SectionName | null {
  const cleaned = line
    .replace(/[:|•\-_=*#]+$/g, "")
    .replace(/^[#*\s]+/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (!cleaned || cleaned.split(" ").length > 5) return null;
  const exact = HEADING_LOOKUP.get(cleaned);
  if (exact) return exact;
  // Bold or ALL CAPS short lines that start with a known heading word ("EXPERIENCE (5 YEARS)")
  const isCaps = line === line.toUpperCase() && /[A-Z]/.test(line);
  if (bold || isCaps) {
    for (const [name, section] of HEADING_LOOKUP) {
      if (cleaned.startsWith(name + " ") || cleaned.startsWith(name + " (")) return section;
    }
  }
  return null;
}

export function extractContact(text: string): Contact {
  const email = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0] ?? null;
  const phone =
    text
      .match(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g)
      ?.find((m) => m.replace(/\D/g, "").length >= 9 && m.replace(/\D/g, "").length <= 15 && !/^(19|20)\d{2}[\s.-]/.test(m)) ?? null;
  const linkedin = text.match(/(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+\/?/i)?.[0] ?? null;
  const github = text.match(/(?:https?:\/\/)?github\.com\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)?/i)?.[0] ?? null;
  const websites = (text.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:dev|io|app|me|com|net|org|vercel\.app)(?:\/[^\s,]*)?/gi) ?? []).filter(
    (u) => !/linkedin\.com|github\.com|@/.test(u) && !(email && email.includes(u)),
  );
  return {
    email,
    phone: phone?.trim() ?? null,
    linkedin,
    github,
    websites: [...new Set(websites)].slice(0, 5),
    linkedinVisible: linkedin !== null,
    githubVisible: github !== null,
  };
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const MONTH_RE = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATE_RE = `(?:${MONTH_RE}\\s*\\d{4}|\\d{1,2}[/.]\\d{4}|\\d{4})`;
const END_RE = `(?:${DATE_RE}|present|current|now|today|ongoing)`;
const RANGE_RE = new RegExp(`(${DATE_RE})\\s*(?:-|to|until|\\u2013|\\u2014)\\s*(${END_RE})`, "gi");

function parseDate(token: string, isEnd: boolean, today: Date): { year: number; month: number; ongoing: boolean } | null {
  const t = token.toLowerCase().trim();
  if (/present|current|now|today|ongoing/.test(t)) {
    return { year: today.getFullYear(), month: today.getMonth() + 1, ongoing: true };
  }
  let m = t.match(new RegExp(`^(${MONTH_RE})\\s*(\\d{4})$`));
  if (m) return { year: +m[2], month: MONTHS[m[1].slice(0, 3)] ?? 1, ongoing: false };
  m = t.match(/^(\d{1,2})[/.](\d{4})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return { year: +m[2], month: +m[1], ongoing: false };
  m = t.match(/^(\d{4})$/);
  // Year-only dates count from January (start) to January (end): a deliberately conservative choice.
  if (m) return { year: +m[1], month: 1, ongoing: false };
  void isEnd;
  return null;
}

const DANGLING_RANGE_RE = new RegExp(`${DATE_RE}\\s*(?:-|to|until|\\u2013|\\u2014)\\s*(?:${MONTH_RE})?\\s*$`, "i");

export function extractDateRanges(lines: CvLine[], today = new Date()): DateRange[] {
  const ranges: DateRange[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let text = line.text;
    // A range split over two lines by wrapping: "February 2022 - August" + "2022"
    if (!new RegExp(RANGE_RE.source, "i").test(text) && DANGLING_RANGE_RE.test(text) && lines[i + 1]) {
      text = `${text} ${lines[i + 1].text}`;
    }
    for (const match of text.matchAll(RANGE_RE)) {
      const start = parseDate(match[1], false, today);
      const end = parseDate(match[2], true, today);
      if (!start || !end) continue;
      if (start.year < 1960 || end.year > today.getFullYear() + 1) continue;
      const startIdx = start.year * 12 + start.month;
      const endIdx = end.year * 12 + end.month;
      if (endIdx < startIdx) continue;
      ranges.push({
        start: { year: start.year, month: start.month },
        end: { year: end.year, month: end.month },
        ongoing: end.ongoing,
        raw: match[0],
        lineIndex: line.index,
      });
    }
  }
  return ranges;
}

/** Removes the first date range from a line: "Developer | Acme | Jan 2020 - Present" -> "Developer | Acme". */
export function stripDateRange(text: string): { rest: string; hadRange: boolean } {
  const re = new RegExp(RANGE_RE.source, "i");
  if (!re.test(text)) return { rest: text, hadRange: false };
  const rest = text
    .replace(re, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s|,\-\u2013\u2014\u00B7]+|[\s|,\-\u2013\u2014\u00B7(]+$/g, "")
    .trim();
  return { rest, hadRange: true };
}

/** Sum of months across ranges after merging overlaps (two parallel jobs are not double counted). */
export function mergedMonths(ranges: DateRange[]): number {
  const spans = ranges
    .map((r) => [r.start.year * 12 + r.start.month, r.end.year * 12 + r.end.month] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const s of spans) {
    if (!cur) cur = [...s];
    else if (s[0] <= cur[1]) cur[1] = Math.max(cur[1], s[1]);
    else {
      total += cur[1] - cur[0];
      cur = [...s];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}

const bareUrl = (u: string) => u.toLowerCase().replace(/^mailto:/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

export function parseCv(rawText: string, boldLines: Set<string> = new Set(), today = new Date(), links: string[] = []): ParsedCv {
  const text = normalize(rawText);
  const lines: CvLine[] = [];
  const sectionsFound: SectionName[] = [];
  let section: SectionName | null = null;

  text.split("\n").forEach((t) => {
    if (!t.trim()) return;
    const heading = headingSection(t, boldLines.has(t));
    if (heading) {
      section = heading;
      if (!sectionsFound.includes(heading)) sectionsFound.push(heading);
    }
    lines.push({ index: lines.length, text: t, section: heading ? heading : section });
  });

  const dateRanges = extractDateRanges(lines, today);
  const experienceRanges = dateRanges.filter((r) => lines[r.lineIndex]?.section === "experience");
  const experienceMonths = experienceRanges.length ? mergedMonths(experienceRanges) : null;

  const contact = extractContact(text);
  // A profile link that exists only inside a hyperlink (the CV shows the word "LinkedIn").
  if (!contact.linkedin) contact.linkedin = links.find((l) => /linkedin\.com\/in\//i.test(l)) ?? null;
  if (!contact.github) contact.github = links.find((l) => /github\.com\/[^/]+\/?$/i.test(l)) ?? null;
  const visible = text.toLowerCase();
  const hiddenLinks = links.filter((l) => !l.startsWith("mailto:") && !visible.includes(bareUrl(l)));

  return {
    text,
    lines,
    sectionsFound,
    contact,
    hiddenLinks,
    skills: findSkills(text),
    dateRanges,
    experienceMonths,
    wordCount: countWords(text),
  };
}

/** Lines that are not headings, with bullets removed, for quoting. */
export function contentLines(cv: ParsedCv): { index: number; text: string; section: SectionName | null }[] {
  return cv.lines
    .filter((l) => !headingSection(l.text))
    .map((l) => ({ index: l.index, text: stripBullet(l.text), section: l.section }))
    .filter((l) => l.text.length > 0);
}
