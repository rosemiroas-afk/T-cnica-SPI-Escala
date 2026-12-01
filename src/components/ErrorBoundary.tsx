import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen bg-[#F4F5F7] dark:bg-[#121212] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1E1E1E] rounded-2xl p-6 max-w-md w-full shadow-xl border border-[#E5E7EB] dark:border-[#2E2E2E] text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-[#E1261C]/20 flex items-center justify-center text-[#E1261C] mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1F2937] dark:text-white">
                Ocorreu uma instabilidade na interface
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-neutral-400 mt-1">
                {this.state.error?.message || 'Erro inesperado ao renderizar o componente.'}
              </p>
            </div>
            <button
              onClick={this.handleReset}
              className="w-full py-2.5 bg-[#E1261C] hover:bg-[#B81D15] text-white rounded-xl text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar Aplicação
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
