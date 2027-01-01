import test from "node:test";
import assert from "node:assert/strict";
import { localDate, periodMonth } from "../src/lib/dates.js";
import { calendar, missingMonths, monthsBetween, normalize, reminders, rentState, shouldSnapshotHistoricalRent } from "../src/lib/ledger.js";
import { receiptHtml } from "../src/lib/receipt.js";
import { validatePayment } from "../src/lib/validation.js";

const tenant = { id: 1, name: "A, B", rent: 100, dueDay: 5, start: "2026-01-01" };
const paid = (month, amount) => ({ tenant: 1, month, due: 100, paid: amount });

test("dates use the local calendar day", () => {
  const late = new Date(2026, 0, 31, 23, 30);
  assert.equal(localDate(late), "2026-01-31");
  assert.equal(periodMonth(late), "2026-01-01");
});

test("months cross a year end", () => {
  assert.deepEqual(monthsBetween("2025-11-20", "2026-01-02"), ["2025-11-01", "2025-12-01", "2026-01-01"]);
});

test("rent status follows the due day and carries arrears", () => {
  assert.equal(rentState(tenant, [], "2026-01-05").status, "Due soon");
  assert.equal(rentState(tenant, [], "2026-01-06").status, "Overdue");
  assert.equal(rentState(tenant, [paid("2026-01-01", 40)], "2026-01-03").status, "Part paid");
  assert.equal(rentState(tenant, [paid("2026-01-01", 100)], "2026-01-20").status, "Paid");
  const march = rentState(tenant, [paid("2026-01-01", 100), paid("2026-03-01", 100)], "2026-03-10");
  assert.equal(march.balance, 100);
  assert.equal(march.status, "Overdue");
  assert.equal(rentState(tenant, [], "2025-12-30").status, "Not started");
});

test("overpayment is refused", () => {
  assert.equal(validatePayment(60, 100, 40), "");
  assert.match(validatePayment(61, 100, 40), /more/);
});

test("reminders and calendar cover rent, leases and jobs", () => {
  const data = {
    tenants: [tenant], payments: [],
    leases: [{ id: 2, tenant: 1, status: "active", end: "2026-02-01" }],
    maintenance: [{ id: 3, title: "Roof", status: "open", dueDate: "2026-01-08" }],
  };
  assert.deepEqual(reminders(data, "2026-01-10").map((r) => r.kind), ["Overdue rent", "Lease ending", "Maintenance due"]);
  const ics = calendar(data, "2026-01-10");
  assert.match(ics, /DTSTART;VALUE=DATE:20260205/);
  assert.match(ics, /Rent due: A\\, B/);
});

test("old demo data is upgraded", () => {
  const data = normalize({ properties: [], tenants: [{ id: 9, rent: 50, status: "Paid" }], maintenance: [{ status: "Urgent" }], expenses: [{}] }, "2026-03-09");
  assert.equal(data.payments[0].paid, 50);
  assert.equal(data.maintenance[0].status, "open");
  assert.equal(data.maintenance[0].priority, "urgent");
  assert.deepEqual(data.leases, []);
});

test("receipts escape record text", () => {
  assert.doesNotMatch(receiptHtml([["Tenant", "<script>x</script>"]]), /<script>/);
});


test("future-start tenant has no current rent or arrears", () => {
  const future = { id: 2, name: "Future tenant", rent: 120000, dueDay: 1, start: "2027-02-15" };
  assert.deepEqual(rentState(future, [], "2027-01-10"), {
    month: "2027-01-01", due: 0, paid: 0, balance: 0, status: "Not started",
  });
});

test("future-start tenant becomes billable in the start month", () => {
  const future = { id: 2, name: "Future tenant", rent: 120000, dueDay: 1, start: "2027-02-15" };
  const result = rentState(future, [], "2027-02-20");
  assert.equal(result.due, 120000);
  assert.equal(result.balance, 120000);
  assert.equal(result.status, "Overdue");
});

test("a former tenant owes up to the final month and no further", () => {
  const left = { ...tenant, ended: "2026-02-10" };
  const state = rentState(left, [paid("2026-01-01", 100)], "2026-06-20");
  assert.equal(state.status, "Moved out");
  assert.equal(state.balance, 100);
  assert.equal(state.due, 0);
  assert.doesNotMatch(calendar({ tenants: [left], payments: [], leases: [], maintenance: [] }, "2026-06-20"), /Rent due/);
});


test("rent changes freeze the final month for former tenants", () => {
  const left = { ...tenant, ended: "2026-02-10" };
  const oldJanuary = paid("2026-01-01", 100);
  assert.deepEqual(missingMonths(tenant, [oldJanuary], "2026-02-20"), []);
  assert.deepEqual(missingMonths(left, [oldJanuary], "2026-06-20"), ["2026-02-01"]);
});


test("calendar export escapes lone carriage returns and sanitizes event IDs", () => {
  const hostile = {
    id: "tenant" + String.fromCharCode(13, 10) + "BEGIN:VEVENT",
    name: "Tenant" + String.fromCharCode(13) + "BEGIN:VEVENT",
    rent: 100,
    dueDay: 1,
    start: "2026-01-01",
  };
  const output = calendar(
    { tenants: [hostile], payments: [], leases: [], maintenance: [] },
    "2026-01-05",
    new Date("2026-01-01T00:00:00Z"),
  );
  const lines = output.split(String.fromCharCode(13, 10));
  assert.equal(lines.filter((line) => line === "BEGIN:VEVENT").length, 1);
  assert.equal(lines.filter((line) => line === "END:VEVENT").length, 1);
  assert.ok(lines.some((line) => line === "UID:rent-tenant__BEGIN_VEVENT@dwellory"));
  assert.ok(lines.some((line) => line.includes("Tenant" + "\\" + "nBEGIN:VEVENT")));
});


test("historical rent is snapshotted when either rent or rent-start date changes", () => {
  const before = { ...tenant, rent: 100, start: "2026-01-01" };
  assert.equal(shouldSnapshotHistoricalRent(before, { ...before, rent: 150 }), true);
  assert.equal(shouldSnapshotHistoricalRent(before, { ...before, start: "2026-02-01" }), true);
  assert.equal(shouldSnapshotHistoricalRent(before, { ...before, name: "Updated name" }), false);
  assert.equal(shouldSnapshotHistoricalRent(undefined, { ...before, rent: 150 }), false);
});


test("cancelled maintenance is retained but excluded from reminders and calendar", () => {
  const data = {
    tenants: [], payments: [], leases: [],
    maintenance: [{ id: "cancelled-1", title: "Cancelled roof repair", status: "cancelled", dueDate: "2026-01-01" }],
  };
  assert.deepEqual(reminders(data, "2026-01-10"), []);
  assert.doesNotMatch(calendar(data, "2026-01-10"), /Cancelled roof repair/);
});
