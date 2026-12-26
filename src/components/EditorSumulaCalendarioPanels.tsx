import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Clock,
  Filter,
  Loader2,
  Lock,
  LockOpen,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { Clube, JogadorCatalogo, PartidaAgenda } from '../engine';
import {
  calcularSuspensoesAutomaticasSumula,
  filtrarJogosCalendario,
  mercadoEstaFechadoPorConfig,
  type CartaoSumulaRegistro,
  type GolSumulaRegistro,
  type JogoDesmarcadoCalendario,
  type MercadoConfigRodada,
  type ModoFiltroClubeCalendario,
  type SumulaJogoRegistro,
  type TipoCartaoSumula,
} from '../engine/editorHelpers';
import { ClubBadge, PersonAvatar, PosicaoBadge } from './BrandMark';

interface FechamentoMercadoEditorPanelProps {
  temporada: number;
  rodadaAtual: number;
  config: MercadoConfigRodada | null;
  agoraMs: number;
  onSalvarConfig: (params: {
    rodada: number;
    fechamentoEm: string | null;
    fechadoManual?: boolean;
  }) => Promise<{ ok: boolean; erro?: string }>;
  onAbrirMercado: (rodada: number) => Promise<{ ok: boolean; erro?: string }>;
}

function extrairDataEHoraFechamento(fechamentoEm: string | null | undefined): {
  data: string;
  hora: string;
} {
  if (!fechamentoEm) return { data: '', hora: '' };
  const limpo = fechamentoEm.trim();
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(limpo);
  if (!m) return { data: '', hora: '' };
  return { data: m[1]!, hora: m[2]! };
}

