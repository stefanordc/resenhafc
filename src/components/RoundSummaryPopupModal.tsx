import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  type Clube,
  type DadosRodadaRevelada,
  type FormacaoId,
  type JogadorCatalogo,
  type Posicao,
  type TecnicoCatalogo,
} from '../engine';
import { distribuirDefensoresNosSlots } from '../engine/editorHelpers';
import type { HistoricoRodadaSalvo } from '../state/gameStore';
import { PersonAvatar, PosicaoBadge } from './BrandMark';

interface RoundSummaryPopupModalProps {
  resumo: HistoricoRodadaSalvo;
  dadosRodada?: DadosRodadaRevelada;
  proximaRodada: number;
  clubesPorId: Map<number, Clube>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
  onVerDetalhesRodada: (rodada: number) => void;
  onIrParaEscalacao: () => void;
  onClose: () => void;
}

interface HoverAlvoPopup {
  tipo: 'jogador' | 'tecnico';
  id: number;
  rect: { top: number; bottom: number; left: number; width: number };
}

function formatarPts(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

function nomeCurto(nome: string): string {
  const p = nome.trim().split(/\s+/);
  if (p.length <= 2) return nome;
  return `${p[0]} ${p[p.length - 1]}`;
}

function classeCorPontos(pts: number, jogou = true): string {
  if (!jogou) return 'bg-slate-800/80 text-slate-400 ring-white/10';
  if (pts >= 10) return 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40';
  if (pts > 0) return 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/30';
  if (pts < 0) return 'bg-rose-500/20 text-rose-300 ring-rose-400/40';
  return 'bg-slate-700/60 text-slate-200 ring-white/15';
}

export function RoundSummaryPopupModal({
  resumo,
  dadosRodada,
  proximaRodada,
  clubesPorId,
  jogadoresPorId,
  tecnicosPorId,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
  onVerDetalhesRodada,
  onIrParaEscalacao,
  onClose,
}: RoundSummaryPopupModalProps) {
  const [hoverAlvo, setHoverAlvo] = useState<HoverAlvoPopup | null>(null);
  const [dadosLocal, setDadosLocal] = useState<DadosRodadaRevelada | undefined>(dadosRodada);

  useEffect(() => {
    if (dadosRodada) {
      setDadosLocal(dadosRodada);
      return;
    }
    let cancelado = false;
    void (async () => {
      try {
        const resp = await fetch(
          `/data/rodadas/rodada-${String(resumo.rodada).padStart(2, '0')}.json`
        );
        if (!resp.ok) return;
        const payload = (await resp.json()) as DadosRodadaRevelada;
        if (!cancelado) setDadosLocal(payload);
      } catch {
        // Silencioso
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [dadosRodada, resumo.rodada]);

  const dadosRod = dadosRodada ?? dadosLocal;

  const abrirHover = (tipo: 'jogador' | 'tecnico', id: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setHoverAlvo({
      tipo,
      id,
      rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width },
    });
  };
  const fecharHover = () => setHoverAlvo(null);

  // Aplica substituições de reservas para exibir quem efetivamente pontuou no campinho
  const mapaSubstituicao = useMemo(() => {
    const map = new Map<number, number>();
    for (const sub of resumo.substituicoes) {
      map.set(sub.idTitularAusente, sub.idReservaEntrou);
    }
    return map;
  }, [resumo.substituicoes]);

  const campinhoInfo = useMemo(() => {
    if (resumo.escalacao.titulares.length === 0) return null;
    const formacaoId = (
      resumo.escalacao.formacao in FORMACOES ? resumo.escalacao.formacao : '4-3-3'
    ) as FormacaoId;
    const vagas = FORMACOES[formacaoId].vagas;

    const efetivos = resumo.escalacao.titulares.map((idTit) => ({
      idExibido: mapaSubstituicao.get(idTit) ?? idTit,
      veioDoBanco: mapaSubstituicao.has(idTit),
    }));

    const porPos: Record<Posicao, Array<{ idExibido: number; veioDoBanco: boolean }>> = {
      GOL: [],
      DEF: [],
      MEI: [],
      ATA: [],
    };
    for (const item of efetivos) {
      const pos: Posicao = jogadoresPorId.get(item.idExibido)?.posicao ?? 'MEI';
      porPos[pos].push(item);
    }

    const defIdsOrdenados = distribuirDefensoresNosSlots(
      porPos.DEF.map((d) => d.idExibido),
      vagas.DEF,
      jogadoresPorId
    ).filter((x): x is number => typeof x === 'number');

    const defPorId = new Map(porPos.DEF.map((d) => [d.idExibido, d]));
    const defFinal =
      defIdsOrdenados.length > 0
        ? defIdsOrdenados.map((id) => defPorId.get(id) ?? { idExibido: id, veioDoBanco: false })
        : porPos.DEF;

    return {
      formacaoId,
      linhas: [
        { pos: 'ATA' as Posicao, itens: porPos.ATA },
        { pos: 'MEI' as Posicao, itens: porPos.MEI },
        { pos: 'DEF' as Posicao, itens: defFinal },
        { pos: 'GOL' as Posicao, itens: porPos.GOL },
      ],
    };
  }, [resumo.escalacao, mapaSubstituicao, jogadoresPorId]);

  const varPat = resumo.variacaoPatrimonio;
  const temporadaFim = proximaRodada > APP_CONFIG.season.totalRounds;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onScroll={fecharHover}
        className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-3xl border border-emerald-400/35 bg-gradient-to-b from-[#081A14] via-[#071410] to-[#06100D] shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
      >
        {/* Cabeçalho do pop-up */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-[#081A14]/95 px-4 sm:px-6 py-4 backdrop-blur-md">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/35">
              <Trophy className="h-3 w-3" />
              Rodada {resumo.rodada} encerrada
            </div>
            <h2 className="mt-1 text-lg sm:text-2xl font-black text-white">
              Resultado da sua escalação
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar resumo da rodada"
            className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {/* 3 CARDS EM DESTAQUE: Pontuação, Valorização/Desvalorização e Patrimônio Atualizado */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            {/* Pontuação da rodada */}
            <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950/75 to-slate-900/90 p-4 shadow-lg">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-emerald-200/80">
                <span>Pontuação na Rodada {resumo.rodada}</span>
                <Trophy className="h-4 w-4 text-emerald-300" />
              </div>
              <div
                className={`mt-1.5 text-3xl sm:text-4xl font-black tracking-tight ${
                  resumo.pontosTotal > 0
                    ? 'text-emerald-300'
                    : resumo.pontosTotal < 0
                      ? 'text-rose-300'
                      : 'text-slate-200'
                }`}
              >
                {formatarPts(resumo.pontosTotal)}{' '}
                <span className="text-base font-extrabold opacity-80">pts</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-300">
                {resumo.escalacao.titulares.length > 0
                  ? `Formação ${resumo.escalacao.formacao}`
                  : 'Sem escalação nesta rodada'}
              </div>
            </div>

            {/* Valorização / Desvalorização */}
            <div
              className={`rounded-2xl border p-4 shadow-lg ${
                varPat > 0
                  ? 'border-emerald-400/35 bg-gradient-to-br from-emerald-950/60 to-slate-900/90'
                  : varPat < 0
                    ? 'border-rose-400/35 bg-gradient-to-br from-rose-950/60 to-slate-900/90'
                    : 'border-white/15 bg-slate-900/85'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-300">
                <span>{varPat < 0 ? 'Desvalorização' : 'Valorização'} na rodada</span>
                {varPat < 0 ? (
                  <TrendingDown className="h-4 w-4 text-rose-400" />
                ) : (
                  <TrendingUp className="h-4 w-4 text-emerald-300" />
                )}
              </div>
              <div
                className={`mt-1.5 text-3xl sm:text-4xl font-black tracking-tight ${
                  varPat > 0
                    ? 'text-emerald-300'
                    : varPat < 0
                      ? 'text-rose-300'
                      : 'text-slate-200'
                }`}
              >
                {varPat > 0 ? '+' : ''}
                {formatCurrency(varPat)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Antes: {formatCurrency(resumo.patrimonioAntes)}
              </div>
            </div>

            {/* Patrimônio atualizado */}
            <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/55 to-slate-900/90 p-4 shadow-lg">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-amber-200/85">
                <span>Patrimônio atualizado</span>
                <Wallet className="h-4 w-4 text-amber-300" />
              </div>
              <div className="mt-1.5 text-3xl sm:text-4xl font-black tracking-tight text-amber-300">
                {formatCurrency(resumo.patrimonioDepois)}
              </div>
              <div className="mt-1 text-[11px] text-amber-100/80">
                {temporadaFim
                  ? 'Temporada 2026 encerrada!'
                  : `Disponível para a Rodada ${proximaRodada}`}
              </div>
            </div>
          </div>

          {/* Campinho da escalação do usuário na rodada */}
          {!campinhoInfo ? (
            <div className="rounded-3xl border border-dashed border-white/15 bg-black/30 p-8 text-center space-y-2">
              <div className="text-base font-black text-white">
                Você não escalou time na Rodada {resumo.rodada}
              </div>
              <p className="text-xs text-slate-400">
                Sua pontuação nesta rodada foi <strong>0,00 pts</strong> e seu patrimônio permaneceu
                inalterado em <strong>{formatCurrency(resumo.patrimonioDepois)}</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span className="font-bold">
                  Passe o mouse sobre qualquer jogador ou técnico para ver a pontuação detalhada
                </span>
                {resumo.substituicoes.length > 0 && (
                  <span className="rounded-lg bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold text-sky-200 ring-1 ring-sky-400/35">
                    {resumo.substituicoes.length}{' '}
                    {resumo.substituicoes.length === 1
                      ? 'substituição do banco aplicada'
                      : 'substituições do banco aplicadas'}
                  </span>
                )}
              </div>

              <div className="relative overflow-hidden rounded-3xl border border-emerald-400/30 bg-gradient-to-b from-[#0E4A29] via-[#0B3C21] to-[#082E19] p-3.5 sm:p-5 shadow-2xl">
                {/* Marcações do gramado */}
                <div className="pointer-events-none absolute inset-3 rounded-2xl border border-white/12" />
                <div className="pointer-events-none absolute left-3 right-3 top-1/2 h-px bg-white/12" />
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/12" />

                <div className="relative z-10 space-y-3.5 sm:space-y-4">
                  {campinhoInfo.linhas.map((linha) => (
                    <div
                      key={linha.pos}
                      className="flex flex-wrap items-center justify-center gap-2 sm:gap-3"
                    >
                      {linha.itens.map(({ idExibido, veioDoBanco }) => {
                        const jog = jogadoresPorId.get(idExibido);
                        const statRod = dadosRod?.estatisticasJogadores[idExibido];
                        const pontRod = dadosRod?.pontuacoesJogadores[idExibido];
                        const valJog = resumo.valorizacoesJogadores[idExibido];
                        const clube = clubesPorId.get(
                          statRod?.idClube ?? jog?.idClubeInicial ?? 0
                        );
                        const nomeExib = jog?.nome ?? `Jogador #${idExibido}`;
                        const posExib = jog?.posicaoDetalhada ?? jog?.posicao ?? linha.pos;
                        const pts = pontRod?.jogou ? pontRod.total : null;

                        return (
                          <button
                            key={idExibido}
                            type="button"
                            onClick={() => onAbrirFichaJogador(idExibido)}
                            onMouseEnter={(e) =>
                              abrirHover('jogador', idExibido, e.currentTarget)
                            }
                            onMouseLeave={fecharHover}
                            onFocus={(e) => abrirHover('jogador', idExibido, e.currentTarget)}
                            onBlur={fecharHover}
                            className={`relative group w-[104px] sm:w-[122px] rounded-2xl border bg-[#071612]/92 p-2 text-center shadow-lg transition-all ${
                              veioDoBanco
                                ? 'border-sky-400/55 ring-1 ring-sky-400/35'
                                : 'border-white/15 hover:border-emerald-400/65'
                            }`}
                          >
                            {veioDoBanco && (
                              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-sky-400 px-1.5 py-0.2 text-[8px] font-black uppercase text-slate-950 whitespace-nowrap">
                                Entrou do banco
                              </span>
                            )}
                            <div className="flex items-center justify-center gap-1.5">
                              <PersonAvatar
                                nome={nomeExib}
                                urlFoto={jog?.urlFoto ?? null}
                                clube={clube}
                                size="sm"
                              />
                              <div className="flex flex-col items-end tabular-nums">
                                <span
                                  className={`rounded-lg px-1.5 py-0.5 text-[10px] font-black ${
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
                                {valJog && (
                                  <span
                                    className={`text-[9px] font-extrabold ${
                                      valJog.variacao > 0
                                        ? 'text-emerald-400'
                                        : valJog.variacao < 0
                                          ? 'text-rose-400'
                                          : 'text-slate-500'
                                    }`}
                                  >
                                    {valJog.variacao > 0
                                      ? `▲+${formatarPts(valJog.variacao)}`
                                      : valJog.variacao < 0
                                        ? `▼${formatarPts(valJog.variacao)}`
                                        : '0,00'}
                                  </span>
                                )}
                              </div>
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
                  {resumo.escalacao.idTecnico !== null && (
                    <div className="pt-1">
                      {(() => {
                        const idTec = resumo.escalacao.idTecnico!;
                        const tec = tecnicosPorId.get(idTec);
                        const pontTec = dadosRod?.pontuacoesTecnicos[idTec];
                        const clubeTec = clubesPorId.get(
                          pontTec?.idClube ?? tec?.idClubeInicial ?? 0
                        );
                        const nomeTec = tec?.nome ?? 'Técnico';
                        const valTec = resumo.valorizacaoTecnico;
                        return (
                          <button
                            type="button"
                            onClick={() => onAbrirFichaTecnico(idTec)}
                            onMouseEnter={(e) => abrirHover('tecnico', idTec, e.currentTarget)}
                            onMouseLeave={fecharHover}
                            onFocus={(e) => abrirHover('tecnico', idTec, e.currentTarget)}
                            onBlur={fecharHover}
                            className="w-full flex items-center justify-between gap-3 rounded-2xl border border-purple-400/35 bg-[#0A141A]/92 px-3.5 py-2.5 text-left hover:border-purple-400/70 transition-colors"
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
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              {valTec && (
                                <span
                                  className={`text-[11px] font-extrabold ${
                                    valTec.variacao > 0
                                      ? 'text-emerald-400'
                                      : valTec.variacao < 0
                                        ? 'text-rose-400'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {valTec.variacao > 0
                                    ? `▲ +${formatarPts(valTec.variacao)}`
                                    : valTec.variacao < 0
                                      ? `▼ ${formatarPts(valTec.variacao)}`
                                      : '0,00'}
                                </span>
                              )}
                              <span
                                className={`rounded-lg px-2 py-0.5 text-xs font-black ${
                                  resumo.pontosTecnico >= 0
                                    ? 'bg-purple-500/20 text-purple-200'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {resumo.pontosTecnico >= 0 ? '+' : ''}
                                {formatarPts(resumo.pontosTecnico)}
                              </span>
                            </div>
                          </button>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Ações no rodapé */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onVerDetalhesRodada(resumo.rodada)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white transition-colors"
            >
              Ver detalhes da Rodada {resumo.rodada}
              <ArrowUpRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onIrParaEscalacao}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-5 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition-colors"
            >
              {temporadaFim
                ? 'Ver histórico final'
                : `Montar escalação da Rodada ${proximaRodada}`}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Card flutuante de detalhamento da pontuação ao passar o mouse */}
      {hoverAlvo &&
        dadosRod &&
        (() => {
          const larguraCard = 300;
          const margem = 12;
          const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
          const centroX = hoverAlvo.rect.left + hoverAlvo.rect.width / 2;
          const left = Math.max(
            margem,
            Math.min(vw - larguraCard - margem, centroX - larguraCard / 2)
          );
          const espacoAbaixo = vh - hoverAlvo.rect.bottom;
          const exibirAcima = espacoAbaixo < 260 && hoverAlvo.rect.top > 200;
          const top = exibirAcima ? hoverAlvo.rect.top - 10 : hoverAlvo.rect.bottom + 10;

          if (hoverAlvo.tipo === 'jogador') {
            const jog = jogadoresPorId.get(hoverAlvo.id);
            const pont = dadosRod.pontuacoesJogadores[hoverAlvo.id];
            const stats = dadosRod.estatisticasJogadores[hoverAlvo.id];
            const valJog = resumo.valorizacoesJogadores[hoverAlvo.id];
            const nomeExib = jog?.nome ?? `Jogador #${hoverAlvo.id}`;
            const posExib = jog?.posicaoDetalhada ?? jog?.posicao ?? 'MEI';
            const clube = clubesPorId.get(stats?.idClube ?? jog?.idClubeInicial ?? 0);
            const itensOrdenados = [...(pont?.itens ?? [])].sort(
              (a, b) => Math.abs(b.pontosTotal) - Math.abs(a.pontosTotal)
            );

            return (
              <div
                style={{
                  left,
                  top,
                  width: larguraCard,
                  transform: exibirAcima ? 'translateY(-100%)' : undefined,
                }}
                className="pointer-events-none fixed z-[60] rounded-2xl border border-emerald-400/45 bg-[#071510]/97 p-3.5 shadow-[0_18px_42px_rgba(0,0,0,0.8)] backdrop-blur-md space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PersonAvatar
                      nome={nomeExib}
                      urlFoto={jog?.urlFoto ?? null}
                      clube={clube}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <PosicaoBadge pos={posExib} />
                        <span className="truncate text-xs sm:text-sm font-black text-white">
                          {nomeExib}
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
                    {valJog && (
                      <div
                        className={`mt-0.5 text-[10px] font-extrabold ${
                          valJog.variacao > 0
                            ? 'text-emerald-400'
                            : valJog.variacao < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {valJog.variacao > 0
                          ? `▲ +${formatarPts(valJog.variacao)}`
                          : valJog.variacao < 0
                            ? `▼ ${formatarPts(valJog.variacao)}`
                            : '0,00'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Detalhamento • Rodada {resumo.rodada}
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
          const ptTec = dadosRod.pontuacoesTecnicos[hoverAlvo.id];
          const clubeTec = clubesPorId.get(ptTec?.idClube ?? tec?.idClubeInicial ?? 0);
          const nomeTec = tec?.nome ?? 'Técnico';

          return (
            <div
              style={{
                left,
                top,
                width: larguraCard,
                transform: exibirAcima ? 'translateY(-100%)' : undefined,
              }}
              className="pointer-events-none fixed z-[60] rounded-2xl border border-purple-400/45 bg-[#110B1F]/97 p-3.5 shadow-[0_18px_42px_rgba(0,0,0,0.8)] backdrop-blur-md space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PersonAvatar
                    nome={nomeTec}
                    urlFoto={tec?.urlFoto ?? null}
                    clube={clubeTec}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PosicaoBadge pos="TEC" />
                      <span className="truncate text-xs sm:text-sm font-black text-white">
                        {nomeTec}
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
                    Detalhamento • Rodada {resumo.rodada}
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
                      <span className="text-slate-200">Gols marcados ×{ptTec.golsPro}</span>
                      <span className="font-black text-emerald-300">
                        +{formatarPts(ptTec.golsPro * APP_CONFIG.scoring.tecnicoGolMarcado)}
                      </span>
                    </div>
                  )}
                  {ptTec.golsContra !== undefined && ptTec.golsContra > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-200">Gols sofridos ×{ptTec.golsContra}</span>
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
