import { FORMACOES } from './lineup';
import { round2 } from './scoring';
import type { RegistroIndisponibilidade } from './editorHelpers';
import type {
  DadosRodadaRevelada,
  Escalacao,
  FormacaoId,
  JogadorCatalogo,
  Posicao,
  PosicaoDetalhada,
  TecnicoCatalogo,
} from './types';

export interface JogadorSelecaoRodada {
  id: number;
  nome: string;
  posicao: Posicao;
  posicaoDetalhada: PosicaoDetalhada;
  idClube: number;
  pontos: number;
  minutosJogados: number;
}

export interface TecnicoSelecaoRodada {
  id: number;
  nome: string;
  idClube: number;
  pontos: number;
}

export interface SelecaoDaRodada {
  formacao: FormacaoId;
  titularesPorPosicao: Record<Posicao, JogadorSelecaoRodada[]>;
  idsTitulares: number[];
  idsTitularesSet: Set<number>;
  tecnico: TecnicoSelecaoRodada | null;
  pontosTotal: number;
}

export interface JogadorRodadaRankingItem {
  id: number;
  nome: string;
  posicao: Posicao;
  posicaoDetalhada: PosicaoDetalhada;
  urlFoto: string | null;
  idClube: number;
  minutosJogados: number;
  pontos: number;
  precoAtual: number;
  variacao: number;
}

export type DirecaoOrdenacao = 'desc' | 'asc';

export interface AlertaEscalacaoProxima {
  id: number;
  papel: 'titular' | 'reserva' | 'tecnico';
  motivo: 'suspenso' | 'lesionado' | 'inativo';
  nome: string;
  posicao: PosicaoDetalhada | 'TEC';
  idClube: number;
  urlFoto: string | null;
}

/**
 * Monta a Seleção da Rodada (maiores pontuadores que entraram em campo)
 * seguindo exatamente a formação tática informada.
 */
export function calcularSelecaoDaRodada(
  dadosRodada: DadosRodadaRevelada | undefined,
  formacao: FormacaoId,
  jogadoresPorId: Map<number, JogadorCatalogo>,
  tecnicosPorId: Map<number, TecnicoCatalogo>
): SelecaoDaRodada {
  const cfg = FORMACOES[formacao];
  const candidatosPorPos: Record<Posicao, JogadorSelecaoRodada[]> = {
    GOL: [],
    DEF: [],
    MEI: [],
    ATA: [],
  };

  if (dadosRodada) {
    for (const [idStr, pont] of Object.entries(dadosRodada.pontuacoesJogadores)) {
      if (!pont?.jogou) continue;
      const id = Number(idStr);
      const jog = jogadoresPorId.get(id);
      if (!jog) continue;
      const stats = dadosRodada.estatisticasJogadores[id];
      candidatosPorPos[jog.posicao].push({
        id,
        nome: jog.nome,
        posicao: jog.posicao,
        posicaoDetalhada: jog.posicaoDetalhada ?? jog.posicao,
        idClube: stats?.idClube ?? jog.idClubeInicial,
        pontos: pont.total,
        minutosJogados: stats?.minutosJogados ?? 0,
      });
    }
  }

  const titularesPorPosicao: Record<Posicao, JogadorSelecaoRodada[]> = {
    GOL: [],
    DEF: [],
    MEI: [],
    ATA: [],
  };
  const idsTitulares: number[] = [];

  for (const pos of ['GOL', 'DEF', 'MEI', 'ATA'] as Posicao[]) {
    const ordenados = candidatosPorPos[pos].sort(
      (a, b) =>
        b.pontos - a.pontos ||
        b.minutosJogados - a.minutosJogados ||
        a.nome.localeCompare(b.nome, 'pt-BR')
    );
    const escolhidos = ordenados.slice(0, cfg.vagas[pos]);
    titularesPorPosicao[pos] = escolhidos;
    for (const item of escolhidos) {
      idsTitulares.push(item.id);
    }
  }

  let melhorTecnico: TecnicoSelecaoRodada | null = null;
  if (dadosRodada) {
    const tecsOrdenados: TecnicoSelecaoRodada[] = [];
    for (const [idStr, pt] of Object.entries(dadosRodada.pontuacoesTecnicos)) {
      const id = Number(idStr);
      const tec = tecnicosPorId.get(id);
      if (!tec) continue;
      tecsOrdenados.push({
        id,
        nome: tec.nome,
        idClube: pt.idClube ?? tec.idClubeInicial,
        pontos: pt.total,
      });
    }
    tecsOrdenados.sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome, 'pt-BR'));
    melhorTecnico = tecsOrdenados[0] ?? null;
  }

  const somaJogadores = (['GOL', 'DEF', 'MEI', 'ATA'] as Posicao[]).reduce(
    (acc, pos) => acc + titularesPorPosicao[pos].reduce((s, j) => s + j.pontos, 0),
    0
  );
  const pontosTotal = round2(somaJogadores + (melhorTecnico?.pontos ?? 0));

  return {
    formacao,
    titularesPorPosicao,
    idsTitulares,
    idsTitularesSet: new Set(idsTitulares),
    tecnico: melhorTecnico,
    pontosTotal,
  };
}

