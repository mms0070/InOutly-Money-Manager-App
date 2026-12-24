import { Component, type ErrorInfo, type ReactNode } from 'react';
import { hideSplash } from '../native/platform';

/**
 * Last line of defence: if a screen throws, show a calm recovery card instead of a
 * blank app. Data is safe — it lives in the on-device database, not in memory.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('InOutly crashed:', error, info.componentStack);
    // Android's own splash may still be up and would hide the message.
    void hideSplash();
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center p-8 text-center">
        <div>
          <p className="gold-text font-serif text-[34px] font-semibold">InOutly</p>
          <p className="mt-4 text-[17px] font-semibold text-text">Something went wrong</p>
          <p className="mt-2 text-[15px] leading-relaxed text-text-2">Your entries are safe on this phone. Reload the app to continue.</p>
          <button type="button" onClick={() => window.location.reload()} className="gold-fill mt-6 h-12 rounded-2xl px-6 text-[15px] font-semibold">
            Reload
          </button>
        </div>
      </div>
    );
  }
}
