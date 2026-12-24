import { describe, expect, it } from "vitest";
import { agentConfigHash, AI_AGENTS, AI_DEPARTMENTS, CEO_ID, registryStats, validateRegistry } from "@/lib/ai-ops/registry";
import { AI_TOOLS } from "@/lib/ai-ops/registry/tools";
import { parseDecisions, parseOpenIssues, playbookFact } from "@/lib/ai-ops/memory-import";

describe("AI agent registry", () => {
  it("is valid", () => {
    expect(validateRegistry()).toEqual([]);
  });

  it("has the approved shape: 16 departments, 16 directors, 123 specialists, 1 CEO", () => {
    expect(registryStats()).toEqual({ departments: 16, directors: 16, specialists: 123, total: 140 });
    expect(AI_AGENTS.filter((a) => a.kind === "CEO").map((a) => a.id)).toEqual([CEO_ID]);
    expect(new Set(AI_DEPARTMENTS.map((d) => d.code)).size).toBe(AI_DEPARTMENTS.length);
  });

  it("routes every specialist to its director and every director to the CEO", () => {
    for (const agent of AI_AGENTS) {
      if (agent.kind === "DIRECTOR") expect(agent.reportsTo).toBe(CEO_ID);
      if (agent.kind === "SPECIALIST") expect(agent.reportsTo).toBe(`${agent.departmentId}.director`);
    }
  });

  it("has no tool that moves money, deletes data or touches secrets", () => {
    const names = Object.keys(AI_TOOLS).join(" ");
    expect(names).not.toMatch(/refund\.create|payout|transfer|bank|delete|drop|destroy|secret|password/);
  });

  it("gives every agent the Never rules", () => {
    for (const agent of AI_AGENTS) expect(agent.instructions).toContain("Never move money");
  });

  it("hashes configs deterministically", () => {
    const first = AI_AGENTS[0]!;
    expect(agentConfigHash(first)).toBe(agentConfigHash({ ...first }));
    expect(agentConfigHash(first)).not.toBe(agentConfigHash({ ...first, maxLevel: "L2" }));
  });
});

describe("team memory import", () => {
  it("reads owner decisions as approved company facts", () => {
    const facts = parseDecisions("# Owner decisions\n\n- 2026-12-24 — Theme stays Noir & Gold.\nnot a fact\n- 2026-12-25 — Phase 1 only.");
    expect(facts).toHaveLength(2);
    expect(facts[0]).toMatchObject({ domain: "COMPANY", status: "APPROVED", value: "Theme stays Noir & Gold." });
    expect(parseDecisions("- 2026-12-24 — Theme stays Noir & Gold.")[0]!.key).toBe(facts[0]!.key);
  });

  it("reads open issues as proposed operational facts", () => {
    const facts = parseOpenIssues("- [2026-12-24] [Ops] 🟢 Seller ledger first run expected — confirm.");
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ domain: "OPERATIONAL", status: "PROPOSED", tags: ["open-issue", "ops", "2026-12-24"] });
  });

  it("turns a playbook into one workforce fact", () => {
    expect(playbookFact("01-site-reliability-engineer.md", "# SRE\r\nChecks health.")).toMatchObject({ key: "playbook:01-site-reliability-engineer", value: "# SRE\nChecks health.", domain: "WORKFORCE" });
  });
});
