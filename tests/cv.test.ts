import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractContact, headingSection, mergedMonths, parseCv } from "@/lib/cv";
import { mergeWrappedLines } from "@/lib/extract/pdf";

const TODAY = new Date("2026-12-01");
const sample = readFileSync("tests/fixtures/cv-sample.txt", "utf8");

describe("headingSection", () => {
  it("recognizes common headings in any case", () => {
    expect(headingSection("EXPERIENCE")).toBe("experience");
    expect(headingSection("Work Experience:")).toBe("experience");
    expect(headingSection("Technical Skills")).toBe("skills");
    expect(headingSection("Education")).toBe("education");
  });

  it("does not treat creative headings or sentences as headings", () => {
    expect(headingSection("Where I've Worked")).toBeNull();
    expect(headingSection("Experience building React apps for clients")).toBeNull();
  });
});

describe("extractContact", () => {
  it("finds email, phone and profile links", () => {
    const c = extractContact("dana@example.com | +972 50 123 4567 | linkedin.com/in/dana | github.com/dana");
    expect(c.email).toBe("dana@example.com");
    expect(c.phone).toBe("+972 50 123 4567");
    expect(c.linkedin).toBe("linkedin.com/in/dana");
    expect(c.github).toBe("github.com/dana");
  });

  it("does not mistake a year range for a phone number", () => {
    expect(extractContact("2019 - 2024 B.Sc.").phone).toBeNull();
  });
});

describe("parseCv", () => {
  const cv = parseCv(sample, new Set(), TODAY);

  it("assigns lines to sections", () => {
    expect(cv.sectionsFound).toEqual(["summary", "experience", "education", "skills"]);
    const line = cv.lines.find((l) => l.text.includes("GitHub Actions"));
    expect(line?.section).toBe("experience");
  });

  it("counts experience months from Experience dates only, overlaps once", () => {
    // 06/2021-12/2022 = 18 months, Jan 2023-Dec 2026 = 47 months. Education 2019-2024 is ignored.
    expect(cv.experienceMonths).toBe(65);
  });

  it("merges overlapping jobs", () => {
    const r = (s: [number, number], e: [number, number]) => ({ start: { year: s[0], month: s[1] }, end: { year: e[0], month: e[1] }, ongoing: false, raw: "", lineIndex: 0 });
    expect(mergedMonths([r([2020, 1], [2021, 1]), r([2020, 7], [2021, 7])])).toBe(18);
  });

  it("reads a date range split across two lines", () => {
    const c = parseCv("Experience\nIntern | Acme | February 2022 - August\n2022\n- Did things", new Set(), TODAY);
    expect(c.experienceMonths).toBe(6);
  });
});

describe("mergeWrappedLines", () => {
  it("joins wrapped bullet text but keeps contact lines separate", () => {
    const lines = [
      { text: "Built dashboards that feed weekly", page: 1, bold: false },
      { text: "revenue reports", page: 1, bold: false },
      { text: "Data Analyst", page: 1, bold: false },
      { text: "dana@example.com | +972 50 123 4567", page: 1, bold: false },
    ];
    expect(mergeWrappedLines(lines).map((l) => l.text)).toEqual([
      "Built dashboards that feed weekly revenue reports",
      "Data Analyst",
      "dana@example.com | +972 50 123 4567",
    ]);
  });
});
