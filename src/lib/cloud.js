// Supabase data access. The client is passed in so this can be tested without a project.
import { periodMonth } from "./dates.js";

export const fromProperty = (r) => ({ id: r.id, name: r.name, address: r.address, units: r.unit_count, occupied: r.occupied_units, value: Number(r.estimated_value) });
export const toProperty = (p) => ({ name: p.name.trim(), address: p.address, unit_count: p.units, occupied_units: p.occupied, estimated_value: p.value });

export const fromTenant = (r, paidIds) => ({ id: r.id, name: r.full_name, property: r.property_id, unit: r.unit_label, rent: Number(r.monthly_rent), status: paidIds.has(r.id) ? "Paid" : "Unpaid" });
export const toTenant = (t) => ({ full_name: t.name.trim(), property_id: t.property, unit_label: t.unit.trim(), monthly_rent: t.rent });

export const fromMaintenance = (r) => ({ id: r.id, title: r.title, property: r.property_id, unit: r.unit_label, priority: r.priority, status: r.status === "completed" ? "Completed" : r.priority === "urgent" ? "Urgent" : "Open" });
export const toMaintenance = (m) => ({ title: m.title.trim(), property_id: m.property, unit_label: m.unit.trim() });

export const fromExpense = (r) => ({ id: r.id, title: r.description, amount: Number(r.amount), date: r.expense_date });
export const toExpense = (e) => ({ description: e.title.trim(), amount: e.amount, expense_date: e.date });

const TABLES = { properties: ["properties", toProperty], tenants: ["tenants", toTenant], maintenance: ["maintenance_requests", toMaintenance], expenses: ["expenses", toExpense] };
const PAGE = 1000;

function check({ data, error }) {
  if (error) throw error;
  return data;
}

// The API returns at most 1000 rows per request, so read until a short page.
async function readAll(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const page = check(await query().range(from, from + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

export async function loadAll(db, now = new Date()) {
  const list = (table, narrow = (q) => q) => readAll(() => narrow(db.from(table).select("*")).order("created_at", { ascending: false }).order("id"));
  const [properties, tenants, maintenance, expenses, payments] = await Promise.all([
    list("properties"),
    list("tenants", (q) => q.neq("tenancy_status", "ended")),
    list("maintenance_requests", (q) => q.neq("status", "cancelled")),
    list("expenses"),
    list("rent_payments", (q) => q.eq("period_month", periodMonth(now))),
  ]);
  const paidIds = new Set(payments.filter((p) => Number(p.amount_paid) >= Number(p.amount_due)).map((p) => p.tenant_id));
  return {
    properties: properties.map(fromProperty),
    tenants: tenants.map((t) => fromTenant(t, paidIds)),
    maintenance: maintenance.map(fromMaintenance),
    expenses: expenses.map(fromExpense),
  };
}

export async function addRecord(db, kind, record) {
  const [table, toRow] = TABLES[kind];
  const row = check(await db.from(table).insert(toRow(record)).select().single());
  // A new tenant can be entered as already paid for this month.
  if (kind === "tenants" && record.status === "Paid") await setPaid(db, { id: row.id, rent: record.rent }, true);
}

export async function removeRecord(db, kind, id) {
  const [table] = TABLES[kind];
  // A tenant with rent history is ended rather than deleted, so the ledger is kept.
  if (kind === "tenants") {
    const { error } = await db.from(table).delete().eq("id", id);
    if (!error) return;
    if (error.code !== "23503") throw error;
    check(await db.from(table).update({ tenancy_status: "ended" }).eq("id", id));
    return;
  }
  check(await db.from(table).delete().eq("id", id));
}

export async function setPaid(db, tenant, paid, now = new Date()) {
  check(await db.from("rent_payments").upsert({
    tenant_id: tenant.id,
    period_month: periodMonth(now),
    amount_due: tenant.rent,
    amount_paid: paid ? tenant.rent : 0,
    paid_at: paid ? now.toISOString() : null,
  }, { onConflict: "tenant_id,period_month" }));
}

export async function setDone(db, request, done, now = new Date()) {
  check(await db.from("maintenance_requests").update({ status: done ? "completed" : "open", completed_at: done ? now.toISOString() : null }).eq("id", request.id));
}

export function friendlyError(error) {
  if (error?.code === "23503") return "This record is still linked to tenants, payments or maintenance history, so it cannot be deleted.";
  return error?.message || "Something went wrong. Please try again.";
}

