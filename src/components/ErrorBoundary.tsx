import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected dashboard error',
    };
  }

  componentDidCatch(error: unknown): void {
    console.error('Dashboard render error:', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetLocalCache = () => {
    try {
      indexedDB.deleteDatabase('fiber_customer_map_db');
      localStorage.removeItem('fcm_manual_customers');
      localStorage.removeItem('fcm_imported_customers');
    } catch {
      // Ignore storage errors
    }
    window.location.href = window.location.pathname;
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6 text-[var(--fg)]">
          <div className="w-full max-w-md rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5">
            <h1 className="font-head text-lg font-bold text-[var(--fg)]">
              Something interrupted the dashboard
            </h1>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
              {this.state.message || 'Please reload to restore your workspace.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="cursor-pointer rounded-md bg-[var(--accent)] px-3.5 py-2 text-sm font-semibold text-[var(--accent-ink)] hover:opacity-90"
              >
                Reload dashboard
              </button>
              <button
                type="button"
                onClick={this.handleResetLocalCache}
                className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium text-[var(--fg)] hover:bg-[var(--surface2)]"
              >
                Clear browser cache &amp; reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
