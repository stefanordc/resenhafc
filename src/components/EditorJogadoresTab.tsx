import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Globe,
  HeartPulse,
  Loader2,
  Lock,
  PencilLine,
  PlaneTakeoff,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import type {
  Clube,
  JogadorCatalogo,
  PartidaAgenda,
  PosicaoDetalhada,
  TecnicoCatalogo,
} from '../engine';
import {
  OPCOES_POSICAO_BASE,
  mercadoEstaFechadoPorConfig,
  normalizarTextoBusca,
  ordenarOpcoesPorSugestao,
  sugerirOrdemPosicoesEmMassa,
  type CartaoSumulaRegistro,
  type GolSumulaRegistro,
  type JogadorSnapshotTransferencia,
  type JogoDesmarcadoCalendario,
  type MercadoConfigRodada,
  type RegistroIndisponibilidade,
  type StatusDisponibilidade,
  type SumulaJogoRegistro,
  type TipoTransferenciaMercado,
  type TransferenciaMercadoRegistro,
} from '../engine/editorHelpers';
import { ClubBadge, PersonAvatar, PosicaoBadge } from './BrandMark';
import {
  CalendarioEditorPanel,
  FechamentoMercadoEditorPanel,
  SumulaEditorPanel,
} from './EditorSumulaCalendarioPanels';
import {
  construirCaminhoAba,
  navegarParaCaminho,
  obterPathnameAtual,
  parsearRota,
  type SubAbaEditorRota,
} from '../state/router';

export interface EdicaoJogador {
  idJogador: number;
  nomeExibicao: string;
  posicaoExibicao: PosicaoDetalhada;
  atualizadoEm?: string | null;
}

export interface EdicaoTecnico {
  idTecnico: number;
  nomeExibicao: string;
  atualizadoEm?: string | null;
}

type SubAbaEditor = SubAbaEditorRota;
type FiltroStatusDisp = 'TODOS' | 'INDISPONIVEIS' | 'suspenso' | 'lesionado' | 'disponivel';
type FiltroPosicaoEditor = 'TODOS' | PosicaoDetalhada | 'TEC';
type ItemEdicao =
  | { tipo: 'jogador'; dado: JogadorCatalogo }
  | { tipo: 'tecnico'; dado: TecnicoCatalogo };

interface EditorJogadoresTabProps {
  temporadaAtiva: 2026 | 2027;
  jogadores: JogadorCatalogo[];
  tecnicos: TecnicoCatalogo[];
  clubes: Clube[];
  agenda: PartidaAgenda[];
  clubesPorId: Map<number, Clube>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  jogadoresVendidosSet: Set<number>;
  transferenciasMercado: TransferenciaMercadoRegistro[];
  sumulasSalvas: SumulaJogoRegistro[];
  jogosDesmarcados: JogoDesmarcadoCalendario[];
  mercadoConfig: MercadoConfigRodada | null;
  agoraMs: number;
  edicoesSalvas: Record<number, EdicaoJogador>;
  edicoesTecnicosSalvas: Record<number, EdicaoTecnico>;
  rodadaAtual: number;
  rodadaDisponibilidade: number;
  indisponiveisPorJogador: Record<number, RegistroIndisponibilidade>;
  carregandoDisponibilidade?: boolean;
  apiConectada: boolean;
  onTrocarTemporadaEditor: (temp: 2026 | 2027) => void;
  onSalvarMercadoConfig: (params: {
    rodada: number;
    fechamentoEm: string | null;
    fechadoManual?: boolean;
  }) => Promise<{ ok: boolean; erro?: string }>;
  onAbrirMercado: (rodada: number) => Promise<{ ok: boolean; erro?: string }>;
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
  onTrocarRodadaDisponibilidade: (rodada: number) => void;
  onAtualizarDisponibilidade: (
    rodada: number,
    idsJogadores: number[],
    status: StatusDisponibilidade
  ) => Promise<{ ok: boolean; erro?: string }>;
  onCriarTransferenciaMercado: (params: {
    idJogador: number;
    rodadaEfetiva: number;
    idClubeOrigem: number | null;
    tipo: TipoTransferenciaMercado;
    idClubeDestino: number | null;
    precoInicialOverride?: number | null;
    jogadorSnapshot?: JogadorSnapshotTransferencia | null;
  }) => Promise<{ ok: boolean; erro?: string }>;
  onCancelarTransferenciaMercado: (
    idTransferencia: string
  ) => Promise<{ ok: boolean; erro?: string }>;
  onSalvarSumula: (params: {
    idJogo: number;
    rodada: number;
    golsMandante: number | null;
    golsVisitante: number | null;
    gols: GolSumulaRegistro[];
    cartoes: CartaoSumulaRegistro[];
  }) => Promise<{ ok: boolean; erro?: string }>;
  onAlternarValidadeJogoCalendario: (
    rodada: number,
    idJogo: number,
    valido: boolean
  ) => Promise<{ ok: boolean; erro?: string }>;
  onSalvarEdicao: (
    idJogador: number,
    nomeExibicao: string,
    posicaoExibicao: PosicaoDetalhada
  ) => Promise<{ ok: boolean; erro?: string }>;
  onSalvarEdicaoTecnico: (
    idTecnico: number,
    nomeExibicao: string
  ) => Promise<{ ok: boolean; erro?: string }>;
  onSalvarPosicaoEmMassa: (
    itens: Array<{ idJogador: number; nomeExibicao: string }>,
    posicaoExibicao: PosicaoDetalhada
  ) => Promise<{ ok: boolean; erro?: string }>;
  onRestaurarEdicao: (idJogador: number) => Promise<{ ok: boolean; erro?: string }>;
  onRestaurarEdicaoTecnico: (idTecnico: number) => Promise<{ ok: boolean; erro?: string }>;
  onReconectarApi: () => void;
}

const OPCOES_POSICAO = OPCOES_POSICAO_BASE;

const POR_PAGINA = 40;

