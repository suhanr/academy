import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIT_ACTIONS } from "@/server/security/audit-view";

const ROOT = path.resolve(__dirname, "../../src/server");
const code = readdirSync(ROOT, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".ts") && !f.endsWith("audit-view.ts"))
  .map((f) => readFileSync(path.join(ROOT, f), "utf8"))
  .join("\n");

describe("the change log", () => {
  it("has a sentence for every action the server records", () => {
    const recorded = new Set<string>();
    // `action: "x.y"`, `log("x.y"` and both sides of `cond ? "x.y" : "x.z"` after either of them.
    for (const m of code.matchAll(/(?:\baction:\s*|\blog\()([^\n]*)/g)) {
      for (const a of m[1].matchAll(/"([a-zA-Z]+\.[a-zA-Z]+)"/g)) recorded.add(a[1]);
    }
    expect(recorded.size).toBeGreaterThan(30);
    expect([...recorded].filter((a) => !(AUDIT_ACTIONS as readonly string[]).includes(a))).toEqual([]);
  });
});
