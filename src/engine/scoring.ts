import { APP_CONFIG } from '../config/appConfig';
import type {
  ClassificacaoLinha,
  Clube,
  EstatisticaPartidaJogador,
  ItemPontuacao,
  MetadeTabela,
  PartidaResultado,
  ResultadoPartida,
  ResultadoPontosJogador,
  ResultadoPontosTecnico,
} from './types';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/**
 * Calcula a pontuação detalhada e acumulativa de um jogador em uma partida.
 * Regras aplicadas:
 * - Todos os eventos positivos e negativos acumulam na pontuação total.
 * - Gol não soma finalização; bola na trave não soma finalização para fora.
 * - Pênalti perdido na trave (-4) acumula com finalização na trave (+3), resultando em -1 líquido.
 * - Pênalti defendido vale +10 no total (descontado de defesasTotais).
 * - Grande defesa / defesa difícil (+3) substitui defesa simples (+1) dentro de defesasTotais.
 * - Cartão vermelho (-5) substitui cartão amarelo (-1), inclusive em caso de segundo amarelo.
 */
export function calcularPontosJogador(
  stats: EstatisticaPartidaJogador
): ResultadoPontosJogador {
  const S = APP_CONFIG.scoring;
  const itens: ItemPontuacao[] = [];
  const jogou = stats.minutosJogados > 0;

  if (!jogou) {
    return { total: 0, itens: [], jogou: false };
  }

  const add = (chave: string, rotulo: string, quantidade: number, pontosUnitarios: number) => {
    if (quantidade <= 0) return;
    const pontosTotal = round2(quantidade * pontosUnitarios);
    itens.push({ chave, rotulo, quantidade, pontosUnitarios, pontosTotal });
  };

  add('gol', 'Gol', stats.gols, S.gol);
  add('assistencia', 'Assistência', stats.assistencias, S.assistencia);
  add('trave', 'Finalização na trave', stats.finalizacoesTrave, S.finalizacaoTrave);
  add(
    'finalizacao_gol',
    'Finalização defendida',
    stats.finalizacoesNoGolNaoEntrou,
    S.finalizacaoNoGol
  );
  add('finalizacao_fora', 'Finalização para fora', stats.finalizacoesFora, S.finalizacaoFora);
  add('falta_sofrida', 'Falta sofrida', stats.faltasSofridas ?? 0, S.faltaSofrida);
  add('penalti_sofrido', 'Pênalti sofrido', stats.penaltisSofridos ?? 0, S.penaltiSofrido);
  add('desarme', 'Desarme', stats.desarmes, S.desarme);

  // Sem sofrer gol: válido apenas para defensores (GOL e DEF), considerando só o tempo em campo
  if ((stats.posicao === 'GOL' || stats.posicao === 'DEF') && stats.golsSofridos === 0) {
    if (stats.minutosJogados >= 11) {
      add('sem_sofrer_gol', 'Sem sofrer gol (11+ min)', 1, S.semSofrerGol11Mais);
    } else if (stats.minutosJogados >= 1) {
      add('sem_sofrer_gol_curto', 'Sem sofrer gol (1 a 10 min)', 1, S.semSofrerGol1a10);
    }
  }

  // Estatísticas exclusivas de goleiro
  if (stats.posicao === 'GOL') {
    const penaltisDefendidos = Math.max(0, stats.penaltisDefendidos);
    const defesasNaoPenalti = Math.max(0, stats.defesasTotais - penaltisDefendidos);
    const defesasDificeis = Math.min(defesasNaoPenalti, Math.max(0, stats.defesasDificeis));
    const defesasSimples = Math.max(0, defesasNaoPenalti - defesasDificeis);

    add('penalti_defendido', 'Pênalti defendido', penaltisDefendidos, S.penaltiDefendidoTotal);
    add('defesa_dificil', 'Grande defesa', defesasDificeis, S.defesaDificil);
    add('defesa_simples', 'Defesa', defesasSimples, S.defesaSimples);
    add('gol_sofrido', 'Gol sofrido', stats.golsSofridos, S.golSofridoGoleiro);
  }

  // Pênaltis perdidos detalhados por desfecho (com fallback para campo agregado penaltisPerdidos)
  const penFora = Math.max(0, stats.penaltisPerdidosFora ?? 0);
  const penDef = Math.max(0, stats.penaltisPerdidosDefendido ?? 0);
  const penTrave = Math.max(0, stats.penaltisPerdidosTrave ?? 0);
  const penDetalhados = penFora + penDef + penTrave;
  const penRestantes = Math.max(0, (stats.penaltisPerdidos ?? 0) - penDetalhados);

  add('penalti_perdido_fora', 'Pênalti perdido (para fora)', penFora + penRestantes, S.penaltiPerdidoFora);
  add('penalti_perdido_defendido', 'Pênalti perdido (defendido)', penDef, S.penaltiPerdidoDefendido);
  add('penalti_perdido_trave', 'Pênalti perdido (na trave)', penTrave, S.penaltiPerdidoTrave);

  add('impedimento', 'Impedimento', stats.impedimentos ?? 0, S.impedimento);
  add('gol_contra', 'Gol contra', stats.golsContra, S.golContra);
  add('falta_cometida', 'Falta cometida', stats.faltasCometidas ?? 0, S.faltaCometida);
  add('penalti_cometido', 'Pênalti cometido', stats.penaltisCometidos ?? 0, S.penaltiCometido);
  add('passe_errado', 'Passe errado', stats.passesErrados ?? 0, S.passeErrado);

  // Cartão vermelho substitui o amarelo, inclusive em caso de segundo amarelo
  if (stats.cartoesVermelhos > 0) {
    add('cartao_vermelho', 'Cartão vermelho', 1, S.cartaoVermelho);
  } else if (stats.cartoesAmarelos > 0) {
    add('cartao_amarelo', 'Cartão amarelo', stats.cartoesAmarelos, S.cartaoAmarelo);
  }

  const total = round2(itens.reduce((acc, item) => acc + item.pontosTotal, 0));
  return { total, itens, jogou: true };
}

