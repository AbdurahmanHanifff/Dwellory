import test from "node:test";
import assert from "node:assert/strict";
import { fromMaintenance, loadAll, removeRecord, setPaid } from "../src/lib/cloud.js";
import { localDate, periodMonth } from "../src/lib/dates.js";

// Records each call and answers with whatever reply() returns for it.
function fakeDb(reply) {
  const calls = [];
  return {
    calls,
    from(table) {
      const steps = [];
      const chain = new Proxy({}, {
        get(_, name) {
          if (name === "then") {
            return (resolve) => { calls.push({ table, steps }); resolve(reply(table, steps)); };
          }
          return (...args) => { steps.push([name, ...args]); return chain; };
        },
      });
      return chain;
    },
  };
}

test("dates use the local calendar day and first of month", () => {
  const late = new Date(2026, 0, 31, 23, 30);
  assert.equal(localDate(late), "2026-01-31");
  assert.equal(periodMonth(late), "2026-01-01");
});

test("load marks a tenant paid only when the month is paid in full", async () => {
  const tenant = (id) => ({ id, full_name: id, property_id: "p", unit_label: "1", monthly_rent: "100.00" });
  const db = fakeDb((table) => ({
    data: table === "tenants" ? [tenant("full"), tenant("part"), tenant("none")]
      : table === "rent_payments" ? [{ tenant_id: "full", amount_due: 100, amount_paid: 100 }, { tenant_id: "part", amount_due: 100, amount_paid: 40 }]
      : [],
  }));
  const data = await loadAll(db);
  assert.deepEqual(data.tenants.map((t) => t.status), ["Paid", "Unpaid", "Unpaid"]);
  assert.equal(data.tenants[0].rent, 100);
});

test("a tenant with rent history is ended instead of deleted", async () => {
  const db = fakeDb((_, steps) => (steps[0][0] === "delete" ? { error: { code: "23503" } } : { data: null }));
  await removeRecord(db, "tenants", "t1");
  assert.deepEqual(db.calls[1].steps[0], ["update", { tenancy_status: "ended" }]);
});

test("other delete failures are reported", async () => {
  const db = fakeDb(() => ({ error: { code: "23503" } }));
  await assert.rejects(removeRecord(db, "properties", "p1"));
});

test("payment is written once per tenant per month", async () => {
  const db = fakeDb(() => ({ data: null }));
  await setPaid(db, { id: "t1", rent: 100 }, true, new Date(2026, 2, 15));
  const [method, row, options] = db.calls[0].steps[0];
  assert.equal(method, "upsert");
  assert.equal(row.period_month, "2026-03-01");
  assert.equal(row.amount_paid, 100);
  assert.equal(options.onConflict, "tenant_id,period_month");
});

test("completed maintenance stays completed even when it was urgent", () => {
  assert.equal(fromMaintenance({ status: "completed", priority: "urgent" }).status, "Completed");
  assert.equal(fromMaintenance({ status: "open", priority: "urgent" }).status, "Urgent");
});
