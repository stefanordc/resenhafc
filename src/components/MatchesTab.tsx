import { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, Filter, Lock, MapPin, Trophy, X } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type {
  ClassificacaoLinha,
  Clube,
  DadosRodadaRevelada,
  PartidaAgenda,
} from '../engine';
import {
  filtrarJogosCalendario,
  type ModoFiltroClubeCalendario,
  type SumulaJogoRegistro,
} from '../engine/editorHelpers';
import { ClubBadge } from './BrandMark';

interface MatchesTabProps {
  temporada?: number;
  rodadaAtual: number;
  agenda: PartidaAgenda[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  sumulasSalvas?: SumulaJogoRegistro[];
  clubes?: Clube[];
  clubesPorId: Map<number, Clube>;
  classificacaoAtual: ClassificacaoLinha[];
  tabelaFinal2025: ClassificacaoLinha[];
}

function formatarDataBr(iso: string): string {
  if (!iso || !iso.trim()) return 'Sem data';
  const [ano, mes, dia] = iso.split('-');
  if (!dia) return iso;
  return `${dia}/${mes}/${ano}`;
}

function formatarAproveitamento(linha: ClassificacaoLinha): string {
  const val =
    typeof linha.aproveitamento === 'number'
      ? linha.aproveitamento
      : linha.jogos > 0
        ? Math.round(((linha.pontos / (linha.jogos * 3)) * 100 + Number.EPSILON) * 10) / 10
        : 0;
  return `${val.toFixed(1).replace('.', ',')}%`;
}

export function MatchesTab({
  temporada = APP_CONFIG.season.year,
  rodadaAtual,
  agenda,
  rodadasReveladas,
  sumulasSalvas = [],
  clubes = [],
  clubesPorId,
  classificacaoAtual,
  tabelaFinal2025,
}: MatchesTabProps) {
  const rodadaInicial = Math.min(rodadaAtual, APP_CONFIG.season.totalRounds);
  const [rodadaSelecionada, setRodadaSelecionada] = useState(rodadaInicial);
  const [abaTabela, setAbaTabela] = useState<'atual' | 'ref'>('atual');

  // Filtros solicitados para usuários: clube (geral / mandante / visitante) e somente jogos adiados
  const [filtroClubeId, setFiltroClubeId] = useState<number>(0);
  const [modoClube, setModoClube] = useState<ModoFiltroClubeCalendario>('geral');
  const [somenteAdiados, setSomenteAdiados] = useState(false);

  useEffect(() => {
    setRodadaSelecionada(Math.min(rodadaAtual, APP_CONFIG.season.totalRounds));
    setFiltroClubeId(0);
    setModoClube('geral');
    setSomenteAdiados(false);
    setAbaTabela('atual');
  }, [temporada, rodadaAtual]);

  const clubesOrdenados = useMemo(() => {
    const lista = clubes.length > 0 ? clubes : Array.from(clubesPorId.values());
    return [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [clubes, clubesPorId]);

  const sumulaPorJogo = useMemo(() => {
    const map = new Map<number, SumulaJogoRegistro>();
    for (const s of sumulasSalvas) {
      map.set(s.idJogo, s);
    }
    return map;
  }, [sumulasSalvas]);

  const filtroAvancadoAtivo = filtroClubeId > 0 || somenteAdiados;

  const dadosRevelados = !filtroAvancadoAtivo ? rodadasReveladas[rodadaSelecionada] : undefined;

  const jogosFiltrados = useMemo(() => {
    if (filtroAvancadoAtivo) {
      return filtrarJogosCalendario(agenda, {
        rodada: 'TODAS',
        idClube: filtroClubeId,
        modoClube,
        somenteAdiados,
      }).sort((a, b) => {
        if (a.rodada !== b.rodada) return a.rodada - b.rodada;
        return `${a.data || '9999'} ${a.hora ?? ''}`.localeCompare(
          `${b.data || '9999'} ${b.hora ?? ''}`
        );
      });
    }
    return agenda.filter((j) => j.rodada === rodadaSelecionada);
  }, [agenda, filtroAvancadoAtivo, filtroClubeId, modoClube, somenteAdiados, rodadaSelecionada]);

  const tabelaExibida = abaTabela === 'atual' ? classificacaoAtual : tabelaFinal2025;
  const anoRefAnterior = temporada - 1;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 items-start">
      {/* ESQUERDA: Classificação completa (12 colunas na ordem exata solicitada) */}
      <div className="lg:col-span-7 xl:col-span-7 lg:sticky lg:top-20">
        <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-3.5 sm:p-4 space-y-3 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-amber-300" />
              Classificação — Brasileirão {temporada}
            </h3>
            <div className="inline-flex rounded-lg bg-black/40 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setAbaTabela('atual')}
                className={`rounded-md px-2.5 py-1 whitespace-nowrap ${
                  abaTabela === 'atual' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                {temporada} (atual)
              </button>
              <button
                type="button"
                onClick={() => setAbaTabela('ref')}
                className={`rounded-md px-2.5 py-1 whitespace-nowrap ${
                  abaTabela === 'ref' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Ref. {anoRefAnterior} (R1–R5)
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            {abaTabela === 'atual'
              ? 'Critérios de desempate: Pontos → Vitórias → Saldo → Gols marcados → Confronto direto → Menos vermelhos → Menos amarelos. 1º ao 10º = parte de cima.'
              : `Tabela de referência de ${anoRefAnterior} usada no bônus de técnicos nas rodadas 1 a 5 (promovidos ficam na parte de baixo).`}
          </p>

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[600px] text-left text-xs tabular-nums">
              <thead className="bg-white/5 text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-2 py-2.5 text-center w-9" title="Posição">Pos</th>
                  <th className="px-1.5 py-2.5 text-center w-9" title="Escudo do clube">Esc.</th>
                  <th className="px-2 py-2.5">Clube</th>
                  <th className="px-2 py-2.5 text-center text-white" title="Pontos">P</th>
                  <th className="px-1.5 py-2.5 text-center" title="Jogos">J</th>
                  <th className="px-1.5 py-2.5 text-center" title="Vitórias">V</th>
                  <th className="px-1.5 py-2.5 text-center" title="Empates">E</th>
                  <th className="px-1.5 py-2.5 text-center" title="Derrotas">D</th>
                  <th className="px-1.5 py-2.5 text-center" title="Gols marcados">GP</th>
                  <th className="px-1.5 py-2.5 text-center" title="Gols sofridos">GC</th>
                  <th className="px-1.5 py-2.5 text-center" title="Saldo de gols">SG</th>
                  <th className="px-2 py-2.5 text-right" title="Aproveitamento">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 bg-black/25">
                {tabelaExibida.map((linha) => {
                  const clube = clubesPorId.get(linha.idClube);
                  const bordaDivisao = linha.posicao === 10 ? 'border-b-2 border-amber-400/50' : '';
                  const destaqueFiltro = filtroClubeId === linha.idClube ? 'bg-emerald-500/15' : '';
                  return (
                    <tr
                      key={linha.idClube}
                      onClick={() =>
                        setFiltroClubeId((atual) => (atual === linha.idClube ? 0 : linha.idClube))
                      }
                      title="Clique para filtrar os jogos deste clube"
                      className={`cursor-pointer hover:bg-white/[0.04] transition-colors ${bordaDivisao} ${destaqueFiltro}`}
                    >
                      <td className="px-2 py-1.5 text-center font-black">
                        <span
                          className={
                            linha.posicao <= 4
                              ? 'text-emerald-300'
                              : linha.posicao <= 10
                                ? 'text-sky-300'
                                : linha.posicao >= 17
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                          }
                        >
                          {linha.posicao}º
                        </span>
                      </td>
                      <td className="px-1.5 py-1.5 text-center">
                        <div className="inline-flex items-center justify-center">
                          <ClubBadge clube={clube} size="xs" />
                        </div>
                      </td>
                      <td className="px-2 py-1.5 font-bold text-white whitespace-nowrap">
                        {linha.nomeClube}
                      </td>
                      <td className="px-2 py-1.5 text-center font-black text-white">
                        {linha.pontos}
                      </td>
                      <td className="px-1.5 py-1.5 text-center text-slate-300">{linha.jogos}</td>
                      <td className="px-1.5 py-1.5 text-center text-slate-300">{linha.vitorias}</td>
                      <td className="px-1.5 py-1.5 text-center text-slate-300">{linha.empates}</td>
                      <td className="px-1.5 py-1.5 text-center text-slate-300">{linha.derrotas}</td>
                      <td className="px-1.5 py-1.5 text-center text-slate-300">{linha.golsPro}</td>
                      <td className="px-1.5 py-1.5 text-center text-slate-300">{linha.golsContra}</td>
                      <td
                        className={`px-1.5 py-1.5 text-center font-semibold ${
                          linha.saldoGols > 0
                            ? 'text-emerald-300'
                            : linha.saldoGols < 0
                              ? 'text-rose-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {linha.saldoGols > 0 ? `+${linha.saldoGols}` : linha.saldoGols}
                      </td>
                      <td className="px-2 py-1.5 text-right font-bold text-amber-200 whitespace-nowrap">
                        {formatarAproveitamento(linha)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* DIREITA: Lista de jogos + navegação de rodada + filtros */}
      <div className="lg:col-span-5 xl:col-span-5 space-y-3">
        {/* Barra de navegação da rodada */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/90 p-3 sm:p-3.5">
          <button
            type="button"
            disabled={filtroAvancadoAtivo || rodadaSelecionada <= 1}
            onClick={() => setRodadaSelecionada((r) => Math.max(1, r - 1))}
            aria-label="Rodada anterior"
            className="shrink-0 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="text-center min-w-0">
            <div className="text-sm sm:text-base font-black text-white">
              {filtroAvancadoAtivo
                ? `Jogos filtrados (${jogosFiltrados.length})`
                : `Rodada ${rodadaSelecionada} de ${APP_CONFIG.season.totalRounds}`}
            </div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-400">
              {filtroAvancadoAtivo
                ? 'Mostrando confrontos de todas as rodadas conforme o filtro'
                : dadosRevelados
                  ? 'Resultados revelados'
                  : rodadaSelecionada === rodadaAtual
                    ? 'Jogos da rodada atual'
                    : 'Rodada futura'}
            </div>
          </div>

          <button
            type="button"
            disabled={filtroAvancadoAtivo || rodadaSelecionada >= APP_CONFIG.season.totalRounds}
            onClick={() =>
              setRodadaSelecionada((r) => Math.min(APP_CONFIG.season.totalRounds, r + 1))
            }
            aria-label="Próxima rodada"
            className="shrink-0 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Filtros de clube (geral / mandante / visitante) e jogos adiados */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-300">
              <Filter className="h-3.5 w-3.5 text-emerald-400" />
              Filtros de jogos
            </span>
            {filtroAvancadoAtivo && (
              <button
                type="button"
                onClick={() => {
                  setFiltroClubeId(0);
                  setModoClube('geral');
                  setSomenteAdiados(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/15"
              >
                <X className="h-3 w-3" />
                Limpar filtros
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={filtroClubeId}
              onChange={(e) => setFiltroClubeId(Number(e.target.value))}
              aria-label="Filtrar por clube"
              className="rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
            >
              <option value={0}>Todos os clubes</option>
              {clubesOrdenados.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl bg-black/45 p-0.5 text-[11px] font-extrabold border border-white/10">
              {(
                [
                  { id: 'geral', label: 'Geral' },
                  { id: 'mandante', label: 'Mandante' },
                  { id: 'visitante', label: 'Visitante' },
                ] as const
              ).map((op) => (
                <button
                  key={op.id}
                  type="button"
                  disabled={filtroClubeId === 0}
                  onClick={() => setModoClube(op.id)}
                  className={`flex-1 rounded-lg px-2 py-1.5 transition-colors disabled:opacity-40 ${
                    modoClube === op.id && filtroClubeId > 0
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-200 select-none">
            <input
              type="checkbox"
              checked={somenteAdiados}
              onChange={(e) => setSomenteAdiados(e.target.checked)}
              className="h-4 w-4 rounded border-white/25 bg-black/50 accent-amber-400"
            />
            Mostrar somente jogos adiados
          </label>
        </div>

        {/* Cards dos confrontos */}
        <div className="space-y-2.5">
          {dadosRevelados
            ? dadosRevelados.partidas.map((p) => {
                const mand = clubesPorId.get(p.idMandante);
                const vis = clubesPorId.get(p.idVisitante);
                return (
                  <div
                    key={p.idJogo}
                    className="rounded-2xl border border-emerald-500/20 bg-slate-900/85 p-3 sm:p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        {formatarDataBr(p.data)} {p.hora ? `• ${p.hora}` : ''}
                      </span>
                      {p.estadio && (
                        <span className="inline-flex items-center gap-1 truncate max-w-full">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{p.estadio}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3">
                      <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0">
                        <span className="xs:hidden text-xs font-extrabold text-white">
                          {mand?.sigla}
                        </span>
                        <span className="hidden xs:inline truncate text-xs sm:text-sm font-extrabold text-white text-right">
                          {mand?.nome}
                        </span>
                        <ClubBadge clube={mand} size="sm" />
                      </div>

                      <div className="rounded-xl bg-black/50 px-2.5 sm:px-3 py-1 sm:py-1.5 text-sm sm:text-base font-black text-amber-300 tabular-nums ring-1 ring-white/10 whitespace-nowrap">
                        {p.golsMandante} × {p.golsVisitante}
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <ClubBadge clube={vis} size="sm" />
                        <span className="xs:hidden text-xs font-extrabold text-white">
                          {vis?.sigla}
                        </span>
                        <span className="hidden xs:inline truncate text-xs sm:text-sm font-extrabold text-white">
                          {vis?.nome}
                        </span>
                      </div>
                    </div>

                    {p.gols.length > 0 && (
                      <div className="border-t border-white/5 pt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-300">
                        {p.gols.map((g, idx) => {
                          const c = clubesPorId.get(g.idClube);
                          const minStr = g.acrescimo
                            ? `${g.minuto}+${g.acrescimo}'`
                            : `${g.minuto}'`;
                          const tag =
                            g.tipoGol === 'Pênalti'
                              ? ' (P)'
                              : g.tipoGol === 'Gol contra'
                                ? ' (GC)'
                                : '';
                          return (
                            <span key={idx}>
                              ⚽ <strong>{g.nomeJogador}</strong> ({c?.sigla}) {minStr}
                              {tag}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            : jogosFiltrados.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-6 text-center text-xs sm:text-sm text-slate-400">
                  Nenhum jogo encontrado para os filtros selecionados.
                </div>
              ) : (
                jogosFiltrados.map((p) => {
                  const mand = clubesPorId.get(p.idMandante);
                  const vis = clubesPorId.get(p.idVisitante);
                  const sumula = sumulaPorJogo.get(p.idJogo);
                  const temPlacarSumula =
                    sumula &&
                    sumula.golsMandante !== null &&
                    sumula.golsMandante !== undefined &&
                    sumula.golsVisitante !== null &&
                    sumula.golsVisitante !== undefined;
                  const partidaRev = rodadasReveladas[p.rodada]?.partidas.find(
                    (pr) => pr.idJogo === p.idJogo
                  );

                  return (
                    <div
                      key={p.idJogo}
                      className={`rounded-2xl border p-3 sm:p-3.5 space-y-2 ${
                        p.adiado
                          ? 'border-amber-400/35 bg-amber-950/20'
                          : 'border-white/10 bg-slate-900/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <div className="flex items-center gap-2 flex-wrap">
                          {filtroAvancadoAtivo && (
                            <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-black text-amber-300 tabular-nums">
                              {p.rodada}
                            </span>
                          )}
                          {p.adiado ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-200 ring-1 ring-amber-400/35">
                              <Clock className="h-3 w-3" />
                              Adiado • Sem data
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 shrink-0" />
                              {formatarDataBr(p.data)}
                              {p.hora ? ` • ${p.hora}` : ''}
                            </span>
                          )}
                        </div>
                        {p.estadio && (
                          <span className="inline-flex items-center gap-1 truncate max-w-full">
                            <MapPin className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{p.estadio}</span>
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3">
                        <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0">
                          <span className="xs:hidden text-xs font-extrabold text-white">
                            {mand?.sigla}
                          </span>
                          <span className="hidden xs:inline truncate text-xs sm:text-sm font-extrabold text-white text-right">
                            {mand?.nome}
                          </span>
                          <ClubBadge clube={mand} size="sm" />
                        </div>

                        {partidaRev ? (
                          <div className="rounded-xl bg-black/50 px-2.5 sm:px-3 py-1 text-sm font-black text-amber-300 tabular-nums ring-1 ring-white/10 whitespace-nowrap">
                            {partidaRev.golsMandante} × {partidaRev.golsVisitante}
                          </div>
                        ) : temPlacarSumula ? (
                          <div className="rounded-xl bg-black/50 px-2.5 sm:px-3 py-1 text-sm font-black text-emerald-300 tabular-nums ring-1 ring-emerald-400/25 whitespace-nowrap">
                            {sumula.golsMandante} × {sumula.golsVisitante}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 rounded-xl bg-white/5 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-400 whitespace-nowrap">
                            <Lock className="h-3 w-3" />
                            vs
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <ClubBadge clube={vis} size="sm" />
                          <span className="xs:hidden text-xs font-extrabold text-white">
                            {vis?.sigla}
                          </span>
                          <span className="hidden xs:inline truncate text-xs sm:text-sm font-extrabold text-white">
                            {vis?.nome}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
        </div>
      </div>
    </div>
  );
}
