import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarRange,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Search,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  LIGA_NACIONAL_ID,
  LIMITE_POR_MODALIDADE,
  LIMITE_TOTAL_LIGAS,
  ROTULO_TIPO_LIGA,
  calcularClassificacaoLiga,
  contarLigasPorModalidade,
  filtrarLigasPublicasVisiveis,
  gerarChaveMataMata,
  podeParticiparDeLiga,
  type Clube,
  type DadosRodadaRevelada,
  type JogadorCatalogo,
  type LigaItem,
  type MembroLiga,
  type TecnicoCatalogo,
  type TipoLiga,
  type TipoLigaCriavel,
  type VisibilidadeLiga,
} from '../engine';
import { normalizarTextoBusca } from '../engine/editorHelpers';
import type { UsuarioAutenticado } from '../state/authStore';
import type { HistoricoRodadaSalvo } from '../state/gameStore';
import {
  construirCaminhoAba,
  navegarParaCaminho,
  obterPathnameAtual,
  parsearRota,
} from '../state/router';
import { OpponentTeamModal } from './OpponentTeamModal';
import { TeamCrestSvg } from './TeamKitAssets';

interface LigasTabProps {
  usuario: UsuarioAutenticado;
  rodadaAtual: number;
  patrimonioAtual: number;
  historico: HistoricoRodadaSalvo[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  clubesPorId: Map<number, Clube>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
  onNotificar: (texto: string, tipo?: 'ok' | 'erro') => void;
  versaoNotificacoes?: number;
  onAtualizarNotificacoes?: () => void;
}

type FiltroTipoLiga = 'TODAS' | TipoLiga;

const LOCAL_LIGAS_KEY = 'resenha_fc_ligas_local_v1';

function formatarPts(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

function estiloBadgeTipo(tipo: TipoLiga): string {
  if (tipo === 'nacional') {
    return 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/45';
  }
  if (tipo === 'pontos_corridos') {
    return 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40';
  }
  if (tipo === 'mata_mata') {
    return 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40';
  }
  return 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40';
}

function iconeTipo(tipo: TipoLiga) {
  if (tipo === 'nacional') return Globe;
  if (tipo === 'pontos_corridos') return Trophy;
  if (tipo === 'mata_mata') return Swords;
  return CalendarRange;
}

function montarMembroAtual(
  usuario: UsuarioAutenticado,
  patrimonioAtual: number,
  historico: HistoricoRodadaSalvo[]
): MembroLiga {
  const pontosPorRodada: Record<number, number> = {};
  let soma = 0;
  for (const h of historico) {
    pontosPorRodada[h.rodada] = h.pontosTotal;
    soma += h.pontosTotal;
  }
  const nomeTime = usuario.nomeTime || APP_CONFIG.name;
  const siglaTime = usuario.siglaTime || APP_CONFIG.logo.initials;
  const corP = usuario.uniformeCorPrimaria || usuario.escudoCorPrimaria || '#16803C';
  const corS = usuario.uniformeCorSecundaria || usuario.escudoCorSecundaria || '#EAB308';
  return {
    usuarioId: usuario.usuarioId,
    nome: usuario.nome,
    nomeTime,
    siglaTime,
    escudoModelo: usuario.escudoModelo ?? 1,
    uniformeFormato: usuario.uniformeFormato || 'listrada_vertical',
    uniformeCorPrimaria: corP,
    uniformeCorSecundaria: corS,
    uniformeCorGola: usuario.uniformeCorGola || corS,
    uniformeCorCalcao: usuario.uniformeCorCalcao || corP,
    patrocinadorId: usuario.patrocinadorId || 'nenhum',
    pontosPorRodada,
    pontosTotaisTemporada: Math.round(soma * 100) / 100,
    patrimonioAtual,
  };
}

function criarLigaNacionalFallback(membroAtual: MembroLiga): LigaItem {
  return {
    ligaId: LIGA_NACIONAL_ID,
    nome: 'Liga Nacional',
    tipo: 'nacional',
    codigoConvite: 'NACIONAL',
    criadorUsuarioId: 'sistema',
    rodadaInicio: 1,
    duracaoRodadas: APP_CONFIG.season.totalRounds,
    rodadaFim: APP_CONFIG.season.totalRounds,
    maxParticipantes: null,
    membros: [membroAtual],
  };
}

function lerLigasLocal(uid: string, membroAtual: MembroLiga): LigaItem[] {
  try {
    const bruto = localStorage.getItem(`${LOCAL_LIGAS_KEY}_${uid}`);
    if (!bruto) return [criarLigaNacionalFallback(membroAtual)];
    const parsed = JSON.parse(bruto) as LigaItem[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [criarLigaNacionalFallback(membroAtual)];
    }
    const temNacional = parsed.some((l) => l.tipo === 'nacional');
    return temNacional ? parsed : [criarLigaNacionalFallback(membroAtual), ...parsed];
  } catch {
    return [criarLigaNacionalFallback(membroAtual)];
  }
}

function salvarLigasLocal(uid: string, ligas: LigaItem[]): void {
  try {
    localStorage.setItem(`${LOCAL_LIGAS_KEY}_${uid}`, JSON.stringify(ligas));
  } catch {
    // Silencioso
  }
}

export function LigasTab({
  usuario,
  rodadaAtual,
  patrimonioAtual,
  historico,
  rodadasReveladas,
  clubesPorId,
  jogadoresPorId,
  tecnicosPorId,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
  onNotificar,
  versaoNotificacoes = 0,
  onAtualizarNotificacoes,
}: LigasTabProps) {
  const rodadaAtiva = Math.min(Math.max(1, rodadaAtual), APP_CONFIG.season.totalRounds);

  const membroAtual = useMemo(
    () => montarMembroAtual(usuario, patrimonioAtual, historico),
    [usuario, patrimonioAtual, historico]
  );

  const [ligas, setLigas] = useState<LigaItem[]>(() => [criarLigaNacionalFallback(membroAtual)]);
  const [ligasDisponiveis, setLigasDisponiveis] = useState<LigaItem[]>([]);
  const [minhasSolicitacoesPendentes, setMinhasSolicitacoesPendentes] = useState<string[]>([]);
  const [buscaPublicas, setBuscaPublicas] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipoLiga>(
    () => parsearRota(obterPathnameAtual()).filtroLigas ?? 'TODAS'
  );

  // Modal de histórico de outro time ao clicar no time
  const [membroInspecionado, setMembroInspecionado] = useState<MembroLiga | null>(null);
  const [respondendoSolKey, setRespondendoSolKey] = useState<string | null>(null);
  const [solicitandoLigaId, setSolicitandoLigaId] = useState<string | null>(null);
  const [ligaParaExcluir, setLigaParaExcluir] = useState<LigaItem | null>(null);
  const [excluindoLiga, setExcluindoLiga] = useState(false);

  useEffect(() => {
    const caminho = construirCaminhoAba('ligas', { filtroLigas: filtroTipo });
    navegarParaCaminho(caminho);
  }, [filtroTipo]);

  useEffect(() => {
    const onPopState = () => {
      const rota = parsearRota(obterPathnameAtual());
      if (rota.aba === 'ligas') {
        setFiltroTipo(rota.filtroLigas ?? 'TODAS');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [ligaSelecionadaId, setLigaSelecionadaId] = useState<string>(LIGA_NACIONAL_ID);
  const [codigoCopiado, setCodigoCopiado] = useState<string | null>(null);

  // Modal Criar Liga
  const [modalCriarAberto, setModalCriarAberto] = useState(false);
  const [novoTipo, setNovoTipo] = useState<TipoLigaCriavel>('pontos_corridos');
  const [novaVisibilidade, setNovaVisibilidade] = useState<VisibilidadeLiga | null>(null);
  const [novoNome, setNovoNome] = useState('');
  const [novaRodadaInicio, setNovaRodadaInicio] = useState<number>(rodadaAtiva);
  const [novaDuracao, setNovaDuracao] = useState<number>(Math.min(5, 38 - rodadaAtiva + 1));
  const [novoMaxMataMata, setNovoMaxMataMata] = useState<number>(8);
  const [criando, setCriando] = useState(false);
  const [erroModalCriar, setErroModalCriar] = useState<string | null>(null);

  // Modal Entrar com Código
  const [modalEntrarAberto, setModalEntrarAberto] = useState(false);
  const [codigoEntrada, setCodigoEntrada] = useState('');
  const [entrando, setEntrando] = useState(false);
  const [erroModalEntrar, setErroModalEntrar] = useState<string | null>(null);

  // Confirmação de saída
  const [confirmandoSaidaId, setConfirmandoSaidaId] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);

  // Mescla os dados locais mais recentes do usuário logado em todas as ligas
  const mesclarMembroLocal = useCallback(
    (lista: LigaItem[]): LigaItem[] => {
      return lista.map((liga) => {
        const existe = liga.membros.some((m) => m.usuarioId === membroAtual.usuarioId);
        const membrosAtualizados = existe
          ? liga.membros.map((m) =>
              m.usuarioId === membroAtual.usuarioId
                ? {
                    ...m,
                    ...membroAtual,
                    pontosPorRodada: {
                      ...m.pontosPorRodada,
                      ...membroAtual.pontosPorRodada,
                    },
                    entrouEm: m.entrouEm,
                  }
                : m
            )
          : liga.tipo === 'nacional'
            ? [...liga.membros, membroAtual]
            : liga.membros;
        return { ...liga, membros: membrosAtualizados };
      });
    },
    [membroAtual]
  );

  const carregarLigas = useCallback(async () => {
    setCarregando(true);
    try {
      const resp = await fetch(
        `/api/ligas?usuarioId=${encodeURIComponent(usuario.usuarioId)}`
      );
      if (!resp.ok) throw new Error('Falha ao buscar ligas');
      const data = (await resp.json()) as {
        ligas?: LigaItem[];
        ligasDisponiveis?: LigaItem[];
        minhasSolicitacoesPendentes?: string[];
      };
      const minhas = mesclarMembroLocal(
        data.ligas && data.ligas.length > 0
          ? data.ligas
          : [criarLigaNacionalFallback(membroAtual)]
      );
      setLigas(minhas);
      setLigasDisponiveis(
        filtrarLigasPublicasVisiveis(data.ligasDisponiveis ?? [], usuario.usuarioId)
      );
      setMinhasSolicitacoesPendentes(data.minhasSolicitacoesPendentes ?? []);
      salvarLigasLocal(usuario.usuarioId, minhas);
    } catch {
      const locais = mesclarMembroLocal(lerLigasLocal(usuario.usuarioId, membroAtual));
      setLigas(locais);
      setLigasDisponiveis([]);
      setMinhasSolicitacoesPendentes([]);
    } finally {
      setCarregando(false);
    }
  }, [usuario.usuarioId, membroAtual, mesclarMembroLocal]);

  useEffect(() => {
    void carregarLigas();
  }, [carregarLigas, versaoNotificacoes]);

  // Mantém os dados do usuário sempre atualizados nas ligas quando pontos/patrimônio mudarem
  const ligasAtualizadas = useMemo(() => mesclarMembroLocal(ligas), [ligas, mesclarMembroLocal]);
  const contagem = useMemo(() => contarLigasPorModalidade(ligasAtualizadas), [ligasAtualizadas]);

  const ligasFiltradas = useMemo(() => {
    if (filtroTipo === 'TODAS') return ligasAtualizadas;
    return ligasAtualizadas.filter((l) => l.tipo === filtroTipo);
  }, [ligasAtualizadas, filtroTipo]);

  const ligaSelecionada = useMemo(() => {
    return (
      ligasAtualizadas.find((l) => l.ligaId === ligaSelecionadaId) ??
      ligasAtualizadas[0] ??
      criarLigaNacionalFallback(membroAtual)
    );
  }, [ligasAtualizadas, ligaSelecionadaId, membroAtual]);

  const classificacaoSelecionada = useMemo(
    () => calcularClassificacaoLiga(ligaSelecionada),
    [ligaSelecionada]
  );

  const chaveMataMata = useMemo(
    () => (ligaSelecionada.tipo === 'mata_mata' ? gerarChaveMataMata(ligaSelecionada) : null),
    [ligaSelecionada]
  );

  const abrirModalCriar = (tipoInicial?: TipoLigaCriavel) => {
    const candidatos: TipoLigaCriavel[] = tipoInicial
      ? [tipoInicial, 'pontos_corridos', 'mata_mata', 'personalizada']
      : ['pontos_corridos', 'mata_mata', 'personalizada'];
    const primeiroLivre =
      candidatos.find((t) => podeParticiparDeLiga(ligasAtualizadas, t).permitido) ??
      'pontos_corridos';
    setNovoTipo(primeiroLivre);
    setNovaVisibilidade(null);
    setNovoNome('');
    setNovaRodadaInicio(rodadaAtiva);
    setNovaDuracao(Math.min(5, Math.max(1, APP_CONFIG.season.totalRounds - rodadaAtiva + 1)));
    setNovoMaxMataMata(8);
    setErroModalCriar(null);
    setModalCriarAberto(true);
  };

  const maxDuracaoDisponivel = Math.max(1, APP_CONFIG.season.totalRounds - novaRodadaInicio + 1);
  const rodadaFimPrevista =
    novoTipo === 'pontos_corridos'
      ? APP_CONFIG.season.totalRounds
      : novoTipo === 'mata_mata'
        ? Math.min(
            APP_CONFIG.season.totalRounds,
            novaRodadaInicio + Math.round(Math.log2(novoMaxMataMata)) - 1
          )
        : Math.min(
            APP_CONFIG.season.totalRounds,
            novaRodadaInicio + Math.min(novaDuracao, maxDuracaoDisponivel) - 1
          );

  const handleCriarLiga = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroModalCriar(null);
    const nomeLimpo = novoNome.trim();
    if (!novaVisibilidade) {
      setErroModalCriar('Escolha obrigatoriamente se a liga será Pública ou Privada.');
      return;
    }
    if (nomeLimpo.length < 3) {
      setErroModalCriar('O nome da liga deve ter pelo menos 3 caracteres.');
      return;
    }

    const check = podeParticiparDeLiga(ligasAtualizadas, novoTipo);
    if (!check.permitido) {
      setErroModalCriar(check.motivo ?? 'Limite de ligas atingido.');
      return;
    }

    const duracaoEfetiva =
      novoTipo === 'pontos_corridos'
        ? APP_CONFIG.season.totalRounds
        : novoTipo === 'mata_mata'
          ? Math.min(Math.round(Math.log2(novoMaxMataMata)), maxDuracaoDisponivel)
          : Math.min(Math.max(1, novaDuracao), maxDuracaoDisponivel);

    setCriando(true);
    try {
      const resp = await fetch('/api/ligas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuarioId: usuario.usuarioId,
          nome: nomeLimpo,
          tipo: novoTipo,
          visibilidade: novaVisibilidade,
          rodadaInicio: novoTipo === 'pontos_corridos' ? 1 : novaRodadaInicio,
          duracaoRodadas: duracaoEfetiva,
          maxParticipantes: novoTipo === 'mata_mata' ? novoMaxMataMata : null,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        liga?: LigaItem;
        detail?: string;
      };
      if (!resp.ok || !data.liga) {
        setErroModalCriar(data.detail ?? 'Não foi possível criar a liga.');
        return;
      }

      const novaLista = mesclarMembroLocal([...ligasAtualizadas, data.liga]);
      setLigas(novaLista);
      salvarLigasLocal(usuario.usuarioId, novaLista);
      setLigaSelecionadaId(data.liga.ligaId);
      setFiltroTipo('TODAS');
      setModalCriarAberto(false);
      onNotificar(`Liga "${data.liga.nome}" criada com sucesso! Código: ${data.liga.codigoConvite}`);
    } catch {
      // Fallback local para não travar a experiência caso o serviço local esteja offline
      const codigo = Math.random().toString(36).slice(2, 8).toUpperCase();
      const rodadaIni = novoTipo === 'pontos_corridos' ? 1 : novaRodadaInicio;
      const novaLigaLocal: LigaItem = {
        ligaId: `liga_local_${Date.now()}`,
        nome: nomeLimpo,
        tipo: novoTipo,
        visibilidade: novaVisibilidade,
        codigoConvite: codigo,
        criadorUsuarioId: usuario.usuarioId,
        rodadaInicio: rodadaIni,
        duracaoRodadas: duracaoEfetiva,
        rodadaFim: Math.min(APP_CONFIG.season.totalRounds, rodadaIni + duracaoEfetiva - 1),
        maxParticipantes: novoTipo === 'mata_mata' ? novoMaxMataMata : null,
        criadoEm: new Date().toISOString(),
        membros: [membroAtual],
        solicitacoesPendentes: [],
      };
      const novaLista = [...ligasAtualizadas, novaLigaLocal];
      setLigas(novaLista);
      salvarLigasLocal(usuario.usuarioId, novaLista);
      setLigaSelecionadaId(novaLigaLocal.ligaId);
      setFiltroTipo('TODAS');
      setModalCriarAberto(false);
      onNotificar(`Liga "${novaLigaLocal.nome}" criada! Código: ${codigo}`);
    } finally {
      setCriando(false);
    }
  };

  const handleEntrarLiga = async (opcoes: { codigoConvite?: string; ligaId?: string }) => {
    setErroModalEntrar(null);
    const cod = (opcoes.codigoConvite ?? '').trim().toUpperCase();
    const lid = (opcoes.ligaId ?? '').trim();
    if (!cod && !lid) {
      setErroModalEntrar('Digite o código de convite da liga.');
      return;
    }

    setEntrando(true);
    try {
      const resp = await fetch('/api/ligas/entrar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usuarioId: usuario.usuarioId,
          codigoConvite: cod,
          ligaId: lid,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        pendenteAprovacao?: boolean;
        ligaId?: string;
        nomeLiga?: string;
        mensagem?: string;
        liga?: LigaItem;
        detail?: string;
      };
      if (!resp.ok) {
        const msg = data.detail ?? 'Não foi possível entrar na liga.';
        setErroModalEntrar(msg);
        if (lid) onNotificar(msg, 'erro');
        return;
      }

      if (data.pendenteAprovacao) {
        if (data.ligaId) {
          setMinhasSolicitacoesPendentes((prev) =>
            prev.includes(data.ligaId!) ? prev : [...prev, data.ligaId!]
          );
        }
        setModalEntrarAberto(false);
        setCodigoEntrada('');
        onNotificar(
          data.mensagem ??
            'Solicitação enviada! Aguarde o criador da liga aprovar sua entrada.'
        );
        return;
      }

      if (!data.liga) {
        const msg = data.detail ?? 'Não foi possível entrar na liga.';
        setErroModalEntrar(msg);
        return;
      }

      const novaLista = mesclarMembroLocal([...ligasAtualizadas, data.liga]);
      setLigas(novaLista);
      setLigasDisponiveis((prev) => prev.filter((l) => l.ligaId !== data.liga!.ligaId));
      salvarLigasLocal(usuario.usuarioId, novaLista);
      setLigaSelecionadaId(data.liga.ligaId);
      setModalEntrarAberto(false);
      setCodigoEntrada('');
      onNotificar(`Você entrou na liga "${data.liga.nome}"!`);
    } catch {
      const msg = 'Não foi possível entrar na liga no momento.';
      setErroModalEntrar(msg);
      if (lid) onNotificar(msg, 'erro');
    } finally {
      setEntrando(false);
    }
  };

  const handleSolicitarEntradaPublica = async (liga: LigaItem) => {
    setSolicitandoLigaId(liga.ligaId);
    try {
      const resp = await fetch(
        `/api/ligas/${encodeURIComponent(liga.ligaId)}/solicitar?usuarioId=${encodeURIComponent(usuario.usuarioId)}`,
        { method: 'POST' }
      );
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        mensagem?: string;
        detail?: string;
      };
      if (!resp.ok) {
        onNotificar(data.detail ?? 'Não foi possível enviar a solicitação.', 'erro');
        return;
      }
      setMinhasSolicitacoesPendentes((prev) =>
        prev.includes(liga.ligaId) ? prev : [...prev, liga.ligaId]
      );
      onNotificar(
        data.mensagem ??
          `Solicitação enviada para "${liga.nome}"! Aguarde o criador aceitar.`
      );
    } catch {
      onNotificar('Não foi possível enviar a solicitação no momento.', 'erro');
    } finally {
      setSolicitandoLigaId(null);
    }
  };

  const handleCancelarSolicitacao = async (liga: LigaItem) => {
    setSolicitandoLigaId(liga.ligaId);
    try {
      const resp = await fetch(
        `/api/ligas/${encodeURIComponent(liga.ligaId)}/solicitar?usuarioId=${encodeURIComponent(usuario.usuarioId)}`,
        { method: 'DELETE' }
      );
      if (!resp.ok) {
        onNotificar('Não foi possível cancelar a solicitação.', 'erro');
        return;
      }
      setMinhasSolicitacoesPendentes((prev) => prev.filter((id) => id !== liga.ligaId));
      onNotificar(`Solicitação para "${liga.nome}" cancelada.`);
    } catch {
      onNotificar('Não foi possível cancelar a solicitação no momento.', 'erro');
    } finally {
      setSolicitandoLigaId(null);
    }
  };

  const handleResponderSolicitacao = async (
    liga: LigaItem,
    solicitante: MembroLiga,
    acao: 'aceitar' | 'recusar'
  ) => {
    const chave = `${liga.ligaId}:${solicitante.usuarioId}`;
    setRespondendoSolKey(chave);
    try {
      const resp = await fetch(
        `/api/ligas/${encodeURIComponent(liga.ligaId)}/solicitacoes/${encodeURIComponent(solicitante.usuarioId)}/responder`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            criadorUsuarioId: usuario.usuarioId,
            acao,
          }),
        }
      );
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        liga?: LigaItem;
        detail?: string;
      };
      if (!resp.ok || !data.liga) {
        onNotificar(data.detail ?? 'Não foi possível responder à solicitação.', 'erro');
        return;
      }
      const atualizadas = mesclarMembroLocal(
        ligasAtualizadas.map((l) => (l.ligaId === data.liga!.ligaId ? data.liga! : l))
      );
      setLigas(atualizadas);
      salvarLigasLocal(usuario.usuarioId, atualizadas);
      onAtualizarNotificacoes?.();
      onNotificar(
        acao === 'aceitar'
          ? `${solicitante.nomeTime} foi aceito na liga "${liga.nome}"!`
          : `Solicitação de ${solicitante.nomeTime} recusada.`
      );
    } catch {
      onNotificar('Não foi possível processar a resposta no momento.', 'erro');
    } finally {
      setRespondendoSolKey(null);
    }
  };

  const handleSairLiga = async (liga: LigaItem) => {
    if (liga.tipo === 'nacional') return;
    setSaindo(true);
    try {
      const resp = await fetch(
        `/api/ligas/${encodeURIComponent(liga.ligaId)}/sair?usuarioId=${encodeURIComponent(usuario.usuarioId)}`,
        { method: 'DELETE' }
      );
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { detail?: string };
        onNotificar(data.detail ?? 'Não foi possível sair da liga.', 'erro');
        return;
      }
      const restante = ligasAtualizadas.filter((l) => l.ligaId !== liga.ligaId);
      setLigas(restante);
      salvarLigasLocal(usuario.usuarioId, restante);
      setConfirmandoSaidaId(null);
      if (ligaSelecionadaId === liga.ligaId) {
        setLigaSelecionadaId(restante[0]?.ligaId ?? LIGA_NACIONAL_ID);
      }
      onNotificar(`Você saiu da liga "${liga.nome}".`);
      void carregarLigas();
    } catch {
      const restante = ligasAtualizadas.filter((l) => l.ligaId !== liga.ligaId);
      setLigas(restante);
      salvarLigasLocal(usuario.usuarioId, restante);
      setConfirmandoSaidaId(null);
      setLigaSelecionadaId(restante[0]?.ligaId ?? LIGA_NACIONAL_ID);
      onNotificar(`Você saiu da liga "${liga.nome}".`);
    } finally {
      setSaindo(false);
    }
  };

  const handleExcluirLiga = async (liga: LigaItem) => {
    if (liga.tipo === 'nacional' || liga.criadorUsuarioId !== usuario.usuarioId) return;
    setExcluindoLiga(true);
    try {
      const resp = await fetch(
        `/api/ligas/${encodeURIComponent(liga.ligaId)}?usuarioId=${encodeURIComponent(usuario.usuarioId)}`,
        { method: 'DELETE' }
      );
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { detail?: string };
        onNotificar(data.detail ?? 'Não foi possível excluir a liga.', 'erro');
        return;
      }
      const restante = ligasAtualizadas.filter((l) => l.ligaId !== liga.ligaId);
      setLigas(restante);
      salvarLigasLocal(usuario.usuarioId, restante);
      setLigaParaExcluir(null);
      setConfirmandoSaidaId(null);
      if (ligaSelecionadaId === liga.ligaId) {
        setLigaSelecionadaId(restante[0]?.ligaId ?? LIGA_NACIONAL_ID);
      }
      onAtualizarNotificacoes?.();
      onNotificar(`Liga "${liga.nome}" excluída com sucesso.`);
      void carregarLigas();
    } catch {
      const restante = ligasAtualizadas.filter((l) => l.ligaId !== liga.ligaId);
      setLigas(restante);
      salvarLigasLocal(usuario.usuarioId, restante);
      setLigaParaExcluir(null);
      setConfirmandoSaidaId(null);
      setLigaSelecionadaId(restante[0]?.ligaId ?? LIGA_NACIONAL_ID);
      onAtualizarNotificacoes?.();
      onNotificar(`Liga "${liga.nome}" excluída com sucesso.`);
    } finally {
      setExcluindoLiga(false);
    }
  };

  const copiarCodigo = (codigo: string) => {
    void navigator.clipboard?.writeText(codigo);
    setCodigoCopiado(codigo);
    onNotificar(`Código ${codigo} copiado!`);
    window.setTimeout(() => {
      setCodigoCopiado((atual) => (atual === codigo ? null : atual));
    }, 2000);
  };

  const podeCriarAlguma = contagem.total < LIMITE_TOTAL_LIGAS;

  return (
    <div className="space-y-5">
      {/* ================= CABEÇALHO + CONTADORES DE VAGAS (ATÉ 10 LIGAS) ================= */}
      <section className="rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950/90 via-slate-900/95 to-slate-950/95 p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
              <Users className="h-6 w-6 text-[#16E57D]" />
              Minhas Ligas
              <span className="rounded-xl bg-white/10 px-2.5 py-0.5 text-xs font-black text-amber-300 tabular-nums">
                {contagem.total} / {LIMITE_TOTAL_LIGAS}
              </span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              Você participa automaticamente da <strong>Liga Nacional</strong> e pode entrar ou
              criar até <strong>3 ligas de cada modalidade</strong> (máximo de{' '}
              <strong>{LIMITE_TOTAL_LIGAS} ligas</strong> ao mesmo tempo).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!podeCriarAlguma}
              onClick={() => {
                setCodigoEntrada('');
                setErroModalEntrar(null);
                setModalEntrarAberto(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 disabled:opacity-40 px-3.5 py-2.5 text-xs sm:text-sm font-extrabold text-white transition-colors"
            >
              <KeyRound className="h-4 w-4 text-amber-300" />
              Entrar com código
            </button>

            <button
              type="button"
              disabled={!podeCriarAlguma}
              onClick={() => abrirModalCriar()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-40 px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              Criar liga
            </button>
          </div>
        </div>

        {/* 4 cards de modalidades e limites */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 tabular-nums">
          <button
            type="button"
            onClick={() => {
              setFiltroTipo('nacional');
              setLigaSelecionadaId(LIGA_NACIONAL_ID);
            }}
            className={`rounded-2xl border p-3.5 text-left transition-all ${
              filtroTipo === 'nacional'
                ? 'border-amber-400/60 bg-amber-950/35 ring-1 ring-amber-400/40'
                : 'border-white/10 bg-black/35 hover:border-amber-400/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-300">
                <Globe className="h-4 w-4" />
                Liga Nacional
              </span>
              <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-[11px] font-black text-amber-200">
                {contagem.nacional} / 1
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-300 leading-snug">
              Automática para todos. Não conta no limite de Pontos Corridos.
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltroTipo((prev) => (prev === 'pontos_corridos' ? 'TODAS' : 'pontos_corridos'))
            }
            className={`rounded-2xl border p-3.5 text-left transition-all ${
              filtroTipo === 'pontos_corridos'
                ? 'border-emerald-400/60 bg-emerald-950/35 ring-1 ring-emerald-400/40'
                : 'border-white/10 bg-black/35 hover:border-emerald-400/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300">
                <Trophy className="h-4 w-4" />
                Pontos Corridos
              </span>
              <span className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[11px] font-black text-emerald-200">
                {contagem.pontos_corridos} / {LIMITE_POR_MODALIDADE}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-300 leading-snug">
              Classificação geral somando a pontuação da temporada.
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltroTipo((prev) => (prev === 'mata_mata' ? 'TODAS' : 'mata_mata'))
            }
            className={`rounded-2xl border p-3.5 text-left transition-all ${
              filtroTipo === 'mata_mata'
                ? 'border-rose-400/60 bg-rose-950/35 ring-1 ring-rose-400/40'
                : 'border-white/10 bg-black/35 hover:border-rose-400/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-rose-300">
                <Swords className="h-4 w-4" />
                Mata-Mata
              </span>
              <span className="rounded-lg bg-rose-500/20 px-2 py-0.5 text-[11px] font-black text-rose-200">
                {contagem.mata_mata} / {LIMITE_POR_MODALIDADE}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-300 leading-snug">
              Duelos eliminatórios. Todos começam com 0 ponto.
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltroTipo((prev) => (prev === 'personalizada' ? 'TODAS' : 'personalizada'))
            }
            className={`rounded-2xl border p-3.5 text-left transition-all ${
              filtroTipo === 'personalizada'
                ? 'border-sky-400/60 bg-sky-950/35 ring-1 ring-sky-400/40'
                : 'border-white/10 bg-black/35 hover:border-sky-400/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-sky-300">
                <CalendarRange className="h-4 w-4" />
                Personalizadas
              </span>
              <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 text-[11px] font-black text-sky-200">
                {contagem.personalizada} / {LIMITE_POR_MODALIDADE}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-300 leading-snug">
              Pontos corridos por rodadas escolhidas. Todos começam do 0.
            </p>
          </button>
        </div>
      </section>

      {/* ================= ÁREA PRINCIPAL: LISTA DE LIGAS + DETALHE/TABELA ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 items-start">
        {/* COLUNA ESQUERDA: Lista de ligas do usuário */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-white">Ligas em que você participa</h2>
              {filtroTipo !== 'TODAS' && (
                <button
                  type="button"
                  onClick={() => setFiltroTipo('TODAS')}
                  className="text-[11px] font-bold text-emerald-300 hover:underline"
                >
                  Mostrar todas
                </button>
              )}
            </div>

            {carregando ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                Carregando ligas...
              </div>
            ) : (
              <div className="space-y-2">
                {ligasFiltradas.map((liga) => {
                  const Icone = iconeTipo(liga.tipo);
                  const selecionada = liga.ligaId === ligaSelecionada.ligaId;
                  const classif = calcularClassificacaoLiga(liga);
                  const minhaLinha = classif.find(
                    (c) => c.membro.usuarioId === usuario.usuarioId
                  );

                  return (
                    <button
                      key={liga.ligaId}
                      type="button"
                      onClick={() => {
                        setLigaSelecionadaId(liga.ligaId);
                        setConfirmandoSaidaId(null);
                      }}
                      className={`w-full rounded-2xl border p-3 text-left transition-all ${
                        selecionada
                          ? 'border-[#16E57D]/70 bg-emerald-950/45 ring-1 ring-[#16E57D]/35'
                          : 'border-white/10 bg-black/30 hover:border-white/25 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-black ${estiloBadgeTipo(
                                liga.tipo
                              )}`}
                            >
                              <Icone className="h-3 w-3" />
                              {ROTULO_TIPO_LIGA[liga.tipo]}
                            </span>
                            {liga.tipo !== 'nacional' && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-black ${
                                  (liga.visibilidade ?? 'publica') === 'privada'
                                    ? 'bg-slate-700/80 text-slate-200'
                                    : 'bg-teal-500/20 text-teal-200'
                                }`}
                              >
                                {(liga.visibilidade ?? 'publica') === 'privada' ? (
                                  <>
                                    <Lock className="h-2.5 w-2.5" />
                                    Privada
                                  </>
                                ) : (
                                  <>
                                    <Globe className="h-2.5 w-2.5" />
                                    Pública
                                  </>
                                )}
                              </span>
                            )}
                            {(liga.solicitacoesPendentes?.length ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                                {liga.solicitacoesPendentes!.length}{' '}
                                {liga.solicitacoesPendentes!.length === 1 ? 'pedido' : 'pedidos'}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 truncate text-sm font-black text-white">
                            {liga.nome}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {liga.membros.length}{' '}
                            {liga.membros.length === 1 ? 'participante' : 'participantes'} •{' '}
                            {liga.tipo === 'nacional' || liga.tipo === 'pontos_corridos'
                              ? 'R1 até R38'
                              : liga.tipo === 'personalizada'
                                ? `R${liga.rodadaInicio} até R${liga.rodadaFim} (${liga.duracaoRodadas} ${
                                    liga.duracaoRodadas === 1 ? 'rodada' : 'rodadas'
                                  })`
                                : `Início R${liga.rodadaInicio} • Chave de ${liga.maxParticipantes ?? 8}`}
                          </div>
                        </div>

                        {minhaLinha && (
                          <div className="shrink-0 text-right tabular-nums">
                            <div className="text-xs font-black text-amber-300">
                              {minhaLinha.posicao}º
                            </div>
                            <div className="text-[11px] font-bold text-emerald-300">
                              {formatarPts(minhaLinha.pontosLiga)} pts
                            </div>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}

                {ligasFiltradas.length === 0 && (
                  <div className="rounded-xl border border-dashed border-white/15 bg-black/25 p-5 text-center space-y-2">
                    <p className="text-xs text-slate-400">
                      Você ainda não participa de nenhuma liga nesta modalidade.
                    </p>
                    {filtroTipo !== 'TODAS' && filtroTipo !== 'nacional' && (
                      <button
                        type="button"
                        onClick={() => abrirModalCriar(filtroTipo)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#16E57D] px-3 py-1.5 text-xs font-black text-slate-950"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Criar {ROTULO_TIPO_LIGA[filtroTipo]}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Ligas públicas disponíveis para solicitar entrada (ligas privadas nunca aparecem aqui) */}
          {ligasDisponiveis.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-teal-300" />
                  Ligas públicas
                </h3>
                <span className="text-[10px] text-slate-400">Requer aprovação</span>
              </div>

              {ligasDisponiveis.length > 4 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={buscaPublicas}
                    onChange={(e) => setBuscaPublicas(e.target.value)}
                    placeholder="Buscar liga pública..."
                    className="w-full rounded-xl border border-white/10 bg-black/40 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-2">
                {ligasDisponiveis
                  .filter((l) =>
                    buscaPublicas.trim()
                      ? normalizarTextoBusca(l.nome).includes(normalizarTextoBusca(buscaPublicas))
                      : true
                  )
                  .slice(0, 8)
                  .map((liga) => {
                    const tipoC = liga.tipo as TipoLigaCriavel;
                    const perm = podeParticiparDeLiga(ligasAtualizadas, tipoC);
                    const lotada =
                      liga.maxParticipantes !== null &&
                      liga.membros.length >= liga.maxParticipantes;
                    const jaSolicitou = minhasSolicitacoesPendentes.includes(liga.ligaId);
                    const ocupada = solicitandoLigaId === liga.ligaId;

                    return (
                      <div
                        key={`disp-${liga.ligaId}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/30 p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-black ${estiloBadgeTipo(
                                liga.tipo
                              )}`}
                            >
                              {ROTULO_TIPO_LIGA[liga.tipo]}
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded bg-teal-500/15 px-1.5 py-0.5 text-[9px] font-bold text-teal-200">
                              <Globe className="h-2.5 w-2.5" />
                              Pública
                            </span>
                          </div>
                          <div className="mt-1 truncate text-xs font-extrabold text-white">
                            {liga.nome}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {liga.membros.length}
                            {liga.maxParticipantes ? `/${liga.maxParticipantes}` : ''} times • R
                            {liga.rodadaInicio}–R{liga.rodadaFim}
                          </div>
                        </div>

                        {jaSolicitou ? (
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 text-[10px] font-black text-amber-200 ring-1 ring-amber-400/35">
                              <Clock className="h-3 w-3" />
                              Aguardando
                            </span>
                            <button
                              type="button"
                              disabled={ocupada}
                              onClick={() => void handleCancelarSolicitacao(liga)}
                              className="text-[10px] font-bold text-slate-400 hover:text-rose-300"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={ocupada || !perm.permitido || lotada}
                            onClick={() => void handleSolicitarEntradaPublica(liga)}
                            title={
                              !perm.permitido
                                ? perm.motivo
                                : lotada
                                  ? 'Liga lotada'
                                  : 'Enviar solicitação para aprovação do criador'
                            }
                            className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 px-2.5 py-1.5 text-[11px] font-black text-emerald-200 ring-1 ring-emerald-400/35"
                          >
                            {ocupada ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <UserPlus className="h-3 w-3" />
                            )}
                            {lotada ? 'Lotada' : 'Solicitar'}
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* COLUNA DIREITA: Detalhes, Classificação ou Chaveamento da Liga Selecionada */}
        <div className="lg:col-span-8 space-y-4">
          {/* Cabeçalho da liga selecionada */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black ${estiloBadgeTipo(
                      ligaSelecionada.tipo
                    )}`}
                  >
                    {ROTULO_TIPO_LIGA[ligaSelecionada.tipo]}
                  </span>
                  {ligaSelecionada.tipo === 'nacional' ? (
                    <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                      Participação automática
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black ${
                        (ligaSelecionada.visibilidade ?? 'publica') === 'privada'
                          ? 'bg-slate-700/80 text-slate-200 ring-1 ring-white/15'
                          : 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/35'
                      }`}
                    >
                      {(ligaSelecionada.visibilidade ?? 'publica') === 'privada' ? (
                        <>
                          <Lock className="h-3 w-3" />
                          Liga Privada (somente com código)
                        </>
                      ) : (
                        <>
                          <Globe className="h-3 w-3" />
                          Liga Pública (aprovação do criador)
                        </>
                      )}
                    </span>
                  )}
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  {ligaSelecionada.nome}
                </h2>
                <p className="text-xs text-slate-300">
                  {ligaSelecionada.tipo === 'nacional' &&
                    'Todos os técnicos do portal competem juntos em pontos corridos da Rodada 1 até a Rodada 38.'}
                  {ligaSelecionada.tipo === 'pontos_corridos' &&
                    'Disputa em pontos corridos somando a pontuação total dos participantes na temporada.'}
                  {ligaSelecionada.tipo === 'mata_mata' &&
                    `Confrontos eliminatórios a partir da Rodada ${ligaSelecionada.rodadaInicio} (chave de ${
                      ligaSelecionada.maxParticipantes ?? 8
                    }). A pontuação anterior não conta — todos começam com 0 ponto.`}
                  {ligaSelecionada.tipo === 'personalizada' &&
                    `Campeonato de pontos corridos válido por ${ligaSelecionada.duracaoRodadas} ${
                      ligaSelecionada.duracaoRodadas === 1 ? 'rodada' : 'rodadas'
                    } (Rodada ${ligaSelecionada.rodadaInicio} até Rodada ${
                      ligaSelecionada.rodadaFim
                    }). A pontuação anterior não conta — todos começam com 0 ponto.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {ligaSelecionada.tipo !== 'nacional' && (
                  <button
                    type="button"
                    onClick={() => copiarCodigo(ligaSelecionada.codigoConvite)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/15 hover:bg-amber-400/25 px-3 py-2 text-xs font-black text-amber-200 transition-colors"
                  >
                    {codigoCopiado === ligaSelecionada.codigoConvite ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Código: {ligaSelecionada.codigoConvite}
                      </>
                    )}
                  </button>
                )}

                {ligaSelecionada.tipo !== 'nacional' &&
                  ligaSelecionada.criadorUsuarioId === usuario.usuarioId && (
                    <button
                      type="button"
                      onClick={() => setLigaParaExcluir(ligaSelecionada)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/15 hover:bg-rose-500/30 px-3 py-2 text-xs font-black text-rose-200 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir liga
                    </button>
                  )}

                {ligaSelecionada.tipo !== 'nacional' &&
                  ligaSelecionada.criadorUsuarioId !== usuario.usuarioId &&
                  (confirmandoSaidaId === ligaSelecionada.ligaId ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={saindo}
                        onClick={() => void handleSairLiga(ligaSelecionada)}
                        className="rounded-xl bg-rose-500 hover:bg-rose-400 px-3 py-2 text-xs font-black text-white"
                      >
                        {saindo ? 'Saindo...' : 'Confirmar saída'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmandoSaidaId(null)}
                        className="rounded-xl bg-white/10 px-2.5 py-2 text-xs font-bold text-slate-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmandoSaidaId(ligaSelecionada.ligaId)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-rose-500/20 hover:text-rose-200 px-3 py-2 text-xs font-bold text-slate-300 transition-colors"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sair
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {/* PAINEL DE SOLICITAÇÕES PENDENTES (VISÍVEL SOMENTE PARA O CRIADOR DA LIGA) */}
          {ligaSelecionada.criadorUsuarioId === usuario.usuarioId &&
            (ligaSelecionada.solicitacoesPendentes?.length ?? 0) > 0 && (
              <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-950/40 to-slate-900/95 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-black text-amber-200 flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-amber-300" />
                    Solicitações pendentes ({ligaSelecionada.solicitacoesPendentes!.length})
                  </h3>
                  <span className="text-[11px] text-amber-100/80">
                    Somente você (criador) pode aceitar ou recusar novos membros
                  </span>
                </div>

                <div className="space-y-2">
                  {ligaSelecionada.solicitacoesPendentes!.map((sol) => {
                    const keyBusy = `${ligaSelecionada.ligaId}:${sol.usuarioId}`;
                    const ocupada = respondendoSolKey === keyBusy;
                    return (
                      <div
                        key={sol.usuarioId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/35 p-3"
                      >
                        <button
                          type="button"
                          onClick={() => setMembroInspecionado(sol)}
                          className="flex items-center gap-2.5 min-w-0 text-left group"
                        >
                          <TeamCrestSvg
                            modelo={sol.escudoModelo}
                            sigla={sol.siglaTime}
                            corPrimaria={sol.uniformeCorPrimaria}
                            corSecundaria={sol.uniformeCorSecundaria}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-extrabold text-white group-hover:text-emerald-300">
                              {sol.nomeTime}
                            </div>
                            <div className="truncate text-[11px] text-slate-400">
                              {sol.nome} • {formatarPts(sol.pontosTotaisTemporada)} pts •{' '}
                              {formatCurrency(sol.patrimonioAtual, true)}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={ocupada}
                            onClick={() =>
                              void handleResponderSolicitacao(ligaSelecionada, sol, 'aceitar')
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-50 px-3 py-1.5 text-xs font-black text-slate-950"
                          >
                            {ocupada ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            Aceitar
                          </button>
                          <button
                            type="button"
                            disabled={ocupada}
                            onClick={() =>
                              void handleResponderSolicitacao(ligaSelecionada, sol, 'recusar')
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-50 px-3 py-1.5 text-xs font-black text-rose-200 ring-1 ring-rose-400/35"
                          >
                            <X className="h-3.5 w-3.5" />
                            Recusar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* CHAVEAMENTO DO MATA-MATA */}
          {ligaSelecionada.tipo === 'mata_mata' && chaveMataMata && (
            <div className="rounded-2xl border border-rose-500/25 bg-slate-900/90 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Swords className="h-4 w-4 text-rose-400" />
                  Chaveamento Eliminatório (todos começam com 0 ponto)
                </h3>
                <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 ring-1 ring-rose-400/30">
                  {ligaSelecionada.membros.length} / {chaveMataMata.tamanhoChave} vagas preenchidas
                </span>
              </div>

              {chaveMataMata.campeao && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-950/60 to-emerald-950/40 p-3.5">
                  <div className="flex items-center gap-3">
                    <Crown className="h-7 w-7 text-amber-300 shrink-0" />
                    <div>
                      <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                        Campeão da Liga
                      </div>
                      <div className="text-base font-black text-white">
                        {chaveMataMata.campeao.nomeTime} ({chaveMataMata.campeao.nome})
                      </div>
                    </div>
                  </div>
                  <TeamCrestSvg
                    modelo={chaveMataMata.campeao.escudoModelo}
                    sigla={chaveMataMata.campeao.siglaTime}
                    corPrimaria={chaveMataMata.campeao.uniformeCorPrimaria}
                    corSecundaria={chaveMataMata.campeao.uniformeCorSecundaria}
                    className="h-11 w-10 shrink-0"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {chaveMataMata.fases.map((fase) => (
                  <div
                    key={`fase-${fase.indice}`}
                    className="rounded-2xl border border-white/10 bg-black/35 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <span className="text-xs font-black text-amber-300">{fase.nome}</span>
                      <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                        Rodada {fase.rodada}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {fase.confrontos.map((c) => {
                        const aVenceu =
                          c.concluido && c.vencedor?.usuarioId === c.participanteA?.usuarioId;
                        const bVenceu =
                          c.concluido && c.vencedor?.usuarioId === c.participanteB?.usuarioId;
                        return (
                          <div
                            key={c.id}
                            className="rounded-xl border border-white/10 bg-slate-950/75 p-2 space-y-1.5 text-xs"
                          >
                            {/* Time A */}
                            <div
                              className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 ${
                                aVenceu ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {c.participanteA ? (
                                  <button
                                    type="button"
                                    onClick={() => setMembroInspecionado(c.participanteA!)}
                                    className="flex items-center gap-1.5 min-w-0 text-left hover:text-emerald-300 transition-colors"
                                  >
                                    <TeamCrestSvg
                                      modelo={c.participanteA.escudoModelo}
                                      sigla={c.participanteA.siglaTime}
                                      corPrimaria={c.participanteA.uniformeCorPrimaria}
                                      corSecundaria={c.participanteA.uniformeCorSecundaria}
                                      className="h-6 w-6 shrink-0"
                                    />
                                    <span className="truncate font-bold">
                                      {c.participanteA.nomeTime}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] italic text-slate-500">
                                    Aguardando vaga
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 font-black tabular-nums">
                                {c.pontosA !== null ? formatarPts(c.pontosA) : '0,00'}
                              </span>
                            </div>

                            {/* Time B */}
                            <div
                              className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 ${
                                bVenceu ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {c.participanteB ? (
                                  <button
                                    type="button"
                                    onClick={() => setMembroInspecionado(c.participanteB!)}
                                    className="flex items-center gap-1.5 min-w-0 text-left hover:text-emerald-300 transition-colors"
                                  >
                                    <TeamCrestSvg
                                      modelo={c.participanteB.escudoModelo}
                                      sigla={c.participanteB.siglaTime}
                                      corPrimaria={c.participanteB.uniformeCorPrimaria}
                                      corSecundaria={c.participanteB.uniformeCorSecundaria}
                                      className="h-6 w-6 shrink-0"
                                    />
                                    <span className="truncate font-bold">
                                      {c.participanteB.nomeTime}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] italic text-slate-500">
                                    Aguardando vaga
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 font-black tabular-nums">
                                {c.pontosB !== null ? formatarPts(c.pontosB) : '0,00'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TABELA DE CLASSIFICAÇÃO / PARTICIPANTES */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-300" />
                {ligaSelecionada.tipo === 'mata_mata'
                  ? 'Participantes inscritos (pontuação no torneio)'
                  : 'Classificação'}
              </h3>
              {(ligaSelecionada.tipo === 'personalizada' ||
                ligaSelecionada.tipo === 'mata_mata') && (
                <span className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 ring-1 ring-sky-400/30">
                  Pontuação zerada • Valendo de R{ligaSelecionada.rodadaInicio} a R
                  {ligaSelecionada.rodadaFim}
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[460px] text-left text-xs sm:text-sm tabular-nums">
                <thead className="bg-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5 w-12 text-center">#</th>
                    <th className="px-3 py-2.5">Time</th>
                    <th className="px-3 py-2.5 text-right">Última</th>
                    <th className="px-3 py-2.5 text-right">Patrimônio</th>
                    <th className="px-3 py-2.5 text-right">Pontos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 bg-black/25">
                  {classificacaoSelecionada.map((linha) => {
                    const ehVoce = linha.membro.usuarioId === usuario.usuarioId;
                    return (
                      <tr
                        key={linha.membro.usuarioId}
                        onClick={() => setMembroInspecionado(linha.membro)}
                        className={`cursor-pointer transition-colors ${
                          ehVoce
                            ? 'bg-emerald-500/12 hover:bg-emerald-500/20'
                            : 'hover:bg-white/[0.06]'
                        }`}
                      >
                        <td className="px-3 py-2.5 text-center font-black">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs ${
                              linha.posicao === 1
                                ? 'bg-amber-400 text-slate-950'
                                : linha.posicao === 2
                                  ? 'bg-slate-300 text-slate-950'
                                  : linha.posicao === 3
                                    ? 'bg-amber-700 text-white'
                                    : 'text-slate-400'
                            }`}
                          >
                            {linha.posicao}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0 group">
                            <TeamCrestSvg
                              modelo={linha.membro.escudoModelo}
                              sigla={linha.membro.siglaTime}
                              corPrimaria={linha.membro.uniformeCorPrimaria}
                              corSecundaria={linha.membro.uniformeCorSecundaria}
                              className="h-8 w-8 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-extrabold text-white group-hover:text-emerald-300 transition-colors">
                                  {linha.membro.nomeTime}
                                </span>
                                {ehVoce && (
                                  <span className="rounded bg-[#16E57D]/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-[#16E57D]">
                                    Você
                                  </span>
                                )}
                                <Eye className="h-3.5 w-3.5 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                              </div>
                              <div className="truncate text-[11px] text-slate-400">
                                {linha.membro.nome}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-300">
                          {linha.ultimaRodadaPontos !== null
                            ? formatarPts(linha.ultimaRodadaPontos)
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-amber-300">
                          {formatCurrency(linha.membro.patrimonioAtual, true)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span className="inline-flex rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs sm:text-sm font-black text-emerald-300">
                            {formatarPts(linha.pontosLiga)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MODAL: CRIAR NOVA LIGA ================= */}
      {modalCriarAberto && (
        <div
          onClick={() => setModalCriarAberto(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-emerald-500/30 bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <Plus className="h-5 w-5 text-[#16E57D]" />
                Criar Nova Liga
              </h2>
              <button
                type="button"
                onClick={() => setModalCriarAberto(false)}
                aria-label="Fechar"
                className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCriarLiga(e)} className="space-y-4">
              {/* Seleção de modalidade */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Modalidade
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'pontos_corridos' as const,
                        titulo: 'Pontos Corridos',
                        desc: 'Temporada inteira',
                      },
                      {
                        id: 'mata_mata' as const,
                        titulo: 'Mata-Mata',
                        desc: 'Começa com 0 ponto',
                      },
                      {
                        id: 'personalizada' as const,
                        titulo: 'Personalizado',
                        desc: 'Rodadas à escolha • 0 pt',
                      },
                    ] as const
                  ).map((op) => {
                    const check = podeParticiparDeLiga(ligasAtualizadas, op.id);
                    const ativo = novoTipo === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        disabled={!check.permitido}
                        onClick={() => setNovoTipo(op.id)}
                        className={`rounded-2xl border p-3 text-left transition-all disabled:opacity-40 ${
                          ativo
                            ? 'border-[#16E57D] bg-emerald-950/55 ring-1 ring-[#16E57D]/50'
                            : 'border-white/10 bg-black/35 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black text-white">{op.titulo}</span>
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                            {contagem[op.id]}/{LIMITE_POR_MODALIDADE}
                          </span>
                        </div>
                        <div className="mt-1 text-[10px] text-slate-300">{op.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visibilidade obrigatória: Pública ou Privada */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    A liga será pública ou privada? <span className="text-rose-400">*</span>
                  </label>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${
                      novaVisibilidade
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                    }`}
                  >
                    {novaVisibilidade
                      ? novaVisibilidade === 'publica'
                        ? 'Pública'
                        : 'Privada'
                      : 'Obrigatório'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNovaVisibilidade('publica');
                      setErroModalCriar(null);
                    }}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      novaVisibilidade === 'publica'
                        ? 'border-[#16E57D] bg-emerald-950/55 ring-1 ring-[#16E57D]/50'
                        : 'border-white/15 bg-black/40 hover:border-teal-400/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black text-white">
                      <Globe className="h-3.5 w-3.5 text-teal-300" />
                      Pública
                    </div>
                    <p className="mt-1 text-[10px] text-slate-300 leading-snug">
                      Outros técnicos podem encontrar e solicitar entrada. Você aprova cada novo
                      membro.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNovaVisibilidade('privada');
                      setErroModalCriar(null);
                    }}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      novaVisibilidade === 'privada'
                        ? 'border-[#16E57D] bg-emerald-950/55 ring-1 ring-[#16E57D]/50'
                        : 'border-white/15 bg-black/40 hover:border-amber-400/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black text-white">
                      <Lock className="h-3.5 w-3.5 text-amber-300" />
                      Privada
                    </div>
                    <p className="mt-1 text-[10px] text-slate-300 leading-snug">
                      Não aparece para os demais usuários. Entrada somente com o código único da
                      liga.
                    </p>
                  </button>
                </div>
              </div>

              {/* Nome da liga */}
              <div className="space-y-1.5">
                <label
                  htmlFor="nova-liga-nome"
                  className="text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Nome da liga
                </label>
                <input
                  id="nova-liga-nome"
                  type="text"
                  maxLength={40}
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  placeholder="Ex.: Resenha da Firma 2026"
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              {/* Opções específicas de Mata-Mata */}
              {novoTipo === 'mata_mata' && (
                <div className="space-y-3 rounded-2xl border border-rose-500/25 bg-rose-950/20 p-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">
                        Rodada de início
                      </label>
                      <select
                        value={novaRodadaInicio}
                        onChange={(e) => setNovaRodadaInicio(Number(e.target.value))}
                        className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs font-bold text-white"
                      >
                        {Array.from(
                          { length: APP_CONFIG.season.totalRounds - rodadaAtiva + 1 },
                          (_, i) => rodadaAtiva + i
                        ).map((r) => (
                          <option key={r} value={r}>
                            Rodada {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">
                        Tamanho da chave
                      </label>
                      <select
                        value={novoMaxMataMata}
                        onChange={(e) => setNovoMaxMataMata(Number(e.target.value))}
                        className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs font-bold text-white"
                      >
                        <option value={4}>4 times (2 rodadas)</option>
                        <option value={8}>8 times (3 rodadas)</option>
                        <option value={16}>16 times (4 rodadas)</option>
                        <option value={32}>32 times (5 rodadas)</option>
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-rose-200/90">
                    A pontuação total anterior não conta — todos começam com{' '}
                    <strong>0,00 ponto</strong> na Rodada {novaRodadaInicio} (previsão até Rodada{' '}
                    {rodadaFimPrevista}).
                  </p>
                </div>
              )}

              {/* Opções específicas de Campeonato Personalizado */}
              {novoTipo === 'personalizada' && (
                <div className="space-y-3 rounded-2xl border border-sky-500/25 bg-sky-950/20 p-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">
                        Rodada de início
                      </label>
                      <select
                        value={novaRodadaInicio}
                        onChange={(e) => {
                          const novaIni = Number(e.target.value);
                          setNovaRodadaInicio(novaIni);
                          const maxD = Math.max(1, APP_CONFIG.season.totalRounds - novaIni + 1);
                          setNovaDuracao((prev) => Math.min(prev, maxD));
                        }}
                        className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs font-bold text-white"
                      >
                        {Array.from(
                          { length: APP_CONFIG.season.totalRounds - rodadaAtiva + 1 },
                          (_, i) => rodadaAtiva + i
                        ).map((r) => (
                          <option key={r} value={r}>
                            Rodada {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">
                        Por quantas rodadas vai valer
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={maxDuracaoDisponivel}
                        value={Math.min(novaDuracao, maxDuracaoDisponivel)}
                        onChange={(e) =>
                          setNovaDuracao(
                            Math.max(1, Math.min(maxDuracaoDisponivel, Number(e.target.value) || 1))
                          )
                        }
                        className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-xs font-bold text-white"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-sky-200/90">
                    Sempre em <strong>pontos corridos</strong>, valendo da{' '}
                    <strong>Rodada {novaRodadaInicio}</strong> até a{' '}
                    <strong>Rodada {rodadaFimPrevista}</strong>. A pontuação total anterior não
                    conta — todos começam com <strong>0,00 ponto</strong>.
                  </p>
                </div>
              )}

              {erroModalCriar && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
                  {erroModalCriar}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalCriarAberto(false)}
                  className="rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-bold text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={criando}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-50 px-5 py-2.5 text-xs font-black text-slate-950"
                >
                  {criando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Criar liga
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: ENTRAR COM CÓDIGO ================= */}
      {modalEntrarAberto && (
        <div
          onClick={() => setModalEntrarAberto(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-emerald-500/30 bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-amber-300" />
                Entrar em uma Liga
              </h2>
              <button
                type="button"
                onClick={() => setModalEntrarAberto(false)}
                aria-label="Fechar"
                className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleEntrarLiga({ codigoConvite: codigoEntrada });
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="codigo-convite-liga"
                  className="text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Código único da liga
                </label>
                <input
                  id="codigo-convite-liga"
                  type="text"
                  maxLength={12}
                  value={codigoEntrada}
                  onChange={(e) => setCodigoEntrada(e.target.value.toUpperCase())}
                  placeholder="Ex.: A7K9P2"
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-center text-base font-black tracking-widest text-amber-300 uppercase placeholder:text-slate-500 placeholder:tracking-normal focus:border-emerald-400 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400">
                  Ligas privadas entram diretamente pelo código único. Em ligas públicas, o pedido é
                  enviado para o criador aprovar.
                </p>
              </div>

              {erroModalEntrar && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
                  {erroModalEntrar}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalEntrarAberto(false)}
                  className="rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-bold text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={entrando}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-50 px-5 py-2.5 text-xs font-black text-slate-950"
                >
                  {entrando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Entrar na liga
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: CONFIRMAR EXCLUSÃO DA LIGA (CRIADOR) ================= */}
      {ligaParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-black text-white">
                  Excluir a liga &ldquo;{ligaParaExcluir.nome}&rdquo;?
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-300">
                  Esta ação é permanente e removerá a liga para todos os{' '}
                  <strong>
                    {ligaParaExcluir.membros.length}{' '}
                    {ligaParaExcluir.membros.length === 1 ? 'participante' : 'participantes'}
                  </strong>
                  , além de cancelar solicitações pendentes.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={excluindoLiga}
                onClick={() => setLigaParaExcluir(null)}
                className="rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-bold text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={excluindoLiga}
                onClick={() => void handleExcluirLiga(ligaParaExcluir)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-5 py-2.5 text-xs font-black text-white"
              >
                {excluindoLiga ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Sim, excluir liga
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: HISTÓRICO E ESCALAÇÃO DE OUTRO TIME ================= */}
      {membroInspecionado && (
        <OpponentTeamModal
          membro={membroInspecionado}
          usuarioLogadoId={usuario.usuarioId}
          rodadaAtual={rodadaAtual}
          rodadasReveladas={rodadasReveladas}
          clubesPorId={clubesPorId}
          jogadoresPorId={jogadoresPorId}
          tecnicosPorId={tecnicosPorId}
          onAbrirFichaJogador={onAbrirFichaJogador}
          onAbrirFichaTecnico={onAbrirFichaTecnico}
          onClose={() => setMembroInspecionado(null)}
        />
      )}
    </div>
  );
}
