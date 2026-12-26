import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  Cloud,
  CloudOff,
  History,
  Home,
  Loader2,
  Lock,
  PencilLine,
  RefreshCw,
  Shield,
  ShoppingBag,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from './config/appConfig';
import {
  FORMACOES,
  POSICOES_ORDEM,
  calcularClassificacao,
  calcularCustoEscalacao,
  calcularPatrimonio,
  mapearProximosConfrontos,
  menorPrecoTitularNaPosicao,
  round2,
  validarEscalacao,
  type BootstrapDados,
  type DadosRodadaRevelada,
  type EntidadeMercadoResumo,
  type FormacaoId,
  type Posicao,
  type PosicaoDetalhada,
} from './engine';
import {
  ajustarEscalacaoAoMudarFormacao,
  carregarEstadoLocal,
  criarEstadoInicial,
  processarRodadaRevelada,
  salvarEstadoLocal,
  sincronizarEstadoComRodadaReferencia,
  validarImportacaoEstado,
  type EstadoJogo,
  type HistoricoRodadaSalvo,
} from './state/gameStore';
import {
  apagarProgressoBanco,
  buscarProgressoBanco,
  buscarRodadaReferenciaBanco,
  carregarUsuarioId,
  salvarProgressoBanco,
  salvarUsuarioId,
  type StatusSincronizacaoBanco,
} from './state/dbSync';
import { BrandMark } from './components/BrandMark';
import type { FiltroPosicaoMercado } from './components/MarketPanel';
import type { EdicaoJogador, EdicaoTecnico } from './components/EditorJogadoresTab';
import {
  aplicarEdicoesNaAgenda,
  aplicarTransferenciasMercado,
  calcularClubesRemovidosDaRodada,
  incorporarJogadoresImportadosNoCatalogo,
  mercadoEstaFechadoPorConfig,
  type CalendarioEdicaoJogo,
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
} from './engine/editorHelpers';
import { AuthScreen } from './components/AuthScreen';
import { RoundSummaryPopupModal } from './components/RoundSummaryPopupModal';
import type { NotificacaoSolicitacaoLiga } from './components/NotificationsBell';

const NotificationsBell = lazy(() =>
  import('./components/NotificationsBell').then((m) => ({ default: m.NotificationsBell }))
);

