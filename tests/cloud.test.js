import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, attach, loadAll, moveOut, removeRecord, savePayment, updateRecord } from "../src/lib/cloud.js";
import { localDate } from "../src/lib/dates.js";

function fakeFile(type, bytes, size = bytes.length) {
  const data = Uint8Array.from(bytes);
  return {
    type, size,
    slice: (start, end) => ({ arrayBuffer: async () => data.slice(start, end).buffer }),
  };
}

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

test("tenant rent changes use one atomic database operation", async () => {
  const before = { id: "t1", name: "A", property: "p", unit: "1", rent: 100, dueDay: 1, start: "2000-01-01" };
  const db = fakeDb();
  await updateRecord(db, "ws1", "tenants", { ...before, rent: 200 });
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].table, "rpc");
  assert.deepEqual(db.calls[0].steps[0], ["rpc", "update_tenant_with_rent_history", {
    p_workspace_id: "ws1",
    p_tenant_id: "t1",
    p_property_id: "p",
    p_unit_label: "1",
    p_full_name: "A",
    p_monthly_rent: 200,
    p_rent_due_day: 1,
    p_rent_start: "2000-01-01",
    p_email: null,
    p_phone: null,
  }]);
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
    attach(db, "ws1", "leases", { id: "lease-1" }, fakeFile("application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])),
    (error) => error?.message === "denied",
  );
  assert.equal(removed.length, 1);
  assert.match(removed[0], /^ws1\/leases\/lease-1\/[0-9a-f-]+\.pdf$/);
});



test("attachments reject content that does not match the declared MIME type", async () => {
  const db = { storage: { from: () => { throw new Error("storage must not be touched"); } } };
  await assert.rejects(
    attach(db, "ws1", "leases", { id: "lease-1" }, fakeFile("application/pdf", [0x3c, 0x68, 0x74, 0x6d, 0x6c])),
    /contents do not match/i,
  );
  await assert.rejects(
    attach(db, "ws1", "leases", { id: "lease-2" }, { type: "application/pdf", size: 100 }),
    /could not be verified/i,
  );
});

test("unsupported attachment types are rejected before storage is touched", async () => {
  const db = { storage: { from: () => { throw new Error("storage should not be called"); } } };
  await assert.rejects(
    attach(db, "ws1", "properties", { id: "p1" }, fakeFile("application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])),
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
    attach(db, "ws1", "leases", { id: "missing-lease" }, fakeFile("application/pdf", [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])),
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


test("cloud edits and payment saves reject no-row mutations", async () => {
  const db = fakeDb(() => ({ data: null, error: { code: "PGRST116", message: "row not found" } }));
  const property = { id: "missing", name: "House", address: "", units: 1, occupied: 0, value: 0 };
  await assert.rejects(
    updateRecord(db, "ws1", "properties", property, { tenants: [], payments: [] }),
    (error) => error?.code === "PGRST116",
  );
  await assert.rejects(
    savePayment(db, "ws1", {
      tenant: "t1", month: "2026-01-01", due: 100, paid: 20, method: "cash",
    }),
    (error) => error?.code === "PGRST116",
  );
});

test("cloud reads continue until every 1000-row page is loaded", async () => {
  const calls = [];
  const db = {
    from(table) {
      const steps = [];
      const chain = new Proxy({}, {
        get(_, name) {
          if (name === "then") return (resolve) => {
            calls.push({ table, steps: [...steps] });
            const range = steps.find((s) => s[0] === "range");
            if (table !== "properties") return resolve({ data: [], error: null });
            if (range[1] === 0) {
              return resolve({ data: Array.from({ length: 1000 }, (_, i) => ({
                id: String(i), name: "House", address: "", unit_count: 1,
                occupied_units: 0, estimated_value: 0,
              })), error: null });
            }
            return resolve({ data: [{
              id: "last", name: "Last house", address: "", unit_count: 1,
              occupied_units: 0, estimated_value: 0,
            }], error: null });
          };
          return (...args) => { steps.push([name, ...args]); return chain; };
        },
      });
      return chain;
    },
  };
  const data = await loadAll(db, "ws1");
  assert.equal(data.properties.length, 1001);
  const propertyPages = calls.filter((call) => call.table === "properties");
  assert.equal(propertyPages.length, 2);
  assert.deepEqual(propertyPages.map((call) => call.steps.find((step) => step[0] === "range").slice(1)), [
    [0, 999], [1000, 1999],
  ]);
});


test("a deleted record stays successful when best-effort document cleanup fails", async () => {
  const db = fakeDb();
  db.storage = { from: () => ({
    remove: async () => { throw new Error("temporary storage outage"); },
  }) };
  await assert.doesNotReject(removeRecord(db, "ws1", "expenses", {
    id: "expense-1", document: "ws1/expenses/expense-1/receipt.pdf",
  }));
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].table, "expenses");
});


test("cloud records retain cancelled maintenance history", async () => {
  const db = fakeDb((table) => ({
    data: table === "maintenance_requests" ? [{
      id: "m-cancelled", title: "Cancelled repair", property_id: "p1",
      unit_label: "1", priority: "normal", status: "cancelled",
      actual_cost: 0, due_date: null, description: "", completed_at: null,
    }] : [],
    error: null,
  }));
  const data = await loadAll(db, "ws1");
  assert.equal(data.maintenance.length, 1);
  assert.equal(data.maintenance[0].status, "cancelled");
  const maintenanceQuery = db.calls.find((call) => call.table === "maintenance_requests");
  assert.equal(maintenanceQuery.steps.some((step) => step[0] === "neq" && step[1] === "status" && step[2] === "cancelled"), false);
});
