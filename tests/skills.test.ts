import { describe, expect, it } from "vitest";
import { findSkills, skillSurfaceForms } from "@/lib/skills";

describe("findSkills", () => {
  it("maps aliases to one canonical name", () => {
    expect(findSkills("Built APIs with NodeJS and ReactJS")).toEqual(["React", "Node.js"]);
    expect(findSkills("Deployed to k8s with Docker")).toEqual(["Docker", "Kubernetes"]);
  });

  it("does not match a skill inside a longer word", () => {
    expect(findSkills("JavaScript developer")).toEqual(["JavaScript"]);
    expect(findSkills("JavaScript developer")).not.toContain("Java");
  });

  it("prefers the longest overlapping match", () => {
    expect(findSkills("Tailwind CSS")).toEqual(["Tailwind CSS"]);
    expect(findSkills("React Native app")).toEqual(["React Native"]);
    expect(findSkills("React Native and React web")).toEqual(["React", "React Native"]);
  });

  it("handles symbols in skill names", () => {
    expect(findSkills("C#, C++ and .NET Core")).toEqual(["C#", "C++", ".NET"]);
  });

  it("matches short ambiguous names only in their exact case", () => {
    expect(findSkills("Services written in Go")).toContain("Go");
    expect(findSkills("go to market plan")).not.toContain("Go");
  });

  it("returns the exact spellings used in a text", () => {
    expect(skillSurfaceForms("Node.js and nodejs", "Node.js").sort()).toEqual(["Node.js", "nodejs"]);
  });
});
