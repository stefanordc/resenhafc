import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Lock,
  Shield,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  POSICOES_ORDEM,
  filtrarRodadasVisiveisAdversario,
  type Clube,
  type DadosRodadaRevelada,
  type FormacaoId,
  type JogadorCatalogo,
  type MembroLiga,
  type Posicao,
  type RodadaHistoricoAdversario,
  type TecnicoCatalogo,
} from '../engine';
import { distribuirDefensoresNosSlots } from '../engine/editorHelpers';
import { PersonAvatar, PosicaoBadge } from './BrandMark';
import {
  FullKitPreview,
  TeamCrestSvg,
  type FormatoUniformeId,
  type PatrocinadorId,
} from './TeamKitAssets';

interface OpponentTeamModalProps {
  membro: MembroLiga;
  usuarioLogadoId: string;
  rodadaAtual: number;
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  clubesPorId: Map<number, Clube>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
  onClose: () => void;
}

interface RespostaHistoricoAdversario {
  ok: boolean;
  rodadaAtual: number;
  mercadoAbertoRodadaAtual: boolean;
  fechamentoMercadoMinutosAntes: number;
  time: MembroLiga;
  rodadas: RodadaHistoricoAdversario[];
}

function formatarPts(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

function nomeCurto(nome: string): string {
  const p = nome.trim().split(/\s+/);
  if (p.length <= 2) return nome;
  return `${p[0]} ${p[p.length - 1]}`;
}

export function OpponentTeamModal({
  membro,
  usuarioLogadoId,
  rodadaAtual,
  rodadasReveladas,
  clubesPorId,
  jogadoresPorId,
  tecnicosPorId,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
  onClose,
}: OpponentTeamModalProps) {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [dadosApi, setDadosApi] = useState<RespostaHistoricoAdversario | null>(null);
  const [rodadaSelecionada, setRodadaSelecionada] = useState<number | null>(null);

  useEffect(() => {
    let cancelado = false;
    setCarregando(true);
    setErro(null);
    void (async () => {
      try {
        const resp = await fetch(
          `/api/times/${encodeURIComponent(membro.usuarioId)}/historico?solicitanteId=${encodeURIComponent(usuarioLogadoId)}&temporada=${APP_CONFIG.season.year}`
        );
        if (!resp.ok) {
          throw new Error('Não foi possível carregar o histórico deste time.');
        }
        const data = (await resp.json()) as RespostaHistoricoAdversario;
        if (cancelado) return;
        setDadosApi(data);
        const rodadasSeguras = filtrarRodadasVisiveisAdversario(
          data.rodadas ?? [],
          data.rodadaAtual ?? rodadaAtual,
          !data.mercadoAbertoRodadaAtual
        );
        if (rodadasSeguras.length > 0) {
          setRodadaSelecionada(rodadasSeguras[rodadasSeguras.length - 1]!.rodada);
        } else {
          setRodadaSelecionada(null);
        }
      } catch (err) {
        if (cancelado) return;
        setErro(
          err instanceof Error ? err.message : 'Não foi possível carregar o histórico deste time.'
        );
      } finally {
        if (!cancelado) setCarregando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [membro.usuarioId, usuarioLogadoId, rodadaAtual]);

  const timePerfil = dadosApi?.time ?? membro;
  const rodadaAtivaRef = dadosApi?.rodadaAtual ?? rodadaAtual;
  const mercadoAberto = dadosApi?.mercadoAbertoRodadaAtual ?? true;
  const ehProprioTime = membro.usuarioId === usuarioLogadoId;

  const rodadasVisiveis = useMemo(() => {
    const brutas = dadosApi?.rodadas ?? [];
    return filtrarRodadasVisiveisAdversario(brutas, rodadaAtivaRef, !mercadoAberto);
  }, [dadosApi, rodadaAtivaRef, mercadoAberto]);

  const rodadaObj = useMemo(() => {
    if (rodadasVisiveis.length === 0) return null;
    return (
      rodadasVisiveis.find((r) => r.rodada === rodadaSelecionada) ??
      rodadasVisiveis[rodadasVisiveis.length - 1] ??
      null
    );
  }, [rodadasVisiveis, rodadaSelecionada]);

  const indiceAtual = rodadaObj
    ? rodadasVisiveis.findIndex((r) => r.rodada === rodadaObj.rodada)
    : -1;

  const dadosRodadaRevelada = rodadaObj ? rodadasReveladas[rodadaObj.rodada] : undefined;

  const somaTotal = useMemo(() => {
    if (rodadasVisiveis.length === 0) return timePerfil.pontosTotaisTemporada;
    return Math.round(rodadasVisiveis.reduce((acc, r) => acc + r.pontosTotal, 0) * 100) / 100;
  }, [rodadasVisiveis, timePerfil.pontosTotaisTemporada]);

  const mediaPontos = useMemo(() => {
    const disputadas = rodadasVisiveis.filter((r) => r.titulares.length > 0);
    if (disputadas.length === 0) return 0;
    return (
      Math.round(
        (disputadas.reduce((acc, r) => acc + r.pontosTotal, 0) / disputadas.length) * 100
      ) / 100
    );
  }, [rodadasVisiveis]);

  // Agrupa os titulares por posição para desenhar o campinho
  const campinhoInfo = useMemo(() => {
    if (!rodadaObj || rodadaObj.titulares.length === 0) return null;
    const formacaoId = (
      rodadaObj.formacao in FORMACOES ? rodadaObj.formacao : '4-3-3'
    ) as FormacaoId;
    const vagas = FORMACOES[formacaoId].vagas;

    const detalhesMap = new Map(
      (rodadaObj.titularesDetalhes ?? []).map((d) => [d.id, d])
    );

    const porPos: Record<Posicao, number[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
    for (const id of rodadaObj.titulares) {
      const j = jogadoresPorId.get(id);
      let pos: Posicao = j?.posicao ?? 'MEI';
      if (!j) {
        const detPos = detalhesMap.get(id)?.posicao;
        if (detPos === 'GOL' || detPos === 'DEF' || detPos === 'MEI' || detPos === 'ATA') {
          pos = detPos;
        } else if (detPos === 'LAT' || detPos === 'ZAG') {
          pos = 'DEF';
        } else if (detPos === 'VOL') {
          pos = 'MEI';
        }
      }
      porPos[pos].push(id);
    }

    const defOrdenados = distribuirDefensoresNosSlots(
      porPos.DEF,
      vagas.DEF,
      jogadoresPorId
    ).filter((x): x is number => typeof x === 'number');

    return {
      formacaoId,
      linhas: [
        { pos: 'ATA' as Posicao, ids: porPos.ATA },
        { pos: 'MEI' as Posicao, ids: porPos.MEI },
        { pos: 'DEF' as Posicao, ids: defOrdenados.length > 0 ? defOrdenados : porPos.DEF },
        { pos: 'GOL' as Posicao, ids: porPos.GOL },
      ],
      detalhesMap,
    };
  }, [rodadaObj, jogadoresPorId]);

  const corP = timePerfil.uniformeCorPrimaria || '#16803C';
  const corS = timePerfil.uniformeCorSecundaria || '#EAB308';
  const corG = timePerfil.uniformeCorGola || corS;
  const corC = timePerfil.uniformeCorCalcao || corP;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-3xl border border-emerald-500/30 bg-[#081512] shadow-2xl"
      >
        {/* Cabeçalho do time adversário */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-[#081512]/95 px-4 sm:px-6 py-4 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden xs:block shrink-0">
              <FullKitPreview
                formato={(timePerfil.uniformeFormato || 'listrada_vertical') as FormatoUniformeId}
                corPrimaria={corP}
                corSecundaria={corS}
                corGola={corG}
                corCalcao={corC}
                escudoModelo={timePerfil.escudoModelo}
                sigla={timePerfil.siglaTime}
                patrocinadorId={(timePerfil.patrocinadorId || 'nenhum') as PatrocinadorId}
                className="h-14 w-12"
              />
            </div>
            <TeamCrestSvg
              modelo={timePerfil.escudoModelo}
              sigla={timePerfil.siglaTime}
              corPrimaria={corP}
              corSecundaria={corS}
              className="h-11 w-10 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-lg sm:text-xl font-black text-white">
                  {timePerfil.nomeTime}
                </h2>
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                  {timePerfil.siglaTime}
                </span>
                {ehProprioTime && (
                  <span className="rounded-md bg-[#16E57D]/25 px-1.5 py-0.5 text-[10px] font-black uppercase text-[#16E57D]">
                    Seu time
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-400">
                Técnico: <strong className="text-slate-200">{timePerfil.nome}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar histórico do time"
            className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {/* Cards de resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pontuação total
              </div>
              <div className="mt-1 text-2xl font-black text-emerald-300">
                {formatarPts(somaTotal)} pts
              </div>
              <div className="text-[11px] text-slate-400">
                {rodadasVisiveis.length}{' '}
                {rodadasVisiveis.length === 1 ? 'rodada fechada' : 'rodadas fechadas'}
              </div>
            </div>

            <div className="rounded-2xl border border-sky-500/20 bg-slate-900/80 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Média por rodada jogada
              </div>
              <div className="mt-1 text-2xl font-black text-sky-300">
                {formatarPts(mediaPontos)} pts
              </div>
              <div className="text-[11px] text-slate-400">Apenas rodadas escaladas</div>
            </div>

            <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Patrimônio atual
              </div>
              <div className="mt-1 text-2xl font-black text-amber-300">
                {formatCurrency(timePerfil.patrimonioAtual)}
              </div>
              <div className="text-[11px] text-slate-400">
                Rodada {Math.min(rodadaAtivaRef, APP_CONFIG.season.totalRounds)} em aberto
              </div>
            </div>
          </div>

          {/* Aviso de privacidade sobre a rodada aberta */}
          {mercadoAberto && rodadaAtivaRef <= APP_CONFIG.season.totalRounds && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-950/30 px-4 py-3 text-xs text-amber-100">
              <Lock className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <strong className="text-amber-200">
                  Escalação da Rodada {rodadaAtivaRef} oculta:
                </strong>{' '}
                a escalação da rodada em aberto não pode ser visualizada pelos adversários antes do
                fechamento do mercado (1h antes do primeiro jogo). Assim que o mercado fechar, você
                poderá acompanhar a escalação e a pontuação parcial.
              </div>
            </div>
          )}

          {carregando ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
              Carregando histórico do time...
            </div>
          ) : erro ? (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-950/35 p-4 text-center text-sm text-rose-200">
              {erro}
            </div>
          ) : rodadasVisiveis.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/25 p-8 text-center space-y-2">
              <Clock className="h-8 w-8 text-slate-400 mx-auto" />
              <div className="text-sm font-black text-white">
                Nenhuma rodada fechada disponível ainda
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Assim que a primeira rodada for fechada, você poderá consultar aqui o histórico
                completo de pontuações e escalações deste time.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Seletor de rodadas fechadas + gráfico/tira de pontuações */}
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-300" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                      Histórico por rodada (fechadas)
                    </span>
                  </div>

                  {rodadaObj && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={indiceAtual <= 0}
                        onClick={() => {
                          if (indiceAtual > 0) {
                            setRodadaSelecionada(rodadasVisiveis[indiceAtual - 1]!.rodada);
                          }
                        }}
                        aria-label="Rodada anterior"
                        className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 disabled:opacity-35"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="rounded-lg bg-emerald-500/15 px-3 py-1 text-xs font-black text-emerald-200 ring-1 ring-emerald-400/30">
                        Rodada {rodadaObj.rodada}
                      </span>
                      <button
                        type="button"
                        disabled={indiceAtual >= rodadasVisiveis.length - 1}
                        onClick={() => {
                          if (indiceAtual >= 0 && indiceAtual < rodadasVisiveis.length - 1) {
                            setRodadaSelecionada(rodadasVisiveis[indiceAtual + 1]!.rodada);
                          }
                        }}
                        aria-label="Próxima rodada"
                        className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 disabled:opacity-35"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Pills de cada rodada fechada */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 tabular-nums">
                  {rodadasVisiveis.map((r) => {
                    const ativa = rodadaObj?.rodada === r.rodada;
                    return (
                      <button
                        key={r.rodada}
                        type="button"
                        onClick={() => setRodadaSelecionada(r.rodada)}
                        className={`shrink-0 rounded-xl border px-3 py-1.5 text-left transition-all ${
                          ativa
                            ? 'border-[#16E57D] bg-emerald-950/60 ring-1 ring-[#16E57D]/45'
                            : 'border-white/10 bg-black/35 hover:border-white/25'
                        }`}
                      >
                        <div className="text-[10px] font-bold text-slate-400">R{r.rodada}</div>
                        <div
                          className={`text-xs font-black ${
                            r.pontosTotal > 0
                              ? 'text-emerald-300'
                              : r.pontosTotal < 0
                                ? 'text-rose-300'
                                : 'text-slate-400'
                          }`}
                        >
                          {formatarPts(r.pontosTotal)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campinho da rodada selecionada */}
              {rodadaObj && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 tabular-nums">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-white">
                        Rodada {rodadaObj.rodada}
                      </span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                        {rodadaObj.formacao}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="text-slate-400">
                        Patrimônio:{' '}
                        <strong className="text-amber-300">
                          {formatCurrency(rodadaObj.patrimonio)}
                        </strong>
                      </span>
                      <span className="rounded-xl bg-emerald-500/20 px-3 py-1 text-sm font-black text-emerald-300 ring-1 ring-emerald-400/35">
                        {formatarPts(rodadaObj.pontosTotal)} pts
                      </span>
                    </div>
                  </div>

                  {!campinhoInfo ? (
                    <div className="rounded-3xl border border-dashed border-white/15 bg-black/30 p-8 text-center space-y-1.5">
                      <Shield className="h-8 w-8 text-slate-500 mx-auto" />
                      <div className="text-sm font-black text-slate-200">
                        Sem escalação registrada na Rodada {rodadaObj.rodada}
                      </div>
                      <p className="text-xs text-slate-400">
                        Este time não escalou jogadores nesta rodada (0,00 pts).
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="relative overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-b from-[#0E4A29] via-[#0B3C21] to-[#082E19] p-3.5 sm:p-5 shadow-2xl">
                        {/* Marcações sutis do gramado */}
                        <div className="pointer-events-none absolute inset-3 rounded-2xl border border-white/12" />
                        <div className="pointer-events-none absolute left-3 right-3 top-1/2 h-px bg-white/12" />
                        <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/12" />

                        <div className="relative z-10 space-y-3.5 sm:space-y-4">
                          {campinhoInfo.linhas.map((linha) => (
                            <div
                              key={linha.pos}
                              className="flex flex-wrap items-center justify-center gap-2 sm:gap-3"
                            >
                              {linha.ids.map((idJog) => {
                                const jog = jogadoresPorId.get(idJog);
                                const det = campinhoInfo.detalhesMap.get(idJog);
                                const statRod = dadosRodadaRevelada?.estatisticasJogadores[idJog];
                                const pontRod = dadosRodadaRevelada?.pontuacoesJogadores[idJog];
                                const clube = clubesPorId.get(
                                  statRod?.idClube ?? jog?.idClubeInicial ?? 0
                                );
                                const nomeExib = jog?.nome ?? det?.nome ?? `Jogador #${idJog}`;
                                const posExib =
                                  jog?.posicaoDetalhada ?? jog?.posicao ?? linha.pos;
                                const pts = pontRod?.jogou ? pontRod.total : null;

                                return (
                                  <button
                                    key={idJog}
                                    type="button"
                                    onClick={() => onAbrirFichaJogador(idJog)}
                                    className="group w-[98px] sm:w-[116px] rounded-2xl border border-white/15 bg-[#071612]/90 p-2 text-center shadow-lg hover:border-emerald-400/60 transition-all"
                                  >
                                    <div className="flex items-center justify-center gap-1.5">
                                      <PersonAvatar
                                        nome={nomeExib}
                                        urlFoto={jog?.urlFoto ?? null}
                                        clube={clube}
                                        size="sm"
                                      />
                                      <span
                                        className={`rounded-lg px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                                          pts === null
                                            ? 'bg-slate-800 text-slate-400'
                                            : pts >= 0
                                              ? 'bg-emerald-500/20 text-emerald-300'
                                              : 'bg-rose-500/20 text-rose-300'
                                        }`}
                                      >
                                        {pts !== null
                                          ? `${pts >= 0 ? '+' : ''}${formatarPts(pts)}`
                                          : '0,00'}
                                      </span>
                                    </div>
                                    <div className="mt-1.5 truncate text-[11px] font-extrabold text-white group-hover:text-emerald-300">
                                      {nomeCurto(nomeExib)}
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-center gap-1">
                                      <PosicaoBadge pos={posExib} />
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          ))}

                          {/* Técnico */}
                          {rodadaObj.idTecnico !== null && (
                            <div className="pt-1">
                              {(() => {
                                const tec = tecnicosPorId.get(rodadaObj.idTecnico!);
                                const pontTec =
                                  dadosRodadaRevelada?.pontuacoesTecnicos[rodadaObj.idTecnico!];
                                const clubeTec = clubesPorId.get(
                                  pontTec?.idClube ?? tec?.idClubeInicial ?? 0
                                );
                                const nomeTec =
                                  tec?.nome ?? rodadaObj.nomeTecnico ?? 'Técnico';
                                return (
                                  <button
                                    type="button"
                                    onClick={() => onAbrirFichaTecnico(rodadaObj.idTecnico!)}
                                    className="w-full flex items-center justify-between gap-3 rounded-2xl border border-purple-400/30 bg-[#0A141A]/90 px-3.5 py-2.5 text-left hover:border-purple-400/60 transition-colors"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <PosicaoBadge pos="TEC" />
                                      <PersonAvatar
                                        nome={nomeTec}
                                        urlFoto={tec?.urlFoto ?? null}
                                        clube={clubeTec}
                                        size="xs"
                                      />
                                      <div className="min-w-0">
                                        <div className="truncate text-xs font-extrabold text-white">
                                          {nomeTec}
                                        </div>
                                        {clubeTec && (
                                          <div className="truncate text-[10px] text-slate-400">
                                            {clubeTec.nome}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    <span
                                      className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-black tabular-nums ${
                                        rodadaObj.pontosTecnico >= 0
                                          ? 'bg-purple-500/20 text-purple-200'
                                          : 'bg-rose-500/20 text-rose-300'
                                      }`}
                                    >
                                      {rodadaObj.pontosTecnico >= 0 ? '+' : ''}
                                      {formatarPts(rodadaObj.pontosTecnico)}
                                    </span>
                                  </button>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Banco de reservas daquela rodada (se houver) */}
                      {Object.keys(rodadaObj.reservas ?? {}).length > 0 && (
                        <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-3.5 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-black text-slate-300">
                            <Users className="h-3.5 w-3.5 text-emerald-400" />
                            Banco de reservas na Rodada {rodadaObj.rodada}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {POSICOES_ORDEM.map((pos) => {
                              const idRes = rodadaObj.reservas?.[pos];
                              if (typeof idRes !== 'number') return null;
                              const jog = jogadoresPorId.get(idRes);
                              const pontRod = dadosRodadaRevelada?.pontuacoesJogadores[idRes];
                              const clube = clubesPorId.get(
                                dadosRodadaRevelada?.estatisticasJogadores[idRes]?.idClube ??
                                  jog?.idClubeInicial ??
                                  0
                              );
                              return (
                                <button
                                  key={pos}
                                  type="button"
                                  onClick={() => onAbrirFichaJogador(idRes)}
                                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/35 p-2 text-left hover:border-emerald-400/40"
                                >
                                  <PersonAvatar
                                    nome={jog?.nome ?? `#${idRes}`}
                                    urlFoto={jog?.urlFoto ?? null}
                                    clube={clube}
                                    size="xs"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-[11px] font-bold text-white">
                                      {nomeCurto(jog?.nome ?? `Jogador #${idRes}`)}
                                    </div>
                                    <div className="text-[10px] text-slate-400 tabular-nums">
                                      {pos} •{' '}
                                      {pontRod?.jogou ? `${formatarPts(pontRod.total)} pts` : '—'}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