export function calcularBonusTecnico(
  parteClube: MetadeTabela,
  parteAdversario: MetadeTabela,
  resultado: ResultadoPartida
): number {
  if (parteClube === 'cima' && parteAdversario === 'baixo') {
    if (resultado === 'V') return 2;
    if (resultado === 'E') return 0;
    return -2;
  }
  if (parteClube === 'baixo' && parteAdversario === 'cima') {
    if (resultado === 'V') return 3;
    if (resultado === 'E') return 1;
    return -1;
  }
  // Cima x Cima ou Baixo x Baixo
  if (resultado === 'V') return 1;
  if (resultado === 'E') return 0;
  return -1;
}

export function calcularPontosTecnico(
  pontosTitulares: number[],
  parteClube: MetadeTabela,
  parteAdversario: MetadeTabela,
  resultado: ResultadoPartida,
  golsPro?: number,
  golsContra?: number
): ResultadoPontosTecnico {
  const S = APP_CONFIG.scoring;
  const mediaTitulares =
    pontosTitulares.length > 0
      ? round2(pontosTitulares.reduce((acc, p) => acc + p, 0) / pontosTitulares.length)
      : 0;
  const bonus = calcularBonusTecnico(parteClube, parteAdversario, resultado);
  const temPlacar = golsPro !== undefined && golsContra !== undefined;
  const gp = Math.max(0, golsPro ?? 0);
  const gc = Math.max(0, golsContra ?? 0);
  const bonusGols = temPlacar
    ? round2(gp * S.tecnicoGolMarcado + gc * S.tecnicoGolSofrido)
    : 0;
  const bonusSemSofrerGol = temPlacar && gc === 0 ? S.tecnicoSemSofrerGol : 0;
  const total = round2(mediaTitulares + bonus + bonusGols + bonusSemSofrerGol);
  return {
    mediaTitulares,
    bonus,
    ...(temPlacar
      ? {
          golsPro: gp,
          golsContra: gc,
          bonusGols,
          bonusSemSofrerGol,
        }
      : {}),
    total,
    parteClube,
    parteAdversario,
    resultado,
  };
}

