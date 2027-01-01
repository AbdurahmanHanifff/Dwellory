import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, attach, loadAll, moveOut, removeRecord, updateRecord } from "../src/lib/cloud.js";
import { localDate } from "../src/lib/dates.js";

function fakeDb(reply = () => ({ data: [] })) {
  const calls = [];
  return {
    calls,
    rpc(name, args) {
      const steps = [["rpc", name, args]];
      calls.push({ table: "rpc", steps });
      return Promise.resolve({ data: null, error: null });
    },
    from(table) {
      const steps = [];
      const chain = new Proxy({}, {
        get(_, name) {
          if (name === "then") return (resolve) => { calls.push({ table, steps }); resolve(reply(table, steps)); };
          return (...args) => { steps.push([name, ...args]); return chain; };
        },
      });
      return chain;
    },
  };
}

test("every load is limited to the chosen workspace", async () => {
  const db = fakeDb();
  await loadAll(db, "ws1");
  assert.equal(db.calls.length, 6);
  for (const call of db.calls) assert.ok(call.steps.some((s) => s[0] === "eq" && s[1] === "owner_id" && s[2] === "ws1"), call.table);
});

test("a tenant with history is ended instead of deleted", async () => {
  const db = fakeDb((_, steps) => (steps[0][0] === "delete" ? { error: { code: "23503" } } : { data: null }));
  await removeRecord(db, "ws1", "tenants", { id: "t1" });
  assert.equal(db.calls[1].table, "rpc");
  assert.deepEqual(db.calls[1].steps[0], ["rpc", "set_tenant_move_out", {
    p_workspace_id: "ws1",
    p_tenant_id: "t1",
    p_move_out_date: localDate(),
  }]);
});

test("raising rent keeps the old amount for past unrecorded months", async () => {
  const before = { id: "t1", name: "A", property: "p", unit: "1", rent: 100, dueDay: 1, start: "2000-01-01" };
  const db = fakeDb(() => ({ data: null }));
  await updateRecord(db, "ws1", "tenants", { ...before, rent: 200 }, { tenants: [before], payments: [] });
  const [method, rows, options] = db.calls[0].steps[0];
  assert.equal(method, "upsert");
  assert.ok(rows.length > 100 && rows.every((r) => r.amount_due === 100 && r.owner_id === "ws1"));
  assert.equal(options.ignoreDuplicates, true);
});

test("attachments are limited to allowed types and sizes", async () => {
  await assert.rejects(attach({}, "ws", "leases", { id: 1 }, { type: "text/html", size: 1 }), /PDF/);
  await assert.rejects(attach({}, "ws", "leases", { id: 1 }, { type: "application/pdf", size: 11e6 }), /10 MB/);
});

test("editing a finished job keeps its completion date", () => {
  const row = { status: "completed", completed_at: "2026-01-05T10:00:00Z", title: "t", description: "", unit_label: "" };
  const job = KINDS.maintenance.from(row);
  assert.equal(KINDS.maintenance.to({ ...job, notes: "x" }).completed_at, row.completed_at);
  assert.equal(KINDS.maintenance.to({ ...job, status: "open" }).completed_at, null);
});


test("failed attachment metadata update cleans up the newly uploaded file", async () => {
  const removed = [];
  const db = fakeDb(() => ({ error: { code: "42501", message: "denied" } }));
  db.storage = { from: () => ({
    upload: async () => ({ data: {}, error: null }),
    remove: async (paths) => { removed.push(...paths); return { data: [], error: null }; },
  }) };
  await assert.rejects(
    attach(db, "ws1", "leases", { id: "lease-1" }, { type: "application/pdf", size: 100 }),
    (error) => error?.message === "denied",
  );
  assert.equal(removed.length, 1);
  assert.match(removed[0], /^ws1\/leases\/lease-1\/[0-9a-f-]+\.pdf$/);
});


test("unsupported attachment types are rejected before storage is touched", async () => {
  const db = { storage: { from: () => { throw new Error("storage should not be called"); } } };
  await assert.rejects(
    attach(db, "ws1", "properties", { id: "p1" }, { type: "application/pdf", size: 100 }),
    /only supported for leases and expenses/i,
  );
});

test("a successful upload is removed when no matching record was updated", async () => {
  const removed = [];
  const db = fakeDb(() => ({ data: null, error: { code: "PGRST116", message: "row not found" } }));
  db.storage = { from: () => ({
    upload: async () => ({ data: {}, error: null }),
    remove: async (paths) => { removed.push(...paths); return { data: [], error: null }; },
  }) };
  await assert.rejects(
    attach(db, "ws1", "leases", { id: "missing-lease" }, { type: "application/pdf", size: 100 }),
    (error) => error?.code === "PGRST116",
  );
  assert.equal(removed.length, 1);
  assert.match(removed[0], /^ws1\/leases\/missing-lease\/[0-9a-f-]+\.pdf$/);
});


test("tenant move-out and undo use the atomic database operation", async () => {
  const db = fakeDb();
  const tenant = { id: "t2" };
  await moveOut(db, "ws2", tenant, "2026-12-31");
  await moveOut(db, "ws2", tenant, "");

  assert.deepEqual(db.calls.map((call) => call.steps[0]), [
    ["rpc", "set_tenant_move_out", {
      p_workspace_id: "ws2",
      p_tenant_id: "t2",
      p_move_out_date: "2026-12-31",
    }],
    ["rpc", "set_tenant_move_out", {
      p_workspace_id: "ws2",
      p_tenant_id: "t2",
      p_move_out_date: null,
    }],
  ]);
});
