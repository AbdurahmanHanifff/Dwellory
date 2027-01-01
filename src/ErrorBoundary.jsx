import React from "react";

// Shows a way out instead of a blank page if something on screen fails.
export default class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  reset() {
    if (!confirm("Delete the demo records saved in this browser and start again?")) return;
    try { localStorage.removeItem("dwellory-local"); } catch {}
    location.reload();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="auth">
        <form onSubmit={(e) => { e.preventDefault(); location.reload(); }}>
          <h1>Something went wrong</h1>
          <p>Reload the page to try again.</p>
          <button className="primary">Reload</button>
          {this.props.demo && <button type="button" className="link" onClick={() => this.reset()}>Reset demo data</button>}
        </form>
      </div>
    );
  }
}