export function EditorJogadoresTab({
  temporadaAtiva,
  jogadores,
  tecnicos,
  clubes,
  agenda,
  clubesPorId,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  jogadoresVendidosSet,
  transferenciasMercado,
  sumulasSalvas,
  jogosDesmarcados,
  mercadoConfig,
  agoraMs,
  edicoesSalvas,
  edicoesTecnicosSalvas,
  rodadaAtual,
  rodadaDisponibilidade,
  indisponiveisPorJogador,
  carregandoDisponibilidade = false,
  apiConectada,
  onTrocarTemporadaEditor,
  onSalvarMercadoConfig,
  onAbrirMercado,
  onSalvarEdicaoCalendario,
  onTrocarRodadaDisponibilidade,
  onAtualizarDisponibilidade,
  onCriarTransferenciaMercado,
  onCancelarTransferenciaMercado,
  onSalvarSumula,
  onAlternarValidadeJogoCalendario,
  onSalvarEdicao,
  onSalvarEdicaoTecnico,
  onSalvarPosicaoEmMassa,
  onRestaurarEdicao,
  onRestaurarEdicaoTecnico,
  onReconectarApi,
}: EditorJogadoresTabProps) {
  // Em 2027, a primeira aba padrão é Fechamento do Mercado; em 2026, Disponibilidade
  const [subAba, setSubAba] = useState<SubAbaEditor>(() => {
    const rotaSub = parsearRota(obterPathnameAtual()).subAbaEditor;
    if (temporadaAtiva === 2027) {
      return rotaSub && rotaSub !== 'disponibilidade' ? rotaSub : 'fechamento';
    }
    return rotaSub && rotaSub !== 'fechamento' ? rotaSub : 'disponibilidade';
  });

  useEffect(() => {
    if (temporadaAtiva === 2027) {
      setSubAba('fechamento');
    } else if (subAba === 'fechamento') {
      setSubAba('disponibilidade');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [temporadaAtiva]);

  const mercadoEstaFechado = mercadoEstaFechadoPorConfig(mercadoConfig, agoraMs);

  useEffect(() => {
    const caminho = construirCaminhoAba('editar', { subAbaEditor: subAba });
    const atual = obterPathnameAtual();
    const replace = atual === '/editar' || atual === '/';
    navegarParaCaminho(caminho, replace);
  }, [subAba]);

  useEffect(() => {
    const onPopState = () => {
      const rota = parsearRota(obterPathnameAtual());
      if (rota.aba === 'editar' && rota.subAbaEditor) {
        setSubAba(rota.subAbaEditor);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // === Estado da aba Disponibilidade ===
  const [buscaDisp, setBuscaDisp] = useState('');
  const [filtroClubeDisp, setFiltroClubeDisp] = useState<number>(0);
  const [filtroPosDisp, setFiltroPosDisp] = useState<'TODOS' | PosicaoDetalhada>('TODOS');
  const [filtroStatusDisp, setFiltroStatusDisp] = useState<FiltroStatusDisp>('TODOS');
  const [paginaDisp, setPaginaDisp] = useState(1);
  const [selecionadosDisp, setSelecionadosDisp] = useState<number[]>([]);
  const [salvandoDispId, setSalvandoDispId] = useState<number | null>(null);
  const [salvandoDispLote, setSalvandoDispLote] = useState(false);

  const selecionadosDispSet = useMemo(() => new Set(selecionadosDisp), [selecionadosDisp]);

  useEffect(() => {
    setPaginaDisp(1);
  }, [buscaDisp, filtroClubeDisp, filtroPosDisp, filtroStatusDisp, rodadaDisponibilidade]);

  useEffect(() => {
    setSelecionadosDisp([]);
  }, [filtroClubeDisp, filtroPosDisp, filtroStatusDisp, rodadaDisponibilidade]);

  // === Estado da aba Jogador e posição ===
  const [busca, setBusca] = useState('');
  const [filtroClube, setFiltroClube] = useState<number>(0);
  const [filtroPos, setFiltroPos] = useState<FiltroPosicaoEditor>('TODOS');
  const [soEditados, setSoEditados] = useState(false);
  const [pagina, setPagina] = useState(1);

  // Rascunhos locais por idJogador
  const [rascunhos, setRascunhos] = useState<
    Record<number, { nome: string; posicao: PosicaoDetalhada }>
  >({});
  const [salvandoId, setSalvandoId] = useState<number | null>(null);
  const [feedbackId, setFeedbackId] = useState<Record<number, 'salvo' | 'erro'>>({});

  // Rascunhos locais por idTecnico (somente nome — posição de técnico é fixa)
  const [rascunhosTec, setRascunhosTec] = useState<Record<number, string>>({});
  const [salvandoTecId, setSalvandoTecId] = useState<number | null>(null);
  const [feedbackTecId, setFeedbackTecId] = useState<Record<number, 'salvo' | 'erro'>>({});

  // Seleção múltipla para alteração de posição em massa
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [posicaoEmMassa, setPosicaoEmMassa] = useState<PosicaoDetalhada>('ZAG');
  const [salvandoEmMassa, setSalvandoEmMassa] = useState(false);

  const selecionadosSet = useMemo(() => new Set(selecionados), [selecionados]);

  const jogadoresPorId = useMemo(
    () => new Map(jogadores.map((j) => [j.id, j])),
    [jogadores]
  );

  const sugestoesEmMassa = useMemo(() => {
    if (selecionados.length === 0) return [];
    const listaSel = selecionados
      .map((id) => jogadoresPorId.get(id))
      .filter((j): j is JogadorCatalogo => Boolean(j));
    return sugerirOrdemPosicoesEmMassa({
      selecionados: listaSel,
      todosJogadores: jogadores,
      filtroClube,
      clubesAtuaisJogadores,
    });
  }, [selecionados, jogadoresPorId, jogadores, filtroClube, clubesAtuaisJogadores]);

  const opcoesPosicaoEmMassa = useMemo(
    () => ordenarOpcoesPorSugestao(sugestoesEmMassa),
    [sugestoesEmMassa]
  );

  const aplicarSugestaoParaIds = (ids: number[]) => {
    if (ids.length === 0) return;
    const listaSel = ids
      .map((id) => jogadoresPorId.get(id))
      .filter((j): j is JogadorCatalogo => Boolean(j));
    const ordem = sugerirOrdemPosicoesEmMassa({
      selecionados: listaSel,
      todosJogadores: jogadores,
      filtroClube,
      clubesAtuaisJogadores,
    });
    if (ordem[0]) {
      setPosicaoEmMassa(ordem[0]);
    }
  };

  // Mantém a posição sugerida sincronizada quando os dados dos jogadores ou filtros mudam
  useEffect(() => {
    if (sugestoesEmMassa[0]) {
      setPosicaoEmMassa(sugestoesEmMassa[0]);
    }
  }, [sugestoesEmMassa]);

  // Limpa seleção ao trocar filtro de clube ou posição para evitar mistura entre filtros
  useEffect(() => {
    setSelecionados([]);
  }, [filtroClube, filtroPos]);

  useEffect(() => {
    setPagina(1);
  }, [busca, filtroClube, filtroPos, soEditados]);

  // Estados da aba Mercado (transferências nacionais, internacionais e vendas)
  const [modoEscopoMercado, setModoEscopoMercado] = useState<'global' | 'serie_a'>('global');
  const [buscaMercado, setBuscaMercado] = useState('');
  const [filtroClubeMercado, setFiltroClubeMercado] = useState<number>(0);
  const [filtroPaisGlobal, setFiltroPaisGlobal] = useState<string>('');
  const [filtroClubeGlobalId, setFiltroClubeGlobalId] = useState<number>(0);
  const [paisesGlobais, setPaisesGlobais] = useState<Array<{ pais: string; totalClubes: number }>>(
    []
  );
  const [clubesGlobais, setClubesGlobais] = useState<
    Array<{ id: number; nome: string; pais: string; urlEscudo: string | null }>
  >([]);
  const [carregandoClubesGlobais, setCarregandoClubesGlobais] = useState(false);
  const [jogadoresGlobais, setJogadoresGlobais] = useState<
    Array<{
      id: number;
      nome: string;
      urlFoto: string | null;
      posicao: 'GOL' | 'DEF' | 'MEI' | 'ATA';
      idClubeAtual: number | null;
      nomeClubeAtual: string | null;
      paisClubeAtual: string | null;
      urlEscudoClubeAtual: string | null;
      ultimaTemporada: string | null;
      ultimoCampeonato: string | null;
    }>
  >([]);
  const [carregandoGlobais, setCarregandoGlobais] = useState(false);
  const [jogadorMercadoSelId, setJogadorMercadoSelId] = useState<number | null>(null);
  const [jogadorGlobalSel, setJogadorGlobalSel] = useState<{
    id: number;
    nome: string;
    urlFoto: string | null;
    posicao: 'GOL' | 'DEF' | 'MEI' | 'ATA';
    idClubeAtual: number | null;
    nomeClubeAtual: string | null;
    paisClubeAtual: string | null;
    urlEscudoClubeAtual: string | null;
  } | null>(null);
  const [precificacaoGlobal, setPrecificacaoGlobal] =
    useState<JogadorSnapshotTransferencia | null>(null);
  const [carregandoPrecificacao, setCarregandoPrecificacao] = useState(false);
  const [precoManualMercado, setPrecoManualMercado] = useState<string>('');
  const [tipoTransferenciaSel, setTipoTransferenciaSel] =
    useState<TipoTransferenciaMercado>('nacional');
  const [clubeDestinoSel, setClubeDestinoSel] = useState<number>(0);
  const [salvandoTransferencia, setSalvandoTransferencia] = useState(false);
  const [cancelandoTransferenciaId, setCancelandoTransferenciaId] = useState<string | null>(null);
  const [mostrarCanceladasMercado, setMostrarCanceladasMercado] = useState(false);

  const transferenciasAtivas = useMemo(
    () => transferenciasMercado.filter((t) => t.ativo),
    [transferenciasMercado]
  );

  // Carrega lista de países cadastrados ao abrir a aba Mercado
  useEffect(() => {
    if (subAba !== 'mercado' || paisesGlobais.length > 0) return;
    let cancelado = false;
    void (async () => {
      try {
        const resp = await fetch('/api/mercado/global/paises');
        if (!resp.ok || cancelado) return;
        const data = (await resp.json()) as {
          paises?: Array<{ pais: string; totalClubes: number }>;
        };
        if (!cancelado && data.paises) {
          setPaisesGlobais(data.paises);
        }
      } catch {
        // Silencioso
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [subAba, paisesGlobais.length]);

  // Carrega clubes do país selecionado no modo global
  useEffect(() => {
    if (subAba !== 'mercado' || modoEscopoMercado !== 'global') return;
    if (!filtroPaisGlobal) {
      setClubesGlobais([]);
      setFiltroClubeGlobalId(0);
      return;
    }
    let cancelado = false;
    setCarregandoClubesGlobais(true);
    void (async () => {
      try {
        const resp = await fetch(
          `/api/mercado/global/clubes?pais=${encodeURIComponent(filtroPaisGlobal)}&limit=500`
        );
        if (!resp.ok || cancelado) return;
        const data = (await resp.json()) as {
          clubes?: Array<{ id: number; nome: string; pais: string; urlEscudo: string | null }>;
        };
        if (!cancelado) {
          setClubesGlobais(data.clubes ?? []);
        }
      } catch {
        if (!cancelado) setClubesGlobais([]);
      } finally {
        if (!cancelado) setCarregandoClubesGlobais(false);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [subAba, modoEscopoMercado, filtroPaisGlobal]);

  // Busca global de jogadores em todos os clubes do mundo (debounced 260ms)
  const usandoBuscaGlobalAtiva =
    modoEscopoMercado === 'global' &&
    (buscaMercado.trim().length >= 2 || filtroClubeGlobalId > 0 || filtroPaisGlobal !== '');

  useEffect(() => {
    if (subAba !== 'mercado' || !usandoBuscaGlobalAtiva) {
      setJogadoresGlobais([]);
      setCarregandoGlobais(false);
      return;
    }
    let cancelado = false;
    setCarregandoGlobais(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const qs = new URLSearchParams();
          if (buscaMercado.trim()) qs.set('q', buscaMercado.trim());
          if (filtroClubeGlobalId > 0) qs.set('idClube', String(filtroClubeGlobalId));
          if (filtroPaisGlobal) qs.set('pais', filtroPaisGlobal);
          qs.set('limit', '60');
          const resp = await fetch(`/api/mercado/global/jogadores?${qs.toString()}`);
          if (!resp.ok || cancelado) return;
          const data = (await resp.json()) as { jogadores?: typeof jogadoresGlobais };
          if (!cancelado) {
            setJogadoresGlobais(data.jogadores ?? []);
          }
        } catch {
          if (!cancelado) setJogadoresGlobais([]);
        } finally {
          if (!cancelado) setCarregandoGlobais(false);
        }
      })();
    }, 260);
    return () => {
      cancelado = true;
      window.clearTimeout(timer);
    };
  }, [subAba, usandoBuscaGlobalAtiva, buscaMercado, filtroClubeGlobalId, filtroPaisGlobal]);

  // Calcula automaticamente a precificação pelo histórico ao selecionar um jogador de fora do Brasileirão
  const jogadorMercadoLocal =
    jogadorMercadoSelId !== null ? jogadoresPorId.get(jogadorMercadoSelId) ?? null : null;
  const ehJogadorExternoSel =
    jogadorMercadoSelId !== null && !jogadorMercadoLocal && jogadorGlobalSel !== null;

  useEffect(() => {
    if (!ehJogadorExternoSel || jogadorMercadoSelId === null) {
      setPrecificacaoGlobal(null);
      setPrecoManualMercado('');
      setCarregandoPrecificacao(false);
      return;
    }
    let cancelado = false;
    setCarregandoPrecificacao(true);
    setPrecificacaoGlobal(null);
    void (async () => {
      try {
        const resp = await fetch(
          `/api/mercado/global/jogador/${jogadorMercadoSelId}/precificacao?temporada=${temporadaAtiva}`
        );
        if (!resp.ok || cancelado) return;
        const data = (await resp.json()) as { jogador?: JogadorSnapshotTransferencia };
        if (!cancelado && data.jogador) {
          setPrecificacaoGlobal(data.jogador);
          setPrecoManualMercado(data.jogador.precoInicial.toFixed(2));
        }
      } catch {
        // Fallback padrão
      } finally {
        if (!cancelado) setCarregandoPrecificacao(false);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [ehJogadorExternoSel, jogadorMercadoSelId, temporadaAtiva]);

  const jogadoresMercadoCandidatos = useMemo(() => {
    const termo = normalizarTextoBusca(buscaMercado);
    return jogadores
      .filter((j) => {
        const vendido = jogadoresVendidosSet.has(j.id);
        const idClubeAtual = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
        if (filtroClubeMercado !== 0) {
          if (vendido || idClubeAtual !== filtroClubeMercado) return false;
        }
        if (termo) {
          const clube = clubesPorId.get(idClubeAtual);
          const alvo = normalizarTextoBusca(
            `${j.nome} ${j.nomeOriginal ?? ''} ${clube?.nome ?? ''} ${clube?.sigla ?? ''}`
          );
          if (!alvo.includes(termo)) return false;
        }
        return true;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [jogadores, buscaMercado, filtroClubeMercado, jogadoresVendidosSet, clubesAtuaisJogadores, clubesPorId]);

  const handleConfirmarTransferencia = async () => {
    if (jogadorMercadoSelId === null) return;
    if (jogadorMercadoLocal) {
      const idOrigem =
        clubesAtuaisJogadores[jogadorMercadoLocal.id] ?? jogadorMercadoLocal.idClubeInicial;
      if (tipoTransferenciaSel === 'nacional' && (!clubeDestinoSel || clubeDestinoSel === idOrigem)) {
        return;
      }
      setSalvandoTransferencia(true);
      const res = await onCriarTransferenciaMercado({
        idJogador: jogadorMercadoLocal.id,
        rodadaEfetiva: rodadaAtual,
        idClubeOrigem: idOrigem,
        tipo: tipoTransferenciaSel,
        idClubeDestino: tipoTransferenciaSel === 'nacional' ? clubeDestinoSel : null,
      });
      setSalvandoTransferencia(false);
      if (res.ok) {
        setJogadorMercadoSelId(null);
        setJogadorGlobalSel(null);
        setClubeDestinoSel(0);
        setTipoTransferenciaSel('nacional');
      }
      return;
    }

    if (jogadorGlobalSel && clubeDestinoSel > 0) {
      const precoNum = Number(precoManualMercado.replace(',', '.'));
      const precoOverride =
        Number.isFinite(precoNum) && precoNum >= 1 && precoNum <= 30 ? precoNum : null;
      const snapParaEnviar: JogadorSnapshotTransferencia = precificacaoGlobal
        ? {
            ...precificacaoGlobal,
            precoInicial: precoOverride ?? precificacaoGlobal.precoInicial,
          }
        : {
            id: jogadorGlobalSel.id,
            nome: jogadorGlobalSel.nome,
            posicao: jogadorGlobalSel.posicao,
            urlFoto: jogadorGlobalSel.urlFoto,
            idClubeOrigem: jogadorGlobalSel.idClubeAtual,
            nomeClubeOrigem: jogadorGlobalSel.nomeClubeAtual,
            paisClubeOrigem: jogadorGlobalSel.paisClubeAtual,
            urlEscudoClubeOrigem: jogadorGlobalSel.urlEscudoClubeAtual,
            precoInicial: precoOverride ?? 5.08,
          };

      setSalvandoTransferencia(true);
      const res = await onCriarTransferenciaMercado({
        idJogador: jogadorGlobalSel.id,
        rodadaEfetiva: rodadaAtual,
        idClubeOrigem: jogadorGlobalSel.idClubeAtual,
        tipo: 'nacional',
        idClubeDestino: clubeDestinoSel,
        precoInicialOverride: precoOverride,
        jogadorSnapshot: snapParaEnviar,
      });
      setSalvandoTransferencia(false);
      if (res.ok) {
        setJogadorMercadoSelId(null);
        setJogadorGlobalSel(null);
        setPrecificacaoGlobal(null);
        setPrecoManualMercado('');
        setClubeDestinoSel(0);
        setTipoTransferenciaSel('nacional');
      }
    }
  };

  const handleCancelarTransferencia = async (idTransferencia: string) => {
    setCancelandoTransferenciaId(idTransferencia);
    await onCancelarTransferenciaMercado(idTransferencia);
    setCancelandoTransferenciaId(null);
  };

  const obterClubesDoJogador = (j: JogadorCatalogo): number[] => {
    const atual = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
    if (j.clubesTemporada && j.clubesTemporada.length > 0) {
      return j.clubesTemporada.includes(atual) ? j.clubesTemporada : [...j.clubesTemporada, atual];
    }
    return [atual];
  };

  const obterClubesDoTecnico = (t: TecnicoCatalogo): number[] => {
    if (t.clubesTemporada && t.clubesTemporada.length > 0) {
      return t.clubesTemporada;
    }
    return [clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial];
  };

  const filtrados = useMemo<ItemEdicao[]>(() => {
    const termo = normalizarTextoBusca(busca);
    const lista: ItemEdicao[] = [];

    if (filtroPos !== 'TEC') {
      for (const j of jogadores) {
        const clubesDoJog = obterClubesDoJogador(j);
        if (filtroClube !== 0 && !clubesDoJog.includes(filtroClube)) continue;
        const posAtual = j.posicaoDetalhada ?? j.posicao;
        if (filtroPos !== 'TODOS' && posAtual !== filtroPos) continue;
        if (soEditados && !edicoesSalvas[j.id]) continue;
        if (termo) {
          const orig = j.nomeOriginal ?? j.nome;
          const bateClube = clubesDoJog.some((cid) =>
            normalizarTextoBusca(clubesPorId.get(cid)?.nome ?? '').includes(termo)
          );
          const bate =
            normalizarTextoBusca(j.nome).includes(termo) ||
            normalizarTextoBusca(orig).includes(termo) ||
            bateClube;
          if (!bate) continue;
        }
        lista.push({ tipo: 'jogador', dado: j });
      }
    }

    if (filtroPos === 'TODOS' || filtroPos === 'TEC') {
      for (const t of tecnicos) {
        const clubesDoTec = obterClubesDoTecnico(t);
        if (filtroClube !== 0 && !clubesDoTec.includes(filtroClube)) continue;
        if (soEditados && !edicoesTecnicosSalvas[t.id]) continue;
        if (termo) {
          const orig = t.nomeOriginal ?? t.nome;
          const bateClube = clubesDoTec.some((cid) =>
            normalizarTextoBusca(clubesPorId.get(cid)?.nome ?? '').includes(termo)
          );
          const bate =
            normalizarTextoBusca(t.nome).includes(termo) ||
            normalizarTextoBusca(orig).includes(termo) ||
            bateClube;
          if (!bate) continue;
        }
        lista.push({ tipo: 'tecnico', dado: t });
      }
    }

    return lista.sort((a, b) => a.dado.nome.localeCompare(b.dado.nome, 'pt-BR'));
  }, [
    jogadores,
    tecnicos,
    clubesAtuaisJogadores,
    clubesAtuaisTecnicos,
    filtroClube,
    filtroPos,
    soEditados,
    edicoesSalvas,
    edicoesTecnicosSalvas,
    busca,
    clubesPorId,
  ]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const visiveis = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const jogadoresFiltrados = useMemo(
    () =>
      filtrados
        .filter((i): i is { tipo: 'jogador'; dado: JogadorCatalogo } => i.tipo === 'jogador')
        .map((i) => i.dado),
    [filtrados]
  );
  const jogadoresVisiveis = useMemo(
    () =>
      visiveis
        .filter((i): i is { tipo: 'jogador'; dado: JogadorCatalogo } => i.tipo === 'jogador')
        .map((i) => i.dado),
    [visiveis]
  );
  const totalEditados =
    Object.keys(edicoesSalvas).length + Object.keys(edicoesTecnicosSalvas).length;
  const totalEntidades = jogadores.length + tecnicos.length;

  // === Filtragem e ações da aba Disponibilidade ===
  const totalSuspensos = useMemo(
    () => Object.values(indisponiveisPorJogador).filter((r) => r.status === 'suspenso').length,
    [indisponiveisPorJogador]
  );
  const totalLesionados = useMemo(
    () => Object.values(indisponiveisPorJogador).filter((r) => r.status === 'lesionado').length,
    [indisponiveisPorJogador]
  );

  const filtradosDisp = useMemo(() => {
    const termo = normalizarTextoBusca(buscaDisp);
    return jogadores
      .filter((j) => {
        const clubesDoJog = obterClubesDoJogador(j);
        if (filtroClubeDisp !== 0 && !clubesDoJog.includes(filtroClubeDisp)) return false;
        const posAtual = j.posicaoDetalhada ?? j.posicao;
        if (filtroPosDisp !== 'TODOS' && posAtual !== filtroPosDisp) return false;

        const reg = indisponiveisPorJogador[j.id];
        const statusAtual: StatusDisponibilidade = reg?.status ?? 'disponivel';
        if (filtroStatusDisp === 'INDISPONIVEIS' && statusAtual === 'disponivel') return false;
        if (
          (filtroStatusDisp === 'suspenso' ||
            filtroStatusDisp === 'lesionado' ||
            filtroStatusDisp === 'disponivel') &&
          statusAtual !== filtroStatusDisp
        ) {
          return false;
        }

        if (termo) {
          const orig = j.nomeOriginal ?? j.nome;
          const bateClube = clubesDoJog.some((cid) =>
            normalizarTextoBusca(clubesPorId.get(cid)?.nome ?? '').includes(termo)
          );
          const bate =
            normalizarTextoBusca(j.nome).includes(termo) ||
            normalizarTextoBusca(orig).includes(termo) ||
            bateClube;
          if (!bate) return false;
        }
        return true;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [
    jogadores,
    clubesAtuaisJogadores,
    filtroClubeDisp,
    filtroPosDisp,
    filtroStatusDisp,
    indisponiveisPorJogador,
    buscaDisp,
    clubesPorId,
  ]);

  const totalPaginasDisp = Math.max(1, Math.ceil(filtradosDisp.length / POR_PAGINA));
  const visiveisDisp = filtradosDisp.slice((paginaDisp - 1) * POR_PAGINA, paginaDisp * POR_PAGINA);
  const todosVisiveisDispSelecionados =
    visiveisDisp.length > 0 && visiveisDisp.every((j) => selecionadosDispSet.has(j.id));

  const alternarSelecaoDisp = (idJogador: number) => {
    setSelecionadosDisp((prev) =>
      prev.includes(idJogador) ? prev.filter((id) => id !== idJogador) : [...prev, idJogador]
    );
  };

  const alternarSelecaoPaginaDisp = () => {
    const idsPag = visiveisDisp.map((j) => j.id);
    if (todosVisiveisDispSelecionados) {
      const pagSet = new Set(idsPag);
      setSelecionadosDisp((prev) => prev.filter((id) => !pagSet.has(id)));
    } else {
      setSelecionadosDisp((prev) => Array.from(new Set([...prev, ...idsPag])));
    }
  };

  const handleAlterarStatusIndividual = async (
    idJogador: number,
    novoStatus: StatusDisponibilidade
  ) => {
    setSalvandoDispId(idJogador);
    await onAtualizarDisponibilidade(rodadaDisponibilidade, [idJogador], novoStatus);
    setSalvandoDispId(null);
  };

  const handleAlterarStatusEmMassa = async (novoStatus: StatusDisponibilidade) => {
    if (selecionadosDisp.length === 0 || salvandoDispLote) return;
    setSalvandoDispLote(true);
    const res = await onAtualizarDisponibilidade(
      rodadaDisponibilidade,
      selecionadosDisp,
      novoStatus
    );
    setSalvandoDispLote(false);
    if (res.ok) {
      setSelecionadosDisp([]);
    }
  };

  const todosVisiveisSelecionados =
    jogadoresVisiveis.length > 0 && jogadoresVisiveis.every((j) => selecionadosSet.has(j.id));

  const alternarSelecao = (idJogador: number) => {
    const proximos = selecionados.includes(idJogador)
      ? selecionados.filter((id) => id !== idJogador)
      : [...selecionados, idJogador];
    setSelecionados(proximos);
    aplicarSugestaoParaIds(proximos);
  };

  const alternarSelecaoPagina = () => {
    const idsPagina = jogadoresVisiveis.map((j) => j.id);
    const proximos = todosVisiveisSelecionados
      ? selecionados.filter((id) => !idsPagina.includes(id))
      : Array.from(new Set([...selecionados, ...idsPagina]));
    setSelecionados(proximos);
    aplicarSugestaoParaIds(proximos);
  };

  const selecionarTodosFiltrados = () => {
    const proximos = jogadoresFiltrados.map((j) => j.id);
    setSelecionados(proximos);
    aplicarSugestaoParaIds(proximos);
  };

  const handleAplicarPosicaoEmMassa = async () => {
    if (selecionados.length === 0 || salvandoEmMassa) return;
    const jogadoresMap = new Map(jogadores.map((j) => [j.id, j]));
    const itens = selecionados
      .map((id) => {
        const j = jogadoresMap.get(id);
        if (!j) return null;
        const nomeAtual = (rascunhos[id]?.nome ?? j.nome).trim();
        return nomeAtual ? { idJogador: id, nomeExibicao: nomeAtual } : null;
      })
      .filter((x): x is { idJogador: number; nomeExibicao: string } => x !== null);

    if (itens.length === 0) return;

    setSalvandoEmMassa(true);
    const res = await onSalvarPosicaoEmMassa(itens, posicaoEmMassa);
    setSalvandoEmMassa(false);

    if (res.ok) {
      const idsSalvos = new Set(itens.map((i) => i.idJogador));
      setRascunhos((prev) => {
        const copia = { ...prev };
        for (const id of idsSalvos) {
          delete copia[id];
        }
        return copia;
      });
      setFeedbackId((prev) => {
        const copia = { ...prev };
        for (const id of idsSalvos) {
          copia[id] = 'salvo';
        }
        return copia;
      });
      setSelecionados([]);
      window.setTimeout(() => {
        setFeedbackId((prev) => {
          const copia = { ...prev };
          for (const id of idsSalvos) {
            delete copia[id];
          }
          return copia;
        });
      }, 2000);
    }
  };

  const obterRascunho = (j: JogadorCatalogo) => {
    return (
      rascunhos[j.id] ?? {
        nome: j.nome,
        posicao: (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada,
      }
    );
  };

  const atualizarRascunho = (
    j: JogadorCatalogo,
    campo: 'nome' | 'posicao',
    valor: string
  ) => {
    const atual = obterRascunho(j);
    setRascunhos((prev) => ({
      ...prev,
      [j.id]: {
        ...atual,
        [campo]: valor,
      },
    }));
  };

  const handleSalvar = async (j: JogadorCatalogo) => {
    const r = obterRascunho(j);
    if (!r.nome.trim()) return;
    setSalvandoId(j.id);
    const res = await onSalvarEdicao(j.id, r.nome.trim(), r.posicao);
    setSalvandoId(null);
    setFeedbackId((prev) => ({ ...prev, [j.id]: res.ok ? 'salvo' : 'erro' }));
    if (res.ok) {
      setRascunhos((prev) => {
        const copia = { ...prev };
        delete copia[j.id];
        return copia;
      });
      window.setTimeout(() => {
        setFeedbackId((prev) => {
          const copia = { ...prev };
          delete copia[j.id];
          return copia;
        });
      }, 2000);
    }
  };

  const handleRestaurar = async (j: JogadorCatalogo) => {
    setSalvandoId(j.id);
    const res = await onRestaurarEdicao(j.id);
    setSalvandoId(null);
    if (res.ok) {
      setRascunhos((prev) => {
        const copia = { ...prev };
        delete copia[j.id];
        return copia;
      });
    }
  };

  const obterRascunhoTec = (t: TecnicoCatalogo): string => {
    return rascunhosTec[t.id] ?? t.nome;
  };

  const handleSalvarTec = async (t: TecnicoCatalogo) => {
    const nomeLimpo = obterRascunhoTec(t).trim();
    if (!nomeLimpo) return;
    setSalvandoTecId(t.id);
    const res = await onSalvarEdicaoTecnico(t.id, nomeLimpo);
    setSalvandoTecId(null);
    setFeedbackTecId((prev) => ({ ...prev, [t.id]: res.ok ? 'salvo' : 'erro' }));
    if (res.ok) {
      setRascunhosTec((prev) => {
        const copia = { ...prev };
        delete copia[t.id];
        return copia;
      });
      window.setTimeout(() => {
        setFeedbackTecId((prev) => {
          const copia = { ...prev };
          delete copia[t.id];
          return copia;
        });
      }, 2000);
    }
  };

  const handleRestaurarTec = async (t: TecnicoCatalogo) => {
    setSalvandoTecId(t.id);
    const res = await onRestaurarEdicaoTecnico(t.id);
    setSalvandoTecId(null);
    if (res.ok) {
      setRascunhosTec((prev) => {
        const copia = { ...prev };
        delete copia[t.id];
        return copia;
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Banner da temporada ativa no Editor (isolamento total 2026 vs 2027) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-slate-900/95 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs sm:text-sm">
          <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-xs font-black text-amber-300 ring-1 ring-amber-400/40">
            Editando Temporada {temporadaAtiva}
          </span>
          <span className="text-slate-300 hidden sm:inline">
            As alterações feitas aqui valem exclusivamente para {temporadaAtiva}.
          </span>
        </div>
        <div className="inline-flex items-center gap-1 rounded-xl bg-black/50 p-1 text-xs font-black border border-white/10">
          {([2026, 2027] as const).map((ano) => (
            <button
              key={ano}
              type="button"
              onClick={() => onTrocarTemporadaEditor(ano)}
              className={`rounded-lg px-3 py-1 transition-colors ${
                temporadaAtiva === ano
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {ano}
            </button>
          ))}
        </div>
      </div>

      {/* Navegação das sub-abas da página Editar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/90 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {temporadaAtiva === 2027 && (
            <button
              type="button"
              onClick={() => setSubAba('fechamento')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
                subAba === 'fechamento'
                  ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {mercadoEstaFechado ? (
                <Lock className="h-4 w-4 shrink-0" />
              ) : (
                <Clock className="h-4 w-4 shrink-0" />
              )}
              <span>Fechamento do Mercado</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase ${
                  mercadoEstaFechado
                    ? subAba === 'fechamento'
                      ? 'bg-rose-900/25 text-rose-950'
                      : 'bg-rose-500/25 text-rose-200'
                    : subAba === 'fechamento'
                      ? 'bg-slate-950/15 text-slate-950'
                      : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {mercadoEstaFechado ? 'Fechado' : 'Aberto'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSubAba('disponibilidade')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'disponibilidade'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Disponibilidade</span>
            {totalSuspensos + totalLesionados > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                  subAba === 'disponibilidade'
                    ? 'bg-slate-950/15 text-slate-950'
                    : 'bg-rose-500/20 text-rose-200'
                }`}
              >
                {totalSuspensos + totalLesionados}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubAba('jogador_posicao')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'jogador_posicao'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <PencilLine className="h-4 w-4 shrink-0" />
            <span>Jogador e posição</span>
          </button>

          <button
            type="button"
            onClick={() => setSubAba('mercado')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'mercado'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ArrowLeftRight className="h-4 w-4 shrink-0" />
            <span>Mercado</span>
            {transferenciasAtivas.length > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                  subAba === 'mercado'
                    ? 'bg-slate-950/15 text-slate-950'
                    : 'bg-amber-400/20 text-amber-200'
                }`}
              >
                {transferenciasAtivas.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubAba('sumula')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'sumula'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" />
            <span>Súmula</span>
          </button>

          <button
            type="button"
            onClick={() => setSubAba('calendario')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all ${
              subAba === 'calendario'
                ? 'bg-[#16E57D] text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Calendar className="h-4 w-4 shrink-0" />
            <span>Calendário</span>
            {jogosDesmarcados.filter((j) => j.rodada === rodadaAtual).length > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                  subAba === 'calendario'
                    ? 'bg-slate-950/15 text-slate-950'
                    : 'bg-rose-500/20 text-rose-200'
                }`}
              >
                {jogosDesmarcados.filter((j) => j.rodada === rodadaAtual).length}
              </span>
            )}
          </button>
        </div>

        {!apiConectada && (
          <button
            type="button"
            onClick={onReconectarApi}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/30"
          >
            <WifiOff className="h-3.5 w-3.5" />
            Sem conexão — Tentar novamente
          </button>
        )}
      </div>

      {/* ================= ABA 1 (PADRÃO): DISPONIBILIDADE ================= */}
      {subAba === 'disponibilidade' && (
        <div className="space-y-4">
          {/* Cabeçalho da Disponibilidade */}
          <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-rose-400" />
                Disponibilidade dos Jogadores
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
                Jogadores marcados como <strong>lesionados</strong> ficam indisponíveis em todas as
                rodadas até você liberá-los. Jogadores marcados como <strong>suspensos</strong>{' '}
                ficam fora apenas da rodada selecionada.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5">
                <label htmlFor="disp-rodada" className="text-[11px] font-bold text-slate-400">
                  Rodada:
                </label>
                <select
                  id="disp-rodada"
                  value={rodadaDisponibilidade}
                  onChange={(e) => onTrocarRodadaDisponibilidade(Number(e.target.value))}
                  className="bg-transparent text-xs font-black text-amber-300 focus:outline-none cursor-pointer"
                >
                  {Array.from({ length: APP_CONFIG.season.totalRounds }, (_, i) => i + 1).map(
                    (r) => (
                      <option key={r} value={r} className="bg-slate-900 text-white">
                        Rodada {r}
                        {r === rodadaAtual ? ' (atual)' : ''}
                      </option>
                    )
                  )}
                </select>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 ring-1 ring-amber-400/30 tabular-nums">
                <Ban className="h-3.5 w-3.5 text-amber-300" />
                Suspensos: <strong>{totalSuspensos}</strong>
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 ring-1 ring-rose-400/30 tabular-nums">
                <HeartPulse className="h-3.5 w-3.5 text-rose-300" />
                Lesionados: <strong>{totalLesionados}</strong>
              </span>
            </div>
          </div>

          {/* Barra de filtros da Disponibilidade */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
              <div className="sm:col-span-2 lg:col-span-4 relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={buscaDisp}
                  onChange={(e) => setBuscaDisp(e.target.value)}
                  placeholder="Buscar jogador ou clube..."
                  className="w-full rounded-xl border border-white/10 bg-black/45 py-2.5 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                {buscaDisp && (
                  <button
                    type="button"
                    onClick={() => setBuscaDisp('')}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <select
                value={filtroClubeDisp}
                onChange={(e) => setFiltroClubeDisp(Number(e.target.value))}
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
                value={filtroPosDisp}
                onChange={(e) => setFiltroPosDisp(e.target.value as 'TODOS' | PosicaoDetalhada)}
                aria-label="Filtrar por posição"
                className="lg:col-span-2 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="TODOS">Todas posições</option>
                <option value="GOL">GOL — Goleiro</option>
                <option value="LAT">LAT — Lateral</option>
                <option value="ZAG">ZAG — Zagueiro</option>
                <option value="DEF">DEF — Defensor</option>
                <option value="VOL">VOL — Volante</option>
                <option value="MEI">MEI — Meia</option>
                <option value="ATA">ATA — Atacante</option>
              </select>

              <select
                value={filtroStatusDisp}
                onChange={(e) => setFiltroStatusDisp(e.target.value as FiltroStatusDisp)}
                aria-label="Filtrar por disponibilidade"
                className="lg:col-span-3 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="TODOS">Todos os status</option>
                <option value="INDISPONIVEIS">Somente indisponíveis</option>
                <option value="suspenso">Somente suspensos</option>
                <option value="lesionado">Somente lesionados</option>
                <option value="disponivel">Somente disponíveis</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  Mostrando <strong className="text-white">{visiveisDisp.length}</strong> de{' '}
                  <strong className="text-white">{filtradosDisp.length}</strong> jogadores
                </span>
                {visiveisDisp.length > 0 && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-bold text-slate-200 hover:text-emerald-300 transition-colors">
                    <input
                      type="checkbox"
                      checked={todosVisiveisDispSelecionados}
                      onChange={alternarSelecaoPaginaDisp}
                      className="h-4 w-4 accent-emerald-400"
                    />
                    Selecionar página
                  </label>
                )}
                {filtradosDisp.length > visiveisDisp.length && (
                  <button
                    type="button"
                    onClick={() => setSelecionadosDisp(filtradosDisp.map((j) => j.id))}
                    className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-emerald-300 hover:bg-white/15 transition-colors"
                  >
                    Selecionar todos filtrados ({filtradosDisp.length})
                  </button>
                )}
                {carregandoDisponibilidade && (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Carregando...
                  </span>
                )}
              </div>

              {totalPaginasDisp > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={paginaDisp <= 1}
                    onClick={() => setPaginaDisp((p) => Math.max(1, p - 1))}
                    className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
                  >
                    Anterior
                  </button>
                  <span className="tabular-nums font-bold text-slate-200">
                    {paginaDisp} / {totalPaginasDisp}
                  </span>
                  <button
                    type="button"
                    disabled={paginaDisp >= totalPaginasDisp}
                    onClick={() => setPaginaDisp((p) => Math.min(totalPaginasDisp, p + 1))}
                    className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
                  >
                    Próxima
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Barra flutuante de ação em massa da Disponibilidade */}
          {selecionadosDisp.length > 0 && (
            <div className="sticky top-[62px] z-20 rounded-2xl border border-emerald-400/45 bg-emerald-950/95 p-3.5 shadow-xl backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
                <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-emerald-400 px-2 text-xs font-black text-slate-950 tabular-nums">
                  {selecionadosDisp.length}
                </span>
                <span>
                  {selecionadosDisp.length === 1
                    ? 'jogador selecionado (Rodada '
                    : 'jogadores selecionados (Rodada '}
                  {rodadaDisponibilidade})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={salvandoDispLote}
                  onClick={() => void handleAlterarStatusEmMassa('suspenso')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-3.5 py-2 text-xs font-black text-slate-950 transition-colors"
                >
                  {salvandoDispLote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Ban className="h-3.5 w-3.5" />
                  )}
                  Suspenso
                </button>

                <button
                  type="button"
                  disabled={salvandoDispLote}
                  onClick={() => void handleAlterarStatusEmMassa('lesionado')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 px-3.5 py-2 text-xs font-black text-white transition-colors"
                >
                  {salvandoDispLote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <HeartPulse className="h-3.5 w-3.5" />
                  )}
                  Lesionado
                </button>

                <button
                  type="button"
                  disabled={salvandoDispLote}
                  onClick={() => void handleAlterarStatusEmMassa('disponivel')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 px-3.5 py-2 text-xs font-black text-slate-950 transition-colors"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Disponível
                </button>

                <button
                  type="button"
                  disabled={salvandoDispLote}
                  onClick={() => setSelecionadosDisp([])}
                  className="rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
                >
                  Limpar
                </button>
              </div>
            </div>
          )}

          {/* Lista de jogadores para controle de disponibilidade */}
          <div className="space-y-2">
            {visiveisDisp.map((j) => {
              const clubesDoJog = obterClubesDoJogador(j);
              const idClube =
                filtroClubeDisp !== 0 && clubesDoJog.includes(filtroClubeDisp)
                  ? filtroClubeDisp
                  : (clubesAtuaisJogadores[j.id] ?? j.idClubeInicial);
              const clube = clubesPorId.get(idClube);
              const outrosClubesNomes = clubesDoJog
                .filter((cid) => cid !== idClube)
                .map((cid) => clubesPorId.get(cid)?.nome)
                .filter((nome): nome is string => Boolean(nome));
              const posAtual = (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada;
              const reg = indisponiveisPorJogador[j.id];
              const statusAtual: StatusDisponibilidade = reg?.status ?? 'disponivel';
              const estaSelecionado = selecionadosDispSet.has(j.id);
              const salvando = salvandoDispId === j.id;

              return (
                <div
                  key={`disp-${j.id}`}
                  className={`rounded-2xl border p-3 transition-colors ${
                    estaSelecionado
                      ? 'border-emerald-400/65 bg-emerald-950/35 ring-1 ring-emerald-400/35'
                      : statusAtual === 'suspenso'
                        ? 'border-amber-400/45 bg-amber-950/20'
                        : statusAtual === 'lesionado'
                          ? 'border-rose-500/45 bg-rose-950/20'
                          : 'border-white/10 bg-slate-900/80'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Checkbox + Foto + Nome e Clube */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={estaSelecionado}
                        onChange={() => alternarSelecaoDisp(j.id)}
                        aria-label={`Selecionar ${j.nome}`}
                        className="h-4 w-4 shrink-0 cursor-pointer accent-emerald-400"
                      />
                      <PersonAvatar nome={j.nome} urlFoto={j.urlFoto} clube={clube} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <PosicaoBadge pos={posAtual} />
                          <span className="truncate text-sm font-extrabold text-white">
                            {j.nome}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                          <span className="truncate font-bold text-white">{clube?.nome}</span>
                          {outrosClubesNomes.length > 0 && (
                            <span className="truncate text-sky-300/90">
                              • também: {outrosClubesNomes.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Botões rápidos: Disponível / Suspenso / Lesionado */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => void handleAlterarStatusIndividual(j.id, 'disponivel')}
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all ${
                          statusAtual === 'disponivel'
                            ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
                            : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Disponível
                      </button>

                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() =>
                          void handleAlterarStatusIndividual(
                            j.id,
                            statusAtual === 'suspenso' ? 'disponivel' : 'suspenso'
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all ${
                          statusAtual === 'suspenso'
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'bg-white/5 text-slate-300 hover:bg-amber-500/20 hover:text-amber-200'
                        }`}
                      >
                        {salvando && statusAtual !== 'suspenso' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Ban className="h-3.5 w-3.5" />
                        )}
                        Suspenso
                      </button>

                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() =>
                          void handleAlterarStatusIndividual(
                            j.id,
                            statusAtual === 'lesionado' ? 'disponivel' : 'lesionado'
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all ${
                          statusAtual === 'lesionado'
                            ? 'bg-rose-500 text-white shadow-sm'
                            : 'bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200'
                        }`}
                      >
                        {salvando && statusAtual !== 'lesionado' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <HeartPulse className="h-3.5 w-3.5" />
                        )}
                        Lesionado
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {visiveisDisp.length === 0 && (
              <div className="rounded-2xl border border-dashed border-white/10 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
                Nenhum jogador encontrado com os filtros atuais.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ABA 2: JOGADOR E POSIÇÃO ================= */}
      {subAba === 'jogador_posicao' && (
        <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <PencilLine className="h-5 w-5 text-amber-300" />
            Editar Jogadores e Técnicos
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
            Altere o nome de exibição e a posição dos jogadores (individualmente ou em massa) ou
            edite o nome dos técnicos. As mudanças são aplicadas imediatamente no jogo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 tabular-nums">
            Editados: <strong className="text-amber-300">{totalEditados}</strong> / {totalEntidades}
          </span>

          {!apiConectada && (
            <button
              type="button"
              onClick={onReconectarApi}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/30"
            >
              <WifiOff className="h-3.5 w-3.5" />
              Sem conexão — Tentar novamente
            </button>
          )}
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="sm:col-span-2 lg:col-span-5 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar jogador, técnico ou clube..."
              className="w-full rounded-xl border border-white/10 bg-black/45 py-2.5 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={filtroClube}
            onChange={(e) => setFiltroClube(Number(e.target.value))}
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
            value={filtroPos}
            onChange={(e) => setFiltroPos(e.target.value as FiltroPosicaoEditor)}
            aria-label="Filtrar por posição"
            className="lg:col-span-2 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
          >
            <option value="TODOS">Todas posições</option>
            <option value="GOL">GOL — Goleiro</option>
            <option value="LAT">LAT — Lateral</option>
            <option value="ZAG">ZAG — Zagueiro</option>
            <option value="DEF">DEF — Defensor (não classificado)</option>
            <option value="VOL">VOL — Volante</option>
            <option value="MEI">MEI — Meia</option>
            <option value="ATA">ATA — Atacante</option>
            <option value="TEC">TEC — Técnico</option>
          </select>

          <label className="sm:col-span-2 lg:col-span-2 flex items-center gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-xs font-bold text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={soEditados}
              onChange={(e) => setSoEditados(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            Só editados
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Mostrando <strong className="text-white">{visiveis.length}</strong> de{' '}
              <strong className="text-white">{filtrados.length}</strong>{' '}
              {filtroPos === 'TEC'
                ? 'técnicos'
                : filtroPos === 'TODOS'
                  ? 'jogadores e técnicos'
                  : 'jogadores'}
            </span>
            {jogadoresVisiveis.length > 0 && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-bold text-slate-200 hover:text-emerald-300 transition-colors">
                <input
                  type="checkbox"
                  checked={todosVisiveisSelecionados}
                  onChange={alternarSelecaoPagina}
                  className="h-4 w-4 accent-emerald-400"
                />
                Selecionar página
              </label>
            )}
            {jogadoresFiltrados.length > jogadoresVisiveis.length && (
              <button
                type="button"
                onClick={selecionarTodosFiltrados}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-emerald-300 hover:bg-white/15 transition-colors"
              >
                Selecionar todos jogadores ({jogadoresFiltrados.length})
              </button>
            )}
          </div>
          {totalPaginas > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
              >
                Anterior
              </button>
              <span className="tabular-nums font-bold text-slate-200">
                {pagina} / {totalPaginas}
              </span>
              <button
                type="button"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
              >
                Próxima
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Barra flutuante de alteração de posição em massa */}
      {selecionados.length > 0 && (
        <div className="sticky top-[62px] z-20 rounded-2xl border border-emerald-400/45 bg-emerald-950/95 p-3.5 shadow-xl backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
            <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg bg-emerald-400 px-2 text-xs font-black text-slate-950 tabular-nums">
              {selecionados.length}
            </span>
            <span>
              {selecionados.length === 1
                ? 'jogador selecionado para alteração em massa'
                : 'jogadores selecionados para alteração em massa'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={posicaoEmMassa}
              onChange={(e) => setPosicaoEmMassa(e.target.value as PosicaoDetalhada)}
              aria-label="Nova posição em massa"
              className="rounded-xl border border-emerald-400/35 bg-black/60 px-3 py-2 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
            >
              {opcoesPosicaoEmMassa.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={salvandoEmMassa}
              onClick={() => void handleAplicarPosicaoEmMassa()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 px-4 py-2 text-xs font-black text-slate-950 transition-colors"
            >
              {salvandoEmMassa ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Aplicar posição ({selecionados.length})
            </button>

            <button
              type="button"
              disabled={salvandoEmMassa}
              onClick={() => setSelecionados([])}
              className="rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
            >
              Limpar seleção
            </button>
          </div>
        </div>
      )}

      {/* Lista de edição */}
      <div className="space-y-2">
        {visiveis.map((item) => {
          if (item.tipo === 'tecnico') {
            const t = item.dado;
            const clubesDoTec = obterClubesDoTecnico(t);
            const idClube =
              filtroClube !== 0 && clubesDoTec.includes(filtroClube)
                ? filtroClube
                : (clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial);
            const clube = clubesPorId.get(idClube);
            const outrosClubesNomes = clubesDoTec
              .filter((cid) => cid !== idClube)
              .map((cid) => clubesPorId.get(cid)?.nome)
              .filter((nome): nome is string => Boolean(nome));
            const nomeRasc = obterRascunhoTec(t);
            const temAlteracaoNaoSalva = nomeRasc.trim() !== t.nome && nomeRasc.trim().length > 0;
            const foiEditado = Boolean(edicoesTecnicosSalvas[t.id]);
            const salvando = salvandoTecId === t.id;
            const status = feedbackTecId[t.id];

            return (
              <div
                key={`tec-${t.id}`}
                className={`rounded-2xl border p-3 transition-colors ${
                  foiEditado
                    ? 'border-amber-400/35 bg-amber-950/15'
                    : 'border-white/10 bg-slate-900/80'
                }`}
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                  {/* Espaçador alinhado ao checkbox + Foto + info */}
                  <div className="md:col-span-4 flex items-center gap-2.5 min-w-0">
                    <span className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <PersonAvatar nome={t.nome} urlFoto={t.urlFoto} clube={clube} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <PosicaoBadge pos="TEC" />
                        <span className="truncate text-sm font-extrabold text-white">{t.nome}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                        <span className="truncate font-bold text-white">{clube?.nome}</span>
                        {outrosClubesNomes.length > 0 && (
                          <span
                            className="truncate text-sky-300/90"
                            title="Técnico passou por mais de um clube em 2026; editar aqui atualiza automaticamente em todos os clubes"
                          >
                            • também: {outrosClubesNomes.join(', ')}
                          </span>
                        )}
                        {t.nomeOriginal && t.nomeOriginal !== t.nome && (
                          <span className="truncate text-amber-300/80">
                            (orig: {t.nomeOriginal})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Campo Nome do técnico */}
                  <div className="md:col-span-4">
                    <label className="sr-only" htmlFor={`nome-tec-${t.id}`}>
                      Nome de exibição do técnico
                    </label>
                    <input
                      id={`nome-tec-${t.id}`}
                      type="text"
                      value={nomeRasc}
                      onChange={(e) =>
                        setRascunhosTec((prev) => ({
                          ...prev,
                          [t.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && temAlteracaoNaoSalva && !salvando) {
                          void handleSalvarTec(t);
                        }
                      }}
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  {/* Posição fixa (não editável para técnicos) */}
                  <div className="md:col-span-2">
                    <div
                      title="A posição dos técnicos não pode ser alterada"
                      className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-2.5 py-2 text-xs font-bold text-slate-400 select-none"
                    >
                      <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">TEC — Técnico</span>
                    </div>
                  </div>

                  {/* Botões Salvar / Restaurar */}
                  <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      disabled={salvando || (!temAlteracaoNaoSalva && status !== 'erro')}
                      onClick={() => void handleSalvarTec(t)}
                      className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 min-h-[38px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors"
                    >
                      {salvando ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : status === 'salvo' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : null}
                      {status === 'salvo' ? 'Salvo' : 'Salvar'}
                    </button>

                    {foiEditado && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => void handleRestaurarTec(t)}
                        title="Restaurar nome original"
                        className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          const j = item.dado;
          const clubesDoJog = obterClubesDoJogador(j);
          const idClube =
            filtroClube !== 0 && clubesDoJog.includes(filtroClube)
              ? filtroClube
              : (clubesAtuaisJogadores[j.id] ?? j.idClubeInicial);
          const clube = clubesPorId.get(idClube);
          const outrosClubesNomes = clubesDoJog
            .filter((cid) => cid !== idClube)
            .map((cid) => clubesPorId.get(cid)?.nome)
            .filter((nome): nome is string => Boolean(nome));
          const rasc = obterRascunho(j);
          const posAtual = (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada;
          const temAlteracaoNaoSalva =
            rasc.nome.trim() !== j.nome || rasc.posicao !== posAtual;
          const foiEditado = Boolean(edicoesSalvas[j.id]);
          const salvando = salvandoId === j.id;
          const status = feedbackId[j.id];
          const estaSelecionado = selecionadosSet.has(j.id);

          return (
            <div
              key={`jog-${j.id}`}
              className={`rounded-2xl border p-3 transition-colors ${
                estaSelecionado
                  ? 'border-emerald-400/65 bg-emerald-950/35 ring-1 ring-emerald-400/35'
                  : foiEditado
                    ? 'border-amber-400/35 bg-amber-950/15'
                    : 'border-white/10 bg-slate-900/80'
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                {/* Checkbox + Foto + info original */}
                <div className="md:col-span-4 flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={estaSelecionado}
                    onChange={() => alternarSelecao(j.id)}
                    aria-label={`Selecionar ${j.nome}`}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-emerald-400"
                  />
                  <PersonAvatar nome={j.nome} urlFoto={j.urlFoto} clube={clube} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PosicaoBadge pos={posAtual} />
                      <span className="truncate text-sm font-extrabold text-white">{j.nome}</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                      <span className="truncate font-bold text-white">{clube?.nome}</span>
                      {outrosClubesNomes.length > 0 && (
                        <span
                          className="truncate text-sky-300/90"
                          title="Jogador atuou por mais de um clube em 2026; editar aqui atualiza automaticamente em todos os clubes"
                        >
                          • também: {outrosClubesNomes.join(', ')}
                        </span>
                      )}
                      {j.nomeOriginal && j.nomeOriginal !== j.nome && (
                        <span className="truncate text-amber-300/80">
                          (orig: {j.nomeOriginal})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Campo Nome */}
                <div className="md:col-span-4">
                  <label className="sr-only" htmlFor={`nome-${j.id}`}>
                    Nome de exibição
                  </label>
                  <input
                    id={`nome-${j.id}`}
                    type="text"
                    value={rasc.nome}
                    onChange={(e) => atualizarRascunho(j, 'nome', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && temAlteracaoNaoSalva && !salvando) {
                        void handleSalvar(j);
                      }
                    }}
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                {/* Campo Posição */}
                <div className="md:col-span-2">
                  <label className="sr-only" htmlFor={`pos-${j.id}`}>
                    Posição
                  </label>
                  <select
                    id={`pos-${j.id}`}
                    value={rasc.posicao}
                    onChange={(e) => atualizarRascunho(j, 'posicao', e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    {rasc.posicao === 'DEF' && (
                      <option value="DEF" disabled>
                        DEF — Defensor (atual)
                      </option>
                    )}
                    {OPCOES_POSICAO.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Botões Salvar / Restaurar */}
                <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={salvando || (!temAlteracaoNaoSalva && status !== 'erro')}
                    onClick={() => void handleSalvar(j)}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 min-h-[38px] rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors"
                  >
                    {salvando ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : status === 'salvo' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : null}
                    {status === 'salvo' ? 'Salvo' : 'Salvar'}
                  </button>

                  {foiEditado && (
                    <button
                      type="button"
                      disabled={salvando}
                      onClick={() => void handleRestaurar(j)}
                      title="Restaurar nome e posição originais"
                      className="inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {visiveis.length === 0 && (
          <div className="rounded-2xl border border-dashed border-white/10 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
            Nenhum resultado encontrado com os filtros atuais.
          </div>
        )}
      </div>
        </div>
      )}

      {/* ================= ABA 3: MERCADO (TRANSFERÊNCIAS E VENDAS) ================= */}
      {subAba === 'mercado' && (
        <div className="space-y-4">
          {/* Cabeçalho explicativo */}
          <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <ArrowLeftRight className="h-5 w-5 text-[#16E57D]" />
                Mercado de Transferências — Global &amp; Série A
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
                Busque jogadores de <strong>todos os clubes do mundo</strong> (Brasil, Japão,
                Europa, América do Sul, etc.) para contratar para a Série A, transfira entre clubes
                ou marque como <strong>Vendido</strong>. Jogadores vindos de fora são precificados
                automaticamente com base no histórico deles.
              </p>
            </div>
            <span className="self-start lg:self-center shrink-0 rounded-xl bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-300 ring-1 ring-amber-400/35">
              Válido a partir da Rodada {rodadaAtual}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Coluna esquerda: Selecionar jogador (Todos os clubes do mundo ou Série A) */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black uppercase tracking-wider text-slate-300">
                  1. Selecione o jogador para contratar ou transferir
                </div>
                <div className="inline-flex rounded-xl bg-black/50 p-0.5 text-[11px] font-extrabold border border-white/10">
                  <button
                    type="button"
                    onClick={() => setModoEscopoMercado('global')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
                      modoEscopoMercado === 'global'
                        ? 'bg-[#16E57D] text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Todos os clubes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModoEscopoMercado('serie_a');
                      setFiltroPaisGlobal('');
                      setFiltroClubeGlobalId(0);
                    }}
                    className={`rounded-lg px-2.5 py-1 transition-colors ${
                      modoEscopoMercado === 'serie_a'
                        ? 'bg-[#16E57D] text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Série A ({temporadaAtiva})
                  </button>
                </div>
              </div>

              {modoEscopoMercado === 'global' ? (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={buscaMercado}
                      onChange={(e) => setBuscaMercado(e.target.value)}
                      placeholder="Buscar qualquer jogador do mundo pelo nome..."
                      className="w-full rounded-xl border border-white/15 bg-black/50 py-2.5 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    {buscaMercado && (
                      <button
                        type="button"
                        onClick={() => setBuscaMercado('')}
                        aria-label="Limpar busca"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={filtroPaisGlobal}
                      onChange={(e) => {
                        setFiltroPaisGlobal(e.target.value);
                        setFiltroClubeGlobalId(0);
                      }}
                      aria-label="Filtrar por país"
                      className="rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value="">Todos os países (ex.: Brasil, Japão, Portugal...)</option>
                      {paisesGlobais.map((p) => (
                        <option key={p.pais} value={p.pais}>
                          {p.pais} ({p.totalClubes} clubes)
                        </option>
                      ))}
                    </select>

                    <select
                      value={filtroClubeGlobalId}
                      disabled={!filtroPaisGlobal || carregandoClubesGlobais}
                      onChange={(e) => setFiltroClubeGlobalId(Number(e.target.value))}
                      aria-label="Filtrar por clube do país"
                      className="rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50 focus:border-emerald-400 focus:outline-none"
                    >
                      <option value={0}>
                        {!filtroPaisGlobal
                          ? 'Escolha um país para filtrar o clube'
                          : carregandoClubesGlobais
                            ? 'Carregando clubes...'
                            : `Todos os clubes de ${filtroPaisGlobal}`}
                      </option>
                      {clubesGlobais.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-7 relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={buscaMercado}
                      onChange={(e) => setBuscaMercado(e.target.value)}
                      placeholder="Buscar jogador ou clube da Série A..."
                      className="w-full rounded-xl border border-white/15 bg-black/50 py-2.5 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    {buscaMercado && (
                      <button
                        type="button"
                        onClick={() => setBuscaMercado('')}
                        aria-label="Limpar busca"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <select
                    value={filtroClubeMercado}
                    onChange={(e) => setFiltroClubeMercado(Number(e.target.value))}
                    aria-label="Filtrar por clube atual"
                    className="sm:col-span-5 rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value={0}>Todos os clubes da Série A</option>
                    {clubes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="max-h-[380px] overflow-y-auto space-y-1.5 pr-1">
                {usandoBuscaGlobalAtiva ? (
                  carregandoGlobais ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-300">
                      <Loader2 className="h-4 w-4 animate-spin text-[#16E57D]" />
                      Buscando jogadores em todos os clubes cadastrados...
                    </div>
                  ) : jogadoresGlobais.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
                      Nenhum jogador encontrado para essa busca.
                    </div>
                  ) : (
                    jogadoresGlobais.map((jg) => {
                      const localExistente = jogadoresPorId.get(jg.id);
                      const idClubeEfetivo = localExistente
                        ? (clubesAtuaisJogadores[jg.id] ?? localExistente.idClubeInicial)
                        : jg.idClubeAtual;
                      const clubeLocal =
                        idClubeEfetivo !== null ? clubesPorId.get(idClubeEfetivo) : undefined;
                      const vendido = localExistente ? jogadoresVendidosSet.has(jg.id) : false;
                      const selecionado = jogadorMercadoSelId === jg.id;

                      return (
                        <button
                          key={jg.id}
                          type="button"
                          onClick={() => {
                            setJogadorMercadoSelId(jg.id);
                            setJogadorGlobalSel(localExistente ? null : jg);
                            setTipoTransferenciaSel('nacional');
                            setClubeDestinoSel(0);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                            selecionado
                              ? 'border-[#16E57D] bg-emerald-950/55 ring-1 ring-[#16E57D]/45'
                              : 'border-white/8 bg-black/30 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PersonAvatar
                              nome={localExistente?.nome ?? jg.nome}
                              urlFoto={localExistente?.urlFoto ?? jg.urlFoto}
                              clube={
                                vendido
                                  ? undefined
                                  : clubeLocal ??
                                    (jg.nomeClubeAtual
                                      ? {
                                          id: jg.idClubeAtual ?? 0,
                                          nome: jg.nomeClubeAtual,
                                          sigla: jg.nomeClubeAtual.slice(0, 3).toUpperCase(),
                                          urlEscudo: jg.urlEscudoClubeAtual,
                                          corPrimaria: '#1e293b',
                                          corSecundaria: '#f8fafc',
                                          promovido2026: false,
                                        }
                                      : undefined)
                              }
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <PosicaoBadge
                                  pos={localExistente?.posicaoDetalhada ?? localExistente?.posicao ?? jg.posicao}
                                />
                                <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                                  {localExistente?.nome ?? jg.nome}
                                </span>
                                {!localExistente && (
                                  <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-sky-200 ring-1 ring-sky-400/35">
                                    Externo
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] font-bold text-slate-300 truncate">
                                {vendido ? (
                                  <span className="text-amber-300">Vendido (fora do campeonato)</span>
                                ) : clubeLocal ? (
                                  <span className="text-white">{clubeLocal.nome} • Série A</span>
                                ) : (
                                  <>
                                    <span className="text-white">
                                      {jg.nomeClubeAtual ?? 'Sem clube registrado'}
                                    </span>
                                    {jg.paisClubeAtual ? ` • ${jg.paisClubeAtual}` : ''}
                                    {jg.ultimoCampeonato ? ` (${jg.ultimoCampeonato})` : ''}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-black ${
                              selecionado
                                ? 'bg-[#16E57D] text-slate-950'
                                : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {selecionado ? 'Selecionado' : 'Escolher'}
                          </span>
                        </button>
                      );
                    })
                  )
                ) : (
                  <>
                    {modoEscopoMercado === 'global' && (
                      <div className="rounded-xl border border-sky-500/25 bg-sky-950/25 px-3 py-2 text-[11px] text-sky-200">
                        Digite o nome de qualquer jogador do mundo ou escolha um país/clube acima
                        para buscar reforços internacionais — ou selecione abaixo um atleta da Série
                        A.
                      </div>
                    )}
                    {jogadoresMercadoCandidatos.slice(0, 60).map((j) => {
                      const idClubeAtual = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
                      const clubeAtual = clubesPorId.get(idClubeAtual);
                      const vendido = jogadoresVendidosSet.has(j.id);
                      const selecionado = jogadorMercadoSelId === j.id;

                      return (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => {
                            setJogadorMercadoSelId(j.id);
                            setJogadorGlobalSel(null);
                            setTipoTransferenciaSel('nacional');
                            setClubeDestinoSel(0);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                            selecionado
                              ? 'border-[#16E57D] bg-emerald-950/55 ring-1 ring-[#16E57D]/45'
                              : 'border-white/8 bg-black/30 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PersonAvatar
                              nome={j.nome}
                              urlFoto={j.urlFoto}
                              clube={vendido ? undefined : clubeAtual}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <PosicaoBadge pos={j.posicaoDetalhada ?? j.posicao} />
                                <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                                  {j.nome}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] font-bold text-white">
                                {vendido ? (
                                  <span className="text-amber-300">
                                    Vendido (fora do campeonato)
                                  </span>
                                ) : (
                                  clubeAtual?.nome
                                )}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-black ${
                              selecionado
                                ? 'bg-[#16E57D] text-slate-950'
                                : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {selecionado ? 'Selecionado' : 'Escolher'}
                          </span>
                        </button>
                      );
                    })}

                    {jogadoresMercadoCandidatos.length === 0 && (
                      <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
                        Nenhum jogador encontrado.
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Coluna direita: Configurar destino + Precificação automática para jogadores de fora */}
            <div className="lg:col-span-5 rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 space-y-4">
              <div className="text-xs font-black uppercase tracking-wider text-slate-300">
                2. Definir destino da transferência
              </div>

              {!jogadorMercadoLocal && !jogadorGlobalSel ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-black/25 p-8 text-center space-y-2">
                  <ArrowLeftRight className="h-8 w-8 text-slate-500 mx-auto" />
                  <div className="text-sm font-black text-slate-200">
                    Escolha um jogador à esquerda
                  </div>
                  <p className="text-xs text-slate-400">
                    Você pode contratar jogadores de qualquer clube do mundo (com precificação
                    automática pelo histórico), transferir entre clubes da Série A ou marcar como{' '}
                    <strong>Vendido</strong>.
                  </p>
                </div>
              ) : ehJogadorExternoSel && jogadorGlobalSel ? (
                <div className="space-y-4">
                  {/* Card do jogador externo selecionado */}
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-400/30 bg-black/40 p-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PersonAvatar
                        nome={jogadorGlobalSel.nome}
                        urlFoto={jogadorGlobalSel.urlFoto}
                        clube={
                          jogadorGlobalSel.nomeClubeAtual
                            ? {
                                id: jogadorGlobalSel.idClubeAtual ?? 0,
                                nome: jogadorGlobalSel.nomeClubeAtual,
                                sigla: jogadorGlobalSel.nomeClubeAtual.slice(0, 3).toUpperCase(),
                                urlEscudo: jogadorGlobalSel.urlEscudoClubeAtual,
                                corPrimaria: '#1e293b',
                                corSecundaria: '#f8fafc',
                                promovido2026: false,
                              }
                            : undefined
                        }
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <PosicaoBadge pos={jogadorGlobalSel.posicao} />
                          <span className="truncate text-sm font-black text-white">
                            {jogadorGlobalSel.nome}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-300">
                          Clube atual:{' '}
                          <strong className="text-white">
                            {jogadorGlobalSel.nomeClubeAtual ?? 'Externo'}
                            {jogadorGlobalSel.paisClubeAtual
                              ? ` (${jogadorGlobalSel.paisClubeAtual})`
                              : ''}
                          </strong>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setJogadorMercadoSelId(null);
                        setJogadorGlobalSel(null);
                      }}
                      aria-label="Limpar seleção"
                      className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Precificação automática pelo histórico */}
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/30 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        Precificação pelo histórico
                      </span>
                      {precificacaoGlobal && (
                        <span className="rounded-lg bg-emerald-500/20 px-2.5 py-0.5 text-sm font-black text-emerald-200 tabular-nums ring-1 ring-emerald-400/40">
                          {formatCurrency(precificacaoGlobal.precoInicial, true)}
                        </span>
                      )}
                    </div>

                    {carregandoPrecificacao ? (
                      <div className="flex items-center gap-2 text-xs text-slate-300 py-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[#16E57D]" />
                        Calculando preço com base no histórico do jogador...
                      </div>
                    ) : precificacaoGlobal ? (
                      <div className="space-y-2">
                        {precificacaoGlobal.origemPreco && precificacaoGlobal.origemPreco.jogos > 0 ? (
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 tabular-nums">
                            <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                              <div className="text-[10px] text-slate-400">Base histórica</div>
                              <div className="font-bold text-white truncate">
                                {precificacaoGlobal.resumoHistorico?.campeonatoBase || 'Internacional'}{' '}
                                {precificacaoGlobal.origemPreco.temporadaUsada ?? ''}
                              </div>
                            </div>
                            <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                              <div className="text-[10px] text-slate-400">Jogos / Média pts</div>
                              <div className="font-bold text-emerald-300">
                                {precificacaoGlobal.origemPreco.jogos} jogos •{' '}
                                {(precificacaoGlobal.origemPreco.mediaBruta ?? 0)
                                  .toFixed(2)
                                  .replace('.', ',')}{' '}
                                pts
                              </div>
                            </div>
                            <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                              <div className="text-[10px] text-slate-400">Gols / Assistências</div>
                              <div className="font-bold text-white">
                                {precificacaoGlobal.resumoHistorico?.gols ?? 0}G •{' '}
                                {precificacaoGlobal.resumoHistorico?.assistencias ?? 0}A
                              </div>
                            </div>
                            <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                              <div className="text-[10px] text-slate-400">Percentil na posição</div>
                              <div className="font-bold text-amber-300">
                                {Math.round((precificacaoGlobal.origemPreco.percentil ?? 0.35) * 100)}%
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-300">
                            Sem partidas recentes registradas — aplicado preço padrão de estreia (
                            <strong>{formatCurrency(precificacaoGlobal.precoInicial, true)}</strong>).
                          </p>
                        )}

                        <label className="block space-y-1 pt-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Preço inicial no mercado ({APP_CONFIG.currency.symbol}) — editável
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min={1}
                            max={30}
                            value={precoManualMercado}
                            onChange={(e) => setPrecoManualMercado(e.target.value)}
                            className="w-full rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-sm font-black text-amber-300 tabular-nums focus:border-emerald-400 focus:outline-none"
                          />
                        </label>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        Preço padrão inicial aplicado automaticamente ao confirmar a contratação.
                      </p>
                    )}
                  </div>

                  {/* Escolha do clube da Série A que está contratando */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="mercado-clube-destino-global"
                      className="text-xs font-bold uppercase tracking-wider text-slate-300"
                    >
                      Clube contratante (Série A {temporadaAtiva})
                    </label>
                    <select
                      id="mercado-clube-destino-global"
                      value={clubeDestinoSel}
                      onChange={(e) => setClubeDestinoSel(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/15 bg-black/55 px-3 py-2.5 text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value={0}>Selecione o clube contratante...</option>
                      {clubes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={salvandoTransferencia || carregandoPrecificacao || !clubeDestinoSel}
                    onClick={() => void handleConfirmarTransferencia()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-45 px-4 py-3 text-xs sm:text-sm font-black text-slate-950 transition-colors"
                  >
                    {salvandoTransferencia ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    Confirmar contratação internacional
                  </button>
                </div>
              ) : (
                (() => {
                  const jogadorMercadoSelecionado = jogadorMercadoLocal!;
                  const idOrigem =
                    clubesAtuaisJogadores[jogadorMercadoSelecionado.id] ??
                    jogadorMercadoSelecionado.idClubeInicial;
                  const clubeOrigem = clubesPorId.get(idOrigem);
                  const jaVendido = jogadoresVendidosSet.has(jogadorMercadoSelecionado.id);
                  const clubesDestinoOpcoes = clubes.filter((c) => jaVendido || c.id !== idOrigem);

                  return (
                    <div className="space-y-4">
                      {/* Card do jogador selecionado */}
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/40 p-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PersonAvatar
                            nome={jogadorMercadoSelecionado.nome}
                            urlFoto={jogadorMercadoSelecionado.urlFoto}
                            clube={jaVendido ? undefined : clubeOrigem}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <PosicaoBadge
                                pos={
                                  jogadorMercadoSelecionado.posicaoDetalhada ??
                                  jogadorMercadoSelecionado.posicao
                                }
                              />
                              <span className="truncate text-sm font-black text-white">
                                {jogadorMercadoSelecionado.nome}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-slate-300">
                              Clube atual:{' '}
                              <strong className="text-white">
                                {jaVendido ? 'Vendido (fora do campeonato)' : clubeOrigem?.nome}
                              </strong>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setJogadorMercadoSelId(null);
                            setJogadorGlobalSel(null);
                          }}
                          aria-label="Limpar seleção"
                          className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Tipo: Nacional ou Vendido */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setTipoTransferenciaSel('nacional')}
                          className={`rounded-xl border p-3 text-left transition-all ${
                            tipoTransferenciaSel === 'nacional'
                              ? 'border-[#16E57D] bg-emerald-950/55 ring-1 ring-[#16E57D]/45'
                              : 'border-white/10 bg-black/35 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-black text-white">
                            <ArrowLeftRight className="h-3.5 w-3.5 text-[#16E57D]" />
                            Outro clube
                          </div>
                          <p className="mt-1 text-[10px] text-slate-300 leading-snug">
                            Muda imediatamente para o novo elenco da Série A.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTipoTransferenciaSel('vendido');
                            setClubeDestinoSel(0);
                          }}
                          className={`rounded-xl border p-3 text-left transition-all ${
                            tipoTransferenciaSel === 'vendido'
                              ? 'border-amber-400 bg-amber-950/50 ring-1 ring-amber-400/45'
                              : 'border-white/10 bg-black/35 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-black text-white">
                            <PlaneTakeoff className="h-3.5 w-3.5 text-amber-300" />
                            Vendido
                          </div>
                          <p className="mt-1 text-[10px] text-slate-300 leading-snug">
                            Remove do clube e do campeonato mantendo histórico e foto.
                          </p>
                        </button>
                      </div>

                      {tipoTransferenciaSel === 'nacional' ? (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="mercado-clube-destino"
                            className="text-xs font-bold uppercase tracking-wider text-slate-300"
                          >
                            Novo clube
                          </label>
                          <select
                            id="mercado-clube-destino"
                            value={clubeDestinoSel}
                            onChange={(e) => setClubeDestinoSel(Number(e.target.value))}
                            className="w-full rounded-xl border border-white/15 bg-black/55 px-3 py-2.5 text-sm font-bold text-white focus:border-emerald-400 focus:outline-none"
                          >
                            <option value={0}>Selecione o clube de destino...</option>
                            {clubesDestinoOpcoes.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nome}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-amber-400/30 bg-amber-950/30 p-3 text-xs text-amber-100">
                          <strong>Vendido:</strong> {jogadorMercadoSelecionado.nome} sairá
                          imediatamente do elenco e do mercado para escalação. A pontuação, a foto e
                          todo o histórico nas rodadas anteriores permanecem intactos.
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={
                          salvandoTransferencia ||
                          (tipoTransferenciaSel === 'nacional' && !clubeDestinoSel)
                        }
                        onClick={() => void handleConfirmarTransferencia()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-45 px-4 py-3 text-xs sm:text-sm font-black text-slate-950 transition-colors"
                      >
                        {salvandoTransferencia ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        {tipoTransferenciaSel === 'vendido'
                          ? 'Confirmar venda (remover do campeonato)'
                          : 'Confirmar transferência'}
                      </button>
                    </div>
                  );
                })()
              )}
            </div>
          </div>

          {/* Lista de transferências registradas (com opção de cancelar) */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-amber-300" />
                Transferências registradas ({transferenciasAtivas.length}{' '}
                {transferenciasAtivas.length === 1 ? 'ativa' : 'ativas'})
              </h3>
              {transferenciasMercado.some((t) => !t.ativo) && (
                <button
                  type="button"
                  onClick={() => setMostrarCanceladasMercado((v) => !v)}
                  className="rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1 text-xs font-bold text-slate-300"
                >
                  {mostrarCanceladasMercado ? 'Ocultar canceladas' : 'Mostrar canceladas'}
                </button>
              )}
            </div>

            {transferenciasMercado.filter((t) => mostrarCanceladasMercado || t.ativo).length ===
            0 ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-black/25 p-6 text-center text-xs text-slate-400">
                Nenhuma transferência registrada ainda. Quando você transferir ou marcar um jogador
                como vendido, ele aparecerá aqui (e poderá ser cancelado a qualquer momento).
              </div>
            ) : (
              <div className="space-y-2">
                {transferenciasMercado
                  .filter((t) => mostrarCanceladasMercado || t.ativo)
                  .map((tr) => {
                    const jog = jogadoresPorId.get(tr.idJogador);
                    const origem =
                      tr.idClubeOrigem !== null ? clubesPorId.get(tr.idClubeOrigem) : undefined;
                    const destino =
                      tr.idClubeDestino !== null ? clubesPorId.get(tr.idClubeDestino) : undefined;
                    const cancelando = cancelandoTransferenciaId === tr.idTransferencia;

                    return (
                      <div
                        key={tr.idTransferencia}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
                          tr.ativo
                            ? 'border-white/10 bg-black/35'
                            : 'border-white/5 bg-black/20 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PersonAvatar
                            nome={jog?.nome ?? tr.jogadorSnapshot?.nome ?? `Jogador #${tr.idJogador}`}
                            urlFoto={jog?.urlFoto ?? tr.jogadorSnapshot?.urlFoto ?? null}
                            clube={tr.ativo && tr.tipo === 'vendido' ? undefined : destino ?? origem}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(jog || tr.jogadorSnapshot) && (
                                <PosicaoBadge
                                  pos={
                                    jog?.posicaoDetalhada ??
                                    jog?.posicao ??
                                    tr.jogadorSnapshot!.posicao
                                  }
                                />
                              )}
                              <span className="truncate text-sm font-black text-white">
                                {jog?.nome ?? tr.jogadorSnapshot?.nome ?? `Jogador #${tr.idJogador}`}
                              </span>
                              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                                A partir da R{tr.rodadaEfetiva}
                              </span>
                              {tr.jogadorSnapshot?.precoInicial && (
                                <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-black text-amber-300 tabular-nums">
                                  {formatCurrency(tr.jogadorSnapshot.precoInicial, true)}
                                </span>
                              )}
                              {!tr.ativo && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-rose-300">
                                  Cancelada
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                              {origem ? (
                                <span className="inline-flex items-center gap-1 font-bold text-slate-300">
                                  <ClubBadge clube={origem} size="xs" />
                                  {origem.nome}
                                </span>
                              ) : tr.jogadorSnapshot?.nomeClubeOrigem ? (
                                <span className="inline-flex items-center gap-1 font-bold text-sky-200">
                                  <Globe className="h-3 w-3 shrink-0" />
                                  {tr.jogadorSnapshot.nomeClubeOrigem}
                                  {tr.jogadorSnapshot.paisClubeOrigem
                                    ? ` (${tr.jogadorSnapshot.paisClubeOrigem})`
                                    : ''}
                                </span>
                              ) : null}
                              <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                              {tr.tipo === 'vendido' ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-200">
                                  <PlaneTakeoff className="h-3 w-3" />
                                  Vendido
                                </span>
                              ) : (
                                destino && (
                                  <span className="inline-flex items-center gap-1 font-extrabold text-emerald-300">
                                    <ClubBadge clube={destino} size="xs" />
                                    {destino.nome}
                                  </span>
                                )
                              )}
                            </div>
                          </div>
                        </div>

                        {tr.ativo && (
                          <button
                            type="button"
                            disabled={cancelando}
                            onClick={() => void handleCancelarTransferencia(tr.idTransferencia)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-50 px-3 py-2 text-xs font-black text-rose-200 ring-1 ring-rose-400/35 transition-colors"
                          >
                            {cancelando ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Undo2 className="h-3.5 w-3.5" />
                            )}
                            Cancelar transferência
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ABA 0 (2027): FECHAMENTO DO MERCADO ================= */}
      {subAba === 'fechamento' && temporadaAtiva === 2027 && (
        <FechamentoMercadoEditorPanel
          temporada={temporadaAtiva}
          rodadaAtual={rodadaAtual}
          config={mercadoConfig}
          agoraMs={agoraMs}
          onSalvarConfig={onSalvarMercadoConfig}
          onAbrirMercado={onAbrirMercado}
        />
      )}

      {/* ================= ABA 4: SÚMULA ================= */}
      {subAba === 'sumula' && (
        <SumulaEditorPanel
          rodadaAtual={rodadaAtual}
          agenda={agenda}
          clubesPorId={clubesPorId}
          jogadores={jogadores}
          clubesAtuaisJogadores={clubesAtuaisJogadores}
          jogadoresVendidosSet={jogadoresVendidosSet}
          sumulasSalvas={sumulasSalvas}
          jogosDesmarcados={jogosDesmarcados}
          onSalvarSumula={onSalvarSumula}
        />
      )}

      {/* ================= ABA 5: CALENDÁRIO ================= */}
      {subAba === 'calendario' && (
        <CalendarioEditorPanel
          temporada={temporadaAtiva}
          rodadaAtual={rodadaAtual}
          agenda={agenda}
          clubes={clubes}
          clubesPorId={clubesPorId}
          jogosDesmarcados={jogosDesmarcados}
          onAlternarValidadeJogo={onAlternarValidadeJogoCalendario}
          onSalvarEdicaoCalendario={onSalvarEdicaoCalendario}
        />
      )}
    </div>
  );
}