/**
 * Retorna o ID do Craque da Rodada (jogador de maior pontuação geral que entrou em campo).
 */
export function encontrarCraqueDaRodada(
  dadosRodada: DadosRodadaRevelada | undefined,
  jogadoresPorId: Map<number, JogadorCatalogo>
): number | null {
  if (!dadosRodada) return null;
  let melhorId: number | null = null;
  let melhorPts = -Infinity;
  let melhorGols = -1;
  let melhorAssists = -1;

  for (const [idStr, pont] of Object.entries(dadosRodada.pontuacoesJogadores)) {
    if (!pont?.jogou) continue;
    const id = Number(idStr);
    if (!jogadoresPorId.has(id)) continue;
    const st = dadosRodada.estatisticasJogadores[id];
    const gols = st?.gols ?? 0;
    const assists = st?.assistencias ?? 0;

    if (
      pont.total > melhorPts ||
      (pont.total === melhorPts && gols > melhorGols) ||
      (pont.total === melhorPts && gols === melhorGols && assists > melhorAssists)
    ) {
      melhorId = id;
      melhorPts = pont.total;
      melhorGols = gols;
      melhorAssists = assists;
    }
  }

  return melhorId;
}

/**
 * Retorna o ID do maior pontuador dentre os jogadores efetivos do time do usuário na rodada.
 */
export function encontrarMaiorPontuadorTime(
  idsEfetivos: Iterable<number>,
  dadosRodada: DadosRodadaRevelada | undefined,
  pontosOverridePorId?: Map<number, number>
): number | null {
  if (!dadosRodada) return null;
  let melhorId: number | null = null;
  let melhorPts = -Infinity;
  let melhorGols = -1;

  for (const id of idsEfetivos) {
    const pont = dadosRodada.pontuacoesJogadores[id];
    const override = pontosOverridePorId?.get(id);
    const jogou = Boolean(pont?.jogou) || override !== undefined;
    if (!jogou) continue;
    const pts = override ?? pont?.total ?? 0;
    const gols = dadosRodada.estatisticasJogadores[id]?.gols ?? 0;

    if (pts > melhorPts || (pts === melhorPts && gols > melhorGols)) {
      melhorId = id;
      melhorPts = pts;
      melhorGols = gols;
    }
  }

  return melhorId;
}

/**
 * Lista todos os jogadores que entraram em campo em uma rodada revelada,
 * já trazendo pontuação, preço atual e valorização daquela rodada.
 */
export function listarJogadoresEmCampoNaRodada(
  dadosRodada: DadosRodadaRevelada | undefined,
  jogadoresPorId: Map<number, JogadorCatalogo>,
  precosJogadores: Record<number, number>,
  variacoesJogadores: Record<number, number>
): JogadorRodadaRankingItem[] {
  if (!dadosRodada) return [];
  const lista: JogadorRodadaRankingItem[] = [];

  for (const [idStr, pont] of Object.entries(dadosRodada.pontuacoesJogadores)) {
    if (!pont?.jogou) continue;
    const id = Number(idStr);
    const jog = jogadoresPorId.get(id);
    if (!jog) continue;
    const stats = dadosRodada.estatisticasJogadores[id];
    lista.push({
      id,
      nome: jog.nome,
      posicao: jog.posicao,
      posicaoDetalhada: jog.posicaoDetalhada ?? jog.posicao,
      urlFoto: jog.urlFoto,
      idClube: stats?.idClube ?? jog.idClubeInicial,
      minutosJogados: stats?.minutosJogados ?? 0,
      pontos: pont.total,
      precoAtual: precosJogadores[id] ?? jog.precoInicial,
      variacao: variacoesJogadores[id] ?? 0,
    });
  }

  return lista;
}

