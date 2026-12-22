import React, { Component } from 'react';
import { Button } from '../ui/Button';

/**
 * Error Boundary Component
 * Catches React errors and displays fallback UI
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error Boundary Caught:', error, errorInfo);
    this.setState({
      error,
      errorInfo,
    });

    // Log to error reporting service (e.g., Sentry)
    // logErrorToService(error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="mx-auto max-w-xl px-6 py-24">
          <h1 className="mb-3 text-2xl font-bold">This page stopped working</h1>
          <p className="mb-6 text-muted">
            Reload to continue. Reviews you have not posted yet are kept in this tab.
          </p>
          {import.meta.env.DEV && this.state.error && (
            <pre className="mb-6 max-h-60 overflow-auto rounded-md bg-sunken p-4 text-sm">
              {this.state.error.toString()}
              {this.state.errorInfo?.componentStack}
            </pre>
          )}
          <Button onClick={() => window.location.reload()}>Reload</Button>
        </main>
      );
    }

    return this.props.children;
  }
}
