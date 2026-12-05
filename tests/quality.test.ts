import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCv } from "@/lib/cv";
import { bulletLines, checkQuality } from "@/lib/quality";
import { analyze } from "@/lib/analyze";

const TODAY = new Date("2026-12-01");
const parse = (t: string) => parseCv(t, new Set(), TODAY);
const check = (report: ReturnType<typeof checkQuality>, id: string) => report.checks.find((c) => c.id === id);

const CV = `Sam Doe
sam@example.com | +972 50 123 4567

Experience
Developer | Acme | 2021 - Present
- Responsible for maintaining the billing service and its database
- Developed a reporting dashboard used by 40 managers every week
- Developed an import tool in Python that removed manual data entry
- Developed internal APIs with Node.js for the mobile team
- I am a hardworking team player who loves clean code and testing

Skills
Python, Node.js, Docker, Kubernetes`;

describe("bulletLines", () => {
  it("keeps achievement lines and drops role and date lines", () => {
    const lines = bulletLines(parse(CV)).map((l) => l.text);
    expect(lines).toHaveLength(5);
    expect(lines).not.toContain("Developer | Acme | 2021 - Present");
  });
});

describe("checkQuality", () => {
  const q = checkQuality(parse(CV));

  it("finds skills that are listed but never shown", () => {
    expect(q.listedOnlySkills).toEqual(["Docker", "Kubernetes"]);
    expect(check(q, "listed-only-skills")?.status).toBe("improve");
  });

  it("counts bullets with numbers and quotes ones without", () => {
    expect(q.bullets).toBe(5);
    expect(q.bulletsWithNumbers).toBe(1);
    expect(check(q, "numbers")?.status).toBe("improve");
    expect(check(q, "numbers")?.examples.length).toBeGreaterThan(0);
  });

  it("counts written numbers as numbers", () => {
    const r = checkQuality(parse("Experience\nDev | Co | 2020 - 2022\n- Built a component library used by four product teams"));
    expect(r.bulletsWithNumbers).toBe(1);
  });

  it("flags duty phrases, repeated verbs, first person and cliches", () => {
    expect(check(q, "weak-openings")?.examples[0].text).toMatch(/^Responsible for/);
    expect(check(q, "repeated-verbs")?.title).toContain("Developed");
    expect(check(q, "first-person")).toBeDefined();
    expect(check(q, "cliches")?.title).toContain("hardworking");
  });

  it("notes missing profile links", () => {
    expect(check(q, "links")?.title).toContain("LinkedIn and GitHub");
  });

  it("passes a CV that shows every skill and uses numbers", () => {
    const good = checkQuality(
      parse(`Experience
Engineer | Co | 2020 - 2024
- Built a Python service that cut report time from 3 hours to 10 minutes
- Moved 12 services to Docker and halved deploy failures in 2023
Skills
Python, Docker
linkedin.com/in/x github.com/x`),
    );
    expect(good.checks.every((c) => c.status === "pass")).toBe(true);
  });

  it("explains when there are no achievement bullets", () => {
    expect(checkQuality(parse("Skills\nPython, React")).checks.some((c) => c.id === "no-bullets")).toBe(true);
  });
});

describe("analyze without a job post", () => {
  it("still returns CV checks and readability results", async () => {
    const text = readFileSync("tests/fixtures/cv-sample.txt", "utf8");
    const r = await analyze({ text, boldLines: new Set(), kind: "text", pageCount: null, unmappedChars: 0 }, "", { today: TODAY });
    expect(r.requirements).toEqual([]);
    expect(r.quality.bullets).toBeGreaterThan(0);
    expect(r.quality.checks.length).toBeGreaterThan(0);
  });
});
