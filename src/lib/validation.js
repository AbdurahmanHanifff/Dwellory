const text = (v) => typeof v === "string";
const number = (v) => typeof v === "number" && Number.isFinite(v);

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
const SHAPES = {
  properties: (p) => text(p.name) && !!p.name.trim()
    && Number.isInteger(p.units) && p.units > 0
    && Number.isInteger(p.occupied) && p.occupied >= 0 && p.occupied <= p.units
    && (p.value === undefined || (number(p.value) && p.value >= 0))
    && (p.address === undefined || (text(p.address) && p.address.length <= 500)),
  tenants: (t) => text(t.name) && !!t.name.trim() && number(t.rent) && t.rent > 0
    && (t.dueDay === undefined || (Number.isInteger(t.dueDay) && t.dueDay >= 1 && t.dueDay <= 28))
    && (t.start === undefined || date(t.start)) && (!t.ended || date(t.ended)),
  maintenance: (m) => text(m.title) && !!m.title.trim()
    && (m.cost === undefined || (number(m.cost) && m.cost >= 0))
    && (!m.dueDate || date(m.dueDate)),
  expenses: (e) => text(e.title) && !!e.title.trim() && number(e.amount) && e.amount > 0
    && (!e.date || date(e.date)),
  leases: (l) => date(l.start) && (!l.end || (date(l.end) && l.end >= l.start))
    && (l.deposit === undefined || (number(l.deposit) && l.deposit >= 0)),
  payments: (p) => date(p.month) && p.month.endsWith("-01")
    && number(p.due) && p.due >= 0 && number(p.paid) && p.paid >= 0 && p.paid <= p.due,
};
const OPTIONAL = ["leases", "payments"];

export function isValidBackup(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(SHAPES).every(([key, ok]) => {
    const list = value[key];
    if (list === undefined) return OPTIONAL.includes(key);
    return Array.isArray(list) && list.every((item) => item && typeof item === "object" && !Array.isArray(item) && ok(item));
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

export function validateExpense({ title, amount, date: expenseDate }) {
  if (!String(title ?? "").trim()) return "Expense description is required.";
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return "Expense amount must be greater than zero.";
  if (!date(expenseDate)) return "A valid expense date is required.";
  return "";
}

export function validateLease({ tenant, start, end, deposit }, tenants) {
  if (!tenants.some((t) => String(t.id) === String(tenant))) return "Choose an existing tenant.";
  if (!date(start)) return "Lease start date is required.";
  if (end && !date(end)) return "Lease end must be a valid date.";
  if (end && end < start) return "Lease end cannot be before the start.";
  if (!Number.isFinite(Number(deposit)) || Number(deposit) < 0) return "Deposit cannot be negative.";
  return "";
}

export function validateMoveOut(moveOutDate, start, today) {
  if (!date(moveOutDate)) return "Move-out date must be a valid date.";
  if (!date(start) || moveOutDate < start) return "Move-out cannot be before the rent started.";
  if (!date(today) || moveOutDate > today) return "Record the move-out on or after the day it happens.";
  return "";
}

export function validatePayment(amount, due, paid) {
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return "Payment must be greater than zero.";
  if (Math.round((Number(amount) + paid - due) * 100) > 0) return "That is more than is still owed for this month.";
  return "";
}
