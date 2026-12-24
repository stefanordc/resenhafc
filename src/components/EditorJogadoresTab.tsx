import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  HeartPulse,
  Loader2,
  Lock,
  PencilLine,
  RotateCcw,
  Search,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { Clube, JogadorCatalogo, PosicaoDetalhada, TecnicoCatalogo } from '../engine';
import {
  OPCOES_POSICAO_BASE,
  normalizarTextoBusca,
  ordenarOpcoesPorSugestao,
  sugerirOrdemPosicoesEmMassa,
  type RegistroIndisponibilidade,
  type StatusDisponibilidade,
} from '../engine/editorHelpers';
import { PersonAvatar, PosicaoBadge } from './BrandMark';
import {
  construirCaminhoAba,
  navegarParaCaminho,
  obterPathnameAtual,
  parsearRota,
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

type SubAbaEditor = 'disponibilidade' | 'jogador_posicao';
type FiltroStatusDisp = 'TODOS' | 'INDISPONIVEIS' | 'suspenso' | 'lesionado' | 'disponivel';
type FiltroPosicaoEditor = 'TODOS' | PosicaoDetalhada | 'TEC';
type ItemEdicao =
  | { tipo: 'jogador'; dado: JogadorCatalogo }
  | { tipo: 'tecnico'; dado: TecnicoCatalogo };

interface EditorJogadoresTabProps {
  jogadores: JogadorCatalogo[];
  tecnicos: TecnicoCatalogo[];
  clubes: Clube[];
  clubesPorId: Map<number, Clube>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  edicoesSalvas: Record<number, EdicaoJogador>;
  edicoesTecnicosSalvas: Record<number, EdicaoTecnico>;
  rodadaAtual: number;
  rodadaDisponibilidade: number;
  indisponiveisPorJogador: Record<number, RegistroIndisponibilidade>;
  carregandoDisponibilidade?: boolean;
  apiConectada: boolean;
  onTrocarRodadaDisponibilidade: (rodada: number) => void;
  onAtualizarDisponibilidade: (
    rodada: number,
    idsJogadores: number[],
    status: StatusDisponibilidade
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
  jogadores,
  tecnicos,
  clubes,
  clubesPorId,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  edicoesSalvas,
  edicoesTecnicosSalvas,
  rodadaAtual,
  rodadaDisponibilidade,
  indisponiveisPorJogador,
  carregandoDisponibilidade = false,
  apiConectada,
  onTrocarRodadaDisponibilidade,
  onAtualizarDisponibilidade,
  onSalvarEdicao,
  onSalvarEdicaoTecnico,
  onSalvarPosicaoEmMassa,
  onRestaurarEdicao,
  onRestaurarEdicaoTecnico,
  onReconectarApi,
}: EditorJogadoresTabProps) {
  // Aba padrão ao abrir a página Editar: Disponibilidade (sincronizada com a URL)
  const [subAba, setSubAba] = useState<SubAbaEditor>(
    () => parsearRota(obterPathnameAtual()).subAbaEditor ?? 'disponibilidade'
  );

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

  const obterClubesDoJogador = (j: JogadorCatalogo): number[] => {
    if (j.clubesTemporada && j.clubesTemporada.length > 0) {
      return j.clubesTemporada;
    }
    return [clubesAtuaisJogadores[j.id] ?? j.idClubeInicial];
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
      {/* Navegação das 2 sub-abas da página Editar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/90 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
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
    </div>
  );
}