// Code-splitting das abas e modais pesados para que a tela de login abra instantaneamente
const PitchView = lazy(() =>
  import('./components/PitchView').then((m) => ({ default: m.PitchView }))
);
const MarketPanel = lazy(() =>
  import('./components/MarketPanel').then((m) => ({ default: m.MarketPanel }))
);
const PlayerModal = lazy(() =>
  import('./components/PlayerModal').then((m) => ({ default: m.PlayerModal }))
);
const MatchesTab = lazy(() =>
  import('./components/MatchesTab').then((m) => ({ default: m.MatchesTab }))
);
const RoundResultView = lazy(() =>
  import('./components/RoundResultView').then((m) => ({ default: m.RoundResultView }))
);
const HistoryTab = lazy(() =>
  import('./components/HistoryTab').then((m) => ({ default: m.HistoryTab }))
);
const EstatisticasTab = lazy(() =>
  import('./components/EstatisticasTab').then((m) => ({ default: m.EstatisticasTab }))
);
const HomeTab = lazy(() =>
  import('./components/HomeTab').then((m) => ({ default: m.HomeTab }))
);
const LigasTab = lazy(() =>
  import('./components/LigasTab').then((m) => ({ default: m.LigasTab }))
);
const RulesTab = lazy(() =>
  import('./components/RulesTab').then((m) => ({ default: m.RulesTab }))
);
const EditorJogadoresTab = lazy(() =>
  import('./components/EditorJogadoresTab').then((m) => ({ default: m.EditorJogadoresTab }))
);
const UserMenuButton = lazy(() =>
  import('./components/UserProfileModal').then((m) => ({ default: m.UserMenuButton }))
);
const UserProfileModal = lazy(() =>
  import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const TeamBuilderModal = lazy(() =>
  import('./components/TeamBuilderModal').then((m) => ({ default: m.TeamBuilderModal }))
);
import {
  carregarSessaoLocal,
  encerrarSessaoLocal,
  salvarSessaoLocal,
  usuarioEhAdmin,
  type UsuarioAutenticado,
} from './state/authStore';
import {
  construirCaminhoAba,
  navegarParaCaminho,
  obterPathnameAtual,
  parsearRota,
  type AbaPrincipalId,
} from './state/router';

type AbaId = AbaPrincipalId;

function posicaoEfetiva(posDet: PosicaoDetalhada): Posicao {
  if (posDet === 'LAT' || posDet === 'ZAG') return 'DEF';
  if (posDet === 'VOL') return 'MEI';
  return posDet;
}

function aplicarEdicoesNoBootstrap(
  base: BootstrapDados,
  edicoes: Record<number, EdicaoJogador>,
  edicoesTec?: Record<number, EdicaoTecnico>
): BootstrapDados {
  return {
    ...base,
    jogadores: base.jogadores.map((j) => {
      const nomeOrig = j.nomeOriginal ?? j.nome;
      const posOrig = j.posicaoOriginal ?? j.posicao;
      const ed = edicoes[j.id];
      if (!ed) {
        return {
          ...j,
          nomeOriginal: nomeOrig,
          posicaoOriginal: posOrig,
          posicaoDetalhada: j.posicaoDetalhada ?? posOrig,
        };
      }
      const posDet = ed.posicaoExibicao;
      return {
        ...j,
        nomeOriginal: nomeOrig,
        posicaoOriginal: posOrig,
        nome: ed.nomeExibicao || nomeOrig,
        posicaoDetalhada: posDet,
        posicao: posicaoEfetiva(posDet),
      };
    }),
    tecnicos: edicoesTec
      ? base.tecnicos.map((t) => {
          const nomeOrig = t.nomeOriginal ?? t.nome;
          const edT = edicoesTec[t.id];
          return {
            ...t,
            nomeOriginal: nomeOrig,
            nome: edT?.nomeExibicao || nomeOrig,
          };
        })
      : base.tecnicos,
  };
}

function TabLoadingFallback() {
  return (
    <div className="space-y-4 animate-pulse py-2">
      <div className="h-28 rounded-2xl bg-white/5 border border-white/10" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 h-80 rounded-3xl bg-emerald-950/40 border border-emerald-500/15" />
        <div className="lg:col-span-6 h-80 rounded-3xl bg-white/5 border border-white/10" />
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="min-h-dvh varzea-bg py-4 sm:py-6">
      <div className="app-container space-y-5 animate-pulse">
        <div className="h-14 sm:h-16 rounded-2xl bg-white/5 border border-white/10" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6">
          <div className="lg:col-span-6 space-y-4">
            <div className="h-24 sm:h-28 rounded-2xl bg-white/5" />
            <div className="h-[460px] sm:h-[520px] rounded-3xl bg-emerald-950/50 border border-emerald-500/15" />
          </div>
          <div className="hidden lg:block lg:col-span-6 h-[660px] rounded-2xl bg-white/5" />
        </div>
      </div>
    </div>
  );
}

export function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapDados | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const rotaInicial = useMemo(() => parsearRota(obterPathnameAtual()), []);
  // Seletor global de temporada (2026 vs 2027) — 100% isolado
  const [temporadaAtiva, setTemporadaAtiva] = useState<2026 | 2027>(() => {
    try {
      return localStorage.getItem('resenha_fc_temporada_ativa') === '2027' ? 2027 : 2026;
    } catch {
      return 2026;
    }
  });
  const [modalEscolherTemporadaEditor, setModalEscolherTemporadaEditor] = useState(false);

  const [estado, setEstado] = useState<EstadoJogo | null>(null);
  const [aba, setAba] = useState<AbaId>(() => rotaInicial.aba);
  const [rodadaResultadoAberta, setRodadaResultadoAberta] = useState<number | null>(
    () => (rotaInicial.aba === 'resultado' ? (rotaInicial.rodada ?? null) : null)
  );
  const [carregandoAvanco, setCarregandoAvanco] = useState(false);

  // Filtros do mercado controlados pelo campinho
  const [filtroPosicao, setFiltroPosicao] = useState<FiltroPosicaoMercado>('TODOS');
  const [modoReserva, setModoReserva] = useState(false);
  const [tetoPrecoReserva, setTetoPrecoReserva] = useState<number | undefined>(undefined);

  // Modal de ficha do jogador/técnico
  const [fichaJogadorId, setFichaJogadorId] = useState<number | null>(null);
  const [fichaTecnicoId, setFichaTecnicoId] = useState<number | null>(null);
  // Pop-up automático exibido na hora em que uma rodada avança
  const [popupResumoRodada, setPopupResumoRodada] = useState<HistoricoRodadaSalvo | null>(null);
  // Notificações de solicitações pendentes nas ligas criadas pelo usuário
  const [notificacoesLigas, setNotificacoesLigas] = useState<NotificacaoSolicitacaoLiga[]>([]);
  const [versaoNotificacoesLigas, setVersaoNotificacoesLigas] = useState(0);
  const sincronizandoRodadaAoVivoRef = useRef(false);
  const estadoRef = useRef<EstadoJogo | null>(null);
  estadoRef.current = estado;

  // Edições de jogadores, técnicos, transferências do mercado, súmulas, calendário e fechamento do mercado
  const [edicoesJogadores, setEdicoesJogadores] = useState<Record<number, EdicaoJogador>>({});
  const [edicoesTecnicos, setEdicoesTecnicos] = useState<Record<number, EdicaoTecnico>>({});
  const [transferenciasMercado, setTransferenciasMercado] = useState<
    TransferenciaMercadoRegistro[]
  >([]);
  const [sumulasSalvas, setSumulasSalvas] = useState<SumulaJogoRegistro[]>([]);
  const [jogosDesmarcados, setJogosDesmarcados] = useState<JogoDesmarcadoCalendario[]>([]);
  const [calendarioEdicoes, setCalendarioEdicoes] = useState<CalendarioEdicaoJogo[]>([]);
  const [mercadoConfig, setMercadoConfig] = useState<MercadoConfigRodada | null>(null);
  const [agoraMs, setAgoraMs] = useState<number>(() => Date.now());
  const [apiAdminConectada, setApiAdminConectada] = useState(false);
  const [usuariosReaisPorRodada, setUsuariosReaisPorRodada] = useState<Record<number, number[]>>({});

  // Disponibilidade (suspensos/lesionados) por rodada
  const [indisponiveisRodadaAtual, setIndisponiveisRodadaAtual] = useState<
    Record<number, RegistroIndisponibilidade>
  >({});
  const [rodadaDisponibilidadeEditor, setRodadaDisponibilidadeEditor] = useState<number>(1);
  const [indisponiveisEditor, setIndisponiveisEditor] = useState<
    Record<number, RegistroIndisponibilidade>
  >({});
  const [carregandoDisponibilidade, setCarregandoDisponibilidade] = useState(false);

  // Sessão de usuário (Login / Cadastro) e modal de Conta/Time
  const [usuarioLogado, setUsuarioLogado] = useState<UsuarioAutenticado | null>(() =>
    carregarSessaoLocal()
  );
  const [modalPerfilAba, setModalPerfilAba] = useState<'conta' | 'time' | null>(
    () => rotaInicial.modalPerfil ?? null
  );
  const ehAdmin = usuarioEhAdmin(usuarioLogado);

  // Garante que apenas o administrador autorizado permaneça na aba Editar
  useEffect(() => {
    if (!ehAdmin && aba === 'editar') {
      setAba('inicio');
      navegarParaCaminho('/inicio', true);
    }
  }, [ehAdmin, aba]);

  // Se acessar /resultado sem nenhuma rodada concluída, volta para /inicio
  useEffect(() => {
    if (estado && aba === 'resultado' && estado.historicoRodadas.length === 0) {
      setAba('inicio');
      navegarParaCaminho('/inicio', true);
    }
  }, [estado, aba]);

  // Sincroniza o endereço do navegador com a página/aba atual (quando logado e com time criado)
  useEffect(() => {
    if (!usuarioLogado || !usuarioLogado.timeCriado) return;
    if (modalPerfilAba === 'conta') {
      navegarParaCaminho('/conta');
      return;
    }
    if (modalPerfilAba === 'time') {
      // TeamBuilderModal gerencia /editar-time/{aba}
      return;
    }
    if (aba === 'editar' || aba === 'ligas' || aba === 'estatisticas') {
      // EditorJogadoresTab, LigasTab e EstatisticasTab sincronizam suas próprias sub-rotas
      return;
    }
    const alvo = construirCaminhoAba(aba, {
      rodada: aba === 'resultado' ? rodadaResultadoAberta : null,
    });
    const atual = obterPathnameAtual();
    const deveSubstituir =
      atual === '/' ||
      atual === '/login' ||
      atual === '/cadastro' ||
      atual.startsWith('/criar-time');
    navegarParaCaminho(alvo, deveSubstituir);
  }, [usuarioLogado, aba, rodadaResultadoAberta, modalPerfilAba]);

  // Suporte aos botões Voltar e Avançar do navegador
  useEffect(() => {
    const onPopState = () => {
      const rota = parsearRota(obterPathnameAtual());
      if (rota.modalPerfil) {
        setModalPerfilAba(rota.modalPerfil);
        return;
      }
      setModalPerfilAba(null);
      if (rota.aba === 'editar' && !ehAdmin) {
        setAba('inicio');
        navegarParaCaminho('/inicio', true);
        return;
      }
      setAba(rota.aba);
      if (rota.aba === 'resultado') {
        setRodadaResultadoAberta(rota.rodada ?? null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [ehAdmin]);

  // Persistência das escalações e progresso no MotherDuck (`resenha_fc_escalacoes` e `resenha_fc_progresso`)
  const [usuarioId, setUsuarioId] = useState<string>(
    () => carregarSessaoLocal()?.usuarioId ?? carregarUsuarioId()
  );
  const [statusBanco, setStatusBanco] = useState<StatusSincronizacaoBanco>('conectando');
  const prontoParaAutoSalvarRef = useRef(false);
  const timerAutoSaveRef = useRef<number | null>(null);
  const ultimaAssinaturaSalvaRef = useRef<string>('');

  // Feedback rápido (toast)
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const mostrarToast = useCallback((texto: string, tipo: 'ok' | 'erro' = 'ok') => {
    setToast({ texto, tipo });
  }, []);

  const calcularAssinaturaEscalacao = useCallback((est: EstadoJogo): string => {
    return JSON.stringify({
      r: est.rodadaAtual,
      c: est.confirmadaRodadaAtual,
      cx: est.caixa,
      f: est.escalacaoAtual.formacao,
      t: est.escalacaoAtual.titulares,
      res: est.escalacaoAtual.reservas,
      tec: est.escalacaoAtual.idTecnico,
      h: est.historicoRodadas.length,
    });
  }, []);

  const persistirNoBanco = useCallback(
    async (
      est: EstadoJogo,
      boot: BootstrapDados,
      uid: string,
      opcoes?: {
        incluirTodoHistorico?: boolean;
        rodadasEspecificas?: number[];
        notificarErro?: boolean;
        temporada?: number;
      }
    ) => {
      if (timerAutoSaveRef.current !== null) {
        window.clearTimeout(timerAutoSaveRef.current);
        timerAutoSaveRef.current = null;
      }
      setStatusBanco('salvando');
      try {
        const res = await salvarProgressoBanco(uid, est, boot, {
          incluirTodoHistorico: opcoes?.incluirTodoHistorico,
          rodadasEspecificas: opcoes?.rodadasEspecificas,
          temporada: opcoes?.temporada ?? temporadaAtiva,
        });
        if (res.ok) {
          setApiAdminConectada(true);
          setStatusBanco('salvo');
          ultimaAssinaturaSalvaRef.current = calcularAssinaturaEscalacao(est);
          return true;
        }
        setStatusBanco('erro');
        if (opcoes?.notificarErro) {
          mostrarToast(res.erro ?? 'Não foi possível salvar seu progresso.', 'erro');
        }
        return false;
      } catch {
        setApiAdminConectada(false);
        setStatusBanco('offline');
        if (opcoes?.notificarErro) {
          mostrarToast('Sem conexão no momento. Sua escalação foi mantida.', 'erro');
        }
        return false;
      }
    },
    [calcularAssinaturaEscalacao, mostrarToast, temporadaAtiva]
  );

  useEffect(() => {
    try {
      localStorage.setItem('resenha_fc_temporada_ativa', String(temporadaAtiva));
    } catch {
      // Silencioso
    }
  }, [temporadaAtiva]);

  // Relógio ao vivo para fechamento automático do mercado no instante programado
  useEffect(() => {
    const passo = mercadoConfig?.fechamentoEm ? 1000 : 15000;
    const id = window.setInterval(() => setAgoraMs(Date.now()), passo);
    return () => window.clearInterval(id);
  }, [mercadoConfig?.fechamentoEm]);

  const mercadoFechado = useMemo(
    () => mercadoEstaFechadoPorConfig(mercadoConfig, agoraMs),
    [mercadoConfig, agoraMs]
  );

  const fechamentoMercadoTexto = useMemo(() => {
    const raw = mercadoConfig?.fechamentoEm;
    if (!raw) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(raw.trim());
    if (!m) return null;
    return `${m[3]}/${m[2]}/${m[1]} às ${m[4]} (Brasília)`;
  }, [mercadoConfig?.fechamentoEm]);

  useEffect(() => {
    document.title = APP_CONFIG.name;
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const carregarDisponibilidadeRodada = useCallback(
    async (
      rodada: number,
      tempAlvo: number = temporadaAtiva
    ): Promise<Record<number, RegistroIndisponibilidade> | null> => {
      const rodLimpa = Math.max(1, Math.min(APP_CONFIG.season.totalRounds, rodada));
      try {
        const resp = await fetch(
          `/api/jogadores/disponibilidade?rodada=${rodLimpa}&temporada=${tempAlvo}`
        );
        if (!resp.ok) return null;
        const payload = (await resp.json()) as {
          indisponiveis?: RegistroIndisponibilidade[];
        };
        const mapa: Record<number, RegistroIndisponibilidade> = {};
        for (const item of payload.indisponiveis ?? []) {
          if (item.idJogador && (item.status === 'suspenso' || item.status === 'lesionado')) {
            mapa[item.idJogador] = item;
          }
        }
        return mapa;
      } catch {
        return null;
      }
    },
    [temporadaAtiva]
  );

  // Carrega indisponíveis da rodada atual sempre que a rodada ou temporada mudar
  const rodadaAtualAtiva = estado
    ? Math.min(estado.rodadaAtual, APP_CONFIG.season.totalRounds)
    : 1;

  // Mantém a configuração de fechamento/abertura do mercado sincronizada em tempo real para todos os usuários
  const carregarMercadoConfig = useCallback(
    async (rodada: number, tempAlvo: number = temporadaAtiva) => {
      try {
        const resp = await fetch(
          `/api/mercado/config?temporada=${tempAlvo}&rodada=${rodada}`
        );
        if (!resp.ok) return;
        const payload = (await resp.json()) as { config?: MercadoConfigRodada };
        if (payload.config) {
          setMercadoConfig(payload.config);
        }
      } catch {
        // Silencioso
      }
    },
    [temporadaAtiva]
  );

  useEffect(() => {
    if (!usuarioLogado) return;
    void carregarMercadoConfig(rodadaAtualAtiva, temporadaAtiva);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void carregarMercadoConfig(rodadaAtualAtiva, temporadaAtiva);
      }
    }, 10000);
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        void carregarMercadoConfig(rodadaAtualAtiva, temporadaAtiva);
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [usuarioLogado, rodadaAtualAtiva, temporadaAtiva, carregarMercadoConfig]);

  useEffect(() => {
    setRodadaDisponibilidadeEditor(rodadaAtualAtiva);
    if (!usuarioLogado) return;
    let cancelado = false;
    void (async () => {
      const mapa = await carregarDisponibilidadeRodada(rodadaAtualAtiva);
      if (cancelado || mapa === null) return;
      setIndisponiveisRodadaAtual(mapa);
      setIndisponiveisEditor(mapa);
    })();
    return () => {
      cancelado = true;
    };
  }, [rodadaAtualAtiva, usuarioLogado, carregarDisponibilidadeRodada]);

  // Carrega indisponíveis da rodada selecionada na aba Editar -> Disponibilidade
  useEffect(() => {
    if (rodadaDisponibilidadeEditor === rodadaAtualAtiva) {
      setIndisponiveisEditor(indisponiveisRodadaAtual);
      return;
    }
    let cancelado = false;
    setCarregandoDisponibilidade(true);
    void (async () => {
      const mapa = await carregarDisponibilidadeRodada(rodadaDisponibilidadeEditor);
      if (cancelado) return;
      setCarregandoDisponibilidade(false);
      if (mapa !== null) {
        setIndisponiveisEditor(mapa);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [rodadaDisponibilidadeEditor, rodadaAtualAtiva, indisponiveisRodadaAtual, carregarDisponibilidadeRodada]);

  const carregarEdicoesApi = useCallback(
    async (tempAlvo: number = temporadaAtiva) => {
      try {
        const [resp, respTec, respTransf, respSum, respCal, respCalEd] = await Promise.all([
          fetch(`/api/jogadores/edicoes?temporada=${tempAlvo}`),
          fetch(`/api/tecnicos/edicoes?temporada=${tempAlvo}`).catch(() => null),
          fetch(`/api/mercado/transferencias?temporada=${tempAlvo}`).catch(() => null),
          fetch(`/api/sumulas?temporada=${tempAlvo}`).catch(() => null),
          fetch(`/api/calendario/jogos?temporada=${tempAlvo}`).catch(() => null),
          fetch(`/api/calendario/edicoes?temporada=${tempAlvo}`).catch(() => null),
        ]);
        if (!resp.ok) {
          setApiAdminConectada(false);
          return null;
        }
        const payload = (await resp.json()) as { edicoes?: EdicaoJogador[] };
        const mapa: Record<number, EdicaoJogador> = {};
        for (const ed of payload.edicoes ?? []) {
          if (ed.idJogador && ed.nomeExibicao && ed.posicaoExibicao) {
            mapa[ed.idJogador] = ed;
          }
        }
        const mapaTec: Record<number, EdicaoTecnico> = {};
        if (respTec && respTec.ok) {
          const payloadTec = (await respTec.json()) as { edicoes?: EdicaoTecnico[] };
          for (const edT of payloadTec.edicoes ?? []) {
            if (edT.idTecnico && edT.nomeExibicao) {
              mapaTec[edT.idTecnico] = edT;
            }
          }
        }
        if (respTransf && respTransf.ok) {
          const payloadTr = (await respTransf.json()) as {
            transferencias?: TransferenciaMercadoRegistro[];
          };
          setTransferenciasMercado(payloadTr.transferencias ?? []);
        }
        if (respSum && respSum.ok) {
          const payloadSum = (await respSum.json()) as {
            sumulas?: SumulaJogoRegistro[];
          };
          setSumulasSalvas(payloadSum.sumulas ?? []);
        }
        if (respCal && respCal.ok) {
          const payloadCal = (await respCal.json()) as {
            jogosDesmarcados?: JogoDesmarcadoCalendario[];
          };
          setJogosDesmarcados(payloadCal.jogosDesmarcados ?? []);
        }
        if (respCalEd && respCalEd.ok) {
          const payloadCalEd = (await respCalEd.json()) as {
            edicoes?: CalendarioEdicaoJogo[];
          };
          setCalendarioEdicoes(payloadCalEd.edicoes ?? []);
        }
        setEdicoesJogadores(mapa);
        setEdicoesTecnicos(mapaTec);
        setApiAdminConectada(true);
        setBootstrap((prev) => (prev ? aplicarEdicoesNoBootstrap(prev, mapa, mapaTec) : prev));
        return mapa;
      } catch {
        setApiAdminConectada(false);
        return null;
      }
    },
    [temporadaAtiva]
  );

  const carregarBootstrap = useCallback(async () => {
    const tempAtual = temporadaAtiva;
    setCarregando(true);
    setErroCarga(null);
    prontoParaAutoSalvarRef.current = false;
    // Limpa caches da temporada anterior para isolamento total entre 2026 e 2027
    setEdicoesJogadores({});
    setEdicoesTecnicos({});
    setTransferenciasMercado([]);
    setSumulasSalvas([]);
    setJogosDesmarcados([]);
    setCalendarioEdicoes([]);
    setMercadoConfig(null);
    setIndisponiveisRodadaAtual({});
    setIndisponiveisEditor({});
    try {
      const arquivoBoot =
        tempAtual === 2027 ? '/data/bootstrap-2027.json' : '/data/bootstrap.json';
      const resp = await fetch(arquivoBoot);
      if (!resp.ok) {
        throw new Error(`Falha ao carregar dados iniciais de ${tempAtual} (HTTP ${resp.status}).`);
      }
      const dataBase = (await resp.json()) as BootstrapDados;
      const sessaoAtual = carregarSessaoLocal();
      const uidAtual = sessaoAtual?.usuarioId ?? carregarUsuarioId();
      const salvoLocal = carregarEstadoLocal(dataBase, uidAtual, tempAtual);
      setUsuarioId(uidAtual);

      // Libera a interface IMEDIATAMENTE com os dados em cache/CDN sem bloquear na rede
      setBootstrap(dataBase);
      setEstado(salvoLocal);
      ultimaAssinaturaSalvaRef.current = calcularAssinaturaEscalacao(salvoLocal);
      prontoParaAutoSalvarRef.current = true;
      setCarregando(false);

      // Sincronização em segundo plano (não bloqueia a abertura do site nem o login)
      void (async () => {
        try {
          if (!sessaoAtual) {
            const respWarm = await fetch('/api/health').catch(() => null);
            if (respWarm?.ok) {
              setApiAdminConectada(true);
            }
            return;
          }

          const rodLocalAtiva = Math.min(salvoLocal.rodadaAtual, APP_CONFIG.season.totalRounds);
          const [respEd, respTec, respTransf, respSum, respCal, respCalEd, respMercCfg, progressoDb] =
            await Promise.all([
              fetch(`/api/jogadores/edicoes?temporada=${tempAtual}`).catch(() => null),
              fetch(`/api/tecnicos/edicoes?temporada=${tempAtual}`).catch(() => null),
              fetch(`/api/mercado/transferencias?temporada=${tempAtual}`).catch(() => null),
              fetch(`/api/sumulas?temporada=${tempAtual}`).catch(() => null),
              fetch(`/api/calendario/jogos?temporada=${tempAtual}`).catch(() => null),
              fetch(`/api/calendario/edicoes?temporada=${tempAtual}`).catch(() => null),
              fetch(
                `/api/mercado/config?temporada=${tempAtual}&rodada=${rodLocalAtiva}`
              ).catch(() => null),
              buscarProgressoBanco(uidAtual, tempAtual).catch(() => null),
            ]);

          let apiAtiva = false;
          let dataAtualizado = dataBase;

          if (respTransf && respTransf.ok) {
            const payloadTr = (await respTransf.json()) as {
              transferencias?: TransferenciaMercadoRegistro[];
            };
            setTransferenciasMercado(payloadTr.transferencias ?? []);
            apiAtiva = true;
          }

          if (respSum && respSum.ok) {
            const payloadSum = (await respSum.json()) as {
              sumulas?: SumulaJogoRegistro[];
            };
            setSumulasSalvas(payloadSum.sumulas ?? []);
            apiAtiva = true;
          }

          if (respCal && respCal.ok) {
            const payloadCal = (await respCal.json()) as {
              jogosDesmarcados?: JogoDesmarcadoCalendario[];
            };
            setJogosDesmarcados(payloadCal.jogosDesmarcados ?? []);
            apiAtiva = true;
          }

          if (respCalEd && respCalEd.ok) {
            const payloadCalEd = (await respCalEd.json()) as {
              edicoes?: CalendarioEdicaoJogo[];
            };
            setCalendarioEdicoes(payloadCalEd.edicoes ?? []);
            apiAtiva = true;
          }

          if (respMercCfg && respMercCfg.ok) {
            const payloadCfg = (await respMercCfg.json()) as { config?: MercadoConfigRodada };
            if (payloadCfg.config) {
              setMercadoConfig(payloadCfg.config);
            }
            apiAtiva = true;
          }

          if (respEd && respEd.ok) {
            const payload = (await respEd.json()) as { edicoes?: EdicaoJogador[] };
            const mapa: Record<number, EdicaoJogador> = {};
            for (const ed of payload.edicoes ?? []) {
              if (ed.idJogador && ed.nomeExibicao && ed.posicaoExibicao) {
                mapa[ed.idJogador] = ed;
              }
            }
            const mapaTec: Record<number, EdicaoTecnico> = {};
            if (respTec && respTec.ok) {
              const payloadTec = (await respTec.json()) as { edicoes?: EdicaoTecnico[] };
              for (const edT of payloadTec.edicoes ?? []) {
                if (edT.idTecnico && edT.nomeExibicao) {
                  mapaTec[edT.idTecnico] = edT;
                }
              }
            }
            setEdicoesJogadores(mapa);
            setEdicoesTecnicos(mapaTec);
            apiAtiva = true;
            dataAtualizado = aplicarEdicoesNoBootstrap(dataBase, mapa, mapaTec);
            setBootstrap(dataAtualizado);
          }

          if (progressoDb?.ok) {
            apiAtiva = true;
            let estadoFinal = salvoLocal;
            let precisaSubirLocal = false;

            if (progressoDb.encontrado && progressoDb.estado) {
              const validadoDb = validarImportacaoEstado(
                JSON.stringify(progressoDb.estado),
                dataAtualizado
              );
              if (validadoDb.ok) {
                const estDb = validadoDb.estado;
                const localVazio =
                  salvoLocal.rodadaAtual === 1 &&
                  salvoLocal.historicoRodadas.length === 0 &&
                  salvoLocal.escalacaoAtual.titulares.length === 0 &&
                  salvoLocal.escalacaoAtual.idTecnico === null;
                const localMaisAvancado =
                  salvoLocal.historicoRodadas.length > estDb.historicoRodadas.length ||
                  salvoLocal.rodadaAtual > estDb.rodadaAtual;

                if (localVazio || !localMaisAvancado) {
                  estadoFinal = estDb;
                } else {
                  precisaSubirLocal = true;
                }
              }
            } else {
              const temDadosLocais =
                salvoLocal.rodadaAtual > 1 ||
                salvoLocal.historicoRodadas.length > 0 ||
                salvoLocal.escalacaoAtual.titulares.length > 0 ||
                salvoLocal.escalacaoAtual.idTecnico !== null;
              if (temDadosLocais) {
                precisaSubirLocal = true;
              }
            }

            // Garante obrigatoriamente que o usuário esteja na mesma rodada da conta principal (em 2026)
            const rodRef =
              tempAtual === 2026 &&
              typeof progressoDb.rodadaReferencia === 'number' &&
              progressoDb.rodadaReferencia >= 1
                ? progressoDb.rodadaReferencia
                : 1;
            if (rodRef > estadoFinal.rodadaAtual) {
              const faltantes: number[] = [];
              for (
                let r = estadoFinal.rodadaAtual;
                r < rodRef && r <= APP_CONFIG.season.totalRounds;
                r++
              ) {
                if (!estadoFinal.rodadasReveladas[r]) {
                  faltantes.push(r);
                }
              }
              const baixadas = await Promise.all(
                faltantes.map(async (r) => {
                  const arq = `/data/rodadas/rodada-${String(r).padStart(2, '0')}.json`;
                  const rResp = await fetch(arq);
                  if (!rResp.ok) throw new Error(`Falha ao carregar Rodada ${r}`);
                  return (await rResp.json()) as DadosRodadaRevelada;
                })
              );
              const mapaDados: Record<number, DadosRodadaRevelada> = {
                ...estadoFinal.rodadasReveladas,
              };
              for (const d of baixadas) {
                mapaDados[d.rodada] = d;
              }
              const { proximoEstado, sincronizou } = sincronizarEstadoComRodadaReferencia(
                estadoFinal,
                rodRef,
                mapaDados,
                dataAtualizado
              );
              if (sincronizou) {
                estadoFinal = proximoEstado;
                precisaSubirLocal = true;
                const ultimoResumo =
                  proximoEstado.historicoRodadas[proximoEstado.historicoRodadas.length - 1];
                if (ultimoResumo && ultimoResumo.escalacao.titulares.length > 0) {
                  const chaveVisto = `resenha_fc_popup_visto_${uidAtual}`;
                  const jaVisto = Number(localStorage.getItem(chaveVisto) || '0');
                  if (jaVisto < ultimoResumo.rodada) {
                    localStorage.setItem(chaveVisto, String(ultimoResumo.rodada));
                    setPopupResumoRodada(ultimoResumo);
                  }
                }
              }
            }

            setEstado(estadoFinal);
            ultimaAssinaturaSalvaRef.current = calcularAssinaturaEscalacao(estadoFinal);
            setStatusBanco('salvo');
            if (precisaSubirLocal) {
              void persistirNoBanco(estadoFinal, dataAtualizado, uidAtual, {
                incluirTodoHistorico: true,
                temporada: tempAtual,
              });
            }
          } else {
            setStatusBanco('offline');
          }

          setApiAdminConectada(apiAtiva);
        } catch {
          setStatusBanco('offline');
        }
      })();
    } catch (err) {
      setErroCarga(
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar aos dados do campeonato.'
      );
      setCarregando(false);
    }
  }, [temporadaAtiva, calcularAssinaturaEscalacao, persistirNoBanco]);

  useEffect(() => {
    void carregarBootstrap();
  }, [carregarBootstrap]);

  // Pré-carrega os chunks principais em tempo ocioso enquanto o usuário está no login
  useEffect(() => {
    if (usuarioLogado) return;
    const precarregar = () => {
      void import('./components/HomeTab');
      void import('./components/PitchView');
      void import('./components/UserProfileModal');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(precarregar, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = globalThis.setTimeout(precarregar, 600);
    return () => globalThis.clearTimeout(t);
  }, [usuarioLogado]);

  // Salva automaticamente no localStorage separado por usuário e temporada
  useEffect(() => {
    if (estado) {
      salvarEstadoLocal(estado, usuarioId, temporadaAtiva);
    }
  }, [estado, usuarioId, temporadaAtiva]);

  // Auto-save silencioso no MotherDuck (debounced 1,2s) sempre que a escalação mudar
  useEffect(() => {
    if (!prontoParaAutoSalvarRef.current || !estado || !bootstrap) return;
    const assinatura = calcularAssinaturaEscalacao(estado);
    if (assinatura === ultimaAssinaturaSalvaRef.current) return;

    if (timerAutoSaveRef.current !== null) {
      window.clearTimeout(timerAutoSaveRef.current);
    }
    timerAutoSaveRef.current = window.setTimeout(() => {
      void persistirNoBanco(estado, bootstrap, usuarioId);
    }, 1200);

    return () => {
      if (timerAutoSaveRef.current !== null) {
        window.clearTimeout(timerAutoSaveRef.current);
        timerAutoSaveRef.current = null;
      }
    };
  }, [estado, bootstrap, usuarioId, calcularAssinaturaEscalacao, persistirNoBanco]);

  const carregarNotificacoesLigas = useCallback(async (uidAlvo: string) => {
    try {
      const resp = await fetch(
        `/api/ligas/notificacoes?usuarioId=${encodeURIComponent(uidAlvo)}`
      );
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        solicitacoes?: NotificacaoSolicitacaoLiga[];
      };
      setNotificacoesLigas(data.solicitacoes ?? []);
    } catch {
      // Silencioso
    }
  }, []);

  useEffect(() => {
    if (!usuarioLogado || !usuarioLogado.timeCriado) {
      setNotificacoesLigas([]);
      return;
    }
    const uid = usuarioLogado.usuarioId;
    void carregarNotificacoesLigas(uid);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void carregarNotificacoesLigas(uid);
      }
    }, 12000);
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        void carregarNotificacoesLigas(uid);
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [usuarioLogado, carregarNotificacoesLigas]);

  // Busca dados de uma rodada APENAS quando já revelada ou no clique de Avançar
  const buscarDadosRodada = useCallback(async (rodada: number): Promise<DadosRodadaRevelada> => {
    const arq = `/data/rodadas/rodada-${String(rodada).padStart(2, '0')}.json`;
    const resp = await fetch(arq);
    if (!resp.ok) {
      throw new Error(`Não foi possível carregar os dados da Rodada ${rodada}.`);
    }
    return (await resp.json()) as DadosRodadaRevelada;
  }, []);

  // Sincronização em tempo real: quando o admin avança a rodada, atualiza todos os usuários
  // conectados na hora e abre o pop-up com a escalação, pontuação, valorização e patrimônio
  useEffect(() => {
    if (!usuarioLogado || !usuarioLogado.timeCriado || !bootstrap || ehAdmin) return;
    let cancelado = false;

    const verificarAvancoRodada = async () => {
      if (cancelado || sincronizandoRodadaAoVivoRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const estAtual = estadoRef.current;
      if (!estAtual || estAtual.rodadaAtual > APP_CONFIG.season.totalRounds) return;

      const rodRef = await buscarRodadaReferenciaBanco(temporadaAtiva);
      if (cancelado || temporadaAtiva !== 2026 || rodRef === null || rodRef <= estAtual.rodadaAtual) return;

      sincronizandoRodadaAoVivoRef.current = true;
      try {
        const faltantes: number[] = [];
        for (
          let r = estAtual.rodadaAtual;
          r < rodRef && r <= APP_CONFIG.season.totalRounds;
          r++
        ) {
          if (!estAtual.rodadasReveladas[r]) {
            faltantes.push(r);
          }
        }
        const [baixadas, progressoDb] = await Promise.all([
          Promise.all(faltantes.map((r) => buscarDadosRodada(r))),
          buscarProgressoBanco(usuarioLogado.usuarioId).catch(() => null),
        ]);
        if (cancelado) return;

        const estMaisRecente = estadoRef.current;
        if (!estMaisRecente || rodRef <= estMaisRecente.rodadaAtual) return;

        const mapaDados: Record<number, DadosRodadaRevelada> = {
          ...estMaisRecente.rodadasReveladas,
        };
        for (const d of baixadas) {
          mapaDados[d.rodada] = d;
        }

        let estadoFinal: EstadoJogo | null = null;
        let precisaSalvar = false;

        // Se o servidor já apurou este usuário no momento em que o admin avançou, usa direto
        if (progressoDb?.ok && progressoDb.encontrado && progressoDb.estado) {
          const validado = validarImportacaoEstado(JSON.stringify(progressoDb.estado), bootstrap);
          if (validado.ok && validado.estado.rodadaAtual >= rodRef) {
            estadoFinal = {
              ...validado.estado,
              rodadasReveladas: {
                ...mapaDados,
                ...validado.estado.rodadasReveladas,
              },
            };
          }
        }

        if (!estadoFinal) {
          const { proximoEstado, sincronizou } = sincronizarEstadoComRodadaReferencia(
            estMaisRecente,
            rodRef,
            mapaDados,
            bootstrap
          );
          if (!sincronizou) return;
          estadoFinal = proximoEstado;
          precisaSalvar = true;
        }

        setEstado(estadoFinal);
        ultimaAssinaturaSalvaRef.current = calcularAssinaturaEscalacao(estadoFinal);
        setVersaoNotificacoesLigas((v) => v + 1);
        if (precisaSalvar) {
          void persistirNoBanco(estadoFinal, bootstrap, usuarioLogado.usuarioId, {
            incluirTodoHistorico: true,
          });
        }

        const ultimoResumo =
          estadoFinal.historicoRodadas[estadoFinal.historicoRodadas.length - 1];
        if (ultimoResumo) {
          try {
            localStorage.setItem(
              `resenha_fc_popup_visto_${usuarioLogado.usuarioId}`,
              String(ultimoResumo.rodada)
            );
          } catch {
            // Silencioso
          }
          setPopupResumoRodada(ultimoResumo);
          setAba('inicio');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } catch {
        // Silencioso; tenta novamente no próximo ciclo
      } finally {
        sincronizandoRodadaAoVivoRef.current = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void verificarAvancoRodada();
    }, 6000);

    const onFocusOuVisivel = () => {
      if (document.visibilityState === 'visible') {
        void verificarAvancoRodada();
      }
    };
    window.addEventListener('focus', onFocusOuVisivel);
    document.addEventListener('visibilitychange', onFocusOuVisivel);

    return () => {
      cancelado = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOuVisivel);
      document.removeEventListener('visibilitychange', onFocusOuVisivel);
    };
  }, [
    usuarioLogado,
    bootstrap,
    ehAdmin,
    buscarDadosRodada,
    calcularAssinaturaEscalacao,
    persistirNoBanco,
  ]);

  // Recarrega rodadas já concluídas caso não estejam em memória (ex.: após carregar do servidor ou importar backup)
  const rodadasFaltandoKey = useMemo(() => {
    if (!estado) return '';
    return estado.historicoRodadas
      .map((h) => h.rodada)
      .filter((r) => !estado.rodadasReveladas[r])
      .sort((a, b) => a - b)
      .join(',');
  }, [estado]);

  useEffect(() => {
    if (!rodadasFaltandoKey) return;
    const faltando = rodadasFaltandoKey
      .split(',')
      .map(Number)
      .filter((r) => Number.isFinite(r) && r > 0);
    if (faltando.length === 0) return;

    let cancelado = false;
    void (async () => {
      try {
        const resultados = await Promise.all(faltando.map((r) => buscarDadosRodada(r)));
        if (cancelado) return;
        setEstado((prev) => {
          if (!prev) return prev;
          const mapa = { ...prev.rodadasReveladas };
          for (const d of resultados) {
            mapa[d.rodada] = d;
          }
          return { ...prev, rodadasReveladas: mapa };
        });
      } catch {
        // Silencioso; usuário pode tentar novamente ao abrir o resultado
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [rodadasFaltandoKey, buscarDadosRodada]);

  // Incorpora jogadores contratados de clubes externos (de qualquer país do mundo) com precificação histórica
  const { jogadoresCatalogoEfetivo, precosImportados } = useMemo(() => {
    const { jogadoresCompletos, precosImportados: precosImp } =
      incorporarJogadoresImportadosNoCatalogo({
        jogadoresBase: bootstrap?.jogadores ?? [],
        transferencias: transferenciasMercado,
        rodadaAtual: rodadaAtualAtiva,
      });
    const comEdicoes = jogadoresCompletos.map((j) => {
      const ed = edicoesJogadores[j.id];
      if (!ed) return j;
      const posDet = ed.posicaoExibicao;
      return {
        ...j,
        nome: ed.nomeExibicao || j.nomeOriginal || j.nome,
        posicaoDetalhada: posDet,
        posicao: posicaoEfetiva(posDet),
      };
    });
    return { jogadoresCatalogoEfetivo: comEdicoes, precosImportados: precosImp };
  }, [bootstrap?.jogadores, transferenciasMercado, rodadaAtualAtiva, edicoesJogadores]);

  const precosJogadoresEfetivos = useMemo<Record<number, number>>(
    () => ({
      ...precosImportados,
      ...(estado?.precosJogadores ?? {}),
    }),
    [precosImportados, estado?.precosJogadores]
  );

  // Mapas rápidos em memória (<1ms)
  const clubesPorId = useMemo(
    () => new Map((bootstrap?.clubes ?? []).map((c) => [c.id, c])),
    [bootstrap]
  );
  const jogadoresPorId = useMemo(
    () => new Map(jogadoresCatalogoEfetivo.map((j) => [j.id, j])),
    [jogadoresCatalogoEfetivo]
  );
  const tecnicosPorId = useMemo(
    () => new Map((bootstrap?.tecnicos ?? []).map((t) => [t.id, t])),
    [bootstrap]
  );

  // Agenda com edições salvas pelo admin (data, hora, adiado, mandante, visitante)
  const agendaEditada = useMemo(
    () => aplicarEdicoesNaAgenda(bootstrap?.agenda ?? [], calendarioEdicoes),
    [bootstrap?.agenda, calendarioEdicoes]
  );

  // Jogos retirados da rodada atual e clubes removidos da rodada no Calendário
  const { clubesRemovidosSet: clubesRemovidosRodadaSet } = useMemo(
    () =>
      calcularClubesRemovidosDaRodada({
        agenda: agendaEditada,
        jogosDesmarcados,
        rodada: rodadaAtualAtiva,
      }),
    [agendaEditada, jogosDesmarcados, rodadaAtualAtiva]
  );

  // Agenda filtrada (sem os jogos desmarcados pelo admin no Calendário)
  const agendaValidaPorRodada = useMemo(() => {
    if (jogosDesmarcados.length === 0) return agendaEditada;
    const desmKeys = new Set(jogosDesmarcados.map((j) => `${j.rodada}:${j.idJogo}`));
    return agendaEditada.filter((p) => !desmKeys.has(`${p.rodada}:${p.idJogo}`));
  }, [agendaEditada, jogosDesmarcados]);

  // Clubes ativos no Mercado da rodada (exclui clubes de jogos desmarcados)
  const clubesAtivosRodada = useMemo(
    () => (bootstrap?.clubes ?? []).filter((c) => !clubesRemovidosRodadaSet.has(c.id)),
    [bootstrap, clubesRemovidosRodadaSet]
  );

  // Técnicos disponíveis no Mercado: apenas os que estavam no comando de um clube na rodada atual
  // e cujo clube tem jogo válido na rodada
  const tecnicosAtivosRodada = useMemo(() => {
    if (!bootstrap) return [];
    return bootstrap.tecnicos.filter((t) => {
      const ativoNaRod =
        !t.rodadasAtivas ||
        t.rodadasAtivas.length === 0 ||
        t.rodadasAtivas.includes(rodadaAtualAtiva);
      if (!ativoNaRod) return false;
      const cid = estado?.clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial;
      return !clubesRemovidosRodadaSet.has(cid);
    });
  }, [bootstrap, rodadaAtualAtiva, estado?.clubesAtuaisTecnicos, clubesRemovidosRodadaSet]);
  const posicaoPorJogador = useMemo(
    () => new Map(jogadoresCatalogoEfetivo.map((j) => [j.id, j.posicao])),
    [jogadoresCatalogoEfetivo]
  );

  // Aplica transferências manuais do Mercado (nacional, internacional e vendido) sem alterar histórico anterior
  const { clubesEfetivosJogadores, jogadoresVendidosSet } = useMemo(
    () =>
      aplicarTransferenciasMercado({
        clubesBaseJogadores: estado?.clubesAtuaisJogadores ?? {},
        transferencias: transferenciasMercado,
        rodadaAtual: rodadaAtualAtiva,
      }),
    [estado?.clubesAtuaisJogadores, transferenciasMercado, rodadaAtualAtiva]
  );

  // Jogadores ativos no mercado da rodada (exclui vendidos e clubes de jogos retirados no Calendário)
  const jogadoresAtivosMercado = useMemo(
    () =>
      jogadoresCatalogoEfetivo.filter((j) => {
        if (jogadoresVendidosSet.has(j.id)) return false;
        const cid = clubesEfetivosJogadores[j.id] ?? j.idClubeInicial;
        return !clubesRemovidosRodadaSet.has(cid);
      }),
    [jogadoresCatalogoEfetivo, jogadoresVendidosSet, clubesEfetivosJogadores, clubesRemovidosRodadaSet]
  );

  // Entidades com preço e clube atuais para validação
  const jogadoresMercadoMap = useMemo(() => {
    const map = new Map<number, EntidadeMercadoResumo>();
    if (!bootstrap || !estado) return map;
    for (const j of jogadoresCatalogoEfetivo) {
      map.set(j.id, {
        id: j.id,
        posicao: j.posicao,
        idClube: clubesEfetivosJogadores[j.id] ?? j.idClubeInicial,
        precoAtual: precosJogadoresEfetivos[j.id] ?? j.precoInicial,
      });
    }
    return map;
  }, [bootstrap, estado, jogadoresCatalogoEfetivo, clubesEfetivosJogadores, precosJogadoresEfetivos]);

  const tecnicosMercadoMap = useMemo(() => {
    const map = new Map<number, EntidadeMercadoResumo>();
    if (!bootstrap || !estado) return map;
    for (const t of bootstrap.tecnicos) {
      map.set(t.id, {
        id: t.id,
        idClube: estado.clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial,
        precoAtual: estado.precosTecnicos[t.id] ?? t.precoInicial,
      });
    }
    return map;
  }, [bootstrap, estado]);

  // Médias em 2026 calculadas SOMENTE com rodadas já reveladas
  const { mediasReveladasJogadores, mediasReveladasTecnicos } = useMemo(() => {
    const somaJ: Record<number, number> = {};
    const cntJ: Record<number, number> = {};
    const somaT: Record<number, number> = {};
    const cntT: Record<number, number> = {};

    if (estado) {
      for (const rod of Object.values(estado.rodadasReveladas)) {
        for (const [idStr, p] of Object.entries(rod.pontuacoesJogadores)) {
          if (!p.jogou) continue;
          const id = Number(idStr);
          somaJ[id] = (somaJ[id] ?? 0) + p.total;
          cntJ[id] = (cntJ[id] ?? 0) + 1;
        }
        for (const [idStr, p] of Object.entries(rod.pontuacoesTecnicos)) {
          const id = Number(idStr);
          somaT[id] = (somaT[id] ?? 0) + p.total;
          cntT[id] = (cntT[id] ?? 0) + 1;
        }
      }
    }

    const medJ: Record<number, number> = {};
    for (const [idStr, s] of Object.entries(somaJ)) {
      const id = Number(idStr);
      medJ[id] = round2(s / (cntJ[id] ?? 1));
    }
    const medT: Record<number, number> = {};
    for (const [idStr, s] of Object.entries(somaT)) {
      const id = Number(idStr);
      medT[id] = round2(s / (cntT[id] ?? 1));
    }
    return { mediasReveladasJogadores: medJ, mediasReveladasTecnicos: medT };
  }, [estado]);

  // Classificação atual calculada com rodadas reveladas + súmulas com placar (para 2027) e critérios CBF
  const classificacaoAtual = useMemo(() => {
    if (!bootstrap || !estado) return [];
    const partidasReveladas = Object.values(estado.rodadasReveladas).flatMap((r) => r.partidas);
    const idsJaComputados = new Set(partidasReveladas.map((p) => p.idJogo));
    const agendaMap = new Map(agendaEditada.map((a) => [a.idJogo, a]));
    const partidasExtra: Array<{
      idMandante: number;
      idVisitante: number;
      golsMandante: number;
      golsVisitante: number;
    }> = [];
    const cartoesPorClube: Record<number, { vermelhos: number; amarelos: number }> = {};

    for (const s of sumulasSalvas) {
      for (const c of s.cartoes ?? []) {
        const reg = cartoesPorClube[c.idClube] ?? { vermelhos: 0, amarelos: 0 };
        if (c.tipo === 'vermelho') reg.vermelhos += 1;
        else reg.amarelos += 1;
        cartoesPorClube[c.idClube] = reg;
      }
      if (
        !idsJaComputados.has(s.idJogo) &&
        s.golsMandante !== null &&
        s.golsMandante !== undefined &&
        s.golsVisitante !== null &&
        s.golsVisitante !== undefined
      ) {
        const ag = agendaMap.get(s.idJogo);
        if (ag) {
          partidasExtra.push({
            idMandante: ag.idMandante,
            idVisitante: ag.idVisitante,
            golsMandante: s.golsMandante,
            golsVisitante: s.golsVisitante,
          });
        }
      }
    }

    return calcularClassificacao(
      bootstrap.clubes,
      [...partidasReveladas, ...partidasExtra],
      cartoesPorClube
    );
  }, [bootstrap, estado, agendaEditada, sumulasSalvas]);

  // Próximo adversário de cada clube na rodada atual (sem spoiler e respeitando o Calendário)
  const proximosConfrontos = useMemo(() => {
    if (!bootstrap || !estado) return new Map();
    const rod = Math.min(estado.rodadaAtual, APP_CONFIG.season.totalRounds);
    return mapearProximosConfrontos(agendaValidaPorRodada, rod, clubesPorId);
  }, [bootstrap, agendaValidaPorRodada, estado?.rodadaAtual, clubesPorId]);

  // Métricas financeiras e validação
  const { custoTotal, patrimonio, validacao } = useMemo(() => {
    if (!estado) {
      return {
        custoTotal: 0,
        patrimonio: APP_CONFIG.season.initialBudget,
        validacao: { valida: false, erros: [], custoTotal: 0, contagemPorClube: {} },
      };
    }
    const custo = calcularCustoEscalacao(
      estado.escalacaoAtual,
      precosJogadoresEfetivos,
      estado.precosTecnicos
    );
    const pat = calcularPatrimonio(
      estado.caixa,
      estado.escalacaoAtual,
      precosJogadoresEfetivos,
      estado.precosTecnicos
    );
    const valBase = validarEscalacao(
      estado.escalacaoAtual,
      pat,
      jogadoresMercadoMap,
      tecnicosMercadoMap
    );
    const errosIndisp: string[] = [];
    for (const idTit of estado.escalacaoAtual.titulares) {
      if (jogadoresVendidosSet.has(idTit)) {
        const nomeJog = jogadoresPorId.get(idTit)?.nome ?? 'Jogador';
        errosIndisp.push(
          `${nomeJog} foi vendido e não participa mais do campeonato. Substitua-o antes de confirmar.`
        );
        continue;
      }
      const jogTit = jogadoresPorId.get(idTit);
      const cidTit = clubesEfetivosJogadores[idTit] ?? jogTit?.idClubeInicial;
      if (cidTit !== undefined && clubesRemovidosRodadaSet.has(cidTit)) {
        const nomeClube = clubesPorId.get(cidTit)?.nome ?? 'clube';
        errosIndisp.push(
          `${jogTit?.nome ?? 'Jogador'} (${nomeClube}) está fora porque o jogo foi retirado da Rodada ${estado.rodadaAtual}.`
        );
        continue;
      }
      const reg = indisponiveisRodadaAtual[idTit];
      if (reg) {
        const nomeJog = jogTit?.nome ?? 'Jogador';
        errosIndisp.push(
          `${nomeJog} está ${reg.status === 'suspenso' ? 'suspenso' : 'lesionado'} e indisponível para a Rodada ${estado.rodadaAtual}.`
        );
      }
    }
    for (const idRes of Object.values(estado.escalacaoAtual.reservas)) {
      if (typeof idRes !== 'number') continue;
      if (jogadoresVendidosSet.has(idRes)) {
        const nomeJog = jogadoresPorId.get(idRes)?.nome ?? 'Reserva';
        errosIndisp.push(
          `Reserva ${nomeJog} foi vendido e saiu do campeonato. Troque ou remova este reserva.`
        );
        continue;
      }
      const jogRes = jogadoresPorId.get(idRes);
      const cidRes = clubesEfetivosJogadores[idRes] ?? jogRes?.idClubeInicial;
      if (cidRes !== undefined && clubesRemovidosRodadaSet.has(cidRes)) {
        const nomeClube = clubesPorId.get(cidRes)?.nome ?? 'clube';
        errosIndisp.push(
          `Reserva ${jogRes?.nome ?? 'Jogador'} (${nomeClube}) está fora porque o jogo foi retirado da Rodada ${estado.rodadaAtual}.`
        );
        continue;
      }
      const reg = indisponiveisRodadaAtual[idRes];
      if (reg) {
        const nomeJog = jogRes?.nome ?? 'Reserva';
        errosIndisp.push(
          `Reserva ${nomeJog} está ${reg.status === 'suspenso' ? 'suspenso' : 'lesionado'} e indisponível para a Rodada ${estado.rodadaAtual}.`
        );
      }
    }
    if (estado.escalacaoAtual.idTecnico !== null) {
      const tecAtual = tecnicosPorId.get(estado.escalacaoAtual.idTecnico);
      const cidTec =
        estado.clubesAtuaisTecnicos[estado.escalacaoAtual.idTecnico] ?? tecAtual?.idClubeInicial;
      if (cidTec !== undefined && clubesRemovidosRodadaSet.has(cidTec)) {
        const nomeClube = clubesPorId.get(cidTec)?.nome ?? 'clube';
        errosIndisp.push(
          `Técnico ${tecAtual?.nome ?? ''} (${nomeClube}) está fora porque o jogo foi retirado da Rodada ${estado.rodadaAtual}.`
        );
      } else if (
        tecAtual?.rodadasAtivas &&
        tecAtual.rodadasAtivas.length > 0 &&
        !tecAtual.rodadasAtivas.includes(rodadaAtualAtiva)
      ) {
        errosIndisp.push(
          `Técnico ${tecAtual.nome} não comanda nenhum clube na Rodada ${estado.rodadaAtual}. Escolha outro treinador.`
        );
      }
    }
    const val =
      errosIndisp.length > 0
        ? { ...valBase, valida: false, erros: [...errosIndisp, ...valBase.erros] }
        : valBase;
    return { custoTotal: custo, patrimonio: pat, validacao: val };
  }, [
    estado,
    jogadoresMercadoMap,
    tecnicosMercadoMap,
    indisponiveisRodadaAtual,
    jogadoresVendidosSet,
    clubesEfetivosJogadores,
    clubesRemovidosRodadaSet,
    clubesPorId,
    jogadoresPorId,
    tecnicosPorId,
    rodadaAtualAtiva,
  ]);

  // Ações de escalação (bloqueadas automaticamente quando o mercado está fechado)
  const bloquearSeMercadoFechado = useCallback((): boolean => {
    if (!mercadoFechado) return false;
    mostrarToast('Mercado fechado! Não é possível alterar a escalação neste momento.', 'erro');
    return true;
  }, [mercadoFechado, mostrarToast]);

  const handleMudarFormacao = useCallback(
    (novaFormacao: FormacaoId) => {
      if (!estado || bloquearSeMercadoFechado()) return;
      const { novaEscalacao, reembolso } = ajustarEscalacaoAoMudarFormacao(
        estado.escalacaoAtual,
        novaFormacao,
        posicaoPorJogador,
        FORMACOES[novaFormacao].vagas,
        precosJogadoresEfetivos
      );
      setEstado({
        ...estado,
        confirmadaRodadaAtual: false,
        caixa: round2(estado.caixa + reembolso),
        escalacaoAtual: novaEscalacao,
      });
    },
    [estado, posicaoPorJogador, bloquearSeMercadoFechado]
  );

  const handleEscalarJogador = useCallback(
    (idJogador: number, comoReserva: boolean) => {
      if (!estado || !bootstrap || bloquearSeMercadoFechado()) return;
      const jog = jogadoresPorId.get(idJogador);
      if (!jog) return;

      if (jogadoresVendidosSet.has(idJogador)) {
        mostrarToast(
          `${jog.nome} foi vendido e não participa mais do campeonato.`,
          'erro'
        );
        return;
      }

      const cidJogAtual = clubesEfetivosJogadores[idJogador] ?? jog.idClubeInicial;
      if (clubesRemovidosRodadaSet.has(cidJogAtual)) {
        mostrarToast(
          `O jogo do clube de ${jog.nome} foi retirado da Rodada ${estado.rodadaAtual}.`,
          'erro'
        );
        return;
      }

      const regIndisp = indisponiveisRodadaAtual[idJogador];
      if (regIndisp) {
        mostrarToast(
          `${jog.nome} está ${regIndisp.status === 'suspenso' ? 'suspenso' : 'lesionado'} e indisponível para a Rodada ${estado.rodadaAtual}.`,
          'erro'
        );
        return;
      }

      const preco = precosJogadoresEfetivos[idJogador] ?? jog.precoInicial;
      const esc = estado.escalacaoAtual;

      if (esc.titulares.includes(idJogador)) {
        mostrarToast(`${jog.nome} já está nos titulares.`, 'erro');
        return;
      }

      if (comoReserva) {
        const menorTit = menorPrecoTitularNaPosicao(esc, jog.posicao, jogadoresMercadoMap);
        if (menorTit === null) {
          mostrarToast(`Escale ao menos um titular de ${jog.posicao} antes do reserva.`, 'erro');
          return;
        }
        if (preco > menorTit + 0.001) {
          mostrarToast(
            `Reserva de ${jog.posicao} precisa custar até ${formatCurrency(menorTit, true)}.`,
            'erro'
          );
          return;
        }
        setEstado({
          ...estado,
          confirmadaRodadaAtual: false,
          escalacaoAtual: {
            ...esc,
            reservas: { ...esc.reservas, [jog.posicao]: idJogador },
          },
        });
        mostrarToast(`${jog.nome} foi para o banco de reservas!`);
        return;
      }

      // Titular
      const vagasPos = FORMACOES[esc.formacao].vagas[jog.posicao];
      const atuaisNaPos = esc.titulares.filter(
        (id) => posicaoPorJogador.get(id) === jog.posicao
      ).length;
      if (atuaisNaPos >= vagasPos) {
        mostrarToast(`As ${vagasPos} vaga(s) de ${jog.posicao} já estão preenchidas.`, 'erro');
        return;
      }

      if (preco > estado.caixa + 0.001) {
        mostrarToast(
          `Saldo insuficiente! Faltam ${formatCurrency(round2(preco - estado.caixa), true)}.`,
          'erro'
        );
        return;
      }

      // Verifica limite de 5 do mesmo clube (titulares + técnico) usando clubes efetivos
      const idClube = clubesEfetivosJogadores[idJogador] ?? jog.idClubeInicial;
      let qtdClube = esc.titulares.filter(
        (id) => (clubesEfetivosJogadores[id] ?? jogadoresPorId.get(id)?.idClubeInicial) === idClube
      ).length;
      if (
        esc.idTecnico !== null &&
        (estado.clubesAtuaisTecnicos[esc.idTecnico] ??
          tecnicosPorId.get(esc.idTecnico)?.idClubeInicial) === idClube
      ) {
        qtdClube += 1;
      }
      if (qtdClube >= APP_CONFIG.season.maxPerClub) {
        const nomeClube = clubesPorId.get(idClube)?.nome ?? 'este clube';
        mostrarToast(
          `Limite de ${APP_CONFIG.season.maxPerClub} nomes de ${nomeClube} atingido.`,
          'erro'
        );
        return;
      }

      // Se estava como reserva, remove do banco
      const novasReservas = { ...esc.reservas };
      if (novasReservas[jog.posicao] === idJogador) {
        delete novasReservas[jog.posicao];
      }

      // Se o novo titular ficou mais barato que o reserva atual da posição, remove o reserva incompatível
      const novosTitulares = [...esc.titulares, idJogador];
      const idResAtual = novasReservas[jog.posicao];
      if (idResAtual !== undefined) {
        const menorNovo = Math.min(
          ...novosTitulares
            .filter((id) => posicaoPorJogador.get(id) === jog.posicao)
            .map((id) => precosJogadoresEfetivos[id] ?? 0)
        );
        if ((precosJogadoresEfetivos[idResAtual] ?? 0) > menorNovo + 0.001) {
          delete novasReservas[jog.posicao];
        }
      }

      setEstado({
        ...estado,
        confirmadaRodadaAtual: false,
        caixa: round2(estado.caixa - preco),
        escalacaoAtual: {
          ...esc,
          titulares: novosTitulares,
          reservas: novasReservas,
        },
      });
      mostrarToast(`${jog.nome} escalado!`);
    },
    [
      estado,
      bootstrap,
      jogadoresPorId,
      tecnicosPorId,
      clubesPorId,
      jogadoresMercadoMap,
      posicaoPorJogador,
      mostrarToast,
      indisponiveisRodadaAtual,
      clubesEfetivosJogadores,
      clubesRemovidosRodadaSet,
      jogadoresVendidosSet,
    ]
  );

  const handleRemoverJogador = useCallback(
    (idJogador: number) => {
      if (!estado || bloquearSeMercadoFechado()) return;
      const esc = estado.escalacaoAtual;
      const jog = jogadoresPorId.get(idJogador);
      if (!jog) return;

      if (esc.titulares.includes(idJogador)) {
        const preco = precosJogadoresEfetivos[idJogador] ?? jog.precoInicial;
        const novosTitulares = esc.titulares.filter((id) => id !== idJogador);
        const novasReservas = { ...esc.reservas };
        // Revalida teto do reserva
        const idRes = novasReservas[jog.posicao];
        if (idRes !== undefined) {
          const precosRest = novosTitulares
            .filter((id) => posicaoPorJogador.get(id) === jog.posicao)
            .map((id) => precosJogadoresEfetivos[id] ?? 0);
          if (
            precosRest.length === 0 ||
            (precosJogadoresEfetivos[idRes] ?? 0) > Math.min(...precosRest) + 0.001
          ) {
            delete novasReservas[jog.posicao];
          }
        }
        setEstado({
          ...estado,
          confirmadaRodadaAtual: false,
          caixa: round2(estado.caixa + preco),
          escalacaoAtual: {
            ...esc,
            titulares: novosTitulares,
            reservas: novasReservas,
          },
        });
        return;
      }

      // Remove se for reserva
      if (esc.reservas[jog.posicao] === idJogador) {
        const novasReservas = { ...esc.reservas };
        delete novasReservas[jog.posicao];
        setEstado({
          ...estado,
          confirmadaRodadaAtual: false,
          escalacaoAtual: { ...esc, reservas: novasReservas },
        });
      }
    },
    [estado, jogadoresPorId, posicaoPorJogador]
  );

  const handleRemoverReserva = useCallback(
    (pos: Posicao) => {
      if (!estado || bloquearSeMercadoFechado()) return;
      const novasReservas = { ...estado.escalacaoAtual.reservas };
      delete novasReservas[pos];
      setEstado({
        ...estado,
        confirmadaRodadaAtual: false,
        escalacaoAtual: { ...estado.escalacaoAtual, reservas: novasReservas },
      });
    },
    [estado]
  );

  const handleEscalarTecnico = useCallback(
    (idTecnico: number) => {
      if (!estado || bloquearSeMercadoFechado()) return;
      const tec = tecnicosPorId.get(idTecnico);
      if (!tec) return;
      if (
        tec.rodadasAtivas &&
        tec.rodadasAtivas.length > 0 &&
        !tec.rodadasAtivas.includes(rodadaAtualAtiva)
      ) {
        mostrarToast(
          `${tec.nome} não estava no comando de nenhum clube na Rodada ${estado.rodadaAtual}.`,
          'erro'
        );
        return;
      }
      const esc = estado.escalacaoAtual;
      const reembolsoAnt =
        esc.idTecnico !== null ? (estado.precosTecnicos[esc.idTecnico] ?? 0) : 0;
      const caixaDisp = round2(estado.caixa + reembolsoAnt);
      const precoNovo = estado.precosTecnicos[idTecnico] ?? tec.precoInicial;

      if (precoNovo > caixaDisp + 0.001) {
        mostrarToast(
          `Saldo insuficiente para contratar ${tec.nome} (${formatCurrency(precoNovo, true)}).`,
          'erro'
        );
        return;
      }

      const idClube = estado.clubesAtuaisTecnicos[idTecnico] ?? tec.idClubeInicial;
      if (clubesRemovidosRodadaSet.has(idClube)) {
        mostrarToast(
          `O jogo do clube de ${tec.nome} foi retirado da Rodada ${estado.rodadaAtual}.`,
          'erro'
        );
        return;
      }
      const qtdClube = esc.titulares.filter(
        (id) => (clubesEfetivosJogadores[id] ?? jogadoresPorId.get(id)?.idClubeInicial) === idClube
      ).length;
      if (qtdClube >= APP_CONFIG.season.maxPerClub) {
        mostrarToast(
          `Limite de ${APP_CONFIG.season.maxPerClub} nomes do mesmo clube excedido com esse técnico.`,
          'erro'
        );
        return;
      }

      setEstado({
        ...estado,
        confirmadaRodadaAtual: false,
        caixa: round2(caixaDisp - precoNovo),
        escalacaoAtual: { ...esc, idTecnico },
      });
      mostrarToast(`Técnico ${tec.nome} contratado!`);
    },
    [
      estado,
      tecnicosPorId,
      jogadoresPorId,
      clubesEfetivosJogadores,
      clubesRemovidosRodadaSet,
      rodadaAtualAtiva,
      mostrarToast,
    ]
  );

  const handleRemoverTecnico = useCallback(() => {
    if (!estado || estado.escalacaoAtual.idTecnico === null || bloquearSeMercadoFechado()) {
      return;
    }
    const preco = estado.precosTecnicos[estado.escalacaoAtual.idTecnico] ?? 0;
    setEstado({
      ...estado,
      confirmadaRodadaAtual: false,
      caixa: round2(estado.caixa + preco),
      escalacaoAtual: { ...estado.escalacaoAtual, idTecnico: null },
    });
  }, [estado]);

  const handleLimparTime = useCallback(() => {
    if (!estado || bloquearSeMercadoFechado()) return;
    setEstado({
      ...estado,
      confirmadaRodadaAtual: false,
      caixa: patrimonio,
      escalacaoAtual: {
        formacao: estado.escalacaoAtual.formacao,
        titulares: [],
        reservas: {},
        idTecnico: null,
      },
    });
    mostrarToast('Escalação limpa. Saldo devolvido ao caixa.');
  }, [estado, patrimonio, mostrarToast]);

  // Auto-escalação rápida: preserva quem o usuário já escalou e completa apenas as vagas vazias
  const handleAutoEscalar = useCallback(() => {
    if (!estado || !bootstrap || bloquearSeMercadoFechado()) return;
    const escAtual = estado.escalacaoAtual;
    const formacao = escAtual.formacao;
    const vagas = FORMACOES[formacao].vagas;

    const titulares: number[] = [...escAtual.titulares];
    const contagemClube: Record<number, number> = {};
    const contagemPos: Record<Posicao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };

    for (const idTit of titulares) {
      const jog = jogadoresPorId.get(idTit);
      if (!jog) continue;
      contagemPos[jog.posicao] += 1;
      const cid = estado.clubesAtuaisJogadores[idTit] ?? jog.idClubeInicial;
      contagemClube[cid] = (contagemClube[cid] ?? 0) + 1;
    }

    let idTecnicoFinal: number | null = escAtual.idTecnico;
    if (idTecnicoFinal !== null) {
      const tecMantido = tecnicosPorId.get(idTecnicoFinal);
      if (tecMantido) {
        const cidTec = estado.clubesAtuaisTecnicos[idTecnicoFinal] ?? tecMantido.idClubeInicial;
        contagemClube[cidTec] = (contagemClube[cidTec] ?? 0) + 1;
      }
    }

    const tinhaAlgumEscalado =
      titulares.length > 0 ||
      idTecnicoFinal !== null ||
      Object.keys(escAtual.reservas).length > 0;

    let saldoRestante = estado.caixa;
    const faltamTitulares = POSICOES_ORDEM.reduce(
      (acc, pos) => acc + Math.max(0, vagas[pos] - contagemPos[pos]),
      0
    );
    let slotsFaltando = faltamTitulares + (idTecnicoFinal === null ? 1 : 0);

    for (const pos of POSICOES_ORDEM) {
      const faltamNaPos = Math.max(0, vagas[pos] - contagemPos[pos]);
      if (faltamNaPos === 0) continue;

      const candidatos = jogadoresCatalogoEfetivo
        .filter((j) => {
          if (j.posicao !== pos || indisponiveisRodadaAtual[j.id] || jogadoresVendidosSet.has(j.id)) {
            return false;
          }
          const cid = clubesEfetivosJogadores[j.id] ?? j.idClubeInicial;
          return !clubesRemovidosRodadaSet.has(cid);
        })
        .map((j) => ({
          id: j.id,
          idClube: clubesEfetivosJogadores[j.id] ?? j.idClubeInicial,
          preco: precosJogadoresEfetivos[j.id] ?? j.precoInicial,
        }))
        .sort((a, b) => b.preco - a.preco);

      for (let i = 0; i < faltamNaPos; i++) {
        const reservaMinOutros = Math.max(0, slotsFaltando - 1) * 3.0;
        const divisor = Math.max(1, slotsFaltando);
        const tetoIdeal = Math.max(
          3.0,
          Math.min(saldoRestante - reservaMinOutros, (saldoRestante / divisor) * 1.35)
        );
        const escolhido =
          candidatos.find(
            (c) =>
              !titulares.includes(c.id) &&
              (contagemClube[c.idClube] ?? 0) < APP_CONFIG.season.maxPerClub &&
              c.preco <= tetoIdeal + 0.001
          ) ??
          [...candidatos]
            .reverse()
            .find(
              (c) =>
                !titulares.includes(c.id) &&
                (contagemClube[c.idClube] ?? 0) < APP_CONFIG.season.maxPerClub &&
                c.preco <= saldoRestante + 0.001
            );

        if (escolhido) {
          titulares.push(escolhido.id);
          contagemClube[escolhido.idClube] = (contagemClube[escolhido.idClube] ?? 0) + 1;
          saldoRestante = round2(saldoRestante - escolhido.preco);
          slotsFaltando = Math.max(0, slotsFaltando - 1);
        }
      }
    }

    // Se ainda não tem técnico, escolhe entre os técnicos ativos nesta rodada
    if (idTecnicoFinal === null) {
      const tecsOrdenados = tecnicosAtivosRodada
        .map((t) => ({
          id: t.id,
          idClube: estado.clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial,
          preco: estado.precosTecnicos[t.id] ?? t.precoInicial,
        }))
        .sort((a, b) => b.preco - a.preco);

      const tecEscolhido =
        tecsOrdenados.find(
          (t) =>
            (contagemClube[t.idClube] ?? 0) < APP_CONFIG.season.maxPerClub &&
            t.preco <= saldoRestante + 0.001
        ) ?? null;

      if (tecEscolhido) {
        idTecnicoFinal = tecEscolhido.id;
        saldoRestante = round2(saldoRestante - tecEscolhido.preco);
      }
    }

    // Mantém reservas já escalados (se ainda válidos) e completa os faltantes
    const reservas: Partial<Record<Posicao, number>> = { ...escAtual.reservas };
    for (const pos of POSICOES_ORDEM) {
      const precosPos = titulares
        .filter((id) => posicaoPorJogador.get(id) === pos)
        .map((id) => precosJogadoresEfetivos[id] ?? 0);
      if (precosPos.length === 0) continue;
      const menorTit = Math.min(...precosPos);

      const resAtual = reservas[pos];
      const cidResAtual =
        resAtual !== undefined
          ? (clubesEfetivosJogadores[resAtual] ?? jogadoresPorId.get(resAtual)?.idClubeInicial)
          : undefined;
      if (
        resAtual !== undefined &&
        !titulares.includes(resAtual) &&
        !indisponiveisRodadaAtual[resAtual] &&
        !jogadoresVendidosSet.has(resAtual) &&
        !(cidResAtual !== undefined && clubesRemovidosRodadaSet.has(cidResAtual)) &&
        (precosJogadoresEfetivos[resAtual] ?? 0) <= menorTit + 0.001
      ) {
        continue;
      }

      const melhorRes = jogadoresCatalogoEfetivo
        .filter((j) => {
          if (
            j.posicao !== pos ||
            titulares.includes(j.id) ||
            indisponiveisRodadaAtual[j.id] ||
            jogadoresVendidosSet.has(j.id) ||
            (precosJogadoresEfetivos[j.id] ?? j.precoInicial) > menorTit + 0.001
          ) {
            return false;
          }
          const cid = clubesEfetivosJogadores[j.id] ?? j.idClubeInicial;
          return !clubesRemovidosRodadaSet.has(cid);
        })
        .sort(
          (a, b) =>
            (precosJogadoresEfetivos[b.id] ?? b.precoInicial) -
            (precosJogadoresEfetivos[a.id] ?? a.precoInicial)
        )[0];
      if (melhorRes) {
        reservas[pos] = melhorRes.id;
      } else {
        delete reservas[pos];
      }
    }

    const adicionouAlgo =
      titulares.length > escAtual.titulares.length ||
      idTecnicoFinal !== escAtual.idTecnico ||
      JSON.stringify(reservas) !== JSON.stringify(escAtual.reservas);

    if (!adicionouAlgo) {
      mostrarToast(
        titulares.length === 11 && idTecnicoFinal !== null
          ? 'Seu time já está completo!'
          : 'Não há saldo disponível para preencher as vagas restantes. Ajuste sua escalação.',
        titulares.length === 11 && idTecnicoFinal !== null ? 'ok' : 'erro'
      );
      return;
    }

    setEstado({
      ...estado,
      confirmadaRodadaAtual: false,
      caixa: saldoRestante,
      escalacaoAtual: {
        formacao,
        titulares,
        reservas,
        idTecnico: idTecnicoFinal,
      },
    });
    mostrarToast(
      tinhaAlgumEscalado
        ? 'Vagas restantes completadas mantendo quem você já escalou!'
        : 'Sugestão montada dentro do seu orçamento! Ajuste como quiser.'
    );
  }, [
    estado,
    bootstrap,
    jogadoresPorId,
    tecnicosPorId,
    tecnicosAtivosRodada,
    posicaoPorJogador,
    indisponiveisRodadaAtual,
    clubesEfetivosJogadores,
    clubesRemovidosRodadaSet,
    jogadoresVendidosSet,
    mostrarToast,
  ]);

  const handleConfirmarEscalacao = useCallback(() => {
    if (!estado || !bootstrap || !validacao.valida || bloquearSeMercadoFechado()) return;
    const proximo: EstadoJogo = { ...estado, confirmadaRodadaAtual: true };
    setEstado(proximo);
    mostrarToast(`Escalação da Rodada ${estado.rodadaAtual} confirmada!`);
    void persistirNoBanco(proximo, bootstrap, usuarioId);
  }, [estado, bootstrap, validacao.valida, usuarioId, persistirNoBanco, mostrarToast]);

  const handleAvancarRodada = useCallback(async () => {
    if (!estado || !bootstrap || !estado.confirmadaRodadaAtual) return;
    if (!ehAdmin) {
      mostrarToast('A rodada avança automaticamente conforme o calendário oficial do campeonato.', 'erro');
      return;
    }
    setCarregandoAvanco(true);
    try {
      const dadosRod = await buscarDadosRodada(estado.rodadaAtual);
      const { proximoEstado, resumoRodada } = processarRodadaRevelada(
        estado,
        dadosRod,
        bootstrap
      );
      setEstado(proximoEstado);
      setRodadaResultadoAberta(resumoRodada.rodada);
      setAba('inicio');
      setPopupResumoRodada(resumoRodada);
      try {
        localStorage.setItem(`resenha_fc_popup_visto_${usuarioId}`, String(resumoRodada.rodada));
      } catch {
        // Silencioso
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Persiste imediatamente a rodada concluída + escalação da nova rodada do admin
      // e apura automaticamente a pontuação de TODOS os demais usuários no servidor
      void (async () => {
        await persistirNoBanco(proximoEstado, bootstrap, usuarioId, {
          rodadasEspecificas: [resumoRodada.rodada],
        });
        try {
          const pontJCompacto: Record<string, { total: number; jogou: boolean }> = {};
          for (const [idStr, p] of Object.entries(dadosRod.pontuacoesJogadores)) {
            pontJCompacto[idStr] = { total: p.total, jogou: p.jogou };
          }
          const pontTCompacto: Record<string, { total: number }> = {};
          for (const [idStr, p] of Object.entries(dadosRod.pontuacoesTecnicos)) {
            pontTCompacto[idStr] = { total: p.total };
          }
          const respApur = await fetch('/api/admin/apurar-rodada', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-User-Email': usuarioLogado?.email ?? '',
            },
            body: JSON.stringify({
              rodada: resumoRodada.rodada,
              temporada: APP_CONFIG.season.year,
              calibracaoK: bootstrap.calibracao.kValorizacao,
              dadosRodada: {
                rodada: dadosRod.rodada,
                pontuacoesJogadores: pontJCompacto,
                pontuacoesTecnicos: pontTCompacto,
                transferenciasReveladas: dadosRod.transferenciasReveladas,
                tecnicosClubeRevelados: dadosRod.tecnicosClubeRevelados,
              },
              catalogoJogadores: bootstrap.jogadores.map((j) => ({
                id: j.id,
                nome: j.nome,
                posicao: j.posicao,
                posicaoDetalhada: j.posicaoDetalhada ?? j.posicao,
                precoInicial: j.precoInicial,
                idClubeInicial: j.idClubeInicial,
              })),
              catalogoTecnicos: bootstrap.tecnicos.map((t) => ({
                id: t.id,
                nome: t.nome,
                precoInicial: t.precoInicial,
                idClubeInicial: t.idClubeInicial,
                rodadasAtivas: t.rodadasAtivas ?? [],
              })),
            }),
          });
          if (respApur.ok) {
            setVersaoNotificacoesLigas((v) => v + 1);
          }
        } catch {
          // Fallback: demais usuários também sincronizam ao abrir o portal
        }
      })();

      // Registra/consulta placar anônimo da comunidade na tabela dedicada do MotherDuck (se API ativa)
      void (async () => {
        try {
          let sessaoId = localStorage.getItem('resenha_fc_session_id');
          if (!sessaoId) {
            sessaoId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            localStorage.setItem('resenha_fc_session_id', sessaoId);
          }
          const respCom = await fetch(`/api/rodadas/${resumoRodada.rodada}/pontuacao`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              idRegistro: `${sessaoId}_r${resumoRodada.rodada}`,
              pontos: resumoRodada.pontosTotal,
              patrimonio: resumoRodada.patrimonioDepois,
            }),
          });
          if (respCom.ok) {
            const payload = (await respCom.json()) as { pontuacoes?: number[] };
            if (Array.isArray(payload.pontuacoes)) {
              setUsuariosReaisPorRodada((prev) => ({
                ...prev,
                [resumoRodada.rodada]: payload.pontuacoes!,
              }));
            }
          }
        } catch {
          // Opcional — benchmark real da rodada já funciona 100% offline
        }
      })();
    } catch (err) {
      mostrarToast(
        err instanceof Error ? err.message : 'Erro ao carregar o resultado da rodada.',
        'erro'
      );
    } finally {
      setCarregandoAvanco(false);
    }
  }, [
    estado,
    bootstrap,
    ehAdmin,
    usuarioLogado?.email,
    buscarDadosRodada,
    usuarioId,
    persistirNoBanco,
    mostrarToast,
  ]);

  const handleAbrirMercadoPosicao = useCallback(
    (pos: Posicao | 'LAT' | 'TEC', isReserva = false, teto?: number) => {
      setFiltroPosicao(pos);
      setModoReserva(isReserva);
      setTetoPrecoReserva(teto);
      // Em telas pequenas, troca para a aba Mercado; no desktop/TV o Mercado já fica ao lado
      if (window.innerWidth < 1024) {
        setAba('mercado');
      }
    },
    []
  );

  // Ao abrir a aba Editar estando offline, tenta reconectar automaticamente à API local
  useEffect(() => {
    if (aba === 'editar' && !apiAdminConectada) {
      void carregarEdicoesApi();
    }
  }, [aba, apiAdminConectada, carregarEdicoesApi]);
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setAba((atual) => (atual === 'mercado' ? 'escalacao' : atual));
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleReiniciar = useCallback(() => {
    if (!bootstrap) return;
    const novo = criarEstadoInicial(bootstrap);
    setEstado(novo);
    setRodadaResultadoAberta(null);
    setAba('escalacao');
    mostrarToast('Temporada reiniciada na Rodada 1!');
    void (async () => {
      try {
        await apagarProgressoBanco(usuarioId, temporadaAtiva);
        await persistirNoBanco(novo, bootstrap, usuarioId, { temporada: temporadaAtiva });
      } catch {
        setStatusBanco('offline');
      }
    })();
  }, [bootstrap, usuarioId, temporadaAtiva, persistirNoBanco, mostrarToast]);

  const handleSalvarAgoraBanco = useCallback(async () => {
    if (!estado || !bootstrap) return;
    const ok = await persistirNoBanco(estado, bootstrap, usuarioId, {
      incluirTodoHistorico: true,
      notificarErro: true,
    });
    if (ok) {
      mostrarToast('Progresso salvo com sucesso!');
    }
  }, [estado, bootstrap, usuarioId, persistirNoBanco, mostrarToast]);

  const handleCarregarDoBanco = useCallback(
    async (novoUsuarioId?: string) => {
      if (!bootstrap) return;
      const uidAlvo = novoUsuarioId ? salvarUsuarioId(novoUsuarioId) : usuarioId;
      if (novoUsuarioId) {
        setUsuarioId(uidAlvo);
      }
      setStatusBanco('conectando');
      try {
        const progressoDb = await buscarProgressoBanco(uidAlvo, temporadaAtiva);
        if (!progressoDb?.ok) {
          setApiAdminConectada(false);
          setStatusBanco('offline');
          return;
        }
        setApiAdminConectada(true);

        let estadoBase: EstadoJogo | null = null;
        if (progressoDb.encontrado && progressoDb.estado) {
          const validado = validarImportacaoEstado(JSON.stringify(progressoDb.estado), bootstrap);
          if (validado.ok) {
            estadoBase = validado.estado;
          }
        }
        if (!estadoBase) {
          estadoBase = criarEstadoInicial(bootstrap);
        }

        // Sincroniza obrigatoriamente até a rodada atual da conta principal (em 2026)
        const rodRef =
          temporadaAtiva === 2026 &&
          typeof progressoDb.rodadaReferencia === 'number' &&
          progressoDb.rodadaReferencia >= 1
            ? progressoDb.rodadaReferencia
            : 1;
        let sincronizouRef = false;
        if (rodRef > estadoBase.rodadaAtual) {
          const faltantes: number[] = [];
          for (
            let r = estadoBase.rodadaAtual;
            r < rodRef && r <= APP_CONFIG.season.totalRounds;
            r++
          ) {
            if (!estadoBase.rodadasReveladas[r]) {
              faltantes.push(r);
            }
          }
          const baixadas = await Promise.all(faltantes.map((r) => buscarDadosRodada(r)));
          const mapaDados: Record<number, DadosRodadaRevelada> = {
            ...estadoBase.rodadasReveladas,
          };
          for (const d of baixadas) {
            mapaDados[d.rodada] = d;
          }
          const resSync = sincronizarEstadoComRodadaReferencia(
            estadoBase,
            rodRef,
            mapaDados,
            bootstrap
          );
          if (resSync.sincronizou) {
            estadoBase = resSync.proximoEstado;
            sincronizouRef = true;
            const ultimoResumo =
              resSync.proximoEstado.historicoRodadas[
                resSync.proximoEstado.historicoRodadas.length - 1
              ];
            if (ultimoResumo && ultimoResumo.escalacao.titulares.length > 0) {
              try {
                const chaveVisto = `resenha_fc_popup_visto_${uidAlvo}`;
                const jaVisto = Number(localStorage.getItem(chaveVisto) || '0');
                if (jaVisto < ultimoResumo.rodada) {
                  localStorage.setItem(chaveVisto, String(ultimoResumo.rodada));
                  setPopupResumoRodada(ultimoResumo);
                }
              } catch {
                setPopupResumoRodada(ultimoResumo);
              }
            }
          }
        }

        setEstado(estadoBase);
        ultimaAssinaturaSalvaRef.current = calcularAssinaturaEscalacao(estadoBase);
        setStatusBanco('salvo');

        if (sincronizouRef || (!progressoDb.encontrado && novoUsuarioId)) {
          void persistirNoBanco(estadoBase, bootstrap, uidAlvo, {
            incluirTodoHistorico: true,
          });
        }
      } catch {
        setApiAdminConectada(false);
        setStatusBanco('offline');
      }
    },
    [bootstrap, usuarioId, buscarDadosRodada, calcularAssinaturaEscalacao, persistirNoBanco]
  );

  const pendenteSincronizarUidRef = useRef<string | null>(null);

  const handleAutenticado = useCallback(
    (usuario: UsuarioAutenticado, manterConectado: boolean) => {
      salvarSessaoLocal(usuario, manterConectado);
      setUsuarioLogado(usuario);
      const uid = salvarUsuarioId(usuario.usuarioId);
      setUsuarioId(uid);
      setAba('inicio');
      const primeiroNome = usuario.nome.trim().split(/\s+/)[0] || usuario.nome;
      mostrarToast(`Bem-vindo à resenha, ${primeiroNome}!`);
      if (bootstrap) {
        void handleCarregarDoBanco(uid);
        void carregarEdicoesApi();
      } else {
        pendenteSincronizarUidRef.current = uid;
      }
    },
    [bootstrap, handleCarregarDoBanco, carregarEdicoesApi, mostrarToast]
  );

  // Caso o usuário conclua o login antes do bootstrap terminar, sincroniza assim que carregar
  useEffect(() => {
    if (!bootstrap || !pendenteSincronizarUidRef.current) return;
    const uid = pendenteSincronizarUidRef.current;
    pendenteSincronizarUidRef.current = null;
    void handleCarregarDoBanco(uid);
    void carregarEdicoesApi();
  }, [bootstrap, handleCarregarDoBanco, carregarEdicoesApi]);

  const handleLogout = useCallback(() => {
    setModalPerfilAba(null);
    encerrarSessaoLocal();
    setUsuarioLogado(null);
    setAba('inicio');
  }, []);

  const handleSalvarEdicaoJogador = useCallback(
    async (
      idJogador: number,
      nomeExibicao: string,
      posicaoExibicao: PosicaoDetalhada
    ): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(`/api/jogadores/${idJogador}?temporada=${temporadaAtiva}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({ nomeExibicao, posicaoExibicao }),
        });
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { detail?: string };
          const msg = err.detail ?? 'Não foi possível salvar a alteração.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const data = (await resp.json()) as { edicao: EdicaoJogador };
        const proximoMapa = { ...edicoesJogadores, [idJogador]: data.edicao };
        setEdicoesJogadores(proximoMapa);
        setApiAdminConectada(true);
        setBootstrap((prev) => (prev ? aplicarEdicoesNoBootstrap(prev, proximoMapa) : prev));
        mostrarToast(`${nomeExibicao} (${posicaoExibicao}) salvo em ${temporadaAtiva}!`);
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível salvar no momento. Tente novamente.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [edicoesJogadores, ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleRestaurarEdicaoJogador = useCallback(
    async (idJogador: number): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(`/api/jogadores/${idJogador}?temporada=${temporadaAtiva}`, {
          method: 'DELETE',
          headers: {
            'X-User-Email': usuarioLogado?.email ?? '',
          },
        });
        if (!resp.ok) {
          const msg = 'Não foi possível restaurar o jogador.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const proximoMapa = { ...edicoesJogadores };
        delete proximoMapa[idJogador];
        setEdicoesJogadores(proximoMapa);
        setBootstrap((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            jogadores: prev.jogadores.map((j) => {
              if (j.id !== idJogador) return j;
              const nomeOrig = j.nomeOriginal ?? j.nome;
              const posOrig = j.posicaoOriginal ?? j.posicao;
              return {
                ...j,
                nome: nomeOrig,
                posicao: posOrig,
                posicaoDetalhada: posOrig,
              };
            }),
          };
        });
        mostrarToast('Nome e posição originais restaurados!');
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível concluir a ação no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [edicoesJogadores, ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleSalvarPosicaoEmMassa = useCallback(
    async (
      itens: Array<{ idJogador: number; nomeExibicao: string }>,
      posicaoExibicao: PosicaoDetalhada
    ): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      if (itens.length === 0) return { ok: false, erro: 'Selecione ao menos um jogador.' };
      try {
        const resp = await fetch(`/api/jogadores/lote/posicao?temporada=${temporadaAtiva}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({ itens, posicaoExibicao }),
        });
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { detail?: string };
          const msg = err.detail ?? 'Não foi possível atualizar os jogadores.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const data = (await resp.json()) as { edicoes?: EdicaoJogador[]; atualizados?: number };
        const proximoMapa = { ...edicoesJogadores };
        for (const ed of data.edicoes ?? []) {
          if (ed.idJogador) {
            proximoMapa[ed.idJogador] = ed;
          }
        }
        setEdicoesJogadores(proximoMapa);
        setApiAdminConectada(true);
        setBootstrap((prev) => (prev ? aplicarEdicoesNoBootstrap(prev, proximoMapa) : prev));
        const qtd = data.atualizados ?? itens.length;
        mostrarToast(
          `${qtd} ${qtd === 1 ? 'jogador atualizado' : 'jogadores atualizados'} para ${posicaoExibicao} (${temporadaAtiva})!`
        );
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível concluir a atualização no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [edicoesJogadores, ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleAtualizarDisponibilidade = useCallback(
    async (
      rodada: number,
      idsJogadores: number[],
      status: StatusDisponibilidade
    ): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      if (idsJogadores.length === 0) return { ok: false, erro: 'Nenhum jogador selecionado.' };
      try {
        const resp = await fetch('/api/jogadores/disponibilidade', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({
            temporada: temporadaAtiva,
            rodada,
            idsJogadores,
            status,
          }),
        });
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { detail?: string };
          const msg = err.detail ?? 'Não foi possível atualizar a disponibilidade.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const data = (await resp.json()) as {
          indisponiveis?: RegistroIndisponibilidade[];
          atualizados?: number;
        };
        const mapa: Record<number, RegistroIndisponibilidade> = {};
        for (const item of data.indisponiveis ?? []) {
          if (item.idJogador && (item.status === 'suspenso' || item.status === 'lesionado')) {
            mapa[item.idJogador] = item;
          }
        }
        setApiAdminConectada(true);
        if (rodada === rodadaDisponibilidadeEditor) {
          setIndisponiveisEditor(mapa);
        }
        if (rodada === rodadaAtualAtiva) {
          setIndisponiveisRodadaAtual(mapa);
        } else {
          // Lesão (ou liberação de lesão) vale para todas as rodadas, então recarrega a rodada atual também
          const mapaAtual = await carregarDisponibilidadeRodada(rodadaAtualAtiva);
          if (mapaAtual) {
            setIndisponiveisRodadaAtual(mapaAtual);
          }
        }
        const qtd = data.atualizados ?? idsJogadores.length;
        const msg =
          status === 'suspenso'
            ? `${qtd} ${qtd === 1 ? 'jogador marcado como suspenso' : 'jogadores marcados como suspensos'} apenas para a Rodada ${rodada}!`
            : status === 'lesionado'
              ? `${qtd} ${qtd === 1 ? 'jogador marcado como lesionado' : 'jogadores marcados como lesionados'} (permanece até ser liberado)!`
              : `${qtd} ${qtd === 1 ? 'jogador liberado' : 'jogadores liberados'} como disponível!`;
        mostrarToast(msg);
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível salvar a disponibilidade no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [
      ehAdmin,
      usuarioLogado?.email,
      rodadaDisponibilidadeEditor,
      rodadaAtualAtiva,
      carregarDisponibilidadeRodada,
      mostrarToast,
    ]
  );

  const handleSalvarEdicaoTecnico = useCallback(
    async (
      idTecnico: number,
      nomeExibicao: string
    ): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(`/api/tecnicos/${idTecnico}?temporada=${temporadaAtiva}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({ nomeExibicao }),
        });
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { detail?: string };
          const msg = err.detail ?? 'Não foi possível salvar a alteração.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const data = (await resp.json()) as { edicao: EdicaoTecnico };
        const proximoMapaTec = { ...edicoesTecnicos, [idTecnico]: data.edicao };
        setEdicoesTecnicos(proximoMapaTec);
        setApiAdminConectada(true);
        setBootstrap((prev) =>
          prev ? aplicarEdicoesNoBootstrap(prev, edicoesJogadores, proximoMapaTec) : prev
        );
        mostrarToast(`Técnico ${nomeExibicao} salvo em ${temporadaAtiva}!`);
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível salvar no momento. Tente novamente.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [edicoesJogadores, edicoesTecnicos, ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleRestaurarEdicaoTecnico = useCallback(
    async (idTecnico: number): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(`/api/tecnicos/${idTecnico}?temporada=${temporadaAtiva}`, {
          method: 'DELETE',
          headers: {
            'X-User-Email': usuarioLogado?.email ?? '',
          },
        });
        if (!resp.ok) {
          const msg = 'Não foi possível restaurar o técnico.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const proximoMapaTec = { ...edicoesTecnicos };
        delete proximoMapaTec[idTecnico];
        setEdicoesTecnicos(proximoMapaTec);
        setBootstrap((prev) =>
          prev ? aplicarEdicoesNoBootstrap(prev, edicoesJogadores, proximoMapaTec) : prev
        );
        mostrarToast('Nome original do técnico restaurado!');
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível concluir a ação no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [edicoesJogadores, edicoesTecnicos, ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleCriarTransferenciaMercado = useCallback(
    async (params: {
      idJogador: number;
      rodadaEfetiva: number;
      idClubeOrigem: number | null;
      tipo: TipoTransferenciaMercado;
      idClubeDestino: number | null;
      precoInicialOverride?: number | null;
      jogadorSnapshot?: JogadorSnapshotTransferencia | null;
    }): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch('/api/mercado/transferencias', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({
            temporada: temporadaAtiva,
            ...params,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          transferencias?: TransferenciaMercadoRegistro[];
          detail?: string;
        };
        if (!resp.ok) {
          const msg = data.detail ?? 'Não foi possível registrar a transferência.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        setTransferenciasMercado(data.transferencias ?? []);
        setApiAdminConectada(true);
        const nomeJog =
          jogadoresPorId.get(params.idJogador)?.nome ??
          params.jogadorSnapshot?.nome ??
          'Jogador';
        const nomeDest =
          params.tipo === 'vendido'
            ? 'Vendido (fora do campeonato)'
            : clubesPorId.get(params.idClubeDestino ?? 0)?.nome ?? 'novo clube';
        mostrarToast(
          params.tipo === 'vendido'
            ? `${nomeJog} marcado como Vendido em ${temporadaAtiva}!`
            : `${nomeJog} transferido para ${nomeDest} (${temporadaAtiva})!`
        );
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível salvar a transferência no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [ehAdmin, usuarioLogado?.email, temporadaAtiva, jogadoresPorId, clubesPorId, mostrarToast]
  );

  const handleCancelarTransferenciaMercado = useCallback(
    async (idTransferencia: string): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(
          `/api/mercado/transferencias/${encodeURIComponent(idTransferencia)}?temporada=${temporadaAtiva}`,
          {
            method: 'DELETE',
            headers: {
              'X-User-Email': usuarioLogado?.email ?? '',
            },
          }
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          transferencias?: TransferenciaMercadoRegistro[];
          detail?: string;
        };
        if (!resp.ok) {
          const msg = data.detail ?? 'Não foi possível cancelar a transferência.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        setTransferenciasMercado(data.transferencias ?? []);
        setApiAdminConectada(true);
        mostrarToast('Transferência cancelada! Jogador devolvido ao clube anterior.');
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível cancelar a transferência no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleSalvarSumula = useCallback(
    async (params: {
      idJogo: number;
      rodada: number;
      golsMandante: number | null;
      golsVisitante: number | null;
      gols: GolSumulaRegistro[];
      cartoes: CartaoSumulaRegistro[];
    }): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(`/api/sumulas/${params.idJogo}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({
            temporada: temporadaAtiva,
            rodada: params.rodada,
            golsMandante: params.golsMandante,
            golsVisitante: params.golsVisitante,
            gols: params.gols,
            cartoes: params.cartoes,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          sumulas?: SumulaJogoRegistro[];
          suspensoesProximaRodada?: Array<{ idJogador: number; rodada: number; motivo: string }>;
          detail?: string;
        };
        if (!resp.ok) {
          const msg = data.detail ?? 'Não foi possível salvar a súmula.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        setSumulasSalvas(data.sumulas ?? []);
        setApiAdminConectada(true);

        const rodProx = params.rodada + 1;
        if (rodProx <= APP_CONFIG.season.totalRounds) {
          if (rodProx === rodadaDisponibilidadeEditor || rodProx === rodadaAtualAtiva) {
            const mapaAtualizado = await carregarDisponibilidadeRodada(rodProx, temporadaAtiva);
            if (mapaAtualizado) {
              if (rodProx === rodadaDisponibilidadeEditor) {
                setIndisponiveisEditor(mapaAtualizado);
              }
              if (rodProx === rodadaAtualAtiva) {
                setIndisponiveisRodadaAtual(mapaAtualizado);
              }
            }
          }
        }

        const qtdSusp = data.suspensoesProximaRodada?.length ?? 0;
        mostrarToast(
          qtdSusp > 0 && rodProx <= APP_CONFIG.season.totalRounds
            ? `Súmula salva! ${qtdSusp} ${qtdSusp === 1 ? 'jogador suspenso automaticamente' : 'jogadores suspensos automaticamente'} na Rodada ${rodProx}.`
            : 'Súmula salva com sucesso!'
        );
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível salvar a súmula no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [
      ehAdmin,
      usuarioLogado?.email,
      temporadaAtiva,
      rodadaDisponibilidadeEditor,
      rodadaAtualAtiva,
      carregarDisponibilidadeRodada,
      mostrarToast,
    ]
  );

  const handleAlternarValidadeJogoCalendario = useCallback(
    async (
      rodada: number,
      idJogo: number,
      valido: boolean
    ): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(`/api/calendario/jogos/${idJogo}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({
            temporada: temporadaAtiva,
            rodada,
            valido,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          jogosDesmarcados?: JogoDesmarcadoCalendario[];
          detail?: string;
        };
        if (!resp.ok) {
          const msg = data.detail ?? 'Não foi possível atualizar o calendário.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        setJogosDesmarcados(data.jogosDesmarcados ?? []);
        setApiAdminConectada(true);
        mostrarToast(
          valido
            ? `Jogo reativado na Rodada ${rodada}! Jogadores dos dois clubes voltaram ao mercado.`
            : `Jogo retirado da Rodada ${rodada}! Todos os jogadores dos dois clubes foram removidos desta rodada.`
        );
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível atualizar o calendário no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleSalvarEdicaoCalendario = useCallback(
    async (params: {
      idJogo: number;
      rodada: number;
      data: string;
      hora: string | null;
      adiado: boolean;
      idMandante: number;
      idVisitante: number;
      valido: boolean;
    }): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch(`/api/calendario/edicoes/${params.idJogo}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({
            temporada: temporadaAtiva,
            ...params,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          edicoes?: CalendarioEdicaoJogo[];
          jogosDesmarcados?: JogoDesmarcadoCalendario[];
          detail?: string;
        };
        if (!resp.ok) {
          const msg = data.detail ?? 'Não foi possível salvar a alteração do jogo.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        setCalendarioEdicoes(data.edicoes ?? []);
        if (data.jogosDesmarcados) {
          setJogosDesmarcados(data.jogosDesmarcados);
        }
        setApiAdminConectada(true);
        mostrarToast(
          params.adiado
            ? 'Jogo marcado como adiado (Sem data)!'
            : 'Informações do jogo atualizadas no calendário!'
        );
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível salvar o jogo no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleSalvarMercadoConfig = useCallback(
    async (params: {
      rodada: number;
      fechamentoEm: string | null;
      fechadoManual?: boolean;
    }): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch('/api/mercado/config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({
            temporada: temporadaAtiva,
            rodada: params.rodada,
            fechamentoEm: params.fechamentoEm,
            fechadoManual: Boolean(params.fechadoManual),
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          config?: MercadoConfigRodada;
          detail?: string;
        };
        if (!resp.ok) {
          const msg = data.detail ?? 'Não foi possível salvar o fechamento do mercado.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        if (data.config) {
          setMercadoConfig(data.config);
        }
        setAgoraMs(Date.now());
        setApiAdminConectada(true);
        mostrarToast('Data e horário de fechamento do mercado salvos!');
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível salvar o fechamento no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleAbrirMercado = useCallback(
    async (rodada: number): Promise<{ ok: boolean; erro?: string }> => {
      if (!ehAdmin) {
        mostrarToast('Acesso restrito ao administrador.', 'erro');
        return { ok: false, erro: 'Acesso restrito.' };
      }
      try {
        const resp = await fetch('/api/mercado/config/abrir', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Email': usuarioLogado?.email ?? '',
          },
          body: JSON.stringify({
            temporada: temporadaAtiva,
            rodada,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          config?: MercadoConfigRodada;
          detail?: string;
        };
        if (!resp.ok) {
          const msg = data.detail ?? 'Não foi possível abrir o mercado.';
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        if (data.config) {
          setMercadoConfig(data.config);
        }
        setAgoraMs(Date.now());
        setApiAdminConectada(true);
        mostrarToast(`Mercado da Rodada ${rodada} (${temporadaAtiva}) aberto imediatamente!`);
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível abrir o mercado no momento.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Sem conexão no momento.' };
      }
    },
    [ehAdmin, usuarioLogado?.email, temporadaAtiva, mostrarToast]
  );

  const handleClicarAba = useCallback(
    (destino: AbaId) => {
      if (destino === 'editar' && ehAdmin) {
        setModalEscolherTemporadaEditor(true);
        return;
      }
      setAba(destino);
    },
    [ehAdmin]
  );

  const handleEscolherTemporadaParaEditar = useCallback((ano: 2026 | 2027) => {
    setModalEscolherTemporadaEditor(false);
    setTemporadaAtiva(ano);
    setAba('editar');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Tela de login/cadastro abre INSTANTANEAMENTE sem esperar bootstrap ou API
  if (!usuarioLogado) {
    return (
      <AuthScreen
        clubes={bootstrap?.clubes ?? []}
        onAutenticado={handleAutenticado}
      />
    );
  }

  // Criação obrigatória do time também abre imediatamente após cadastro
  if (!usuarioLogado.timeCriado) {
    return (
      <Suspense fallback={<LoadingSkeleton />}>
        <TeamBuilderModal
          usuario={usuarioLogado}
          obrigatorio
          onTimeSalvo={(atualizado) => {
            setUsuarioLogado(atualizado);
            mostrarToast(`Time "${atualizado.nomeTime}" criado com sucesso!`);
          }}
          onLogout={handleLogout}
        />
      </Suspense>
    );
  }

  if (carregando) {
    return <LoadingSkeleton />;
  }

  if (erroCarga || !bootstrap || !estado) {
    return (
      <div className="min-h-dvh varzea-bg flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl border border-rose-500/30 bg-slate-900/90 p-5 sm:p-6 text-center space-y-4 shadow-2xl">
          <AlertCircle className="h-12 w-12 text-rose-400 mx-auto" />
          <h1 className="text-lg font-black text-white">Ops! Não conseguimos entrar em campo</h1>
          <p className="text-sm text-slate-300">
            {erroCarga ?? 'Ocorreu um erro ao carregar os dados do campeonato.'}
          </p>
          <button
            type="button"
            onClick={() => void carregarBootstrap()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"
          >
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const temporadaEncerrada = estado.rodadaAtual > APP_CONFIG.season.totalRounds;
  const resumoSelecionado =
    rodadaResultadoAberta !== null
      ? estado.historicoRodadas.find((h) => h.rodada === rodadaResultadoAberta)
      : estado.historicoRodadas[estado.historicoRodadas.length - 1];

  const navItens: Array<{ id: AbaId; rotulo: string; icone: typeof Shield; esconderDesktop?: boolean }> = [
    { id: 'inicio', rotulo: 'Início', icone: Home },
    { id: 'escalacao', rotulo: 'Escalação', icone: Shield },
    { id: 'mercado', rotulo: 'Mercado', icone: ShoppingBag, esconderDesktop: true },
    { id: 'ligas', rotulo: 'Ligas', icone: Users },
    { id: 'jogos', rotulo: 'Jogos', icone: Calendar },
    ...(estado.historicoRodadas.length > 0
      ? [{ id: 'resultado' as const, rotulo: 'Resultado', icone: Trophy }]
      : []),
    { id: 'historico', rotulo: 'Histórico', icone: History },
    { id: 'estatisticas', rotulo: 'Estatísticas', icone: BarChart3 },
    ...(ehAdmin ? [{ id: 'editar' as const, rotulo: 'Editar', icone: PencilLine }] : []),
    { id: 'regras', rotulo: 'Regras', icone: BookOpen },
  ];

  const fichaJog = fichaJogadorId !== null ? jogadoresPorId.get(fichaJogadorId) : undefined;
  const fichaTec = fichaTecnicoId !== null ? tecnicosPorId.get(fichaTecnicoId) : undefined;

  return (
    <div className="min-h-dvh varzea-bg pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-10">
      {/* Header fixo */}
      <header className="sticky top-0 z-30 border-b border-emerald-500/15 bg-[#07130E]/92 backdrop-blur-md pt-safe">
        <div className="app-container flex items-center justify-between gap-2 sm:gap-3 py-2 sm:py-2.5">
          <button
            type="button"
            onClick={() => setAba('inicio')}
            className="min-w-0 text-left rounded-xl"
          >
            <BrandMark />
          </button>

          {/* Navegação desktop e TV */}
          <nav
            aria-label="Navegação principal"
            className="hidden lg:flex items-center gap-1 xl:gap-1.5 rounded-2xl bg-white/5 p-1"
          >
            {navItens
              .filter((n) => !n.esconderDesktop)
              .map((item) => {
                const Icone = item.icone;
                const ativo = aba === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleClicarAba(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 xl:px-4 py-2 text-xs xl:text-sm font-extrabold whitespace-nowrap transition-colors ${
                      ativo
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icone className="h-4 w-4 shrink-0" />
                    {item.rotulo}
                  </button>
                );
              })}
          </nav>

          {/* Slicer de temporada (2026 / 2027), status da rodada, patrimônio, notificações e conta */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 tabular-nums">
            <div
              role="group"
              aria-label="Selecionar temporada"
              className="inline-flex items-center rounded-xl bg-white/5 p-0.5 ring-1 ring-white/10"
            >
              {([2026, 2027] as const).map((ano) => (
                <button
                  key={ano}
                  type="button"
                  onClick={() => setTemporadaAtiva(ano)}
                  className={`rounded-lg px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-black transition-colors ${
                    temporadaAtiva === ano
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {ano}
                </button>
              ))}
            </div>

            {mercadoFechado && (
              <span
                title="Mercado fechado — alterações na escalação bloqueadas"
                className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-black text-rose-200 ring-1 ring-rose-400/40 whitespace-nowrap"
              >
                <Lock className="h-3 w-3 shrink-0" />
                Fechado
              </span>
            )}

            {ehAdmin && (
              <button
                type="button"
                onClick={() => {
                  if (statusBanco === 'offline' || statusBanco === 'erro') {
                    void handleSalvarAgoraBanco();
                  } else {
                    setAba('historico');
                  }
                }}
                title={
                  statusBanco === 'salvo'
                    ? 'Seu progresso está salvo'
                    : statusBanco === 'salvando'
                      ? 'Salvando alterações...'
                      : 'Clique para sincronizar seu progresso'
                }
                className={`inline-flex items-center gap-1 rounded-xl px-2 sm:px-2.5 py-1.5 text-[11px] font-bold ring-1 transition-colors ${
                  statusBanco === 'salvo'
                    ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30 hover:bg-emerald-500/25'
                    : statusBanco === 'salvando' || statusBanco === 'conectando'
                      ? 'bg-sky-500/15 text-sky-200 ring-sky-400/30'
                      : 'bg-amber-500/15 text-amber-200 ring-amber-400/35 hover:bg-amber-500/25'
                }`}
              >
                {statusBanco === 'salvando' || statusBanco === 'conectando' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : statusBanco === 'salvo' ? (
                  <Cloud className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden md:inline whitespace-nowrap">
                  {statusBanco === 'salvo'
                    ? 'Salvo'
                    : statusBanco === 'salvando'
                      ? 'Salvando...'
                      : statusBanco === 'conectando'
                        ? 'Conectando...'
                        : 'Offline'}
                </span>
              </button>
            )}

            <span className="rounded-xl bg-amber-400/15 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-black text-amber-300 ring-1 ring-amber-400/35 whitespace-nowrap">
              {temporadaEncerrada
                ? `Fim ${temporadaAtiva}`
                : `R${estado.rodadaAtual}/${APP_CONFIG.season.totalRounds}`}
            </span>
            <span className="hidden xs:inline-flex rounded-xl bg-emerald-500/15 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-black text-emerald-300 ring-1 ring-emerald-400/30 whitespace-nowrap">
              {formatCurrency(patrimonio, true)}
            </span>
            <Suspense fallback={<div className="h-9 w-9 rounded-xl bg-white/5" />}>
              <NotificationsBell
                usuarioId={usuarioLogado.usuarioId}
                solicitacoes={notificacoesLigas}
                onRespondido={(msg, tipo) => {
                  mostrarToast(msg, tipo);
                  void carregarNotificacoesLigas(usuarioLogado.usuarioId);
                  setVersaoNotificacoesLigas((v) => v + 1);
                }}
                onIrParaLigas={() => {
                  setAba('ligas');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </Suspense>
            <Suspense
              fallback={
                <div className="h-9 w-9 rounded-full bg-white/10 animate-pulse" />
              }
            >
              <UserMenuButton
                usuario={usuarioLogado}
                onAbrirConfiguracoes={(abaIni) => setModalPerfilAba(abaIni)}
                onLogout={handleLogout}
              />
            </Suspense>
          </div>
        </div>
      </header>

      {/* Conteúdo principal (sem AnimatePresence mode="wait" bloqueante para evitar tela travada) */}
      <main className="app-container pt-3 sm:pt-5 xl:pt-6">
        <Suspense fallback={<TabLoadingFallback />}>
        {aba === 'inicio' && (
          <div>
            <HomeTab
              usuario={usuarioLogado}
              rodadaAtual={estado.rodadaAtual}
              temporadaEncerrada={temporadaEncerrada}
              confirmadaRodadaAtual={estado.confirmadaRodadaAtual}
              patrimonioAtual={patrimonio}
              escalacaoAtual={estado.escalacaoAtual}
              historico={estado.historicoRodadas}
              rodadasReveladas={estado.rodadasReveladas}
              clubesPorId={clubesPorId}
              jogadoresPorId={jogadoresPorId}
              tecnicosPorId={tecnicosPorId}
              clubesAtuaisJogadores={clubesEfetivosJogadores}
              clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
              precosJogadores={precosJogadoresEfetivos}
              ultimasVariacoesJogadores={estado.ultimasVariacoesJogadores}
              indisponiveisRodadaAtual={indisponiveisRodadaAtual}
              onIrParaEscalacao={() => {
                setAba('escalacao');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onVerResultadoRodada={(r) => {
                setRodadaResultadoAberta(r);
                setAba('resultado');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAbrirFichaJogador={setFichaJogadorId}
              onAbrirFichaTecnico={setFichaTecnicoId}
            />
          </div>
        )}

        {aba === 'escalacao' && (
          <div>
            {temporadaEncerrada ? (
                <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-emerald-950 to-slate-950 p-6 sm:p-8 text-center space-y-4">
                  <Trophy className="h-14 w-14 text-amber-300 mx-auto" />
                  <h1 className="text-2xl sm:text-3xl font-black text-white">
                    Temporada 2026 encerrada!
                  </h1>
                  <p className="text-sm text-slate-300 max-w-lg mx-auto">
                    Você completou todas as 38 rodadas com{' '}
                    <strong className="text-emerald-300">
                      {estado.historicoRodadas
                        .reduce((a, h) => a + h.pontosTotal, 0)
                        .toFixed(2)
                        .replace('.', ',')}{' '}
                      pontos
                    </strong>{' '}
                    e patrimônio final de{' '}
                    <strong className="text-amber-300">{formatCurrency(patrimonio)}</strong>.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setAba('historico')}
                      className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"
                    >
                      Ver histórico completo
                    </button>
                    {ehAdmin && (
                      <button
                        type="button"
                        onClick={handleReiniciar}
                        className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/15"
                      >
                        Jogar novamente
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 3xl:gap-8 items-start">
                  <div className="lg:col-span-6">
                    <PitchView
                      rodadaAtual={estado.rodadaAtual}
                      confirmada={estado.confirmadaRodadaAtual}
                      mercadoFechado={mercadoFechado}
                      fechamentoMercadoTexto={fechamentoMercadoTexto}
                      podeAvancarRodada={ehAdmin && temporadaAtiva === 2026}
                      carregandoAvanco={carregandoAvanco}
                      escalacao={estado.escalacaoAtual}
                      caixa={estado.caixa}
                      patrimonio={patrimonio}
                      custoTotal={custoTotal}
                      validacao={validacao}
                      kValorizacao={bootstrap.calibracao.kValorizacao}
                      clubesPorId={clubesPorId}
                      proximosConfrontos={proximosConfrontos}
                      jogadoresPorId={jogadoresPorId}
                      tecnicosPorId={tecnicosPorId}
                      precosJogadores={precosJogadoresEfetivos}
                      precosTecnicos={estado.precosTecnicos}
                      clubesAtuaisJogadores={clubesEfetivosJogadores}
                      clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
                      indisponiveisPorJogador={indisponiveisRodadaAtual}
                      onMudarFormacao={handleMudarFormacao}
                      onAbrirMercadoPosicao={handleAbrirMercadoPosicao}
                      onRemoverTitular={handleRemoverJogador}
                      onRemoverReserva={handleRemoverReserva}
                      onRemoverTecnico={handleRemoverTecnico}
                      onDropJogador={(id, destino) =>
                        handleEscalarJogador(id, destino === 'reserva')
                      }
                      onDropTecnico={handleEscalarTecnico}
                      onAbrirFichaJogador={setFichaJogadorId}
                      onAbrirFichaTecnico={setFichaTecnicoId}
                      onLimparTime={handleLimparTime}
                      onAutoEscalar={handleAutoEscalar}
                      onConfirmarEscalacao={handleConfirmarEscalacao}
                      onAvancarRodada={() => void handleAvancarRodada()}
                    />
                  </div>

                  {/* Mercado lateral no computador (permite clicar ou arrastar) */}
                  <div className="hidden lg:block lg:col-span-6 lg:sticky lg:top-20">
                    <MarketPanel
                      confirmada={estado.confirmadaRodadaAtual}
                      mercadoFechado={mercadoFechado}
                      modoReserva={modoReserva}
                      filtroPosicao={filtroPosicao}
                      tetoPrecoInicial={tetoPrecoReserva}
                      caixa={estado.caixa}
                      escalacao={estado.escalacaoAtual}
                      kValorizacao={bootstrap.calibracao.kValorizacao}
                      clubes={clubesAtivosRodada}
                      clubesPorId={clubesPorId}
                      proximosConfrontos={proximosConfrontos}
                      jogadores={jogadoresAtivosMercado}
                      tecnicos={tecnicosAtivosRodada}
                      precosJogadores={precosJogadoresEfetivos}
                      precosTecnicos={estado.precosTecnicos}
                      ultimasVariacoesJogadores={estado.ultimasVariacoesJogadores}
                      ultimasVariacoesTecnicos={estado.ultimasVariacoesTecnicos}
                      clubesAtuaisJogadores={clubesEfetivosJogadores}
                      clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
                      mediasReveladasJogadores={mediasReveladasJogadores}
                      mediasReveladasTecnicos={mediasReveladasTecnicos}
                      indisponiveisPorJogador={indisponiveisRodadaAtual}
                      onMudarFiltroPosicao={setFiltroPosicao}
                      onMudarModoReserva={setModoReserva}
                      onEscalarJogador={handleEscalarJogador}
                      onRemoverJogador={handleRemoverJogador}
                      onEscalarTecnico={handleEscalarTecnico}
                      onRemoverTecnico={handleRemoverTecnico}
                      onAbrirFichaJogador={setFichaJogadorId}
                      onAbrirFichaTecnico={setFichaTecnicoId}
                    />
                  </div>
                </div>
              )}
          </div>
        )}

        {aba === 'mercado' && (
          <div>
            <MarketPanel
              confirmada={estado.confirmadaRodadaAtual}
              mercadoFechado={mercadoFechado}
              modoReserva={modoReserva}
              filtroPosicao={filtroPosicao}
              tetoPrecoInicial={tetoPrecoReserva}
              caixa={estado.caixa}
              escalacao={estado.escalacaoAtual}
              kValorizacao={bootstrap.calibracao.kValorizacao}
              clubes={clubesAtivosRodada}
              clubesPorId={clubesPorId}
              proximosConfrontos={proximosConfrontos}
              jogadores={jogadoresAtivosMercado}
              tecnicos={tecnicosAtivosRodada}
              precosJogadores={precosJogadoresEfetivos}
              precosTecnicos={estado.precosTecnicos}
              ultimasVariacoesJogadores={estado.ultimasVariacoesJogadores}
              ultimasVariacoesTecnicos={estado.ultimasVariacoesTecnicos}
              clubesAtuaisJogadores={clubesEfetivosJogadores}
              clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
              mediasReveladasJogadores={mediasReveladasJogadores}
              mediasReveladasTecnicos={mediasReveladasTecnicos}
              indisponiveisPorJogador={indisponiveisRodadaAtual}
              onMudarFiltroPosicao={setFiltroPosicao}
              onMudarModoReserva={setModoReserva}
              onEscalarJogador={handleEscalarJogador}
              onRemoverJogador={handleRemoverJogador}
              onEscalarTecnico={handleEscalarTecnico}
              onRemoverTecnico={handleRemoverTecnico}
              onAbrirFichaJogador={setFichaJogadorId}
              onAbrirFichaTecnico={setFichaTecnicoId}
            />
          </div>
        )}

        {aba === 'ligas' && (
          <div>
            <LigasTab
              usuario={usuarioLogado}
              rodadaAtual={estado.rodadaAtual}
              patrimonioAtual={patrimonio}
              historico={estado.historicoRodadas}
              rodadasReveladas={estado.rodadasReveladas}
              clubesPorId={clubesPorId}
              jogadoresPorId={jogadoresPorId}
              tecnicosPorId={tecnicosPorId}
              onAbrirFichaJogador={setFichaJogadorId}
              onAbrirFichaTecnico={setFichaTecnicoId}
              onNotificar={mostrarToast}
              versaoNotificacoes={versaoNotificacoesLigas}
              onAtualizarNotificacoes={() => void carregarNotificacoesLigas(usuarioLogado.usuarioId)}
            />
          </div>
        )}

        {aba === 'jogos' && (
          <div>
            <MatchesTab
              temporada={temporadaAtiva}
              rodadaAtual={estado.rodadaAtual}
              agenda={agendaValidaPorRodada}
              rodadasReveladas={estado.rodadasReveladas}
              sumulasSalvas={sumulasSalvas}
              clubes={bootstrap.clubes}
              clubesPorId={clubesPorId}
              classificacaoAtual={classificacaoAtual}
              tabelaFinal2025={bootstrap.tabelaFinal2025}
            />
          </div>
        )}

        {aba === 'resultado' && resumoSelecionado && (
          <div>
            <RoundResultView
              resumo={resumoSelecionado}
              historicoCompleto={estado.historicoRodadas}
              dadosRodada={estado.rodadasReveladas[resumoSelecionado.rodada]}
              usuariosReaisRodada={usuariosReaisPorRodada[resumoSelecionado.rodada]}
              clubesPorId={clubesPorId}
              jogadoresPorId={jogadoresPorId}
              tecnicosPorId={tecnicosPorId}
              ehRodadaRecente={
                resumoSelecionado.rodada ===
                estado.historicoRodadas[estado.historicoRodadas.length - 1]?.rodada
              }
              onIrProximaRodada={() => {
                setAba(temporadaEncerrada ? 'historico' : 'escalacao');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAbrirFichaJogador={setFichaJogadorId}
            />
          </div>
        )}

        {aba === 'historico' && (
          <div>
            <HistoryTab
              historico={estado.historicoRodadas}
              rodadasReveladas={estado.rodadasReveladas}
              escalacaoAtual={estado.escalacaoAtual}
              rodadaAtual={estado.rodadaAtual}
              patrimonioAtual={patrimonio}
              usuario={usuarioLogado}
              clubesPorId={clubesPorId}
              jogadoresPorId={jogadoresPorId}
              tecnicosPorId={tecnicosPorId}
              clubesAtuaisJogadores={clubesEfetivosJogadores}
              clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
              precosJogadores={precosJogadoresEfetivos}
              precosTecnicos={estado.precosTecnicos}
              onVerRodada={(r) => {
                setRodadaResultadoAberta(r);
                setAba('resultado');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onIrParaEscalacao={() => {
                setAba('escalacao');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAbrirFichaJogador={setFichaJogadorId}
              onAbrirFichaTecnico={setFichaTecnicoId}
            />
          </div>
        )}

        {aba === 'estatisticas' && (
          <div>
            <EstatisticasTab
              historico={estado.historicoRodadas}
              rodadasReveladas={estado.rodadasReveladas}
              clubes={bootstrap.clubes}
              clubesPorId={clubesPorId}
              jogadoresPorId={jogadoresPorId}
              tecnicosPorId={tecnicosPorId}
              clubesAtuaisJogadores={clubesEfetivosJogadores}
              clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
              onIrParaEscalacao={() => {
                setAba('escalacao');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAbrirFichaJogador={setFichaJogadorId}
              onAbrirFichaTecnico={setFichaTecnicoId}
            />
          </div>
        )}

        {aba === 'editar' && ehAdmin && (
          <div>
            <EditorJogadoresTab
              temporadaAtiva={temporadaAtiva}
              jogadores={jogadoresCatalogoEfetivo}
              tecnicos={bootstrap.tecnicos}
              clubes={bootstrap.clubes}
              agenda={agendaEditada}
              clubesPorId={clubesPorId}
              clubesAtuaisJogadores={clubesEfetivosJogadores}
              clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
              jogadoresVendidosSet={jogadoresVendidosSet}
              transferenciasMercado={transferenciasMercado}
              sumulasSalvas={sumulasSalvas}
              jogosDesmarcados={jogosDesmarcados}
              mercadoConfig={mercadoConfig}
              agoraMs={agoraMs}
              edicoesSalvas={edicoesJogadores}
              edicoesTecnicosSalvas={edicoesTecnicos}
              rodadaAtual={rodadaAtualAtiva}
              rodadaDisponibilidade={rodadaDisponibilidadeEditor}
              indisponiveisPorJogador={indisponiveisEditor}
              carregandoDisponibilidade={carregandoDisponibilidade}
              apiConectada={apiAdminConectada}
              onTrocarTemporadaEditor={(ano) => setTemporadaAtiva(ano)}
              onSalvarMercadoConfig={handleSalvarMercadoConfig}
              onAbrirMercado={handleAbrirMercado}
              onSalvarEdicaoCalendario={handleSalvarEdicaoCalendario}
              onTrocarRodadaDisponibilidade={setRodadaDisponibilidadeEditor}
              onAtualizarDisponibilidade={handleAtualizarDisponibilidade}
              onCriarTransferenciaMercado={handleCriarTransferenciaMercado}
              onCancelarTransferenciaMercado={handleCancelarTransferenciaMercado}
              onSalvarSumula={handleSalvarSumula}
              onAlternarValidadeJogoCalendario={handleAlternarValidadeJogoCalendario}
              onSalvarEdicao={handleSalvarEdicaoJogador}
              onSalvarEdicaoTecnico={handleSalvarEdicaoTecnico}
              onSalvarPosicaoEmMassa={handleSalvarPosicaoEmMassa}
              onRestaurarEdicao={handleRestaurarEdicaoJogador}
              onRestaurarEdicaoTecnico={handleRestaurarEdicaoTecnico}
              onReconectarApi={() => void carregarEdicoesApi()}
            />
          </div>
        )}

        {aba === 'regras' && (
          <div>
            <RulesTab
              fatorSerieB={bootstrap.calibracao.fatorSerieB}
              kValorizacao={bootstrap.calibracao.kValorizacao}
            />
          </div>
        )}
        </Suspense>
      </main>

      {/* Barra inferior mobile e tablet */}
      <nav
        aria-label="Navegação mobile"
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden border-t border-white/10 bg-[#07130E]/95 backdrop-blur-md pb-safe"
      >
        <div className="flex items-stretch justify-between gap-0.5 overflow-x-auto no-scrollbar px-1.5 py-1.5">
          {navItens.map((item) => {
            const Icone = item.icone;
            const ativo = aba === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleClicarAba(item.id)}
                className={`flex min-w-[54px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap transition-colors ${
                  ativo
                    ? 'bg-amber-400/15 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icone className="h-4 w-4 shrink-0" />
                <span>{item.rotulo}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal obrigatório ao clicar em "Editar": escolher 2026 ou 2027 */}
      {modalEscolherTemporadaEditor && ehAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-emerald-500/35 bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-white">Qual temporada deseja editar?</h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-300">
                  As informações de 2026 e 2027 são totalmente separadas — o que você alterar em uma
                  temporada nunca interfere na outra.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalEscolherTemporadaEditor(false)}
                aria-label="Fechar"
                className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleEscolherTemporadaParaEditar(2026)}
                className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-black/40 p-5 text-center hover:border-emerald-400 hover:bg-emerald-950/40 transition-all"
              >
                <span className="text-2xl font-black text-white group-hover:text-emerald-300 tabular-nums">
                  2026
                </span>
                <span className="text-[11px] font-bold text-slate-400">
                  Temporada em andamento
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleEscolherTemporadaParaEditar(2027)}
                className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/40 bg-emerald-950/35 p-5 text-center hover:border-[#16E57D] hover:bg-emerald-900/40 transition-all"
              >
                <span className="text-2xl font-black text-[#16E57D] tabular-nums">2027</span>
                <span className="text-[11px] font-bold text-emerald-200/85">
                  Planejamento &amp; Fechamento
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modais globais */}
      <Suspense fallback={null}>
        {/* Pop-up automático de fechamento da rodada com campinho, pontuação, valorização e patrimônio */}
        {popupResumoRodada && (
          <RoundSummaryPopupModal
            resumo={popupResumoRodada}
            dadosRodada={estado.rodadasReveladas[popupResumoRodada.rodada]}
            proximaRodada={estado.rodadaAtual}
            clubesPorId={clubesPorId}
            jogadoresPorId={jogadoresPorId}
            tecnicosPorId={tecnicosPorId}
            onAbrirFichaJogador={setFichaJogadorId}
            onAbrirFichaTecnico={setFichaTecnicoId}
            onVerDetalhesRodada={(r) => {
              setPopupResumoRodada(null);
              setRodadaResultadoAberta(r);
              setAba('resultado');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onIrParaEscalacao={() => {
              setPopupResumoRodada(null);
              setAba(temporadaEncerrada ? 'historico' : 'escalacao');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onClose={() => setPopupResumoRodada(null)}
          />
        )}

        <AnimatePresence>
          {(fichaJog || fichaTec) && (
            <PlayerModal
              jogador={fichaJog}
              tecnico={fichaTec}
              clube={
                fichaJog
                  ? clubesPorId.get(
                      clubesEfetivosJogadores[fichaJog.id] ?? fichaJog.idClubeInicial
                    )
                  : fichaTec
                    ? clubesPorId.get(
                        estado.clubesAtuaisTecnicos[fichaTec.id] ?? fichaTec.idClubeInicial
                      )
                    : undefined
              }
              clubesPorId={clubesPorId}
              vendido={fichaJog ? jogadoresVendidosSet.has(fichaJog.id) : false}
              proximoConfronto={
                fichaJog && !jogadoresVendidosSet.has(fichaJog.id)
                  ? proximosConfrontos.get(
                      clubesEfetivosJogadores[fichaJog.id] ?? fichaJog.idClubeInicial
                    )
                  : fichaTec
                    ? proximosConfrontos.get(
                        estado.clubesAtuaisTecnicos[fichaTec.id] ?? fichaTec.idClubeInicial
                      )
                    : undefined
              }
              precoAtual={
                fichaJog
                  ? (precosJogadoresEfetivos[fichaJog.id] ?? fichaJog.precoInicial)
                  : fichaTec
                    ? (estado.precosTecnicos[fichaTec.id] ?? fichaTec.precoInicial)
                    : 0
              }
              kValorizacao={bootstrap.calibracao.kValorizacao}
              rodadasReveladas={estado.rodadasReveladas}
              onClose={() => {
                setFichaJogadorId(null);
                setFichaTecnicoId(null);
              }}
            />
          )}
        </AnimatePresence>

        {/* Modal de Configurações da Conta (dados pessoais) */}
        {modalPerfilAba === 'conta' && (
          <UserProfileModal
            usuario={usuarioLogado}
            clubes={bootstrap.clubes}
            abaInicial="conta"
            onClose={() => setModalPerfilAba(null)}
            onAbrirEditorTime={() => setModalPerfilAba('time')}
            onUsuarioAtualizado={(atualizado) => {
              setUsuarioLogado(atualizado);
              mostrarToast('Informações da conta atualizadas com sucesso!');
            }}
            onLogout={handleLogout}
          />
        )}

        {/* Modal de Edição do Time (mesma tela de 5 abas da criação obrigatória) */}
        {modalPerfilAba === 'time' && (
          <TeamBuilderModal
            usuario={usuarioLogado}
            obrigatorio={false}
            onClose={() => setModalPerfilAba(null)}
            onTimeSalvo={(atualizado) => {
              setUsuarioLogado(atualizado);
              mostrarToast(`Time "${atualizado.nomeTime}" salvo com sucesso!`);
            }}
            onLogout={handleLogout}
          />
        )}
      </Suspense>

      {/* Toast flutuante */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-50 rounded-2xl px-4 py-3 text-xs sm:text-sm font-extrabold shadow-xl ring-1 text-center sm:text-left ${
              toast.tipo === 'erro'
                ? 'bg-rose-950/95 text-rose-100 ring-rose-500/50'
                : 'bg-emerald-950/95 text-emerald-100 ring-emerald-400/50'
            }`}
          >
            {toast.texto}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
