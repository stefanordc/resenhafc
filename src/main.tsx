import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import './index.css';
import { App } from './App';

const RELOAD_GUARD_KEY = 'resenha_fc_chunk_reload_ts';

function tentarRecarregarPorChunkDesatualizado(): boolean {
  try {
    const agora = Date.now();
    const ultimo = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    if (agora - ultimo > 15_000) {
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(agora));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignora caso sessionStorage esteja bloqueado
  }
  return false;
}

// Recupera automaticamente quando o navegador tenta carregar um chunk antigo após novo deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  tentarRecarregarPorChunkDesatualizado();
});

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    const msg = error?.message || '';
    if (
      msg.includes('dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('ChunkLoadError')
    ) {
      tentarRecarregarPorChunkDesatualizado();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh varzea-bg flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-3xl border border-emerald-500/30 bg-slate-900/95 p-6 text-center space-y-4 shadow-2xl">
            <h1 className="text-lg font-black text-white">Nova versão disponível</h1>
            <p className="text-sm text-slate-300">
              O portal foi atualizado enquanto você navegava. Clique abaixo para recarregar
              instantaneamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-xl bg-[#16E57D] px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-[#2AF58F]"
            >
              Atualizar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </AppErrorBoundary>
  </StrictMode>
);
