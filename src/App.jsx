import React, { useState } from "react";
import { Home, Building2, Users, Wallet, Wrench, LayoutDashboard, FileText, BarChart3, Settings, Plus, Trash2, Pencil, Menu, X, Bell, Sparkles, LogOut, Globe2 } from "lucide-react";
import { validateProperty, validateTenant, validateMaintenance, validateExpense, validateLease, validatePayment, validateMoveOut } from "./lib/validation.js";
import { parseBackupFile, serializeBackup } from "./lib/backup.js";
import { localDate } from "./lib/dates.js";
import { calendar, monthRecord, monthsBetween, reminders, rentState } from "./lib/ledger.js";
import { printReceipt } from "./lib/receipt.js";
import { toCsv } from "./lib/csv.js";
import { isNative, shareFile } from "./lib/native.js";
import Form from "./Form.jsx";
import { Assistant, Team } from "./Account.jsx";
import Marketplace from "./Marketplace.jsx";

const cash = (n) => new Intl.NumberFormat("en-GY", { style: "currency", currency: "GYD", maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(+n || 0);
const NAV = [["Overview", LayoutDashboard], ["Marketplace", Globe2], ["Properties", Building2], ["Tenants", Users], ["Leases", FileText], ["Rent & finances", Wallet], ["Maintenance", Wrench], ["Reports", BarChart3], ["Settings", Settings]];
const METHODS = [["cash", "Cash"], ["bank_transfer", "Bank transfer"], ["manual", "Recorded manually"], ["other", "Other"]];
const PRIORITIES = [["low", "Low"], ["normal", "Normal"], ["high", "High"], ["urgent", "Urgent"]];
const JOB_STATUSES = [["open", "Open"], ["scheduled", "Scheduled"], ["in_progress", "In progress"], ["completed", "Completed"], ["cancelled", "Cancelled"]];
const LEASE_STATUSES = [["draft", "Draft"], ["active", "Active"], ["expired", "Expired"], ["terminated", "Terminated"]];
const CATEGORIES = ["repairs", "utilities", "insurance", "tax", "management", "supplies", "other"].map((c) => [c, c[0].toUpperCase() + c.slice(1)]);
const NOUNS = { properties: "property", tenants: "tenant", leases: "lease", maintenance: "maintenance", expenses: "expense" };
const label = (options, value) => options.find(([v]) => v === value)?.[1] || value;

function save(name, type, content) {
  if (isNative) return shareFile(name, content);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function App({ store, email, signOut }) {
  const { data: d, cloud, canWrite } = store;
  const [page, setPage] = useState("Overview");
  const [form, setForm] = useState(null);
  const [q, setQ] = useState("");
  const [mobile, setMobile] = useState(false);

  const today = localDate();
  const nav = cloud ? [...NAV.slice(0, -1), ["Co-pilot", Sparkles], NAV.at(-1)] : NAV;
  const byId = (list, id) => list.find((x) => String(x.id) === String(id));
  const prop = (id) => byId(d.properties, id)?.name || "Unknown";
  const tenantName = (id) => byId(d.tenants, id)?.name || "Former tenant";
  const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
  const states = new Map(d.tenants.map((t) => [t.id, rentState(t, d.payments, today)]));
  const current = d.tenants.filter((t) => !t.ended);
  const former = d.tenants.filter((t) => t.ended);
  const billable = d.tenants.filter((t) => states.get(t.id).status !== "Not started");
  const expected = sum(billable, (t) => states.get(t.id).due);
  const got = sum(billable, (t) => states.get(t.id).paid);
  const owed = sum(d.tenants, (t) => states.get(t.id).balance);
  const units = sum(d.properties, (p) => p.units);
  const occupancy = units ? Math.round((sum(d.properties, (p) => p.occupied) / units) * 100) + "%" : "0%";
  const spent = sum(d.expenses, (e) => e.amount);
  const alerts = reminders(d, today);
  const propertyOptions = d.properties.map((p) => [p.id, p.name]);
  const tenantOptions = [...current, ...former].map((t) => [t.id, t.ended ? `${t.name} (moved out)` : t.name]);
  // Select values are strings; hand back the record's own id type (number or UUID).
  const realId = (list, id) => byId(list, id)?.id ?? "";

  const SPECS = {
    properties: {
      fields: [["name", "Name"], ["address", "Address"], ["units", "Units", "number"], ["occupied", "Occupied", "number"], ["value", "Value GYD", "number"]],
      blank: { name: "", address: "", units: 1, occupied: 0, value: 0 },
      check: validateProperty,
      clean: (f) => ({ ...f, units: +f.units, occupied: +f.occupied, value: +f.value }),
    },
    tenants: {
      fields: [["name", "Tenant name"], ["property", "Property", "select", propertyOptions], ["unit", "Unit"], ["rent", "Rent GYD", "number"], ["dueDay", "Rent due day (1 to 28)", "number"], ["start", "Rent starts", "date"], ["email", "Email", "email"], ["phone", "Phone"]],
      blank: { name: "", property: d.properties[0]?.id ?? "", unit: "", rent: "", dueDay: 1, start: today, email: "", phone: "" },
      check: (f) => validateTenant(f, d.properties),
      clean: (f) => ({ ...f, property: realId(d.properties, f.property), rent: +f.rent, dueDay: +f.dueDay }),
    },
    leases: {
      fields: [["tenant", "Tenant", "select", tenantOptions], ["start", "Start", "date"], ["end", "End", "date"], ["deposit", "Deposit GYD", "number"], ["status", "Status", "select", LEASE_STATUSES], ["notes", "Notes"]],
      blank: { tenant: current[0]?.id ?? "", start: today, end: "", deposit: 0, status: "active", notes: "" },
      check: (f) => validateLease(f, d.tenants),
      clean: (f) => ({ ...f, tenant: realId(d.tenants, f.tenant), property: byId(d.tenants, f.tenant).property, deposit: +f.deposit }),
    },
    maintenance: {
      fields: [["title", "Issue"], ["property", "Property", "select", propertyOptions], ["unit", "Unit"], ["priority", "Priority", "select", PRIORITIES], ["status", "Status", "select", JOB_STATUSES], ["dueDate", "Due date", "date"], ["cost", "Cost GYD", "number"], ["notes", "Notes"]],
      blank: { title: "", property: d.properties[0]?.id ?? "", unit: "", priority: "normal", status: "open", dueDate: "", cost: 0, notes: "" },
      check: (f) => validateMaintenance(f, d.properties) || (+f.cost < 0 ? "Cost cannot be negative." : ""),
      clean: (f) => ({ ...f, property: realId(d.properties, f.property), cost: +f.cost }),
    },
    expenses: {
      fields: [["title", "Expense"], ["amount", "Amount GYD", "number"], ["date", "Date", "date"], ["category", "Category", "select", CATEGORIES], ["property", "Property", "select", [["", "General"], ...propertyOptions]]],
      blank: { title: "", amount: "", date: today, category: "other", property: "" },
      check: validateExpense,
      clean: (f) => ({ ...f, amount: +f.amount, property: realId(d.properties, f.property) }),
    },
  };

  function edit(kind, record) {
    if (["tenants", "maintenance"].includes(kind) && !d.properties.length) return alert("Add a property first.");
    if (kind === "leases" && !d.tenants.length) return alert("Add a tenant first.");
    const spec = SPECS[kind];
    setForm({
      title: `${record ? "Edit" : "Add"} ${NOUNS[kind]}`,
      fields: spec.fields,
      initial: record ? { ...spec.blank, ...record } : spec.blank,
      check: spec.check,
      save: (f) => (record ? store.update(kind, spec.clean(f)) : store.add(kind, spec.clean(f))),
    });
  }

  function del(kind, record) {
    if (kind === "properties" && [...d.tenants, ...d.maintenance, ...d.expenses].some((x) => x.property === record.id)) {
      return alert("This property has tenants (current or former), maintenance or expenses, so it cannot be deleted yet. Move or delete those records first. In an account, former tenants' history keeps their property.");
    }
    const warning = kind !== "tenants" ? "Delete record? This cannot be undone."
      : cloud ? "Remove this tenant? Any unpaid rent or linked history will be preserved by archiving when needed."
      : "Any unpaid rent or linked leases or payments will be preserved by archiving when needed. Remove this tenant?";
    if (confirm(warning)) store.remove(kind, record);
  }

  function pay(t) {
    if (t.start > today) return alert(`Rent for ${t.name} starts on ${t.start}. Record payments from that date.`);
    const months = monthsBetween(t.start, t.ended || today).filter((m) => { const r = monthRecord(t, d.payments, m); return r.paid < r.due; });
    if (!months.length) return alert("Nothing is owed by this tenant.");
    const first = monthRecord(t, d.payments, months[0]);
    setForm({
      title: `Payment from ${t.name}`,
      fields: [["month", "Month", "select", months.map((m) => { const r = monthRecord(t, d.payments, m); return [m, `${m.slice(0, 7)} (${cash(r.due - r.paid)} owed)`]; })], ["amount", "Amount GYD", "number"], ["method", "Method", "select", METHODS], ["reference", "Reference"], ["paidOn", "Date paid", "date"]],
      initial: { month: months[0], amount: first.due - first.paid, method: "cash", reference: "", paidOn: today },
      check: (f) => { const r = monthRecord(t, d.payments, f.month); return validatePayment(f.amount, r.due, r.paid) || (!f.paidOn ? "Date paid is required." : ""); },
      save: (f) => {
        const r = monthRecord(t, d.payments, f.month);
        return store.savePayment({ id: r.row?.id, tenant: t.id, month: f.month, due: r.due, paid: Math.round((r.paid + +f.amount) * 100) / 100, method: f.method, reference: f.reference, paidOn: f.paidOn });
      },
    });
  }

  function leave(t) {
    setForm({
      title: `Move out ${t.name}`,
      fields: [["date", "Move-out date", "date"]],
      initial: { date: today },
      check: (f) => validateMoveOut(f.date, t.start, today),
      save: (f) => store.moveOut(t, f.date),
    });
  }

  function clearPayment(p) {
    if (confirm("Clear the amount recorded as paid for this month in Dwellory? This only corrects the app record; it does not refund or move money.")) store.savePayment({ ...p, paid: 0, paidOn: "", reference: "" });
  }

  const receipt = (p) => printReceipt([["Tenant", tenantName(p.tenant)], ["Property", prop(byId(d.tenants, p.tenant)?.property)], ["Month", p.month.slice(0, 7)], ["Paid", cash(p.paid)], ["Still owed", cash(p.due - p.paid)], ["Method", label(METHODS, p.method)], ["Reference", p.reference || "-"], ["Last payment", p.paidOn]]);

  const actions = (kind, record) => canWrite && <>
    <button aria-label={`Edit ${NOUNS[kind]}`} onClick={() => edit(kind, record)}><Pencil size={13} /></button>
    <button aria-label={`Delete ${NOUNS[kind]}`} onClick={() => del(kind, record)}><Trash2 size={13} /></button>
  </>;

  const files = (kind, record) => cloud && <>
    {record.document && <button onClick={() => store.openDocument(record.document)}>View file</button>}
    {canWrite && <label className="file">{record.document ? "Replace" : "Attach"} file
      <input type="file" hidden accept="application/pdf,image/jpeg,image/png" onChange={(e) => { const file = e.target.files?.[0]; if (file) store.attach(kind, record, file); e.target.value = ""; }} />
    </label>}
  </>;

  const addButton = (kind, text = "＋ Add") => canWrite && <button onClick={() => edit(kind)}>{text}</button>;
  const nothing = (list, text) => !list.length && !store.loading && <p>{text}</p>;

  const tenantTable = (list) => (
    <div className="table-wrap">
      <table>
        <thead><tr><th>NAME</th><th>PROPERTY / UNIT</th><th>RENT</th><th>STATUS</th><th>OWED</th><th>ACTION</th></tr></thead>
        <tbody>
          {list.map((t) => {
            const s = states.get(t.id);
            return (
              <tr key={t.id}>
                <td>{t.name}<small>{[t.phone, t.email].filter(Boolean).join(" · ")}</small></td>
                <td>{prop(t.property)} · {t.unit}</td>
                <td>{cash(t.rent)}<small>{t.ended ? `left ${t.ended}` : `due day ${t.dueDay}`}</small></td>
                <td><span className={"status " + s.status.replace(" ", "")}>{s.status}</span></td>
                <td>{cash(s.balance)}</td>
                <td>
                  {canWrite && (!t.ended || s.balance > 0) && <button onClick={() => pay(t)}>Record payment</button>}
                  {canWrite && !t.ended && t.start <= today && <button aria-label="Move out" title="Move out" onClick={() => leave(t)}><LogOut size={13} /></button>}
                  {(!t.ended || !cloud) && actions("tenants", t)}
                  {canWrite && t.ended && <button onClick={() => { if (confirm(`Undo the move-out for ${t.name}? Check their lease status afterwards.`)) store.moveOut(t, ""); }}>Undo move-out</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const properties = d.properties.map((p) => (
    <div className="property" key={p.id}>
      <Building2 />
      <div><b>{p.name}</b><small>{p.address} · {p.occupied}/{p.units} occupied</small></div>
      <strong>{cash(p.value)}</strong>
      <span>{actions("properties", p)}</span>
    </div>
  ));

  const jobs = d.maintenance.map((m) => (
    <p key={m.id}>
      {m.title} · {prop(m.property)}{m.unit ? " / " + m.unit : ""} · {label(PRIORITIES, m.priority)}{m.dueDate ? " · due " + m.dueDate : ""}{m.cost ? " · " + cash(m.cost) : ""}
      <span className="status">{label(JOB_STATUSES, m.status)}</span>
      {canWrite && <button onClick={() => store.update("maintenance", { ...m, status: m.status === "completed" || m.status === "cancelled" ? "open" : "completed" })}>{m.status === "completed" || m.status === "cancelled" ? "Reopen" : "Complete"}</button>}
      {actions("maintenance", m)}
    </p>
  ));

  function exportBackup() {
    try {
      save(`dwellory-backup-${today}.json`, "application/json", serializeBackup(d));
    } catch (err) {
      alert("Could not export backup: " + err.message);
    }
  }

  async function restore(e) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      // The same bounded parser is used by the automated tests and export flow.
      const x = await parseBackupFile(file);
      if (!confirm("Replace all current local records with this backup?")) return;
      store.replace(x);
      alert("Backup restored successfully.");
    } catch (err) {
      alert("Could not restore backup: " + err.message);
    } finally {
      input.value = "";
    }
  }

  const addKind = { Tenants: "tenants", Leases: "leases", Maintenance: "maintenance", "Rent & finances": "expenses" }[page] || "properties";

  return (
    <div className="app">
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <span className="logo"><Home /></span>
          <b>Dwellory<small>PROPERTY MANAGEMENT</small></b>
          <button className="close-nav" aria-label="Close menu" onClick={() => setMobile(false)}><X /></button>
        </div>
        <div className="workspace">
          {cloud && store.workspaces.length > 1
            ? <select aria-label="Portfolio" value={store.workspace} onChange={(e) => store.switchWorkspace(e.target.value)}>{store.workspaces.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</select>
            : <b>{cloud ? email : "Sample portfolio"}</b>}
        </div>
        <label>WORKSPACE</label>
        {nav.map(([n, I]) => (
          <button key={n} className={page === n ? "active" : ""} onClick={() => { setPage(n); setMobile(false); }}><I size={17} />{n}</button>
        ))}
        <a className="market-link" href="/marketplace/"><Globe2 size={17} />Global property marketplace</a><a className="market-link" href="/market/index.html"><Building2 size={17} />Guyana marketplace preview</a>
        <small>{cloud ? `Signed in · ${store.role || ""}` : "Local demo workspace"}</small>
      </aside>
      <main>
        <header>
          <button className="mobile-menu" aria-label="Open menu" onClick={() => setMobile(!mobile)}><Menu /></button>
          <span>Workspace / <b>{page}</b></span>
          {cloud ? <button className="link" onClick={signOut}>Sign out</button> : <span className="demo-tag">LOCAL DEMO</span>}
        </header>
        <article>
          <div className="welcome">
            <div>
              <small>{page === "Marketplace" ? "GLOBAL PROPERTY MARKETPLACE" : "PROPERTY MANAGEMENT"}</small>
              <h1>{page === "Overview" ? "Your properties, under control" : page}</h1>
              <p>{page === "Marketplace" ? "Discover and publish houses, apartments, land and commercial property across countries." : "Manage properties, tenants, rent and maintenance."}</p>
            </div>
            {canWrite && !["Marketplace", "Reports", "Settings", "Co-pilot"].includes(page) && <button className="primary" onClick={() => edit(addKind)}><Plus /> Add</button>}
          </div>
          {store.error && <div className="notice" role="alert">Could not load your records: {store.error}</div>}
          {store.warning && <div className="notice" role="alert">{store.warning}</div>}
          {store.loading && <p>Loading your records…</p>}

          {page === "Marketplace" && <Marketplace />}

          {page === "Overview" && <>
            <section className="stats">
              {[["Rent this month", cash(expected)], ["Collected this month", cash(got)], ["Overdue", cash(owed)], ["Occupancy", occupancy]].map(([a, b]) => (
                <div key={a} className="card"><small>{a}</small><h2>{b}</h2></div>
              ))}
            </section>
            {alerts.length > 0 && (
              <section className="panel">
                <h3><span><Bell size={14} /> Reminders</span></h3>
                {alerts.map((r) => <p key={r.key}>{r.kind} · {r.text}{r.amount ? " · " + cash(r.amount) : ""}</p>)}
              </section>
            )}
            <section className="panel"><h3>Properties <button onClick={() => setPage("Properties")}>View →</button></h3>{properties}{nothing(d.properties, "No properties yet.")}</section>
            <section className="panel"><h3>Tenant payment status <button onClick={() => setPage("Tenants")}>All tenants →</button></h3>{tenantTable(current)}</section>
            <section className="panel"><h3>Maintenance <button onClick={() => setPage("Maintenance")}>Manage →</button></h3>{jobs}{nothing(d.maintenance, "No requests.")}</section>
          </>}

          {page === "Properties" && <section className="panel"><h3>Properties {addButton("properties")}</h3>{properties}{nothing(d.properties, "No properties yet.")}</section>}
          {page === "Tenants" && (
            <section className="panel">
              <h3>Tenants {addButton("tenants")}</h3>
              <input placeholder="Search tenant" value={q} onChange={(e) => setQ(e.target.value)} />
              {tenantTable(current.filter((t) => (t.name + prop(t.property)).toLowerCase().includes(q.toLowerCase())))}
              {former.length > 0 && <>
                <h3>Former tenants</h3>
                {tenantTable(former.filter((t) => (t.name + prop(t.property)).toLowerCase().includes(q.toLowerCase())))}
              </>}
            </section>
          )}
          {page === "Leases" && (
            <section className="panel">
              <h3>Leases {addButton("leases")}</h3>
              <p>A record of lease terms{cloud ? " and signed copies" : ""}. Dwellory does not draft leases or collect e-signatures.</p>
              {d.leases.map((l) => (
                <p key={l.id}>{tenantName(l.tenant)} · {l.start} to {l.end || "open-ended"} · deposit {cash(l.deposit)} <span className="status">{label(LEASE_STATUSES, l.status)}</span>{files("leases", l)}{actions("leases", l)}</p>
              ))}
              {nothing(d.leases, "No leases recorded.")}
            </section>
          )}
          {page === "Rent & finances" && <>
            <section className="panel"><h3>Rent this month</h3>{tenantTable(d.tenants.filter((t) => !t.ended || states.get(t.id).balance > 0))}</section>
            <section className="panel">
              <h3>Payments received</h3>
              {d.payments.filter((p) => p.paid > 0).sort((a, b) => String(b.paidOn || "").localeCompare(String(a.paidOn || ""))).map((p) => (
                <p key={p.id}>{tenantName(p.tenant)} · {p.month.slice(0, 7)} · {cash(p.paid)} of {cash(p.due)} · {label(METHODS, p.method)}
                  <button onClick={() => receipt(p)}>Receipt</button>{canWrite && <button onClick={() => clearPayment(p)}>Clear record</button>}
                </p>
              ))}
            </section>
            <section className="panel">
              <h3>Expenses {addButton("expenses", "＋ Expense")}</h3>
              {d.expenses.map((e) => <p key={e.id}>{e.date} · {e.title} · {label(CATEGORIES, e.category)}{e.property ? " · " + prop(e.property) : ""} · <strong>{cash(e.amount)}</strong>{files("expenses", e)}{actions("expenses", e)}</p>)}
              <p>Expense total: {cash(spent)}</p>
            </section>
          </>}
          {page === "Maintenance" && <section className="panel"><h3>Maintenance requests {addButton("maintenance")}</h3>{jobs}{nothing(d.maintenance, "No requests.")}</section>}
          {page === "Reports" && (
            <section className="panel">
              <h3>Summary (all time)</h3>
              {d.properties.map((p) => {
                const income = sum(d.payments.filter((x) => byId(d.tenants, x.tenant)?.property === p.id), (x) => x.paid);
                const costs = sum(d.expenses.filter((x) => x.property === p.id), (x) => x.amount) + sum(d.maintenance.filter((x) => x.property === p.id), (x) => x.cost);
                return <p key={p.id}>{p.name} · rent {cash(income)} · costs {cash(costs)} · <strong>net {cash(income - costs)}</strong></p>;
              })}
              <p>General expenses: {cash(sum(d.expenses.filter((e) => !e.property), (e) => e.amount))}</p>
              <p>If a repair is both a maintenance cost and an expense, it counts twice.</p>
              <button className="add" onClick={exportBackup}>Download JSON {cloud ? "export" : "backup"}</button>
              <button className="add" onClick={() => save(`dwellory-payments-${today}.csv`, "text/csv", toCsv([["Tenant", "Property", "Month", "Due", "Paid", "Method", "Reference", "Date paid"], ...d.payments.map((p) => [tenantName(p.tenant), byId(d.tenants, p.tenant) ? prop(byId(d.tenants, p.tenant).property) : "", p.month.slice(0, 7), p.due, p.paid, label(METHODS, p.method), p.reference, p.paidOn])]))}>Download payments (CSV)</button>
              <button className="add" onClick={() => save(`dwellory-expenses-${today}.csv`, "text/csv", toCsv([["Date", "Expense", "Category", "Property", "Amount"], ...d.expenses.map((e) => [e.date, e.title, label(CATEGORIES, e.category), e.property ? prop(e.property) : "General", e.amount])]))}>Download expenses (CSV)</button>
              <button className="add" onClick={() => save("dwellory-reminders.ics", "text/calendar", calendar(d, today))}>Download calendar reminders</button>
            </section>
          )}
          {page === "Co-pilot" && <Assistant store={store} />}
          {page === "Settings" && (cloud ? <>
            <section className="panel">
              <h3>Account</h3>
              <p>Signed in as {email}. Export files from Reports contain tenant details, so keep them private.</p>
              <button onClick={signOut}>Sign out</button>
            </section>
            <Team store={store} />
          </> : (
            <section className="panel">
              <h3>Local demo settings</h3>
              <p>Data is stored in this browser only. Do not enter real tenant personal data.</p>
              <button onClick={() => document.getElementById("restore-file").click()}>Import JSON backup</button>
              <input id="restore-file" type="file" accept="application/json,.json" hidden onChange={restore} />
              <button onClick={() => { if (confirm("Reset demo data? This replaces all local records.")) store.reset(); }}>Reset sample data</button>
            </section>
          ))}
          <footer>{cloud ? "Dwellory" : "Dwellory · Local demo · Sample data only"}</footer>
        </article>
      </main>
      {form && <Form {...form} close={() => setForm(null)} />}
    </div>
  );
}
