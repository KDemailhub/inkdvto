import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { InkdLogo } from './InkdLogo';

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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        friendly = parsed.error.includes('Missing or insufficient permissions')
          ? 'Access denied by clinic security rules. Verify your account or access code.'
          : parsed.error;
      }
    } catch {
      // Keep raw error message
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('inKD ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-screen bg-[#060911] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#0c1220] border border-rose-500/30 p-6 shadow-2xl flex flex-col gap-4">
            <InkdLogo compact onDarkSurface />
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-base font-semibold text-slate-100">
                Clinical Session Interrupted
              </h1>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="h-9 px-4 rounded-xl bg-sky-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-sky-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload inKD Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
