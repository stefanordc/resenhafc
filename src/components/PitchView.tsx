import { useState, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  HeartPulse,
  Info,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  POSICOES_ORDEM,
  POSICAO_ROTULO,
  calcularMetaValorizacao,
  type Clube,
  type Escalacao,
  type FormacaoId,
  type JogadorCatalogo,
  type Posicao,
  type ProximoConfronto,
  type TecnicoCatalogo,
  type ValidacaoEscalacao,
} from '../engine';
import {
  distribuirDefensoresNosSlots,
  type RegistroIndisponibilidade,
} from '../engine/editorHelpers';
import { ClubBadge, PersonAvatar, PosicaoBadge } from './BrandMark';

interface PitchViewProps {
  rodadaAtual: number;
  confirmada: boolean;
  mercadoFechado?: boolean;
  fechamentoMercadoTexto?: string | null;
  podeAvancarRodada?: boolean;
  carregandoAvanco: boolean;
  escalacao: Escalacao;
  caixa: number;
  patrimonio: number;
  custoTotal: number;
  validacao: ValidacaoEscalacao;
  kValorizacao: number;
  clubesPorId: Map<number, Clube>;
  proximosConfrontos: Map<number, ProximoConfronto>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  precosJogadores: Record<number, number>;
  precosTecnicos: Record<number, number>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  indisponiveisPorJogador?: Record<number, RegistroIndisponibilidade>;
  onMudarFormacao: (f: FormacaoId) => void;
  onAbrirMercadoPosicao: (pos: Posicao | 'LAT' | 'TEC', modoReserva?: boolean, tetoPreco?: number) => void;
  onRemoverTitular: (idJogador: number) => void;
  onRemoverReserva: (pos: Posicao) => void;
  onRemoverTecnico: () => void;
  onDropJogador: (idJogador: number, destino: 'titular' | 'reserva', posAlvo?: Posicao) => void;
  onDropTecnico: (idTecnico: number) => void;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
  onLimparTime: () => void;
  onAutoEscalar: () => void;
  onConfirmarEscalacao: () => void;
  onAvancarRodada: () => void;
}

const FORMACOES_LISTA: FormacaoId[] = [
  '4-3-3',
  '4-4-2',
  '3-4-3',
  '3-5-2',
  '4-5-1',
  '5-3-2',
  '5-4-1',
];

function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length <= 1) return nome;
  if (nome.length <= 14) return nome;
  return `${partes[0]} ${partes[partes.length - 1]}`;
}

