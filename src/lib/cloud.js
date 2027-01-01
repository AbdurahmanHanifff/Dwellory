// Supabase data access. The client is passed in so this can be tested without a project.
// `ws` is the id of the workspace owner whose records are being worked on.
import { localDate } from "./dates.js";
import { missingMonths } from "./ledger.js";

const num = Number;
const text = (s) => String(s ?? "").trim();

export const KINDS = {
  properties: {
    table: "properties",
    from: (r) => ({ id: r.id, name: r.name, address: r.address, units: r.unit_count, occupied: r.occupied_units, value: num(r.estimated_value) }),
    to: (p) => ({ name: text(p.name), address: text(p.address), unit_count: p.units, occupied_units: p.occupied, estimated_value: p.value }),
  },
  tenants: {
    table: "tenants",
    from: (r) => ({ id: r.id, name: r.full_name, property: r.property_id, unit: r.unit_label, rent: num(r.monthly_rent), dueDay: r.rent_due_day, start: r.rent_start, email: r.email || "", phone: r.phone || "", ended: r.tenancy_status === "ended" ? r.ended_on || "" : "" }),
    to: (t) => ({ full_name: text(t.name), property_id: t.property, unit_label: text(t.unit), monthly_rent: t.rent, rent_due_day: t.dueDay, rent_start: t.start, email: text(t.email) || null, phone: text(t.phone) || null }),
  },
  leases: {
    table: "leases",
    from: (r) => ({ id: r.id, tenant: r.tenant_id, property: r.property_id, start: r.start_date, end: r.end_date || "", deposit: num(r.deposit_amount), status: r.status, notes: r.notes, document: r.document_path || "" }),
    to: (l) => ({ tenant_id: l.tenant, property_id: l.property, start_date: l.start, end_date: l.end || null, deposit_amount: l.deposit, status: l.status, notes: text(l.notes) }),
  },
  payments: {
    table: "rent_payments",
    from: (r) => ({ id: r.id, tenant: r.tenant_id, month: r.period_month, due: num(r.amount_due), paid: num(r.amount_paid), method: r.method, reference: r.reference || "", paidOn: r.paid_at ? r.paid_at.slice(0, 10) : "" }),
    to: (p) => ({ tenant_id: p.tenant, period_month: p.month, amount_due: p.due, amount_paid: p.paid, method: p.method, reference: text(p.reference) || null, paid_at: p.paidOn ? `${p.paidOn}T12:00:00Z` : null }),
  },
  maintenance: {
    table: "maintenance_requests",
    from: (r) => ({ id: r.id, title: r.title, property: r.property_id, unit: r.unit_label, priority: r.priority, status: r.status, cost: num(r.actual_cost), dueDate: r.due_date || "", notes: r.description, completedAt: r.completed_at || "" }),
    to: (m) => ({ title: text(m.title), property_id: m.property, unit_label: text(m.unit), priority: m.priority, status: m.status, actual_cost: m.cost, due_date: m.dueDate || null, description: text(m.notes), completed_at: m.status === "completed" ? m.completedAt || new Date().toISOString() : null }),
  },
  expenses: {
    table: "expenses",
    from: (r) => ({ id: r.id, title: r.description, amount: num(r.amount), date: r.expense_date, category: r.category, property: r.property_id || "", document: r.receipt_path || "" }),
    to: (e) => ({ description: text(e.title), amount: e.amount, expense_date: e.date, category: e.category, property_id: e.property || null }),
  },
};

const DOCUMENT_COLUMN = { leases: "document_path", expenses: "receipt_path" };
const BUCKET = "dwellory-private-docs";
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

export async function loadAll(db, ws) {
  const entries = await Promise.all(Object.entries(KINDS).map(async ([kind, { table, from }]) => {
    const rows = await readAll(() => {
      let q = db.from(table).select("*").eq("owner_id", ws);
      if (kind === "maintenance") q = q.neq("status", "cancelled");
      return q.order("created_at", { ascending: false }).order("id");
    });
    return [kind, rows.map(from)];
  }));
  return Object.fromEntries(entries);
}

export async function addRecord(db, ws, kind, record) {
  const { table, to, from } = KINDS[kind];
  return from(check(await db.from(table).insert({ ...to(record), owner_id: ws }).select().single()));
}

