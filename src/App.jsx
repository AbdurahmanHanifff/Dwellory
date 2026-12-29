import React, { useState } from "react";
import { Home, Building2, Users, Wallet, Wrench, LayoutDashboard, FileText, BarChart3, Settings, Plus, Trash2, Menu, X } from "lucide-react";
import { isValidBackup, validateProperty, validateTenant, validateMaintenance, validateExpense } from "./lib/validation.js";
import { localDate } from "./lib/dates.js";

const cash = (n) => new Intl.NumberFormat("en-GY", { style: "currency", currency: "GYD", maximumFractionDigits: 0 }).format(+n || 0);
const nav = [["Overview", LayoutDashboard], ["Properties", Building2], ["Tenants", Users], ["Leases", FileText], ["Rent & finances", Wallet], ["Maintenance", Wrench], ["Reports", BarChart3], ["Settings", Settings]];
const KINDS = { property: "properties", tenant: "tenants", maintenance: "maintenance", expense: "expenses" };

export default function App({ store, email, signOut }) {
  const { data: d, cloud } = store;
  const [page, setPage] = useState("Overview");
  const [form, setForm] = useState("");
  const [q, setQ] = useState("");
  const [mobile, setMobile] = useState(false);

  const prop = (id) => d.properties.find((p) => p.id === id)?.name || "Unknown";
  const sum = (list, key) => list.reduce((s, x) => s + x[key], 0);
  const paidTenants = d.tenants.filter((t) => t.status === "Paid");
  const expected = sum(d.tenants, "rent");
  const got = sum(paidTenants, "rent");
  const units = sum(d.properties, "units");
  const occupancy = units ? Math.round((sum(d.properties, "occupied") / units) * 100) + "%" : "0%";
  const statuses = cloud ? ["Paid", "Unpaid"] : ["Paid", "Due soon", "Overdue"];

  function del(kind, id) {
    if (kind === "properties" && (d.tenants.some((t) => t.property === id) || d.maintenance.some((m) => m.property === id))) {
      alert("This property still has tenants or maintenance records. Remove or reassign those records first.");
      return;
    }
    const warning = cloud && kind === "tenants"
      ? "Remove this tenant? Tenants with rent history are marked as ended and their payment records are kept."
      : cloud ? "Delete record? This cannot be undone." : "Delete record? This cannot be undone unless you have a backup.";
    if (confirm(warning)) store.remove(kind, id);
  }

  const table = (list) => <Table list={list} prop={prop} paid={store.togglePaid} del={(t) => del("tenants", t.id)} />;
  const properties = d.properties.map((p) => <Property key={p.id} p={p} del={() => del("properties", p.id)} />);
  const requests = d.maintenance.map((m) => (
    <p key={m.id}>
      {m.title} · {prop(m.property)}{m.unit ? " / " + m.unit : ""} <button onClick={() => store.toggleDone(m)}>{m.status}</button>
      {page === "Maintenance" && <button aria-label="Delete request" onClick={() => del("maintenance", m.id)}><Trash2 size={13} /></button>}
    </p>
  ));

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
    a.download = "dwellory-backup-" + localDate() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function restore(e) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const x = JSON.parse(await file.text());
      if (!isValidBackup(x)) throw Error("Backup format is invalid");
      if (!confirm("Replace all current local records with this backup?")) return;
      store.replace(x);
      alert("Backup restored successfully.");
    } catch (err) {
      alert("Could not restore backup: " + err.message);
    } finally {
      input.value = "";
    }
  }

  return (
    <div className="app">
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <span className="logo"><Home /></span>
          <b>Dwellory<small>PROPERTY MANAGEMENT</small></b>
          <button className="close-nav" aria-label="Close menu" onClick={() => setMobile(false)}><X /></button>
        </div>
        <div className="workspace"><b>{cloud ? email : "Sample portfolio"}</b></div>
        <label>WORKSPACE</label>
        {nav.map(([n, I]) => (
          <button key={n} className={page === n ? "active" : ""} onClick={() => { setPage(n); setMobile(false); }}><I size={17} />{n}</button>
        ))}
        <div className="help"><b>Property co-pilot</b><p>AI integration not connected yet.</p></div>
        <small>{cloud ? "Signed-in workspace" : "Local demo workspace"}</small>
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
              <small>PROPERTY MANAGEMENT</small>
              <h1>{page === "Overview" ? "Your properties, under control" : page}</h1>
              <p>Manage properties, tenants, rent and maintenance.</p>
            </div>
            <button className="primary" onClick={() => setForm(page === "Tenants" ? "tenant" : page === "Maintenance" ? "maintenance" : page === "Rent & finances" ? "expense" : "property")}><Plus /> Add</button>
          </div>
          {store.error && <div className="notice" role="alert">Could not load your records: {store.error}</div>}
          {store.loading && <p>Loading your records…</p>}

          {page === "Overview" && <>
            <section className="stats">
              {[["Expected rent", cash(expected)], ["Rent paid", cash(got)], ["Occupancy", occupancy], ["Open tasks", d.maintenance.filter((m) => m.status !== "Completed").length]].map(([a, b]) => (
                <div key={a} className="card"><small>{a}</small><h2>{b}</h2><span>{cloud ? "From your records" : "From local demo records"}</span></div>
              ))}
            </section>
            <div className="columns">
              <section className="panel">
                <h3>Properties <button onClick={() => setPage("Properties")}>View →</button></h3>
                {properties}
                <button className="add" onClick={() => setForm("property")}>＋ Add property</button>
              </section>
              <section className="panel">
                <h3>Rent overview</h3>
                <h2>{cash(got)}</h2>
                <small>Paid of {cash(expected)} expected</small>
                <div className="bar"><span style={{ width: (expected ? (got / expected) * 100 : 0) + "%" }} /></div>
                {statuses.map((s) => <p key={s}>{s} <b>{d.tenants.filter((t) => t.status === s).length}</b></p>)}
              </section>
            </div>
            <section className="panel"><h3>Tenant payment status <button onClick={() => setPage("Tenants")}>All tenants →</button></h3>{table(d.tenants)}</section>
            <section className="panel"><h3>Maintenance <button onClick={() => setPage("Maintenance")}>Manage →</button></h3>{requests}</section>
          </>}

          {page === "Properties" && <section className="panel"><h3>Properties <button onClick={() => setForm("property")}>＋ Add</button></h3>{properties}</section>}
          {page === "Tenants" && (
            <section className="panel">
              <h3>Tenants <button onClick={() => setForm("tenant")}>＋ Add</button></h3>
              <input placeholder="Search tenant" value={q} onChange={(e) => setQ(e.target.value)} />
              {table(d.tenants.filter((t) => (t.name + prop(t.property)).toLowerCase().includes(q.toLowerCase())))}
            </section>
          )}
          {page === "Leases" && <section className="panel"><h3>Lease tracking</h3><p>Lease files, signatures and expiry automation are not yet implemented. Tenant list below is not a legal lease record.</p>{table(d.tenants)}</section>}
          {page === "Rent & finances" && (
            <section className="panel">
              <h3>Rent ledger <button onClick={() => setForm("expense")}>＋ Expense</button></h3>
              {table(d.tenants)}
              <h3>Expenses</h3>
              {d.expenses.map((e) => <p key={e.id}>{e.title} · {e.date} <b>{cash(e.amount)}</b><button aria-label="Delete expense" onClick={() => del("expenses", e.id)}><Trash2 size={13} /></button></p>)}
              <p>Expense total: {cash(sum(d.expenses, "amount"))}</p>
            </section>
          )}
          {page === "Maintenance" && <section className="panel"><h3>Maintenance requests <button onClick={() => setForm("maintenance")}>＋ Add</button></h3>{requests}</section>}
          {page === "Reports" && (
            <section className="panel">
              <h3>Summary</h3>
              <p>Properties: {d.properties.length} · Tenants: {d.tenants.length} · Rent expected: {cash(expected)} · Expenses: {cash(sum(d.expenses, "amount"))}</p>
              <button className="add" onClick={download}>Download JSON {cloud ? "export" : "backup"}</button>
            </section>
          )}
          {page === "Settings" && (cloud ? (
            <section className="panel">
              <h3>Account</h3>
              <p>Signed in as {email}.</p>
              <p>You can export your current records from Reports. Keep export files private; they contain tenant details.</p>
              <button onClick={signOut}>Sign out</button>
            </section>
          ) : (
            <section className="panel">
              <h3>Local demo settings</h3>
              <p>Data is stored in this browser only. Do not enter real tenant personal data.</p>
              <button onClick={() => document.getElementById("restore-file").click()}>Import JSON backup</button>
              <input id="restore-file" type="file" accept="application/json,.json" hidden onChange={restore} />
              <p>Export a JSON backup from Reports. Keep backup files private; they may contain tenant details.</p>
              <button onClick={() => { if (confirm("Reset demo data? This replaces all local records.")) store.reset(); }}>Reset sample data</button>
            </section>
          ))}
          <footer>{cloud ? "Dwellory" : "Dwellory · Local prototype · Sample data only"}</footer>
        </article>
      </main>
      {form && <Form type={form} properties={d.properties} cloud={cloud} close={() => setForm("")} save={async (record) => { if ((await store.add(KINDS[form], record)) !== false) setForm(""); }} />}
    </div>
  );
}

