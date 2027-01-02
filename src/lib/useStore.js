// The two places records can live. Both expose the same actions to the UI.
import { useCallback, useEffect, useRef, useState } from "react";
import * as cloud from "./cloud.js";
import { missingMonths, normalize, rentState, shouldSnapshotHistoricalRent } from "./ledger.js";
import { seed } from "./seed.js";
import { localDate, periodMonth } from "./dates.js";
import { removeLocalRecord } from "./localRecords.js";
import { isNative } from "./native.js";
import { persistLocalData, readLocalData } from "./localPersistence.js";
import { isValidBackup } from "./validation.js";

const KEY = "dwellory-local";

function readLocal() {
  const fallback = () => normalize(structuredClone(seed));
  try {
    return readLocalData(localStorage, KEY, fallback, isValidBackup);
  } catch {
    return readLocalData(null, KEY, fallback, isValidBackup);
  }
}

const newId = () => Date.now() + Math.floor(Math.random() * 1000);

export function useLocalStore() {
  const [initial] = useState(readLocal);
  const [data, setData] = useState(initial.data);
  const [storageWarning, setStorageWarning] = useState(initial.warning);
  const [canPersist, setCanPersist] = useState(initial.canPersist);
  useEffect(() => {
    if (!canPersist) return;
    try {
      setStorageWarning(persistLocalData(localStorage, KEY, data));
    } catch {
      setStorageWarning("This browser could not save your local data. Changes may be lost when you close or refresh the app. Download a backup from Reports.");
    }
  }, [data, canPersist]);

  return {
    cloud: false, canWrite: true, data, loading: false, error: "", warning: storageWarning,
    add: async (kind, record) => setData((v) => ({ ...v, [kind]: [{ ...record, id: newId() }, ...v[kind]] })),
    update: async (kind, record) => setData((v) => {
      let payments = v.payments;
      if (kind === "tenants") {
        const before = v.tenants.find((t) => t.id === record.id);
        if (shouldSnapshotHistoricalRent(before, record)) payments = [...payments, ...missingMonths(before, payments).map((month) => ({ id: newId(), tenant: before.id, month, due: before.rent, paid: 0, method: "manual", reference: "", paidOn: "" }))];
      }
      const leases = kind === "tenants" ? v.leases.map((l) => (l.tenant === record.id ? { ...l, property: record.property } : l)) : v.leases;
      return { ...v, leases, payments, [kind]: (kind === "payments" ? payments : v[kind]).map((x) => (x.id === record.id ? record : x)) };
    }),
    remove: async (kind, record) => setData((v) => removeLocalRecord(v, kind, record)),
    moveOut: async (tenant, date) => setData((v) => ({
      ...v,
      tenants: v.tenants.map((t) => (t.id === tenant.id ? { ...t, ended: date } : t)),
      leases: v.leases.map((l) => (date && l.tenant === tenant.id && l.status === "active" ? { ...l, status: "terminated" } : l)),
    })),
    savePayment: async (payment) => setData((v) => ({
      ...v,
      payments: [{ ...payment, id: payment.id ?? newId() }, ...v.payments.filter((p) => !(p.tenant === payment.tenant && p.month === payment.month))],
    })),
    replace: (next) => { setData(normalize(next)); setCanPersist(true); },
    reset: () => { setData(normalize(structuredClone(seed))); setCanPersist(true); },
  };
}

const empty = { properties: [], tenants: [], leases: [], payments: [], maintenance: [], expenses: [] };

export function useCloudStore(db, user) {
  const [data, setData] = useState(empty);
  const [team, setTeam] = useState([]);
  const [ws, setWs] = useState(user.id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const current = useRef(ws);
  current.current = ws;

  const refresh = useCallback(async () => {
    try {
      const [records, members] = await Promise.all([cloud.loadAll(db, ws), cloud.loadTeam(db)]);
      if (current.current !== ws) return; // the workspace was switched while loading
      // Access to another portfolio may have been removed since it was opened.
      if (ws !== user.id && !members.some((m) => m.owner_id === ws && m.member_email === user.email.toLowerCase())) {
        setData(empty);
        setWs(user.id);
        return;
      }
      setData(records);
      setTeam(members);
      setError("");
    } catch (e) {
      // Ignore errors from a workspace request that became stale after switching.
      if (current.current === ws) setError(cloud.friendlyError(e));
    } finally {
      if (current.current === ws) setLoading(false);
    }
  }, [db, ws, user.id, user.email]);

  useEffect(() => { refresh(); }, [refresh]);

  // Returns false on failure so a form can stay open with what was typed.
  const run = async (write) => {
    try {
      await write();
    } catch (e) {
      alert(cloud.friendlyError(e));
      return false;
    }
    await refresh();
    return true;
  };

  const email = user.email.toLowerCase();
  const memberships = team.filter((m) => m.member_email === email && m.owner_id !== user.id);
  const role = ws === user.id ? "owner" : memberships.find((m) => m.owner_id === ws)?.role;

  return {
    cloud: true, data, loading, error, role,
    canWrite: role === "owner" || role === "manager",
    workspace: ws,
    workspaces: [{ id: user.id, label: "My portfolio" }, ...memberships.map((m) => ({ id: m.owner_id, label: m.owner_email }))],
    switchWorkspace: (id) => { if (id !== ws) { setData(empty); setLoading(true); setWs(id); } },
    team: team.filter((m) => m.owner_id === user.id),
    invite: (address, as) => run(() => cloud.invite(db, user.id, address, as)),
    uninvite: (id) => run(() => cloud.uninvite(db, id)),
    add: (kind, record) => run(() => cloud.addRecord(db, ws, kind, record)),
    update: (kind, record) => run(() => cloud.updateRecord(db, ws, kind, record)),
    remove: (kind, record) => run(() => {
      // Arrears can be calculated from tenancy dates even before a payment row exists.
      if (kind === "tenants" && rentState(record, data.payments).balance > 0) {
        return cloud.moveOut(db, ws, record, record.ended || localDate());
      }
      return cloud.removeRecord(db, ws, kind, record);
    }),
    moveOut: (tenant, date) => run(() => cloud.moveOut(db, ws, tenant, date)),
    savePayment: (payment) => run(() => cloud.savePayment(db, ws, payment)),
    attach: (kind, record, file) => run(() => cloud.attach(db, ws, kind, record, file)),
    openDocument: async (path) => {
      // Open the tab inside the click so it is not blocked, then point it at the file.
      // The Android app hands the link to the phone's browser.
      if (isNative) {
        try { window.location.href = await cloud.documentUrl(db, path); }
        catch (e) { alert(cloud.friendlyError(e)); }
        return;
      }
      const tab = window.open("", "_blank");
      try {
        const url = await cloud.documentUrl(db, path);
        if (tab) { tab.opener = null; tab.location = url; }
      } catch (e) {
        tab?.close();
        alert(cloud.friendlyError(e));
      }
    },
    ask: async (question) => {
      const { data: reply, error: failed } = await db.functions.invoke("assistant", { body: { question, workspace: ws, month: periodMonth() } });
      if (failed) throw new Error((await failed.context?.json?.().catch(() => null))?.error || "The assistant is not set up yet.");
      return reply.answer;
    },
  };
}
