import test from "node:test";
import assert from "node:assert/strict";
import { isValidBackup } from "../src/lib/validation.js";
import { toCsv } from "../src/lib/csv.js";
import { seed } from "../src/lib/seed.js";
import { normalize } from "../src/lib/ledger.js";

test("sample data and its export are valid backups", () => {
  assert.equal(isValidBackup(seed), true);
  assert.equal(isValidBackup(normalize(seed)), true);
});

test("backups with broken records are refused", () => {
  const good = { properties: [], tenants: [], maintenance: [], expenses: [] };
  for (const bad of [{ tenants: [null] }, { tenants: [{ name: "x" }] }, { payments: [{}] }, { leases: "no" }, { expenses: undefined }]) {
    assert.equal(isValidBackup({ ...good, ...bad }), false, JSON.stringify(bad));
  }
});

test("csv quotes text and defuses formulas, including whitespace-prefixed formulas", () => {
  assert.equal(toCsv([['=1+1', 'a,"b"', -5]]), '\uFEFF\'=1+1,"a,""b""",-5\r\n');
  assert.equal(toCsv([[" =1+1", "\t+SUM(A1:A2)", "\n@cmd"]]), "\uFEFF' =1+1,'\t+SUM(A1:A2),\"'\n@cmd\"\r\n");
});
