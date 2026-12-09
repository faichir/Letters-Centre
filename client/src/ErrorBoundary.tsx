import { Component, type ReactNode } from 'react';

/** Shows a readable message instead of a blank page if a screen crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="m-8 max-w-xl rounded-xl bg-red-50 p-5 text-sm text-red-800">
        <p className="font-semibold">Something went wrong showing this page.</p>
        <p className="mt-2 font-mono text-xs">{this.state.error.message}</p>
        <p className="mt-3">
          Refresh the page (Ctrl + Shift + R). If it happens again, close every terminal running the app and start it again with <code>npm run dev</code>.
        </p>
      </div>
    );
  }
}
