import React, { useEffect, useRef, useState } from "react";

// fields: [key, label, type, options]. `check` returns an error message or "".
export default function Form({ title, fields, initial, check, save, close }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const box = useRef(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // Start in the first field and return focus to the opener when dismissed.
  useEffect(() => {
    const before = document.activeElement;
    box.current.querySelector("input, select")?.focus();
    return () => before?.focus?.();
  }, []);

  const dismiss = () => { if (!busyRef.current) close(); };

  async function submit(e) {
    e.preventDefault();
    const error = check(f);
    if (error) return alert(error);
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const ok = await save(f);
      if (ok !== false) close();
    } catch (err) {
      alert(err?.message || "Could not save this record. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      dismiss();
      return;
    }
    if (e.key !== "Tab") return;
    const focusable = [...(box.current?.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ) || [])].filter((el) => el.getClientRects().length > 0);
    if (!focusable.length) {
      e.preventDefault();
      box.current?.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) dismiss(); }} onKeyDown={handleKeyDown}>
      <form ref={box} role="dialog" aria-modal="true" aria-label={title} onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" aria-label="Close" disabled={busy} onClick={dismiss}>×</button>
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