export function PitchView({
  rodadaAtual,
  confirmada,
  mercadoFechado = false,
  fechamentoMercadoTexto = null,
  podeAvancarRodada = true,
  carregandoAvanco,
  escalacao,
  caixa,
  patrimonio,
  custoTotal,
  validacao,
  kValorizacao,
  clubesPorId,
  proximosConfrontos,
  jogadoresPorId,
  tecnicosPorId,
  precosJogadores,
  precosTecnicos,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  indisponiveisPorJogador,
  onMudarFormacao,
  onAbrirMercadoPosicao,
  onRemoverTitular,
  onRemoverReserva,
  onRemoverTecnico,
  onDropJogador,
  onDropTecnico,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
  onLimparTime,
  onAutoEscalar,
  onConfirmarEscalacao,
  onAvancarRodada,
}: PitchViewProps) {
  const [modalConfirmar, setModalConfirmar] = useState(false);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  const formacaoCfg = FORMACOES[escalacao.formacao];

  // Agrupa titulares por posição
  const titularesPorPosicao: Record<Posicao, number[]> = {
    GOL: [],
    DEF: [],
    MEI: [],
    ATA: [],
  };
  for (const id of escalacao.titulares) {
    const j = jogadoresPorId.get(id);
    if (j) titularesPorPosicao[j.posicao].push(id);
  }

  const menorPrecoPorPosicao = (pos: Posicao): number | undefined => {
    const lista = titularesPorPosicao[pos];
    if (lista.length === 0) return undefined;
    return Math.min(...lista.map((id) => precosJogadores[id] ?? 0));
  };

  const handleDrop = (
    e: DragEvent,
    destino: 'titular' | 'reserva' | 'tecnico',
    posAlvo?: Posicao
  ) => {
    e.preventDefault();
    setDragOverSlot(null);
    if (mercadoFechado) return;
    const tipo = e.dataTransfer.getData('text/resenha-tipo');
    const idNum = Number(e.dataTransfer.getData('text/resenha-id'));
    if (!idNum) return;
    if (tipo === 'tecnico' && destino === 'tecnico') {
      onDropTecnico(idNum);
    } else if (tipo === 'jogador' && destino !== 'tecnico') {
      onDropJogador(idNum, destino, posAlvo);
    }
  };

  const linhasCampo: Posicao[] = ['ATA', 'MEI', 'DEF', 'GOL'];
  const tecEscalado =
    escalacao.idTecnico !== null ? tecnicosPorId.get(escalacao.idTecnico) : undefined;
  const precoTec = tecEscalado ? (precosTecnicos[tecEscalado.id] ?? tecEscalado.precoInicial) : 0;

  return (
    <div className="space-y-4">
      {/* Banner de Mercado Fechado (ou aviso de horário de fechamento) */}
      {mercadoFechado ? (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-950/55 px-4 py-3 flex items-center gap-3 shadow-lg">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/25 text-rose-200">
            <Lock className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black text-rose-100">
              Mercado fechado para a Rodada {rodadaAtual}
            </div>
            <div className="text-[11px] sm:text-xs text-rose-200/85">
              Enquanto o mercado estiver fechado, nenhum técnico pode alterar a escalação do time.
            </div>
          </div>
        </div>
      ) : fechamentoMercadoTexto ? (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-950/30 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-amber-200">
            Fechamento do mercado: <strong>{fechamentoMercadoTexto}</strong>
          </span>
        </div>
      ) : null}

      {/* Barra superior de finanças e formação */}
      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-950/50 p-3 sm:p-4 backdrop-blur-sm">
        <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
          <div className="min-w-0 rounded-xl bg-black/35 p-2 sm:p-3 border border-white/5">
            <div className="truncate text-[10px] sm:text-[11px] uppercase tracking-wider text-emerald-300/75 font-semibold">
              Patrimônio
            </div>
            <div className="mt-0.5 truncate text-sm xs:text-base sm:text-xl font-black text-emerald-300 tabular-nums">
              {formatCurrency(patrimonio, true)}
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-black/35 p-2 sm:p-3 border border-white/5">
            <div className="truncate text-[10px] sm:text-[11px] uppercase tracking-wider text-emerald-300/75 font-semibold">
              Custo do time
            </div>
            <div className="mt-0.5 truncate text-sm xs:text-base sm:text-xl font-black text-white tabular-nums">
              {formatCurrency(custoTotal, true)}
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-black/35 p-2 sm:p-3 border border-white/5">
            <div className="truncate text-[10px] sm:text-[11px] uppercase tracking-wider text-emerald-300/75 font-semibold">
              Saldo em caixa
            </div>
            <div
              className={`mt-0.5 truncate text-sm xs:text-base sm:text-xl font-black tabular-nums ${
                caixa < 0 ? 'text-rose-400' : 'text-amber-300'
              }`}
            >
              {formatCurrency(caixa, true)}
            </div>
          </div>
        </div>

        {/* Formação + ações rápidas */}
        <div className="mt-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
            <span className="text-xs font-bold text-slate-300 mr-0.5 shrink-0">Formação:</span>
            {FORMACOES_LISTA.map((f) => {
              const ativo = escalacao.formacao === f;
              return (
                <button
                  key={f}
                  type="button"
                  disabled={mercadoFechado}
                  onClick={() => onMudarFormacao(f)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-transform active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed ${
                    ativo
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {f}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end sm:justify-start gap-2 shrink-0">
            <button
              type="button"
              disabled={mercadoFechado}
              onClick={onAutoEscalar}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/30 hover:bg-emerald-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-transform active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Sugerir time
            </button>
            <button
              type="button"
              disabled={mercadoFechado}
              onClick={onLimparTime}
              className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar
            </button>
          </div>
        </div>
      </div>

      {/* Campinho visto de cima */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-emerald-400/35 varzea-pitch p-2 xs:p-3 sm:p-5 3xl:p-6 shadow-2xl">
        {/* Marcações do gramado em giz */}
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
          {/* Área superior */}
          <rect x="108" y="12" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="150" y="12" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          {/* Área inferior */}
          <rect x="108" y="474" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="150" y="520" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        </svg>

        {/* Selo de rodada no canto superior */}
        <div className="relative z-10 mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-400/40 backdrop-blur-sm">
            Rodada {rodadaAtual} • {escalacao.formacao}
          </span>
          <span className="hidden lg:inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-emerald-100/80">
            Toque em uma vaga ou arraste do mercado
          </span>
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
            const temLaterais = pos === 'DEF' && totalVagas >= 4;
            return (
              <div
                key={pos}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot(`tit-${pos}`);
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDrop(e, 'titular', pos)}
                className={`flex items-stretch justify-center rounded-2xl p-1 sm:p-1.5 transition-transform ${
                  linhaDensa ? 'gap-1 xs:gap-1.5 sm:gap-2.5' : 'gap-1.5 xs:gap-2 sm:gap-3'
                } ${
                  dragOverSlot === `tit-${pos}`
                    ? 'bg-amber-400/20 ring-2 ring-amber-300/70'
                    : ''
                }`}
              >
                {slotsLinha.map((idJog, idx) => {
                  const jog = idJog !== undefined ? jogadoresPorId.get(idJog) : undefined;
                  const ehVagaLateral = temLaterais && (idx === 0 || idx === totalVagas - 1);
                  const larguraVaga = linhaDensa
                    ? 'flex-1 min-w-0 max-w-[116px] sm:max-w-[126px] 3xl:max-w-[152px]'
                    : totalVagas === 4
                      ? 'flex-1 min-w-0 max-w-[114px] sm:max-w-[128px] 3xl:max-w-[154px]'
                      : 'w-[clamp(76px,26vw,116px)] sm:w-[118px] 3xl:w-[148px]';

                  if (!jog) {
                    return (
                      <motion.button
                        key={`${pos}-vaga-${idx}`}
                        type="button"
                        disabled={mercadoFechado}
                        whileHover={!mercadoFechado ? { scale: 1.04 } : undefined}
                        whileTap={!mercadoFechado ? { scale: 0.96 } : undefined}
                        onClick={() =>
                          !mercadoFechado && onAbrirMercadoPosicao(ehVagaLateral ? 'LAT' : pos, false)
                        }
                        className={`group flex ${larguraVaga} flex-col items-center justify-center rounded-xl sm:rounded-2xl border-2 border-dashed border-white/40 bg-black/35 px-1 sm:px-2 py-2.5 sm:py-3 text-center backdrop-blur-xs hover:border-amber-300 hover:bg-black/50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors`}
                      >
                        <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-white/15 text-white group-hover:bg-amber-400 group-hover:text-slate-950 transition-colors">
                          <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        </span>
                        <span className="mt-1 sm:mt-1.5 text-[10px] sm:text-[11px] font-extrabold text-white">
                          {ehVagaLateral ? 'LAT' : temLaterais ? 'ZAG' : pos}
                        </span>
                        <span className="hidden xs:inline text-[9px] sm:text-[10px] text-emerald-200/75">
                          Escalar
                        </span>
                      </motion.button>
                    );
                  }

                  const idClube = clubesAtuaisJogadores[jog.id] ?? jog.idClubeInicial;
                  const clube = clubesPorId.get(idClube);
                  const confronto = proximosConfrontos.get(idClube);
                  const preco = precosJogadores[jog.id] ?? jog.precoInicial;
                  const meta = calcularMetaValorizacao(preco, kValorizacao);

                  return (
                    <motion.div
                      key={jog.id}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.16 }}
                      className={`group/card relative flex ${larguraVaga} flex-col items-center rounded-xl sm:rounded-2xl bg-slate-950/90 p-1.5 sm:p-2 3xl:p-2.5 text-center shadow-lg ring-1 ring-white/20 backdrop-blur-sm`}
                    >
                      {!mercadoFechado && (
                        <button
                          type="button"
                          onClick={() => onRemoverTitular(jog.id)}
                          aria-label={`Remover ${jog.nome}`}
                          title={`Retirar ${jog.nome} da escalação`}
                          className="absolute -right-1 -top-1 sm:-right-1.5 sm:-top-1.5 z-10 flex h-5 w-5 sm:h-5.5 sm:w-5.5 items-center justify-center rounded-full bg-rose-600 text-white shadow-md hover:bg-rose-500 opacity-100 lg:opacity-0 lg:group-hover/card:opacity-100 focus-visible:opacity-100 transition-all active:scale-90 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onAbrirFichaJogador(jog.id)}
                        className="flex flex-col items-center w-full min-w-0 rounded-lg"
                      >
                        <PersonAvatar
                          nome={jog.nome}
                          urlFoto={jog.urlFoto}
                          clube={clube}
                          size={linhaDensa ? 'xs' : 'sm'}
                        />
                        {indisponiveisPorJogador?.[jog.id] && (
                          <span
                            className={`mt-1 inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[8px] sm:text-[9px] font-black uppercase ${
                              indisponiveisPorJogador[jog.id]!.status === 'suspenso'
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-rose-500 text-white'
                            }`}
                          >
                            {indisponiveisPorJogador[jog.id]!.status === 'suspenso' ? (
                              <Ban className="h-2.5 w-2.5" />
                            ) : (
                              <HeartPulse className="h-2.5 w-2.5" />
                            )}
                            {indisponiveisPorJogador[jog.id]!.status === 'suspenso'
                              ? 'Suspenso'
                              : 'Lesionado'}
                          </span>
                        )}
                        <span
                          className={`mt-1 sm:mt-1.5 w-full truncate font-extrabold text-white ${
                            linhaDensa ? 'text-[9px] xs:text-[10px] sm:text-[11px]' : 'text-[10px] sm:text-[11px]'
                          }`}
                        >
                          {nomeCurto(jog.nome)}
                        </span>
                        <span
                          className={`w-full truncate text-[8px] sm:text-[9px] font-medium text-slate-300 ${
                            linhaDensa ? 'hidden xs:block' : 'block'
                          }`}
                        >
                          {clube?.nome}
                        </span>
                        {confronto && (
                          <span
                            title={`Próximo: ${confronto.mando === 'C' ? 'Casa vs' : 'Fora @'} ${confronto.adversario.nome}`}
                            className={`w-full truncate text-[8px] sm:text-[9px] font-bold text-amber-200/90 ${
                              linhaDensa ? 'hidden sm:block' : 'block'
                            }`}
                          >
                            {confronto.mando === 'C' ? 'vs' : '@'} {confronto.adversario.sigla} ({confronto.mando})
                          </span>
                        )}
                        <div className="mt-0.5 flex items-center justify-center gap-1 text-[9px] sm:text-[10px] tabular-nums max-w-full">
                          <span className="font-bold text-amber-300">
                            {preco.toFixed(2).replace('.', ',')}
                          </span>
                          <span className="hidden sm:inline text-slate-400">•</span>
                          <span
                            className="hidden sm:inline text-emerald-300/90"
                            title="Meta para valorizar"
                          >
                            M {meta.toFixed(1).replace('.', ',')}
                          </span>
                        </div>
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Área técnica (Técnico) na lateral inferior */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverSlot('tecnico');
          }}
          onDragLeave={() => setDragOverSlot(null)}
          onDrop={(e) => handleDrop(e, 'tecnico')}
          className={`relative z-10 mt-3 sm:mt-4 flex flex-col xs:flex-row xs:items-center justify-between gap-2.5 sm:gap-3 rounded-2xl border border-white/20 bg-black/45 p-2.5 sm:p-3 backdrop-blur-sm ${
            dragOverSlot === 'tecnico' ? 'ring-2 ring-amber-300' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <PosicaoBadge pos="TEC" />
            {tecEscalado ? (
              <button
                type="button"
                onClick={() => onAbrirFichaTecnico(tecEscalado.id)}
                className="flex items-center gap-2 min-w-0 text-left"
              >
                <PersonAvatar
                  nome={tecEscalado.nome}
                  urlFoto={tecEscalado.urlFoto}
                  clube={clubesPorId.get(
                    clubesAtuaisTecnicos[tecEscalado.id] ?? tecEscalado.idClubeInicial
                  )}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-white">
                    {tecEscalado.nome}
                  </div>
                  <div className="text-[11px] text-emerald-200/80 tabular-nums truncate">
                    {
                      clubesPorId.get(
                        clubesAtuaisTecnicos[tecEscalado.id] ?? tecEscalado.idClubeInicial
                      )?.nome
                    }
                    {(() => {
                      const idCTec =
                        clubesAtuaisTecnicos[tecEscalado.id] ?? tecEscalado.idClubeInicial;
                      const confTec = proximosConfrontos.get(idCTec);
                      return confTec
                        ? ` (${confTec.mando === 'C' ? 'vs' : '@'} ${confTec.adversario.nome})`
                        : '';
                    })()}{' '}
                    • {formatCurrency(precoTec, true)} • Meta:{' '}
                    {calcularMetaValorizacao(precoTec, kValorizacao).toFixed(2).replace('.', ',')} pts
                  </div>
                </div>
              </button>
            ) : (
              <div className="text-xs text-slate-300">
                Nenhum técnico escalado (obrigatório)
              </div>
            )}
          </div>

          {!mercadoFechado && (
            <div className="flex items-center justify-end gap-1.5 shrink-0">
              {tecEscalado && (
                <button
                  type="button"
                  onClick={onRemoverTecnico}
                  className="rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                >
                  Remover
                </button>
              )}
              <button
                type="button"
                onClick={() => onAbrirMercadoPosicao('TEC', false)}
                className="rounded-lg bg-purple-500/30 px-3 py-1.5 text-xs font-bold text-purple-100 ring-1 ring-purple-400/40 hover:bg-purple-500/40"
              >
                {tecEscalado ? 'Trocar' : 'Escolher'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Banco de reservas (opcionais, sem gastar orçamento) */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <Users className="h-4 w-4 text-emerald-400" />
              Banco de reservas (opcional)
            </h3>
            <p className="text-xs text-slate-400">
              Não gasta orçamento. Cada reserva precisa custar até o valor do titular mais barato da posição.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          {POSICOES_ORDEM.map((pos) => {
            const idRes = escalacao.reservas[pos];
            const resJog = idRes !== undefined ? jogadoresPorId.get(idRes) : undefined;
            const teto = menorPrecoPorPosicao(pos);

            return (
              <div
                key={`res-${pos}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot(`res-${pos}`);
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDrop(e, 'reserva', pos)}
                className={`group/res relative rounded-xl border p-2.5 transition-colors ${
                  dragOverSlot === `res-${pos}`
                    ? 'border-amber-300 bg-amber-400/15'
                    : 'border-white/10 bg-black/30'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <PosicaoBadge pos={pos} />
                  {teto !== undefined && (
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      até {teto.toFixed(2).replace('.', ',')}
                    </span>
                  )}
                </div>

                {resJog ? (
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAbrirFichaJogador(resJog.id)}
                      className="flex items-center gap-1.5 min-w-0 text-left"
                    >
                      <PersonAvatar
                        nome={resJog.nome}
                        urlFoto={resJog.urlFoto}
                        clube={clubesPorId.get(
                          clubesAtuaisJogadores[resJog.id] ?? resJog.idClubeInicial
                        )}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          {nomeCurto(resJog.nome)}
                        </div>
                        <div className="text-[10px] text-amber-300 tabular-nums">
                          {(precosJogadores[resJog.id] ?? resJog.precoInicial)
                            .toFixed(2)
                            .replace('.', ',')}{' '}
                          {APP_CONFIG.currency.symbol}
                        </div>
                      </div>
                    </button>
                    {!mercadoFechado && (
                      <button
                        type="button"
                        onClick={() => onRemoverReserva(pos)}
                        aria-label={`Remover reserva ${POSICAO_ROTULO[pos]}`}
                        title={`Retirar ${resJog.nome} do banco`}
                        className="absolute -right-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow-md hover:bg-rose-500 opacity-100 lg:opacity-0 lg:group-hover/res:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={mercadoFechado || teto === undefined}
                    onClick={() => !mercadoFechado && onAbrirMercadoPosicao(pos, true, teto)}
                    className="w-full rounded-lg border border-dashed border-white/15 py-2 text-xs font-semibold text-slate-300 hover:border-emerald-400 hover:text-emerald-200 disabled:opacity-40 transition-colors"
                  >
                    {mercadoFechado
                      ? 'Mercado fechado'
                      : teto === undefined
                        ? 'Escale um titular'
                        : '+ Escolher reserva'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Resumo de clube máximo + validação + CTA Confirmar / Avançar */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 space-y-3">
        {!validacao.valida && !confirmada && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Pendências para confirmar a Rodada {rodadaAtual}:
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validacao.erros.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {Object.keys(validacao.contagemPorClube).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
            <span className="font-semibold text-slate-400">Limite por clube (máx. {APP_CONFIG.season.maxPerClub}):</span>
            {Object.entries(validacao.contagemPorClube)
              .sort((a, b) => b[1] - a[1])
              .map(([cidStr, qtd]) => {
                const c = clubesPorId.get(Number(cidStr));
                const estouro = qtd > APP_CONFIG.season.maxPerClub;
                return (
                  <span
                    key={cidStr}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold tabular-nums ${
                      estouro
                        ? 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/50'
                        : 'bg-white/5 text-slate-200'
                    }`}
                  >
                    <ClubBadge clube={c} size="xs" />
                    {c?.nome ?? cidStr}: {qtd}/{APP_CONFIG.season.maxPerClub}
                  </span>
                );
              })}
          </div>
        )}

        <div className="flex flex-col items-stretch gap-2.5">
          {mercadoFechado ? (
            <div className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 px-4 py-3 text-sm font-bold text-rose-200 ring-1 ring-rose-400/35 text-center">
              <Lock className="h-4 w-4 shrink-0" />
              Mercado fechado — alterações na escalação estão bloqueadas.
            </div>
          ) : !confirmada ? (
            <motion.button
              type="button"
              disabled={!validacao.valida}
              whileHover={validacao.valida ? { scale: 1.01 } : undefined}
              whileTap={validacao.valida ? { scale: 0.98 } : undefined}
              onClick={() => setModalConfirmar(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 disabled:shadow-none transition-colors"
            >
              <ShieldCheck className="h-5 w-5" />
              Confirmar escalação da Rodada {rodadaAtual}
            </motion.button>
          ) : (
            <>
              <div className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 px-4 py-3 text-sm font-bold text-emerald-300 ring-1 ring-emerald-400/35 text-center">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {podeAvancarRodada
                  ? `Escalação confirmada para a Rodada ${rodadaAtual}! Você ainda pode editar antes de avançar.`
                  : `Escalação confirmada para a Rodada ${rodadaAtual}! Você ainda pode editar até o fechamento da rodada.`}
              </div>
              {podeAvancarRodada && (
                <motion.button
                  type="button"
                  disabled={carregandoAvanco || !validacao.valida}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onAvancarRodada}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-400/25 hover:bg-amber-300 disabled:opacity-60 transition-colors"
                >
                  {carregandoAvanco
                    ? 'Apitando o jogo e atualizando todos os técnicos...'
                    : rodadaAtual < APP_CONFIG.season.totalRounds
                      ? `Avançar para a Rodada ${rodadaAtual + 1}`
                      : 'Encerrar Rodada 38 e finalizar temporada'}
                  <ArrowRight className="h-5 w-5" />
                </motion.button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modal de confirmação antes de salvar */}
      <AnimatePresence>
        {modalConfirmar && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-emerald-500/30 bg-slate-900 p-4 sm:p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                  <Info className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-black text-white">
                    Confirmar escalação da Rodada {rodadaAtual}?
                  </h3>
                  <p className="mt-1 text-sm text-slate-300">
                    Sua escalação ficará salva para a Rodada {rodadaAtual}. Você ainda poderá editar titulares, técnico ou reservas a qualquer momento{' '}
                    {podeAvancarRodada ? (
                      <>
                        antes de clicar em <strong>Avançar</strong>.
                      </>
                    ) : (
                      'até o fechamento da rodada.'
                    )}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-black/35 p-3 text-xs text-slate-300 space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span>Formação</span>
                  <strong className="text-white">{escalacao.formacao}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Custo do time</span>
                  <strong className="text-white">{formatCurrency(custoTotal)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Saldo restante</span>
                  <strong className="text-amber-300">{formatCurrency(caixa)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Reservas escolhidos</span>
                  <strong className="text-emerald-300">
                    {Object.keys(escalacao.reservas).length}/4
                  </strong>
                </div>
              </div>

              <div className="flex flex-col-reverse xs:flex-row items-stretch xs:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalConfirmar(false)}
                  className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/15"
                >
                  Revisar time
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalConfirmar(false);
                    onConfirmarEscalacao();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar mesmo assim
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
