import React, { useEffect, useRef, useState } from "react";

// fields: [key, label, type, options]. `check` returns an error message or "".
export default function Form({ title, fields, initial, check, save, close }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const box = useRef(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // Start in the first field, close on Escape, and return focus afterwards.
  useEffect(() => {
    const before = document.activeElement;
    box.current.querySelector("input, select")?.focus();
    return () => before?.focus?.();
  }, []);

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
    <div className="overlay" onClick={close} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <form ref={box} role="dialog" aria-modal="true" aria-label={title} onSubmit={submit} onClick={(e) => e.stopPropagation()}>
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