function Property({ p, del }) {
  return (
    <div className="property">
      <Building2 />
      <div><b>{p.name}</b><small>{p.address} · {p.occupied}/{p.units} occupied</small></div>
      <strong>{cash(p.value)}</strong>
      <button aria-label="Delete property" onClick={del}><Trash2 size={14} /></button>
    </div>
  );
}

function Table({ list, prop, paid, del }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>NAME</th><th>PROPERTY / UNIT</th><th>RENT</th><th>STATUS</th><th>ACTION</th></tr></thead>
        <tbody>
          {list.map((t) => (
            <tr key={t.id}>
              <td>{t.name}</td>
              <td>{prop(t.property)} · {t.unit}</td>
              <td>{cash(t.rent)}</td>
              <td><span className={"status " + t.status.replace(" ", "")}>{t.status}</span></td>
              <td>
                <button onClick={() => paid(t)}>{t.status === "Paid" ? "Mark due" : "Mark paid"}</button>
                <button aria-label="Remove tenant" onClick={() => del(t)}><Trash2 size={13} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Form({ type, properties, cloud, close, save }) {
  const [f, setF] = useState({ name: "", address: "", units: 1, occupied: 0, value: 0, property: properties[0]?.id ?? "", unit: "", rent: "", status: cloud ? "Unpaid" : "Due soon", title: "", amount: "", date: localDate() });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const fields = type === "property" ? [["name", "Name"], ["address", "Address"], ["units", "Units"], ["occupied", "Occupied"], ["value", "Value GYD"]]
    : type === "tenant" ? [["name", "Tenant name"], ["unit", "Unit"], ["rent", "Rent GYD"]]
    : type === "maintenance" ? [["title", "Issue"], ["unit", "Unit"]]
    : [["title", "Expense"], ["amount", "Amount GYD"], ["date", "Date"]];

  async function submit(e) {
    e.preventDefault();
    const error = type === "property" ? validateProperty(f) : type === "tenant" ? validateTenant(f, properties) : type === "maintenance" ? validateMaintenance(f, properties) : validateExpense(f);
    if (error) { alert(error); return; }
    // The select gives a string; keep the property's own id type (number or UUID).
    const property = properties.find((p) => String(p.id) === String(f.property))?.id;
    const record = type === "property" ? { name: f.name, address: f.address, units: +f.units, occupied: +f.occupied, value: +f.value }
      : type === "tenant" ? { name: f.name, property, unit: f.unit, rent: +f.rent, status: f.status }
      : type === "maintenance" ? { title: f.title, property, unit: f.unit, status: "Open" }
      : { title: f.title, amount: +f.amount, date: f.date };
    setBusy(true);
    await save(record);
    setBusy(false);
  }

  return (
    <div className="overlay" onClick={close}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" aria-label="Close" onClick={close}>×</button>
        <h2>Add {type}</h2>
        {fields.map(([k, l]) => (
          <label key={k}>{l}
            <input required={["name", "title", "rent", "amount"].includes(k)} type={["units", "occupied", "value", "rent", "amount"].includes(k) ? "number" : k === "date" ? "date" : "text"} min="0" step={["value", "rent", "amount"].includes(k) ? "0.01" : undefined} value={f[k]} onChange={(e) => set(k, e.target.value)} />
          </label>
        ))}
        {["tenant", "maintenance"].includes(type) && (
          <label>Property
            <select value={f.property} onChange={(e) => set("property", e.target.value)}>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        {type === "tenant" && (
          <label>Status
            <select value={f.status} onChange={(e) => set("status", e.target.value)}>
              {(cloud ? ["Unpaid", "Paid"] : ["Due soon", "Paid", "Overdue"]).map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
        <button className="primary submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </form>
    </div>
  );
}
