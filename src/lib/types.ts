export type Severity = "critical" | "warning" | "info";

export interface Risk {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
}

export interface CvLine {
  /** 0-based index in the extracted text */
  index: number;
  text: string;
  /** Canonical section name the line belongs to, or null before the first heading */
  section: SectionName | null;
}

export type SectionName =
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "projects"
  | "certifications"
  | "languages"
  | "volunteering"
  | "awards"
  | "publications"
  | "other";

export interface Contact {
  email: string | null;
  phone: string | null;
  linkedin: string | null;
  github: string | null;
  websites: string[];
  /** False when the address exists only inside a hyperlink, not as visible text */
  linkedinVisible: boolean;
  githubVisible: boolean;
}

export interface DateRange {
  start: { year: number; month: number };
  end: { year: number; month: number };
  ongoing: boolean;
  raw: string;
  lineIndex: number;
}

export interface ParsedCv {
  text: string;
  lines: CvLine[];
  sectionsFound: SectionName[];
  contact: Contact;
  skills: string[];
  dateRanges: DateRange[];
  /** Total months of experience from Experience-section date ranges, overlaps merged */
  experienceMonths: number | null;
  wordCount: number;
  /** Hyperlink addresses in the file that do not appear as visible text */
  hiddenLinks: string[];
}

export type Priority = "required" | "preferred";

export interface Requirement {
  id: string;
  text: string;
  priority: Priority;
  /** Why we chose that priority, shown to the user */
  priorityReason: string;
  skills: string[];
  minYears: number | null;
}

export type EvidenceStatus = "found" | "partial" | "listed-only" | "missing" | "check";

export interface Evidence {
  requirementId: string;
  status: EvidenceStatus;
  /** CV lines that support the requirement, quoted verbatim */
  quotes: { lineIndex: number; text: string; section: SectionName | null }[];
  missingSkills: string[];
  explanation: string;
  /** Job post spells a skill differently from the CV (exact-match recruiter search may miss it) */
  spellingNotes: { skill: string; jobForm: string; cvForms: string[] }[];
  /** "rules" or "llm" (LLM output is only kept when its quote is verbatim in the CV) */
  method: "rules" | "llm";
}

export interface Coverage {
  required: { total: number; withEvidence: number };
  preferred: { total: number; withEvidence: number };
}

export interface QualityCheck {
  id: string;
  status: "pass" | "improve" | "note";
  title: string;
  detail: string;
  /** CV lines the check is about, quoted verbatim */
  examples: { lineIndex: number; text: string }[];
}

export interface QualityReport {
  bullets: number;
  bulletsWithNumbers: number;
  skillsTotal: number;
  skillsShown: number;
  /** Skills that appear only in a skills list or summary, never in Experience or Projects */
  listedOnlySkills: string[];
  checks: QualityCheck[];
}

export interface ScoreItem {
  title: string;
  passed: boolean;
}

export interface Summary {
  passed: number;
  total: number;
  items: ScoreItem[];
  /** The most important things to change, in order */
  fixFirst: { title: string; detail: string }[];
}

export interface Report {
  summary: Summary;
  cv: ParsedCv;
  quality: QualityReport;
  requirements: Requirement[];
  evidence: Evidence[];
  coverage: Coverage;
  risks: Risk[];
  missingKeywords: string[];
  llmUsed: boolean;
}
