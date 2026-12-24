import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpNarrowWide,
  Ban,
  CheckCircle2,
  Crown,
  HeartPulse,
  Repeat2,
  Shield,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  calcularSelecaoDaRodada,
  encontrarCraqueDaRodada,
  encontrarMaiorPontuadorTime,
  listarJogadoresEmCampoNaRodada,
  ordenarRankingJogadores,
  verificarAlertasProximaEscalacao,
  type Clube,
  type DadosRodadaRevelada,
  type DirecaoOrdenacao,
  type Escalacao,
  type FormacaoId,
  type JogadorCatalogo,
  type JogadorRodadaRankingItem,
  type Posicao,
  type TecnicoCatalogo,
} from '../engine';
import {
  distribuirDefensoresNosSlots,
  type RegistroIndisponibilidade,
} from '../engine/editorHelpers';
import type { HistoricoRodadaSalvo } from '../state/gameStore';
import type { UsuarioAutenticado } from '../state/authStore';
import { PersonAvatar, PosicaoBadge } from './BrandMark';
import {
  FullKitPreview,
  TeamCrestSvg,
  type FormatoUniformeId,
  type PatrocinadorId,
} from './TeamKitAssets';

interface HomeTabProps {
  usuario: UsuarioAutenticado;
  rodadaAtual: number;
  temporadaEncerrada: boolean;
  confirmadaRodadaAtual: boolean;
  patrimonioAtual: number;
  escalacaoAtual: Escalacao;
  historico: HistoricoRodadaSalvo[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  clubesPorId: Map<number, Clube>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  precosJogadores: Record<number, number>;
  ultimasVariacoesJogadores: Record<number, number>;
  indisponiveisRodadaAtual: Record<number, RegistroIndisponibilidade>;
  onIrParaEscalacao: () => void;
  onVerResultadoRodada: (rodada: number) => void;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
}

const PASSO_ROLAGEM = 20;
const LISTA_FORMACOES: FormacaoId[] = [
  '4-3-3',
  '4-4-2',
  '3-4-3',
  '3-5-2',
  '4-5-1',
  '5-3-2',
  '5-4-1',
];

function formatarPts(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length <= 2) return nome;
  return `${partes[0]} ${partes[partes.length - 1]}`;
}

function classeCorPontos(pts: number, jogou: boolean): string {
  if (!jogou) return 'bg-slate-800/90 text-slate-400 ring-white/10';
  if (pts > 0) return 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40';
  if (pts < 0) return 'bg-rose-500/20 text-rose-300 ring-rose-400/40';
  return 'bg-white/10 text-slate-200 ring-white/15';
}

function SoccerBallBadgeIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
      <polygon points="12,6.8 16.2,9.8 14.6,14.8 9.4,14.8 7.8,9.8" fill="#0F172A" />
      <path
        d="M12 1.8V6.8M21.4 8.8L16.2 9.8M18 20.2L14.6 14.8M6 20.2L9.4 14.8M2.6 8.8L7.8 9.8"
        stroke="#0F172A"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CleatAssistIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M3.5 14.5V8.5C3.5 7.9 4.1 7.6 4.6 7.9L7.6 9.8C8.6 10.4 9.7 10.7 10.9 10.7H12.2L15.4 12.1C18.2 12.4 20.5 13.5 20.5 15.2V16.4C20.5 17 20 17.5 19.4 17.5H4.6C4 17.5 3.5 17 3.5 16.4V14.5Z"
        fill="#38BDF8"
        stroke="#082F49"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M11 11.2L13 13.4M13.5 12L15.2 13.9" stroke="#E0F2FE" strokeWidth="1.2" strokeLinecap="round" />
      <path
        d="M5.5 17.5V19.6M9 17.5V19.6M13.5 17.5V19.6M17.5 17.5V19.6"
        stroke="#BAE6FD"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CaptainArmbandIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 22" className={className} aria-hidden="true">
      <rect
        x="1.5"
        y="2.5"
        width="25"
        height="17"
        rx="4"
        fill="#FACC15"
        stroke="#0F172A"
        strokeWidth="1.6"
      />
      <rect x="1.5" y="2.5" width="25" height="3.2" rx="1.5" fill="#16A34A" />
      <rect x="1.5" y="16.3" width="25" height="3.2" rx="1.5" fill="#16A34A" />
      <text
        x="14"
        y="14.4"
        textAnchor="middle"
        fill="#0F172A"
        fontSize="10.5"
        fontWeight="900"
        fontFamily="system-ui, sans-serif"
      >
        C
      </text>
    </svg>
  );
}

function EventosGolAssistencia({
  gols,
  assistencias,
}: {
  gols: number;
  assistencias: number;
}) {
  if (gols <= 0 && assistencias <= 0) return null;
  const bolasVisiveis = Math.min(gols, 4);
  const chuteirasVisiveis = Math.min(assistencias, 4);

  return (
    <div className="inline-flex items-center gap-0.5 shrink-0">
      {gols > 0 && (
        <span
          title={gols === 1 ? '1 gol' : `${gols} gols`}
          className="inline-flex items-center gap-0.5"
        >
          {Array.from({ length: bolasVisiveis }, (_, i) => (
            <SoccerBallBadgeIcon key={`g-${i}`} className="h-3.5 w-3.5 drop-shadow-sm" />
          ))}
          {gols > 4 && (
            <span className="text-[9px] font-black text-white">+{gols - 4}</span>
          )}
        </span>
      )}
      {assistencias > 0 && (
        <span
          title={assistencias === 1 ? '1 assistência' : `${assistencias} assistências`}
          className="inline-flex items-center gap-0.5"
        >
          {Array.from({ length: chuteirasVisiveis }, (_, i) => (
            <CleatAssistIcon key={`a-${i}`} className="h-3.5 w-3.5 drop-shadow-sm" />
          ))}
          {assistencias > 4 && (
            <span className="text-[9px] font-black text-sky-300">+{assistencias - 4}</span>
          )}
        </span>
      )}
    </div>
  );
}

interface HoverAlvo {
  tipo: 'jogador' | 'tecnico';
  id: number;
  rect: { top: number; bottom: number; left: number; width: number };
}

interface ListaRankingRodadaProps {
  rodada: number;
  titulo: string;
  modo: 'pontuacao' | 'valorizacao';
  itensOrdenados: JogadorRodadaRankingItem[];
  direcao: DirecaoOrdenacao;
  onAlternarDirecao: () => void;
  idsUsuarioSet: Set<number>;
  clubesPorId: Map<number, Clube>;
  onAbrirFichaJogador: (idJogador: number) => void;
  onHoverJogador: (idJogador: number, el: HTMLElement) => void;
  onSairHover: () => void;
}

