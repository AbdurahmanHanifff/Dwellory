const text = (v) => typeof v === "string";
const number = (v) => typeof v === "number" && Number.isFinite(v);
const MAX_NUMERIC_12_2 = 9_999_999_999.99;
const MAX_NUMERIC_14_2 = 999_999_999_999.99;
const MAX_INTEGER = 2_147_483_647;

// Validate the actual Gregorian calendar date, not just its YYYY-MM-DD shape.
// Date.parse alone normalizes impossible dates such as February 31.
const date = (v) => {
  if (!text(v) || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [year, month, day] = v.split("-").map(Number);
  // setUTCFullYear avoids Date.UTC's special 1900 offset for years 00–99.
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year, month - 1, day);
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
};

// Validate financial and relationship invariants while allowing fields added in
// newer app versions to be absent from older backups.
const oneOf = (value, options) => value === undefined || options.includes(value);
const optionalText = (value, max, { nonEmpty = false } = {}) => (
  value === undefined || (text(value) && value.length <= max && (!nonEmpty || !!value.trim()))
);
const SHAPES = {
  properties: (p) => text(p.name) && !!p.name.trim() && p.name.length <= 120
    && Number.isInteger(p.units) && p.units > 0 && p.units <= MAX_INTEGER
    && Number.isInteger(p.occupied) && p.occupied >= 0 && p.occupied <= p.units
    && (p.value === undefined || (number(p.value) && p.value >= 0 && p.value <= MAX_NUMERIC_14_2))
    && optionalText(p.address, 500),
  tenants: (t) => text(t.name) && !!t.name.trim() && t.name.length <= 160
    && number(t.rent) && t.rent > 0 && t.rent <= MAX_NUMERIC_12_2
    && optionalText(t.unit, 40, { nonEmpty: true })
    && optionalText(t.email, 254) && optionalText(t.phone, 40)
    && (t.dueDay === undefined || (Number.isInteger(t.dueDay) && t.dueDay >= 1 && t.dueDay <= 28))
    && (t.start === undefined || date(t.start)) && (!t.ended || date(t.ended)),
  maintenance: (m) => text(m.title) && !!m.title.trim() && m.title.length <= 180
    && optionalText(m.unit, 40) && optionalText(m.notes, 5000)
    && oneOf(m.priority, ["low", "normal", "high", "urgent"])
    && oneOf(m.status, ["open", "scheduled", "in_progress", "completed", "cancelled", "Open", "Urgent", "Completed"])
    && (m.cost === undefined || (number(m.cost) && m.cost >= 0 && m.cost <= MAX_NUMERIC_12_2))
    && (!m.dueDate || date(m.dueDate))
    && optionalText(m.completedAt, 40),
  expenses: (e) => text(e.title) && !!e.title.trim() && e.title.length <= 240
    && number(e.amount) && e.amount > 0 && e.amount <= MAX_NUMERIC_12_2
    && (!e.date || date(e.date))
    && oneOf(e.category, ["repairs", "utilities", "insurance", "tax", "management", "supplies", "other"])
    && optionalText(e.document, 1024),
  leases: (l) => date(l.start) && (!l.end || (date(l.end) && l.end >= l.start))
    && (l.deposit === undefined || (number(l.deposit) && l.deposit >= 0 && l.deposit <= MAX_NUMERIC_12_2))
    && oneOf(l.status, ["draft", "active", "expired", "terminated"])
    && optionalText(l.notes, 4000) && optionalText(l.document, 1024),
  payments: (p) => date(p.month) && p.month.endsWith("-01")
    && number(p.due) && p.due >= 0 && p.due <= MAX_NUMERIC_12_2
    && number(p.paid) && p.paid >= 0 && p.paid <= p.due
    && oneOf(p.method, ["manual", "bank_transfer", "cash", "other"])
    && optionalText(p.reference, 160)
    && (!p.paidOn || date(p.paidOn)),
};
const OPTIONAL = ["leases", "payments"];

// IDs are also exported into calendar UIDs; keep them short and free of
// whitespace/control characters so imported backups cannot inject new lines.
const validId = (id) => (
  typeof id === "string" ? /^[A-Za-z0-9_-]{1,128}$/.test(id)
    : typeof id === "number" && Number.isSafeInteger(id)
);

export function isValidBackup(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const records = {};

  for (const [key, ok] of Object.entries(SHAPES)) {
    const list = value[key];
    if (list === undefined) {
      if (!OPTIONAL.includes(key)) return false;
      records[key] = [];
      continue;
    }
    if (!Array.isArray(list)) return false;
    const ids = new Set();
    for (const item of list) {
      if (!item || typeof item !== "object" || Array.isArray(item) || !validId(item.id) || !ok(item)) return false;
      const id = String(item.id);
      if (ids.has(id)) return false;
      ids.add(id);
    }
    records[key] = list;
  }

  // Reject broken references before replacing a user's existing local records.
  const propertyIds = new Set(records.properties.map((p) => String(p.id)));
  const tenantsById = new Map(records.tenants.map((t) => [String(t.id), t]));
  const tenantIds = new Set(tenantsById.keys());
  const referencesProperty = (id) => validId(id) && propertyIds.has(String(id));
  const referencesTenant = (id) => validId(id) && tenantIds.has(String(id));

  if (!records.tenants.every((t) => referencesProperty(t.property))) return false;
  if (!records.maintenance.every((m) => referencesProperty(m.property))) return false;
  if (!records.expenses.every((e) => e.property === undefined || e.property === null || e.property === "" || referencesProperty(e.property))) return false;
  if (!records.leases.every((l) => referencesTenant(l.tenant)
    && (l.property === undefined || String(l.property) === String(tenantsById.get(String(l.tenant)).property)))) return false;
  if (!records.payments.every((p) => referencesTenant(p.tenant))) return false;

  const months = new Set();
  for (const payment of records.payments) {
    const key = String(payment.tenant) + ":" + payment.month;
    if (months.has(key)) return false;
    months.add(key);
  }
  return true;
}

