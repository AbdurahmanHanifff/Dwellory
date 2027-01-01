import React, { useEffect, useState } from "react";
import { isNative, WEB_URL } from "./lib/native.js";

// Shows children(session) once signed in.
export default function AuthGate({ db, children }) {
  const [session, setSession] = useState(undefined);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    let active = true;
    let authEventSeen = false;
    const { data } = db.auth.onAuthStateChange((event, next) => {
      authEventSeen = true;
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(next);
    });
    db.auth.getSession()
      .then(({ data: result, error }) => {
        if (error) throw error;
        // Do not let a slower initial read overwrite a newer auth event such as sign-out.
        if (active && !authEventSeen) setSession(result.session);
      })
      .catch(() => {
        if (active && !authEventSeen) setSession(null);
      });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [db]);

  if (session === undefined) return <div className="auth" role="status">Loading…</div>;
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
    try {
      const redirect = isNative ? WEB_URL : window.location.origin;
      const { data, error } =
        mode === "in" ? await db.auth.signInWithPassword({ email, password })
        : mode === "up" ? await db.auth.signUp({ email, password, options: { emailRedirectTo: redirect } })
        : await db.auth.resetPasswordForEmail(email, { redirectTo: redirect });
      if (error) setMessage(error.message);
      else if (mode === "up" && !data.session) setMessage("Check your email to confirm your account, then sign in.");
      else if (mode === "reset") setMessage("If that address has an account, a reset link is on its way.");
    } catch {
      setMessage("Could not connect to the sign-in service. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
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
        {mode === "in" && <button type="button" className="link" onClick={() => isNative ? (window.location.href = WEB_URL) : go("reset")}>{isNative ? "Forgot password? Reset it on the website" : "Forgot password?"}</button>}
      </form>
    </div>
  );
}

function NewPassword({ db, done }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await db.auth.updateUser({ password });
      if (error) setMessage(error.message);
      else done();
    } catch {
      setMessage("Could not connect to the account service. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <form onSubmit={submit}>
        <h1>Choose a new password</h1>
        {message && <div className="notice" role="status">{message}</div>}
        <label>New password<input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
      </form>
    </div>
  );
}
