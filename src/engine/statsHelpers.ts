import { round2 } from './scoring';
import type {
  DadosRodadaRevelada,
  JogadorCatalogo,
  Posicao,
  PosicaoDetalhada,
  TecnicoCatalogo,
} from './types';
import type { HistoricoRodadaSalvo } from '../state/gameStore';

export interface SerieRodadaMeuTime {
  rodada: number;
  pontos: number;
  patrimonio: number;
  gols: number;
  assistencias: number;
}

export interface ResumoJogadorMeuTime {
  id: number;
  nome: string;
  posicao: Posicao;
  posicaoDetalhada: PosicaoDetalhada;
  urlFoto: string | null;
  idClubeAtual: number;
  escalacoes: number;
  jogosPontuados: number;
  gols: number;
  assistencias: number;
  pontosTotal: number;
  mediaPontos: number;
}

export interface EstatisticasMeuTime {
  seriesRodadas: SerieRodadaMeuTime[];
  totalGols: number;
  totalAssistencias: number;
  topArtilheiros: ResumoJogadorMeuTime[];
  topAssistentes: ResumoJogadorMeuTime[];
  topMaisEscalados: ResumoJogadorMeuTime[];
  topPontuadores: ResumoJogadorMeuTime[];
}

export interface LinhaEstatisticaJogadorCamp {
  id: number;
  nome: string;
  nomeOriginal: string;
  posicao: Posicao;
  posicaoDetalhada: PosicaoDetalhada;
  urlFoto: string | null;
  idClubeAtual: number;
  clubesIds: number[];
  jogos: number;
  minutos: number;
  minutosPorJogo: number;
  pontosTotal: number;
  mediaPontos: number;
  gols: number;
  assistencias: number;
  finalizacoesTrave: number;
  finalizacoesDefendidas: number;
  finalizacoesFora: number;
  faltasSofridas: number;
  penaltisSofridos: number;
  desarmes: number;
  jogosSemSofrerGol: number;
  defesasSimples: number;
  grandesDefesas: number;
  penaltisDefendidos: number;
  golsSofridosGoleiro: number;
  impedimentos: number;
  passesErrados: number;
  faltasCometidas: number;
  cartoesAmarelos: number;
  penaltisCometidos: number;
  golsContra: number;
  penaltisPerdidosDefendido: number;
  penaltisPerdidosTrave: number;
  penaltisPerdidosFora: number;
  cartoesVermelhos: number;
}

export interface LinhaEstatisticaTecnicoCamp {
  id: number;
  nome: string;
  nomeOriginal: string;
  urlFoto: string | null;
  idClubeAtual: number;
  clubesIds: number[];
  jogos: number;
  pontosTotal: number;
  mediaPontos: number;
  mediaTitularesGeral: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  aproveitamentoPct: number;
  golsPro: number;
  golsContra: number;
  jogosSemSofrerGol: number;
  somaBonusResultado: number;
  somaBonusGols: number;
  somaBonusSG: number;
}

/**
 * Calcula todas as séries e rankings da aba "Meu Time" exclusivamente
 * a partir do histórico concluído e das rodadas reveladas do usuário.
 * A soma por jogador continua mesmo se o jogador trocar de clube durante a temporada.
 */
