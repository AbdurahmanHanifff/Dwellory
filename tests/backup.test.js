import test from "node:test";
import assert from "node:assert/strict";
import { isValidBackup } from "../src/lib/validation.js";
import { MAX_BACKUP_BYTES, parseBackupFile, serializeBackup } from "../src/lib/backup.js";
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
    properties: [{ id: "p1", name: "House", units: 2, occupied: 1, value: 0 }],
    tenants: [{ id: "t1", name: "Tenant", property: "p1", rent: 100, dueDay: 28, start: "2026-01-01" }],
    maintenance: [{ id: "m1", property: "p1", title: "Leak", cost: 0, dueDate: "2026-02-01" }],
    expenses: [{ id: "e1", property: "p1", title: "Repair", amount: 10, date: "2026-02-01" }],
    leases: [{ id: "l1", tenant: "t1", property: "p1", start: "2026-01-01", end: "2026-12-31", deposit: 0 }],
    payments: [{ id: "pay1", tenant: "t1", month: "2026-02-01", due: 100, paid: 50 }],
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


test("backups reject missing and cross-workspace record references", () => {
  const good = {
    properties: [{ id: 1, name: "House", units: 1, occupied: 1 }],
    tenants: [{ id: 2, name: "Tenant", property: 1, rent: 100 }],
    maintenance: [],
    expenses: [],
    leases: [{ id: 3, tenant: 2, property: 1, start: "2026-01-01" }],
    payments: [{ id: 4, tenant: 2, month: "2026-02-01", due: 100, paid: 0 }],
  };
  assert.equal(isValidBackup(good), true);
  assert.equal(isValidBackup({ ...good, tenants: [{ ...good.tenants[0], property: 99 }] }), false);
  assert.equal(isValidBackup({ ...good, leases: [{ ...good.leases[0], tenant: 99 }] }), false);
  assert.equal(isValidBackup({ ...good, payments: [{ ...good.payments[0], tenant: 99 }] }), false);
  assert.equal(isValidBackup({ ...good, properties: [good.properties[0], good.properties[0]] }), false);
  assert.equal(isValidBackup({ ...good, payments: [good.payments[0], { ...good.payments[0], id: 5 }] }), false);
});


test("backup IDs cannot inject calendar lines or unbounded identifiers", () => {
  const good = {
    properties: [{ id: "p1", name: "House", units: 1, occupied: 1 }],
    tenants: [{ id: "t1", name: "Tenant", property: "p1", rent: 100 }],
    maintenance: [],
    expenses: [],
  };
  assert.equal(isValidBackup(good), true);
  assert.equal(isValidBackup({ ...good, tenants: [{ ...good.tenants[0], id: "tenant" + String.fromCharCode(13, 10) + "BEGIN:VEVENT" }] }), false);
  assert.equal(isValidBackup({ ...good, tenants: [{ ...good.tenants[0], id: "tenant/one" }] }), false);
  assert.equal(isValidBackup({ ...good, tenants: [{ ...good.tenants[0], id: "x".repeat(129) }] }), false);
});


test("backups reject monetary and unit values beyond PostgreSQL column ranges", () => {
  const good = {
    properties: [{ id: "p1", name: "House", units: 2, occupied: 1, value: 100 }],
    tenants: [{ id: "t1", name: "Tenant", property: "p1", rent: 100 }],
    maintenance: [{ id: "m1", property: "p1", title: "Leak", cost: 0 }],
    expenses: [{ id: "e1", property: "p1", title: "Repair", amount: 10 }],
    leases: [{ id: "l1", tenant: "t1", property: "p1", start: "2026-01-01", deposit: 0 }],
    payments: [{ id: "pay1", tenant: "t1", month: "2026-02-01", due: 100, paid: 0 }],
  };
  assert.equal(isValidBackup(good), true);
  assert.equal(isValidBackup({ ...good, properties: [{ ...good.properties[0], units: 2_147_483_648 }] }), false);
  assert.equal(isValidBackup({ ...good, properties: [{ ...good.properties[0], value: 1_000_000_000_000 }] }), false);
  assert.equal(isValidBackup({ ...good, tenants: [{ ...good.tenants[0], rent: 10_000_000_000 }] }), false);
  assert.equal(isValidBackup({ ...good, maintenance: [{ ...good.maintenance[0], cost: 10_000_000_000 }] }), false);
  assert.equal(isValidBackup({ ...good, expenses: [{ ...good.expenses[0], amount: 10_000_000_000 }] }), false);
  assert.equal(isValidBackup({ ...good, leases: [{ ...good.leases[0], deposit: 10_000_000_000 }] }), false);
  assert.equal(isValidBackup({ ...good, payments: [{ ...good.payments[0], due: 10_000_000_000 }] }), false);
});


