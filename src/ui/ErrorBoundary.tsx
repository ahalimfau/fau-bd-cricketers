// Catches a crash in any screen so the app never turns into a blank white page.
// React unmounts the whole tree when a component throws and nothing catches it,
// which is exactly what a blank screen is.

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { hardReload, isChunkError, recoverFromStaleApp } from './recover';

interface Props {
  children: ReactNode;
  /** Changing this clears a caught error (e.g. the route changed). */
  resetKey?: string;
  /**
   * Small piece of the screen (e.g. the popup sheets): on a crash show nothing
   * and let the rest of the screen carry on, instead of the full error page.
   */
  quiet?: boolean;
  onCatch?: (error: unknown) => void;
}

interface State {
  error: unknown;
  reloading: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, reloading: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Screen crashed:', error, info.componentStack);
    this.props.onCatch?.(error);
    // An old copy of the app asking for files that are gone: fetch the new one.
    if (!this.props.quiet && isChunkError(error) && recoverFromStaleApp()) this.setState({ reloading: true });
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error !== null && prev.resetKey !== this.props.resetKey) this.setState({ error: null, reloading: false });
  }

  render() {
    if (this.state.error === null) return this.props.children;
    if (this.props.quiet) return null;
    if (this.state.reloading) return <p className="px-5 py-10 text-center text-muted">Updating to the latest version…</p>;
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col justify-center gap-4 bg-white px-[clamp(16px,5vw,24px)] py-10 text-ink">
        <h1 className="font-display text-2xl font-extrabold">Something went wrong</h1>
        <p className="text-[15px]">
          This screen hit a problem, but nothing you scored is lost: it is saved. Try again, and if it keeps happening, reload the app.
        </p>
        <button
          type="button"
          className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-green px-4 text-[17px] font-extrabold text-white active:bg-green-dark"
          onClick={() => this.setState({ error: null })}
        >
          Try again
        </button>
        <button
          type="button"
          className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-green bg-white px-3 font-bold text-green-dark active:bg-green-tint"
          onClick={() => void hardReload()}
        >
          Reload the app
        </button>
        {/* A plain link, not the router's: this screen must work even if the router is what broke. */}
        <a href="#/" className="flex min-h-12 items-center justify-center font-bold text-green-dark underline" onClick={() => this.setState({ error: null })}>
          Go to the home screen
        </a>
      </div>
    );
  }
}
