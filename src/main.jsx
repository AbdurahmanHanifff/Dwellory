import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import Marketplace from "./Marketplace.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import AuthGate from "./Auth.jsx";
import { supabase } from "./lib/supabase.js";
import { useCloudStore, useLocalStore } from "./lib/useStore.js";
import "./styles.css";

function LocalApp() {
  return <App store={useLocalStore()} />;
}

function PublicMarketplace() {
  return <div className="public-marketplace-page">
    <header><a href="/" className="public-marketplace-brand">Dwellory</a><span>Global property marketplace</span><a href="/">Property workspace</a></header>
    <main><Marketplace /></main>
    <footer>Property information is supplied by sellers. Independently verify ownership, condition, legal status and local requirements before committing to a transaction.</footer>
  </div>;
}

function CloudApp({ user }) {
  return <App store={useCloudStore(supabase, user)} email={user.email} signOut={() => supabase.auth.signOut()} />;
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary demo={!supabase}>
    {window.location.pathname.startsWith("/marketplace") ? <PublicMarketplace /> : supabase ? (
      // Keyed by user so one account's records are never shown to the next.
      <AuthGate db={supabase}>{(session) => <CloudApp key={session.user.id} user={session.user} />}</AuthGate>
    ) : (
      <LocalApp />
    )}
    </ErrorBoundary>
  </React.StrictMode>,
);
