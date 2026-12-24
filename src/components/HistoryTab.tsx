import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Flame,
  Repeat2,
  Shield,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  POSICOES_ORDEM,
  calcularCustoEscalacao,
  gerarAnalisePosRodada,
  type Clube,
  type DadosRodadaRevelada,
  type Escalacao,
  type JogadorCatalogo,
  type Posicao,
  type TecnicoCatalogo,
} from '../engine';
import type { HistoricoRodadaSalvo } from '../state/gameStore';
import type { UsuarioAutenticado } from '../state/authStore';
import { distribuirDefensoresNosSlots } from '../engine/editorHelpers';
import { PersonAvatar, PosicaoBadge, VariacaoBadge } from './BrandMark';
import { TeamCrestSvg } from './TeamKitAssets';

interface HistoryTabProps {
  historico: HistoricoRodadaSalvo[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  escalacaoAtual: Escalacao;
  rodadaAtual: number;
  patrimonioAtual: number;
  usuario: UsuarioAutenticado;
  clubesPorId: Map<number, Clube>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  precosJogadores: Record<number, number>;
  precosTecnicos: Record<number, number>;
  onVerRodada: (rodada: number) => void;
  onIrParaEscalacao: () => void;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
}

function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length <= 1 || nome.length <= 13) return nome;
  return `${partes[0]} ${partes[partes.length - 1]}`;
}

