import { sha256Hex } from "./canonical";

export type MemoryFactSeed = {
  domain: "COMPANY" | "TECHNICAL" | "FINANCIAL" | "OPERATIONAL" | "WORKFORCE";
  key: string;
  value: string;
  status: "PROPOSED" | "VERIFIED" | "APPROVED";
  source: string;
  tags: string[];
};

const short = (text: string) => sha256Hex(text).slice(0, 10);

/** `.jeeva-team/decisions.md`: "- 2026-12-24 — text". Owner decisions are APPROVED facts. */
export function parseDecisions(markdown: string, source = ".jeeva-team/decisions.md"): MemoryFactSeed[] {
  const facts: MemoryFactSeed[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const match = /^- (\d{4}-\d{2}-\d{2}) [—-] (.+)$/.exec(raw.trim());
    if (!match) continue;
    const [, date, text] = match;
    if (!date || !text) continue;
    facts.push({ domain: "COMPANY", key: `decision:${date}:${short(text)}`, value: text.trim(), status: "APPROVED", source, tags: ["decision", date] });
  }
  return facts;
}

/** `.jeeva-team/open-issues.md`: "- [date] [area] severity text". Open issues are PROPOSED until verified. */
export function parseOpenIssues(markdown: string, source = ".jeeva-team/open-issues.md"): MemoryFactSeed[] {
  const facts: MemoryFactSeed[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const match = /^- \[(\d{4}-\d{2}-\d{2})\] \[([^\]]+)\] (\S+) (.+)$/.exec(raw.trim());
    if (!match) continue;
    const [, date, area, severity, text] = match;
    if (!date || !area || !severity || !text) continue;
    facts.push({ domain: "OPERATIONAL", key: `open-issue:${date}:${short(text)}`, value: `${severity} ${text.trim()}`, status: "PROPOSED", source, tags: ["open-issue", area.toLowerCase(), date] });
  }
  return facts;
}

/** One WORKFORCE fact per role playbook file. */
export function playbookFact(fileName: string, markdown: string, source = `.jeeva-team/roles/${fileName}`): MemoryFactSeed {
  const value = markdown.replace(/\r\n/g, "\n").trim().slice(0, 4000);
  return { domain: "WORKFORCE", key: `playbook:${fileName.replace(/\.md$/, "")}`, value, status: "VERIFIED", source, tags: ["playbook"] };
}