export async function updateRecord(db, ws, kind, record) {
  const { table, to } = KINDS[kind];
  if (kind === "tenants") {
    const tenant = to(record);
    check(await db.rpc("update_tenant_with_rent_history", {
      p_workspace_id: ws,
      p_tenant_id: record.id,
      p_property_id: tenant.property_id,
      p_unit_label: tenant.unit_label,
      p_full_name: tenant.full_name,
      p_monthly_rent: tenant.monthly_rent,
      p_rent_due_day: tenant.rent_due_day,
      p_rent_start: tenant.rent_start,
      p_email: tenant.email,
      p_phone: tenant.phone,
    }));
    return;
  }
  check(await db.from(table).update(to(record)).eq("id", record.id).eq("owner_id", ws).select("id").single());
}

export async function moveOut(db, ws, tenant, date) {
  // One Postgres function keeps tenant status and lease termination atomic.
  check(await db.rpc("set_tenant_move_out", {
    p_workspace_id: ws,
    p_tenant_id: tenant.id,
    p_move_out_date: date || null,
  }));
}

export async function savePayment(db, ws, payment) {
  check(await db.from("rent_payments").upsert({ ...KINDS.payments.to(payment), owner_id: ws }, { onConflict: "tenant_id,period_month" }).select("id").single());
}

export async function removeRecord(db, ws, kind, record) {
  const { table } = KINDS[kind];
  const { error } = await db.from(table).delete().eq("id", record.id).eq("owner_id", ws).select("id").single();
  if (error) {
    // A tenant with history is ended rather than deleted, so the ledger is kept.
    if (kind !== "tenants" || error.code !== "23503") throw error;
    check(await db.rpc("set_tenant_move_out", {
      p_workspace_id: ws,
      p_tenant_id: record.id,
      p_move_out_date: localDate(),
    }));
    return;
  }
  if (record.document) {
    // The database deletion has already succeeded. Storage cleanup is best-effort:
    // a temporary storage outage must not make the user retry a completed delete.
    try { await db.storage.from(BUCKET).remove([record.document]); } catch {}
  }
}

const TYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

export async function attach(db, ws, kind, record, file) {
  if (!DOCUMENT_COLUMN[kind] || !KINDS[kind]) {
    throw new Error("Attachments are only supported for leases and expenses.");
  }
  const ext = TYPES[file.type];
  if (!ext) throw new Error("Only PDF, JPEG and PNG files can be attached.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Files must be 10 MB or smaller.");
  // MIME types and file names are user-controlled. Verify the actual file signature
  // before storing it in the private document bucket.
  if (typeof file.slice !== "function") throw new Error("This file could not be verified. Please choose it again.");
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const signatures = {
    "application/pdf": [0x25, 0x50, 0x44, 0x46, 0x2d],
    "image/jpeg": [0xff, 0xd8, 0xff],
    "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  };
  if (!signatures[file.type].every((byte, index) => header[index] === byte)) {
    throw new Error("The file contents do not match its selected file type.");
  }
  const path = `${ws}/${kind}/${record.id}/${crypto.randomUUID()}.${ext}`;
  const storage = db.storage.from(BUCKET);
  check(await storage.upload(path, file, { contentType: file.type }));
  try {
    // Require exactly one updated row; otherwise clean up the upload below.
    check(await db.from(KINDS[kind].table).update({ [DOCUMENT_COLUMN[kind]]: path }).eq("id", record.id).eq("owner_id", ws).select("id").single());
  } catch (error) {
    // If the row update fails, do not leave an unreferenced private upload behind.
    try { await storage.remove([path]); } catch {}
    throw error;
  }
  // The row now points at the new file. Old-file cleanup is best-effort so a
  // cleanup outage does not make the user retry an already successful change.
  if (record.document) {
    try { await storage.remove([record.document]); } catch {}
  }
}

export async function documentUrl(db, path) {
  return check(await db.storage.from(BUCKET).createSignedUrl(path, 60)).signedUrl;
}

export async function loadTeam(db) {
  return check(await db.from("team_members").select("*").order("created_at"));
}

export async function invite(db, ws, email, role) {
  check(await db.from("team_members").insert({ owner_id: ws, member_email: text(email).toLowerCase(), role }));
}

export async function uninvite(db, id) {
  check(await db.from("team_members").delete().eq("id", id));
}

export function friendlyError(error) {
  if (error?.code === "23503") return "This record is still linked to other records or history, so it cannot be deleted.";
  if (error?.code === "23505") return "That entry already exists.";
  if (error?.code === "42501") return "You do not have permission to make that change.";
  return error?.message || "Something went wrong. Please try again.";
}
