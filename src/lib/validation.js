const text = (v) => typeof v === "string";
const number = (v) => typeof v === "number" && Number.isFinite(v);
const date = (v) => text(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);

// Fields the screens depend on. Anything else may be absent in older backups.
const SHAPES = {
  properties: (p) => text(p.name) && number(p.units) && number(p.occupied),
  tenants: (t) => text(t.name) && number(t.rent) && (t.start === undefined || date(t.start)) && (!t.ended || date(t.ended)),
  maintenance: (m) => text(m.title),
  expenses: (e) => text(e.title) && number(e.amount),
  leases: (l) => date(l.start) && (!l.end || date(l.end)),
  payments: (p) => date(p.month) && number(p.due) && number(p.paid),
};
const OPTIONAL = ["leases", "payments"];

export function isValidBackup(value) {
  if (!value || typeof value !== "object") return false;
  return Object.entries(SHAPES).every(([key, ok]) => {
    const list = value[key];
    if (list === undefined) return OPTIONAL.includes(key);
    return Array.isArray(list) && list.every((item) => item && typeof item === "object" && ok(item));
  });
}

export function validateProperty({ name, address, units, occupied, value }) {
  if (!String(name ?? "").trim()) return "Property name is required.";
  if (String(address ?? "").length > 500) return "Address is too long.";
  if (!Number.isInteger(Number(units)) || Number(units) < 1) return "Units must be a positive whole number.";
  if (!Number.isInteger(Number(occupied)) || Number(occupied) < 0 || Number(occupied) > Number(units)) return "Occupied units must be a whole number between zero and total units.";
  if (!Number.isFinite(Number(value)) || Number(value) < 0) return "Property value cannot be negative.";
  return "";
}

export function validateTenant({ name, unit, rent, property }, properties) {
  if (!String(name ?? "").trim()) return "Tenant name is required.";
  if (!String(unit ?? "").trim()) return "Unit is required.";
  if (!properties.some((p) => String(p.id) === String(property))) return "Choose an existing property.";
  if (!Number.isFinite(Number(rent)) || Number(rent) <= 0) return "Rent must be greater than zero.";
  return "";
}

export function validateMaintenance({ title, property }, properties) {
  if (!String(title ?? "").trim()) return "Maintenance issue is required.";
  if (!properties.some((p) => String(p.id) === String(property))) return "Choose an existing property.";
  return "";
}

export function validateExpense({ title, amount, date }) {
  if (!String(title ?? "").trim()) return "Expense description is required.";
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return "Expense amount must be greater than zero.";
  if (!date || Number.isNaN(Date.parse(date))) return "A valid expense date is required.";
  return "";
}

export function validateLease({ tenant, start, end, deposit }, tenants) {
  if (!tenants.some((t) => String(t.id) === String(tenant))) return "Choose an existing tenant.";
  if (!start) return "Lease start date is required.";
  if (end && end < start) return "Lease end cannot be before the start.";
  if (!Number.isFinite(Number(deposit)) || Number(deposit) < 0) return "Deposit cannot be negative.";
  return "";
}

export function validateMoveOut(date, start, today) {
  if (!date) return "Move-out date is required.";
  if (date < start) return "Move-out cannot be before the rent started.";
  if (date > today) return "Record the move-out on or after the day it happens.";
  return "";
}

export function validatePayment(amount, due, paid) {
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return "Payment must be greater than zero.";
  if (Math.round((Number(amount) + paid - due) * 100) > 0) return "That is more than is still owed for this month.";
  return "";
}
