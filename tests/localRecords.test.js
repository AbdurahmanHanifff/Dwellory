import test from "node:test";
import assert from "node:assert/strict";
import { removeLocalRecord } from "../src/lib/localRecords.js";

const base = () => ({
  properties: [],
  tenants: [{ id: "tenant-1", name: "A", rent: 100, dueDay: 1, start: "2026-01-01", ended: "" }],
  leases: [{ id: "lease-1", tenant: "tenant-1", status: "active" }],
  payments: [{ id: "payment-1", tenant: "tenant-1", month: "2026-01-01", due: 100, paid: 40 }],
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

test("removing a future tenant without linked history or rent due deletes only that tenant", () => {
  const data = base();
  data.leases = [];
  data.payments = [];
  data.tenants[0] = { ...data.tenants[0], start: "2027-01-15", dueDay: 28 };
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
import { persistLocalData, readLocalData } from "../src/lib/localPersistence.js";

test("local persistence reports success only after storage accepts the data", () => {
  let saved = "";
  const storage = { setItem: (key, value) => { saved = key + ":" + value; } };
  assert.equal(persistLocalData(storage, "dwellory-local", { properties: [] }), "");
  assert.equal(saved, 'dwellory-local:{"properties":[]}');
});

test("local persistence warns when browser storage is full or unavailable", () => {
  const storage = { setItem: () => { const error = new Error("quota"); error.name = "QuotaExceededError"; throw error; } };
  assert.match(persistLocalData(storage, "dwellory-local", {}), /could not save your local data/i);
  assert.match(persistLocalData(null, "dwellory-local", {}), /could not save your local data/i);
});


test("local startup preserves malformed saved data until the user explicitly replaces or resets it", () => {
  let writes = 0;
  const raw = "{ this is not valid JSON";
  const storage = {
    getItem: () => raw,
    setItem: () => { writes++; },
  };
  const result = readLocalData(storage, "dwellory-local", () => ({ sample: true }), () => true);
  assert.deepEqual(result.data, { sample: true });
  assert.equal(result.canPersist, false);
  assert.match(result.warning, /has not overwritten the saved copy/i);
  assert.equal(writes, 0);
  assert.equal(storage.getItem(), raw);
});

test("local startup keeps valid saved records writable and initializes missing storage", () => {
  const value = { properties: [] };
  const storage = { getItem: () => JSON.stringify(value) };
  const loaded = readLocalData(storage, "dwellory-local", () => ({ fallback: true }), (x) => Array.isArray(x.properties));
  assert.deepEqual(loaded, { data: value, warning: "", canPersist: true });

  const fresh = readLocalData({ getItem: () => null }, "dwellory-local", () => ({ fresh: true }), () => true);
  assert.deepEqual(fresh, { data: { fresh: true }, warning: "", canPersist: true });
});

test("local startup blocks writes when stored records fail validation", () => {
  const raw = JSON.stringify({ properties: "not an array" });
  const storage = { getItem: () => raw };
  const result = readLocalData(storage, "dwellory-local", () => ({ sample: true }), () => false);
  assert.equal(result.canPersist, false);
  assert.match(result.warning, /could not be read or validated/i);
});
