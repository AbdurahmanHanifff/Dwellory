export function isValidBackup(value) {
  if (!value || typeof value !== "object") return false;
  return ["properties", "tenants", "maintenance", "expenses"].every((key) => Array.isArray(value[key]));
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

export function validatePayment(amount, due, paid) {
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return "Payment must be greater than zero.";
  if (Math.round((Number(amount) + paid - due) * 100) > 0) return "That is more than is still owed for this month.";
  return "";
}
