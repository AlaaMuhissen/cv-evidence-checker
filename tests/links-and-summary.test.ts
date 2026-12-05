import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractText } from "@/lib/extract";
import { analyze } from "@/lib/analyze";
import { mergeWrappedLines } from "@/lib/extract/pdf";

const TODAY = new Date("2026-12-01");

describe("hyperlinks hidden behind words", () => {
  it("finds a LinkedIn address that exists only inside a link and warns about it", async () => {
    const f = "tests/fixtures/hidden-linkedin.pdf";
    const ext = await extractText(new Uint8Array(readFileSync(f)), f);
    expect(ext.links).toContain("https://www.linkedin.com/in/sam-doe-123");

    const r = await analyze(ext, "", { today: TODAY });
    expect(r.cv.contact.linkedin).toBe("https://www.linkedin.com/in/sam-doe-123");
    expect(r.cv.contact.linkedinVisible).toBe(false);
    expect(r.cv.contact.githubVisible).toBe(true);
    const risk = r.risks.find((x) => x.id === "linkedin-hidden");
    expect(risk?.detail).toContain("linkedin.com/in/sam-doe-123");
    expect(r.risks.some((x) => x.id === "hidden-links")).toBe(true);
    expect(r.summary.fixFirst[0].title).toContain("LinkedIn");
  });
});

describe("mergeWrappedLines with bullets", () => {
  const line = (text: string) => ({ text, page: 1, bold: false });

  it("joins a bullet that wraps onto a line starting with a capital letter", () => {
    const out = mergeWrappedLines([line("• Built a React/TypeScript and"), line("Express/PostgreSQL platform for 50 customers."), line("• Next bullet.")]);
    expect(out.map((l) => l.text)).toEqual(["• Built a React/TypeScript and Express/PostgreSQL platform for 50 customers.", "• Next bullet."]);
  });

  it("does not join a heading after a bullet without a full stop", () => {
    const out = mergeWrappedLines([line("• Built the app. Live \u00B7 Code"), line("EDUCATION"), line("Skills")]);
    expect(out.map((l) => l.text)).toEqual(["• Built the app. Live \u00B7 Code", "EDUCATION", "Skills"]);
  });

  it("does not join a new role line that has dates", () => {
    const out = mergeWrappedLines([line("• Led the migration to PostgreSQL"), line("Software Engineer, Acme Jan 2020 - Dec 2021")]);
    expect(out).toHaveLength(2);
  });
});

describe("summary", () => {
  it("counts checks passed and lists every check by name", async () => {
    const text = readFileSync("tests/fixtures/cv-sample.txt", "utf8");
    const r = await analyze({ text, boldLines: new Set(), kind: "text", pageCount: null, unmappedChars: 0 }, "", { today: TODAY });
    expect(r.summary.total).toBe(r.summary.items.length);
    expect(r.summary.passed).toBe(r.summary.items.filter((i) => i.passed).length);
    expect(r.summary.items.find((i) => i.title.startsWith("LinkedIn"))?.passed).toBe(true);
    expect(r.summary.fixFirst.length).toBeLessThanOrEqual(5);
  });
});
