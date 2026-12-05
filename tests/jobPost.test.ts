import { describe, expect, it } from "vitest";
import { jobHeading, minYears, parseJobPost } from "@/lib/jobPost";

describe("jobHeading", () => {
  it("recognizes requirement, nice-to-have and irrelevant headings", () => {
    expect(jobHeading("Requirements")).toBe("required");
    expect(jobHeading("What you'll need:")).toBe("required");
    expect(jobHeading("Nice to have")).toBe("preferred");
    expect(jobHeading("Preferred Qualifications")).toBe("preferred");
    expect(jobHeading("Benefits")).toBe("ignore");
    expect(jobHeading("Responsibilities")).toBe("ignore");
  });

  it("does not treat bullets as headings", () => {
    expect(jobHeading("- Requirements")).toBeNull();
  });
});

describe("minYears", () => {
  it("reads numbers, ranges and words", () => {
    expect(minYears("3+ years of experience")).toBe(3);
    expect(minYears("2-4 years with React")).toBe(2);
    expect(minYears("at least five years")).toBe(5);
    expect(minYears("Experience with React")).toBeNull();
  });
});

describe("parseJobPost", () => {
  const post = `About us
We sell software.

Responsibilities
- Build features in React

Requirements
- 3+ years of experience with TypeScript
- Experience with Docker - an advantage

Nice to have
- GraphQL
- Must know SQL

Benefits
- Free lunch`;

  const reqs = parseJobPost(post);

  it("keeps only requirement sections", () => {
    expect(reqs.map((r) => r.text)).toEqual([
      "3+ years of experience with TypeScript",
      "Experience with Docker - an advantage",
      "GraphQL",
      "Must know SQL",
    ]);
  });

  it("uses line wording before the section heading", () => {
    expect(reqs[0].priority).toBe("required");
    expect(reqs[1].priority).toBe("preferred"); // "advantage" inside Requirements
    expect(reqs[2].priority).toBe("preferred");
    expect(reqs[3].priority).toBe("required"); // "Must" inside Nice to have
  });

  it("explains each priority decision", () => {
    expect(reqs[1].priorityReason).toContain("advantage");
  });

  it("extracts skills and years per requirement", () => {
    expect(reqs[0].skills).toEqual(["TypeScript"]);
    expect(reqs[0].minYears).toBe(3);
  });

  it("falls back to requirement-like lines when there are no headings", () => {
    const r = parseJobPost("We are hiring.\n- 2 years of experience with Python\n- You will report to the CTO");
    expect(r.map((x) => x.text)).toEqual(["2 years of experience with Python"]);
  });

  it("reads inline headings", () => {
    const r = parseJobPost("Requirements: Strong React skills");
    expect(r[0].text).toBe("Strong React skills");
  });
});
