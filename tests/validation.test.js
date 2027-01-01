import test from "node:test";
import assert from "node:assert/strict";
import { isValidBackup, validateProperty, validateTenant, validateMaintenance, validateExpense, validateLease, validateMoveOut, validatePayment } from "../src/lib/validation.js";

const properties = [{ id: 7, name: "Rental" }];
const tenants = [{ id: 4, name: "Tenant" }];
const tenantFields = { dueDay: 1, start: "2026-01-01" };

test("accepts only backups with all expected array collections", () => {
  assert.equal(isValidBackup({ properties: [], tenants: [], maintenance: [], expenses: [] }), true);
  assert.equal(isValidBackup({ properties: [], tenants: [] }), false);
  assert.equal(isValidBackup(null), false);
  assert.equal(isValidBackup([]), false);
});

test("property validation rejects missing name, invalid units and occupancy overflow", () => {
  assert.match(validateProperty({ name: "", units: 2, occupied: 1, value: 0 }), /name/i);
  assert.match(validateProperty({ name: "House", units: 0, occupied: 0, value: 0 }), /units/i);
  assert.match(validateProperty({ name: "House", units: 2, occupied: 3, value: 0 }), /occupied/i);
  assert.equal(validateProperty({ name: "House", address: "Town", units: 2, occupied: 1, value: 100 }), "");
});

test("tenant validation requires valid linked property and positive rent", () => {
  assert.match(validateTenant({ ...tenantFields, name: "A", unit: "1", rent: 20, property: 99 }, properties), /property/i);
  assert.match(validateTenant({ ...tenantFields, name: "A", unit: "1", rent: 0, property: 7 }, properties), /rent/i);
  assert.equal(validateTenant({ ...tenantFields, name: " A ", unit: "1", rent: 20, property: 7 }, properties), "");
});

test("maintenance and expense validation rejects invalid records", () => {
  assert.match(validateMaintenance({ title: "Leak", property: 9 }, properties), /property/i);
  assert.equal(validateMaintenance({ title: "Leak", property: 7 }, properties), "");
  assert.match(validateExpense({ title: "Repair", amount: -1, date: "2026-01-01" }), /amount/i);
  assert.match(validateExpense({ title: "Repair", amount: 10, date: "not-a-date" }), /date/i);
  assert.equal(validateExpense({ title: "Repair", amount: 10, date: "2026-01-01" }), "");
});

test("date validation rejects impossible dates and accepts leap days", () => {
  assert.match(validateExpense({ title: "Repair", amount: 10, date: "2026-02-31" }), /date/i);
  assert.match(validateExpense({ title: "Repair", amount: 10, date: "2025-02-29" }), /date/i);
  assert.equal(validateExpense({ title: "Repair", amount: 10, date: "2024-02-29" }), "");
  assert.equal(isValidBackup({ properties: [], tenants: [{ name: "A", rent: 1, start: "2026-02-31" }], maintenance: [], expenses: [] }), false);
});

test("lease and move-out dates must be real calendar dates", () => {
  assert.match(validateLease({ tenant: 4, start: "2026-02-31", end: "", deposit: 0 }, tenants), /start/i);
  assert.match(validateLease({ tenant: 4, start: "2026-02-01", end: "2026-02-31", deposit: 0 }, tenants), /valid date/i);
  assert.match(validateMoveOut("2026-04-31", "2026-01-01", "2026-12-31"), /valid date/i);
  assert.equal(validateMoveOut("2026-04-30", "2026-01-01", "2026-12-31"), "");
});


test("form validators enforce database numeric and text limits", () => {
  assert.match(validateProperty({ name: "x".repeat(121), units: 1, occupied: 0, value: 0 }), /120/);
  assert.match(validateProperty({ name: "House", units: 2147483648, occupied: 0, value: 0 }), /supported limit/i);
  assert.match(validateProperty({ name: "House", units: 1, occupied: 0, value: 1_000_000_000_000 }), /supported range/i);

  assert.match(validateTenant({ ...tenantFields, name: "x".repeat(161), unit: "1", rent: 10, property: 7 }, properties), /160/);
  assert.match(validateTenant({ ...tenantFields, name: "A", unit: "x".repeat(41), rent: 10, property: 7 }, properties), /40/);
  assert.match(validateTenant({ ...tenantFields, name: "A", unit: "1", rent: 10_000_000_000, property: 7 }, properties), /supported range/i);

  assert.match(validateMaintenance({ title: "x".repeat(181), property: 7 }, properties), /180/);
  assert.match(validateMaintenance({ title: "Leak", property: 7, cost: 10_000_000_000 }, properties), /supported range/i);

  assert.match(validateExpense({ title: "x".repeat(241), amount: 10, date: "2026-01-01" }), /240/);
  assert.match(validateExpense({ title: "Repair", amount: 10_000_000_000, date: "2026-01-01" }), /supported range/i);
  assert.match(validateLease({ tenant: 4, start: "2026-01-01", deposit: 10_000_000_000, notes: "" }, tenants), /supported range/i);
  assert.match(validateLease({ tenant: 4, start: "2026-01-01", deposit: 0, notes: "x".repeat(4001) }, tenants), /notes/i);
  assert.match(validatePayment(10_000_000_000, 10_000_000_000, 0), /supported range/i);
});


test("former tenants cannot receive active or post-move-out leases", () => {
  const former = [{ id: 9, name: "Former tenant", ended: "2026-06-30" }];
  const base = { tenant: 9, start: "2026-01-01", end: "2026-06-30", deposit: 0 };
  assert.match(validateLease({ ...base, status: "active" }, former), /former tenant cannot have an active lease/i);
  assert.match(validateLease({ ...base, start: "2026-07-01", end: "2026-07-31", status: "terminated" }, former), /beyond their move-out date/i);
  assert.match(validateLease({ ...base, end: "2026-07-01", status: "expired" }, former), /beyond their move-out date/i);
  assert.equal(validateLease({ ...base, status: "terminated" }, former), "");
});


test("tenant validation requires a valid due day and calendar start date", () => {
  const base = { ...tenantFields, name: "Tenant", unit: "1", rent: 100, property: 7 };
  assert.match(validateTenant({ ...base, dueDay: 0 }, properties), /due day/i);
  assert.match(validateTenant({ ...base, dueDay: 1.5 }, properties), /due day/i);
  assert.match(validateTenant({ ...base, dueDay: 29 }, properties), /due day/i);
  assert.match(validateTenant({ ...base, start: "2026-02-31" }, properties), /calendar date/i);
  assert.equal(validateTenant(base, properties), "");
});
