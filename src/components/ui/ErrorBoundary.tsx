import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function isAmharic(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('ab_language') === 'am' || document.documentElement.lang === 'am';
  } catch {
    return false;
  }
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
    return {
      hasError: true,
      message: error.message || '',
    };
  }

  render() {
    if (this.state.hasError) {
      const am = isAmharic();
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-red-50 text-red-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-lg font-semibold text-slate-900">
              {am ? 'የአፕሊኬሽን ስህተት' : 'Application Error'}
            </h1>
            <p className="mt-2 break-words text-xs text-slate-600">
              {this.state.message ||
                (am ? 'ያልተጠበቀ ስህተት ተከስቷል።' : 'An unexpected error occurred.')}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700"
            >
              <RotateCcw className="h-4 w-4" />
              {am ? 'ገጹን ዳግም አስጀምር' : 'Reload Application'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
