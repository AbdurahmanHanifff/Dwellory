import test from "node:test";
import assert from "node:assert/strict";
import { removeLocalRecord } from "../src/lib/localRecords.js";

const base = () => ({
  properties: [],
  tenants: [{ id: "tenant-1", name: "A", rent: 100, dueDay: 1, start: "2026-01-01", ended: "" }],
  leases: [{ id: "lease-1", tenant: "tenant-1", status: "active" }],
  payments: [{ id: "payment-1", tenant: "tenant-1", paid: 40 }],
  maintenance: [],
  expenses: [],
});

test("removing a tenant with rent or lease history archives instead of deleting", () => {
  const data = base();
  const next = removeLocalRecord(data, "tenants", data.tenants[0], "2026-12-31");

  assert.equal(next.tenants.length, 1);
  assert.equal(next.tenants[0].ended, "2026-12-31");
  assert.equal(next.leases[0].status, "terminated");
  assert.deepEqual(next.payments, data.payments);
  assert.equal(data.tenants[0].ended, "");
  assert.equal(data.leases[0].status, "active");
});

test("removing a tenant without any linked history deletes only that tenant", () => {
  const data = base();
  data.leases = [];
  data.payments = [];
  const next = removeLocalRecord(data, "tenants", data.tenants[0], "2026-12-31");

  assert.equal(next.tenants.length, 0);
  assert.deepEqual(next.leases, []);
  assert.deepEqual(next.payments, []);
});

test("removing another record leaves tenant financial history unchanged", () => {
  const data = base();
  data.expenses = [{ id: "expense-1" }];
  const next = removeLocalRecord(data, "expenses", data.expenses[0], "2026-12-31");

  assert.equal(next.expenses.length, 0);
  assert.deepEqual(next.tenants, data.tenants);
  assert.deepEqual(next.leases, data.leases);
  assert.deepEqual(next.payments, data.payments);
});


test("unpaid rent is preserved even when no payment or lease row exists", () => {
  const data = base();
  data.leases = [];
  data.payments = [];
  const next = removeLocalRecord(data, "tenants", data.tenants[0], "2026-03-10");

  assert.equal(next.tenants.length, 1);
  assert.equal(next.tenants[0].ended, "2026-03-10");
});

test("a tenant with no history and no rent yet due can be removed", () => {
  const data = base();
  data.leases = [];
  data.payments = [];
  data.tenants[0] = { ...data.tenants[0], start: "2026-03-10", dueDay: 28 };
  const next = removeLocalRecord(data, "tenants", data.tenants[0], "2026-03-10");

  assert.equal(next.tenants.length, 0);
});
