import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Award,
  Search,
  Shield,
  Sparkles,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatCurrency } from '../config/appConfig';
import {
  calcularEstatisticasJogadoresCampeonato,
  calcularEstatisticasMeuTime,
  calcularEstatisticasTecnicosCampeonato,
  type Clube,
  type DadosRodadaRevelada,
  type JogadorCatalogo,
  type LinhaEstatisticaJogadorCamp,
  type LinhaEstatisticaTecnicoCamp,
  type PosicaoDetalhada,
  type ResumoJogadorMeuTime,
  type SerieRodadaMeuTime,
  type TecnicoCatalogo,
} from '../engine';
import { normalizarTextoBusca } from '../engine/editorHelpers';
import type { HistoricoRodadaSalvo } from '../state/gameStore';
import {
  construirCaminhoAba,
  navegarParaCaminho,
  obterPathnameAtual,
  parsearRota,
  type SubAbaEstatisticasRota,
} from '../state/router';
import { PersonAvatar, PosicaoBadge } from './BrandMark';

interface EstatisticasTabProps {
  historico: HistoricoRodadaSalvo[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  clubes: Clube[];
  clubesPorId: Map<number, Clube>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  onIrParaEscalacao: () => void;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
}

type ColunaOrdenacaoJogador = keyof Omit<
  LinhaEstatisticaJogadorCamp,
  'id' | 'nome' | 'nomeOriginal' | 'posicao' | 'posicaoDetalhada' | 'urlFoto' | 'idClubeAtual' | 'clubesIds'
>;

type ColunaOrdenacaoTecnico = keyof Omit<
  LinhaEstatisticaTecnicoCamp,
  'id' | 'nome' | 'nomeOriginal' | 'urlFoto' | 'idClubeAtual' | 'clubesIds'
>;

const COLUNAS_TABELAO_JOGADORES: Array<{
  chave: ColunaOrdenacaoJogador;
  sigla: string;
  titulo: string;
  formato?: 'decimal' | 'inteiro' | 'pontos';
  destaque?: 'positivo' | 'negativo' | 'neutro';
}> = [
  { chave: 'jogos', sigla: 'Jogos', titulo: 'Jogos disputados', formato: 'inteiro' },
  { chave: 'minutos', sigla: 'Min', titulo: 'Minutos em campo', formato: 'inteiro' },
  { chave: 'minutosPorJogo', sigla: 'Min/J', titulo: 'Minutos por jogo', formato: 'decimal' },
  { chave: 'pontosTotal', sigla: 'Pts Total', titulo: 'Pontuação total no campeonato', formato: 'pontos', destaque: 'positivo' },
  { chave: 'mediaPontos', sigla: 'Méd/J', titulo: 'Média de pontos por jogo', formato: 'pontos', destaque: 'positivo' },
  { chave: 'gols', sigla: 'Gols', titulo: 'Gols (+10 pts)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'assistencias', sigla: 'Ass', titulo: 'Assistências (+5 pts)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'finalizacoesTrave', sigla: 'Trave', titulo: 'Finalização na trave (+3 pts)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'finalizacoesDefendidas', sigla: 'F.Def', titulo: 'Finalização defendida (+1 pt)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'finalizacoesFora', sigla: 'F.Fora', titulo: 'Finalização para fora (+0,5 pt)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'faltasSofridas', sigla: 'F.Sof', titulo: 'Falta sofrida (+0,5 pt)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'penaltisSofridos', sigla: 'P.Sof', titulo: 'Pênalti sofrido (+1 pt)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'desarmes', sigla: 'Des', titulo: 'Desarme realizado (+1,5 pt)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'jogosSemSofrerGol', sigla: 'SG', titulo: 'Jogo sem sofrer gols — defensores (+5 pts)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'defesasSimples', sigla: 'Def', titulo: 'Defesa simples — goleiros (+1 pt)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'grandesDefesas', sigla: 'G.Def', titulo: 'Grande defesa — goleiros (+3 pts)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'penaltisDefendidos', sigla: 'P.Def', titulo: 'Pênalti defendido — goleiros (+10 pts)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'golsSofridosGoleiro', sigla: 'GS', titulo: 'Gol sofrido — goleiros (-1 pt)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'impedimentos', sigla: 'Imp', titulo: 'Impedimento (-0,10 pt)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'passesErrados', sigla: 'P.Err', titulo: 'Passe errado (-0,10 pt)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'faltasCometidas', sigla: 'F.Com', titulo: 'Falta cometida (-0,3 pt)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'cartoesAmarelos', sigla: 'CA', titulo: 'Cartão amarelo (-1 pt)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'penaltisCometidos', sigla: 'P.Com', titulo: 'Pênalti cometido (-2 pts)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'golsContra', sigla: 'GC', titulo: 'Gol contra (-3 pts)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'penaltisPerdidosDefendido', sigla: 'PP.Def', titulo: 'Pênalti perdido defendido (-3 pts)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'penaltisPerdidosTrave', sigla: 'PP.Tr', titulo: 'Pênalti perdido na trave (-4 pts)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'penaltisPerdidosFora', sigla: 'PP.Fo', titulo: 'Pênalti perdido para fora (-5 pts)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'cartoesVermelhos', sigla: 'CV', titulo: 'Cartão vermelho (-5 pts)', formato: 'inteiro', destaque: 'negativo' },
];

const COLUNAS_TABELAO_TECNICOS: Array<{
  chave: ColunaOrdenacaoTecnico;
  sigla: string;
  titulo: string;
  formato?: 'decimal' | 'inteiro' | 'pontos' | 'pct';
  destaque?: 'positivo' | 'negativo' | 'neutro';
}> = [
  { chave: 'jogos', sigla: 'Jogos', titulo: 'Jogos comandados', formato: 'inteiro' },
  { chave: 'pontosTotal', sigla: 'Pts Total', titulo: 'Pontuação total', formato: 'pontos', destaque: 'positivo' },
  { chave: 'mediaPontos', sigla: 'Méd/J', titulo: 'Média de pontos por jogo', formato: 'pontos', destaque: 'positivo' },
  { chave: 'mediaTitularesGeral', sigla: 'Méd Tit.', titulo: 'Média dos titulares do clube', formato: 'pontos' },
  { chave: 'vitorias', sigla: 'V', titulo: 'Vitórias', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'empates', sigla: 'E', titulo: 'Empates', formato: 'inteiro' },
  { chave: 'derrotas', sigla: 'D', titulo: 'Derrotas', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'aproveitamentoPct', sigla: 'Aprov.', titulo: 'Aproveitamento (%)', formato: 'pct' },
  { chave: 'golsPro', sigla: 'GP', titulo: 'Gols marcados pelo clube (+0,20 cada)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'golsContra', sigla: 'GC', titulo: 'Gols sofridos pelo clube (-0,20 cada)', formato: 'inteiro', destaque: 'negativo' },
  { chave: 'jogosSemSofrerGol', sigla: 'SG', titulo: 'Jogos sem sofrer gol (+5 pts cada)', formato: 'inteiro', destaque: 'positivo' },
  { chave: 'somaBonusResultado', sigla: 'Bôn. Res.', titulo: 'Bônus acumulado por resultado', formato: 'pontos' },
  { chave: 'somaBonusGols', sigla: 'Bôn. Gols', titulo: 'Bônus acumulado de saldo de gols', formato: 'pontos' },
  { chave: 'somaBonusSG', sigla: 'Bôn. SG', titulo: 'Bônus acumulado sem sofrer gol', formato: 'pontos', destaque: 'positivo' },
];

const POR_PAGINA_TABELA = 40;

function formatarNumero(valor: number, casas = 2): string {
  return valor.toFixed(casas).replace('.', ',');
}

/**
 * Gráfico combinado: Colunas (Pontuação por rodada) + Linha (Patrimônio por rodada),
 * com rótulo de dados interativo ao passar o mouse sobre qualquer coluna ou ponto da linha.
 */
function GraficoPontuacaoPatrimonio({ series }: { series: SerieRodadaMeuTime[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 860;
  const H = 290;
  const padL = 52;
  const padR = 62;
  const padT = 26;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxPts = Math.max(40, ...series.map((s) => s.pontos));
  const minPts = Math.min(0, ...series.map((s) => s.pontos));
  const spanPts = Math.max(10, maxPts - minPts);

  const pats = series.map((s) => s.patrimonio);
  const rawMinPat = Math.min(100, ...pats);
  const rawMaxPat = Math.max(105, ...pats);
  const minPat = Math.floor((rawMinPat - 4) / 5) * 5;
  const maxPat = Math.ceil((rawMaxPat + 4) / 5) * 5;
  const spanPat = Math.max(10, maxPat - minPat);

  const n = series.length;
  const slotW = plotW / Math.max(1, n);
  const barW = Math.max(10, Math.min(44, slotW * 0.56));

  const xCenter = (i: number) => padL + slotW * i + slotW / 2;
  const yPts = (v: number) => padT + ((maxPts - v) / spanPts) * plotH;
  const yPat = (v: number) => padT + ((maxPat - v) / spanPat) * plotH;
  const yZero = yPts(0);

  const pontosLinha = series.map((s, i) => `${xCenter(i)},${yPat(s.patrimonio)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const ativo = hoverIdx !== null ? series[hoverIdx] : null;
  const tooltipLeftPct =
    hoverIdx !== null ? Math.min(82, Math.max(18, (xCenter(hoverIdx) / W) * 100)) : 50;

  return (
    <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            Pontuação e Patrimônio por Rodada
          </h3>
          <p className="text-xs text-slate-400">
            Passe o mouse sobre uma coluna ou ponto da linha para ver os valores exatos da rodada.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <span className="h-3 w-3 rounded-sm bg-emerald-400" />
            Pontuação (pts)
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/35" />
            Patrimônio (C$)
          </span>
        </div>
      </div>

      <div className="relative w-full">
        {/* Rótulo de dados flutuante ao passar o mouse */}
        {ativo && (
          <div
            style={{ left: `${tooltipLeftPct}%` }}
            className="pointer-events-none absolute top-1 z-20 -translate-x-1/2 rounded-xl border border-emerald-400/45 bg-[#071511]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur-md tabular-nums whitespace-nowrap"
          >
            <div className="font-black text-white">Rodada {ativo.rodada}</div>
            <div className="mt-0.5 flex items-center gap-3">
              <span className="font-extrabold text-emerald-300">
                {formatarNumero(ativo.pontos)} pts
              </span>
              <span className="font-extrabold text-amber-300">
                {formatCurrency(ativo.patrimonio, true)}
              </span>
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto select-none overflow-visible"
          role="img"
          aria-label="Gráfico de pontuação e patrimônio por rodada"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Linhas de grade horizontais + eixos esquerdo (pts) e direito (C$) */}
          {ticks.map((t) => {
            const y = padT + t * plotH;
            const valPts = maxPts - t * spanPts;
            const valPat = maxPat - t * spanPat;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="4 4"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#6EE7B7"
                  fontSize="10"
                  fontWeight="700"
                >
                  {valPts.toFixed(0)}
                </text>
                <text
                  x={W - padR + 8}
                  y={y + 3.5}
                  textAnchor="start"
                  fill="#FCD34D"
                  fontSize="10"
                  fontWeight="700"
                >
                  C$ {valPat.toFixed(0)}
                </text>
              </g>
            );
          })}

          {/* Colunas de pontuação */}
          {series.map((s, i) => {
            const cx = xCenter(i);
            const yVal = yPts(s.pontos);
            const topY = Math.min(yVal, yZero);
            const hBar = Math.max(3, Math.abs(yZero - yVal));
            const isHover = hoverIdx === i;
            return (
              <g key={`bar-${s.rodada}`}>
                <rect
                  x={cx - barW / 2}
                  y={topY}
                  width={barW}
                  height={hBar}
                  rx="6"
                  fill={
                    s.pontos < 0
                      ? isHover
                        ? '#FB7185'
                        : '#E11D48'
                      : isHover
                        ? '#34D399'
                        : 'rgba(22, 229, 125, 0.72)'
                  }
                  className="transition-all duration-150 cursor-pointer"
                  onMouseEnter={() => setHoverIdx(i)}
                />
                <text
                  x={cx}
                  y={H - 12}
                  textAnchor="middle"
                  fill={isHover ? '#FFFFFF' : '#94A3B8'}
                  fontSize={n > 20 ? '9' : '11'}
                  fontWeight="800"
                >
                  R{s.rodada}
                </text>
              </g>
            );
          })}

          {/* Linha de patrimônio */}
          {series.length > 1 && (
            <polyline
              fill="none"
              stroke="#FACC15"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={pontosLinha}
            />
          )}

          {/* Pontos da linha + áreas amplas de hover por rodada */}
          {series.map((s, i) => {
            const cx = xCenter(i);
            const cy = yPat(s.patrimonio);
            const isHover = hoverIdx === i;
            return (
              <g key={`pt-${s.rodada}`}>
                {/* Área invisível facilitando hover tanto na coluna quanto na linha */}
                <rect
                  x={padL + slotW * i}
                  y={padT}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIdx(i)}
                />
                {isHover && (
                  <line
                    x1={cx}
                    y1={padT}
                    x2={cx}
                    y2={padT + plotH}
                    stroke="rgba(255,255,255,0.22)"
                    strokeDasharray="3 3"
                    pointerEvents="none"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHover ? 6.5 : 4.5}
                  fill="#FACC15"
                  stroke="#0F172A"
                  strokeWidth="2"
                  className="transition-all duration-150 cursor-pointer"
                  onMouseEnter={() => setHoverIdx(i)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Gráfico de colunas simples por rodada (usado para Gols e Assistências) com rótulo de dados no hover.
 */
function GraficoColunasSimples({
  titulo,
  total,
  corBarra,
  corBarraHover,
  corTextoBadge,
  rotuloUnidadeSingular,
  rotuloUnidadePlural,
  dados,
}: {
  titulo: string;
  total: number;
  corBarra: string;
  corBarraHover: string;
  corTextoBadge: string;
  rotuloUnidadeSingular: string;
  rotuloUnidadePlural: string;
  dados: Array<{ rodada: number; valor: number }>;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 440;
  const H = 205;
  const padL = 32;
  const padR = 14;
  const padT = 28;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(3, ...dados.map((d) => d.valor));
  const n = dados.length;
  const slotW = plotW / Math.max(1, n);
  const barW = Math.max(10, Math.min(34, slotW * 0.58));

  const xCenter = (i: number) => padL + slotW * i + slotW / 2;
  const yVal = (v: number) => padT + ((maxVal - v) / maxVal) * plotH;

  const ativo = hoverIdx !== null ? dados[hoverIdx] : null;
  const tooltipLeftPct =
    hoverIdx !== null ? Math.min(82, Math.max(18, (xCenter(hoverIdx) / W) * 100)) : 50;

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black text-white">{titulo}</h3>
        <span
          className={`rounded-lg px-2.5 py-0.5 text-xs font-black tabular-nums ${corTextoBadge}`}
        >
          Total: {total}
        </span>
      </div>

      <div className="relative w-full">
        {ativo && (
          <div
            style={{ left: `${tooltipLeftPct}%` }}
            className="pointer-events-none absolute top-0 z-20 -translate-x-1/2 rounded-xl border border-white/20 bg-[#071511]/95 px-2.5 py-1.5 text-[11px] font-black text-white shadow-xl whitespace-nowrap tabular-nums"
          >
            Rodada {ativo.rodada}: {ativo.valor}{' '}
            {ativo.valor === 1 ? rotuloUnidadeSingular : rotuloUnidadePlural}
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.5, 1].map((t) => {
            const y = padT + t * plotH;
            const v = Math.round(maxVal * (1 - t));
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="3 3"
                />
                <text x={padL - 6} y={y + 3.5} textAnchor="end" fill="#94A3B8" fontSize="10">
                  {v}
                </text>
              </g>
            );
          })}

          {dados.map((d, i) => {
            const cx = xCenter(i);
            const yTop = yVal(d.valor);
            const hBar = Math.max(d.valor > 0 ? 4 : 2, padT + plotH - yTop);
            const isHover = hoverIdx === i;
            return (
              <g
                key={d.rodada}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
              >
                <rect
                  x={padL + slotW * i}
                  y={padT}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                />
                <rect
                  x={cx - barW / 2}
                  y={yTop}
                  width={barW}
                  height={hBar}
                  rx="5"
                  fill={isHover ? corBarraHover : corBarra}
                  opacity={d.valor === 0 ? 0.25 : 1}
                  className="transition-all duration-150"
                />
                {d.valor > 0 && n <= 16 && (
                  <text
                    x={cx}
                    y={yTop - 5}
                    textAnchor="middle"
                    fill="#F8FAFC"
                    fontSize="10"
                    fontWeight="800"
                  >
                    {d.valor}
                  </text>
                )}
                <text
                  x={cx}
                  y={H - 10}
                  textAnchor="middle"
                  fill={isHover ? '#FFFFFF' : '#94A3B8'}
                  fontSize={n > 20 ? '8.5' : '10'}
                  fontWeight="800"
                >
                  R{d.rodada}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function CardRankingMeuTime({
  titulo,
  subtitulo,
  icone,
  itens,
  vazioMsg,
  clubesPorId,
  renderValor,
  onAbrirFichaJogador,
}: {
  titulo: string;
  subtitulo: string;
  icone: React.ReactNode;
  itens: ResumoJogadorMeuTime[];
  vazioMsg: string;
  clubesPorId: Map<number, Clube>;
  renderValor: (item: ResumoJogadorMeuTime) => React.ReactNode;
  onAbrirFichaJogador: (id: number) => void;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 space-y-3">
      <div>
        <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
          {icone}
          {titulo}
        </h3>
        <p className="text-[11px] text-slate-400">{subtitulo}</p>
      </div>

      {itens.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-black/25 p-5 text-center text-xs text-slate-400">
          {vazioMsg}
        </div>
      ) : (
        <div className="space-y-1.5">
          {itens.map((item, idx) => {
            const clube = clubesPorId.get(item.idClubeAtual);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onAbrirFichaJogador(item.id)}
                className="w-full flex items-center justify-between gap-2.5 rounded-xl border border-white/8 bg-black/30 hover:bg-white/8 px-2.5 py-2 text-left transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black tabular-nums ${
                      idx === 0
                        ? 'bg-amber-400 text-slate-950'
                        : idx === 1
                          ? 'bg-slate-300 text-slate-950'
                          : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <PersonAvatar nome={item.nome} urlFoto={item.urlFoto} clube={clube} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <PosicaoBadge pos={item.posicaoDetalhada} />
                      <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                        {item.nome}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      <strong className="text-white">{clube?.nome}</strong> • {item.escalacoes}{' '}
                      {item.escalacoes === 1 ? 'rodada' : 'rodadas'}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums">{renderValor(item)}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function EstatisticasTab({
  historico,
  rodadasReveladas,
  clubes,
  clubesPorId,
  jogadoresPorId,
  tecnicosPorId,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  onIrParaEscalacao,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
}: EstatisticasTabProps) {
  const [subAba, setSubAba] = useState<SubAbaEstatisticasRota>(
    () => parsearRota(obterPathnameAtual()).subAbaEstatisticas ?? 'meu_time'
  );

  useEffect(() => {
    const caminho = construirCaminhoAba('estatisticas', { subAbaEstatisticas: subAba });
    const atual = obterPathnameAtual();
    const replace = atual === '/estatisticas' || atual === '/';
    navegarParaCaminho(caminho, replace);
  }, [subAba]);

  useEffect(() => {
    const onPopState = () => {
      const rota = parsearRota(obterPathnameAtual());
      if (rota.aba === 'estatisticas' && rota.subAbaEstatisticas) {
        setSubAba(rota.subAbaEstatisticas);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // === Dados agregados das 3 abas ===
  const statsMeuTime = useMemo(
    () =>
      calcularEstatisticasMeuTime({
        historico,
        rodadasReveladas,
        jogadoresPorId,
        clubesAtuaisJogadores,
      }),
    [historico, rodadasReveladas, jogadoresPorId, clubesAtuaisJogadores]
  );

  const statsJogadoresCamp = useMemo(
    () =>
      calcularEstatisticasJogadoresCampeonato({
        rodadasReveladas,
        jogadoresPorId,
        clubesAtuaisJogadores,
      }),
    [rodadasReveladas, jogadoresPorId, clubesAtuaisJogadores]
  );

  const statsTecnicosCamp = useMemo(
    () =>
      calcularEstatisticasTecnicosCampeonato({
        rodadasReveladas,
        tecnicosPorId,
        clubesAtuaisTecnicos,
      }),
    [rodadasReveladas, tecnicosPorId, clubesAtuaisTecnicos]
  );

  // === Filtros e ordenação da aba Jogadores ===
  const [buscaJog, setBuscaJog] = useState('');
  const [clubeJog, setClubeJog] = useState<number>(0);
  const [posJog, setPosJog] = useState<'TODAS' | PosicaoDetalhada>('TODAS');
  const [minJogosJog, setMinJogosJog] = useState<number>(1);
  const [ordemJogCol, setOrdemJogCol] = useState<ColunaOrdenacaoJogador>('pontosTotal');
  const [ordemJogDir, setOrdemJogDir] = useState<'desc' | 'asc'>('desc');
  const [paginaJog, setPaginaJog] = useState(1);

  useEffect(() => {
    setPaginaJog(1);
  }, [buscaJog, clubeJog, posJog, minJogosJog, ordemJogCol, ordemJogDir]);

  const jogadoresFiltradosOrdenados = useMemo(() => {
    const termo = normalizarTextoBusca(buscaJog);
    const filtrados = statsJogadoresCamp.filter((j) => {
      if (clubeJog !== 0 && !j.clubesIds.includes(clubeJog) && j.idClubeAtual !== clubeJog) {
        return false;
      }
      if (posJog !== 'TODAS') {
        if (posJog === 'DEF') {
          if (j.posicao !== 'DEF') return false;
        } else if (j.posicaoDetalhada !== posJog) {
          return false;
        }
      }
      if (j.jogos < minJogosJog) return false;
      if (termo) {
        const bateClube = j.clubesIds.some((cid) =>
          normalizarTextoBusca(clubesPorId.get(cid)?.nome ?? '').includes(termo)
        );
        if (
          !normalizarTextoBusca(j.nome).includes(termo) &&
          !normalizarTextoBusca(j.nomeOriginal).includes(termo) &&
          !bateClube
        ) {
          return false;
        }
      }
      return true;
    });

    const fator = ordemJogDir === 'desc' ? -1 : 1;
    return filtrados.sort((a, b) => {
      const va = a[ordemJogCol];
      const vb = b[ordemJogCol];
      if (va !== vb) return (va - vb) * fator;
      if (a.pontosTotal !== b.pontosTotal) return b.pontosTotal - a.pontosTotal;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }, [
    statsJogadoresCamp,
    buscaJog,
    clubeJog,
    posJog,
    minJogosJog,
    ordemJogCol,
    ordemJogDir,
    clubesPorId,
  ]);

  const totalPaginasJog = Math.max(
    1,
    Math.ceil(jogadoresFiltradosOrdenados.length / POR_PAGINA_TABELA)
  );
  const jogadoresVisiveis = jogadoresFiltradosOrdenados.slice(
    (paginaJog - 1) * POR_PAGINA_TABELA,
    paginaJog * POR_PAGINA_TABELA
  );

  const alternarOrdemJog = (col: ColunaOrdenacaoJogador) => {
    if (ordemJogCol === col) {
      setOrdemJogDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setOrdemJogCol(col);
      setOrdemJogDir('desc');
    }
  };

  // === Filtros e ordenação da aba Técnicos ===
  const [buscaTec, setBuscaTec] = useState('');
  const [clubeTec, setClubeTec] = useState<number>(0);
  const [minJogosTec, setMinJogosTec] = useState<number>(1);
  const [ordemTecCol, setOrdemTecCol] = useState<ColunaOrdenacaoTecnico>('pontosTotal');
  const [ordemTecDir, setOrdemTecDir] = useState<'desc' | 'asc'>('desc');

  const tecnicosFiltradosOrdenados = useMemo(() => {
    const termo = normalizarTextoBusca(buscaTec);
    const filtrados = statsTecnicosCamp.filter((t) => {
      if (clubeTec !== 0 && !t.clubesIds.includes(clubeTec) && t.idClubeAtual !== clubeTec) {
        return false;
      }
      if (t.jogos < minJogosTec) return false;
      if (termo) {
        const bateClube = t.clubesIds.some((cid) =>
          normalizarTextoBusca(clubesPorId.get(cid)?.nome ?? '').includes(termo)
        );
        if (
          !normalizarTextoBusca(t.nome).includes(termo) &&
          !normalizarTextoBusca(t.nomeOriginal).includes(termo) &&
          !bateClube
        ) {
          return false;
        }
      }
      return true;
    });

    const fator = ordemTecDir === 'desc' ? -1 : 1;
    return filtrados.sort((a, b) => {
      const va = a[ordemTecCol];
      const vb = b[ordemTecCol];
      if (va !== vb) return (va - vb) * fator;
      if (a.pontosTotal !== b.pontosTotal) return b.pontosTotal - a.pontosTotal;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }, [statsTecnicosCamp, buscaTec, clubeTec, minJogosTec, ordemTecCol, ordemTecDir, clubesPorId]);

  const alternarOrdemTec = (col: ColunaOrdenacaoTecnico) => {
    if (ordemTecCol === col) {
      setOrdemTecDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setOrdemTecCol(col);
      setOrdemTecDir('desc');
    }
  };

  const totalRodadasReveladas = Object.keys(rodadasReveladas).length;

  return (
    <div className="space-y-4">
      {/* Navegação das sub-abas da página Estatísticas */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/90 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubAba('meu_time')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'meu_time'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <BarChart3 className="h-4 w-4 shrink-0" />
            <span>Meu Time</span>
          </button>

          <button
            type="button"
            onClick={() => setSubAba('jogadores')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'jogadores'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>Jogadores</span>
            {statsJogadoresCamp.length > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                  subAba === 'jogadores'
                    ? 'bg-slate-950/15 text-slate-950'
                    : 'bg-white/10 text-slate-200'
                }`}
              >
                {statsJogadoresCamp.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubAba('tecnicos')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'tecnicos'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>Técnicos</span>
            {statsTecnicosCamp.length > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                  subAba === 'tecnicos'
                    ? 'bg-slate-950/15 text-slate-950'
                    : 'bg-white/10 text-slate-200'
                }`}
              >
                {statsTecnicosCamp.length}
              </span>
            )}
          </button>
        </div>

        <span className="px-2.5 text-xs font-bold text-slate-400 tabular-nums">
          {totalRodadasReveladas}{' '}
          {totalRodadasReveladas === 1 ? 'rodada computada' : 'rodadas computadas'}
        </span>
      </div>

      {/* Estado vazio se ainda não houver nenhuma rodada revelada */}
      {totalRodadasReveladas === 0 ? (
        <div className="rounded-3xl border border-dashed border-emerald-500/30 bg-slate-900/80 p-8 text-center space-y-3">
          <BarChart3 className="h-11 w-11 text-emerald-400 mx-auto" />
          <h2 className="text-lg font-black text-white">
            Estatísticas disponíveis após a 1ª rodada
          </h2>
          <p className="max-w-lg mx-auto text-xs sm:text-sm text-slate-300">
            Confirme e avance a Rodada 1 para liberar os gráficos do seu time e os tabelões
            completos de jogadores e técnicos sem nenhum spoiler.
          </p>
          <button
            type="button"
            onClick={onIrParaEscalacao}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950"
          >
            <Shield className="h-4 w-4" />
            Ir para Escalação
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <>
          {/* ================= ABA 1: MEU TIME ================= */}
          {subAba === 'meu_time' && (
            <div className="space-y-4">
              {/* 1. Gráfico combinado: Pontuação (colunas) + Patrimônio (linha) */}
              <GraficoPontuacaoPatrimonio series={statsMeuTime.seriesRodadas} />

              {/* 2. Gráficos de Gols e Assistências por rodada */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <GraficoColunasSimples
                  titulo="Total de gols por rodada (seu time)"
                  total={statsMeuTime.totalGols}
                  corBarra="rgba(22, 229, 125, 0.78)"
                  corBarraHover="#34D399"
                  corTextoBadge="bg-emerald-500/20 text-emerald-300"
                  rotuloUnidadeSingular="gol"
                  rotuloUnidadePlural="gols"
                  dados={statsMeuTime.seriesRodadas.map((s) => ({
                    rodada: s.rodada,
                    valor: s.gols,
                  }))}
                />

                <GraficoColunasSimples
                  titulo="Total de assistências por rodada (seu time)"
                  total={statsMeuTime.totalAssistencias}
                  corBarra="rgba(56, 189, 248, 0.78)"
                  corBarraHover="#7DD3FC"
                  corTextoBadge="bg-sky-500/20 text-sky-300"
                  rotuloUnidadeSingular="assistência"
                  rotuloUnidadePlural="assistências"
                  dados={statsMeuTime.seriesRodadas.map((s) => ({
                    rodada: s.rodada,
                    valor: s.assistencias,
                  }))}
                />
              </div>

              {/* 3. Top 10 Artilheiros e Top 10 Assistentes escalados pelo usuário */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <CardRankingMeuTime
                  titulo="Top 10 Artilheiros escalados por você"
                  subtitulo="Total de gols somados mesmo quando o jogador muda de clube."
                  icone={<Trophy className="h-4 w-4 text-emerald-400" />}
                  itens={statsMeuTime.topArtilheiros}
                  vazioMsg="Nenhum jogador escalado por você marcou gol ainda."
                  clubesPorId={clubesPorId}
                  onAbrirFichaJogador={onAbrirFichaJogador}
                  renderValor={(item) => (
                    <span className="inline-flex rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-black text-emerald-300 ring-1 ring-emerald-400/35">
                      {item.gols} {item.gols === 1 ? 'gol' : 'gols'}
                    </span>
                  )}
                />

                <CardRankingMeuTime
                  titulo="Top 10 Assistentes escalados por você"
                  subtitulo="Total de assistências somadas pelos atletas do seu time."
                  icone={<Sparkles className="h-4 w-4 text-sky-400" />}
                  itens={statsMeuTime.topAssistentes}
                  vazioMsg="Nenhum jogador escalado por você deu assistência ainda."
                  clubesPorId={clubesPorId}
                  onAbrirFichaJogador={onAbrirFichaJogador}
                  renderValor={(item) => (
                    <span className="inline-flex rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-black text-sky-300 ring-1 ring-sky-400/35">
                      {item.assistencias} {item.assistencias === 1 ? 'assist.' : 'assists.'}
                    </span>
                  )}
                />
              </div>

              {/* 4. Top 10 Mais Escalados e Top 10 Maior Pontuação Total escalados */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <CardRankingMeuTime
                  titulo="Top 10 Jogadores mais escalados por você"
                  subtitulo="Atletas que mais vezes vestiram a camisa do seu time."
                  icone={<Users className="h-4 w-4 text-amber-300" />}
                  itens={statsMeuTime.topMaisEscalados}
                  vazioMsg="Nenhuma escalação registrada ainda."
                  clubesPorId={clubesPorId}
                  onAbrirFichaJogador={onAbrirFichaJogador}
                  renderValor={(item) => (
                    <div>
                      <div className="text-xs font-black text-amber-300">
                        {item.escalacoes}× escalado
                      </div>
                      <div className="text-[10px] font-bold text-slate-400">
                        {formatarNumero(item.pontosTotal)} pts
                      </div>
                    </div>
                  )}
                />

                <CardRankingMeuTime
                  titulo="Top 10 Pontuação total (seus escalados)"
                  subtitulo="Jogadores que mais somaram pontos defendendo o seu time."
                  icone={<Award className="h-4 w-4 text-emerald-400" />}
                  itens={statsMeuTime.topPontuadores}
                  vazioMsg="Nenhuma pontuação registrada ainda."
                  clubesPorId={clubesPorId}
                  onAbrirFichaJogador={onAbrirFichaJogador}
                  renderValor={(item) => (
                    <div>
                      <div className="text-xs font-black text-emerald-300">
                        {formatarNumero(item.pontosTotal)} pts
                      </div>
                      <div className="text-[10px] font-bold text-slate-400">
                        Méd {formatarNumero(item.mediaPontos)}
                      </div>
                    </div>
                  )}
                />
              </div>
            </div>
          )}

          {/* ================= ABA 2: JOGADORES (TABELÃO COMPLETO) ================= */}
          {subAba === 'jogadores' && (
            <div className="space-y-3">
              {/* Barra de filtros */}
              <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-3.5 sm:p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-2 lg:col-span-4 relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={buscaJog}
                      onChange={(e) => setBuscaJog(e.target.value)}
                      placeholder="Buscar jogador ou clube..."
                      className="w-full rounded-xl border border-white/10 bg-black/45 py-2.5 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    {buscaJog && (
                      <button
                        type="button"
                        onClick={() => setBuscaJog('')}
                        aria-label="Limpar busca"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <select
                    value={clubeJog}
                    onChange={(e) => setClubeJog(Number(e.target.value))}
                    aria-label="Filtrar por clube"
                    className="lg:col-span-3 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value={0}>Todos os clubes</option>
                    {clubes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>

                  <select
                    value={posJog}
                    onChange={(e) => setPosJog(e.target.value as 'TODAS' | PosicaoDetalhada)}
                    aria-label="Filtrar por posição"
                    className="lg:col-span-3 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value="TODAS">Todas posições</option>
                    <option value="GOL">GOL — Goleiro</option>
                    <option value="LAT">LAT — Lateral</option>
                    <option value="ZAG">ZAG — Zagueiro</option>
                    <option value="DEF">DEF — Todos Defensores</option>
                    <option value="VOL">VOL — Volante</option>
                    <option value="MEI">MEI — Meia</option>
                    <option value="ATA">ATA — Atacante</option>
                  </select>

                  <select
                    value={minJogosJog}
                    onChange={(e) => setMinJogosJog(Number(e.target.value))}
                    aria-label="Mínimo de jogos"
                    className="lg:col-span-2 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value={1}>1+ jogo</option>
                    <option value={2}>2+ jogos</option>
                    <option value={3}>3+ jogos</option>
                    <option value={5}>5+ jogos</option>
                    <option value={10}>10+ jogos</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Mostrando <strong className="text-white">{jogadoresVisiveis.length}</strong> de{' '}
                    <strong className="text-white">{jogadoresFiltradosOrdenados.length}</strong>{' '}
                    jogadores que entraram em campo • Clique no cabeçalho de qualquer coluna para
                    ordenar
                  </span>

                  {totalPaginasJog > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={paginaJog <= 1}
                        onClick={() => setPaginaJog((p) => Math.max(1, p - 1))}
                        className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
                      >
                        Anterior
                      </button>
                      <span className="tabular-nums font-bold text-slate-200">
                        {paginaJog} / {totalPaginasJog}
                      </span>
                      <button
                        type="button"
                        disabled={paginaJog >= totalPaginasJog}
                        onClick={() => setPaginaJog((p) => Math.min(totalPaginasJog, p + 1))}
                        className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
                      >
                        Próxima
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Tabelão horizontal completo de Jogadores */}
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/90 shadow-xl">
                <table className="w-full text-left text-xs tabular-nums border-collapse">
                  <thead className="bg-slate-950/90 text-[10px] uppercase tracking-wider text-slate-300 sticky top-0 z-20">
                    <tr>
                      <th className="sticky left-0 z-30 bg-slate-950 px-3 py-3 min-w-[210px] border-r border-white/10">
                        Jogador
                      </th>
                      {COLUNAS_TABELAO_JOGADORES.map((col) => {
                        const ativa = ordemJogCol === col.chave;
                        return (
                          <th
                            key={col.chave}
                            title={col.titulo}
                            className="px-2.5 py-3 text-right whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() => alternarOrdemJog(col.chave)}
                              className={`inline-flex items-center justify-end gap-0.5 font-black transition-colors ${
                                ativa ? 'text-amber-300' : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              <span>{col.sigla}</span>
                              {ativa &&
                                (ordemJogDir === 'desc' ? (
                                  <ArrowDown className="h-3 w-3 shrink-0" />
                                ) : (
                                  <ArrowUp className="h-3 w-3 shrink-0" />
                                ))}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {jogadoresVisiveis.map((j, idx) => {
                      const clube = clubesPorId.get(j.idClubeAtual);
                      const rank = (paginaJog - 1) * POR_PAGINA_TABELA + idx + 1;
                      return (
                        <tr key={j.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="sticky left-0 z-10 bg-[#0B171D] px-3 py-2 border-r border-white/10">
                            <button
                              type="button"
                              onClick={() => onAbrirFichaJogador(j.id)}
                              className="flex items-center gap-2 min-w-0 text-left group"
                            >
                              <span className="w-6 shrink-0 text-[10px] font-black text-slate-500">
                                #{rank}
                              </span>
                              <PersonAvatar
                                nome={j.nome}
                                urlFoto={j.urlFoto}
                                clube={clube}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1">
                                  <PosicaoBadge pos={j.posicaoDetalhada} />
                                  <span className="max-w-[125px] truncate font-extrabold text-white group-hover:text-emerald-300">
                                    {j.nome}
                                  </span>
                                </div>
                                <div className="truncate text-[10px] font-semibold text-slate-400">
                                  {clube?.nome}
                                </div>
                              </div>
                            </button>
                          </td>
                          {COLUNAS_TABELAO_JOGADORES.map((col) => {
                            const val = j[col.chave];
                            const ativo = ordemJogCol === col.chave;
                            const texto =
                              col.formato === 'pontos'
                                ? formatarNumero(val, 2)
                                : col.formato === 'decimal'
                                  ? formatarNumero(val, 1)
                                  : String(val);
                            const cor =
                              col.chave === 'pontosTotal' || col.chave === 'mediaPontos'
                                ? val > 0
                                  ? 'font-black text-emerald-300'
                                  : val < 0
                                    ? 'font-black text-rose-300'
                                    : 'text-slate-400'
                                : val === 0
                                  ? 'text-slate-600'
                                  : col.destaque === 'positivo'
                                    ? 'font-bold text-emerald-200'
                                    : col.destaque === 'negativo'
                                      ? 'font-bold text-rose-300'
                                      : 'font-semibold text-slate-200';
                            return (
                              <td
                                key={col.chave}
                                className={`px-2.5 py-2 text-right whitespace-nowrap ${cor} ${
                                  ativo ? 'bg-amber-400/5' : ''
                                }`}
                              >
                                {texto}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}

                    {jogadoresVisiveis.length === 0 && (
                      <tr>
                        <td
                          colSpan={COLUNAS_TABELAO_JOGADORES.length + 1}
                          className="px-4 py-8 text-center text-sm text-slate-400"
                        >
                          Nenhum jogador encontrado com os filtros atuais.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= ABA 3: TÉCNICOS (TABELÃO COMPLETO) ================= */}
          {subAba === 'tecnicos' && (
            <div className="space-y-3">
              {/* Barra de filtros dos técnicos */}
              <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-3.5 sm:p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-2 lg:col-span-6 relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={buscaTec}
                      onChange={(e) => setBuscaTec(e.target.value)}
                      placeholder="Buscar técnico ou clube..."
                      className="w-full rounded-xl border border-white/10 bg-black/45 py-2.5 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    {buscaTec && (
                      <button
                        type="button"
                        onClick={() => setBuscaTec('')}
                        aria-label="Limpar busca"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <select
                    value={clubeTec}
                    onChange={(e) => setClubeTec(Number(e.target.value))}
                    aria-label="Filtrar técnicos por clube"
                    className="lg:col-span-4 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value={0}>Todos os clubes</option>
                    {clubes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>

                  <select
                    value={minJogosTec}
                    onChange={(e) => setMinJogosTec(Number(e.target.value))}
                    aria-label="Mínimo de jogos dos técnicos"
                    className="lg:col-span-2 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value={1}>1+ jogo</option>
                    <option value={2}>2+ jogos</option>
                    <option value={3}>3+ jogos</option>
                    <option value={5}>5+ jogos</option>
                  </select>
                </div>

                <div className="text-xs text-slate-400">
                  Mostrando{' '}
                  <strong className="text-white">{tecnicosFiltradosOrdenados.length}</strong>{' '}
                  técnicos • Clique no cabeçalho de qualquer coluna para ordenar
                </div>
              </div>

              {/* Tabelão horizontal completo de Técnicos */}
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/90 shadow-xl">
                <table className="w-full text-left text-xs tabular-nums border-collapse">
                  <thead className="bg-slate-950/90 text-[10px] uppercase tracking-wider text-slate-300 sticky top-0 z-20">
                    <tr>
                      <th className="sticky left-0 z-30 bg-slate-950 px-3 py-3 min-w-[215px] border-r border-white/10">
                        Técnico
                      </th>
                      {COLUNAS_TABELAO_TECNICOS.map((col) => {
                        const ativa = ordemTecCol === col.chave;
                        return (
                          <th
                            key={col.chave}
                            title={col.titulo}
                            className="px-2.5 py-3 text-right whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() => alternarOrdemTec(col.chave)}
                              className={`inline-flex items-center justify-end gap-0.5 font-black transition-colors ${
                                ativa ? 'text-amber-300' : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              <span>{col.sigla}</span>
                              {ativa &&
                                (ordemTecDir === 'desc' ? (
                                  <ArrowDown className="h-3 w-3 shrink-0" />
                                ) : (
                                  <ArrowUp className="h-3 w-3 shrink-0" />
                                ))}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {tecnicosFiltradosOrdenados.map((t, idx) => {
                      const clube = clubesPorId.get(t.idClubeAtual);
                      return (
                        <tr key={t.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="sticky left-0 z-10 bg-[#0B171D] px-3 py-2 border-r border-white/10">
                            <button
                              type="button"
                              onClick={() => onAbrirFichaTecnico(t.id)}
                              className="flex items-center gap-2 min-w-0 text-left group"
                            >
                              <span className="w-6 shrink-0 text-[10px] font-black text-slate-500">
                                #{idx + 1}
                              </span>
                              <PersonAvatar
                                nome={t.nome}
                                urlFoto={t.urlFoto}
                                clube={clube}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1">
                                  <PosicaoBadge pos="TEC" />
                                  <span className="max-w-[130px] truncate font-extrabold text-white group-hover:text-emerald-300">
                                    {t.nome}
                                  </span>
                                </div>
                                <div className="truncate text-[10px] font-semibold text-slate-400">
                                  {clube?.nome}
                                </div>
                              </div>
                            </button>
                          </td>
                          {COLUNAS_TABELAO_TECNICOS.map((col) => {
                            const val = t[col.chave];
                            const ativo = ordemTecCol === col.chave;
                            const texto =
                              col.formato === 'pct'
                                ? `${formatarNumero(val, 1)}%`
                                : col.formato === 'pontos'
                                  ? formatarNumero(val, 2)
                                  : String(val);
                            const cor =
                              col.chave === 'pontosTotal' || col.chave === 'mediaPontos'
                                ? val > 0
                                  ? 'font-black text-emerald-300'
                                  : val < 0
                                    ? 'font-black text-rose-300'
                                    : 'text-slate-400'
                                : val === 0
                                  ? 'text-slate-600'
                                  : col.destaque === 'positivo'
                                    ? 'font-bold text-emerald-200'
                                    : col.destaque === 'negativo'
                                      ? 'font-bold text-rose-300'
                                      : 'font-semibold text-slate-200';
                            return (
                              <td
                                key={col.chave}
                                className={`px-2.5 py-2 text-right whitespace-nowrap ${cor} ${
                                  ativo ? 'bg-amber-400/5' : ''
                                }`}
                              >
                                {texto}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}

                    {tecnicosFiltradosOrdenados.length === 0 && (
                      <tr>
                        <td
                          colSpan={COLUNAS_TABELAO_TECNICOS.length + 1}
                          className="px-4 py-8 text-center text-sm text-slate-400"
                        >
                          Nenhum técnico encontrado com os filtros atuais.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
