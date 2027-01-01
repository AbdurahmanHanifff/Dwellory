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


test("backups reject invalid occupancy, rent, expense and ledger values", () => {
  const base = {
    properties: [{ name: "House", units: 2, occupied: 1, value: 0 }],
    tenants: [{ name: "Tenant", rent: 100, dueDay: 28, start: "2026-01-01" }],
    maintenance: [{ title: "Leak", cost: 0, dueDate: "2026-02-01" }],
    expenses: [{ title: "Repair", amount: 10, date: "2026-02-01" }],
    leases: [{ start: "2026-01-01", end: "2026-12-31", deposit: 0 }],
    payments: [{ month: "2026-02-01", due: 100, paid: 50 }],
  };
  assert.equal(isValidBackup(base), true);

  assert.equal(isValidBackup({ ...base, properties: [{ ...base.properties[0], occupied: 3 }] }), false);
  assert.equal(isValidBackup({ ...base, tenants: [{ ...base.tenants[0], rent: -1 }] }), false);
  assert.equal(isValidBackup({ ...base, tenants: [{ ...base.tenants[0], dueDay: 29 }] }), false);
  assert.equal(isValidBackup({ ...base, expenses: [{ ...base.expenses[0], amount: 0 }] }), false);
  assert.equal(isValidBackup({ ...base, leases: [{ ...base.leases[0], end: "2025-12-31" }] }), false);
  assert.equal(isValidBackup({ ...base, payments: [{ ...base.payments[0], paid: 101 }] }), false);
  assert.equal(isValidBackup({ ...base, payments: [{ ...base.payments[0], month: "2026-02-02" }] }), false);
});
