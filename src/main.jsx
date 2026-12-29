import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import AuthGate from "./Auth.jsx";
import { supabase } from "./lib/supabase.js";
import { useCloudStore, useLocalStore } from "./lib/useStore.js";
import "./styles.css";

function LocalApp() {
  return <App store={useLocalStore()} />;
}

function CloudApp({ email }) {
  return <App store={useCloudStore(supabase)} email={email} signOut={() => supabase.auth.signOut()} />;
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {supabase ? (
      // Keyed by user so one account's records are never shown to the next.
      <AuthGate db={supabase}>{(session) => <CloudApp key={session.user.id} email={session.user.email} />}</AuthGate>
    ) : (
      <LocalApp />
    )}
  </React.StrictMode>,
);