function formatarPts(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

export function HistoryTab({
  historico,
  rodadasReveladas,
  escalacaoAtual,
  rodadaAtual,
  patrimonioAtual,
  usuario,
  clubesPorId,
  jogadoresPorId,
  tecnicosPorId,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  precosJogadores,
  precosTecnicos,
  onVerRodada,
  onIrParaEscalacao,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
}: HistoryTabProps) {
  const ultimaRodadaConcluida = historico.length > 0 ? historico[historico.length - 1]!.rodada : null;
  const [rodadaSelecionada, setRodadaSelecionada] = useState<number | null>(ultimaRodadaConcluida);

  // Sempre aponta para a última rodada concluída quando uma nova rodada termina
  useEffect(() => {
    setRodadaSelecionada(ultimaRodadaConcluida);
  }, [ultimaRodadaConcluida]);

  const indiceSelecionado = useMemo(() => {
    if (historico.length === 0) return -1;
    const idx = historico.findIndex((h) => h.rodada === rodadaSelecionada);
    return idx >= 0 ? idx : historico.length - 1;
  }, [historico, rodadaSelecionada]);

  const resumoAtual = indiceSelecionado >= 0 ? historico[indiceSelecionado]! : null;
  const dadosRodada = resumoAtual ? rodadasReveladas[resumoAtual.rodada] : undefined;

  const totalPontosAcumulados = historico.reduce((acc, h) => acc + h.pontosTotal, 0);
  const mediaPontos = historico.length > 0 ? totalPontosAcumulados / historico.length : 0;
  const melhorRodada =
    historico.length > 0
      ? historico.reduce((best, h) => (h.pontosTotal > best.pontosTotal ? h : best), historico[0]!)
      : null;

  // Escalação exibida no campinho: última concluída (ou rodada selecionada) ou rascunho atual da R1
  const escalacaoExibida = resumoAtual ? resumoAtual.escalacao : escalacaoAtual;
  const formacaoCfg = FORMACOES[escalacaoExibida.formacao];
  const linhasCampo: Posicao[] = ['ATA', 'MEI', 'DEF', 'GOL'];

  // Mapa de substituições da rodada selecionada
  const subsPorAusente = useMemo(() => {
    const mapa = new Map<
      number,
      { idReservaEntrou: number; pontosReserva: number; posicao: Posicao }
    >();
    if (resumoAtual) {
      for (const s of resumoAtual.substituicoes) {
        mapa.set(s.idTitularAusente, s);
      }
    }
    return mapa;
  }, [resumoAtual]);

  const idsReservasQueEntraram = useMemo(
    () => new Set(resumoAtual?.substituicoes.map((s) => s.idReservaEntrou) ?? []),
    [resumoAtual]
  );

  // Agrupa titulares por posição
  const titularesPorPosicao = useMemo(() => {
    const mapa: Record<Posicao, number[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
    for (const id of escalacaoExibida.titulares) {
      const j = jogadoresPorId.get(id);
      if (j) mapa[j.posicao].push(id);
    }
    return mapa;
  }, [escalacaoExibida, jogadoresPorId]);

  // Análise de destaques da rodada selecionada
  const analise = useMemo(() => {
    if (!resumoAtual) return null;
    const custo = calcularCustoEscalacao(resumoAtual.escalacao, precosJogadores, precosTecnicos);
    return gerarAnalisePosRodada({
      rodada: resumoAtual.rodada,
      escalacao: resumoAtual.escalacao,
      pontosTotal: resumoAtual.pontosTotal,
      pontosTecnico: resumoAtual.pontosTecnico,
      custoEscalacao: custo,
      substituicoes: resumoAtual.substituicoes,
      valorizacoesJogadores: resumoAtual.valorizacoesJogadores,
      valorizacaoTecnico: resumoAtual.valorizacaoTecnico,
      dadosRodada,
      jogadoresPorId,
      tecnicosPorId,
      historicoCompleto: historico,
    });
  }, [resumoAtual, dadosRodada, jogadoresPorId, tecnicosPorId, historico, precosJogadores, precosTecnicos]);

  const craqueRodada = analise?.positivos[0] ?? null;
  const tecEscalado =
    escalacaoExibida.idTecnico !== null
      ? tecnicosPorId.get(escalacaoExibida.idTecnico)
      : undefined;
  const pontTecRodada =
    tecEscalado && dadosRodada ? dadosRodada.pontuacoesTecnicos[tecEscalado.id] : undefined;

  const maxPts = Math.max(40, ...historico.map((h) => Math.abs(h.pontosTotal)));
  const maxPat = Math.max(120, ...historico.map((h) => h.patrimonioDepois));
  const minPat = Math.min(80, ...historico.map((h) => h.patrimonioDepois));

  const podeVoltar = indiceSelecionado > 0;
  const podeAvancar = indiceSelecionado >= 0 && indiceSelecionado < historico.length - 1;

  return (
    <div className="space-y-5">
      {/* KPIs da temporada */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 tabular-nums">
        <div className="min-w-0 rounded-2xl border border-white/10 bg-slate-900/85 p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-slate-400">Pontos acumulados</div>
          <div className="mt-1 truncate text-xl sm:text-2xl font-black text-white">
            {formatarPts(totalPontosAcumulados)}
          </div>
          <div className="text-[11px] text-emerald-300">
            {historico.length} {historico.length === 1 ? 'rodada concluída' : 'rodadas concluídas'}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-white/10 bg-slate-900/85 p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-slate-400">Média por rodada</div>
          <div className="mt-1 truncate text-xl sm:text-2xl font-black text-emerald-300">
            {formatarPts(mediaPontos)}
          </div>
          <div className="text-[11px] text-slate-400">pts/rodada</div>
        </div>

        <div className="min-w-0 rounded-2xl border border-white/10 bg-slate-900/85 p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1">
            <Award className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            Melhor rodada
          </div>
          <div className="mt-1 truncate text-xl sm:text-2xl font-black text-amber-300">
            {melhorRodada ? formatarPts(melhorRodada.pontosTotal) : '—'}
          </div>
          <div className="text-[11px] text-slate-400">
            {melhorRodada ? `Rodada ${melhorRodada.rodada}` : 'Nenhuma ainda'}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-white/10 bg-slate-900/85 p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Patrimônio atual
          </div>
          <div className="mt-1 truncate text-xl sm:text-2xl font-black text-white">
            {formatCurrency(patrimonioAtual, true)}
          </div>
          <div className="mt-1">
            <VariacaoBadge valor={patrimonioAtual - APP_CONFIG.season.initialBudget} />
          </div>
        </div>
      </div>

      {/* Navegador de rodadas acima do campinho */}
      <div className="rounded-2xl border border-emerald-500/20 bg-slate-900/90 p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <TeamCrestSvg
              modelo={usuario.escudoModelo ?? 1}
              sigla={usuario.siglaTime ?? 'RFC'}
              corPrimaria={usuario.uniformeCorPrimaria ?? usuario.escudoCorPrimaria ?? '#16803C'}
              corSecundaria={
                usuario.uniformeCorSecundaria ?? usuario.escudoCorSecundaria ?? '#EAB308'
              }
              className="h-9 w-9 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="truncate text-sm sm:text-base font-black text-white">
                {resumoAtual
                  ? `Escalação da Rodada ${resumoAtual.rodada}`
                  : `Última escalação (Rodada ${rodadaAtual})`}
              </h2>
              <p className="truncate text-[11px] sm:text-xs text-slate-400">
                {usuario.nomeTime || `Time de ${usuario.nome}`} • Formação{' '}
                <strong className="text-slate-200">{escalacaoExibida.formacao}</strong>
                {resumoAtual && (
                  <>
                    {' '}
                    • Patrimônio:{' '}
                    <strong className="text-amber-300">
                      {formatCurrency(resumoAtual.patrimonioDepois, true)}
                    </strong>
                  </>
                )}
              </p>
            </div>
          </div>

          {historico.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!podeVoltar}
                onClick={() => {
                  if (podeVoltar) setRodadaSelecionada(historico[indiceSelecionado - 1]!.rodada);
                }}
                aria-label="Rodada anterior"
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10 disabled:opacity-35 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Anterior</span>
              </button>

              <button
                type="button"
                disabled={!podeAvancar}
                onClick={() => {
                  if (podeAvancar) setRodadaSelecionada(historico[indiceSelecionado + 1]!.rodada);
                }}
                aria-label="Próxima rodada"
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10 disabled:opacity-35 transition-colors"
              >
                <span className="hidden sm:inline">Próxima</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Pílulas de navegação rápida entre rodadas concluídas */}
        {historico.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {historico.map((h) => {
              const selecionada = resumoAtual?.rodada === h.rodada;
              return (
                <button
                  key={h.rodada}
                  type="button"
                  onClick={() => setRodadaSelecionada(h.rodada)}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold tabular-nums transition-all ${
                    selecionada
                      ? 'bg-[#16E57D] text-slate-950 shadow-[0_0_18px_rgba(22,229,125,0.28)]'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span>R{h.rodada}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                      selecionada ? 'bg-slate-950/15 text-slate-950' : 'bg-black/35 text-emerald-300'
                    }`}
                  >
                    {formatarPts(h.pontosTotal)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Área principal: Campinho (mesmo tamanho da Escalação) à esquerda + Destaques à direita */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 items-start">
        {/* COLUNA ESQUERDA: Campinho no mesmo tamanho da Escalação + Total em destaque */}
        <div className="lg:col-span-6 space-y-4">
          {/* Card de destaque da Pontuação Total da rodada */}
          <div className="rounded-2xl border border-emerald-400/30 bg-gradient-to-r from-emerald-950/85 via-[#0B1E1A] to-slate-950/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/40">
                <Trophy className="h-5 w-5 text-amber-300" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/85">
                  {resumoAtual
                    ? `Pontuação total • Rodada ${resumoAtual.rodada}`
                    : `Escalação em montagem • Rodada ${rodadaAtual}`}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black tracking-tight text-white tabular-nums">
                    {resumoAtual ? `${formatarPts(resumoAtual.pontosTotal)}` : '—'}
                  </span>
                  {resumoAtual && (
                    <span className="text-xs sm:text-sm font-black text-emerald-300">pontos</span>
                  )}
                </div>
              </div>
            </div>

            {resumoAtual ? (
              <div className="flex items-center gap-2.5">
                <div className="text-right tabular-nums">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Variação
                  </div>
                  <VariacaoBadge valor={resumoAtual.variacaoPatrimonio} />
                </div>
                <button
                  type="button"
                  onClick={() => onVerRodada(resumoAtual.rodada)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-extrabold text-white transition-colors"
                >
                  Detalhes
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onIrParaEscalacao}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-3.5 py-2 text-xs font-black text-slate-950 transition-colors"
              >
                Montar time
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Campinho tático (mesmas dimensões e proporções do campinho da Escalação) */}
          <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-emerald-400/35 varzea-pitch p-2 xs:p-3 sm:p-5 3xl:p-6 shadow-2xl">
            {/* Marcações do gramado */}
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

            <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-400/40 backdrop-blur-sm">
                {resumoAtual ? `Rodada ${resumoAtual.rodada}` : `Rodada ${rodadaAtual}`} •{' '}
                {escalacaoExibida.formacao}
              </span>
              {resumoAtual && resumoAtual.substituicoes.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200 ring-1 ring-emerald-400/35">
                  <Repeat2 className="h-3 w-3" />
                  {resumoAtual.substituicoes.length} substituição(ões) do banco
                </span>
              )}
            </div>

            {/* Linhas táticas: ATA -> MEI -> DEF -> GOL */}
            <div className="relative z-10 flex flex-col justify-between gap-3 xs:gap-4 sm:gap-5 3xl:gap-6 py-1">
              {linhasCampo.map((pos) => {
                const totalVagas = formacaoCfg.vagas[pos];
                const escalados = titularesPorPosicao[pos];
                const slotsLinha: Array<number | undefined> =
                  pos === 'DEF'
                    ? distribuirDefensoresNosSlots(escalados, totalVagas, jogadoresPorId)
                    : Array.from({ length: totalVagas }, (_, i) => escalados[i]);
                const linhaDensa = totalVagas >= 5;

                return (
                  <div
                    key={pos}
                    className={`flex items-stretch justify-center rounded-2xl p-1 sm:p-1.5 ${
                      linhaDensa ? 'gap-1 xs:gap-1.5 sm:gap-2.5' : 'gap-1.5 xs:gap-2 sm:gap-3'
                    }`}
                  >
                    {slotsLinha.map((idTit, idx) => {
                      const sub = idTit !== undefined ? subsPorAusente.get(idTit) : undefined;
                      const idExibido = sub ? sub.idReservaEntrou : idTit;
                      const jog = idExibido !== undefined ? jogadoresPorId.get(idExibido) : undefined;

                      const larguraVaga = linhaDensa
                        ? 'flex-1 min-w-0 max-w-[116px] sm:max-w-[126px] 3xl:max-w-[152px]'
                        : totalVagas === 4
                          ? 'flex-1 min-w-0 max-w-[114px] sm:max-w-[128px] 3xl:max-w-[154px]'
                          : 'w-[clamp(76px,26vw,116px)] sm:w-[118px] 3xl:w-[148px]';

                      if (!jog) {
                        return (
                          <div
                            key={`${pos}-vazio-${idx}`}
                            className={`flex ${larguraVaga} flex-col items-center justify-center rounded-xl sm:rounded-2xl border-2 border-dashed border-white/30 bg-black/30 px-1 sm:px-2 py-2.5 sm:py-3 text-center`}
                          >
                            <PosicaoBadge pos={pos} />
                            <span className="mt-1 text-[10px] font-semibold text-slate-400">
                              Sem jogador
                            </span>
                          </div>
                        );
                      }

                      const pont = dadosRodada?.pontuacoesJogadores[jog.id];
                      const stats = dadosRodada?.estatisticasJogadores[jog.id];
                      const idClube =
                        stats?.idClube ?? clubesAtuaisJogadores[jog.id] ?? jog.idClubeInicial;
                      const clube = clubesPorId.get(idClube);
                      const jogou = Boolean(pont?.jogou);
                      const pts = sub ? sub.pontosReserva : jogou ? (pont?.total ?? 0) : 0;
                      const variacaoJog = resumoAtual?.valorizacoesJogadores[jog.id]?.variacao ?? 0;

                      return (
                        <button
                          key={`${pos}-${jog.id}-${idx}`}
                          type="button"
                          onClick={() => onAbrirFichaJogador(jog.id)}
                          className={`group relative flex ${larguraVaga} flex-col items-center rounded-xl sm:rounded-2xl bg-slate-950/90 p-1.5 sm:p-2 3xl:p-2.5 text-center shadow-lg ring-1 backdrop-blur-sm transition-transform hover:scale-[1.03] ${
                            sub
                              ? 'ring-amber-400/60'
                              : 'ring-white/20 hover:ring-emerald-400/55'
                          }`}
                        >
                          {sub && (
                            <span className="mb-1 inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-black uppercase text-amber-300">
                              <Repeat2 className="h-2.5 w-2.5" />
                              Banco
                            </span>
                          )}

                          {/* Foto + Balão de pontuação e valorização/desvalorização */}
                          <div className="flex items-center justify-center gap-1 w-full">
                            <PersonAvatar
                              nome={jog.nome}
                              urlFoto={jog.urlFoto}
                              clube={clube}
                              size={linhaDensa ? 'xs' : 'sm'}
                            />
                            {resumoAtual ? (
                              <div
                                title={`Pontuação: ${pts > 0 ? '+' : ''}${formatarPts(pts)} pts • Valorização: ${variacaoJog > 0 ? '+' : ''}${formatarPts(variacaoJog)}`}
                                className="relative flex flex-col items-center justify-center rounded-xl border border-white/15 bg-black/70 px-1.5 py-0.5 shadow-md tabular-nums leading-tight"
                              >
                                <span
                                  className={`text-[10px] sm:text-[11px] font-black ${
                                    !(jogou || sub)
                                      ? 'text-slate-400'
                                      : pts > 0
                                        ? 'text-emerald-300'
                                        : pts < 0
                                          ? 'text-rose-300'
                                          : 'text-slate-200'
                                  }`}
                                >
                                  {jogou || sub
                                    ? pts > 0
                                      ? `+${formatarPts(pts)}`
                                      : formatarPts(pts)
                                    : '0,00'}
                                </span>
                                <span
                                  className={`text-[8px] sm:text-[9px] font-extrabold ${
                                    variacaoJog > 0
                                      ? 'text-emerald-400'
                                      : variacaoJog < 0
                                        ? 'text-rose-400'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {variacaoJog > 0
                                    ? `▲+${formatarPts(variacaoJog)}`
                                    : variacaoJog < 0
                                      ? `▼${formatarPts(variacaoJog)}`
                                      : '0,00'}
                                </span>
                              </div>
                            ) : (
                              <span className="inline-flex items-center justify-center rounded-lg bg-white/10 px-1.5 py-1 text-[10px] font-bold text-slate-300">
                                —
                              </span>
                            )}
                          </div>

                          <div
                            className={`mt-1 sm:mt-1.5 w-full truncate font-extrabold text-white ${
                              linhaDensa
                                ? 'text-[9px] xs:text-[10px] sm:text-[11px]'
                                : 'text-[10px] sm:text-[11px]'
                            }`}
                          >
                            {nomeCurto(jog.nome)}
                          </div>
                          <div className="mt-0.5 flex items-center justify-center gap-1 max-w-full">
                            <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                            {resumoAtual && !jogou && !sub ? (
                              <span className="text-[8px] sm:text-[9px] font-bold text-slate-400">
                                Ausente
                              </span>
                            ) : (
                              <span className="hidden sm:inline truncate text-[9px] font-medium text-slate-300">
                                {clube?.sigla ?? clube?.nome}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Rodapé do campinho: Técnico + Banco de reservas */}
            <div className="relative z-10 mt-3 sm:mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2 border-t border-white/15 pt-3">
              {/* Técnico */}
              <div className="sm:col-span-6 rounded-xl bg-black/45 p-2.5 border border-purple-400/25">
                <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300/80 mb-1">
                  Técnico
                </div>
                {tecEscalado ? (
                  <button
                    type="button"
                    onClick={() => onAbrirFichaTecnico(tecEscalado.id)}
                    className="flex w-full items-center justify-between gap-2 text-left hover:opacity-90"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PersonAvatar
                        nome={tecEscalado.nome}
                        urlFoto={tecEscalado.urlFoto}
                        clube={clubesPorId.get(
                          pontTecRodada?.idClube ??
                            clubesAtuaisTecnicos[tecEscalado.id] ??
                            tecEscalado.idClubeInicial
                        )}
                        size="xs"
                      />
                      <span className="truncate text-xs font-extrabold text-white">
                        {nomeCurto(tecEscalado.nome)}
                      </span>
                    </div>
                    {resumoAtual ? (
                      <div className="shrink-0 flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-2 py-0.5 tabular-nums">
                        <span
                          className={`text-xs font-black ${
                            !pontTecRodada
                              ? 'text-slate-400'
                              : resumoAtual.pontosTecnico > 0
                                ? 'text-emerald-300'
                                : resumoAtual.pontosTecnico < 0
                                  ? 'text-rose-300'
                                  : 'text-slate-200'
                          }`}
                        >
                          {resumoAtual.pontosTecnico > 0
                            ? `+${formatarPts(resumoAtual.pontosTecnico)}`
                            : formatarPts(resumoAtual.pontosTecnico)}
                        </span>
                        {resumoAtual.valorizacaoTecnico && (
                          <span
                            className={`text-[10px] font-extrabold ${
                              resumoAtual.valorizacaoTecnico.variacao > 0
                                ? 'text-emerald-400'
                                : resumoAtual.valorizacaoTecnico.variacao < 0
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {resumoAtual.valorizacaoTecnico.variacao > 0
                              ? `▲+${formatarPts(resumoAtual.valorizacaoTecnico.variacao)}`
                              : resumoAtual.valorizacaoTecnico.variacao < 0
                                ? `▼${formatarPts(resumoAtual.valorizacaoTecnico.variacao)}`
                                : '0,00'}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] font-bold text-slate-400">—</span>
                    )}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">Nenhum técnico escalado</span>
                )}
              </div>

              {/* Reservas */}
              <div className="sm:col-span-6 rounded-xl bg-black/45 p-2.5 border border-white/10">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Banco de reservas
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {POSICOES_ORDEM.map((pos) => {
                    const idRes = escalacaoExibida.reservas[pos];
                    const resJog = idRes !== undefined ? jogadoresPorId.get(idRes) : undefined;
                    if (!resJog) return null;
                    const entrou = idsReservasQueEntraram.has(resJog.id);
                    const pontRes = dadosRodada?.pontuacoesJogadores[resJog.id];
                    const ptsRes = pontRes?.jogou ? pontRes.total : 0;
                    const varRes = resumoAtual?.valorizacoesJogadores[resJog.id]?.variacao ?? 0;
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => onAbrirFichaJogador(resJog.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                          entrou
                            ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <PosicaoBadge pos={pos} />
                        <span className="max-w-[78px] truncate">{nomeCurto(resJog.nome)}</span>
                        {resumoAtual && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-black/50 px-1.5 py-0.5 tabular-nums">
                            <span className="font-black text-emerald-300">
                              {pontRes?.jogou
                                ? ptsRes > 0
                                  ? `+${formatarPts(ptsRes)}`
                                  : formatarPts(ptsRes)
                                : '—'}
                            </span>
                            {pontRes?.jogou && (
                              <span
                                className={`text-[9px] font-extrabold ${
                                  varRes > 0
                                    ? 'text-emerald-400'
                                    : varRes < 0
                                      ? 'text-rose-400'
                                      : 'text-slate-400'
                                }`}
                              >
                                {varRes > 0
                                  ? `▲+${formatarPts(varRes)}`
                                  : varRes < 0
                                    ? `▼${formatarPts(varRes)}`
                                    : '0,00'}
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {Object.keys(escalacaoExibida.reservas).length === 0 && (
                    <span className="text-[11px] text-slate-500">Sem reservas escalados</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA: Destaques da sua escalação */}
        <div className="lg:col-span-6 space-y-4">
          {!resumoAtual || !analise ? (
            <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 ring-1 ring-emerald-400/30">
                <Sparkles className="h-6 w-6 text-emerald-300" />
              </div>
              <h3 className="text-base font-black text-white">Destaques da sua escalação</h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Assim que você concluir a Rodada 1, o craque da rodada, os maiores pontuadores,
                pontos de atenção e o rendimento por setor da sua escalação aparecerão aqui.
              </p>
              <button
                type="button"
                onClick={onIrParaEscalacao}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-4 py-2.5 text-xs font-black text-slate-950 transition-colors"
              >
                <Shield className="h-4 w-4" />
                Ir para Escalação
              </button>
            </div>
          ) : (
            <>
              {/* Craque da Rodada (MVP) */}
              {craqueRodada && (
                <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/40 via-slate-900/95 to-emerald-950/40 p-4 shadow-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                      <Flame className="h-4 w-4" />
                      Craque da sua escalação
                    </span>
                    <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                      Rodada {resumoAtual.rodada}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      craqueRodada.tipo === 'jogador'
                        ? onAbrirFichaJogador(craqueRodada.id)
                        : onAbrirFichaTecnico(craqueRodada.id)
                    }
                    className="flex w-full items-center justify-between gap-3 rounded-xl bg-black/30 p-3 text-left hover:bg-black/45 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PersonAvatar
                        nome={craqueRodada.nome}
                        urlFoto={craqueRodada.urlFoto}
                        clube={clubesPorId.get(craqueRodada.idClube)}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <PosicaoBadge
                            pos={
                              craqueRodada.tipo === 'tecnico'
                                ? 'TEC'
                                : (craqueRodada.posicao as Posicao)
                            }
                          />
                          <span className="truncate text-sm sm:text-base font-black text-white">
                            {craqueRodada.nome}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-slate-300">
                          {clubesPorId.get(craqueRodada.idClube)?.nome}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-amber-200/85">
                          {craqueRodada.motivo}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <div className="rounded-xl bg-emerald-500/25 px-3 py-1.5 text-base sm:text-lg font-black text-emerald-200 ring-1 ring-emerald-400/45">
                        +{formatarPts(craqueRodada.pontos)}
                      </div>
                      <div className="mt-1">
                        <VariacaoBadge valor={craqueRodada.variacaoPreco} />
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {/* Maiores Pontuadores */}
              <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 space-y-3">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  Destaques da escalação
                </h3>

                <div className="space-y-2">
                  {analise.positivos.slice(0, 4).map((item, idx) => (
                    <button
                      key={`${item.tipo}-${item.id}-${idx}`}
                      type="button"
                      onClick={() =>
                        item.tipo === 'jogador'
                          ? onAbrirFichaJogador(item.id)
                          : onAbrirFichaTecnico(item.id)
                      }
                      className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-white/5 bg-black/30 px-3 py-2 text-left hover:border-emerald-400/35 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PersonAvatar
                          nome={item.nome}
                          urlFoto={item.urlFoto}
                          clube={clubesPorId.get(item.idClube)}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-extrabold text-white">
                              {item.nome}
                            </span>
                            {item.foiReservaQueEntrou && (
                              <span className="rounded bg-amber-400/20 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                                Banco
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">{item.motivo}</div>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/55 px-2.5 py-1 tabular-nums">
                        <span className="text-xs font-black text-emerald-300">
                          {item.pontos > 0 ? `+${formatarPts(item.pontos)}` : formatarPts(item.pontos)}
                        </span>
                        <span className="text-white/20">|</span>
                        <VariacaoBadge valor={item.variacaoPreco} />
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Pontos de Atenção */}
              {analise.negativos.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 space-y-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <TrendingDown className="h-4 w-4 text-rose-400" />
                    Pontos de atenção
                  </h3>
                  <div className="space-y-2">
                    {analise.negativos.slice(0, 3).map((item, idx) => (
                      <button
                        key={`neg-${item.tipo}-${item.id}-${idx}`}
                        type="button"
                        onClick={() =>
                          item.tipo === 'jogador'
                            ? onAbrirFichaJogador(item.id)
                            : onAbrirFichaTecnico(item.id)
                        }
                        className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-white/5 bg-black/30 px-3 py-2 text-left hover:border-rose-400/35 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PersonAvatar
                            nome={item.nome}
                            urlFoto={item.urlFoto}
                            clube={clubesPorId.get(item.idClube)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold text-white">
                              {item.nome}
                            </div>
                            <div className="truncate text-[11px] text-slate-400">{item.motivo}</div>
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/55 px-2.5 py-1 tabular-nums">
                          <span
                            className={`text-xs font-black ${
                              !item.jogou
                                ? 'text-slate-400'
                                : item.pontos > 0
                                  ? 'text-emerald-300'
                                  : item.pontos < 0
                                    ? 'text-rose-300'
                                    : 'text-slate-200'
                            }`}
                          >
                            {item.jogou ? formatarPts(item.pontos) : '0,00'}
                          </span>
                          <span className="text-white/20">|</span>
                          <VariacaoBadge valor={item.variacaoPreco} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rendimento por setor */}
              <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-white">Rendimento por setor</h3>
                  {analise.pontosSalvosPeloBanco > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <AlertTriangle className="h-3 w-3 hidden" />+{formatarPts(analise.pontosSalvosPeloBanco)}{' '}
                      pts do banco
                    </span>
                  )}
                </div>

                <div className="space-y-2 tabular-nums">
                  {analise.setores.map((setor) => {
                    const maxSetor = Math.max(
                      10,
                      ...analise.setores.map((s) => Math.abs(s.pontosTotal))
                    );
                    const pct = Math.min(100, Math.round((Math.abs(setor.pontosTotal) / maxSetor) * 100));
                    return (
                      <div key={setor.setor} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-200">
                            {setor.rotulo}{' '}
                            <span className="text-[11px] font-normal text-slate-400">
                              ({setor.quantidade})
                            </span>
                          </span>
                          <span
                            className={`font-black ${
                              setor.pontosTotal >= 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {setor.pontosTotal > 0
                              ? `+${formatarPts(setor.pontosTotal)}`
                              : formatarPts(setor.pontosTotal)}{' '}
                            pts
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            style={{ width: `${Math.max(4, pct)}%` }}
                            className={`h-full rounded-full ${
                              setor.pontosTotal >= 0 ? 'bg-emerald-400' : 'bg-rose-400'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Gráficos de evolução ao longo das rodadas */}
      {historico.length > 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-2">
            <h3 className="text-sm font-black text-white">Pontos por rodada</h3>
            <div className="overflow-x-auto pb-1">
              <div className="flex items-end gap-2 min-h-[130px] pt-4">
                {historico.map((h) => {
                  const pct = Math.max(10, Math.round((Math.abs(h.pontosTotal) / maxPts) * 85));
                  const selecionada = resumoAtual?.rodada === h.rodada;
                  return (
                    <button
                      key={h.rodada}
                      type="button"
                      onClick={() => setRodadaSelecionada(h.rodada)}
                      className="flex flex-col items-center gap-1 min-w-[32px] group"
                      title={`Rodada ${h.rodada}: ${formatarPts(h.pontosTotal)} pts`}
                    >
                      <span className="text-[10px] font-bold text-emerald-300 tabular-nums">
                        {h.pontosTotal.toFixed(0)}
                      </span>
                      <div className="flex h-20 w-5 items-end">
                        <div
                          style={{ height: `${pct}%` }}
                          className={`w-full rounded-t transition-colors ${
                            selecionada
                              ? 'bg-amber-400'
                              : 'bg-emerald-500 group-hover:bg-amber-400'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-bold ${
                          selecionada ? 'text-amber-300' : 'text-slate-400'
                        }`}
                      >
                        R{h.rodada}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-2">
            <h3 className="text-sm font-black text-white">
              Evolução do patrimônio ({APP_CONFIG.currency.plural})
            </h3>
            <svg viewBox="0 0 360 120" className="w-full h-32 sm:h-40">
              <line x1="0" y1="100" x2="360" y2="100" stroke="rgba(255,255,255,0.1)" />
              <polyline
                fill="none"
                stroke="#FACC15"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={[
                  { r: 0, v: APP_CONFIG.season.initialBudget },
                  ...historico.map((h) => ({ r: h.rodada, v: h.patrimonioDepois })),
                ]
                  .map((pt, idx, arr) => {
                    const x = arr.length <= 1 ? 10 : 12 + (idx / (arr.length - 1)) * 336;
                    const range = Math.max(1, maxPat - minPat);
                    const y = 104 - ((pt.v - minPat) / range) * 86;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ')}
              />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
