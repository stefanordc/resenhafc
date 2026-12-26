import type {
  HistoricoBasePreco,
  JogadorCatalogo,
  PartidaAgenda,
  Posicao,
  PosicaoDetalhada,
  ResumoTemporadaHistorica,
} from './types';

export type StatusDisponibilidade = 'disponivel' | 'suspenso' | 'lesionado';
export type StatusIndisponivel = 'suspenso' | 'lesionado';
export type TipoTransferenciaMercado = 'nacional' | 'vendido';

export interface RegistroIndisponibilidade {
  idJogador: number;
  rodada: number;
  status: StatusIndisponivel;
  motivo?: string | null;
  atualizadoEm?: string | null;
}

export interface JogadorSnapshotTransferencia {
  id: number;
  nome: string;
  posicao: Posicao;
  urlFoto?: string | null;
  idClubeOrigem?: number | null;
  nomeClubeOrigem?: string | null;
  paisClubeOrigem?: string | null;
  urlEscudoClubeOrigem?: string | null;
  precoInicial: number;
  origemPreco?: HistoricoBasePreco;
  resumoHistorico?: {
    campeonatoBase?: string | null;
    fatorLiga?: number;
    gols?: number;
    assistencias?: number;
    desarmes?: number;
    minutos?: number;
  };
  historico?: ResumoTemporadaHistorica[];
}

export interface TransferenciaMercadoRegistro {
  idTransferencia: string;
  temporada: number;
  rodadaEfetiva: number;
  idJogador: number;
  idClubeOrigem: number | null;
  tipo: TipoTransferenciaMercado;
  idClubeDestino: number | null;
  ativo: boolean;
  criadoEm?: string | null;
  canceladoEm?: string | null;
  jogadorSnapshot?: JogadorSnapshotTransferencia | null;
}

/**
 * Incorpora ao catálogo da temporada jogadores contratados de clubes externos
 * (de qualquer país/liga cadastrada) por meio de transferências ativas do Mercado,
 * já com a precificação inicial calculada com base no histórico do jogador.
 */
export function incorporarJogadoresImportadosNoCatalogo(params: {
  jogadoresBase: JogadorCatalogo[];
  transferencias: TransferenciaMercadoRegistro[];
  rodadaAtual: number;
}): {
  jogadoresCompletos: JogadorCatalogo[];
  precosImportados: Record<number, number>;
} {
  const { jogadoresBase, transferencias, rodadaAtual } = params;
  const existentes = new Set(jogadoresBase.map((j) => j.id));
  const extras: JogadorCatalogo[] = [];
  const precosImportados: Record<number, number> = {};

  const ativasOrdenadas = [...transferencias]
    .filter((t) => t.ativo && t.rodadaEfetiva <= rodadaAtual)
    .sort((a, b) => {
      if (a.rodadaEfetiva !== b.rodadaEfetiva) return a.rodadaEfetiva - b.rodadaEfetiva;
      return (a.criadoEm ?? '').localeCompare(b.criadoEm ?? '');
    });

  const porIdExtra = new Map<number, JogadorCatalogo>();
  for (const tr of ativasOrdenadas) {
    if (existentes.has(tr.idJogador)) continue;
    if (tr.tipo === 'vendido') {
      porIdExtra.delete(tr.idJogador);
      delete precosImportados[tr.idJogador];
      continue;
    }
    if (tr.tipo === 'nacional' && tr.idClubeDestino !== null && tr.jogadorSnapshot) {
      const snap = tr.jogadorSnapshot;
      const preco =
        typeof snap.precoInicial === 'number' && Number.isFinite(snap.precoInicial)
          ? snap.precoInicial
          : 5.08;
      const pos: Posicao =
        snap.posicao === 'GOL' || snap.posicao === 'DEF' || snap.posicao === 'MEI' || snap.posicao === 'ATA'
          ? snap.posicao
          : 'MEI';
      const existenteExtra = porIdExtra.get(tr.idJogador);
      const clubesTemp = existenteExtra?.clubesTemporada
        ? Array.from(new Set([...existenteExtra.clubesTemporada, tr.idClubeDestino]))
        : [tr.idClubeDestino];
      porIdExtra.set(tr.idJogador, {
        id: tr.idJogador,
        nome: snap.nome || `Jogador #${tr.idJogador}`,
        nomeOriginal: snap.nome || `Jogador #${tr.idJogador}`,
        posicao: pos,
        posicaoOriginal: pos,
        posicaoDetalhada: pos,
        idClubeInicial: tr.idClubeDestino,
        clubesTemporada: clubesTemp,
        urlFoto: snap.urlFoto ?? null,
        precoInicial: preco,
        origemPreco: snap.origemPreco ?? {
          origem: 'sem_historico',
          temporadaUsada: null,
          jogos: 0,
          somaPontosBruta: 0,
          mediaBruta: null,
          notaAjustada: null,
          percentil: 0.35,
        },
        historico: snap.historico ?? [],
      });
      precosImportados[tr.idJogador] = preco;
    }
  }

  for (const jog of porIdExtra.values()) {
    extras.push(jog);
  }

  if (extras.length === 0) {
    return { jogadoresCompletos: jogadoresBase, precosImportados };
  }

  return {
    jogadoresCompletos: [...jogadoresBase, ...extras].sort((a, b) =>
      a.nome.localeCompare(b.nome, 'pt-BR')
    ),
    precosImportados,
  };
}