export function calcularEstatisticasMeuTime(params: {
  historico: HistoricoRodadaSalvo[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  clubesAtuaisJogadores: Record<number, number>;
}): EstatisticasMeuTime {
  const { historico, rodadasReveladas, jogadoresPorId, clubesAtuaisJogadores } = params;
  const histOrdenado = [...historico].sort((a, b) => a.rodada - b.rodada);

  const seriesRodadas: SerieRodadaMeuTime[] = [];
  let totalGols = 0;
  let totalAssistencias = 0;

  const porJogador = new Map<
    number,
    {
      escalacoes: number;
      jogosPontuados: number;
      gols: number;
      assistencias: number;
      pontosTotal: number;
      ultimoClubeId: number;
    }
  >();

  for (const h of histOrdenado) {
    const dadosRod = rodadasReveladas[h.rodada];
    const subsPorAusente = new Map(h.substituicoes.map((s) => [s.idTitularAusente, s]));

    let golsRodada = 0;
    let assistsRodada = 0;

    for (const idTit of h.escalacao.titulares) {
      const sub = subsPorAusente.get(idTit);
      const idEfetivo = sub ? sub.idReservaEntrou : idTit;
      const jog = jogadoresPorId.get(idEfetivo);
      if (!jog) continue;

      const pont = dadosRod?.pontuacoesJogadores[idEfetivo];
      const stats = dadosRod?.estatisticasJogadores[idEfetivo];
      const jogou = Boolean(pont?.jogou) || Boolean(sub);
      const pts = sub ? sub.pontosReserva : jogou ? (pont?.total ?? 0) : 0;
      const gols = jogou ? (stats?.gols ?? 0) : 0;
      const assists = jogou ? (stats?.assistencias ?? 0) : 0;

      golsRodada += gols;
      assistsRodada += assists;

      const atual = porJogador.get(idEfetivo) ?? {
        escalacoes: 0,
        jogosPontuados: 0,
        gols: 0,
        assistencias: 0,
        pontosTotal: 0,
        ultimoClubeId: clubesAtuaisJogadores[idEfetivo] ?? jog.idClubeInicial,
      };
      atual.escalacoes += 1;
      if (jogou) {
        atual.jogosPontuados += 1;
      }
      atual.gols += gols;
      atual.assistencias += assists;
      atual.pontosTotal = round2(atual.pontosTotal + pts);
      atual.ultimoClubeId =
        clubesAtuaisJogadores[idEfetivo] ?? stats?.idClube ?? jog.idClubeInicial;
      porJogador.set(idEfetivo, atual);
    }

    totalGols += golsRodada;
    totalAssistencias += assistsRodada;

    seriesRodadas.push({
      rodada: h.rodada,
      pontos: round2(h.pontosTotal),
      patrimonio: round2(h.patrimonioDepois),
      gols: golsRodada,
      assistencias: assistsRodada,
    });
  }

  const resumos: ResumoJogadorMeuTime[] = [];
  for (const [id, acc] of porJogador.entries()) {
    const jog = jogadoresPorId.get(id);
    if (!jog) continue;
    resumos.push({
      id,
      nome: jog.nome,
      posicao: jog.posicao,
      posicaoDetalhada: jog.posicaoDetalhada ?? jog.posicao,
      urlFoto: jog.urlFoto,
      idClubeAtual: acc.ultimoClubeId,
      escalacoes: acc.escalacoes,
      jogosPontuados: acc.jogosPontuados,
      gols: acc.gols,
      assistencias: acc.assistencias,
      pontosTotal: round2(acc.pontosTotal),
      mediaPontos: acc.escalacoes > 0 ? round2(acc.pontosTotal / acc.escalacoes) : 0,
    });
  }

  const topArtilheiros = [...resumos]
    .filter((r) => r.gols > 0)
    .sort(
      (a, b) =>
        b.gols - a.gols ||
        b.pontosTotal - a.pontosTotal ||
        a.nome.localeCompare(b.nome, 'pt-BR')
    )
    .slice(0, 10);

  const topAssistentes = [...resumos]
    .filter((r) => r.assistencias > 0)
    .sort(
      (a, b) =>
        b.assistencias - a.assistencias ||
        b.pontosTotal - a.pontosTotal ||
        a.nome.localeCompare(b.nome, 'pt-BR')
    )
    .slice(0, 10);

  const topMaisEscalados = [...resumos]
    .sort(
      (a, b) =>
        b.escalacoes - a.escalacoes ||
        b.pontosTotal - a.pontosTotal ||
        a.nome.localeCompare(b.nome, 'pt-BR')
    )
    .slice(0, 10);

  const topPontuadores = [...resumos]
    .sort(
      (a, b) =>
        b.pontosTotal - a.pontosTotal ||
        b.escalacoes - a.escalacoes ||
        a.nome.localeCompare(b.nome, 'pt-BR')
    )
    .slice(0, 10);

  return {
    seriesRodadas,
    totalGols,
    totalAssistencias,
    topArtilheiros,
    topAssistentes,
    topMaisEscalados,
    topPontuadores,
  };
}

/**
 * Agrega todas as estatísticas pontuáveis do campeonato (somente rodadas reveladas)
 * para todos os jogadores que entraram em campo.
 */
export function calcularEstatisticasJogadoresCampeonato(params: {
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  clubesAtuaisJogadores: Record<number, number>;
}): LinhaEstatisticaJogadorCamp[] {
  const { rodadasReveladas, jogadoresPorId, clubesAtuaisJogadores } = params;
  const rodadas = Object.values(rodadasReveladas).sort((a, b) => a.rodada - b.rodada);

  const mapa = new Map<number, LinhaEstatisticaJogadorCamp>();

  for (const rod of rodadas) {
    for (const [idStr, pont] of Object.entries(rod.pontuacoesJogadores)) {
      if (!pont?.jogou) continue;
      const id = Number(idStr);
      const jog = jogadoresPorId.get(id);
      if (!jog) continue;
      const st = rod.estatisticasJogadores[id];
      if (!st || st.minutosJogados <= 0) continue;

      let linha = mapa.get(id);
      if (!linha) {
        linha = {
          id,
          nome: jog.nome,
          nomeOriginal: jog.nomeOriginal ?? jog.nome,
          posicao: jog.posicao,
          posicaoDetalhada: jog.posicaoDetalhada ?? jog.posicao,
          urlFoto: jog.urlFoto,
          idClubeAtual: clubesAtuaisJogadores[id] ?? st.idClube ?? jog.idClubeInicial,
          clubesIds: [],
          jogos: 0,
          minutos: 0,
          minutosPorJogo: 0,
          pontosTotal: 0,
          mediaPontos: 0,
          gols: 0,
          assistencias: 0,
          finalizacoesTrave: 0,
          finalizacoesDefendidas: 0,
          finalizacoesFora: 0,
          faltasSofridas: 0,
          penaltisSofridos: 0,
          desarmes: 0,
          jogosSemSofrerGol: 0,
          defesasSimples: 0,
          grandesDefesas: 0,
          penaltisDefendidos: 0,
          golsSofridosGoleiro: 0,
          impedimentos: 0,
          passesErrados: 0,
          faltasCometidas: 0,
          cartoesAmarelos: 0,
          penaltisCometidos: 0,
          golsContra: 0,
          penaltisPerdidosDefendido: 0,
          penaltisPerdidosTrave: 0,
          penaltisPerdidosFora: 0,
          cartoesVermelhos: 0,
        };
        mapa.set(id, linha);
      }

      if (!linha.clubesIds.includes(st.idClube)) {
        linha.clubesIds.push(st.idClube);
      }
      linha.idClubeAtual = clubesAtuaisJogadores[id] ?? st.idClube;
      linha.jogos += 1;
      linha.minutos += st.minutosJogados;
      linha.pontosTotal = round2(linha.pontosTotal + pont.total);
      linha.gols += st.gols;
      linha.assistencias += st.assistencias;
      linha.finalizacoesTrave += st.finalizacoesTrave;
      linha.finalizacoesDefendidas += st.finalizacoesNoGolNaoEntrou;
      linha.finalizacoesFora += st.finalizacoesFora;
      linha.faltasSofridas += st.faltasSofridas ?? 0;
      linha.penaltisSofridos += st.penaltisSofridos ?? 0;
      linha.desarmes += st.desarmes;
      linha.impedimentos += st.impedimentos ?? 0;
      linha.passesErrados += st.passesErrados ?? 0;
      linha.faltasCometidas += st.faltasCometidas ?? 0;
      linha.penaltisCometidos += st.penaltisCometidos ?? 0;
      linha.golsContra += st.golsContra;
      linha.cartoesAmarelos += st.cartoesAmarelos;
      linha.cartoesVermelhos += st.cartoesVermelhos;

      const penFora = st.penaltisPerdidosFora ?? 0;
      const penDef = st.penaltisPerdidosDefendido ?? 0;
      const penTrave = st.penaltisPerdidosTrave ?? 0;
      const penRest = Math.max(0, (st.penaltisPerdidos ?? 0) - (penFora + penDef + penTrave));
      linha.penaltisPerdidosFora += penFora + penRest;
      linha.penaltisPerdidosDefendido += penDef;
      linha.penaltisPerdidosTrave += penTrave;

      // Extrai SG e defesas exatamente como pontuadas na rodada (evita dupla contagem)
      for (const it of pont.itens) {
        if (it.chave === 'sem_sofrer_gol' || it.chave === 'sem_sofrer_gol_curto') {
          linha.jogosSemSofrerGol += it.quantidade;
        } else if (it.chave === 'defesa_simples') {
          linha.defesasSimples += it.quantidade;
        } else if (it.chave === 'defesa_dificil') {
          linha.grandesDefesas += it.quantidade;
        } else if (it.chave === 'penalti_defendido') {
          linha.penaltisDefendidos += it.quantidade;
        } else if (it.chave === 'gol_sofrido') {
          linha.golsSofridosGoleiro += it.quantidade;
        }
      }
    }
  }

  const lista = Array.from(mapa.values());
  for (const l of lista) {
    l.minutosPorJogo = l.jogos > 0 ? round2(l.minutos / l.jogos) : 0;
    l.mediaPontos = l.jogos > 0 ? round2(l.pontosTotal / l.jogos) : 0;
  }

  return lista.sort(
    (a, b) => b.pontosTotal - a.pontosTotal || a.nome.localeCompare(b.nome, 'pt-BR')
  );
}

/**
 * Agrega todas as estatísticas do campeonato (somente rodadas reveladas)
 * para todos os técnicos que comandaram algum clube.
 */
export function calcularEstatisticasTecnicosCampeonato(params: {
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  clubesAtuaisTecnicos: Record<number, number>;
}): LinhaEstatisticaTecnicoCamp[] {
  const { rodadasReveladas, tecnicosPorId, clubesAtuaisTecnicos } = params;
  const rodadas = Object.values(rodadasReveladas).sort((a, b) => a.rodada - b.rodada);

  const mapa = new Map<
    number,
    LinhaEstatisticaTecnicoCamp & { _somaMediaTitulares: number }
  >();

  for (const rod of rodadas) {
    for (const [idStr, pt] of Object.entries(rod.pontuacoesTecnicos)) {
      const id = Number(idStr);
      const tec = tecnicosPorId.get(id);
      if (!tec) continue;

      let linha = mapa.get(id);
      if (!linha) {
        linha = {
          id,
          nome: tec.nome,
          nomeOriginal: tec.nomeOriginal ?? tec.nome,
          urlFoto: tec.urlFoto,
          idClubeAtual: clubesAtuaisTecnicos[id] ?? pt.idClube ?? tec.idClubeInicial,
          clubesIds: [],
          jogos: 0,
          pontosTotal: 0,
          mediaPontos: 0,
          mediaTitularesGeral: 0,
          vitorias: 0,
          empates: 0,
          derrotas: 0,
          aproveitamentoPct: 0,
          golsPro: 0,
          golsContra: 0,
          jogosSemSofrerGol: 0,
          somaBonusResultado: 0,
          somaBonusGols: 0,
          somaBonusSG: 0,
          _somaMediaTitulares: 0,
        };
        mapa.set(id, linha);
      }

      if (!linha.clubesIds.includes(pt.idClube)) {
        linha.clubesIds.push(pt.idClube);
      }
      linha.idClubeAtual = clubesAtuaisTecnicos[id] ?? pt.idClube;
      linha.jogos += 1;
      linha.pontosTotal = round2(linha.pontosTotal + pt.total);
      linha._somaMediaTitulares += pt.mediaTitulares;
      if (pt.resultado === 'V') linha.vitorias += 1;
      else if (pt.resultado === 'E') linha.empates += 1;
      else linha.derrotas += 1;

      const gp = pt.golsPro ?? 0;
      const gc = pt.golsContra ?? 0;
      linha.golsPro += gp;
      linha.golsContra += gc;
      if (pt.bonusSemSofrerGol && pt.bonusSemSofrerGol > 0) {
        linha.jogosSemSofrerGol += 1;
        linha.somaBonusSG = round2(linha.somaBonusSG + pt.bonusSemSofrerGol);
      }
      linha.somaBonusResultado = round2(linha.somaBonusResultado + pt.bonus);
      linha.somaBonusGols = round2(linha.somaBonusGols + (pt.bonusGols ?? 0));
    }
  }

  const lista: LinhaEstatisticaTecnicoCamp[] = [];
  for (const item of mapa.values()) {
    const { _somaMediaTitulares, ...limpo } = item;
    limpo.mediaPontos = limpo.jogos > 0 ? round2(limpo.pontosTotal / limpo.jogos) : 0;
    limpo.mediaTitularesGeral =
      limpo.jogos > 0 ? round2(_somaMediaTitulares / limpo.jogos) : 0;
    limpo.aproveitamentoPct =
      limpo.jogos > 0
        ? round2(((limpo.vitorias * 3 + limpo.empates) / (limpo.jogos * 3)) * 100)
        : 0;
    lista.push(limpo);
  }

  return lista.sort(
    (a, b) => b.pontosTotal - a.pontosTotal || a.nome.localeCompare(b.nome, 'pt-BR')
  );
}
