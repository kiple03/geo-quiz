import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** A change clears a shown error, e.g. `location.key` on every navigation. */
  resetKey: string;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches errors thrown while rendering a screen, so a bug shows a message with a way
 * back instead of a blank page. A new `resetKey` (AppShell passes `location.key`, new on
 * every navigation) clears the error. Not a remount: a screen whose URL settings change
 * (a region chip) keeps its DOM, and the focused chip keeps focus.
 */
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prev: ErrorBoundaryProps) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <section role="alert">
        <PageTitle title={pageTitle('Something went wrong')} />
        <h1>Something went wrong</h1>
        <p>{this.state.error.message}</p>
        <Link to="/" className="button">
          Back to menu
        </Link>
      </section>
    );
  }
}

export default ErrorBoundary;