export interface ResultadoTransferenciasMercado {
  clubesEfetivosJogadores: Record<number, number>;
  jogadoresVendidosSet: Set<number>;
  transferenciaAtivaPorJogador: Record<number, TransferenciaMercadoRegistro>;
}

/**
 * Aplica as transferências manuais do Mercado (somente ativas e vigentes até `rodadaAtual`)
 * sobre o mapa de clubes atuais dos jogadores:
 * - Transferência nacional: muda o jogador imediatamente para o novo clube a partir de `rodadaEfetiva`,
 *   preservando integralmente estatísticas, pontos e o clube de origem nos jogos anteriores.
 * - Vendido (exterior / saiu do campeonato): marca o jogador em `jogadoresVendidosSet` para removê-lo
 *   do elenco ativo e do mercado de escalação, mantendo foto, histórico e pontuação intactos.
 * - Cancelar uma transferência (`ativo = false`) reverte automaticamente o jogador para o clube anterior.
 */
export function aplicarTransferenciasMercado(params: {
  clubesBaseJogadores: Record<number, number>;
  transferencias: TransferenciaMercadoRegistro[];
  rodadaAtual: number;
}): ResultadoTransferenciasMercado {
  const { clubesBaseJogadores, transferencias, rodadaAtual } = params;
  const clubesEfetivosJogadores: Record<number, number> = { ...clubesBaseJogadores };
  const jogadoresVendidosSet = new Set<number>();
  const transferenciaAtivaPorJogador: Record<number, TransferenciaMercadoRegistro> = {};

  const ativasOrdenadas = [...transferencias]
    .filter((t) => t.ativo && t.rodadaEfetiva <= rodadaAtual)
    .sort((a, b) => {
      if (a.rodadaEfetiva !== b.rodadaEfetiva) return a.rodadaEfetiva - b.rodadaEfetiva;
      return (a.criadoEm ?? '').localeCompare(b.criadoEm ?? '');
    });

  for (const tr of ativasOrdenadas) {
    transferenciaAtivaPorJogador[tr.idJogador] = tr;
    if (tr.tipo === 'vendido') {
      jogadoresVendidosSet.add(tr.idJogador);
    } else if (tr.tipo === 'nacional' && tr.idClubeDestino !== null) {
      jogadoresVendidosSet.delete(tr.idJogador);
      clubesEfetivosJogadores[tr.idJogador] = tr.idClubeDestino;
    }
  }

  return {
    clubesEfetivosJogadores,
    jogadoresVendidosSet,
    transferenciaAtivaPorJogador,
  };
}

