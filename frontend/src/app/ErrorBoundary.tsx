import { Component, type ErrorInfo, type ReactNode } from 'react';
import ErrorPage from './ErrorPage';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** A change clears a shown error, e.g. `location.key` on every navigation. */
  resetKey: string;
}

interface ErrorBoundaryState {
  /** Set once something is thrown; apart from `error`, since code may throw null. */
  failed: boolean;
  error: unknown;
}

/**
 * Catches errors thrown while rendering a screen, so a bug shows the error page
 * (`ErrorPage`, ADR 0032) instead of a blank page. A new `resetKey` (AppShell passes
 * `location.key`, new on every navigation) clears the error. Not a remount: a screen
 * whose URL settings change (a region chip) keeps its DOM, and the focused chip keeps
 * focus.
 */
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false, error: undefined };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { failed: true, error };
  }

  componentDidUpdate(prev: ErrorBoundaryProps) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) {
      this.setState({ failed: false, error: undefined });
    }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Screen crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <ErrorPage error={this.state.error} />;
  }
}

export default ErrorBoundary;