export function calcularClassificacao(
  clubes: Pick<Clube, 'id' | 'nome'>[],
  partidasReveladas: Pick<
    PartidaResultado,
    'idMandante' | 'idVisitante' | 'golsMandante' | 'golsVisitante'
  >[],
  cartoesPorClube?: Record<number, { vermelhos: number; amarelos: number }>
): ClassificacaoLinha[] {
  const mapa = new Map<number, ClassificacaoLinha>();
  for (const c of clubes) {
    const cart = cartoesPorClube?.[c.id];
    mapa.set(c.id, {
      posicao: 0,
      idClube: c.id,
      nomeClube: c.nome,
      pontos: 0,
      jogos: 0,
      vitorias: 0,
      empates: 0,
      derrotas: 0,
      golsPro: 0,
      golsContra: 0,
      saldoGols: 0,
      aproveitamento: 0,
      cartoesVermelhos: cart?.vermelhos ?? 0,
      cartoesAmarelos: cart?.amarelos ?? 0,
      metade: 'baixo',
    });
  }

  // Confronto direto por par ordenado "menorId:maiorId"
  const h2h = new Map<string, { ptsA: number; ptsB: number; sgA: number; sgB: number; jogos: number }>();
  const chavePar = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

  for (const p of partidasReveladas) {
    const mand = mapa.get(p.idMandante);
    const vis = mapa.get(p.idVisitante);
    if (!mand || !vis) continue;

    mand.jogos += 1;
    vis.jogos += 1;
    mand.golsPro += p.golsMandante;
    mand.golsContra += p.golsVisitante;
    vis.golsPro += p.golsVisitante;
    vis.golsContra += p.golsMandante;

    let ptsMand = 0;
    let ptsVis = 0;
    if (p.golsMandante > p.golsVisitante) {
      ptsMand = 3;
      mand.pontos += 3;
      mand.vitorias += 1;
      vis.derrotas += 1;
    } else if (p.golsVisitante > p.golsMandante) {
      ptsVis = 3;
      vis.pontos += 3;
      vis.vitorias += 1;
      mand.derrotas += 1;
    } else {
      ptsMand = 1;
      ptsVis = 1;
      mand.pontos += 1;
      vis.pontos += 1;
      mand.empates += 1;
      vis.empates += 1;
    }

    const k = chavePar(p.idMandante, p.idVisitante);
    const reg = h2h.get(k) ?? { ptsA: 0, ptsB: 0, sgA: 0, sgB: 0, jogos: 0 };
    reg.jogos += 1;
    if (p.idMandante < p.idVisitante) {
      reg.ptsA += ptsMand;
      reg.ptsB += ptsVis;
      reg.sgA += p.golsMandante - p.golsVisitante;
      reg.sgB += p.golsVisitante - p.golsMandante;
    } else {
      reg.ptsB += ptsMand;
      reg.ptsA += ptsVis;
      reg.sgB += p.golsMandante - p.golsVisitante;
      reg.sgA += p.golsVisitante - p.golsMandante;
    }
    h2h.set(k, reg);
  }

  const lista = Array.from(mapa.values());
  for (const l of lista) {
    l.saldoGols = l.golsPro - l.golsContra;
    l.aproveitamento =
      l.jogos > 0 ? Math.round(((l.pontos / (l.jogos * 3)) * 100 + Number.EPSILON) * 10) / 10 : 0;
  }

  // Conta grupos empatados nos 4 primeiros critérios para aplicar confronto direto apenas quando empate for entre 2 clubes
  const contagemGrupo = new Map<string, number>();
  for (const l of lista) {
    const grp = `${l.pontos}|${l.vitorias}|${l.saldoGols}|${l.golsPro}`;
    contagemGrupo.set(grp, (contagemGrupo.get(grp) ?? 0) + 1);
  }

  // Critérios de desempate oficiais do Brasileirão (CBF):
  // 1. Pontos -> 2. Vitórias -> 3. Saldo de gols -> 4. Gols marcados ->
  // 5. Confronto direto (empate entre 2 clubes) -> 6. Menos cartões vermelhos ->
  // 7. Menos cartões amarelos -> 8. Ordem alfabética
  lista.sort((a, b) => {
    if (b.pontos !== a.pontos) return b.pontos - a.pontos;
    if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
    if (b.saldoGols !== a.saldoGols) return b.saldoGols - a.saldoGols;
    if (b.golsPro !== a.golsPro) return b.golsPro - a.golsPro;

    const grp = `${a.pontos}|${a.vitorias}|${a.saldoGols}|${a.golsPro}`;
    if ((contagemGrupo.get(grp) ?? 0) === 2) {
      const reg = h2h.get(chavePar(a.idClube, b.idClube));
      if (reg && reg.jogos > 0) {
        const ptsA = a.idClube < b.idClube ? reg.ptsA : reg.ptsB;
        const ptsB = a.idClube < b.idClube ? reg.ptsB : reg.ptsA;
        if (ptsB !== ptsA) return ptsB - ptsA;
        const sgA = a.idClube < b.idClube ? reg.sgA : reg.sgB;
        const sgB = a.idClube < b.idClube ? reg.sgB : reg.sgA;
        if (sgB !== sgA) return sgB - sgA;
      }
    }

    const cvA = a.cartoesVermelhos ?? 0;
    const cvB = b.cartoesVermelhos ?? 0;
    if (cvA !== cvB) return cvA - cvB;

    const caA = a.cartoesAmarelos ?? 0;
    const caB = b.cartoesAmarelos ?? 0;
    if (caA !== caB) return caA - caB;

    return a.nomeClube.localeCompare(b.nomeClube, 'pt-BR');
  });

  lista.forEach((l, idx) => {
    l.posicao = idx + 1;
    l.metade = idx < 10 ? 'cima' : 'baixo';
  });

  return lista;
}

/**
 * Retorna se cada clube está na parte de cima (1º-10º) ou de baixo (11º-20º)
 * antes do início da rodada informada.
 * Nas rodadas 1 a 5 usa a tabela final de 2025, com promovidos na parte de baixo.
 */
export function obterMetadeClubesParaRodada(
  rodada: number,
  tabelaFinal2025: ClassificacaoLinha[],
  classificacaoAntesDaRodada: ClassificacaoLinha[]
): Map<number, MetadeTabela> {
  const resultado = new Map<number, MetadeTabela>();
  if (rodada <= APP_CONFIG.season.referenceTableLastRound) {
    const mapa2025 = new Map<number, MetadeTabela>();
    for (const linha of tabelaFinal2025) {
      mapa2025.set(linha.idClube, linha.posicao <= 10 ? 'cima' : 'baixo');
    }
    for (const linha of classificacaoAntesDaRodada) {
      // Clubes promovidos não estavam no Top 10 de 2025 → parte de baixo
      resultado.set(linha.idClube, mapa2025.get(linha.idClube) ?? 'baixo');
    }
    return resultado;
  }

  for (const linha of classificacaoAntesDaRodada) {
    resultado.set(linha.idClube, linha.posicao <= 10 ? 'cima' : 'baixo');
  }
  return resultado;
}
