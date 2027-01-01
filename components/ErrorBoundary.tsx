'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    // Atualiza o state para que a próxima renderização mostre a UI de fallback
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Erro capturado pelo ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="flex min-h-screen max-w-md mx-auto flex-col items-center justify-center bg-zinc-950 p-6 text-center">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-300">
            <AlertTriangle size={28} aria-hidden="true" />
          </div>
          <h1 className="mb-2 text-xl font-bold text-zinc-100">Esta tela não abriu</h1>
          <p className="mb-6 text-sm leading-relaxed text-zinc-400">
            Seus dados não foram apagados. Tente de novo ou volte ao início. Se repetir, envie o detalhe abaixo para o suporte.
          </p>
          <div className="grid w-full gap-2">
            <button type="button" onClick={() => this.setState({ hasError: false, error: null })} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 font-semibold text-zinc-950 active:scale-95">
              <RefreshCcw size={18} aria-hidden="true" /> Tentar de novo
            </button>
            <button type="button" onClick={() => window.location.assign('/')} className="min-h-12 rounded-xl border border-zinc-700 font-semibold text-zinc-200">
              Voltar ao início
            </button>
          </div>
          <details className="mt-4 w-full text-left">
            <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold text-zinc-400">Detalhe técnico</summary>
            <p className="max-h-48 overflow-auto break-words rounded-xl bg-zinc-900 p-3 font-mono text-xs text-zinc-300">
              {this.state.error?.message || 'Erro desconhecido'}
              {/* Sem a pilha, falha como a do Ligeiro não tem como ser localizada. */}
              {this.state.error?.stack && <span className="mt-2 block whitespace-pre-wrap select-all">{this.state.error.stack.split('\n').slice(0, 8).join('\n')}</span>}
            </p>
          </details>
        </div>
      );
    }

    return this.props.children;
  }
}