export type TipoCartaoSumula = 'amarelo' | 'vermelho';

export interface GolSumulaRegistro {
  idJogador: number;
  idClube: number;
  quantidade: number;
}

export interface CartaoSumulaRegistro {
  idJogador: number;
  idClube: number;
  tipo: TipoCartaoSumula;
}

export interface SumulaJogoRegistro {
  idRegistro: string;
  temporada: number;
  rodada: number;
  idJogo: number;
  golsMandante: number | null;
  golsVisitante: number | null;
  gols: GolSumulaRegistro[];
  cartoes: CartaoSumulaRegistro[];
  atualizadoEm?: string | null;
}

export interface SuspensaoAutomaticaItem {
  idJogador: number;
  rodada: number;
  motivo: string;
}

export interface JogoDesmarcadoCalendario {
  rodada: number;
  idJogo: number;
}

export interface MercadoConfigRodada {
  temporada: number;
  rodada: number;
  fechamentoEm: string | null;
  fechadoManual: boolean;
  abertoEm?: string | null;
  atualizadoEm?: string | null;
}

export interface CalendarioEdicaoJogo {
  idJogo: number;
  rodada: number;
  data: string;
  hora: string | null;
  adiado: boolean;
  idMandante: number | null;
  idVisitante: number | null;
  valido: boolean;
  atualizadoEm?: string | null;
}

export type ModoFiltroClubeCalendario = 'geral' | 'mandante' | 'visitante';

/**
 * Determina se o mercado está fechado no instante `agoraMs` com base na
 * configuração da rodada (fechamento manual ou data/horário automático).
 */
export function mercadoEstaFechadoPorConfig(
  config: MercadoConfigRodada | null | undefined,
  agoraMs: number = Date.now()
): boolean {
  if (!config) return false;
  if (config.fechadoManual) return true;
  if (!config.fechamentoEm) return false;
  const raw = config.fechamentoEm.trim();
  if (!raw) return false;
  // Interpreta string sem timezone explícito como horário de Brasília (-03:00)
  const normalizado =
    /[zZ]$|[+-]\d{2}:\d{2}$/.test(raw)
      ? raw
      : raw.length === 16
        ? `${raw}:00-03:00`
        : `${raw}-03:00`;
  const ts = Date.parse(normalizado);
  if (!Number.isFinite(ts)) return false;
  return agoraMs >= ts;
}

/**
 * Aplica edições salvas do Calendário (rodada, data, hora, adiado, mandante, visitante)
 * sobre a agenda base da temporada. Jogos marcados como adiados ficam com data vazia ("Sem data").
 */
export function aplicarEdicoesNaAgenda(
  agendaBase: PartidaAgenda[],
  edicoes: CalendarioEdicaoJogo[]
): PartidaAgenda[] {
  if (!edicoes || edicoes.length === 0) return agendaBase;
  const mapa = new Map<number, CalendarioEdicaoJogo>();
  for (const ed of edicoes) {
    mapa.set(ed.idJogo, ed);
  }
  return agendaBase.map((p) => {
    const ed = mapa.get(p.idJogo);
    if (!ed) return p;
    const adiado = Boolean(ed.adiado);
    return {
      ...p,
      rodada: ed.rodada || p.rodada,
      data: adiado ? '' : ed.data ?? '',
      hora: adiado ? null : ed.hora || null,
      adiado,
      idMandante: ed.idMandante ?? p.idMandante,
      idVisitante: ed.idVisitante ?? p.idVisitante,
    };
  });
}

/**
 * Filtra jogos da agenda por rodada, clube (geral / somente mandante / somente visitante)
 * e somente jogos adiados.
 */
export function filtrarJogosCalendario<
  T extends Pick<PartidaAgenda, 'rodada' | 'idMandante' | 'idVisitante' | 'adiado'>
