import { useEffect, useRef, useState } from 'react';
import { Bell, Check, Loader2, Users, X } from 'lucide-react';
import { formatCurrency } from '../config/appConfig';
import { ROTULO_TIPO_LIGA, type MembroLiga, type TipoLiga } from '../engine';
import { TeamCrestSvg } from './TeamKitAssets';

export interface NotificacaoSolicitacaoLiga extends MembroLiga {
  ligaId: string;
  nomeLiga: string;
  tipoLiga: TipoLiga;
  solicitadoEm?: string | null;
}

interface NotificationsBellProps {
  usuarioId: string;
  solicitacoes: NotificacaoSolicitacaoLiga[];
  onRespondido: (mensagem: string, tipo?: 'ok' | 'erro') => void;
  onIrParaLigas: () => void;
}

function formatarPts(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

export function NotificationsBell({
  usuarioId,
  solicitacoes,
  onRespondido,
  onIrParaLigas,
}: NotificationsBellProps) {
  const [aberto, setAberto] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!aberto) return;
    const onClickFora = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setAberto(false);
      }
    };
    document.addEventListener('mousedown', onClickFora);
    return () => document.removeEventListener('mousedown', onClickFora);
  }, [aberto]);

  const responder = async (sol: NotificacaoSolicitacaoLiga, acao: 'aceitar' | 'recusar') => {
    const key = `${sol.ligaId}:${sol.usuarioId}`;
    setBusyKey(key);
    try {
      const resp = await fetch(
        `/api/ligas/${encodeURIComponent(sol.ligaId)}/solicitacoes/${encodeURIComponent(sol.usuarioId)}/responder`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            criadorUsuarioId: usuarioId,
            acao,
          }),
        }
      );
      const data = (await resp.json().catch(() => ({}))) as { detail?: string };
      if (!resp.ok) {
        onRespondido(data.detail ?? 'Não foi possível responder à solicitação.', 'erro');
        return;
      }
      onRespondido(
        acao === 'aceitar'
          ? `${sol.nomeTime} foi aceito na liga "${sol.nomeLiga}"!`
          : `Solicitação de ${sol.nomeTime} recusada.`,
        'ok'
      );
    } catch {
      onRespondido('Não foi possível processar a resposta no momento.', 'erro');
    } finally {
      setBusyKey(null);
    }
  };

  const total = solicitacoes.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-label={
          total > 0
            ? `Notificações: ${total} ${total === 1 ? 'solicitação pendente' : 'solicitações pendentes'}`
            : 'Notificações de ligas'
        }
        title={
          total > 0
            ? `${total} ${total === 1 ? 'solicitação pendente' : 'solicitações pendentes'} nas suas ligas`
            : 'Notificações'
        }
        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl ring-1 transition-colors ${
          total > 0
            ? 'bg-amber-400/15 text-amber-300 ring-amber-400/40 hover:bg-amber-400/25'
            : 'bg-white/5 text-slate-300 ring-white/10 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Bell className="h-4 w-4" />
        {total > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white shadow ring-2 ring-[#07130E]">
            {total > 9 ? '9+' : total}
          </span>
        )}
      </button>

      {aberto && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-11 z-50 w-[calc(100vw-1.5rem)] sm:w-96 max-w-md rounded-2xl border border-emerald-500/30 bg-[#081611]/98 p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)] backdrop-blur-md space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-300" />
              <h3 className="text-xs sm:text-sm font-black text-white">
                Solicitações nas suas ligas
              </h3>
              {total > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                  {total}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAberto(false)}
              aria-label="Fechar notificações"
              className="rounded-lg bg-white/10 p-1 text-slate-300 hover:bg-white/20 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {total === 0 ? (
            <div className="py-5 text-center space-y-1.5">
              <Users className="h-7 w-7 text-slate-500 mx-auto" />
              <div className="text-xs font-bold text-slate-300">
                Nenhuma solicitação pendente no momento
              </div>
              <p className="text-[11px] text-slate-400">
                Quando alguém pedir para entrar em uma liga pública criada por você, o aviso
                aparecerá aqui.
              </p>
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto space-y-2 pr-0.5">
              {solicitacoes.map((sol) => {
                const key = `${sol.ligaId}:${sol.usuarioId}`;
                const ocupada = busyKey === key;
                return (
                  <div
                    key={key}
                    className="rounded-xl border border-white/10 bg-black/40 p-2.5 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <TeamCrestSvg
                        modelo={sol.escudoModelo}
                        sigla={sol.siglaTime}
                        corPrimaria={sol.uniformeCorPrimaria}
                        corSecundaria={sol.uniformeCorSecundaria}
                        className="h-9 w-9 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-black text-white">
                          {sol.nomeTime}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {sol.nome} • {formatarPts(sol.pontosTotaisTemporada)} pts •{' '}
                          {formatCurrency(sol.patrimonioAtual, true)}
                        </div>
                        <div className="mt-0.5 text-[10px] text-emerald-300 font-bold truncate">
                          Quer entrar em: <span className="text-white">{sol.nomeLiga}</span> (
                          {ROTULO_TIPO_LIGA[sol.tipoLiga] ?? sol.tipoLiga})
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={ocupada}
                        onClick={() => void responder(sol, 'recusar')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-50 px-2.5 py-1 text-[11px] font-black text-rose-200 ring-1 ring-rose-400/35"
                      >
                        <X className="h-3 w-3" />
                        Recusar
                      </button>
                      <button
                        type="button"
                        disabled={ocupada}
                        onClick={() => void responder(sol, 'aceitar')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-50 px-2.5 py-1 text-[11px] font-black text-slate-950"
                      >
                        {ocupada ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Check className="h-3 w-3" />
                        )}
                        Aceitar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => {
                setAberto(false);
                onIrParaLigas();
              }}
              className="w-full rounded-xl bg-white/10 hover:bg-white/15 py-2 text-xs font-extrabold text-slate-200 transition-colors"
            >
              Abrir página de Ligas
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
