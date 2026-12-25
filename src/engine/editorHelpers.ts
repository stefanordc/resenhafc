import type { JogadorCatalogo, PosicaoDetalhada } from './types';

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
