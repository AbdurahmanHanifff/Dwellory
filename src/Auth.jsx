import React, { useEffect, useState } from "react";

// Shows children(session) once signed in.
export default function AuthGate({ db, children }) {
  const [session, setSession] = useState(undefined);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((event, next) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [db]);

  if (session === undefined) return <div className="auth">Loading…</div>;
  if (recovering && session) return <NewPassword db={db} done={() => setRecovering(false)} />;
  if (!session) return <SignIn db={db} />;
  return children(session);
}

function SignIn({ db }) {
  const [mode, setMode] = useState("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const title = { in: "Sign in", up: "Create account", reset: "Reset password" }[mode];
  const go = (next) => { setMode(next); setMessage(""); };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const redirect = window.location.origin;
    const { data, error } =
      mode === "in" ? await db.auth.signInWithPassword({ email, password })
      : mode === "up" ? await db.auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
      : await db.auth.resetPasswordForEmail(email, { redirectTo: redirect });
    setBusy(false);
    if (error) setMessage(error.message);
    else if (mode === "up" && !data.session) setMessage("Check your email to confirm your account, then sign in.");
    else if (mode === "reset") setMessage("If that address has an account, a reset link is on its way.");
  }

  return (
    <div className="auth">
      <form onSubmit={submit}>
        <h1>Dwellory</h1>
        <p>{title}</p>
        {message && <div className="notice" role="status">{message}</div>}
        <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {mode !== "reset" && (
          <label>Password<input type="password" required minLength={8} autoComplete={mode === "up" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        )}
        <button className="primary" disabled={busy}>{busy ? "Please wait…" : title}</button>
        {mode !== "in" && <button type="button" className="link" onClick={() => go("in")}>I already have an account</button>}
        {mode === "in" && <button type="button" className="link" onClick={() => go("up")}>Create an account</button>}
        <a className="link" href="/market/index.html">Buy or rent property (Lot &amp; Key)</a>
        {mode === "in" && <button type="button" className="link" onClick={() => go("reset")}>Forgot password?</button>}
      </form>
    </div>
  );
}

function NewPassword({ db, done }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  async function submit(e) {
    e.preventDefault();
    const { error } = await db.auth.updateUser({ password });
    if (error) setMessage(error.message);
    else done();
  }

  return (
    <div className="auth">
      <form onSubmit={submit}>
        <h1>Choose a new password</h1>
        {message && <div className="notice" role="status">{message}</div>}
        <label>New password<input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="primary">Save password</button>
      </form>
    </div>
  );
}
