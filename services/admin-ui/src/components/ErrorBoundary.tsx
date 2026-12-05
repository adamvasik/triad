import React, { Component, ErrorInfo, ReactNode } from 'react';
import { TriadLogo } from './TriadLogo';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected application error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Admin UI ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center bg-neutral-50 p-4 sm:p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-neutral-200 p-5 sm:p-6 text-center space-y-4">
            <div className="flex justify-center">
              <TriadLogo size="sm" />
            </div>
            <h1 className="text-lg font-bold text-neutral-900">Something went wrong</h1>
            <p className="text-sm text-neutral-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/dashboard';
              }}
              className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
