import React, { Component, ErrorInfo, ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unable to render 3D configurator.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Preview UI ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center bg-slate-50 p-4 sm:p-6">
          <div className="max-w-md w-full max-h-[90dvh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 text-center space-y-4">
            <h1 className="text-lg font-bold text-slate-900">Configurator Error</h1>
            <p className="text-sm text-slate-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
            >
              Reload Configurator
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
