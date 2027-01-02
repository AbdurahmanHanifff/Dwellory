import React, { useRef, useState } from "react";

export function Team({ store }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  async function submit(e) {
    e.preventDefault();
    if (await store.invite(email, role)) setEmail("");
  }
  return (
    <section className="panel">
      <h3>Staff access</h3>
      {store.role === "owner" ? <>
        <p>People you add see your portfolio after they sign up with the same email. Viewers can only read; managers can also add, change and delete. No email is sent, so tell them yourself.</p>
        {store.team.map((m) => (
          <p key={m.id}>{m.member_email} · {m.role} <button onClick={() => { if (confirm(`Remove ${m.member_email}?`)) store.uninvite(m.id); }}>Remove</button></p>
        ))}
        <form className="inline" onSubmit={submit}>
          <input type="email" required placeholder="Email address" aria-label="Staff email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select aria-label="Staff role" value={role} onChange={(e) => setRole(e.target.value)}><option value="viewer">Viewer</option><option value="manager">Manager</option></select>
          <button>Add</button>
        </form>
      </> : <p>Only the portfolio owner can invite or remove staff members.</p>}
    </section>
  );
}

export function Assistant({ store }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  async function submit(e) {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      setAnswer(await store.ask(question));
    } catch (err) {
      setAnswer(err.message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h3>Property co-pilot</h3>
      <p>The app sends portfolio totals and your question as typed to the AI provider. Tenant names, contacts and notes are not included from your records, but do not type personal or identifying details into your question. Check anything important against your records.</p>
      <form className="inline" onSubmit={submit}>
        <input required maxLength={1000} aria-label="Question" placeholder="Ask about your portfolio" value={question} onChange={(e) => setQuestion(e.target.value)} />
        <button disabled={busy}>{busy ? "Thinking…" : "Ask"}</button>
      </form>
      {answer && <p className="answer" role="status">{answer}</p>}
    </section>
  );
}