export function validateProperty({ name, address, units, occupied, value }) {
  if (!String(name ?? "").trim()) return "Property name is required.";
  if (String(name ?? "").trim().length > 120) return "Property name must be 120 characters or fewer.";
  if (String(address ?? "").length > 500) return "Address is too long.";
  if (!Number.isInteger(Number(units)) || Number(units) < 1 || Number(units) > MAX_INTEGER) return "Units must be a positive whole number within the supported limit.";
  if (!Number.isInteger(Number(occupied)) || Number(occupied) < 0 || Number(occupied) > Number(units)) return "Occupied units must be a whole number between zero and total units.";
  if (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > MAX_NUMERIC_14_2) return "Property value is outside the supported range.";
  return "";
}

export function validateTenant({ name, unit, rent, property, email, phone, dueDay, start }, properties) {
  if (!String(name ?? "").trim()) return "Tenant name is required.";
  if (String(name).length > 160) return "Tenant name must be 160 characters or fewer.";
  if (!String(unit ?? "").trim()) return "Unit is required.";
  if (String(unit).length > 40) return "Unit must be 40 characters or fewer.";
  if (String(email ?? "").length > 254) return "Email is too long.";
  if (String(phone ?? "").length > 40) return "Phone is too long.";
  if (!properties.some((p) => String(p.id) === String(property))) return "Choose an existing property.";
  if (!Number.isInteger(Number(dueDay)) || Number(dueDay) < 1 || Number(dueDay) > 28) return "Due day must be from 1 to 28.";
  if (!date(start)) return "Rent start date must be a valid calendar date.";
  if (!Number.isFinite(Number(rent)) || Number(rent) <= 0 || Number(rent) > MAX_NUMERIC_12_2) return "Rent must be greater than zero and within the supported range.";
  return "";
}

export function validateMaintenance({ title, property, unit, notes, cost, dueDate }, properties) {
  if (!String(title ?? "").trim()) return "Maintenance issue is required.";
  if (String(title).length > 180) return "Maintenance issue must be 180 characters or fewer.";
  if (String(unit ?? "").length > 40) return "Unit must be 40 characters or fewer.";
  if (String(notes ?? "").length > 5000) return "Maintenance notes are too long.";
  if (cost !== undefined && (!Number.isFinite(Number(cost)) || Number(cost) < 0 || Number(cost) > MAX_NUMERIC_12_2)) return "Maintenance cost is outside the supported range.";
  if (dueDate && !date(dueDate)) return "Maintenance due date must be valid.";
  if (!properties.some((p) => String(p.id) === String(property))) return "Choose an existing property.";
  return "";
}

export function validateExpense({ title, amount, date: expenseDate }) {
  if (!String(title ?? "").trim()) return "Expense description is required.";
  if (String(title).length > 240) return "Expense description must be 240 characters or fewer.";
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0 || Number(amount) > MAX_NUMERIC_12_2) return "Expense amount must be greater than zero and within the supported range.";
  if (!date(expenseDate)) return "A valid expense date is required.";
  return "";
}

export function validateLease({ tenant, start, end, deposit, notes, status }, tenants) {
  const linkedTenant = tenants.find((t) => String(t.id) === String(tenant));
  if (!linkedTenant) return "Choose an existing tenant.";
  if (String(notes ?? "").length > 4000) return "Lease notes are too long.";
  if (!date(start)) return "Lease start date is required.";
  if (end && !date(end)) return "Lease end must be a valid date.";
  if (end && end < start) return "Lease end cannot be before the start.";
  if (linkedTenant.ended) {
    if (status === "active") return "A former tenant cannot have an active lease. Undo the move-out first.";
    if (start > linkedTenant.ended || (end && end > linkedTenant.ended)) {
      return "A former tenant's lease dates cannot extend beyond their move-out date.";
    }
  }
  if (!Number.isFinite(Number(deposit)) || Number(deposit) < 0 || Number(deposit) > MAX_NUMERIC_12_2) return "Deposit is outside the supported range.";
  return "";
}

export function validateMoveOut(moveOutDate, start, today) {
  if (!date(moveOutDate)) return "Move-out date must be a valid date.";
  if (!date(start) || moveOutDate < start) return "Move-out cannot be before the rent started.";
  if (!date(today) || moveOutDate > today) return "Record the move-out on or after the day it happens.";
  return "";
}

export function validatePayment(amount, due, paid) {
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0 || Number(amount) > MAX_NUMERIC_12_2) return "Payment must be greater than zero and within the supported range.";
  if (Math.round((Number(amount) + paid - due) * 100) > 0) return "That is more than is still owed for this month.";
  return "";
}