test("backup validation enforces database text lengths and enum values", () => {
  const base = {
    properties: [{ id: "p1", name: "House", units: 1, occupied: 0 }],
    tenants: [{ id: "t1", name: "Tenant", property: "p1", unit: "1A", rent: 100, email: "", phone: "" }],
    maintenance: [{ id: "m1", property: "p1", title: "Leak", priority: "normal", status: "open", notes: "" }],
    expenses: [{ id: "e1", title: "Repair", amount: 10, date: "2026-02-01", category: "repairs" }],
    leases: [{ id: "l1", tenant: "t1", property: "p1", start: "2026-01-01", status: "active", notes: "" }],
    payments: [{ id: "pay1", tenant: "t1", month: "2026-02-01", due: 100, paid: 0, method: "cash", reference: "" }],
  };
  assert.equal(isValidBackup(base), true);
  assert.equal(isValidBackup({ ...base, properties: [{ ...base.properties[0], name: "P".repeat(121) }] }), false);
  assert.equal(isValidBackup({ ...base, tenants: [{ ...base.tenants[0], name: "T".repeat(161) }] }), false);
  assert.equal(isValidBackup({ ...base, tenants: [{ ...base.tenants[0], unit: "U".repeat(41) }] }), false);
  assert.equal(isValidBackup({ ...base, tenants: [{ ...base.tenants[0], email: "e".repeat(255) }] }), false);
  assert.equal(isValidBackup({ ...base, maintenance: [{ ...base.maintenance[0], title: "M".repeat(181) }] }), false);
  assert.equal(isValidBackup({ ...base, maintenance: [{ ...base.maintenance[0], status: "unknown" }] }), false);
  assert.equal(isValidBackup({ ...base, expenses: [{ ...base.expenses[0], category: "crypto" }] }), false);
  assert.equal(isValidBackup({ ...base, leases: [{ ...base.leases[0], notes: "N".repeat(4001) }] }), false);
  assert.equal(isValidBackup({ ...base, payments: [{ ...base.payments[0], method: "crypto" }] }), false);
  assert.equal(isValidBackup({ ...base, payments: [{ ...base.payments[0], paidOn: "2026-02-30" }] }), false);
});

test("backup export and import use one shared size limit", async () => {
  const content = serializeBackup(normalize(seed));
  const file = {
    size: new TextEncoder().encode(content).byteLength,
    text: async () => content,
  };
  assert.deepEqual(await parseBackupFile(file), normalize(seed));
  assert.ok(file.size <= MAX_BACKUP_BYTES);

  let read = false;
  await assert.rejects(
    parseBackupFile({ size: MAX_BACKUP_BYTES + 1, text: async () => { read = true; return "{}"; } }),
    /5 MB or smaller/,
  );
  assert.equal(read, false);
  await assert.rejects(parseBackupFile({ size: 2, text: async () => "not json" }), /valid JSON/);
});

test("backup export refuses files too large for the matching import limit", () => {
  const properties = Array.from({ length: 40_000 }, (_, index) => ({
    id: index + 1, name: "P".repeat(100), units: 1, occupied: 0, value: 0,
  }));
  assert.throws(
    () => serializeBackup({ properties, tenants: [], maintenance: [], expenses: [] }),
    /larger than 5 MB/,
  );
});
