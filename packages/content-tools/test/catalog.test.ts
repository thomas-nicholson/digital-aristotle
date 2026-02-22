import { describe, expect, it } from "vitest";
import { getCatalog, getSkillById, getQuestionsForSkill } from "../src/catalog.js";

describe("content catalog", () => {
  it("loads common core starter data", () => {
    const catalog = getCatalog();
    expect(catalog.skills.length).toBeGreaterThan(0);
    expect(catalog.questions.length).toBeGreaterThan(0);
  });

  it("finds skill and attached questions", () => {
    const skill = getSkillById("hs-alg-2");
    expect(skill?.title).toContain("linear equations");

    const questions = getQuestionsForSkill("hs-alg-2");
    expect(questions.length).toBeGreaterThan(0);
  });
});
