import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCv } from "@/lib/cv";
import { matchRequirement } from "@/lib/match";
import { parseJobPost } from "@/lib/jobPost";
import { analyze } from "@/lib/analyze";

const TODAY = new Date("2026-12-01");
const cvText = readFileSync("tests/fixtures/cv-sample.txt", "utf8");
const jobText = readFileSync("tests/fixtures/job-sample.txt", "utf8");
const cv = parseCv(cvText, new Set(), TODAY);

function status(requirement: string, job = `Requirements\n- ${requirement}`) {
  const [req] = parseJobPost(job);
  return matchRequirement(req, cv, job);
}

describe("matchRequirement", () => {
  it("marks skills used in Experience as shown and quotes the line", () => {
    const e = status("Experience with React and TypeScript");
    expect(e.status).toBe("found");
    expect(e.quotes[0].section).toBe("experience");
    expect(cvText).toContain(e.quotes[0].text);
  });

  it("flags skills that appear only in the Skills list", () => {
    expect(status("Experience deploying with Docker").status).toBe("listed-only");
  });

  it("reports partial matches and names the missing skill", () => {
    const e = status("Experience with React and GraphQL");
    expect(e.status).toBe("partial");
    expect(e.missingSkills).toEqual(["GraphQL"]);
  });

  it("treats 'or' requirements as satisfied by one skill", () => {
    expect(status("Experience with PostgreSQL or MySQL").status).toBe("found");
  });

  it("marks absent skills as missing", () => {
    expect(status("Experience with Kubernetes").status).toBe("missing");
  });

  it("checks total years from Experience dates", () => {
    expect(status("5+ years of experience as a developer").status).toBe("found");
    expect(status("8+ years of experience as a developer").status).toBe("missing");
  });

  it("downgrades a skill match when total years are short", () => {
    const e = status("8+ years of experience with React");
    expect(e.status).toBe("partial");
    expect(e.explanation).toContain("8+");
  });

  it("finds degrees in Education", () => {
    const e = status("B.Sc. in Computer Science or equivalent");
    expect(e.status).toBe("found");
    expect(e.quotes[0].section).toBe("education");
  });

  it("leaves soft requirements for the user to judge", () => {
    expect(status("Excellent communication skills").status).toBe("check");
  });

  it("warns when the post spells a skill differently from the CV", () => {
    const cv2 = parseCv("Experience\nDev | Acme | 2020 - 2022\n- Built services in NodeJS", new Set(), TODAY);
    const job = "Requirements\n- Experience with Node.js";
    const [req] = parseJobPost(job);
    const e = matchRequirement(req, cv2, job);
    expect(e.status).toBe("found");
    expect(e.spellingNotes).toEqual([{ skill: "Node.js", jobForm: "Node.js", cvForms: ["NodeJS"] }]);
  });
});

describe("analyze", () => {
  it("produces coverage counts and missing keywords", async () => {
    const r = await analyze({ text: cvText, boldLines: new Set(), kind: "text", pageCount: null, unmappedChars: 0 }, jobText, { today: TODAY });
    expect(r.coverage.required).toEqual({ total: 6, withEvidence: 5 });
    expect(r.coverage.preferred).toEqual({ total: 3, withEvidence: 0 });
    expect(r.missingKeywords).toEqual(expect.arrayContaining(["GraphQL", "Next.js", "AWS", "GCP"]));
  });

  it("gives the same results whatever the candidate's name is", async () => {
    const run = (text: string) => analyze({ text, boldLines: new Set(), kind: "text", pageCount: null, unmappedChars: 0 }, jobText, { today: TODAY });
    const a = await run(cvText);
    const b = await run(cvText.replace("Dana Levi", "Mohammed Abu Ahmad"));
    expect(b.evidence).toEqual(a.evidence);
    expect(b.coverage).toEqual(a.coverage);
  });
});
