import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props { children: ReactNode; /** render a recovery UI; omitted = silently reset after onError */ fallback?: (reset: () => void) => ReactNode; onError?: (e: Error) => void }
interface State { error: Error | null }

/** Last line of defence: a render error must never leave a black screen. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI error', error, info.componentStack);
    this.props.onError?.(error);
    if (!this.props.fallback) queueMicrotask(this.reset);
  }
  reset = () => this.setState({ error: null });
  render() {
    if (!this.state.error) return this.props.children;
    return this.props.fallback ? this.props.fallback(this.reset) : null;
  }
}

export function CrashScreen({ reset }: { reset: () => void }) {
  return (
    <div className="vv-box app-root" style={{ display: 'grid', placeItems: 'center', padding: 32, textAlign: 'center' }}>
      <div style={{ display: 'grid', gap: 12, maxWidth: 320 }}>
        <h1 className="t-title2">Qualcosa è andato storto</h1>
        <p className="t-subhead t-label-2">Si è verificato un errore imprevisto. I dati salvati non sono stati toccati.</p>
        <button className="nv-btn" onClick={() => { reset(); location.reload(); }}>Riavvia l’app</button>
      </div>
    </div>
  );
}
