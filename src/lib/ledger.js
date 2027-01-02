// Rent, reminder and calendar rules shared by the demo and account modes.
import { localDate } from "./dates.js";

const monthOf = (date) => `${date.slice(0, 7)}-01`;

function nextMonth(month) {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

// Every rent month from the tenant's start up to and including `last`.
export function monthsBetween(start, last) {
  const months = [];
  for (let m = monthOf(start); m <= monthOf(last); m = nextMonth(m)) months.push(m);
  return months;
}

// Preserve already-elapsed rent months if either the price or tenancy start changes.
export function shouldSnapshotHistoricalRent(before, after) {
  return !!before && (before.rent !== after.rent || before.start !== after.start);
}

export function monthRecord(tenant, payments, month) {
  const row = payments.find((p) => p.tenant === tenant.id && p.month === month);
  return { row, due: row ? row.due : tenant.rent, paid: row ? row.paid : 0 };
}

export function rentState(tenant, payments, today = localDate()) {
  const month = monthOf(today);
  // A future tenancy must not create current-month rent or arrears before it starts.
  if (tenant.start && tenant.start > today) {
    return { month, due: 0, paid: 0, balance: 0, status: "Not started" };
  }
  const { due, paid } = monthRecord(tenant, payments, month);
  // After moving out, everything billed up to the final month is owed at once.
  if (tenant.ended) {
    const owing = monthsBetween(tenant.start, tenant.ended).reduce((sum, m) => {
      const record = monthRecord(tenant, payments, m);
      return sum + Math.max(0, record.due - record.paid);
    }, 0);
    const billedNow = monthOf(tenant.ended) === month;
    return { month, due: billedNow ? due : 0, paid: billedNow ? paid : 0, balance: Math.round(owing * 100) / 100, status: "Moved out" };
  }
  const lateNow = Number(today.slice(8, 10)) > tenant.dueDay;
  let balance = 0;
  for (const m of monthsBetween(tenant.start, today)) {
    if (m === month && !lateNow) continue;
    const record = monthRecord(tenant, payments, m);
    balance += Math.max(0, record.due - record.paid);
  }
  let status;
  if (monthOf(tenant.start) > month) status = "Not started";
  else if (balance > 0) status = "Overdue";
  else if (paid >= due) status = "Paid";
  else status = paid > 0 ? "Part paid" : "Due soon";
  return { month, due, paid, balance: Math.round(balance * 100) / 100, status };
}

// Past months with no record yet; write them before a rent change so they keep
// the old rent. A former tenant's final month is historical too, so include it.
export function missingMonths(tenant, payments, today = localDate()) {
  const last = tenant.ended && tenant.ended < today ? tenant.ended : today;
  return monthsBetween(tenant.start, last).filter((m) => (
    (tenant.ended || m !== monthOf(today)) && !monthRecord(tenant, payments, m).row
  ));
}

const addDays = (date, days) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDate(d);
};

export function reminders(data, today = localDate()) {
  const out = [];
  for (const t of data.tenants) {
    const state = rentState(t, data.payments, today);
    if (state.balance > 0) out.push({ key: `rent-${t.id}`, kind: "Overdue rent", text: t.name, amount: state.balance });
  }
  for (const l of data.leases) {
    if (l.status !== "active" || !l.end || l.end > addDays(today, 60)) continue;
    const name = data.tenants.find((t) => t.id === l.tenant)?.name || "Tenant";
    out.push({ key: `lease-${l.id}`, kind: l.end < today ? "Lease expired" : "Lease ending", text: `${name} on ${l.end}` });
  }
  for (const m of data.maintenance) {
    if (m.status !== "completed" && m.status !== "cancelled" && m.dueDate && m.dueDate <= today) out.push({ key: `job-${m.id}`, kind: "Maintenance due", text: m.title });
  }
  return out;
}

const icsText = (s) => String(s).replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[,;]/g, "\\$&");
const icsUid = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 128) || "record";
const icsDate = (date) => date.replaceAll("-", "");

// An .ics file any calendar app can import, so reminders arrive without a paid email service.
export function calendar(data, today = localDate(), now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const event = (uid, date, summary, extra = []) => ["BEGIN:VEVENT", `UID:${icsUid(uid)}@dwellory`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${icsDate(date)}`, `SUMMARY:${icsText(summary)}`, ...extra, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "TRIGGER:-P1D", "END:VALARM", "END:VEVENT"];
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dwellory//EN"];
  for (const t of data.tenants) {
    if (t.ended) continue;
    const from = t.start > today ? t.start : today;
    let date = `${from.slice(0, 7)}-${String(t.dueDay).padStart(2, "0")}`;
    if (date < from) date = `${nextMonth(monthOf(from)).slice(0, 7)}-${String(t.dueDay).padStart(2, "0")}`;
    lines.push(...event(`rent-${t.id}`, date, `Rent due: ${t.name}`, ["RRULE:FREQ=MONTHLY"]));
  }
  for (const l of data.leases) {
    if (l.status === "active" && l.end && l.end >= today) lines.push(...event(`lease-${l.id}`, l.end, `Lease ends: ${data.tenants.find((t) => t.id === l.tenant)?.name || "Tenant"}`));
  }
  for (const m of data.maintenance) {
    if (m.status !== "completed" && m.status !== "cancelled" && m.dueDate && m.dueDate >= today) lines.push(...event(`job-${m.id}`, m.dueDate, `Maintenance: ${m.title}`));
  }
  return [...lines, "END:VCALENDAR", ""].join("\r\n");
}

// Brings older demo data and backups up to the current record shape.
export function normalize(raw, today = localDate()) {
  const data = { leases: [], payments: [], ...raw };
  const payments = [...data.payments];
  const tenants = data.tenants.map(({ status, ...t }) => {
    if (t.start) return t;
    const month = monthOf(today);
    if (status === "Paid") payments.push({ id: `p-${t.id}-${month}`, tenant: t.id, month, due: t.rent, paid: t.rent, method: "manual", reference: "", paidOn: today });
    return { email: "", phone: "", dueDay: status === "Overdue" ? 1 : 28, ...t, start: month };
  });
  const maintenance = data.maintenance.map((m) => {
    const status = m.status === "Completed" ? "completed" : ["Open", "Urgent"].includes(m.status) ? "open" : m.status;
    return { unit: "", cost: 0, dueDate: "", notes: "", ...m, priority: m.priority || (m.status === "Urgent" ? "urgent" : "normal"), status };
  });
  const expenses = data.expenses.map((e) => ({ category: "other", property: "", ...e }));
  return { ...data, tenants, maintenance, expenses, payments };
}
