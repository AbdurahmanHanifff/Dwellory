import React, { useState } from "react";

// fields: [key, label, type, options]. `check` returns an error message or "".
export default function Form({ title, fields, initial, check, save, close }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    const error = check(f);
    if (error) return alert(error);
    setBusy(true);
    const ok = await save(f);
    setBusy(false);
    if (ok !== false) close();
  }

  return (
    <div className="overlay" onClick={close}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" aria-label="Close" onClick={close}>×</button>
        <h2>{title}</h2>
        {fields.map(([k, label, type = "text", options]) => (
          <label key={k}>{label}
            {type === "select" ? (
              <select value={f[k]} onChange={(e) => set(k, e.target.value)}>
                {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            ) : (
              <input type={type} min={type === "number" ? "0" : undefined} step={type === "number" ? "0.01" : undefined} value={f[k]} onChange={(e) => set(k, e.target.value)} />
            )}
          </label>
        ))}
        <button className="primary submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </form>
    </div>
  );
}
