import React, { Component } from "react";
import { useRouteError } from "react-router-dom";

function Crash({ error }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="mb-3 text-xl font-semibold">This page stopped working</h1>
      <p className="mb-6 leading-6 text-muted">
        Reload to continue. Reviews you have not posted yet are kept in this tab.
      </p>
      {import.meta.env.DEV && error && (
        <pre className="mb-6 max-h-60 overflow-auto rounded-lg bg-sunken p-4 text-[13px]">
          {String(error.stack || error)}
        </pre>
      )}
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="h-[38px] rounded-lg bg-accent px-4 font-medium text-white hover:bg-accent-hover"
      >
        Reload
      </button>
    </main>
  );
}

/** Shown by the router when a screen throws. */
export function RouteError() {
  const error = useRouteError();
  console.error(error);
  return <Crash error={error} />;
}

/** Catches anything outside the router, such as a broken provider. */
export class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.error ? <Crash error={this.state.error} /> : this.props.children;
  }
}
