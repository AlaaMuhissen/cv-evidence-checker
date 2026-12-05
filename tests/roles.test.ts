import { describe, expect, it } from "vitest";
import { parseCv, stripDateRange } from "@/lib/cv";
import { checkRoleLines, roleLines } from "@/lib/quality";

const TODAY = new Date("2026-12-01");
const cv = (experience: string) => parseCv(`Experience\n${experience}\nEducation\nB.Sc. 2020`, new Set(), TODAY);

describe("stripDateRange", () => {
  it("removes the date range and leftover separators", () => {
    expect(stripDateRange("Developer | Acme | Jan 2020 - Present")).toEqual({ rest: "Developer | Acme", hadRange: true });
    expect(stripDateRange("No dates here").hadRange).toBe(false);
  });
});

describe("checkRoleLines", () => {
  it("passes consistent Title | Company | Dates lines", () => {
    const c = checkRoleLines(cv("Developer | Acme | Jan 2022 - Present\n- Built things\nIntern | Beta | Jun 2021 - Dec 2021"));
    expect(c?.status).toBe("pass");
  });

  it("flags a role with no company and says when it is the first role listed", () => {
    const c = checkRoleLines(cv("Freelance Full-Stack Developer Jul 2024 - Present\n- Built things\nDeveloper | Acme | 2020 - 2023"));
    expect(c?.status).toBe("improve");
    expect(c?.detail).toContain("no company name");
    expect(c?.detail).toContain("first role listed");
    expect(c?.examples[0].text).toContain("Freelance");
  });

  it("flags comma lines with three or more parts as ambiguous", () => {
    const c = checkRoleLines(cv("Implementation Specialist, Medical Systems, Compie Feb 2026 - Present"));
    expect(c?.detail).toContain("three or more parts");
  });

  it("flags mixed separators", () => {
    const c = checkRoleLines(cv("Developer, Acme Jan 2022 - Present\nIntern | Beta | 2021 - 2022"));
    expect(c?.detail).toContain("different separators");
  });

  it("ignores date-only lines and bullets", () => {
    expect(roleLines(cv("Jan 2020 - Mar 2022\n- Led a team from 2020 - 2021 on payments"))).toEqual([]);
  });

  it("returns nothing when there are no dated role lines", () => {
    expect(checkRoleLines(cv("Developer at Acme"))).toBeNull();
  });
});