export function ordenarRankingJogadores(
  lista: JogadorRodadaRankingItem[],
  criterio: 'pontuacao' | 'valorizacao',
  direcao: DirecaoOrdenacao
): JogadorRodadaRankingItem[] {
  const fator = direcao === 'desc' ? -1 : 1;
  return [...lista].sort((a, b) => {
    if (criterio === 'pontuacao') {
      if (a.pontos !== b.pontos) return (a.pontos - b.pontos) * fator;
      if (a.variacao !== b.variacao) return (a.variacao - b.variacao) * fator;
    } else {
      if (a.variacao !== b.variacao) return (a.variacao - b.variacao) * fator;
      if (a.pontos !== b.pontos) return (a.pontos - b.pontos) * fator;
    }
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
}

/**
 * Verifica se há jogadores (titulares ou reservas) suspensos/lesionados ou técnico fora
 * na última escalação salva do usuário para a próxima rodada.
 */
export function verificarAlertasProximaEscalacao(params: {
  escalacaoAtual: Escalacao;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  indisponiveisRodadaAtual: Record<number, RegistroIndisponibilidade>;
  rodadaAtual: number;
}): AlertaEscalacaoProxima[] {
  const {
    escalacaoAtual,
    jogadoresPorId,
    tecnicosPorId,
    clubesAtuaisJogadores,
    clubesAtuaisTecnicos,
    indisponiveisRodadaAtual,
    rodadaAtual,
  } = params;

  const alertas: AlertaEscalacaoProxima[] = [];

  for (const idJog of escalacaoAtual.titulares) {
    const reg = indisponiveisRodadaAtual[idJog];
    if (!reg || (reg.status !== 'suspenso' && reg.status !== 'lesionado')) continue;
    const jog = jogadoresPorId.get(idJog);
    if (!jog) continue;
    alertas.push({
      id: idJog,
      papel: 'titular',
      motivo: reg.status,
      nome: jog.nome,
      posicao: jog.posicaoDetalhada ?? jog.posicao,
      idClube: clubesAtuaisJogadores[idJog] ?? jog.idClubeInicial,
      urlFoto: jog.urlFoto,
    });
  }

  for (const pos of ['GOL', 'DEF', 'MEI', 'ATA'] as Posicao[]) {
    const idRes = escalacaoAtual.reservas[pos];
    if (idRes === undefined) continue;
    const reg = indisponiveisRodadaAtual[idRes];
    if (!reg || (reg.status !== 'suspenso' && reg.status !== 'lesionado')) continue;
    const jog = jogadoresPorId.get(idRes);
    if (!jog) continue;
    alertas.push({
      id: idRes,
      papel: 'reserva',
      motivo: reg.status,
      nome: jog.nome,
      posicao: jog.posicaoDetalhada ?? jog.posicao,
      idClube: clubesAtuaisJogadores[idRes] ?? jog.idClubeInicial,
      urlFoto: jog.urlFoto,
    });
  }

  if (escalacaoAtual.idTecnico !== null) {
    const tec = tecnicosPorId.get(escalacaoAtual.idTecnico);
    if (
      tec &&
      tec.rodadasAtivas &&
      tec.rodadasAtivas.length > 0 &&
      !tec.rodadasAtivas.includes(rodadaAtual)
    ) {
      alertas.push({
        id: tec.id,
        papel: 'tecnico',
        motivo: 'inativo',
        nome: tec.nome,
        posicao: 'TEC',
        idClube: clubesAtuaisTecnicos[tec.id] ?? tec.idClubeInicial,
        urlFoto: tec.urlFoto,
      });
    }
  }

  return alertas;
}
