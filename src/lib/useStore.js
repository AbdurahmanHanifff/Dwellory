// The two places records can live. Both expose the same actions to the UI.
import { useCallback, useEffect, useState } from "react";
import { addRecord, friendlyError, loadAll, removeRecord, setDone, setPaid } from "./cloud.js";
import { seed } from "./seed.js";

const KEY = "dwellory-local";

function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    return raw && ["properties", "tenants", "maintenance", "expenses"].every((k) => Array.isArray(raw[k])) ? raw : structuredClone(seed);
  } catch {
    return structuredClone(seed);
  }
}

export function useLocalStore() {
  const [data, setData] = useState(readLocal);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }, [data]);
  const patch = (kind, id, change) => setData((v) => ({ ...v, [kind]: v[kind].map((x) => (x.id === id ? { ...x, ...change } : x)) }));
  return {
    cloud: false,
    data,
    loading: false,
    error: "",
    add: async (kind, record) => setData((v) => ({ ...v, [kind]: [{ ...record, id: Date.now() }, ...v[kind]] })),
    remove: async (kind, id) => setData((v) => ({ ...v, [kind]: v[kind].filter((x) => x.id !== id) })),
    togglePaid: async (t) => patch("tenants", t.id, { status: t.status === "Paid" ? "Due soon" : "Paid" }),
    toggleDone: async (m) => patch("maintenance", m.id, { status: m.status === "Completed" ? "Open" : "Completed" }),
    replace: (next) => setData(next),
    reset: () => setData(structuredClone(seed)),
  };
}

const empty = { properties: [], tenants: [], maintenance: [], expenses: [] };

export function useCloudStore(db) {
  const [data, setData] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setData(await loadAll(db));
      setError("");
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => { refresh(); }, [refresh]);

  // Returns false on failure so a form can stay open with what was typed.
  const run = async (write) => {
    try {
      await write();
    } catch (e) {
      alert(friendlyError(e));
      return false;
    }
    await refresh();
    return true;
  };

  return {
    cloud: true,
    data,
    loading,
    error,
    add: (kind, record) => run(() => addRecord(db, kind, record)),
    remove: (kind, id) => run(() => removeRecord(db, kind, id)),
    togglePaid: (t) => run(() => setPaid(db, t, t.status !== "Paid")),
    toggleDone: (m) => run(() => setDone(db, m, m.status !== "Completed")),
  };
}