>(
  jogos: T[],
  filtros: {
    rodada?: number | 'TODAS';
    idClube?: number;
    modoClube?: ModoFiltroClubeCalendario;
    somenteAdiados?: boolean;
  }
): T[] {
  const { rodada, idClube = 0, modoClube = 'geral', somenteAdiados = false } = filtros;
  return jogos.filter((j) => {
    if (rodada !== undefined && rodada !== 'TODAS' && j.rodada !== rodada) {
      return false;
    }
    if (somenteAdiados && !j.adiado) {
      return false;
    }
    if (idClube > 0) {
      if (modoClube === 'mandante' && j.idMandante !== idClube) return false;
      if (modoClube === 'visitante' && j.idVisitante !== idClube) return false;
      if (modoClube === 'geral' && j.idMandante !== idClube && j.idVisitante !== idClube) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Calcula cartões amarelos acumulados até `rodadaAlvo` e gera suspensões automáticas
 * (válidas por APENAS 1 rodada, em `rodadaAlvo + 1`) para jogadores que:
 * - Somaram 3 cartões amarelos (múltiplo de 3 ou 2 amarelos na mesma rodada), OU
 * - Receberam 1 cartão vermelho na `rodadaAlvo`.
 */
export function calcularSuspensoesAutomaticasSumula(params: {
  sumulas: SumulaJogoRegistro[];
  rodadaAlvo: number;
  totalRodadas?: number;
}): {
  suspensosProximaRodada: SuspensaoAutomaticaItem[];
  amarelosPorJogador: Record<number, number>;
} {
  const { sumulas, rodadaAlvo, totalRodadas = 38 } = params;
  const amarelosAntes: Record<number, number> = {};
  const amarelosNaRodada: Record<number, number> = {};
  const vermelhosNaRodada: Record<number, number> = {};

  for (const s of sumulas) {
    if (s.rodada > rodadaAlvo) continue;
    for (const c of s.cartoes ?? []) {
      if (s.rodada < rodadaAlvo) {
        if (c.tipo === 'amarelo') {
          amarelosAntes[c.idJogador] = (amarelosAntes[c.idJogador] ?? 0) + 1;
        }
      } else {
        if (c.tipo === 'amarelo') {
          amarelosNaRodada[c.idJogador] = (amarelosNaRodada[c.idJogador] ?? 0) + 1;
        } else if (c.tipo === 'vermelho') {
          vermelhosNaRodada[c.idJogador] = (vermelhosNaRodada[c.idJogador] ?? 0) + 1;
        }
      }
    }
  }

  const amarelosPorJogador: Record<number, number> = { ...amarelosAntes };
  for (const [idStr, qtd] of Object.entries(amarelosNaRodada)) {
    const id = Number(idStr);
    amarelosPorJogador[id] = (amarelosPorJogador[id] ?? 0) + qtd;
  }

  const suspensosProximaRodada: SuspensaoAutomaticaItem[] = [];
  const proxRodada = rodadaAlvo + 1;
  if (proxRodada <= totalRodadas) {
    const candidatos = new Set<number>([
      ...Object.keys(amarelosNaRodada).map(Number),
      ...Object.keys(vermelhosNaRodada).map(Number),
    ]);
    for (const idJogador of Array.from(candidatos).sort((a, b) => a - b)) {
      const qtdV = vermelhosNaRodada[idJogador] ?? 0;
      const qtdA = amarelosNaRodada[idJogador] ?? 0;
      const antesA = amarelosAntes[idJogador] ?? 0;
      const depoisA = antesA + qtdA;

      let motivo: string | null = null;
      if (qtdV >= 1) {
        motivo = `Suspensão automática: cartão vermelho na Rodada ${rodadaAlvo}`;
      } else if (qtdA >= 2) {
        motivo = `Suspensão automática: 2 cartões amarelos na Rodada ${rodadaAlvo}`;
      } else if (qtdA > 0 && Math.floor(antesA / 3) < Math.floor(depoisA / 3)) {
        motivo = `Suspensão automática: ${depoisA}º cartão amarelo na Rodada ${rodadaAlvo}`;
      }

      if (motivo) {
        suspensosProximaRodada.push({
          idJogador,
          rodada: proxRodada,
          motivo,
        });
      }
    }
  }

  return { suspensosProximaRodada, amarelosPorJogador };
}

/**
 * Identifica quais jogos foram desmarcados na `rodada` pelo Calendário
 * e todos os clubes envolvidos (mandante e visitante) que ficam fora dessa rodada.
 */
export function calcularClubesRemovidosDaRodada(params: {
  agenda: Array<{ idJogo: number; rodada: number; idMandante: number; idVisitante: number }>;
  jogosDesmarcados: JogoDesmarcadoCalendario[];
  rodada: number;
}): {
  jogosDesmarcadosRodadaSet: Set<number>;
  clubesRemovidosSet: Set<number>;
} {
  const { agenda, jogosDesmarcados, rodada } = params;
  const jogosDesmarcadosRodadaSet = new Set<number>(
    jogosDesmarcados.filter((j) => j.rodada === rodada).map((j) => j.idJogo)
  );
  const clubesRemovidosSet = new Set<number>();

  if (jogosDesmarcadosRodadaSet.size > 0) {
    for (const p of agenda) {
      if (p.rodada === rodada && jogosDesmarcadosRodadaSet.has(p.idJogo)) {
        clubesRemovidosSet.add(p.idMandante);
        clubesRemovidosSet.add(p.idVisitante);
      }
    }
  }

  return { jogosDesmarcadosRodadaSet, clubesRemovidosSet };
}

export interface OpcaoPosicaoEditor {
  id: PosicaoDetalhada;
  label: string;
}

export const OPCOES_POSICAO_BASE: OpcaoPosicaoEditor[] = [
  { id: 'GOL', label: 'GOL — Goleiro' },
  { id: 'ZAG', label: 'ZAG — Zagueiro' },
  { id: 'LAT', label: 'LAT — Lateral' },
  { id: 'VOL', label: 'VOL — Volante' },
  { id: 'MEI', label: 'MEI — Meia' },
  { id: 'ATA', label: 'ATA — Atacante' },
];

export function normalizarTextoBusca(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function obterClubesDoJogador(
  j: JogadorCatalogo,
  clubesAtuaisJogadores: Record<number, number>
): number[] {
  if (j.clubesTemporada && j.clubesTemporada.length > 0) {
    return j.clubesTemporada;
  }
  return [clubesAtuaisJogadores[j.id] ?? j.idClubeInicial];
}

/**
 * Retorna a lista ordenada de sugestões de posição para os jogadores selecionados:
 * - Defensores -> [ZAG, LAT] (ou [LAT, ZAG] se o clube já tiver mais de 2 zagueiros preenchidos)
 * - Meias -> [VOL, MEI]
 * - Atacantes -> [MEI, ATA]
 */
export function sugerirOrdemPosicoesEmMassa(params: {
  selecionados: JogadorCatalogo[];
  todosJogadores: JogadorCatalogo[];
  filtroClube: number;
  clubesAtuaisJogadores: Record<number, number>;
}): PosicaoDetalhada[] {
  const { selecionados, todosJogadores, filtroClube, clubesAtuaisJogadores } = params;
  if (selecionados.length === 0) return [];

  let cntDef = 0;
  let cntMei = 0;
  let cntAta = 0;

  for (const j of selecionados) {
    const posAtual = (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada;
    if (posAtual === 'DEF' || posAtual === 'ZAG' || posAtual === 'LAT') {
      cntDef += 1;
    } else if (posAtual === 'MEI') {
      cntMei += 1;
    } else if (posAtual === 'ATA') {
      cntAta += 1;
    }
  }

  if (cntDef === 0 && cntMei === 0 && cntAta === 0) return [];

  if (cntDef >= cntMei && cntDef >= cntAta) {
    const primeiroDef = selecionados.find((j) => {
      const p = (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada;
      return p === 'DEF' || p === 'ZAG' || p === 'LAT';
    })!;
    const idClubeRef =
      filtroClube !== 0
        ? filtroClube
        : (clubesAtuaisJogadores[primeiroDef.id] ?? primeiroDef.idClubeInicial);

    const qtdZagueirosNoClube = todosJogadores.filter((j) => {
      const p = (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada;
      if (p !== 'ZAG') return false;
      return obterClubesDoJogador(j, clubesAtuaisJogadores).includes(idClubeRef);
    }).length;

    return qtdZagueirosNoClube > 2 ? ['LAT', 'ZAG'] : ['ZAG', 'LAT'];
  }

  if (cntMei >= cntAta) {
    return ['VOL', 'MEI'];
  }

  return ['MEI', 'ATA'];
}

export function sugerirPosicaoEmMassa(params: {
  selecionados: JogadorCatalogo[];
  todosJogadores: JogadorCatalogo[];
  filtroClube: number;
  clubesAtuaisJogadores: Record<number, number>;
}): PosicaoDetalhada | null {
  const ordem = sugerirOrdemPosicoesEmMassa(params);
  return ordem[0] ?? null;
}

export function ordenarOpcoesPorSugestao(
  prioridades: PosicaoDetalhada[]
): OpcaoPosicaoEditor[] {
  if (prioridades.length === 0) return OPCOES_POSICAO_BASE;
  const mapa = new Map(OPCOES_POSICAO_BASE.map((o) => [o.id, o]));
  const resultado: OpcaoPosicaoEditor[] = [];
  const usados = new Set<PosicaoDetalhada>();

  for (const id of prioridades) {
    const op = mapa.get(id);
    if (op && !usados.has(id)) {
      resultado.push(op);
      usados.add(id);
    }
  }
  for (const op of OPCOES_POSICAO_BASE) {
    if (!usados.has(op.id)) {
      resultado.push(op);
    }
  }
  return resultado;
}

/**
 * Distribui defensores nos slots da linha defensiva do campinho.
 * Em formações com 4 ou 5 defensores (que possuem laterais), os jogadores
 * classificados como LAT ficam sempre nas pontas (primeiro e último slot)
 * e os zagueiros/demais defensores ficam no miolo.
 */
export function distribuirDefensoresNosSlots(
  idsDefensores: number[],
  totalVagas: number,
  jogadoresPorId: Map<number, JogadorCatalogo>
): Array<number | undefined> {
  const slots: Array<number | undefined> = Array.from({ length: totalVagas }, () => undefined);
  if (totalVagas <= 0 || idsDefensores.length === 0) return slots;

  if (totalVagas < 4) {
    idsDefensores.slice(0, totalVagas).forEach((id, idx) => {
      slots[idx] = id;
    });
    return slots;
  }

  const laterais: number[] = [];
  const centrais: number[] = [];

  for (const id of idsDefensores) {
    const jog = jogadoresPorId.get(id);
    const posDet = jog?.posicaoDetalhada ?? jog?.posicao;
    if (posDet === 'LAT') {
      laterais.push(id);
    } else {
      centrais.push(id);
    }
  }

  const pontas = [0, totalVagas - 1];
  const miolo = Array.from({ length: totalVagas - 2 }, (_, i) => i + 1);

  const sobrasLaterais: number[] = [];
  for (const id of laterais) {
    const vagaPonta = pontas.find((idx) => slots[idx] === undefined);
    if (vagaPonta !== undefined) {
      slots[vagaPonta] = id;
    } else {
      sobrasLaterais.push(id);
    }
  }

  const sobrasCentrais: number[] = [];
  for (const id of centrais) {
    const vagaMiolo = miolo.find((idx) => slots[idx] === undefined);
    if (vagaMiolo !== undefined) {
      slots[vagaMiolo] = id;
    } else {
      sobrasCentrais.push(id);
    }
  }

  for (const id of [...sobrasLaterais, ...sobrasCentrais]) {
    const vagaLivre = slots.findIndex((s) => s === undefined);
    if (vagaLivre >= 0) {
      slots[vagaLivre] = id;
    }
  }

  return slots;
}