function ListaRankingRodada({
  rodada,
  titulo,
  modo,
  itensOrdenados,
  direcao,
  onAlternarDirecao,
  idsUsuarioSet,
  clubesPorId,
  onAbrirFichaJogador,
  onHoverJogador,
  onSairHover,
}: ListaRankingRodadaProps) {
  const [limite, setLimite] = useState(PASSO_ROLAGEM);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sentinelaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLimite(PASSO_ROLAGEM);
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [direcao, rodada]);

  useEffect(() => {
    const rootEl = containerRef.current;
    const alvoEl = sentinelaRef.current;
    if (!rootEl || !alvoEl || limite >= itensOrdenados.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLimite((prev) => Math.min(itensOrdenados.length, prev + PASSO_ROLAGEM));
        }
      },
      { root: rootEl, rootMargin: '120px' }
    );

    observer.observe(alvoEl);
    return () => observer.disconnect();
  }, [limite, itensOrdenados.length]);

  const visiveis = itensOrdenados.slice(0, limite);
  const temMais = limite < itensOrdenados.length;

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 sm:p-4 flex flex-col gap-3">
      {/* Cabeçalho + alternador Maior/Menor */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            {modo === 'pontuacao' ? (
              <Trophy className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <TrendingUp className="h-4 w-4 text-amber-300 shrink-0" />
            )}
            <span className="truncate">{titulo}</span>
          </h3>
          <p className="text-[11px] text-slate-400 tabular-nums">
            Rodada {rodada} • {itensOrdenados.length} jogadores em campo
          </p>
        </div>

        <button
          type="button"
          onClick={onAlternarDirecao}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 text-xs font-extrabold text-emerald-200 transition-colors"
        >
          {direcao === 'desc' ? (
            <>
              <ArrowDownWideNarrow className="h-3.5 w-3.5" />
              Maior → Menor
            </>
          ) : (
            <>
              <ArrowUpNarrowWide className="h-3.5 w-3.5" />
              Menor → Maior
            </>
          )}
        </button>
      </div>

      {/* Lista rolável de 20 em 20 */}
      <div
        ref={containerRef}
        onScroll={onSairHover}
        className="h-[540px] overflow-y-auto pr-1 space-y-1.5"
      >
        {visiveis.map((item, idx) => {
          const clube = clubesPorId.get(item.idClube);
          const noSeuTime = idsUsuarioSet.has(item.id);

          return (
            <button
              key={`${modo}-${item.id}`}
              type="button"
              onClick={() => onAbrirFichaJogador(item.id)}
              onMouseEnter={(e) => onHoverJogador(item.id, e.currentTarget)}
              onMouseLeave={onSairHover}
              className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                noSeuTime
                  ? 'border-emerald-400/40 bg-emerald-950/35 hover:bg-emerald-950/50'
                  : 'border-white/8 bg-black/30 hover:bg-white/8'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 shrink-0 text-center text-[11px] font-black text-slate-400 tabular-nums">
                  #{idx + 1}
                </span>
                <PersonAvatar nome={item.nome} urlFoto={item.urlFoto} clube={clube} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <PosicaoBadge pos={item.posicaoDetalhada} />
                    <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                      {item.nome}
                    </span>
                    {noSeuTime && (
                      <span className="shrink-0 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-200">
                        Seu time
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-400">
                    <span className="font-bold text-white">{clube?.nome}</span>
                    {modo === 'pontuacao' ? (
                      <span> • {item.minutosJogados} min</span>
                    ) : (
                      <span> • {formatCurrency(item.precoAtual, true)}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="shrink-0 text-right tabular-nums">
                {modo === 'pontuacao' ? (
                  <span
                    className={`inline-flex min-w-[60px] items-center justify-center rounded-lg px-2 py-1 text-xs font-black ring-1 ${classeCorPontos(
                      item.pontos,
                      true
                    )}`}
                  >
                    {item.pontos > 0 ? `+${formatarPts(item.pontos)}` : formatarPts(item.pontos)}
                  </span>
                ) : (
                  <span
                    className={`inline-flex min-w-[68px] items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-xs font-black ring-1 ${
                      item.variacao > 0
                        ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40'
                        : item.variacao < 0
                          ? 'bg-rose-500/20 text-rose-300 ring-rose-400/40'
                          : 'bg-white/10 text-slate-300 ring-white/15'
                    }`}
                  >
                    {item.variacao > 0 ? '▲ +' : item.variacao < 0 ? '▼ ' : ''}
                    {formatarPts(item.variacao)}
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {/* Sentinela para carregar +20 automaticamente ao rolar */}
        {temMais && (
          <div ref={sentinelaRef} className="pt-1 pb-2 text-center">
            <button
              type="button"
              onClick={() =>
                setLimite((prev) => Math.min(itensOrdenados.length, prev + PASSO_ROLAGEM))
              }
              className="rounded-xl bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-extrabold text-emerald-300 transition-colors"
            >
              Carregar mais {Math.min(PASSO_ROLAGEM, itensOrdenados.length - limite)} (mostrando{' '}
              {visiveis.length} de {itensOrdenados.length})
            </button>
          </div>
        )}

        {!temMais && itensOrdenados.length > 0 && (
          <div className="py-2 text-center text-[11px] font-semibold text-slate-500 tabular-nums">
            Exibindo todos os {itensOrdenados.length} jogadores em campo
          </div>
        )}
      </div>
    </div>
  );
}

export function HomeTab({
  usuario,
  rodadaAtual,
  temporadaEncerrada,
  confirmadaRodadaAtual,
  patrimonioAtual,
  escalacaoAtual,
  historico,
  rodadasReveladas,
  clubesPorId,
  jogadoresPorId,
  tecnicosPorId,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  precosJogadores,
  ultimasVariacoesJogadores,
  indisponiveisRodadaAtual,
  onIrParaEscalacao,
  onVerResultadoRodada,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
}: HomeTabProps) {
  const rodadaAtualAtiva = Math.min(rodadaAtual, APP_CONFIG.season.totalRounds);
  const ultimaRodadaHist =
    historico.length > 0 ? historico[historico.length - 1] : undefined;
  const dadosUltimaRodada = ultimaRodadaHist
    ? rodadasReveladas[ultimaRodadaHist.rodada]
    : undefined;

  // Formação padrão da Seleção da Rodada segue automaticamente a formação do usuário
  const formacaoPadraoUsuario: FormacaoId =
    ultimaRodadaHist?.escalacao.formacao ?? escalacaoAtual.formacao;
  const [formacaoSelecao, setFormacaoSelecao] = useState<FormacaoId>(formacaoPadraoUsuario);

  useEffect(() => {
    setFormacaoSelecao(formacaoPadraoUsuario);
  }, [formacaoPadraoUsuario, ultimaRodadaHist?.rodada]);

  // Ordenações das duas listas inferiores
  const [ordemPontos, setOrdemPontos] = useState<DirecaoOrdenacao>('desc');
  const [ordemValorizacao, setOrdemValorizacao] = useState<DirecaoOrdenacao>('desc');

  // Card flutuante de detalhamento da pontuação ao parar o mouse
  const [hoverAlvo, setHoverAlvo] = useState<HoverAlvo | null>(null);

  const abrirHover = (tipo: 'jogador' | 'tecnico', id: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setHoverAlvo({
      tipo,
      id,
      rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width },
    });
  };

  const fecharHover = () => setHoverAlvo(null);

  useEffect(() => {
    if (!hoverAlvo) return;
    const onScroll = () => setHoverAlvo(null);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [hoverAlvo]);

  // Métricas do card de topo
  const pontuacaoTotal = useMemo(
    () => historico.reduce((acc, h) => acc + h.pontosTotal, 0),
    [historico]
  );
  const mediaGeral = historico.length > 0 ? pontuacaoTotal / historico.length : 0;

  // Alertas de indisponibilidade na última escalação salva para a próxima rodada
  const alertasProximaRodada = useMemo(() => {
    if (temporadaEncerrada) return [];
    return verificarAlertasProximaEscalacao({
      escalacaoAtual,
      jogadoresPorId,
      tecnicosPorId,
      clubesAtuaisJogadores,
      clubesAtuaisTecnicos,
      indisponiveisRodadaAtual,
      rodadaAtual: rodadaAtualAtiva,
    });
  }, [
    temporadaEncerrada,
    escalacaoAtual,
    jogadoresPorId,
    tecnicosPorId,
    clubesAtuaisJogadores,
    clubesAtuaisTecnicos,
    indisponiveisRodadaAtual,
    rodadaAtualAtiva,
  ]);

  const alertasPorId = useMemo(
    () => new Map(alertasProximaRodada.map((a) => [a.id, a])),
    [alertasProximaRodada]
  );

  // Titulares da última escalação salva agrupados por posição para o campinho atual
  const { titularesSalvosPorPos, totalTitularesSalvos } = useMemo(() => {
    const porPos: Record<Posicao, number[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
    let total = 0;
    for (const id of escalacaoAtual.titulares) {
      const jog = jogadoresPorId.get(id);
      if (!jog) continue;
      porPos[jog.posicao].push(id);
      total += 1;
    }
    return { titularesSalvosPorPos: porPos, totalTitularesSalvos: total };
  }, [escalacaoAtual.titulares, jogadoresPorId]);

  const formacaoAtualCfg = FORMACOES[escalacaoAtual.formacao];
  const reservasSalvasLista = useMemo(() => {
    return (['GOL', 'DEF', 'MEI', 'ATA'] as Posicao[])
      .map((pos) => {
        const idRes = escalacaoAtual.reservas[pos];
        if (idRes === undefined) return null;
        const jog = jogadoresPorId.get(idRes);
        return jog ? { pos, jog } : null;
      })
      .filter((x): x is { pos: Posicao; jog: JogadorCatalogo } => x !== null);
  }, [escalacaoAtual.reservas, jogadoresPorId]);

  const tecnicoSalvo =
    escalacaoAtual.idTecnico !== null ? tecnicosPorId.get(escalacaoAtual.idTecnico) : undefined;

  // Seleção da Rodada dinâmica pela formação selecionada
  const selecaoRodada = useMemo(
    () =>
      calcularSelecaoDaRodada(
        dadosUltimaRodada,
        formacaoSelecao,
        jogadoresPorId,
        tecnicosPorId
      ),
    [dadosUltimaRodada, formacaoSelecao, jogadoresPorId, tecnicosPorId]
  );

  // Mapa de substituições e jogadores efetivamente pontuando pelo usuário na última rodada
  const { subsPorAusente, titularesUsuarioPorPos, idsEfetivosUsuarioSet, pontosOverrideUsuario } =
    useMemo(() => {
      const subsMap = new Map<
        number,
        { idReservaEntrou: number; pontosReserva: number }
      >();
      const porPos: Record<Posicao, number[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
      const efetivos = new Set<number>();
      const overridePts = new Map<number, number>();

      if (ultimaRodadaHist) {
        for (const s of ultimaRodadaHist.substituicoes) {
          subsMap.set(s.idTitularAusente, {
            idReservaEntrou: s.idReservaEntrou,
            pontosReserva: s.pontosReserva,
          });
        }
        for (const idTit of ultimaRodadaHist.escalacao.titulares) {
          const jog = jogadoresPorId.get(idTit);
          if (!jog) continue;
          porPos[jog.posicao].push(idTit);
          const sub = subsMap.get(idTit);
          const idEfetivo = sub ? sub.idReservaEntrou : idTit;
          efetivos.add(idEfetivo);
          if (sub) {
            overridePts.set(idEfetivo, sub.pontosReserva);
          }
        }
      }

      return {
        subsPorAusente: subsMap,
        titularesUsuarioPorPos: porPos,
        idsEfetivosUsuarioSet: efetivos,
        pontosOverrideUsuario: overridePts,
      };
    }, [ultimaRodadaHist, jogadoresPorId]);

  const craqueDaRodadaId = useMemo(
    () => encontrarCraqueDaRodada(dadosUltimaRodada, jogadoresPorId),
    [dadosUltimaRodada, jogadoresPorId]
  );

  const maiorPontuadorUsuarioId = useMemo(
    () =>
      encontrarMaiorPontuadorTime(
        idsEfetivosUsuarioSet,
        dadosUltimaRodada,
        pontosOverrideUsuario
      ),
    [idsEfetivosUsuarioSet, dadosUltimaRodada, pontosOverrideUsuario]
  );

  // Quantos nomes do usuário (jogadores + técnico) estão na Seleção da Rodada
  const totalNaSelecao = useMemo(() => {
    if (!ultimaRodadaHist) return 0;
    let qtd = 0;
    for (const id of idsEfetivosUsuarioSet) {
      if (selecaoRodada.idsTitularesSet.has(id)) qtd += 1;
    }
    if (
      selecaoRodada.tecnico &&
      ultimaRodadaHist.escalacao.idTecnico === selecaoRodada.tecnico.id
    ) {
      qtd += 1;
    }
    return qtd;
  }, [ultimaRodadaHist, idsEfetivosUsuarioSet, selecaoRodada]);

  // Lista completa de jogadores que entraram em campo na última rodada
  const jogadoresEmCampo = useMemo(
    () =>
      listarJogadoresEmCampoNaRodada(
        dadosUltimaRodada,
        jogadoresPorId,
        precosJogadores,
        ultimasVariacoesJogadores
      ),
    [dadosUltimaRodada, jogadoresPorId, precosJogadores, ultimasVariacoesJogadores]
  );

  const rankingPontuacao = useMemo(
    () => ordenarRankingJogadores(jogadoresEmCampo, 'pontuacao', ordemPontos),
    [jogadoresEmCampo, ordemPontos]
  );

  const rankingValorizacao = useMemo(
    () => ordenarRankingJogadores(jogadoresEmCampo, 'valorizacao', ordemValorizacao),
    [jogadoresEmCampo, ordemValorizacao]
  );

  const linhasCampo: Posicao[] = ['ATA', 'MEI', 'DEF', 'GOL'];
  const formacaoUsuarioCfg = ultimaRodadaHist
    ? FORMACOES[ultimaRodadaHist.escalacao.formacao]
    : FORMACOES[escalacaoAtual.formacao];
  const formacaoSelecaoCfg = FORMACOES[formacaoSelecao];

  const ultimaVar = ultimaRodadaHist?.variacaoPatrimonio ?? null;
  const rotuloUltimaVar =
    ultimaVar === null
      ? 'Última valorização'
      : ultimaVar > 0
        ? 'Última valorização'
        : ultimaVar < 0
          ? 'Última desvalorização'
          : 'Última variação';

  const tecnicoUltimaRodada =
    ultimaRodadaHist && ultimaRodadaHist.escalacao.idTecnico !== null
      ? tecnicosPorId.get(ultimaRodadaHist.escalacao.idTecnico)
      : undefined;
  const pontTecUltimaRodada =
    tecnicoUltimaRodada && dadosUltimaRodada
      ? dadosUltimaRodada.pontuacoesTecnicos[tecnicoUltimaRodada.id]
      : undefined;
  const tecnicoUsuarioNaSelecao = Boolean(
    tecnicoUltimaRodada && selecaoRodada.tecnico?.id === tecnicoUltimaRodada.id
  );

  const nomeTime = usuario.nomeTime || APP_CONFIG.name;
  const siglaTime = usuario.siglaTime || APP_CONFIG.logo.initials;
  const uniformeFormato = (usuario.uniformeFormato || 'listrada_vertical') as FormatoUniformeId;
  const escudoModelo = usuario.escudoModelo ?? 1;
  const corPrimaria = usuario.uniformeCorPrimaria || usuario.escudoCorPrimaria || '#16803C';
  const corSecundaria = usuario.uniformeCorSecundaria || usuario.escudoCorSecundaria || '#EAB308';
  const corGola = usuario.uniformeCorGola || corSecundaria;
  const corCalcao = usuario.uniformeCorCalcao || corPrimaria;
  const patrocinadorId = (usuario.patrocinadorId || 'nenhum') as PatrocinadorId;

  return (
    <div className="space-y-5">
      {/* ================= 1. CARD PRINCIPAL: ÚLTIMA PONTUAÇÃO, VALORIZAÇÃO E TOTAL ================= */}
      <section className="rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950/90 via-slate-900/95 to-slate-950/95 p-4 sm:p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            {/* Uniforme + Escudo do time do usuário */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 rounded-2xl border border-white/10 bg-black/35 px-2.5 py-2 shadow-inner">
              <FullKitPreview
                formato={uniformeFormato}
                escudoModelo={escudoModelo}
                sigla={siglaTime}
                corPrimaria={corPrimaria}
                corSecundaria={corSecundaria}
                corGola={corGola}
                corCalcao={corCalcao}
                patrocinadorId={patrocinadorId}
                className="h-[68px] w-[52px] sm:h-[78px] sm:w-[60px] drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]"
              />
              <TeamCrestSvg
                modelo={escudoModelo}
                sigla={siglaTime}
                corPrimaria={corPrimaria}
                corSecundaria={corSecundaria}
                className="h-12 w-11 sm:h-14 sm:w-[52px] drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl sm:text-2xl font-black text-white">{nomeTime}</h1>
                <span className="rounded-lg bg-amber-400/15 px-2 py-0.5 text-[11px] font-black text-amber-300 ring-1 ring-amber-400/35">
                  {siglaTime}
                </span>
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-emerald-200/80">
                {temporadaEncerrada
                  ? 'Temporada 2026 encerrada'
                  : `Rodada ${rodadaAtualAtiva} em aberto • Técnico: ${usuario.nome}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onIrParaEscalacao}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-sm transition-colors"
          >
            <Shield className="h-4 w-4" />
            {temporadaEncerrada ? 'Ver escalação' : 'Ir para Escalação'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
          {/* Última pontuação */}
          <div className="rounded-2xl border border-white/10 bg-black/35 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Última pontuação
              </div>
              <div className="mt-1 text-2xl sm:text-3xl font-black text-white">
                {ultimaRodadaHist ? `${formatarPts(ultimaRodadaHist.pontosTotal)} pts` : '—'}
              </div>
              <div className="mt-1 text-xs text-emerald-300/85 font-semibold">
                {ultimaRodadaHist
                  ? `Rodada ${ultimaRodadaHist.rodada}`
                  : 'Nenhuma rodada concluída ainda'}
              </div>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25">
              <Trophy className="h-5 w-5" />
            </div>
          </div>

          {/* Última valorização / desvalorização */}
          <div className="rounded-2xl border border-white/10 bg-black/35 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {rotuloUltimaVar}
              </div>
              <div
                className={`mt-1 text-2xl sm:text-3xl font-black ${
                  ultimaVar === null
                    ? 'text-white'
                    : ultimaVar > 0
                      ? 'text-emerald-300'
                      : ultimaVar < 0
                        ? 'text-rose-300'
                        : 'text-slate-200'
                }`}
              >
                {ultimaVar === null
                  ? '—'
                  : `${ultimaVar > 0 ? '+' : ultimaVar < 0 ? '-' : ''}${formatCurrency(
                      Math.abs(ultimaVar),
                      true
                    )}`}
              </div>
              <div className="mt-1 text-xs text-slate-300 font-semibold">
                Patrimônio atual: <strong className="text-amber-300">{formatCurrency(patrimonioAtual, true)}</strong>
              </div>
            </div>
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${
                ultimaVar !== null && ultimaVar < 0
                  ? 'bg-rose-500/15 text-rose-300 ring-rose-400/25'
                  : 'bg-amber-500/15 text-amber-300 ring-amber-400/25'
              }`}
            >
              {ultimaVar !== null && ultimaVar < 0 ? (
                <TrendingDown className="h-5 w-5" />
              ) : (
                <TrendingUp className="h-5 w-5" />
              )}
            </div>
          </div>

          {/* Pontuação total */}
          <div className="rounded-2xl border border-white/10 bg-black/35 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pontuação total
              </div>
              <div className="mt-1 text-2xl sm:text-3xl font-black text-amber-300">
                {historico.length > 0 ? `${formatarPts(pontuacaoTotal)} pts` : '0,00 pts'}
              </div>
              <div className="mt-1 text-xs text-slate-300 font-semibold">
                {historico.length > 0
                  ? `${historico.length} ${historico.length === 1 ? 'rodada' : 'rodadas'} • Média ${formatarPts(mediaGeral)}`
                  : 'Dispute a Rodada 1 para somar pontos'}
              </div>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25">
              <Sparkles className="h-5 w-5" />
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. ÚLTIMA ESCALAÇÃO SALVA (CAMPINHO) + ATUALIZAÇÕES PRÓXIMA RODADA ================= */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4 xl:gap-5 items-stretch">
        {/* Esquerda: Campinho da última escalação salva */}
        <div className="flex flex-col gap-3">
          <div className="rounded-2xl border border-emerald-400/25 bg-slate-900/90 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/85">
                Última escalação salva
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <span className="text-base sm:text-lg font-black text-white">
                  {temporadaEncerrada
                    ? 'Temporada encerrada'
                    : `Rodada ${rodadaAtualAtiva} • ${escalacaoAtual.formacao}`}
                </span>
                <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-200 tabular-nums">
                  {totalTitularesSalvos}/11 titulares
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onIrParaEscalacao}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-3.5 py-2 text-xs font-black text-slate-950 transition-colors"
            >
              Editar escalação
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="relative flex-1 flex flex-col justify-between min-h-[470px] overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-emerald-400/35 varzea-pitch p-2.5 sm:p-4 shadow-2xl">
            <svg
              viewBox="0 0 400 560"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
              aria-hidden="true"
            >
              <rect x="12" y="12" width="376" height="536" fill="none" stroke="#FFFFFF" strokeWidth="2.5" rx="6" />
              <line x1="12" y1="280" x2="388" y2="280" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="200" cy="280" r="52" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="200" cy="280" r="3" fill="#FFFFFF" />
              <rect x="108" y="12" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              <rect x="150" y="12" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              <rect x="108" y="474" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              <rect x="150" y="520" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
            </svg>

            <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-extrabold text-amber-300 ring-1 ring-amber-400/35">
                Rodada {rodadaAtualAtiva} • {escalacaoAtual.formacao}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${
                  alertasProximaRodada.length > 0
                    ? 'bg-rose-500/25 text-rose-200 ring-rose-400/45'
                    : confirmadaRodadaAtual
                      ? 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/40'
                      : 'bg-black/45 text-slate-200 ring-white/15'
                }`}
              >
                {alertasProximaRodada.length > 0
                  ? `${alertasProximaRodada.length} indisponível(is)`
                  : confirmadaRodadaAtual
                    ? 'Escalação confirmada'
                    : 'Salva em montagem'}
              </span>
            </div>

            <div className="relative z-10 flex-1 flex flex-col justify-between gap-3 py-2">
              {linhasCampo.map((pos) => {
                const totalVagas = formacaoAtualCfg.vagas[pos];
                const escalados = titularesSalvosPorPos[pos];
                const slotsLinha: Array<number | undefined> =
                  pos === 'DEF'
                    ? distribuirDefensoresNosSlots(escalados, totalVagas, jogadoresPorId)
                    : Array.from({ length: totalVagas }, (_, i) => escalados[i]);
                const linhaDensa = totalVagas >= 5;
                const temLaterais = pos === 'DEF' && totalVagas >= 4;

                return (
                  <div
                    key={`atual-${pos}`}
                    className={`flex items-stretch justify-center ${
                      linhaDensa ? 'gap-1 sm:gap-1.5' : 'gap-1.5 sm:gap-2'
                    }`}
                  >
                    {slotsLinha.map((idJog, idx) => {
                      const jog = idJog !== undefined ? jogadoresPorId.get(idJog) : undefined;
                      const ehVagaLateral = temLaterais && (idx === 0 || idx === totalVagas - 1);
                      const larguraVaga = linhaDensa
                        ? 'flex-1 min-w-0 max-w-[114px]'
                        : totalVagas === 4
                          ? 'flex-1 min-w-0 max-w-[126px]'
                          : 'w-[clamp(92px,28vw,132px)]';

                      if (!jog) {
                        return (
                          <button
                            key={`atual-${pos}-vazio-${idx}`}
                            type="button"
                            onClick={onIrParaEscalacao}
                            className={`flex ${larguraVaga} h-[92px] flex-col items-center justify-center rounded-xl sm:rounded-2xl border border-dashed border-white/30 bg-black/35 px-2 text-center hover:border-amber-300 transition-colors`}
                          >
                            <PosicaoBadge pos={ehVagaLateral ? 'LAT' : pos} />
                            <span className="mt-1 text-[10px] font-semibold text-slate-300">
                              Escalar
                            </span>
                          </button>
                        );
                      }

                      const clube = clubesPorId.get(
                        clubesAtuaisJogadores[jog.id] ?? jog.idClubeInicial
                      );
                      const alerta = alertasPorId.get(jog.id);

                      return (
                        <button
                          key={`atual-${pos}-${jog.id}-${idx}`}
                          type="button"
                          onClick={() => onAbrirFichaJogador(jog.id)}
                          className={`relative flex ${larguraVaga} h-[92px] flex-col items-center justify-center rounded-xl sm:rounded-2xl border p-1.5 sm:p-2 text-center shadow-lg backdrop-blur-xs transition-transform hover:scale-[1.03] ${
                            alerta
                              ? 'border-rose-400 bg-rose-950/60 ring-2 ring-rose-400/55'
                              : 'border-white/15 bg-[#071511]/88 hover:border-emerald-400/55'
                          }`}
                        >
                          {alerta && (
                            <span
                              className={`absolute -top-2 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase shadow ${
                                alerta.motivo === 'suspenso'
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-rose-500 text-white'
                              }`}
                            >
                              {alerta.motivo === 'suspenso' ? 'Suspenso' : 'Lesionado'}
                            </span>
                          )}

                          <PersonAvatar
                            nome={jog.nome}
                            urlFoto={jog.urlFoto}
                            clube={clube}
                            size={linhaDensa ? 'xs' : 'sm'}
                          />
                          <div className="mt-1 w-full truncate text-[10px] sm:text-[11px] font-extrabold text-white">
                            {nomeCurto(jog.nome)}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-1 max-w-full">
                            <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                            <span className="hidden sm:inline truncate text-[9px] font-medium text-slate-300">
                              {clube?.sigla ?? clube?.nome}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Técnico da escalação atual */}
          <div className="min-h-[68px] flex items-center rounded-2xl border border-purple-400/30 bg-purple-950/25 px-3 py-2.5">
            {tecnicoSalvo ? (
              <button
                type="button"
                onClick={() => onAbrirFichaTecnico(tecnicoSalvo.id)}
                className="w-full flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PersonAvatar
                    nome={tecnicoSalvo.nome}
                    urlFoto={tecnicoSalvo.urlFoto}
                    clube={clubesPorId.get(
                      clubesAtuaisTecnicos[tecnicoSalvo.id] ?? tecnicoSalvo.idClubeInicial
                    )}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PosicaoBadge pos="TEC" />
                      <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                        {tecnicoSalvo.nome}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {clubesPorId.get(
                        clubesAtuaisTecnicos[tecnicoSalvo.id] ?? tecnicoSalvo.idClubeInicial
                      )?.nome}{' '}
                      • Técnico salvo para a Rodada {rodadaAtualAtiva}
                    </div>
                  </div>
                </div>
                {alertasPorId.has(tecnicoSalvo.id) && (
                  <span className="shrink-0 rounded-lg bg-rose-500/25 px-2 py-1 text-[10px] font-black uppercase text-rose-200 ring-1 ring-rose-400/40">
                    Fora na rodada
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onIrParaEscalacao}
                className="w-full flex items-center justify-between text-xs text-slate-300 hover:text-white"
              >
                <span className="flex items-center gap-2">
                  <PosicaoBadge pos="TEC" />
                  <span>Nenhum técnico escalado para a Rodada {rodadaAtualAtiva}</span>
                </span>
                <span className="font-extrabold text-emerald-300">Escolher →</span>
              </button>
            )}
          </div>
        </div>

        {/* Direita: Atualizações para a próxima rodada + Banco salvo */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <AlertTriangle
                  className={`h-5 w-5 ${
                    alertasProximaRodada.length > 0 ? 'text-amber-300' : 'text-emerald-400'
                  }`}
                />
                Atualizações para a Rodada {rodadaAtualAtiva}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Acompanhe aqui se algum atleta da sua escalação salva ficou suspenso, lesionado ou
                indisponível para a próxima rodada.
              </p>
            </div>

            {!temporadaEncerrada && alertasProximaRodada.length > 0 ? (
              <div className="rounded-2xl border border-rose-500/45 bg-rose-950/35 p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-black text-rose-200">
                    {alertasProximaRodada.length === 1
                      ? '1 atleta da sua escalação não joga na próxima rodada'
                      : `${alertasProximaRodada.length} atletas da sua escalação não jogam na próxima rodada`}
                  </div>
                  <button
                    type="button"
                    onClick={onIrParaEscalacao}
                    className="rounded-xl bg-rose-500 hover:bg-rose-400 px-3 py-1.5 text-xs font-black text-white transition-colors"
                  >
                    Substituir agora
                  </button>
                </div>

                <div className="space-y-2">
                  {alertasProximaRodada.map((alerta) => {
                    const clube = clubesPorId.get(alerta.idClube);
                    return (
                      <div
                        key={`${alerta.papel}-${alerta.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-rose-400/25 bg-black/40 p-2.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PersonAvatar
                            nome={alerta.nome}
                            urlFoto={alerta.urlFoto}
                            clube={clube}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <PosicaoBadge pos={alerta.posicao} />
                              <span className="truncate text-xs font-extrabold text-white">
                                {alerta.nome}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300 truncate">
                              <strong className="text-white">{clube?.nome}</strong> •{' '}
                              {alerta.papel === 'titular'
                                ? 'Titular'
                                : alerta.papel === 'reserva'
                                  ? 'Reserva'
                                  : 'Técnico'}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black uppercase ${
                            alerta.motivo === 'suspenso'
                              ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                              : 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/40'
                          }`}
                        >
                          {alerta.motivo === 'suspenso' ? (
                            <>
                              <Ban className="h-3 w-3" />
                              Suspenso
                            </>
                          ) : alerta.motivo === 'lesionado' ? (
                            <>
                              <HeartPulse className="h-3 w-3" />
                              Lesionado
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="h-3 w-3" />
                              Fora
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : !temporadaEncerrada && (totalTitularesSalvos > 0 || Boolean(tecnicoSalvo)) ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-950/35 p-4 text-xs sm:text-sm font-semibold text-emerald-200">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black text-white">Nenhuma baixa confirmada</div>
                  <p className="mt-0.5 text-xs text-emerald-200/85 font-normal">
                    Todos os atletas da sua escalação salva estão disponíveis para entrar em campo
                    na Rodada {rodadaAtualAtiva}.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/15 bg-black/25 p-5 text-center space-y-2.5">
                <p className="text-xs sm:text-sm text-slate-300">
                  {temporadaEncerrada
                    ? 'A temporada 2026 foi concluída.'
                    : `Você ainda não escalou seu time para a Rodada ${rodadaAtualAtiva}.`}
                </p>
                {!temporadaEncerrada && (
                  <button
                    type="button"
                    onClick={onIrParaEscalacao}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-4 py-2 text-xs font-black text-slate-950 transition-colors"
                  >
                    Montar minha escalação
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Banco de reservas salvo */}
            <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                  Banco de reservas salvo
                </span>
                <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                  {reservasSalvasLista.length}/4
                </span>
              </div>

              {reservasSalvasLista.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {reservasSalvasLista.map(({ pos, jog }) => {
                    const clube = clubesPorId.get(
                      clubesAtuaisJogadores[jog.id] ?? jog.idClubeInicial
                    );
                    const alerta = alertasPorId.get(jog.id);
                    return (
                      <button
                        key={`res-salvo-${pos}`}
                        type="button"
                        onClick={() => onAbrirFichaJogador(jog.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          alerta
                            ? 'border-rose-400/50 bg-rose-950/35'
                            : 'border-white/8 bg-white/[0.03] hover:bg-white/8'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PersonAvatar
                            nome={jog.nome}
                            urlFoto={jog.urlFoto}
                            clube={clube}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                              <span className="truncate text-xs font-extrabold text-white">
                                {nomeCurto(jog.nome)}
                              </span>
                            </div>
                            <div className="truncate text-[10px] text-slate-400">{clube?.nome}</div>
                          </div>
                        </div>
                        {alerta && (
                          <span className="shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-rose-200">
                            {alerta.motivo === 'suspenso' ? 'Susp.' : 'Les.'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Nenhum reserva selecionado no momento.</p>
              )}
            </div>
          </div>

          {!temporadaEncerrada && totalTitularesSalvos < 11 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <span>
                Faltam <strong>{11 - totalTitularesSalvos}</strong> titular(es) para completar sua
                escalação da Rodada {rodadaAtualAtiva}.
              </span>
              <button
                type="button"
                onClick={onIrParaEscalacao}
                className="shrink-0 font-black text-amber-300 hover:underline"
              >
                Completar →
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ================= 3. DOIS CAMPINHOS DO MESMO TAMANHO: SUA ESCALAÇÃO × SELEÇÃO DA RODADA ================= */}
      {!ultimaRodadaHist ? (
        <section className="rounded-3xl border border-dashed border-emerald-500/30 bg-slate-900/75 p-8 text-center space-y-3">
          <Trophy className="h-10 w-10 text-amber-300 mx-auto" />
          <h2 className="text-base sm:text-lg font-black text-white">
            Seleção da Rodada e Rankings disponíveis após a 1ª rodada
          </h2>
          <p className="max-w-lg mx-auto text-xs sm:text-sm text-slate-300">
            Confirme sua escalação da Rodada 1 para ver seu campinho comparado à Seleção da Rodada
            (na sua formação) e acompanhar o ranking completo de pontuação e valorização.
          </p>
          <button
            type="button"
            onClick={onIrParaEscalacao}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 transition-colors"
          >
            Montar Rodada 1
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      ) : (
        <>
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-4 xl:gap-5 items-stretch">
            {/* ---- CAMPINHO ESQUERDO: ESCALAÇÃO DO USUÁRIO NA ÚLTIMA RODADA ---- */}
            <div className="flex flex-col gap-3">
              <div className="rounded-2xl border border-emerald-400/30 bg-slate-900/90 p-3.5 sm:p-4 xl:min-h-[116px] flex flex-col justify-between gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/85">
                      Sua escalação • Rodada {ultimaRodadaHist.rodada}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                      <span className="text-2xl font-black text-white tabular-nums">
                        {formatarPts(ultimaRodadaHist.pontosTotal)} pts
                      </span>
                      <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-extrabold text-amber-300">
                        {ultimaRodadaHist.escalacao.formacao}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onVerResultadoRodada(ultimaRodadaHist.rodada)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white transition-colors"
                  >
                    Detalhes
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {totalNaSelecao > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 font-black text-amber-200 ring-1 ring-amber-400/45">
                      <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                      {totalNaSelecao}{' '}
                      {totalNaSelecao === 1 ? 'nome na Seleção' : 'nomes na Seleção'} (
                      {formacaoSelecao})
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Jogadores em dourado entraram na Seleção ({formacaoSelecao})
                    </span>
                  )}
                </div>
              </div>

              {/* Campinho do Usuário (mesma altura/tamanho da Seleção ao lado) */}
              <div className="relative flex-1 flex flex-col justify-between min-h-[505px] overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-emerald-400/35 varzea-pitch p-2.5 sm:p-4 shadow-2xl">
                <svg
                  viewBox="0 0 400 560"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                  aria-hidden="true"
                >
                  <rect x="12" y="12" width="376" height="536" fill="none" stroke="#FFFFFF" strokeWidth="2.5" rx="6" />
                  <line x1="12" y1="280" x2="388" y2="280" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="200" cy="280" r="52" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="200" cy="280" r="3" fill="#FFFFFF" />
                  <rect x="108" y="12" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <rect x="150" y="12" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <rect x="108" y="474" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <rect x="150" y="520" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                </svg>

                <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-extrabold text-emerald-300 ring-1 ring-emerald-400/35">
                    Seu time • {ultimaRodadaHist.escalacao.formacao}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/30">
                    <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                    Dourado = na Seleção
                  </span>
                </div>

                <div className="relative z-10 flex-1 flex flex-col justify-between gap-3 py-2">
                  {linhasCampo.map((pos) => {
                    const totalVagas = formacaoUsuarioCfg.vagas[pos];
                    const escalados = titularesUsuarioPorPos[pos];
                    const slotsLinha: Array<number | undefined> =
                      pos === 'DEF'
                        ? distribuirDefensoresNosSlots(escalados, totalVagas, jogadoresPorId)
                        : Array.from({ length: totalVagas }, (_, i) => escalados[i]);
                    const linhaDensa = totalVagas >= 5;

                    return (
                      <div
                        key={`usr-${pos}`}
                        className={`flex items-stretch justify-center ${
                          linhaDensa ? 'gap-1 sm:gap-1.5' : 'gap-1.5 sm:gap-2'
                        }`}
                      >
                        {slotsLinha.map((idTit, idx) => {
                          const sub = idTit !== undefined ? subsPorAusente.get(idTit) : undefined;
                          const idExibido = sub ? sub.idReservaEntrou : idTit;
                          const jog =
                            idExibido !== undefined ? jogadoresPorId.get(idExibido) : undefined;

                          const larguraVaga = linhaDensa
                            ? 'flex-1 min-w-0 max-w-[114px]'
                            : totalVagas === 4
                              ? 'flex-1 min-w-0 max-w-[126px]'
                              : 'w-[clamp(92px,28vw,132px)]';

                          if (!jog) {
                            return (
                              <div
                                key={`usr-${pos}-vazio-${idx}`}
                                className={`flex ${larguraVaga} h-[98px] flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-black/30 px-2 text-center`}
                              >
                                <PosicaoBadge pos={pos} />
                                <span className="mt-1 text-[10px] text-slate-400">Vazio</span>
                              </div>
                            );
                          }

                          const pont = dadosUltimaRodada?.pontuacoesJogadores[jog.id];
                          const stats = dadosUltimaRodada?.estatisticasJogadores[jog.id];
                          const clube = clubesPorId.get(
                            stats?.idClube ?? clubesAtuaisJogadores[jog.id] ?? jog.idClubeInicial
                          );
                          const jogou = Boolean(pont?.jogou);
                          const pts = sub ? sub.pontosReserva : jogou ? (pont?.total ?? 0) : 0;
                          const estaNaSelecao = selecaoRodada.idsTitularesSet.has(jog.id);
                          const ehCapitaoTime = jog.id === maiorPontuadorUsuarioId;
                          const ehCraqueRodada = jog.id === craqueDaRodadaId;
                          const golsJog = stats?.gols ?? 0;
                          const assistsJog = stats?.assistencias ?? 0;

                          return (
                            <button
                              key={`usr-${pos}-${jog.id}-${idx}`}
                              type="button"
                              onClick={() => onAbrirFichaJogador(jog.id)}
                              onMouseEnter={(e) => abrirHover('jogador', jog.id, e.currentTarget)}
                              onMouseLeave={fecharHover}
                              className={`relative flex ${larguraVaga} h-[98px] flex-col items-center justify-center rounded-xl sm:rounded-2xl border p-1.5 sm:p-2 text-center shadow-lg backdrop-blur-xs transition-transform hover:scale-[1.03] ${
                                estaNaSelecao
                                  ? 'border-amber-400 bg-amber-950/55 ring-2 ring-amber-400/60 shadow-[0_0_18px_rgba(251,191,36,0.3)]'
                                  : sub
                                    ? 'border-sky-400/50 bg-[#071511]/88 ring-1 ring-sky-400/30'
                                    : 'border-white/15 bg-[#071511]/88 hover:border-emerald-400/55'
                              }`}
                            >
                              {/* Braçadeira de capitão (maior pontuador do meu time) e/ou Coroa (craque da rodada) */}
                              {(ehCapitaoTime || ehCraqueRodada) && (
                                <div className="absolute -top-2.5 -left-1.5 z-20 flex items-center gap-0.5">
                                  {ehCraqueRodada && (
                                    <span
                                      title="Craque da Rodada"
                                      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-md ring-1 ring-amber-200"
                                    >
                                      <Crown className="h-3 w-3 fill-slate-950" />
                                    </span>
                                  )}
                                  {ehCapitaoTime && (
                                    <span
                                      title="Maior pontuador do seu time"
                                      className="inline-flex items-center justify-center drop-shadow-md"
                                    >
                                      <CaptainArmbandIcon className="h-4.5 w-6" />
                                    </span>
                                  )}
                                </div>
                              )}

                              {estaNaSelecao && (
                                <span className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[8px] font-black uppercase text-slate-950 shadow">
                                  <Star className="h-2.5 w-2.5 fill-slate-950 text-slate-950" />
                                  Seleção
                                </span>
                              )}

                              {!estaNaSelecao && sub && (
                                <span className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap inline-flex items-center gap-0.5 rounded-full bg-sky-400 px-1.5 py-0.5 text-[8px] font-black uppercase text-slate-950 shadow">
                                  <Repeat2 className="h-2.5 w-2.5" />
                                  Banco
                                </span>
                              )}

                              <div className="flex items-center justify-center gap-1 w-full">
                                <PersonAvatar
                                  nome={jog.nome}
                                  urlFoto={jog.urlFoto}
                                  clube={clube}
                                  size="sm"
                                />
                                <span
                                  className={`inline-flex items-center justify-center rounded-lg px-1.5 py-0.5 text-[10px] sm:text-[11px] font-black tabular-nums ring-1 ${classeCorPontos(
                                    pts,
                                    jogou || Boolean(sub)
                                  )}`}
                                >
                                  {jogou || sub
                                    ? pts > 0
                                      ? `+${formatarPts(pts)}`
                                      : formatarPts(pts)
                                    : '0,00'}
                                </span>
                              </div>

                              <div className="mt-1 w-full truncate text-[10px] sm:text-[11px] font-extrabold text-white">
                                {nomeCurto(jog.nome)}
                              </div>
                              <div className="mt-0.5 flex items-center justify-center gap-1 max-w-full">
                                <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                                <EventosGolAssistencia gols={golsJog} assistencias={assistsJog} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Técnico do Usuário na Última Rodada */}
              {tecnicoUltimaRodada ? (
                <button
                  type="button"
                  onClick={() => onAbrirFichaTecnico(tecnicoUltimaRodada.id)}
                  onMouseEnter={(e) =>
                    abrirHover('tecnico', tecnicoUltimaRodada.id, e.currentTarget)
                  }
                  onMouseLeave={fecharHover}
                  className={`min-h-[68px] w-full flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-colors ${
                    tecnicoUsuarioNaSelecao
                      ? 'border-amber-400 bg-amber-950/40 ring-2 ring-amber-400/50'
                      : 'border-purple-400/30 bg-purple-950/30 hover:bg-purple-950/45'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PersonAvatar
                      nome={tecnicoUltimaRodada.nome}
                      urlFoto={tecnicoUltimaRodada.urlFoto}
                      clube={clubesPorId.get(
                        pontTecUltimaRodada?.idClube ?? tecnicoUltimaRodada.idClubeInicial
                      )}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PosicaoBadge pos="TEC" />
                        <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                          {tecnicoUltimaRodada.nome}
                        </span>
                        {tecnicoUsuarioNaSelecao && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-950">
                            <Star className="h-2.5 w-2.5 fill-slate-950 text-slate-950" />
                            Seleção
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        Seu técnico na Rodada {ultimaRodadaHist.rodada}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-black tabular-nums ring-1 ${classeCorPontos(
                      ultimaRodadaHist.pontosTecnico,
                      Boolean(pontTecUltimaRodada)
                    )}`}
                  >
                    {ultimaRodadaHist.pontosTecnico > 0
                      ? `+${formatarPts(ultimaRodadaHist.pontosTecnico)}`
                      : formatarPts(ultimaRodadaHist.pontosTecnico)}
                  </span>
                </button>
              ) : (
                <div className="min-h-[68px] flex items-center rounded-2xl border border-white/10 bg-black/25 px-3 text-xs text-slate-400">
                  Sem técnico escalado na Rodada {ultimaRodadaHist.rodada}
                </div>
              )}
            </div>

            {/* ---- CAMPINHO DIREITO: SELEÇÃO DA RODADA (EXATAMENTE MESMO TAMANHO) ---- */}
            <div className="flex flex-col gap-3">
              <div className="rounded-2xl border border-amber-400/35 bg-slate-900/90 p-3.5 sm:p-4 xl:min-h-[116px] flex flex-col justify-between gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Crown className="h-3.5 w-3.5" />
                      Seleção da Rodada {ultimaRodadaHist.rodada}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                      <span className="text-2xl font-black text-amber-300 tabular-nums">
                        {formatarPts(selecaoRodada.pontosTotal)} pts
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Maiores pontuadores ({formacaoSelecao}
                        {formacaoSelecao === formacaoPadraoUsuario ? ' • sua formação' : ''})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Seletor de formação da Seleção da Rodada */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400 mr-0.5">Formação:</span>
                  {LISTA_FORMACOES.map((formacaoId) => {
                    const ativa = formacaoSelecao === formacaoId;
                    return (
                      <button
                        key={`sel-form-${formacaoId}`}
                        type="button"
                        onClick={() => setFormacaoSelecao(formacaoId)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition-all ${
                          ativa
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'bg-white/8 text-slate-300 hover:bg-white/15 hover:text-white'
                        }`}
                      >
                        {formacaoId}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campinho da Seleção da Rodada (mesma altura/tamanho do campinho do usuário) */}
              <div className="relative flex-1 flex flex-col justify-between min-h-[505px] overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-amber-400/40 varzea-pitch p-2.5 sm:p-4 shadow-2xl">
                <svg
                  viewBox="0 0 400 560"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                  aria-hidden="true"
                >
                  <rect x="12" y="12" width="376" height="536" fill="none" stroke="#FFFFFF" strokeWidth="2.5" rx="6" />
                  <line x1="12" y1="280" x2="388" y2="280" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="200" cy="280" r="52" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <circle cx="200" cy="280" r="3" fill="#FFFFFF" />
                  <rect x="108" y="12" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <rect x="150" y="12" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <rect x="108" y="474" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                  <rect x="150" y="520" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                </svg>

                <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-extrabold text-amber-300 ring-1 ring-amber-400/40">
                    <Crown className="h-3 w-3" />
                    Seleção • {formacaoSelecao}
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-100/80 bg-black/45 rounded-full px-2.5 py-1">
                    Top 11 + melhor técnico
                  </span>
                </div>

                <div className="relative z-10 flex-1 flex flex-col justify-between gap-3 py-2">
                  {linhasCampo.map((pos) => {
                    const totalVagas = formacaoSelecaoCfg.vagas[pos];
                    const escolhidosPos = selecaoRodada.titularesPorPosicao[pos];
                    const porIdPos = new Map(escolhidosPos.map((item) => [item.id, item]));
                    const idsPos = escolhidosPos.map((item) => item.id);
                    const slotsLinha: Array<number | undefined> =
                      pos === 'DEF'
                        ? distribuirDefensoresNosSlots(idsPos, totalVagas, jogadoresPorId)
                        : Array.from({ length: totalVagas }, (_, i) => idsPos[i]);
                    const linhaDensa = totalVagas >= 5;

                    return (
                      <div
                        key={`sel-${pos}`}
                        className={`flex items-stretch justify-center ${
                          linhaDensa ? 'gap-1 sm:gap-1.5' : 'gap-1.5 sm:gap-2'
                        }`}
                      >
                        {slotsLinha.map((idJog, idx) => {
                          const itemSel = idJog !== undefined ? porIdPos.get(idJog) : undefined;
                          const jog = idJog !== undefined ? jogadoresPorId.get(idJog) : undefined;

                          const larguraVaga = linhaDensa
                            ? 'flex-1 min-w-0 max-w-[114px]'
                            : totalVagas === 4
                              ? 'flex-1 min-w-0 max-w-[126px]'
                              : 'w-[clamp(92px,28vw,132px)]';

                          if (!itemSel || !jog) {
                            return (
                              <div
                                key={`sel-${pos}-vazio-${idx}`}
                                className={`flex ${larguraVaga} h-[98px] flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-black/30 px-2 text-center`}
                              >
                                <PosicaoBadge pos={pos} />
                              </div>
                            );
                          }

                          const clube = clubesPorId.get(itemSel.idClube);
                          const noTimeUsuario = idsEfetivosUsuarioSet.has(jog.id);
                          const ehCraqueRodada = jog.id === craqueDaRodadaId;
                          const statsSel = dadosUltimaRodada?.estatisticasJogadores[jog.id];
                          const golsSel = statsSel?.gols ?? 0;
                          const assistsSel = statsSel?.assistencias ?? 0;

                          return (
                            <button
                              key={`sel-${pos}-${jog.id}-${idx}`}
                              type="button"
                              onClick={() => onAbrirFichaJogador(jog.id)}
                              onMouseEnter={(e) => abrirHover('jogador', jog.id, e.currentTarget)}
                              onMouseLeave={fecharHover}
                              className={`relative flex ${larguraVaga} h-[98px] flex-col items-center justify-center rounded-xl sm:rounded-2xl border p-1.5 sm:p-2 text-center shadow-lg backdrop-blur-xs transition-transform hover:scale-[1.03] ${
                                noTimeUsuario
                                  ? 'border-emerald-400 bg-emerald-950/60 ring-2 ring-emerald-400/55'
                                  : 'border-amber-400/35 bg-[#071511]/88 hover:border-amber-400/70'
                              }`}
                            >
                              {ehCraqueRodada && (
                                <span
                                  title="Craque da Rodada"
                                  className="absolute -top-2.5 -left-1.5 z-20 inline-flex h-5.5 w-5.5 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-md ring-1 ring-amber-200"
                                >
                                  <Crown className="h-3.5 w-3.5 fill-slate-950" />
                                </span>
                              )}

                              {noTimeUsuario && (
                                <span className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap inline-flex items-center gap-0.5 rounded-full bg-emerald-400 px-1.5 py-0.5 text-[8px] font-black uppercase text-slate-950 shadow">
                                  Seu time
                                </span>
                              )}

                              <div className="flex items-center justify-center gap-1 w-full">
                                <PersonAvatar
                                  nome={jog.nome}
                                  urlFoto={jog.urlFoto}
                                  clube={clube}
                                  size="sm"
                                />
                                <span className="inline-flex items-center justify-center rounded-lg bg-amber-400/20 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-black text-amber-200 ring-1 ring-amber-400/45 tabular-nums">
                                  {itemSel.pontos > 0
                                    ? `+${formatarPts(itemSel.pontos)}`
                                    : formatarPts(itemSel.pontos)}
                                </span>
                              </div>

                              <div className="mt-1 w-full truncate text-[10px] sm:text-[11px] font-extrabold text-white">
                                {nomeCurto(jog.nome)}
                              </div>
                              <div className="mt-0.5 flex items-center justify-center gap-1 max-w-full">
                                <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                                <EventosGolAssistencia gols={golsSel} assistencias={assistsSel} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Melhor Técnico da Rodada */}
              {selecaoRodada.tecnico ? (
                <button
                  type="button"
                  onClick={() => onAbrirFichaTecnico(selecaoRodada.tecnico!.id)}
                  onMouseEnter={(e) =>
                    abrirHover('tecnico', selecaoRodada.tecnico!.id, e.currentTarget)
                  }
                  onMouseLeave={fecharHover}
                  className={`min-h-[68px] w-full flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-colors ${
                    tecnicoUsuarioNaSelecao
                      ? 'border-emerald-400 bg-emerald-950/40 ring-2 ring-emerald-400/45'
                      : 'border-amber-400/35 bg-amber-950/25 hover:bg-amber-950/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PersonAvatar
                      nome={selecaoRodada.tecnico.nome}
                      urlFoto={tecnicosPorId.get(selecaoRodada.tecnico.id)?.urlFoto ?? null}
                      clube={clubesPorId.get(selecaoRodada.tecnico.idClube)}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PosicaoBadge pos="TEC" />
                        <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                          {selecaoRodada.tecnico.nome}
                        </span>
                        {tecnicoUsuarioNaSelecao && (
                          <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-950">
                            Seu time
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-amber-200/80 truncate">
                        Melhor técnico da Rodada {ultimaRodadaHist.rodada} •{' '}
                        {clubesPorId.get(selecaoRodada.tecnico.idClube)?.nome}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-amber-400/20 px-2.5 py-1 text-xs font-black text-amber-200 ring-1 ring-amber-400/45 tabular-nums">
                    {selecaoRodada.tecnico.pontos > 0
                      ? `+${formatarPts(selecaoRodada.tecnico.pontos)}`
                      : formatarPts(selecaoRodada.tecnico.pontos)}
                  </span>
                </button>
              ) : (
                <div className="min-h-[68px] flex items-center rounded-2xl border border-white/10 bg-black/25 px-3 text-xs text-slate-400">
                  Sem dados de técnico na Rodada {ultimaRodadaHist.rodada}
                </div>
              )}
            </div>
          </section>

          {/* ================= 4. RANKINGS DA RODADA: PONTUAÇÃO × VALORIZAÇÃO (20 EM 20) ================= */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 xl:gap-5 items-start">
            <ListaRankingRodada
              rodada={ultimaRodadaHist.rodada}
              titulo="Pontuação dos jogadores"
              modo="pontuacao"
              itensOrdenados={rankingPontuacao}
              direcao={ordemPontos}
              onAlternarDirecao={() =>
                setOrdemPontos((prev) => (prev === 'desc' ? 'asc' : 'desc'))
              }
              idsUsuarioSet={idsEfetivosUsuarioSet}
              clubesPorId={clubesPorId}
              onAbrirFichaJogador={onAbrirFichaJogador}
              onHoverJogador={(id, el) => abrirHover('jogador', id, el)}
              onSairHover={fecharHover}
            />

            <ListaRankingRodada
              rodada={ultimaRodadaHist.rodada}
              titulo="Valorização dos jogadores"
              modo="valorizacao"
              itensOrdenados={rankingValorizacao}
              direcao={ordemValorizacao}
              onAlternarDirecao={() =>
                setOrdemValorizacao((prev) => (prev === 'desc' ? 'asc' : 'desc'))
              }
              idsUsuarioSet={idsEfetivosUsuarioSet}
              clubesPorId={clubesPorId}
              onAbrirFichaJogador={onAbrirFichaJogador}
              onHoverJogador={(id, el) => abrirHover('jogador', id, el)}
              onSairHover={fecharHover}
            />
          </section>
        </>
      )}

      {/* ================= CARD FLUTUANTE DE DETALHAMENTO AO PASSAR O MOUSE ================= */}
      {hoverAlvo &&
        ultimaRodadaHist &&
        dadosUltimaRodada &&
        (() => {
          const larguraCard = 304;
          const margem = 12;
          const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const left = Math.max(
            margem,
            Math.min(
              hoverAlvo.rect.left + hoverAlvo.rect.width / 2 - larguraCard / 2,
              viewportW - larguraCard - margem
            )
          );
          const exibirAcima = hoverAlvo.rect.top > 290;
          const top = exibirAcima ? hoverAlvo.rect.top - 10 : hoverAlvo.rect.bottom + 10;

          if (hoverAlvo.tipo === 'jogador') {
            const jog = jogadoresPorId.get(hoverAlvo.id);
            if (!jog) return null;
            const pont = dadosUltimaRodada.pontuacoesJogadores[jog.id];
            const stats = dadosUltimaRodada.estatisticasJogadores[jog.id];
            const clube = clubesPorId.get(
              stats?.idClube ?? clubesAtuaisJogadores[jog.id] ?? jog.idClubeInicial
            );
            const variacao = ultimasVariacoesJogadores[jog.id];
            const itensOrdenados = [...(pont?.itens ?? [])].sort((a, b) => {
              const aPos = a.pontosTotal >= 0 ? 0 : 1;
              const bPos = b.pontosTotal >= 0 ? 0 : 1;
              if (aPos !== bPos) return aPos - bPos;
              return Math.abs(b.pontosTotal) - Math.abs(a.pontosTotal);
            });

            return (
              <div
                style={{
                  left,
                  top,
                  width: larguraCard,
                  transform: exibirAcima ? 'translateY(-100%)' : undefined,
                }}
                className="pointer-events-none fixed z-50 rounded-2xl border border-emerald-400/40 bg-[#081512]/97 p-3.5 shadow-[0_18px_42px_rgba(0,0,0,0.75)] backdrop-blur-md space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PersonAvatar nome={jog.nome} urlFoto={jog.urlFoto} clube={clube} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                        <span className="truncate text-xs sm:text-sm font-black text-white">
                          {jog.nome}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-300">
                        <strong className="text-white">{clube?.nome}</strong> •{' '}
                        {pont?.jogou ? `${stats?.minutosJogados ?? 0} min` : 'Não jogou'}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    <div
                      className={`rounded-lg px-2 py-0.5 text-sm font-black ring-1 ${classeCorPontos(
                        pont?.total ?? 0,
                        Boolean(pont?.jogou)
                      )}`}
                    >
                      {pont?.jogou
                        ? pont.total > 0
                          ? `+${formatarPts(pont.total)}`
                          : formatarPts(pont.total)
                        : '0,00'}
                    </div>
                    {typeof variacao === 'number' && (
                      <div
                        className={`mt-0.5 text-[10px] font-extrabold ${
                          variacao > 0
                            ? 'text-emerald-400'
                            : variacao < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {variacao > 0
                          ? `▲ +${formatarPts(variacao)}`
                          : variacao < 0
                            ? `▼ ${formatarPts(variacao)}`
                            : '0,00'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Detalhamento • Rodada {ultimaRodadaHist.rodada}
                  </div>
                  {!pont?.jogou ? (
                    <p className="text-xs text-slate-400">Não entrou em campo nesta rodada.</p>
                  ) : itensOrdenados.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Atuou por {stats?.minutosJogados ?? 0} min sem scouts registrados.
                    </p>
                  ) : (
                    <div className="space-y-1 tabular-nums">
                      {itensOrdenados.map((it) => (
                        <div
                          key={it.chave}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate text-slate-200">
                            {it.rotulo}{' '}
                            <span className="font-bold text-slate-400">×{it.quantidade}</span>
                          </span>
                          <span
                            className={`shrink-0 font-black ${
                              it.pontosTotal >= 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {it.pontosTotal > 0
                              ? `+${formatarPts(it.pontosTotal)}`
                              : formatarPts(it.pontosTotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          }

          // Hover em Técnico
          const tec = tecnicosPorId.get(hoverAlvo.id);
          if (!tec) return null;
          const ptTec = dadosUltimaRodada.pontuacoesTecnicos[tec.id];
          const clubeTec = clubesPorId.get(ptTec?.idClube ?? tec.idClubeInicial);

          return (
            <div
              style={{
                left,
                top,
                width: larguraCard,
                transform: exibirAcima ? 'translateY(-100%)' : undefined,
              }}
              className="pointer-events-none fixed z-50 rounded-2xl border border-purple-400/45 bg-[#110B1F]/97 p-3.5 shadow-[0_18px_42px_rgba(0,0,0,0.75)] backdrop-blur-md space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PersonAvatar nome={tec.nome} urlFoto={tec.urlFoto} clube={clubeTec} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PosicaoBadge pos="TEC" />
                      <span className="truncate text-xs sm:text-sm font-black text-white">
                        {tec.nome}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-purple-200/80">
                      <strong className="text-white">{clubeTec?.nome}</strong>
                      {ptTec && ptTec.golsPro !== undefined && ptTec.golsContra !== undefined
                        ? ` • Placar ${ptTec.golsPro}×${ptTec.golsContra} (${ptTec.resultado})`
                        : ptTec
                          ? ` • Resultado: ${ptTec.resultado}`
                          : ''}
                    </div>
                  </div>
                </div>

                <div
                  className={`shrink-0 rounded-lg px-2 py-0.5 text-sm font-black tabular-nums ring-1 ${classeCorPontos(
                    ptTec?.total ?? 0,
                    Boolean(ptTec)
                  )}`}
                >
                  {ptTec
                    ? ptTec.total > 0
                      ? `+${formatarPts(ptTec.total)}`
                      : formatarPts(ptTec.total)
                    : '0,00'}
                </div>
              </div>

              {ptTec ? (
                <div className="space-y-1 text-xs tabular-nums">
                  <div className="text-[10px] font-black uppercase tracking-wider text-purple-300/75">
                    Detalhamento • Rodada {ultimaRodadaHist.rodada}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-200">Média dos titulares</span>
                    <span className="font-black text-emerald-300">
                      {ptTec.mediaTitulares > 0
                        ? `+${formatarPts(ptTec.mediaTitulares)}`
                        : formatarPts(ptTec.mediaTitulares)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-200">
                      Bônus de resultado ({ptTec.resultado})
                    </span>
                    <span
                      className={`font-black ${
                        ptTec.bonus >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {ptTec.bonus > 0
                        ? `+${formatarPts(ptTec.bonus)}`
                        : formatarPts(ptTec.bonus)}
                    </span>
                  </div>
                  {ptTec.golsPro !== undefined && ptTec.golsPro > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-200">
                        Gols marcados ×{ptTec.golsPro}
                      </span>
                      <span className="font-black text-emerald-300">
                        +{formatarPts(ptTec.golsPro * APP_CONFIG.scoring.tecnicoGolMarcado)}
                      </span>
                    </div>
                  )}
                  {ptTec.golsContra !== undefined && ptTec.golsContra > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-200">
                        Gols sofridos ×{ptTec.golsContra}
                      </span>
                      <span className="font-black text-rose-300">
                        {formatarPts(ptTec.golsContra * APP_CONFIG.scoring.tecnicoGolSofrido)}
                      </span>
                    </div>
                  )}
                  {ptTec.bonusSemSofrerGol !== undefined && ptTec.bonusSemSofrerGol > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-200">Jogo sem sofrer gol (SG)</span>
                      <span className="font-black text-amber-300">
                        +{formatarPts(ptTec.bonusSemSofrerGol)}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Não comandou clube nesta rodada.</p>
              )}
            </div>
          );
        })()}
    </div>
  );
}
