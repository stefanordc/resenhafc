import { useEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import {
  ArrowDownUp,
  Ban,
  Filter,
  GripVertical,
  HeartPulse,
  Lock,
  Search,
  UserCheck,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  calcularMetaValorizacao,
  type Clube,
  type Escalacao,
  type JogadorCatalogo,
  type Posicao,
  type PosicaoDetalhada,
  type ProximoConfronto,
  type TecnicoCatalogo,
} from '../engine';
import {
  normalizarTextoBusca,
  type RegistroIndisponibilidade,
} from '../engine/editorHelpers';
import { ClubBadge, PersonAvatar, PosicaoBadge, VariacaoBadge } from './BrandMark';

export type FiltroPosicaoMercado = 'TODOS' | Posicao | 'LAT' | 'TEC';
type OrdenacaoMercado = 'preco_desc' | 'preco_asc' | 'meta_asc' | 'media_desc' | 'nome_asc';

interface MarketPanelProps {
  confirmada: boolean;
  mercadoFechado?: boolean;
  modoReserva: boolean;
  filtroPosicao: FiltroPosicaoMercado;
  tetoPrecoInicial?: number;
  caixa: number;
  escalacao: Escalacao;
  kValorizacao: number;
  clubes: Clube[];
  clubesPorId: Map<number, Clube>;
  proximosConfrontos: Map<number, ProximoConfronto>;
  jogadores: JogadorCatalogo[];
  tecnicos: TecnicoCatalogo[];
  precosJogadores: Record<number, number>;
  precosTecnicos: Record<number, number>;
  ultimasVariacoesJogadores: Record<number, number>;
  ultimasVariacoesTecnicos: Record<number, number>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  mediasReveladasJogadores: Record<number, number>;
  mediasReveladasTecnicos: Record<number, number>;
  indisponiveisPorJogador?: Record<number, RegistroIndisponibilidade>;
  onMudarFiltroPosicao: (f: FiltroPosicaoMercado) => void;
  onMudarModoReserva: (v: boolean) => void;
  onEscalarJogador: (idJogador: number, comoReserva: boolean) => void;
  onRemoverJogador: (idJogador: number) => void;
  onEscalarTecnico: (idTecnico: number) => void;
  onRemoverTecnico: () => void;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
}

const OVERSCAN = 5;

interface ItemLista {
  tipo: 'jogador' | 'tecnico';
  id: number;
  nome: string;
  urlFoto: string | null;
  posicao: Posicao | 'TEC';
  posicaoExibida: PosicaoDetalhada | 'TEC';
  idClube: number;
  preco: number;
  meta: number;
  variacao: number;
  mediaExibida: number;
}

export function MarketPanel({
  confirmada: _confirmada,
  mercadoFechado = false,
  modoReserva,
  filtroPosicao,
  tetoPrecoInicial,
  caixa,
  escalacao,
  kValorizacao,
  clubes,
  clubesPorId,
  proximosConfrontos,
  jogadores,
  tecnicos,
  precosJogadores,
  precosTecnicos,
  ultimasVariacoesJogadores,
  ultimasVariacoesTecnicos,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  mediasReveladasJogadores,
  mediasReveladasTecnicos,
  indisponiveisPorJogador,
  onMudarFiltroPosicao,
  onMudarModoReserva,
  onEscalarJogador,
  onRemoverJogador,
  onEscalarTecnico,
  onRemoverTecnico,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
}: MarketPanelProps) {
  const [busca, setBusca] = useState('');
  const [filtroClube, setFiltroClube] = useState<number>(0);
  const [precoMax, setPrecoMax] = useState<string>(
    tetoPrecoInicial !== undefined ? String(tetoPrecoInicial) : ''
  );
  const [soCabeNoCaixa, setSoCabeNoCaixa] = useState(false);
  const [ordenacao, setOrdenacao] = useState<OrdenacaoMercado>('preco_desc');
  const [scrollTop, setScrollTop] = useState(0);
  const [listMetrics, setListMetrics] = useState({ width: 420, height: 540, rootFont: 16 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Mede altura/largura reais da lista e escala da fonte (do celular 320px até TVs 4K)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const atualizarMetricas = () => {
      const rootFont = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
      setListMetrics({
        width: el.clientWidth || 420,
        height: el.clientHeight || 540,
        rootFont,
      });
    };

    atualizarMetricas();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(atualizarMetricas);
      observer.observe(el);
      window.addEventListener('resize', atualizarMetricas);
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', atualizarMetricas);
      };
    }

    window.addEventListener('resize', atualizarMetricas);
    return () => window.removeEventListener('resize', atualizarMetricas);
  }, []);

  const itemHeight = useMemo(() => {
    const scale = listMetrics.rootFont / 16;
    const base = listMetrics.width < 390 ? 128 : listMetrics.width < 480 ? 120 : 114;
    return Math.round(base * scale);
  }, [listMetrics.width, listMetrics.rootFont]);

  // Sincroniza quando o usuário clica num slot de reserva com teto específico
  const tetoNumerico = useMemo(() => {
    if (precoMax.trim() !== '') {
      const n = Number(precoMax.replace(',', '.'));
      return Number.isFinite(n) && n > 0 ? n : undefined;
    }
    return modoReserva ? tetoPrecoInicial : undefined;
  }, [precoMax, modoReserva, tetoPrecoInicial]);

  const titularesSet = useMemo(() => new Set(escalacao.titulares), [escalacao.titulares]);
  const reservasSet = useMemo(
    () =>
      new Set(
        Object.values(escalacao.reservas).filter((x): x is number => typeof x === 'number')
      ),
    [escalacao.reservas]
  );

  const formacaoCfg = FORMACOES[escalacao.formacao];
  const vagasOcupadasPorPos = useMemo(() => {
    const map: Record<Posicao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
    const jogMap = new Map(jogadores.map((j) => [j.id, j.posicao]));
    for (const id of escalacao.titulares) {
      const p = jogMap.get(id);
      if (p) map[p] += 1;
    }
    return map;
  }, [escalacao.titulares, jogadores]);

  const itensFiltrados = useMemo<ItemLista[]>(() => {
    const termo = normalizarTextoBusca(busca);
    const lista: ItemLista[] = [];

    if (filtroPosicao !== 'TEC') {
      for (const j of jogadores) {
        const posDetalhada = j.posicaoDetalhada ?? j.posicao;
        if (filtroPosicao === 'LAT') {
          if (posDetalhada !== 'LAT') continue;
        } else if (filtroPosicao !== 'TODOS' && j.posicao !== filtroPosicao) {
          continue;
        }
        const idClube = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
        if (filtroClube !== 0 && idClube !== filtroClube) continue;
        const preco = precosJogadores[j.id] ?? j.precoInicial;
        if (tetoNumerico !== undefined && preco > tetoNumerico + 0.001) continue;
        if (soCabeNoCaixa && !modoReserva && !titularesSet.has(j.id) && preco > caixa + 0.001) {
          continue;
        }
        const nomeClube = clubesPorId.get(idClube)?.nome ?? '';
        if (
          termo &&
          !normalizarTextoBusca(j.nome).includes(termo) &&
          !normalizarTextoBusca(j.nomeOriginal ?? '').includes(termo) &&
          !normalizarTextoBusca(nomeClube).includes(termo)
        ) {
          continue;
        }
        const mediaExibida =
          mediasReveladasJogadores[j.id] ?? j.origemPreco.mediaBruta ?? 0;

        lista.push({
          tipo: 'jogador',
          id: j.id,
          nome: j.nome,
          urlFoto: j.urlFoto,
          posicao: j.posicao,
          posicaoExibida: j.posicaoDetalhada ?? j.posicao,
          idClube,
          preco,
          meta: calcularMetaValorizacao(preco, kValorizacao),
          variacao: ultimasVariacoesJogadores[j.id] ?? 0,
          mediaExibida,
        });
      }
    }

    if (!modoReserva && (filtroPosicao === 'TODOS' || filtroPosicao === 'TEC')) {
      for (const t of tecnicos) {
        const idClube = clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial;
        if (filtroClube !== 0 && idClube !== filtroClube) continue;
        const preco = precosTecnicos[t.id] ?? t.precoInicial;
        if (tetoNumerico !== undefined && preco > tetoNumerico + 0.001) continue;
        if (soCabeNoCaixa && escalacao.idTecnico !== t.id && preco > caixa + 0.001) {
          continue;
        }
        const nomeClube = clubesPorId.get(idClube)?.nome ?? '';
        if (
          termo &&
          !normalizarTextoBusca(t.nome).includes(termo) &&
          !normalizarTextoBusca(t.nomeOriginal ?? '').includes(termo) &&
          !normalizarTextoBusca(nomeClube).includes(termo)
        ) {
          continue;
        }
        const mediaExibida =
          mediasReveladasTecnicos[t.id] ?? t.origemPreco.mediaBruta ?? 0;

        lista.push({
          tipo: 'tecnico',
          id: t.id,
          nome: t.nome,
          urlFoto: t.urlFoto,
          posicao: 'TEC',
          posicaoExibida: 'TEC',
          idClube,
          preco,
          meta: calcularMetaValorizacao(preco, kValorizacao),
          variacao: ultimasVariacoesTecnicos[t.id] ?? 0,
          mediaExibida,
        });
      }
    }

    lista.sort((a, b) => {
      switch (ordenacao) {
        case 'preco_desc':
          return b.preco - a.preco || a.nome.localeCompare(b.nome, 'pt-BR');
        case 'preco_asc':
          return a.preco - b.preco || a.nome.localeCompare(b.nome, 'pt-BR');
        case 'meta_asc':
          return a.meta - b.meta || b.mediaExibida - a.mediaExibida;
        case 'media_desc':
          return b.mediaExibida - a.mediaExibida || b.preco - a.preco;
        case 'nome_asc':
          return a.nome.localeCompare(b.nome, 'pt-BR');
      }
    });

    return lista;
  }, [
    busca,
    filtroPosicao,
    filtroClube,
    tetoNumerico,
    soCabeNoCaixa,
    modoReserva,
    caixa,
    ordenacao,
    jogadores,
    tecnicos,
    clubesAtuaisJogadores,
    clubesAtuaisTecnicos,
    precosJogadores,
    precosTecnicos,
    ultimasVariacoesJogadores,
    ultimasVariacoesTecnicos,
    mediasReveladasJogadores,
    mediasReveladasTecnicos,
    clubesPorId,
    kValorizacao,
    titularesSet,
    escalacao.idTecnico,
  ]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  const totalHeight = itensFiltrados.length * itemHeight;
  const startIdx = Math.max(0, Math.floor(scrollTop / itemHeight) - OVERSCAN);
  const visibleCount = Math.ceil(listMetrics.height / itemHeight) + OVERSCAN * 2;
  const endIdx = Math.min(itensFiltrados.length, startIdx + visibleCount);
  const itensVisiveis = itensFiltrados.slice(startIdx, endIdx);

  const tabsPosicao: Array<{ id: FiltroPosicaoMercado; label: string }> = [
    { id: 'TODOS', label: 'Todos' },
    { id: 'GOL', label: 'GOL' },
    { id: 'LAT', label: 'LAT' },
    { id: 'DEF', label: 'DEF' },
    { id: 'MEI', label: 'MEI' },
    { id: 'ATA', label: 'ATA' },
    ...(!modoReserva ? [{ id: 'TEC' as const, label: 'TEC' }] : []),
  ];

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 sm:p-4 flex flex-col gap-3">
      {/* Cabeçalho e modo titular/reserva */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Filter className="h-4 w-4 text-amber-300" />
            Mercado
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold text-slate-300 tabular-nums">
              {itensFiltrados.length}
            </span>
          </h2>
          {modoReserva && (
            <p className="text-xs text-emerald-300">
              Escolhendo <strong>reserva</strong> (não gasta caixa
              {tetoNumerico !== undefined ? `, até ${formatCurrency(tetoNumerico, true)}` : ''})
            </p>
          )}
        </div>

        <div className="inline-flex rounded-xl bg-black/40 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => onMudarModoReserva(false)}
            className={`rounded-lg px-2.5 py-1 transition-colors ${
              !modoReserva ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Titulares
          </button>
          <button
            type="button"
            onClick={() => {
              if (filtroPosicao === 'TEC') onMudarFiltroPosicao('TODOS');
              onMudarModoReserva(true);
            }}
            className={`rounded-lg px-2.5 py-1 transition-colors ${
              modoReserva ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Reservas
          </button>
        </div>
      </div>

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            if (containerRef.current) containerRef.current.scrollTop = 0;
            setScrollTop(0);
          }}
          placeholder="Buscar por jogador, técnico ou clube..."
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

      {/* Filtros de posição */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {tabsPosicao.map((tab) => {
          const ativo = filtroPosicao === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onMudarFiltroPosicao(tab.id);
                if (containerRef.current) containerRef.current.scrollTop = 0;
                setScrollTop(0);
              }}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                ativo
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/15'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filtros secundários: Clube, Preço máx, Ordenação, Cabe no caixa */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <select
          value={filtroClube}
          onChange={(e) => setFiltroClube(Number(e.target.value))}
          aria-label="Filtrar por clube"
          className="rounded-xl border border-white/10 bg-black/45 px-2.5 py-2 text-xs font-semibold text-slate-100 focus:border-emerald-400 focus:outline-none"
        >
          <option value={0}>Todos os clubes</option>
          {clubes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>

        <div className="relative">
          <input
            type="number"
            min="1"
            step="0.5"
            value={precoMax}
            onChange={(e) => setPrecoMax(e.target.value)}
            placeholder={`Preço máx (${APP_CONFIG.currency.symbol})`}
            className="w-full rounded-xl border border-white/10 bg-black/45 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none tabular-nums"
          />
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5">
          <ArrowDownUp className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <select
            value={ordenacao}
            onChange={(e) => setOrdenacao(e.target.value as OrdenacaoMercado)}
            aria-label="Ordenar mercado"
            className="w-full rounded-xl border border-white/10 bg-black/45 px-2 py-2 text-xs font-semibold text-slate-100 focus:border-emerald-400 focus:outline-none"
          >
            <option value="preco_desc">Maior preço</option>
            <option value="preco_asc">Menor preço</option>
            <option value="meta_asc">Menor meta</option>
            <option value="media_desc">Maior média</option>
            <option value="nome_asc">Nome (A-Z)</option>
          </select>
        </div>
      </div>

      {!modoReserva && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setSoCabeNoCaixa((v) => !v);
              if (containerRef.current) containerRef.current.scrollTop = 0;
              setScrollTop(0);
            }}
            aria-pressed={soCabeNoCaixa}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition-all ${
              soCabeNoCaixa
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 shadow-sm'
                : 'border-white/15 bg-black/40 text-slate-200 hover:border-emerald-400/40 hover:text-white'
            }`}
          >
            <Wallet
              className={`h-3.5 w-3.5 shrink-0 ${
                soCabeNoCaixa ? 'text-emerald-300' : 'text-amber-300'
              }`}
            />
            <span>Apenas no meu orçamento ({formatCurrency(caixa, true)})</span>
            <span
              className={`ml-1 inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                soCabeNoCaixa ? 'bg-emerald-400 justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <span className="h-3 w-3 rounded-full bg-slate-950" />
            </span>
          </button>
        </div>
      )}

      {/* Lista virtualizada */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="relative h-[58dvh] min-h-[340px] max-h-[700px] lg:h-[calc(100dvh-23rem)] lg:min-h-[430px] lg:max-h-[820px] 3xl:h-[calc(100dvh-21rem)] 3xl:max-h-[1120px] overflow-y-auto rounded-xl border border-white/10 bg-black/30"
      >
        {itensFiltrados.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-slate-400">
            Nenhum jogador encontrado com esses filtros.
          </div>
        ) : (
          <div style={{ height: totalHeight, position: 'relative' }}>
            {itensVisiveis.map((item, idx) => {
              const absoluteIndex = startIdx + idx;
              const clube = clubesPorId.get(item.idClube);
              const confronto = proximosConfrontos.get(item.idClube);
              const ehTitular = item.tipo === 'jogador' && titularesSet.has(item.id);
              const ehReserva = item.tipo === 'jogador' && reservasSet.has(item.id);
              const ehTecAtual = item.tipo === 'tecnico' && escalacao.idTecnico === item.id;
              const jaNoTime = ehTitular || ehReserva || ehTecAtual;
              const indisp =
                item.tipo === 'jogador' ? indisponiveisPorJogador?.[item.id] : undefined;
              const foraDoOrcamento =
                !jaNoTime &&
                !indisp &&
                (!modoReserva
                  ? item.preco > caixa + 0.001
                  : tetoPrecoInicial !== undefined && item.preco > tetoPrecoInicial + 0.001);

              const vagasCheias =
                item.tipo === 'jogador' &&
                !modoReserva &&
                !ehTitular &&
                vagasOcupadasPorPos[item.posicao as Posicao] >=
                  formacaoCfg.vagas[item.posicao as Posicao];

              return (
                <div
                  key={`${item.tipo}-${item.id}`}
                  draggable={!mercadoFechado && !jaNoTime && !indisp && !foraDoOrcamento}
                  onDragStart={(e) => {
                    if (mercadoFechado || indisp || foraDoOrcamento) return;
                    e.dataTransfer.setData('text/resenha-tipo', item.tipo);
                    e.dataTransfer.setData('text/resenha-id', String(item.id));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  style={{
                    position: 'absolute',
                    top: absoluteIndex * itemHeight,
                    left: 0,
                    right: 0,
                    height: itemHeight,
                  }}
                  className="px-1.5 sm:px-2 py-1"
                >
                  <div
                    className={`flex h-full items-center justify-between gap-1.5 sm:gap-2 rounded-xl border px-2 sm:px-2.5 transition-all ${
                      indisp
                        ? indisp.status === 'suspenso'
                          ? 'border-amber-400/35 bg-amber-950/20 opacity-85'
                          : 'border-rose-500/35 bg-rose-950/20 opacity-85'
                        : foraDoOrcamento
                          ? 'border-white/5 bg-slate-900/50 grayscale opacity-55'
                          : jaNoTime
                            ? 'border-emerald-500/40 bg-emerald-950/50'
                            : 'border-white/5 bg-slate-900/90 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                      {!mercadoFechado && !jaNoTime && !indisp && !foraDoOrcamento && (
                        <GripVertical className="hidden lg:block h-4 w-4 shrink-0 text-slate-600 cursor-grab" />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          item.tipo === 'jogador'
                            ? onAbrirFichaJogador(item.id)
                            : onAbrirFichaTecnico(item.id)
                        }
                        className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 text-left group rounded-lg"
                      >
                        <PersonAvatar
                          nome={item.nome}
                          urlFoto={item.urlFoto}
                          clube={clube}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <PosicaoBadge pos={item.posicaoExibida} />
                            <span className="truncate text-xs xs:text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">
                              {item.nome}
                            </span>
                            {indisp && (
                              <span
                                className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase ${
                                  indisp.status === 'suspenso'
                                    ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40'
                                    : 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                                }`}
                              >
                                {indisp.status === 'suspenso' ? (
                                  <Ban className="h-2.5 w-2.5" />
                                ) : (
                                  <HeartPulse className="h-2.5 w-2.5" />
                                )}
                                {indisp.status === 'suspenso' ? 'Suspenso' : 'Lesionado'}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-400">
                            <span>Clube:</span>
                            <ClubBadge clube={clube} size="xs" />
                            <span className="truncate font-bold text-white">
                              {clube?.nome}
                            </span>
                          </div>
                          {confronto && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] sm:text-[11px] text-slate-400">
                              <span className="truncate">
                                Adversário:{' '}
                                <strong className="font-bold text-amber-200">
                                  {confronto.adversario.nome}
                                </strong>
                              </span>
                              <span className="shrink-0">
                                Local:{' '}
                                <strong className="font-bold text-emerald-300">
                                  {confronto.mando === 'C' ? 'Casa' : 'Fora'}
                                </strong>
                              </span>
                            </div>
                          )}
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] sm:text-[11px] text-slate-400 tabular-nums">
                            <span className="text-emerald-300/90 font-semibold">
                              Meta {item.meta.toFixed(2).replace('.', ',')}
                            </span>
                            {item.mediaExibida > 0 && (
                              <>
                                <span>•</span>
                                <span>Méd {item.mediaExibida.toFixed(2).replace('.', ',')}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <div
                          className={`text-xs xs:text-sm font-black ${
                            foraDoOrcamento ? 'text-slate-400' : 'text-amber-300'
                          }`}
                        >
                          {item.preco.toFixed(2).replace('.', ',')}
                        </div>
                        <VariacaoBadge valor={item.variacao} />
                      </div>

                      <div>
                        {mercadoFechado ? (
                          <span className="inline-flex items-center justify-center gap-1 min-h-[38px] rounded-lg bg-rose-500/15 px-2.5 py-2 text-[11px] font-black text-rose-200 ring-1 ring-rose-400/35 select-none">
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span className="hidden sm:inline">Fechado</span>
                          </span>
                        ) : jaNoTime ? (
                          <button
                            type="button"
                            onClick={() =>
                              item.tipo === 'jogador'
                                ? onRemoverJogador(item.id)
                                : onRemoverTecnico()
                            }
                            aria-label={`Vender ${item.nome}`}
                            className="inline-flex items-center justify-center gap-1 min-h-[38px] min-w-[38px] rounded-lg bg-rose-500/20 px-2.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                          >
                            <UserCheck className="h-3.5 w-3.5 shrink-0" />
                            <span className="hidden sm:inline">Vender</span>
                          </button>
                        ) : indisp ? (
                          <span
                            title={`Indisponível para a próxima rodada (${indisp.status === 'suspenso' ? 'Suspenso' : 'Lesionado'})`}
                            className={`inline-flex items-center justify-center gap-1 min-h-[38px] rounded-lg px-2.5 py-2 text-[11px] font-black select-none ${
                              indisp.status === 'suspenso'
                                ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35'
                                : 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/35'
                            }`}
                          >
                            {indisp.status === 'suspenso' ? (
                              <Ban className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <HeartPulse className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="hidden sm:inline">
                              {indisp.status === 'suspenso' ? 'Suspenso' : 'Lesionado'}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={vagasCheias || foraDoOrcamento}
                            onClick={() =>
                              item.tipo === 'jogador'
                                ? onEscalarJogador(item.id, modoReserva)
                                : onEscalarTecnico(item.id)
                            }
                            aria-label={`Escalar ${item.nome}`}
                            title={
                              foraDoOrcamento
                                ? `Fora do orçamento (faltam ${formatCurrency(Math.max(0, item.preco - caixa), true)})`
                                : vagasCheias
                                  ? 'Vagas da posição preenchidas'
                                  : 'Escalar'
                            }
                            className="inline-flex items-center justify-center gap-1 min-h-[38px] min-w-[38px] rounded-lg bg-emerald-500 px-2.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed transition-transform active:scale-95"
                          >
                            <UserPlus className="h-3.5 w-3.5 shrink-0" />
                            <span className="hidden sm:inline">
                              {modoReserva ? 'Banco' : 'Escalar'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
