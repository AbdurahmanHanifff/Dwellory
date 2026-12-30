import test from "node:test";
import assert from "node:assert/strict";
import { isValidBackup, validateProperty, validateTenant, validateMaintenance, validateExpense } from "../src/lib/validation.js";

const properties = [{ id: 7, name: "Rental" }];

test("accepts only backups with all expected array collections", () => {
  assert.equal(isValidBackup({ properties: [], tenants: [], maintenance: [], expenses: [] }), true);
  assert.equal(isValidBackup({ properties: [], tenants: [] }), false);
  assert.equal(isValidBackup(null), false);
});

test("property validation rejects missing name, invalid units and occupancy overflow", () => {
  assert.match(validateProperty({ name: "", units: 2, occupied: 1, value: 0 }), /name/i);
  assert.match(validateProperty({ name: "House", units: 0, occupied: 0, value: 0 }), /units/i);
  assert.match(validateProperty({ name: "House", units: 2, occupied: 3, value: 0 }), /occupied/i);
  assert.equal(validateProperty({ name: "House", address: "Town", units: 2, occupied: 1, value: 100 }), "");
});

test("tenant validation requires valid linked property and positive rent", () => {
  assert.match(validateTenant({ name: "A", unit: "1", rent: 20, property: 99 }, properties), /property/i);
  assert.match(validateTenant({ name: "A", unit: "1", rent: 0, property: 7 }, properties), /rent/i);
  assert.equal(validateTenant({ name: " A ", unit: "1", rent: 20, property: 7 }, properties), "");
});

test("maintenance and expense validation rejects invalid records", () => {
  assert.match(validateMaintenance({ title: "Leak", property: 9 }, properties), /property/i);
  assert.equal(validateMaintenance({ title: "Leak", property: 7 }, properties), "");
  assert.match(validateExpense({ title: "Repair", amount: -1, date: "2026-01-01" }), /amount/i);
  assert.match(validateExpense({ title: "Repair", amount: 10, date: "not-a-date" }), /date/i);
  assert.equal(validateExpense({ title: "Repair", amount: 10, date: "2026-01-01" }), "");
});