function formatarFechamentoLegivel(fechamentoEm: string | null | undefined): string {
  const { data, hora } = extrairDataEHoraFechamento(fechamentoEm);
  if (!data) return 'Sem data definida';
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}${hora ? ` às ${hora}` : ''} (Brasília)`;
}

function formatarContagemRegressiva(fechamentoEm: string | null | undefined, agoraMs: number): string | null {
  if (!fechamentoEm) return null;
  const raw = fechamentoEm.trim();
  const norm =
    /[zZ]$|[+-]\d{2}:\d{2}$/.test(raw)
      ? raw
      : raw.length === 16
        ? `${raw}:00-03:00`
        : `${raw}-03:00`;
  const ts = Date.parse(norm);
  if (!Number.isFinite(ts) || ts <= agoraMs) return null;
  const diffSec = Math.floor((ts - agoraMs) / 1000);
  const dias = Math.floor(diffSec / 86400);
  const horas = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const segs = diffSec % 60;
  const partes: string[] = [];
  if (dias > 0) partes.push(`${dias}d`);
  partes.push(`${String(horas).padStart(2, '0')}h`);
  partes.push(`${String(mins).padStart(2, '0')}m`);
  partes.push(`${String(segs).padStart(2, '0')}s`);
  return partes.join(' ');
}

export function FechamentoMercadoEditorPanel({
  temporada,
  rodadaAtual,
  config,
  agoraMs,
  onSalvarConfig,
  onAbrirMercado,
}: FechamentoMercadoEditorPanelProps) {
  const inicial = extrairDataEHoraFechamento(config?.fechamentoEm);
  const [dataFechamento, setDataFechamento] = useState(inicial.data);
  const [horaFechamento, setHoraFechamento] = useState(inicial.hora);
  const [salvando, setSalvando] = useState(false);
  const [modalConfirmarAbrir, setModalConfirmarAbrir] = useState(false);
  const [abrindo, setAbrindo] = useState(false);

  useEffect(() => {
    const prox = extrairDataEHoraFechamento(config?.fechamentoEm);
    setDataFechamento(prox.data);
    setHoraFechamento(prox.hora);
  }, [config?.fechamentoEm, config?.rodada, temporada]);

  const mercadoFechado = mercadoEstaFechadoPorConfig(config, agoraMs);
  const contagem = !mercadoFechado ? formatarContagemRegressiva(config?.fechamentoEm, agoraMs) : null;

  const handleSalvar = async () => {
    if (!dataFechamento || !horaFechamento) return;
    setSalvando(true);
    const iso = `${dataFechamento}T${horaFechamento}:00-03:00`;
    await onSalvarConfig({
      rodada: rodadaAtual,
      fechamentoEm: iso,
      fechadoManual: false,
    });
    setSalvando(false);
  };

  const handleConfirmarAbrir = async () => {
    setAbrindo(true);
    const res = await onAbrirMercado(rodadaAtual);
    setAbrindo(false);
    if (res.ok) {
      setModalConfirmarAbrir(false);
      setDataFechamento('');
      setHoraFechamento('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Card de status atual do mercado */}
      <div
        className={`rounded-2xl border p-5 sm:p-6 space-y-4 shadow-xl ${
          mercadoFechado
            ? 'border-rose-500/45 bg-gradient-to-br from-rose-950/60 via-slate-900 to-slate-950'
            : 'border-emerald-500/35 bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-950'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              {mercadoFechado ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-1 text-xs font-black uppercase tracking-wider text-rose-200 ring-1 ring-rose-400/45">
                  <Lock className="h-3.5 w-3.5" />
                  Mercado Fechado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-black uppercase tracking-wider text-emerald-200 ring-1 ring-emerald-400/45">
                  <LockOpen className="h-3.5 w-3.5" />
                  Mercado Aberto
                </span>
              )}
              <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-black text-amber-300 ring-1 ring-amber-400/35">
                Temporada {temporada} • Rodada {rodadaAtual}
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-black text-white pt-1">
              Fechamento do Mercado — Rodada {rodadaAtual}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              {mercadoFechado
                ? 'O mercado está fechado no momento. Nenhum usuário consegue alterar sua escalação até que o mercado seja aberto novamente.'
                : 'Informe a data e o horário de fechamento. O mercado fecha automaticamente no instante programado e bloqueia qualquer alteração de escalação.'}
            </p>
          </div>

          {mercadoFechado && (
            <button
              type="button"
              onClick={() => setModalConfirmarAbrir(true)}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#16E57D] hover:bg-[#2AF58F] px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition-colors"
            >
              <LockOpen className="h-4 w-4" />
              Abrir mercado
            </button>
          )}
        </div>

        {/* Informações de agendamento atual */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Fechamento programado
            </div>
            <div className="mt-1 text-sm sm:text-base font-black text-white">
              {formatarFechamentoLegivel(config?.fechamentoEm)}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {mercadoFechado ? 'Situação atual' : 'Tempo restante até fechar'}
            </div>
            <div
              className={`mt-1 text-sm sm:text-base font-black tabular-nums ${
                mercadoFechado ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {mercadoFechado
                ? 'Escalações bloqueadas para todos os técnicos'
                : contagem
                  ? `Fecha em ${contagem}`
                  : 'Aberto (sem fechamento automático definido)'}
            </div>
          </div>
        </div>
      </div>

      {/* Formulário de Data e Horário de Fechamento */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex items-center gap-2 text-sm font-black text-white">
          <Clock className="h-4 w-4 text-[#16E57D]" />
          Programar data e horário de fechamento automático
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="space-y-1.5">
            <span className="block text-xs font-extrabold text-slate-300">Data de fechamento</span>
            <input
              type="date"
              value={dataFechamento}
              onChange={(e) => setDataFechamento(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block text-xs font-extrabold text-slate-300">
              Horário (Brasília)
            </span>
            <input
              type="time"
              value={horaFechamento}
              onChange={(e) => setHoraFechamento(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
            />
          </label>

          <button
            type="button"
            disabled={salvando || !dataFechamento || !horaFechamento}
            onClick={() => void handleSalvar()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-40 px-5 py-2.5 text-sm font-black text-slate-950 shadow-sm transition-colors"
          >
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar fechamento
          </button>
        </div>

        <p className="text-[11px] text-slate-400">
          Assim que o relógio atingir a data e o horário configurados, o mercado será fechado
          automaticamente e nenhum usuário conseguirá escalar, remover jogadores ou alterar o time.
        </p>
      </div>

      {/* Modal de confirmação para Abrir Mercado */}
      {modalConfirmarAbrir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-emerald-400/40 bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <LockOpen className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-black text-white">
                  Confirmar abertura do mercado?
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-300">
                  Ao confirmar, o mercado da <strong>Rodada {rodadaAtual} ({temporada})</strong>{' '}
                  será aberto imediatamente e todos os usuários poderão fazer novas escalações e
                  alterar seus times.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={abrindo}
                onClick={() => setModalConfirmarAbrir(false)}
                className="rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-bold text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={abrindo}
                onClick={() => void handleConfirmarAbrir()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-50 px-5 py-2.5 text-xs font-black text-slate-950"
              >
                {abrindo ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Sim, abrir mercado agora
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface SumulaRascunho {
  golsMandante: string;
  golsVisitante: string;
  gols: GolSumulaRegistro[];
  cartoes: CartaoSumulaRegistro[];
}

interface SumulaEditorPanelProps {
  rodadaAtual: number;
  agenda: PartidaAgenda[];
  clubesPorId: Map<number, Clube>;
  jogadores: JogadorCatalogo[];
  clubesAtuaisJogadores: Record<number, number>;
  jogadoresVendidosSet: Set<number>;
  sumulasSalvas: SumulaJogoRegistro[];
  jogosDesmarcados: JogoDesmarcadoCalendario[];
  onSalvarSumula: (params: {
    idJogo: number;
    rodada: number;
    golsMandante: number | null;
    golsVisitante: number | null;
    gols: GolSumulaRegistro[];
    cartoes: CartaoSumulaRegistro[];
  }) => Promise<{ ok: boolean; erro?: string }>;
}

function formatarDataBr(iso: string): string {
  if (!iso || !iso.includes('-')) return iso;
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

export function SumulaEditorPanel({
  rodadaAtual,
  agenda,
  clubesPorId,
  jogadores,
  clubesAtuaisJogadores,
  jogadoresVendidosSet,
  sumulasSalvas,
  jogosDesmarcados,
  onSalvarSumula,
}: SumulaEditorPanelProps) {
  const [rodadaSel, setRodadaSel] = useState<number>(rodadaAtual);
  const [jogoAbertoId, setJogoAbertoId] = useState<number | null>(null);
  const [rascunhos, setRascunhos] = useState<Record<number, SumulaRascunho>>({});
  const [selGolMand, setSelGolMand] = useState<Record<number, number>>({});
  const [selGolVis, setSelGolVis] = useState<Record<number, number>>({});
  const [selCartMand, setSelCartMand] = useState<Record<number, number>>({});
  const [selCartVis, setSelCartVis] = useState<Record<number, number>>({});
  const [salvandoJogoId, setSalvandoJogoId] = useState<number | null>(null);

  useEffect(() => {
    setRodadaSel(rodadaAtual);
  }, [rodadaAtual]);

  const sumulaPorJogo = useMemo(() => {
    const map = new Map<number, SumulaJogoRegistro>();
    for (const s of sumulasSalvas) {
      map.set(s.idJogo, s);
    }
    return map;
  }, [sumulasSalvas]);

  const jogosRodada = useMemo(
    () =>
      agenda
        .filter((p) => p.rodada === rodadaSel)
        .sort((a, b) => `${a.data} ${a.hora ?? ''}`.localeCompare(`${b.data} ${b.hora ?? ''}`)),
    [agenda, rodadaSel]
  );

  const desmarcadosRodadaSet = useMemo(
    () =>
      new Set(jogosDesmarcados.filter((j) => j.rodada === rodadaSel).map((j) => j.idJogo)),
    [jogosDesmarcados, rodadaSel]
  );

  const jogadoresPorId = useMemo(
    () => new Map(jogadores.map((j) => [j.id, j])),
    [jogadores]
  );

  const jogadoresPorClube = useMemo(() => {
    const mapa = new Map<number, JogadorCatalogo[]>();
    for (const j of jogadores) {
      if (jogadoresVendidosSet.has(j.id)) continue;
      const cid = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
      const lista = mapa.get(cid) ?? [];
      lista.push(j);
      mapa.set(cid, lista);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }
    return mapa;
  }, [jogadores, clubesAtuaisJogadores, jogadoresVendidosSet]);

  // Calcula amarelos acumulados antes da rodada selecionada + prévia ao vivo das suspensões para rodadaSel + 1
  const sumulasComRascunhos = useMemo<SumulaJogoRegistro[]>(() => {
    const base = sumulasSalvas.filter((s) => !(s.rodada === rodadaSel && rascunhos[s.idJogo]));
    for (const [idStr, rasc] of Object.entries(rascunhos)) {
      const idJogo = Number(idStr);
      const jogo = jogosRodada.find((p) => p.idJogo === idJogo);
      if (!jogo) continue;
      base.push({
        idRegistro: `draft_${idJogo}`,
        temporada: APP_CONFIG.season.year,
        rodada: rodadaSel,
        idJogo,
        golsMandante: rasc.golsMandante === '' ? null : Number(rasc.golsMandante),
        golsVisitante: rasc.golsVisitante === '' ? null : Number(rasc.golsVisitante),
        gols: rasc.gols,
        cartoes: rasc.cartoes,
      });
    }
    return base;
  }, [sumulasSalvas, rascunhos, rodadaSel, jogosRodada]);

  const { amarelosPorJogador: amarelosAntesRodada } = useMemo(
    () =>
      calcularSuspensoesAutomaticasSumula({
        sumulas: sumulasSalvas,
        rodadaAlvo: Math.max(0, rodadaSel - 1),
      }),
    [sumulasSalvas, rodadaSel]
  );

  const { suspensosProximaRodada } = useMemo(
    () =>
      calcularSuspensoesAutomaticasSumula({
        sumulas: sumulasComRascunhos,
        rodadaAlvo: rodadaSel,
      }),
    [sumulasComRascunhos, rodadaSel]
  );

  const suspensoMotivoMap = useMemo(
    () => new Map(suspensosProximaRodada.map((s) => [s.idJogador, s.motivo])),
    [suspensosProximaRodada]
  );

  const obterRascunho = (idJogo: number): SumulaRascunho => {
    if (rascunhos[idJogo]) return rascunhos[idJogo]!;
    const salva = sumulaPorJogo.get(idJogo);
    return {
      golsMandante:
        salva && salva.golsMandante !== null && salva.golsMandante !== undefined
          ? String(salva.golsMandante)
          : '',
      golsVisitante:
        salva && salva.golsVisitante !== null && salva.golsVisitante !== undefined
          ? String(salva.golsVisitante)
          : '',
      gols: salva ? [...salva.gols] : [],
      cartoes: salva ? [...salva.cartoes] : [],
    };
  };

  const atualizarRascunho = (idJogo: number, updater: (atual: SumulaRascunho) => SumulaRascunho) => {
    setRascunhos((prev) => {
      const atual = prev[idJogo] ?? obterRascunho(idJogo);
      return { ...prev, [idJogo]: updater(atual) };
    });
  };

  const adicionarGol = (idJogo: number, idJogador: number, idClube: number) => {
    if (!idJogador) return;
    atualizarRascunho(idJogo, (atual) => {
      const idx = atual.gols.findIndex((g) => g.idJogador === idJogador && g.idClube === idClube);
      if (idx >= 0) {
        const copia = [...atual.gols];
        copia[idx] = { ...copia[idx]!, quantidade: copia[idx]!.quantidade + 1 };
        return { ...atual, gols: copia };
      }
      return {
        ...atual,
        gols: [...atual.gols, { idJogador, idClube, quantidade: 1 }],
      };
    });
  };

  const alterarQtdGol = (idJogo: number, idx: number, delta: number) => {
    atualizarRascunho(idJogo, (atual) => {
      const copia = [...atual.gols];
      const item = copia[idx];
      if (!item) return atual;
      const novaQtd = item.quantidade + delta;
      if (novaQtd <= 0) {
        copia.splice(idx, 1);
      } else {
        copia[idx] = { ...item, quantidade: novaQtd };
      }
      return { ...atual, gols: copia };
    });
  };

  const adicionarCartao = (
    idJogo: number,
    idJogador: number,
    idClube: number,
    tipo: TipoCartaoSumula
  ) => {
    if (!idJogador) return;
    atualizarRascunho(idJogo, (atual) => ({
      ...atual,
      cartoes: [...atual.cartoes, { idJogador, idClube, tipo }],
    }));
  };

  const removerCartao = (idJogo: number, idx: number) => {
    atualizarRascunho(idJogo, (atual) => {
      const copia = [...atual.cartoes];
      copia.splice(idx, 1);
      return { ...atual, cartoes: copia };
    });
  };

  const salvarJogo = async (jogo: PartidaAgenda) => {
    const rasc = obterRascunho(jogo.idJogo);
    const gm = rasc.golsMandante.trim() === '' ? null : Math.max(0, Number(rasc.golsMandante));
    const gv = rasc.golsVisitante.trim() === '' ? null : Math.max(0, Number(rasc.golsVisitante));
    setSalvandoJogoId(jogo.idJogo);
    const res = await onSalvarSumula({
      idJogo: jogo.idJogo,
      rodada: rodadaSel,
      golsMandante: gm !== null && Number.isFinite(gm) ? gm : null,
      golsVisitante: gv !== null && Number.isFinite(gv) ? gv : null,
      gols: rasc.gols,
      cartoes: rasc.cartoes,
    });
    setSalvandoJogoId(null);
    if (res.ok) {
      setRascunhos((prev) => {
        const copia = { ...prev };
        delete copia[jogo.idJogo];
        return copia;
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho da Súmula */}
      <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[#16E57D]" />
            Súmula dos Jogos
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
            Informe o placar, os autores dos gols e os cartões de cada partida. Ao somar{' '}
            <strong>3 cartões amarelos</strong> ou levar <strong>1 cartão vermelho</strong>, o
            jogador fica automaticamente <strong>suspenso por 1 rodada</strong> na rodada seguinte.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={rodadaSel <= 1}
            onClick={() => setRodadaSel((r) => Math.max(1, r - 1))}
            aria-label="Rodada anterior"
            className="rounded-xl bg-white/10 p-2 text-slate-200 hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <select
            value={rodadaSel}
            onChange={(e) => setRodadaSel(Number(e.target.value))}
            aria-label="Selecionar rodada da súmula"
            className="rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-xs font-black text-amber-300 focus:border-emerald-400 focus:outline-none"
          >
            {Array.from({ length: APP_CONFIG.season.totalRounds }, (_, i) => i + 1).map((r) => (
              <option key={r} value={r}>
                Rodada {r} {r === rodadaAtual ? '(Atual)' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={rodadaSel >= APP_CONFIG.season.totalRounds}
            onClick={() => setRodadaSel((r) => Math.min(APP_CONFIG.season.totalRounds, r + 1))}
            aria-label="Próxima rodada"
            className="rounded-xl bg-white/10 p-2 text-slate-200 hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Aviso de suspensões automáticas geradas para a rodada seguinte */}
      {suspensosProximaRodada.length > 0 && rodadaSel < APP_CONFIG.season.totalRounds && (
        <div className="rounded-2xl border border-amber-400/40 bg-amber-950/30 p-3.5 sm:p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
            Suspensões automáticas para a Rodada {rodadaSel + 1} (válidas por 1 rodada):
          </div>
          <div className="flex flex-wrap gap-2">
            {suspensosProximaRodada.map((s) => {
              const j = jogadoresPorId.get(s.idJogador);
              const clube = j
                ? clubesPorId.get(clubesAtuaisJogadores[j.id] ?? j.idClubeInicial)
                : undefined;
              return (
                <div
                  key={s.idJogador}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-black/40 px-2.5 py-1.5 text-xs"
                >
                  <PersonAvatar
                    nome={j?.nome ?? `#${s.idJogador}`}
                    urlFoto={j?.urlFoto ?? null}
                    clube={clube}
                    size="xs"
                  />
                  <div>
                    <div className="font-extrabold text-white">{j?.nome ?? `#${s.idJogador}`}</div>
                    <div className="text-[10px] text-amber-200/85">{s.motivo}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Lista de jogos da rodada */}
      <div className="space-y-3">
        {jogosRodada.map((jogo) => {
          const mand = clubesPorId.get(jogo.idMandante);
          const vis = clubesPorId.get(jogo.idVisitante);
          const salva = sumulaPorJogo.get(jogo.idJogo);
          const rasc = obterRascunho(jogo.idJogo);
          const aberto = jogoAbertoId === jogo.idJogo;
          const desmarcado = desmarcadosRodadaSet.has(jogo.idJogo);
          const salvando = salvandoJogoId === jogo.idJogo;
          const temAlteracao = Boolean(rascunhos[jogo.idJogo]);

          const elMand = jogadoresPorClube.get(jogo.idMandante) ?? [];
          const elVis = jogadoresPorClube.get(jogo.idVisitante) ?? [];

          return (
            <div
              key={jogo.idJogo}
              className={`rounded-2xl border transition-colors ${
                desmarcado
                  ? 'border-white/10 bg-slate-900/50 opacity-70'
                  : aberto
                    ? 'border-emerald-400/45 bg-slate-900/95 shadow-xl'
                    : 'border-white/10 bg-slate-900/85 hover:border-white/20'
              }`}
            >
              {/* Linha principal do jogo */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-slate-400 min-w-[110px]">
                    <div>
                      {formatarDataBr(jogo.data)}
                      {jogo.hora ? ` • ${jogo.hora}` : ''}
                    </div>
                    {jogo.estadio && <div className="truncate max-w-[150px]">{jogo.estadio}</div>}
                  </div>

                  {/* Confronto + Placar inline */}
                  <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-[115px] justify-end">
                      <span className="text-xs sm:text-sm font-black text-white text-right">
                        {mand?.nome ?? jogo.idMandante}
                      </span>
                      <ClubBadge clube={mand} size="sm" />
                    </div>

                    <div className="flex items-center gap-1.5 tabular-nums">
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={rasc.golsMandante}
                        onFocus={() => setJogoAbertoId(jogo.idJogo)}
                        onChange={(e) =>
                          atualizarRascunho(jogo.idJogo, (a) => ({
                            ...a,
                            golsMandante: e.target.value,
                          }))
                        }
                        placeholder="—"
                        aria-label={`Gols ${mand?.nome ?? 'Mandante'}`}
                        className="w-12 rounded-xl border border-white/15 bg-black/55 py-1.5 text-center text-sm font-black text-white focus:border-emerald-400 focus:outline-none"
                      />
                      <span className="text-xs font-black text-slate-500">×</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={rasc.golsVisitante}
                        onFocus={() => setJogoAbertoId(jogo.idJogo)}
                        onChange={(e) =>
                          atualizarRascunho(jogo.idJogo, (a) => ({
                            ...a,
                            golsVisitante: e.target.value,
                          }))
                        }
                        placeholder="—"
                        aria-label={`Gols ${vis?.nome ?? 'Visitante'}`}
                        className="w-12 rounded-xl border border-white/15 bg-black/55 py-1.5 text-center text-sm font-black text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 min-w-[115px]">
                      <ClubBadge clube={vis} size="sm" />
                      <span className="text-xs sm:text-sm font-black text-white">
                        {vis?.nome ?? jogo.idVisitante}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {desmarcado && (
                    <span className="rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-black text-rose-200 ring-1 ring-rose-400/35">
                      Fora da rodada
                    </span>
                  )}
                  {salva && !temAlteracao ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-black text-emerald-300 ring-1 ring-emerald-400/30">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Salva
                    </span>
                  ) : temAlteracao ? (
                    <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-black text-amber-200">
                      Não salva
                    </span>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setJogoAbertoId(aberto ? null : jogo.idJogo)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-extrabold text-white"
                  >
                    {aberto ? (
                      <>
                        Recolher
                        <ChevronUp className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Gols e cartões
                        <ChevronDown className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Detalhamento expandido: Autores dos gols e Cartões */}
              {aberto && (
                <div className="border-t border-white/10 bg-black/25 p-4 space-y-5">
                  {/* AUTORES DOS GOLS */}
                  <div className="space-y-3">
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-300">
                      Autores dos gols
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[
                        {
                          clube: mand,
                          idClube: jogo.idMandante,
                          elenco: elMand,
                          sel: selGolMand[jogo.idJogo] ?? 0,
                          setSel: (v: number) =>
                            setSelGolMand((p) => ({ ...p, [jogo.idJogo]: v })),
                        },
                        {
                          clube: vis,
                          idClube: jogo.idVisitante,
                          elenco: elVis,
                          sel: selGolVis[jogo.idJogo] ?? 0,
                          setSel: (v: number) =>
                            setSelGolVis((p) => ({ ...p, [jogo.idJogo]: v })),
                        },
                      ].map((lado) => {
                        const golsLado = rasc.gols
                          .map((g, idx) => ({ ...g, idx }))
                          .filter((g) => g.idClube === lado.idClube);

                        return (
                          <div
                            key={`gols-${lado.idClube}`}
                            className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-2.5"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-black text-white">
                              <ClubBadge clube={lado.clube} size="xs" />
                              {lado.clube?.nome}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <select
                                value={lado.sel}
                                onChange={(e) => lado.setSel(Number(e.target.value))}
                                className="flex-1 min-w-0 rounded-lg border border-white/15 bg-black/60 px-2.5 py-2 text-xs font-semibold text-white"
                              >
                                <option value={0}>Selecionar autor do gol...</option>
                                {lado.elenco.map((j) => (
                                  <option key={j.id} value={j.id}>
                                    {j.nome} ({j.posicaoDetalhada ?? j.posicao})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!lado.sel}
                                onClick={() => {
                                  adicionarGol(jogo.idJogo, lado.sel, lado.idClube);
                                  lado.setSel(0);
                                }}
                                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-40 px-2.5 py-2 text-xs font-black text-emerald-200 ring-1 ring-emerald-400/35"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Gol
                              </button>
                            </div>

                            {golsLado.length > 0 && (
                              <div className="space-y-1.5">
                                {golsLado.map((g) => {
                                  const jog = jogadoresPorId.get(g.idJogador);
                                  return (
                                    <div
                                      key={`${g.idJogador}-${g.idx}`}
                                      className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs"
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {jog && (
                                          <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                                        )}
                                        <span className="truncate font-bold text-white">
                                          {jog?.nome ?? `#${g.idJogador}`}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0 tabular-nums">
                                        <button
                                          type="button"
                                          onClick={() => alterarQtdGol(jogo.idJogo, g.idx, -1)}
                                          className="h-6 w-6 rounded bg-white/10 hover:bg-rose-500/30 font-black text-white"
                                        >
                                          −
                                        </button>
                                        <span className="w-7 text-center font-black text-emerald-300">
                                          {g.quantidade}×
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => alterarQtdGol(jogo.idJogo, g.idx, 1)}
                                          className="h-6 w-6 rounded bg-white/10 hover:bg-emerald-500/30 font-black text-white"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* CARTÕES AMARELOS E VERMELHOS */}
                  <div className="space-y-3">
                    <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                      Cartões (3 amarelos ou 1 vermelho = suspenso na Rodada{' '}
                      {Math.min(rodadaSel + 1, APP_CONFIG.season.totalRounds)})
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[
                        {
                          clube: mand,
                          idClube: jogo.idMandante,
                          elenco: elMand,
                          sel: selCartMand[jogo.idJogo] ?? 0,
                          setSel: (v: number) =>
                            setSelCartMand((p) => ({ ...p, [jogo.idJogo]: v })),
                        },
                        {
                          clube: vis,
                          idClube: jogo.idVisitante,
                          elenco: elVis,
                          sel: selCartVis[jogo.idJogo] ?? 0,
                          setSel: (v: number) =>
                            setSelCartVis((p) => ({ ...p, [jogo.idJogo]: v })),
                        },
                      ].map((lado) => {
                        const cartoesLado = rasc.cartoes
                          .map((c, idx) => ({ ...c, idx }))
                          .filter((c) => c.idClube === lado.idClube);

                        return (
                          <div
                            key={`cartoes-${lado.idClube}`}
                            className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-2.5"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-black text-white">
                              <ClubBadge clube={lado.clube} size="xs" />
                              {lado.clube?.nome}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={lado.sel}
                                onChange={(e) => lado.setSel(Number(e.target.value))}
                                className="flex-1 min-w-[160px] rounded-lg border border-white/15 bg-black/60 px-2.5 py-2 text-xs font-semibold text-white"
                              >
                                <option value={0}>Selecionar jogador...</option>
                                {lado.elenco.map((j) => {
                                  const caAntes = amarelosAntesRodada[j.id] ?? 0;
                                  const pendurado = caAntes > 0 && caAntes % 3 === 2;
                                  return (
                                    <option key={j.id} value={j.id}>
                                      {j.nome}
                                      {pendurado
                                        ? ` (${caAntes} CA • pendurado!)`
                                        : caAntes > 0
                                          ? ` (${caAntes} CA)`
                                          : ''}
                                    </option>
                                  );
                                })}
                              </select>

                              <button
                                type="button"
                                disabled={!lado.sel}
                                onClick={() => {
                                  adicionarCartao(jogo.idJogo, lado.sel, lado.idClube, 'amarelo');
                                  lado.setSel(0);
                                }}
                                title="Adicionar cartão amarelo"
                                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 disabled:opacity-40 px-2.5 py-2 text-xs font-black text-amber-200 ring-1 ring-amber-400/40"
                              >
                                <span className="h-3 w-2 rounded-[2px] bg-amber-400 inline-block" />
                                Amarelo
                              </button>

                              <button
                                type="button"
                                disabled={!lado.sel}
                                onClick={() => {
                                  adicionarCartao(jogo.idJogo, lado.sel, lado.idClube, 'vermelho');
                                  lado.setSel(0);
                                }}
                                title="Adicionar cartão vermelho"
                                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-40 px-2.5 py-2 text-xs font-black text-rose-200 ring-1 ring-rose-400/40"
                              >
                                <span className="h-3 w-2 rounded-[2px] bg-rose-500 inline-block" />
                                Vermelho
                              </button>
                            </div>

                            {cartoesLado.length > 0 && (
                              <div className="space-y-1.5">
                                {cartoesLado.map((c) => {
                                  const jog = jogadoresPorId.get(c.idJogador);
                                  const motivoSusp = suspensoMotivoMap.get(c.idJogador);
                                  return (
                                    <div
                                      key={`${c.idJogador}-${c.idx}`}
                                      className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span
                                          className={`h-3.5 w-2.5 shrink-0 rounded-[2px] ${
                                            c.tipo === 'vermelho' ? 'bg-rose-500' : 'bg-amber-400'
                                          }`}
                                        />
                                        <span className="truncate font-bold text-white">
                                          {jog?.nome ?? `#${c.idJogador}`}
                                        </span>
                                        {motivoSusp && (
                                          <span
                                            title={motivoSusp}
                                            className="shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-rose-200 ring-1 ring-rose-400/40"
                                          >
                                            Suspenso R{rodadaSel + 1}
                                          </span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => removerCartao(jogo.idJogo, c.idx)}
                                        aria-label="Remover cartão"
                                        className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Botão Salvar Súmula */}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {temAlteracao && (
                      <button
                        type="button"
                        onClick={() =>
                          setRascunhos((p) => {
                            const copia = { ...p };
                            delete copia[jogo.idJogo];
                            return copia;
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-bold text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                        Descartar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() => void salvarJogo(jogo)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-50 px-5 py-2.5 text-xs font-black text-slate-950 shadow-sm"
                    >
                      {salvando ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Salvar súmula
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface CalendarioRascunhoLinha {
  rodada: number;
  data: string;
  hora: string;
  adiado: boolean;
  idMandante: number;
  idVisitante: number;
}

interface CalendarioEditorPanelProps {
  temporada?: number;
  rodadaAtual: number;
  agenda: PartidaAgenda[];
  clubes: Clube[];
  clubesPorId: Map<number, Clube>;
  jogosDesmarcados: JogoDesmarcadoCalendario[];
  onAlternarValidadeJogo: (
    rodada: number,
    idJogo: number,
    valido: boolean
  ) => Promise<{ ok: boolean; erro?: string }>;
  onSalvarEdicaoCalendario: (params: {
    idJogo: number;
    rodada: number;
    data: string;
    hora: string | null;
    adiado: boolean;
    idMandante: number;
    idVisitante: number;
    valido: boolean;
  }) => Promise<{ ok: boolean; erro?: string }>;
}

export function CalendarioEditorPanel({
  temporada = APP_CONFIG.season.year,
  rodadaAtual,
  agenda,
  clubes,
  clubesPorId,
  jogosDesmarcados,
  onAlternarValidadeJogo,
  onSalvarEdicaoCalendario,
}: CalendarioEditorPanelProps) {
  const [rodadaSel, setRodadaSel] = useState<number | 'TODAS'>(rodadaAtual);
  const [filtroClubeId, setFiltroClubeId] = useState<number>(0);
  const [modoClube, setModoClube] = useState<ModoFiltroClubeCalendario>('geral');
  const [somenteAdiados, setSomenteAdiados] = useState(false);
  const [salvandoId, setSalvandoId] = useState<number | null>(null);
  const [rascunhos, setRascunhos] = useState<Record<number, CalendarioRascunhoLinha>>({});

  useEffect(() => {
    setRodadaSel(rodadaAtual);
    setFiltroClubeId(0);
    setModoClube('geral');
    setSomenteAdiados(false);
    setRascunhos({});
  }, [rodadaAtual, temporada]);

  const clubesOrdenados = useMemo(
    () => [...clubes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [clubes]
  );

  const desmarcadosKeySet = useMemo(
    () => new Set(jogosDesmarcados.map((j) => `${j.rodada}:${j.idJogo}`)),
    [jogosDesmarcados]
  );

  const jogosVisiveis = useMemo(() => {
    const rodadaEfetiva =
      filtroClubeId > 0 || somenteAdiados ? (rodadaSel === 'TODAS' ? 'TODAS' : rodadaSel) : rodadaSel;
    return filtrarJogosCalendario(agenda, {
      rodada: rodadaEfetiva,
      idClube: filtroClubeId,
      modoClube,
      somenteAdiados,
    }).sort((a, b) => {
      if (a.rodada !== b.rodada) return a.rodada - b.rodada;
      return a.idJogo - b.idJogo;
    });
  }, [agenda, rodadaSel, filtroClubeId, modoClube, somenteAdiados]);

  const qtdValidos = jogosVisiveis.filter(
    (p) => !desmarcadosKeySet.has(`${p.rodada}:${p.idJogo}`)
  ).length;
  const qtdAdiados = jogosVisiveis.filter((p) => Boolean(p.adiado)).length;

  const obterLinha = (jogo: PartidaAgenda): CalendarioRascunhoLinha => {
    if (rascunhos[jogo.idJogo]) return rascunhos[jogo.idJogo]!;
    return {
      rodada: jogo.rodada,
      data: jogo.data || '',
      hora: jogo.hora || '',
      adiado: Boolean(jogo.adiado),
      idMandante: jogo.idMandante,
      idVisitante: jogo.idVisitante,
    };
  };

  const atualizarCampo = (
    jogo: PartidaAgenda,
    patch: Partial<CalendarioRascunhoLinha>
  ) => {
    setRascunhos((prev) => {
      const base = prev[jogo.idJogo] ?? obterLinha(jogo);
      return { ...prev, [jogo.idJogo]: { ...base, ...patch } };
    });
  };

  const handleToggleValido = async (jogo: PartidaAgenda, novoValido: boolean) => {
    setSalvandoId(jogo.idJogo);
    await onAlternarValidadeJogo(jogo.rodada, jogo.idJogo, novoValido);
    setSalvandoId(null);
  };

  const handleToggleAdiado = async (jogo: PartidaAgenda, novoAdiado: boolean) => {
    const linha = obterLinha(jogo);
    const valido = !desmarcadosKeySet.has(`${jogo.rodada}:${jogo.idJogo}`);
    const novaData = novoAdiado ? '' : linha.data;
    const novaHora = novoAdiado ? '' : linha.hora;
    setSalvandoId(jogo.idJogo);
    const res = await onSalvarEdicaoCalendario({
      idJogo: jogo.idJogo,
      rodada: linha.rodada,
      data: novaData,
      hora: novaHora || null,
      adiado: novoAdiado,
      idMandante: linha.idMandante,
      idVisitante: linha.idVisitante,
      valido,
    });
    setSalvandoId(null);
    if (res.ok) {
      setRascunhos((prev) => {
        const copia = { ...prev };
        delete copia[jogo.idJogo];
        return copia;
      });
    }
  };

  const handleSalvarLinha = async (jogo: PartidaAgenda) => {
    const linha = obterLinha(jogo);
    if (linha.idMandante === linha.idVisitante) return;
    const valido = !desmarcadosKeySet.has(`${jogo.rodada}:${jogo.idJogo}`);
    setSalvandoId(jogo.idJogo);
    const res = await onSalvarEdicaoCalendario({
      idJogo: jogo.idJogo,
      rodada: linha.rodada,
      data: linha.adiado ? '' : linha.data,
      hora: linha.adiado ? null : linha.hora || null,
      adiado: linha.adiado,
      idMandante: linha.idMandante,
      idVisitante: linha.idVisitante,
      valido,
    });
    setSalvandoId(null);
    if (res.ok) {
      setRascunhos((prev) => {
        const copia = { ...prev };
        delete copia[jogo.idJogo];
        return copia;
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho do Calendário */}
      <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#16E57D]" />
            Calendário de Jogos — {temporada}
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
            Edite qualquer informação da partida (rodada, adiado, data, hora, casa e visitante).
            Marcar <strong>Adiado</strong> define o jogo como <strong>Sem data</strong>. Desmarcar{' '}
            <strong>Válido</strong> retira o jogo e os dois clubes da rodada.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={rodadaSel === 'TODAS' || rodadaSel <= 1}
            onClick={() =>
              setRodadaSel((r) => (r === 'TODAS' ? 1 : Math.max(1, r - 1)))
            }
            aria-label="Rodada anterior"
            className="rounded-xl bg-white/10 p-2 text-slate-200 hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <select
            value={rodadaSel}
            onChange={(e) => {
              const v = e.target.value;
              setRodadaSel(v === 'TODAS' ? 'TODAS' : Number(v));
            }}
            aria-label="Selecionar rodada do calendário"
            className="rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-xs font-black text-amber-300 focus:border-emerald-400 focus:outline-none"
          >
            <option value="TODAS">Todas as rodadas</option>
            {Array.from({ length: APP_CONFIG.season.totalRounds }, (_, i) => i + 1).map((r) => (
              <option key={r} value={r}>
                {r} {r === rodadaAtual ? '(Atual)' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={rodadaSel === 'TODAS' || rodadaSel >= APP_CONFIG.season.totalRounds}
            onClick={() =>
              setRodadaSel((r) =>
                r === 'TODAS' ? 1 : Math.min(APP_CONFIG.season.totalRounds, r + 1)
              )
            }
            aria-label="Próxima rodada"
            className="rounded-xl bg-white/10 p-2 text-slate-200 hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Barra de filtros: Clube (geral / mandante / visitante) + Somente adiados */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1.5 text-xs font-black text-slate-300">
          <Filter className="h-3.5 w-3.5 text-emerald-400" />
          Filtros:
        </div>

        <select
          value={filtroClubeId}
          onChange={(e) => {
            const id = Number(e.target.value);
            setFiltroClubeId(id);
            if (id > 0) setRodadaSel('TODAS');
          }}
          aria-label="Filtrar por clube no calendário"
          className="rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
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
              { id: 'mandante', label: 'Somente mandante' },
              { id: 'visitante', label: 'Somente visitante' },
            ] as const
          ).map((op) => (
            <button
              key={op.id}
              type="button"
              disabled={filtroClubeId === 0}
              onClick={() => setModoClube(op.id)}
              className={`rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-40 ${
                modoClube === op.id && filtroClubeId > 0
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-200 select-none">
          <input
            type="checkbox"
            checked={somenteAdiados}
            onChange={(e) => {
              const checked = e.target.checked;
              setSomenteAdiados(checked);
              if (checked) setRodadaSel('TODAS');
            }}
            className="h-4 w-4 rounded border-white/25 bg-black/50 accent-amber-400"
          />
          Somente jogos adiados
        </label>

        {(filtroClubeId > 0 || somenteAdiados || rodadaSel === 'TODAS') && (
          <button
            type="button"
            onClick={() => {
              setFiltroClubeId(0);
              setModoClube('geral');
              setSomenteAdiados(false);
              setRodadaSel(rodadaAtual);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-2.5 py-1.5 text-[11px] font-bold text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
            Limpar filtros
          </button>
        )}
      </div>

      {/* Resumo */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-4 py-2.5 text-xs">
        <span className="font-bold text-slate-200">
          Exibindo <strong className="text-white">{jogosVisiveis.length}</strong>{' '}
          {jogosVisiveis.length === 1 ? 'jogo' : 'jogos'} •{' '}
          <strong className="text-emerald-300">{qtdValidos} válidos</strong>
          {qtdAdiados > 0 && (
            <>
              {' '}• <strong className="text-amber-300">{qtdAdiados} adiados</strong>
            </>
          )}
        </span>
        {qtdValidos < jogosVisiveis.length && (
          <span className="rounded-lg bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-black text-rose-200 ring-1 ring-rose-400/35">
            {jogosVisiveis.length - qtdValidos}{' '}
            {jogosVisiveis.length - qtdValidos === 1 ? 'jogo retirado' : 'jogos retirados'}
          </span>
        )}
      </div>

      {/* Tabela editável de jogos */}
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/90 shadow-xl">
        <table className="w-full min-w-[880px] text-left text-xs sm:text-sm">
          <thead className="bg-white/5 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3 py-3 w-16 text-center">Válido</th>
              <th className="px-2.5 py-3 w-20 text-center">Rodada</th>
              <th className="px-2.5 py-3 w-20 text-center">Adiado</th>
              <th className="px-2.5 py-3 w-36">Data</th>
              <th className="px-2.5 py-3 w-28">Hora</th>
              <th className="px-2.5 py-3">Casa</th>
              <th className="px-1 py-3 text-center w-6">×</th>
              <th className="px-2.5 py-3">Visitante</th>
              <th className="px-3 py-3 text-right w-28">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {jogosVisiveis.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-400">
                  Nenhum jogo encontrado com os filtros aplicados.
                </td>
              </tr>
            ) : (
              jogosVisiveis.map((jogo) => {
                const linha = obterLinha(jogo);
                const mand = clubesPorId.get(linha.idMandante);
                const vis = clubesPorId.get(linha.idVisitante);
                const valido = !desmarcadosKeySet.has(`${jogo.rodada}:${jogo.idJogo}`);
                const busy = salvandoId === jogo.idJogo;
                const alterado = Boolean(rascunhos[jogo.idJogo]);
                const clubesIguais = linha.idMandante === linha.idVisitante;

                return (
                  <tr
                    key={jogo.idJogo}
                    className={`transition-colors ${
                      !valido
                        ? 'bg-rose-950/20 opacity-75'
                        : linha.adiado
                          ? 'bg-amber-950/15'
                          : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    {/* Checkbox Válido */}
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={valido}
                        aria-label={`Jogo ${mand?.nome ?? ''} x ${vis?.nome ?? ''} válido`}
                        disabled={busy}
                        onClick={() => void handleToggleValido(jogo, !valido)}
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-lg border transition-colors ${
                          valido
                            ? 'border-[#16E57D] bg-[#16E57D] text-slate-950'
                            : 'border-white/25 bg-black/50 text-transparent hover:border-emerald-400'
                        }`}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-950" />
                        ) : (
                          <Check className="h-4 w-4 stroke-[3]" />
                        )}
                      </button>
                    </td>

                    {/* Rodada: APENAS o número (1..38), editável */}
                    <td className="px-2.5 py-2.5 text-center">
                      <select
                        value={linha.rodada}
                        onChange={(e) =>
                          atualizarCampo(jogo, { rodada: Number(e.target.value) })
                        }
                        aria-label="Rodada do jogo"
                        className="w-16 rounded-lg border border-white/15 bg-black/50 px-2 py-1.5 text-center text-xs font-black text-amber-300 tabular-nums focus:border-emerald-400 focus:outline-none"
                      >
                        {Array.from({ length: APP_CONFIG.season.totalRounds }, (_, i) => i + 1).map(
                          (r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          )
                        )}
                      </select>
                    </td>

                    {/* Checkbox Adiado (antes da Data) */}
                    <td className="px-2.5 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={linha.adiado}
                        disabled={busy}
                        onChange={(e) => void handleToggleAdiado(jogo, e.target.checked)}
                        aria-label={`Marcar jogo ${mand?.nome ?? ''} x ${vis?.nome ?? ''} como adiado`}
                        className="h-4 w-4 cursor-pointer rounded border-white/25 bg-black/50 accent-amber-400"
                      />
                    </td>

                    {/* Data (mostra "Sem data" se Adiado estiver marcado) */}
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {linha.adiado ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-black text-amber-200 ring-1 ring-amber-400/35">
                          Sem data
                        </span>
                      ) : (
                        <input
                          type="date"
                          value={linha.data}
                          onChange={(e) => atualizarCampo(jogo, { data: e.target.value })}
                          aria-label="Data do jogo"
                          className="w-full rounded-lg border border-white/15 bg-black/50 px-2 py-1.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                        />
                      )}
                    </td>

                    {/* Hora (em branco por padrão, editável) */}
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      {linha.adiado ? (
                        <span className="text-xs text-slate-500">—</span>
                      ) : (
                        <input
                          type="time"
                          value={linha.hora}
                          onChange={(e) => atualizarCampo(jogo, { hora: e.target.value })}
                          aria-label="Hora do jogo"
                          className="w-full rounded-lg border border-white/15 bg-black/50 px-2 py-1.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
                        />
                      )}
                    </td>

                    {/* Casa (editável) */}
                    <td className="px-2.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <ClubBadge clube={mand} size="xs" />
                        <select
                          value={linha.idMandante}
                          onChange={(e) =>
                            atualizarCampo(jogo, { idMandante: Number(e.target.value) })
                          }
                          aria-label="Clube mandante"
                          className="min-w-[130px] flex-1 rounded-lg border border-white/15 bg-black/50 px-2 py-1.5 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                        >
                          {clubesOrdenados.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>

                    <td className="px-1 py-2.5 text-center font-black text-slate-500">×</td>

                    {/* Visitante (editável) */}
                    <td className="px-2.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <ClubBadge clube={vis} size="xs" />
                        <select
                          value={linha.idVisitante}
                          onChange={(e) =>
                            atualizarCampo(jogo, { idVisitante: Number(e.target.value) })
                          }
                          aria-label="Clube visitante"
                          className="min-w-[130px] flex-1 rounded-lg border border-white/15 bg-black/50 px-2 py-1.5 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                        >
                          {clubesOrdenados.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>

                    {/* Ação / Status */}
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {alterado ? (
                        <button
                          type="button"
                          disabled={busy || clubesIguais}
                          onClick={() => void handleSalvarLinha(jogo)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-40 px-2.5 py-1.5 text-[11px] font-black text-slate-950"
                        >
                          {busy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Save className="h-3 w-3" />
                          )}
                          Salvar
                        </button>
                      ) : !valido ? (
                        <span className="inline-flex items-center rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-black text-rose-200 ring-1 ring-rose-400/35">
                          Retirado
                        </span>
                      ) : linha.adiado ? (
                        <span className="inline-flex items-center rounded-lg bg-amber-400/20 px-2 py-1 text-[10px] font-black text-amber-200 ring-1 ring-amber-400/35">
                          Adiado
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-lg bg-emerald-500/15 px-2 py-1 text-[10px] font-black text-emerald-300 ring-1 ring-emerald-400/30">
                          Válido
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
