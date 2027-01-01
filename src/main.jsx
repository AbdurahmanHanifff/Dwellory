import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import AuthGate from "./Auth.jsx";
import { supabase } from "./lib/supabase.js";
import { useCloudStore, useLocalStore } from "./lib/useStore.js";
import "./styles.css";

function LocalApp() {
  return <App store={useLocalStore()} />;
}

function CloudApp({ user }) {
  return <App store={useCloudStore(supabase, user)} email={user.email} signOut={() => supabase.auth.signOut()} />;
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary demo={!supabase}>
    {supabase ? (
      // Keyed by user so one account's records are never shown to the next.
      <AuthGate db={supabase}>{(session) => <CloudApp key={session.user.id} user={session.user} />}</AuthGate>
    ) : (
      <LocalApp />
    )}
    </ErrorBoundary>
  </React.StrictMode>,
);
