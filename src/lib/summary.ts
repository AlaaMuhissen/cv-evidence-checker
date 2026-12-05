import type { QualityReport, Risk, ParsedCv, Summary } from "./types";

/**
 * A transparent "checks passed" count: our own readability and writing checks, each listed by name.
 * It is not a prediction of how any employer's ATS will rank the CV.
 */
export function summarize(cv: ParsedCv, risks: Risk[], quality: QualityReport): Summary {
  const has = (id: string) => risks.some((r) => r.id === id);
  const items = [
    { title: "Text can be read by software", passed: !has("no-text") },
    { title: "No unreadable characters", passed: !has("garbled") },
    { title: "Email written as text", passed: !has("no-email") },
    { title: "Phone written as text", passed: !has("no-phone") },
    { title: "LinkedIn address visible as text", passed: Boolean(cv.contact.linkedin && cv.contact.linkedinVisible) },
    { title: 'Standard "Experience" heading', passed: !has("no-experience") },
    { title: 'Standard "Education" heading', passed: !has("no-education") },
    { title: 'Standard "Skills" heading', passed: !has("no-skills") },
    { title: "Readable dates on roles", passed: !has("no-dates") },
    ...quality.checks.filter((c) => c.status !== "note").map((c) => ({ title: c.title, passed: c.status === "pass" })),
  ];

  const order = { critical: 0, warning: 1, info: 2 } as const;
  const fixFirst = [
    ...[...risks].filter((r) => r.severity !== "info").sort((a, b) => order[a.severity] - order[b.severity]).map((r) => ({ title: r.title, detail: r.detail })),
    ...quality.checks.filter((c) => c.status === "improve").map((c) => ({ title: c.title, detail: c.detail })),
  ].slice(0, 5);

  return { passed: items.filter((i) => i.passed).length, total: items.length, items, fixFirst };
}
