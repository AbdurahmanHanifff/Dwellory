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

  async function signInWithGoogle() {
    setBusy(true);
    setMessage("");
    try {
      const redirectTo = isNative ? WEB_URL : window.location.origin;
      const { error } = await db.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo, queryParams: { prompt: "select_account" } },
      });
      if (error) setMessage(error.message);
    } catch {
      setMessage("Could not start Google sign-in. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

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
        {mode !== "reset" && (
          <>
            <button type="button" className="google-signin" onClick={signInWithGoogle} disabled={busy}>
              <GoogleMark /> Continue with Google
            </button>
            <div className="auth-divider"><span>or use email</span></div>
          </>
        )}
        <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {mode !== "reset" && (
          <label>Password<input type="password" required minLength={8} autoComplete={mode === "up" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        )}
        <button className="primary" disabled={busy}>{busy ? "Please wait…" : title}</button>
        {mode !== "in" && <button type="button" className="link" onClick={() => go("in")}>I already have an account</button>}
        {mode === "in" && <button type="button" className="link" onClick={() => go("up")}>Create an account</button>}
        <a className="link" href="/marketplace/">Browse the global property marketplace</a>
        {mode === "in" && <button type="button" className="link" onClick={() => isNative ? (window.location.href = WEB_URL) : go("reset")}>{isNative ? "Forgot password? Reset it on the website" : "Forgot password?"}</button>}
      </form>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" width="18" height="18">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.91c4.45-4.11 7.14-10.17 7.14-17.56Z"/>
      <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.55 2.56 10.78l7.97-6.19Z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.11 1.42-4.81 2.26-8.28 2.26-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
    </svg>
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
