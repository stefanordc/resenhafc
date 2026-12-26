import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_CONFIG } from '../config/appConfig';
import {
  aplicarEdicoesNaAgenda,
  aplicarTransferenciasMercado,
  calcularClubesRemovidosDaRodada,
  calcularSuspensoesAutomaticasSumula,
  distribuirDefensoresNosSlots,
  filtrarJogosCalendario,
  incorporarJogadoresImportadosNoCatalogo,
  mercadoEstaFechadoPorConfig,
  normalizarTextoBusca,
  ordenarOpcoesPorSugestao,
  sugerirOrdemPosicoesEmMassa,
  sugerirPosicaoEmMassa,
} from '../engine/editorHelpers';
import {
  construirCaminhoAba,
  construirCaminhoAuth,
  construirCaminhoTime,
  parsearRota,
} from '../state/router';
import {
  avancarRodadaSemParticipar,
  criarEstadoInicial,
  processarRodadaRevelada,
  sincronizarEstadoComRodadaReferencia,
} from '../state/gameStore';
import {
  ADMIN_EMAIL,
  CLUBES_CORACAO_EXTRAS,
  formatarDataNascimento,
  formatarWhatsApp,
  listarClubesCoracao,
  sugerirSiglaTime,
  usuarioEhAdmin,
  validarDataNascimento,
  validarEmail,
  validarRegraSenha,
  validarWhatsApp,
} from '../state/authStore';
import {
  calcularBonusTecnico,
  calcularClassificacao,
  calcularClassificacaoLiga,
  calcularEstatisticasJogadoresCampeonato,
  calcularEstatisticasMeuTime,
  calcularEstatisticasTecnicosCampeonato,
  calcularFatorSerieB,
  calcularKCalibrado,
  calcularMetaValorizacao,
  calcularNovoPreco,
  calcularPatrimonio,
  calcularPontosJogador,
  calcularPontosTecnico,
  calcularPrecosIniciais,
  calcularSelecaoDaRodada,
  contarLigasPorModalidade,
  encontrarCraqueDaRodada,
  encontrarMaiorPontuadorTime,
  filtrarLigasPublicasVisiveis,
  filtrarRodadasVisiveisAdversario,
  gerarAnalisePosRodada,
  gerarChaveMataMata,
  listarJogadoresEmCampoNaRodada,
  mapearProximosConfrontos,
  mercadoEstaFechadoParaRodada,
  obterMetadeClubesParaRodada,
  ordenarRankingJogadores,
  podeParticiparDeLiga,
  resolverSubstituicoesEResultadoTime,
  validarEscalacao,
  verificarAlertasProximaEscalacao,
  type BootstrapDados,
  type ClassificacaoLinha,
  type DadosRodadaRevelada,
  type EntidadeMercadoResumo,
  type Escalacao,
  type EstatisticaPartidaJogador,
  type JogadorCatalogo,
  type LigaItem,
  type MembroLiga,
  type Posicao,
} from './index';

function baseStats(
  override: Partial<EstatisticaPartidaJogador> = {}
): EstatisticaPartidaJogador {
  return {
    idJogo: 1,
    idJogador: 10,
    idClube: 100,
    posicao: 'MEI',
    titular: true,
    minutosJogados: 90,
    gols: 0,
    assistencias: 0,
    finalizacoesTrave: 0,
    finalizacoesNoGolNaoEntrou: 0,
    finalizacoesFora: 0,
    desarmes: 0,
    golsSofridos: 1,
    defesasTotais: 0,
    defesasDificeis: 0,
    penaltisDefendidos: 0,
    penaltisPerdidos: 0,
    golsContra: 0,
    cartoesAmarelos: 0,
    cartoesVermelhos: 0,
    ...override,
  };
}

describe('Pontuação de jogadores', () => {
  it('soma acumulativamente gols, assistências, finalizações, faltas, pênaltis e desarmes', () => {
    const res = calcularPontosJogador(
      baseStats({
        posicao: 'ATA',
        gols: 2, // +20
        assistencias: 1, // +5
        finalizacoesTrave: 1, // +3
        finalizacoesNoGolNaoEntrou: 2, // +2 (1 cada)
        finalizacoesFora: 3, // +1.5 (0.5 cada)
        faltasSofridas: 2, // +1 (0.5 cada)
        penaltisSofridos: 1, // +1
        desarmes: 2, // +3 (1.5 cada)
      })
    );
    expect(res.total).toBe(36.5);
    expect(res.itens.map((i) => i.chave)).toEqual([
      'gol',
      'assistencia',
      'trave',
      'finalizacao_gol',
      'finalizacao_fora',
      'falta_sofrida',
      'penalti_sofrido',
      'desarme',
    ]);
  });

  it('acumula corretamente eventos positivos e negativos na mesma partida (gol + pênalti perdido / expulsão / faltas / passes errados)', () => {
    // 1 gol (+10) + 1 pênalti perdido para fora (-5) + 1 falta cometida (-0.3) + 3 passes errados (-0.3) + 2 impedimentos (-0.2) = 4.2
    const golEPenalti = calcularPontosJogador(
      baseStats({
        posicao: 'ATA',
        gols: 1,
        penaltisPerdidos: 1,
        penaltisPerdidosFora: 1,
        faltasCometidas: 1,
        passesErrados: 3,
        impedimentos: 2,
      })
    );
    expect(golEPenalti.total).toBe(4.2);

    // 1 gol (+10) + cartão vermelho (-5) = +5
    const golEExpulsao = calcularPontosJogador(
      baseStats({
        posicao: 'MEI',
        gols: 1,
        cartoesVermelhos: 1,
      })
    );
    expect(golEExpulsao.total).toBe(5);

    // Pênalti perdido na trave (-4) acumula com finalização na trave (+3) -> líquido -1
    const penaltiTrave = calcularPontosJogador(
      baseStats({
        posicao: 'ATA',
        finalizacoesTrave: 1,
        penaltisPerdidos: 1,
        penaltisPerdidosTrave: 1,
      })
    );
    expect(penaltiTrave.total).toBe(-1);

    // Pênalti perdido defendido (-3) + pênalti cometido (-2) = -5
    const penaltiDefECometido = calcularPontosJogador(
      baseStats({
        posicao: 'DEF',
        penaltisPerdidos: 1,
        penaltisPerdidosDefendido: 1,
        penaltisCometidos: 1,
      })
    );
    expect(penaltiDefECometido.total).toBe(-5);
  });

  it('aplica sem sofrer gol apenas para GOL e DEF conforme minutos em campo', () => {
    // DEF com 11+ min sem sofrer gol: +5
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 11, golsSofridos: 0 }))
        .total
    ).toBe(5);
    // DEF com 1 a 10 min sem sofrer gol: +2
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 10, golsSofridos: 0 }))
        .total
    ).toBe(2);
    // DEF com 1 min sem sofrer gol: +2
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 1, golsSofridos: 0 }))
        .total
    ).toBe(2);
    // DEF que sofreu gol em campo: 0 (não ganha SG e não perde -1 por gol sofrido)
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 90, golsSofridos: 2 }))
        .total
    ).toBe(0);
    // MEI e ATA não ganham bônus de sem sofrer gol
    expect(
      calcularPontosJogador(baseStats({ posicao: 'MEI', minutosJogados: 90, golsSofridos: 0 }))
        .total
    ).toBe(0);
    expect(
      calcularPontosJogador(baseStats({ posicao: 'ATA', minutosJogados: 90, golsSofridos: 0 }))
        .total
    ).toBe(0);
  });

  it('evita dupla contagem nas defesas do goleiro (pênalti defendido, grande defesa e defesa)', () => {
    // 5 defesas totais, sendo 1 pênalti defendido (+10), 2 grandes defesas (+6), logo 2 defesas (+2)
    // 1 gol sofrido (-1) -> total = 17
    const res = calcularPontosJogador(
      baseStats({
        posicao: 'GOL',
        minutosJogados: 90,
        defesasTotais: 5,
        penaltisDefendidos: 1,
        defesasDificeis: 2,
        golsSofridos: 1,
      })
    );
    expect(res.total).toBe(17);
    const porChave = Object.fromEntries(res.itens.map((i) => [i.chave, i.quantidade]));
    expect(porChave.penalti_defendido).toBe(1);
    expect(porChave.defesa_dificil).toBe(2);
    expect(porChave.defesa_simples).toBe(2);
    expect(porChave.gol_sofrido).toBe(1);
  });

  it('limita defesa difícil ao máximo de defesas não-pênalti quando há ruído nos dados', () => {
    const res = calcularPontosJogador(
      baseStats({
        posicao: 'GOL',
        defesasTotais: 1,
        penaltisDefendidos: 0,
        defesasDificeis: 2, // anomalia maior que defesasTotais
        golsSofridos: 0, // +5 SG
      })
    );
    // 1 grande defesa (+3) + SG (+5) = 8
    expect(res.total).toBe(8);
  });

  it('substitui cartão amarelo (-1) pelo vermelho (-5), inclusive segundo amarelo', () => {
    const apenasAmarelo = calcularPontosJogador(
      baseStats({ cartoesAmarelos: 1, cartoesVermelhos: 0 })
    );
    expect(apenasAmarelo.total).toBe(-1);

    const segundoAmareloEVermelho = calcularPontosJogador(
      baseStats({ cartoesAmarelos: 2, cartoesVermelhos: 1 })
    );
    expect(segundoAmareloEVermelho.total).toBe(-5);
    expect(segundoAmareloEVermelho.itens).toHaveLength(1);
    expect(segundoAmareloEVermelho.itens[0]?.chave).toBe('cartao_vermelho');
  });

  it('aplica pênalti perdido para fora (-5) e gol contra (-3)', () => {
    const res = calcularPontosJogador(baseStats({ penaltisPerdidos: 1, golsContra: 1 }));
    expect(res.total).toBe(-8);
  });
});

describe('Técnico e classificação', () => {
  it('aplica corretamente toda a tabela de bônus de técnico', () => {
    expect(calcularBonusTecnico('cima', 'baixo', 'V')).toBe(2);
    expect(calcularBonusTecnico('cima', 'baixo', 'E')).toBe(0);
    expect(calcularBonusTecnico('cima', 'baixo', 'D')).toBe(-2);

    expect(calcularBonusTecnico('baixo', 'cima', 'V')).toBe(3);
    expect(calcularBonusTecnico('baixo', 'cima', 'E')).toBe(1);
    expect(calcularBonusTecnico('baixo', 'cima', 'D')).toBe(-1);

    expect(calcularBonusTecnico('cima', 'cima', 'V')).toBe(1);
    expect(calcularBonusTecnico('cima', 'cima', 'E')).toBe(0);
    expect(calcularBonusTecnico('cima', 'cima', 'D')).toBe(-1);

    expect(calcularBonusTecnico('baixo', 'baixo', 'V')).toBe(1);
    expect(calcularBonusTecnico('baixo', 'baixo', 'E')).toBe(0);
    expect(calcularBonusTecnico('baixo', 'baixo', 'D')).toBe(-1);
  });

  it('calcula pontos do técnico como média dos titulares + bônus de resultado + gols (+0,20/-0,20) + SG (+5)', () => {
    // Sem placar informado (compatibilidade) -> apenas média + bônus
    const base = calcularPontosTecnico([10, 5, 2, 0, 8, 4, 6, 3, 7, 5, 5], 'baixo', 'cima', 'V');
    expect(base.mediaTitulares).toBe(5);
    expect(base.bonus).toBe(3);
    expect(base.total).toBe(8);

    // Vitória por 2x0 (sem sofrer gol): média 5 + bônus 3 + gols (+0,40) + SG (+5) = 13,40
    const comSG = calcularPontosTecnico(
      [10, 5, 2, 0, 8, 4, 6, 3, 7, 5, 5],
      'baixo',
      'cima',
      'V',
      2,
      0
    );
    expect(comSG.bonusGols).toBe(0.4);
    expect(comSG.bonusSemSofrerGol).toBe(5);
    expect(comSG.total).toBe(13.4);

    // Derrota por 1x3 (sofreu 3 gols, marcou 1): média 5 + bônus -2 + gols (-0,40) + SG (0) = 2,60
    const sofreuGols = calcularPontosTecnico(
      [10, 5, 2, 0, 8, 4, 6, 3, 7, 5, 5],
      'cima',
      'baixo',
      'D',
      1,
      3
    );
    expect(sofreuGols.bonusGols).toBe(-0.4);
    expect(sofreuGols.bonusSemSofrerGol).toBe(0);
    expect(sofreuGols.total).toBe(2.6);
  });

  it('usa tabela de 2025 nas rodadas 1 a 5 (com promovidos na parte de baixo) e tabela atual a partir da 6', () => {
    const clubes = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      nome: `Clube ${String(i + 1).padStart(2, '0')}`,
    }));
    const tabela2025: ClassificacaoLinha[] = clubes.slice(0, 16).map((c, idx) => ({
      posicao: idx + 1,
      idClube: c.id,
      nomeClube: c.nome,
      pontos: 80 - idx * 2,
      jogos: 38,
      vitorias: 20 - idx,
      empates: 10,
      derrotas: 8 + idx,
      golsPro: 50,
      golsContra: 30,
      saldoGols: 20,
      metade: idx < 10 ? 'cima' : 'baixo',
    }));
    // Clube 20 (promovido) lidera em 2026 após 5 rodadas
    const classifAtual = calcularClassificacao(clubes, [
      { idMandante: 20, idVisitante: 1, golsMandante: 3, golsVisitante: 0 },
    ]);

    const r5 = obterMetadeClubesParaRodada(5, tabela2025, classifAtual);
    expect(r5.get(20)).toBe('baixo'); // promovido continua em baixo até rodada 5
    expect(r5.get(1)).toBe('cima'); // 1º em 2025 continua em cima até rodada 5

    const r6 = obterMetadeClubesParaRodada(6, tabela2025, classifAtual);
    expect(r6.get(20)).toBe('cima'); // a partir da rodada 6 vale a classificação atual
  });
});

describe('Preço inicial e valorização', () => {
  it('calcula fator Série B -> Série A corretamente', () => {
    const fator = calcularFatorSerieB([
      { mediaB: 5, mediaA: 4 },
      { mediaB: 10, mediaA: 8 },
    ]);
    expect(fator).toBe(0.8);
  });

  it('calcula preço inicial com shrinkage, percentil na posição e 5,08 para sem histórico', () => {
    const precos = calcularPrecosIniciais(
      [
        {
          id: 1,
          grupo: 'ATA',
          origem: 'serie_a_2025',
          temporadaUsada: 2025,
          jogos: 30,
          somaPontosBruta: 300, // média 10
        },
        {
          id: 2,
          grupo: 'ATA',
          origem: 'serie_b_2025',
          temporadaUsada: 2025,
          jogos: 30,
          somaPontosBruta: 200, // média 6.67 * 0.75 = 5.0
        },
        {
          id: 3,
          grupo: 'ATA',
          origem: 'serie_a_2025',
          temporadaUsada: 2025,
          jogos: 30,
          somaPontosBruta: 90, // média 3
        },
        {
          id: 4,
          grupo: 'ATA',
          origem: 'sem_historico',
          temporadaUsada: null,
          jogos: 0,
          somaPontosBruta: 0,
        },
      ],
      { ATA: 5 },
      0.75
    );

    expect(precos.get(1)?.precoInicial).toBe(20); // p = 1.0 -> 3 + 17*1 = 20
    expect(precos.get(2)?.precoInicial).toBe(7.25); // p = 0.5 -> 3 + 17*0.25 = 7.25
    expect(precos.get(3)?.precoInicial).toBe(3); // p = 0.0 -> 3
    expect(precos.get(4)?.precoInicial).toBe(5.08); // p = 0.35 -> 3 + 17*0.1225 = 5.0825 -> 5.08
  });

  it('calcula meta, variação limitada a +-2,5, piso em 1 e mantém preço se não jogar', () => {
    const k = calcularKCalibrado(4.8, 8.0);
    expect(k).toBe(0.6);
    expect(calcularMetaValorizacao(10, k)).toBe(6);

    // Jogou e fez 16 pontos (meta 6): 0.15 * 10 = +1.50
    const subiu = calcularNovoPreco(10, 16, true, { k });
    expect(subiu.variacao).toBe(1.5);
    expect(subiu.novoPreco).toBe(11.5);

    // Jogou e fez 40 pontos -> variação travada em +2.5
    const teto = calcularNovoPreco(10, 40, true, { k });
    expect(teto.variacao).toBe(2.5);
    expect(teto.novoPreco).toBe(12.5);

    // Jogou e desabou com preço baixo -> piso em 1.00
    const piso = calcularNovoPreco(2, -20, true, { k });
    expect(piso.novoPreco).toBe(1);
    expect(piso.variacao).toBe(-1);

    // Não jogou -> preço inalterado
    const ausente = calcularNovoPreco(10, 0, false, { k });
    expect(ausente.variacao).toBe(0);
    expect(ausente.novoPreco).toBe(10);
  });
});

describe('Escalação, reservas e patrimônio', () => {
  const jogadores = new Map<number, EntidadeMercadoResumo>([
    [1, { id: 1, posicao: 'GOL', idClube: 1, precoAtual: 8 }],
    [2, { id: 2, posicao: 'DEF', idClube: 1, precoAtual: 7 }],
    [3, { id: 3, posicao: 'DEF', idClube: 1, precoAtual: 9 }],
    [4, { id: 4, posicao: 'DEF', idClube: 2, precoAtual: 6 }],
    [5, { id: 5, posicao: 'DEF', idClube: 2, precoAtual: 8 }],
    [6, { id: 6, posicao: 'MEI', idClube: 2, precoAtual: 10 }],
    [7, { id: 7, posicao: 'MEI', idClube: 3, precoAtual: 8 }],
    [8, { id: 8, posicao: 'MEI', idClube: 3, precoAtual: 7 }],
    [9, { id: 9, posicao: 'ATA', idClube: 3, precoAtual: 12 }],
    [10, { id: 10, posicao: 'ATA', idClube: 4, precoAtual: 10 }],
    [11, { id: 11, posicao: 'ATA', idClube: 4, precoAtual: 9 }],
    // Reservas
    [12, { id: 12, posicao: 'DEF', idClube: 5, precoAtual: 6 }], // válido (<= 6)
    [13, { id: 13, posicao: 'DEF', idClube: 5, precoAtual: 6.5 }], // caro demais (> 6)
  ]);
  const tecnicos = new Map<number, EntidadeMercadoResumo>([
    [101, { id: 101, idClube: 1, precoAtual: 5 }],
    [102, { id: 102, idClube: 2, precoAtual: 5 }],
  ]);

  const escalacaoValida: Escalacao = {
    formacao: '4-3-3',
    titulares: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    reservas: { DEF: 12 },
    idTecnico: 101,
  };

  it('valida orçamento, formação, limite de 5 por clube e preço do reserva', () => {
    const ok = validarEscalacao(escalacaoValida, 100, jogadores, tecnicos);
    expect(ok.valida).toBe(true);
    expect(ok.custoTotal).toBe(99);

    // Reserva mais caro que o titular mais barato da posição -> inválido
    const reservaCaro = validarEscalacao(
      { ...escalacaoValida, reservas: { DEF: 13 } },
      100,
      jogadores,
      tecnicos
    );
    expect(reservaCaro.valida).toBe(false);

    // Estoura orçamento -> inválido
    const semGrana = validarEscalacao(escalacaoValida, 98, jogadores, tecnicos);
    expect(semGrana.valida).toBe(false);
  });

  it('bloqueia quando titulares + técnico passam de 5 do mesmo clube', () => {
    const mapClube1 = new Map(jogadores);
    mapClube1.set(4, { id: 4, posicao: 'DEF', idClube: 1, precoAtual: 6 });
    mapClube1.set(5, { id: 5, posicao: 'DEF', idClube: 1, precoAtual: 8 });
    // Agora clube 1 tem 5 titulares (1,2,3,4,5) + técnico 101 = 6
    const res = validarEscalacao(escalacaoValida, 100, mapClube1, tecnicos);
    expect(res.valida).toBe(false);
    expect(res.erros.some((e) => e.includes('Limite de 5'))).toBe(true);
  });

  it('cobre apenas 1 titular ausente da mesma posição com o reserva', () => {
    const posicoes = new Map<number, Posicao>();
    for (const [id, j] of jogadores.entries()) {
      if (j.posicao) posicoes.set(id, j.posicao);
    }
    const pontuacoes: Record<number, { total: number; itens: []; jogou: boolean }> = {
      1: { total: 6, itens: [], jogou: true },
      // 2 e 3 (ambos DEF) NÃO jogaram!
      4: { total: 5, itens: [], jogou: true },
      5: { total: 5, itens: [], jogou: true },
      6: { total: 4, itens: [], jogou: true },
      7: { total: 4, itens: [], jogou: true },
      8: { total: 4, itens: [], jogou: true },
      9: { total: 10, itens: [], jogou: true },
      10: { total: 2, itens: [], jogou: true },
      11: { total: 2, itens: [], jogou: true },
      12: { total: 7, itens: [], jogou: true }, // reserva DEF entra só no lugar de 1 ausente
    };

    const res = resolverSubstituicoesEResultadoTime(escalacaoValida, posicoes, pontuacoes, 5);
    expect(res.substituicoes).toHaveLength(1);
    expect(res.substituicoes[0]?.idReservaEntrou).toBe(12);
    expect(res.substituicoes[0]?.idTitularAusente).toBe(2);
    // Titulares que jogaram (6+5+5+4+4+4+10+2+2 = 42) + reserva (7) + técnico (5) = 54
    expect(res.totalPontos).toBe(54);
  });

  it('calcula patrimônio como caixa + preços atuais dos titulares e técnico (sem reservas)', () => {
    const precosJ = Object.fromEntries(Array.from(jogadores.values()).map((j) => [j.id, j.precoAtual]));
    const precosT = { 101: 5 };
    expect(calcularPatrimonio(1, escalacaoValida, precosJ, precosT)).toBe(100);
  });
});

describe('Garantias de configuração e anti-spoiler', () => {
  it('mantém o nome do app exclusivamente em appConfig.ts', () => {
    const raiz = path.resolve(__dirname, '../..');
    const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf-8');
    expect(html).not.toContain(APP_CONFIG.name);
  });

  it('garante que bootstrap.json não contém placares nem estatísticas de 2026', () => {
    const caminho = path.resolve(__dirname, '../../public/data/bootstrap.json');
    if (!fs.existsSync(caminho)) return;
    const raw = fs.readFileSync(caminho, 'utf-8');
    const data = JSON.parse(raw) as { agenda: Record<string, unknown>[] };
    expect(data.agenda).toHaveLength(380);
    for (const jogo of data.agenda) {
      expect(jogo).not.toHaveProperty('golsMandante');
      expect(jogo).not.toHaveProperty('golsVisitante');
      expect(jogo).not.toHaveProperty('gols');
    }
  });
});

describe('Análise pós-rodada e próximo adversário', () => {
  it('mapeia corretamente o próximo adversário e mando (Casa/Fora) de cada clube', () => {
    const clubes = new Map([
      [1, { id: 1, nome: 'Flamengo', sigla: 'FLA', urlEscudo: null, corPrimaria: '#000', corSecundaria: '#fff', promovido2026: false }],
      [2, { id: 2, nome: 'Palmeiras', sigla: 'PAL', urlEscudo: null, corPrimaria: '#000', corSecundaria: '#fff', promovido2026: false }],
    ]);
    const mapa = mapearProximosConfrontos(
      [{ idJogo: 99, rodada: 2, data: '2026-02-04', hora: '21:30', estadio: 'Maracanã', idMandante: 1, idVisitante: 2 }],
      2,
      clubes
    );
    expect(mapa.get(1)?.adversario.nome).toBe('Palmeiras');
    expect(mapa.get(1)?.mando).toBe('C');
    expect(mapa.get(2)?.adversario.nome).toBe('Flamengo');
    expect(mapa.get(2)?.mando).toBe('F');
  });

  it('gera destaques positivos, negativos, análise de histórico e benchmark da rodada', () => {
    const jogs = new Map([
      [1, { id: 1, nome: 'Craque', posicao: 'ATA' as Posicao, idClubeInicial: 1, urlFoto: null, precoInicial: 10, origemPreco: { origem: 'sem_historico' as const, temporadaUsada: null, jogos: 0, somaPontosBruta: 0, mediaBruta: null, notaAjustada: null, percentil: 0.35 }, historico: [] }],
      [2, { id: 2, nome: 'Decepção', posicao: 'MEI' as Posicao, idClubeInicial: 1, urlFoto: null, precoInicial: 10, origemPreco: { origem: 'sem_historico' as const, temporadaUsada: null, jogos: 0, somaPontosBruta: 0, mediaBruta: null, notaAjustada: null, percentil: 0.35 }, historico: [] }],
    ]);
    const analise = gerarAnalisePosRodada({
      rodada: 2,
      escalacao: { formacao: '4-3-3', titulares: [1, 2], reservas: {}, idTecnico: null },
      pontosTotal: 60,
      pontosTecnico: 0,
      custoEscalacao: 90,
      substituicoes: [],
      valorizacoesJogadores: { 1: { variacao: 1.8 }, 2: { variacao: -1.1 } },
      valorizacaoTecnico: null,
      dadosRodada: {
        rodada: 2,
        partidas: [],
        estatisticasJogadores: {},
        pontuacoesJogadores: {
          1: { total: 18, itens: [{ chave: 'gol', rotulo: 'Gol', quantidade: 1, pontosUnitarios: 10, pontosTotal: 10 }], jogou: true },
          2: { total: -3, itens: [{ chave: 'penalti_perdido', rotulo: 'Pênalti perdido', quantidade: 1, pontosUnitarios: -5, pontosTotal: -5 }], jogou: true },
        },
        pontuacoesTecnicos: {},
        transferenciasReveladas: [],
        tecnicosClubeRevelados: [],
      },
      jogadoresPorId: jogs,
      tecnicosPorId: new Map(),
      historicoCompleto: [
        { rodada: 1, pontosTotal: 45 },
        { rodada: 2, pontosTotal: 60 },
      ],
    });
    expect(analise.positivos[0]?.nome).toBe('Craque');
    expect(analise.negativos[0]?.nome).toBe('Decepção');
    expect(analise.historico.bateuRecordePessoal).toBe(true);
    expect(analise.historico.mediaHistorica).toBe(52.5);
    expect(analise.comunidade.mediaMercadoRodada).toBeGreaterThan(0);
  });
});

describe('Transferências de clube por rodada', () => {
  it('garante que todo jogador e técnico aparece no clube correto em todas as 38 rodadas', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const clubesJog = new Map<number, number>(
      bootstrap.jogadores.map((j) => [j.id, j.idClubeInicial])
    );
    const clubesTec = new Map<number, number>(
      bootstrap.tecnicos.map((t) => [t.id, t.idClubeInicial])
    );

    const chapecoenseId = bootstrap.clubes.find((c) => c.nome === 'Chapecoense')?.id;
    const bahiaId = bootstrap.clubes.find((c) => c.nome === 'Bahia')?.id;
    const leoVieiraId = 166279;

    for (let r = 1; r <= 38; r++) {
      const arq = path.join(dataDir, 'rodadas', `rodada-${String(r).padStart(2, '0')}.json`);
      const dados = JSON.parse(fs.readFileSync(arq, 'utf-8')) as DadosRodadaRevelada;

      if (chapecoenseId && bahiaId) {
        if (r <= 8) {
          expect(clubesJog.get(leoVieiraId)).toBe(chapecoenseId);
        } else {
          expect(clubesJog.get(leoVieiraId)).toBe(bahiaId);
        }
      }

      for (const [idStr, st] of Object.entries(dados.estatisticasJogadores)) {
        expect(clubesJog.get(Number(idStr))).toBe(st.idClube);
      }
      for (const [idStr, pt] of Object.entries(dados.pontuacoesTecnicos)) {
        expect(clubesTec.get(Number(idStr))).toBe(pt.idClube);
      }

      for (const tr of dados.transferenciasReveladas) {
        clubesJog.set(tr.idJogador, tr.novoIdClube);
      }
      for (const tr of dados.tecnicosClubeRevelados) {
        clubesTec.set(tr.idTecnico, tr.novoIdClube);
      }
    }
  });

  it('muda Léo Vieira da Chapecoense para o Bahia ao avançar da rodada 8 para a rodada 9', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const chapecoenseId = bootstrap.clubes.find((c) => c.nome === 'Chapecoense')!.id;
    const bahiaId = bootstrap.clubes.find((c) => c.nome === 'Bahia')!.id;
    const leoVieiraId = 166279;

    let estado = criarEstadoInicial(bootstrap);
    for (let r = 1; r <= 8; r++) {
      expect(estado.rodadaAtual).toBe(r);
      expect(estado.clubesAtuaisJogadores[leoVieiraId]).toBe(chapecoenseId);
      const arq = path.join(dataDir, 'rodadas', `rodada-${String(r).padStart(2, '0')}.json`);
      const dados = JSON.parse(fs.readFileSync(arq, 'utf-8')) as DadosRodadaRevelada;
      estado = processarRodadaRevelada(estado, dados, bootstrap).proximoEstado;
    }

    expect(estado.rodadaAtual).toBe(9);
    expect(estado.clubesAtuaisJogadores[leoVieiraId]).toBe(bahiaId);
  });

  it('mantém clubesTemporada em bootstrap.json com todos os clubes em que cada jogador entrou em campo', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const clubesReais = new Map<number, number[]>();

    for (let r = 1; r <= 38; r++) {
      const arq = path.join(dataDir, 'rodadas', `rodada-${String(r).padStart(2, '0')}.json`);
      const dados = JSON.parse(fs.readFileSync(arq, 'utf-8')) as DadosRodadaRevelada;
      for (const [idStr, st] of Object.entries(dados.estatisticasJogadores)) {
        if (st.minutosJogados <= 0) continue;
        const id = Number(idStr);
        const lista = clubesReais.get(id) ?? [];
        if (!lista.includes(st.idClube)) {
          lista.push(st.idClube);
        }
        clubesReais.set(id, lista);
      }
    }

    for (const j of bootstrap.jogadores) {
      expect(j.clubesTemporada).toEqual(clubesReais.get(j.id));
    }

    const chapecoenseId = bootstrap.clubes.find((c) => c.nome === 'Chapecoense')!.id;
    const bahiaId = bootstrap.clubes.find((c) => c.nome === 'Bahia')!.id;
    const golsBahia = bootstrap.jogadores.filter(
      (j) => (j.posicaoDetalhada ?? j.posicao) === 'GOL' && j.clubesTemporada?.includes(bahiaId)
    );
    expect(golsBahia.map((j) => j.nome).sort()).toEqual(['João Paulo', 'Léo Vieira', 'Ronaldo']);

    const leo = bootstrap.jogadores.find((j) => j.id === 166279)!;
    expect(leo.clubesTemporada).toEqual([chapecoenseId, bahiaId]);
  });
});

describe('Validação de cadastro e autenticação', () => {
  it('valida regra da senha (6+ chars, maiúscula, minúscula, número e especial)', () => {
    expect(validarRegraSenha('Ab1!x').valida).toBe(false); // 5 chars
    expect(validarRegraSenha('ab1!xy').valida).toBe(false); // sem maiúscula
    expect(validarRegraSenha('AB1!XY').valida).toBe(false); // sem minúscula
    expect(validarRegraSenha('Abc!xy').valida).toBe(false); // sem número
    expect(validarRegraSenha('Abc123').valida).toBe(false); // sem especial
    expect(validarRegraSenha('Resenha@1').valida).toBe(true);
    expect(validarRegraSenha('Ab1!cd').valida).toBe(true);
  });

  it('formata e valida data de nascimento, WhatsApp e e-mail', () => {
    expect(formatarDataNascimento('15081995')).toBe('15/08/1995');
    expect(validarDataNascimento('15/08/1995')).toBe(true);
    expect(validarDataNascimento('31/02/1995')).toBe(false);

    expect(formatarWhatsApp('11987654321')).toBe('(11) 98765-4321');
    expect(validarWhatsApp('(11) 98765-4321')).toBe(true);
    expect(validarWhatsApp('(11) 987')).toBe(false);

    expect(validarEmail('tecnico@resenhafc.com.br')).toBe(true);
    expect(validarEmail('invalido@')).toBe(false);
  });

  it('libera acesso admin à aba Editar exclusivamente para stefanobrunofaria@gmail.com', () => {
    expect(ADMIN_EMAIL).toBe('stefanobrunofaria@gmail.com');
    expect(usuarioEhAdmin({ email: 'stefanobrunofaria@gmail.com' })).toBe(true);
    expect(usuarioEhAdmin({ email: 'STEFANOBRUNOFARIA@GMAIL.COM' })).toBe(true);
    expect(usuarioEhAdmin({ email: 'outro@gmail.com' })).toBe(false);
    expect(usuarioEhAdmin(null)).toBe(false);
  });

  it('inclui os clubes extras na lista ordenada de clube do coração', () => {
    const lista = listarClubesCoracao([{ nome: 'Bahia' }, { nome: 'Flamengo' }]);
    for (const extra of CLUBES_CORACAO_EXTRAS) {
      expect(lista).toContain(extra);
    }
    expect(lista).toContain('Bahia');
    expect(lista).toContain('Flamengo');
    expect(lista).toContain('Novorizontino');
    expect(lista).toContain('Vila Nova-GO');
    expect(lista).toContain('Atlético-GO');
    expect(lista).toContain('Goiás');
    expect(lista).toContain('Sport');
    expect(lista).toContain('América-MG');
    expect(lista).toContain('Juventude');
    expect(lista).toContain('Paysandu');
  });

  it('sugere automaticamente sigla de 3 letras maiúsculas a partir do nome do time', () => {
    expect(sugerirSiglaTime('Resenha do Stefano')).toBe('RST');
    expect(sugerirSiglaTime('Clube Atlético Mineiro')).toBe('CAM');
    expect(sugerirSiglaTime('Flamengo')).toBe('FLA');
    expect(sugerirSiglaTime('Grêmio Gaúcho')).toBe('GGA');
    expect(sugerirSiglaTime('')).toBe('');
  });
});

describe('Sugestão automática de posição em massa no editor', () => {
  const criarJog = (
    id: number,
    idClube: number,
    posicao: Posicao,
    posicaoDetalhada: 'GOL' | 'DEF' | 'LAT' | 'ZAG' | 'VOL' | 'MEI' | 'ATA'
  ) => ({
    id,
    nome: `Jog ${id}`,
    posicao,
    posicaoDetalhada,
    idClubeInicial: idClube,
    clubesTemporada: [idClube],
    urlFoto: null,
    precoInicial: 8,
    origemPreco: {
      origem: 'sem_historico' as const,
      temporadaUsada: null,
      jogos: 0,
      somaPontosBruta: 0,
      mediaBruta: null,
      notaAjustada: null,
      percentil: 0.35,
    },
    historico: [],
  });

  it('sugere ZAG para defensores até 2 zagueiros preenchidos e LAT quando já houver mais de 2', () => {
    const d1 = criarJog(1, 10, 'DEF', 'DEF');
    const z1 = criarJog(2, 10, 'DEF', 'ZAG');
    const z2 = criarJog(3, 10, 'DEF', 'ZAG');
    const z3 = criarJog(4, 10, 'DEF', 'ZAG');

    // Com 2 zagueiros preenchidos (<= 2) -> 1ª sugestão ZAG, 2ª sugestão LAT
    const ordemAte2 = sugerirOrdemPosicoesEmMassa({
      selecionados: [d1],
      todosJogadores: [d1, z1, z2],
      filtroClube: 10,
      clubesAtuaisJogadores: {},
    });
    expect(ordemAte2).toEqual(['ZAG', 'LAT']);
    expect(ordenarOpcoesPorSugestao(ordemAte2).slice(0, 2).map((o) => o.id)).toEqual(['ZAG', 'LAT']);
    expect(
      sugerirPosicaoEmMassa({
        selecionados: [d1],
        todosJogadores: [d1, z1, z2],
        filtroClube: 10,
        clubesAtuaisJogadores: {},
      })
    ).toBe('ZAG');

    // Com 3 zagueiros preenchidos (> 2) -> 1ª sugestão LAT, 2ª sugestão ZAG
    const ordemMais2 = sugerirOrdemPosicoesEmMassa({
      selecionados: [d1],
      todosJogadores: [d1, z1, z2, z3],
      filtroClube: 10,
      clubesAtuaisJogadores: {},
    });
    expect(ordemMais2).toEqual(['LAT', 'ZAG']);
    expect(ordenarOpcoesPorSugestao(ordemMais2).slice(0, 2).map((o) => o.id)).toEqual(['LAT', 'ZAG']);
    expect(
      sugerirPosicaoEmMassa({
        selecionados: [d1],
        todosJogadores: [d1, z1, z2, z3],
        filtroClube: 10,
        clubesAtuaisJogadores: {},
      })
    ).toBe('LAT');
  });

  it('sugere VOL para meias e MEI para atacantes', () => {
    const m1 = criarJog(10, 10, 'MEI', 'MEI');
    const a1 = criarJog(20, 10, 'ATA', 'ATA');

    expect(
      sugerirPosicaoEmMassa({
        selecionados: [m1],
        todosJogadores: [m1, a1],
        filtroClube: 10,
        clubesAtuaisJogadores: {},
      })
    ).toBe('VOL');

    expect(
      sugerirPosicaoEmMassa({
        selecionados: [a1],
        todosJogadores: [m1, a1],
        filtroClube: 10,
        clubesAtuaisJogadores: {},
      })
    ).toBe('MEI');
  });

  it('posiciona laterais (LAT) nas pontas da linha defensiva em formações com 4 ou 5 defensores', () => {
    const lat1 = criarJog(101, 10, 'DEF', 'LAT');
    const lat2 = criarJog(102, 10, 'DEF', 'LAT');
    const zag1 = criarJog(103, 10, 'DEF', 'ZAG');
    const zag2 = criarJog(104, 10, 'DEF', 'ZAG');
    const zag3 = criarJog(105, 10, 'DEF', 'ZAG');
    const mapa = new Map([lat1, lat2, zag1, zag2, zag3].map((j) => [j.id, j]));

    // 4 defensores com apenas 2 laterais escalados -> laterais nas pontas (0 e 3), miolo vazio
    expect(distribuirDefensoresNosSlots([101, 102], 4, mapa)).toEqual([
      101,
      undefined,
      undefined,
      102,
    ]);

    // 4 defensores completos -> [LAT, ZAG, ZAG, LAT]
    expect(distribuirDefensoresNosSlots([103, 101, 104, 102], 4, mapa)).toEqual([
      101, 103, 104, 102,
    ]);

    // 5 defensores completos -> [LAT, ZAG, ZAG, ZAG, LAT]
    expect(distribuirDefensoresNosSlots([103, 104, 101, 105, 102], 5, mapa)).toEqual([
      101, 103, 104, 105, 102,
    ]);
  });
});

describe('Técnicos ativos por rodada', () => {
  it('disponibiliza exatamente os 20 técnicos que comandaram os clubes em cada uma das 38 rodadas', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    for (let r = 1; r <= 38; r++) {
      const arq = path.join(dataDir, 'rodadas', `rodada-${String(r).padStart(2, '0')}.json`);
      const dados = JSON.parse(fs.readFileSync(arq, 'utf-8')) as DadosRodadaRevelada;
      const esperados = Object.keys(dados.pontuacoesTecnicos)
        .map(Number)
        .sort((a, b) => a - b);
      const ativos = bootstrap.tecnicos
        .filter((t) => t.rodadasAtivas?.includes(r))
        .map((t) => t.id)
        .sort((a, b) => a - b);

      expect(ativos).toHaveLength(20);
      expect(ativos).toEqual(esperados);
    }
  });

  it('remove e reembolsa automaticamente o técnico que deixa o clube antes da próxima rodada', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    // Encontra um técnico que trabalhou na rodada R mas não na rodada R+1
    let rodadaAlvo = 0;
    let idTecnicoAlvo = 0;
    for (const t of bootstrap.tecnicos) {
      const ativas = t.rodadasAtivas ?? [];
      for (const r of ativas) {
        if (r < 38 && !ativas.includes(r + 1)) {
          rodadaAlvo = r;
          idTecnicoAlvo = t.id;
          break;
        }
      }
      if (rodadaAlvo > 0) break;
    }
    expect(rodadaAlvo).toBeGreaterThan(0);

    let estado = criarEstadoInicial(bootstrap);
    for (let r = 1; r < rodadaAlvo; r++) {
      const arq = path.join(dataDir, 'rodadas', `rodada-${String(r).padStart(2, '0')}.json`);
      const dados = JSON.parse(fs.readFileSync(arq, 'utf-8')) as DadosRodadaRevelada;
      estado = processarRodadaRevelada(estado, dados, bootstrap).proximoEstado;
    }

    const precoAntes = estado.precosTecnicos[idTecnicoAlvo] ?? 5;
    estado = {
      ...estado,
      caixa: Number((estado.caixa - precoAntes).toFixed(2)),
      escalacaoAtual: {
        ...estado.escalacaoAtual,
        idTecnico: idTecnicoAlvo,
      },
    };

    const arqAlvo = path.join(
      dataDir,
      'rodadas',
      `rodada-${String(rodadaAlvo).padStart(2, '0')}.json`
    );
    const dadosAlvo = JSON.parse(fs.readFileSync(arqAlvo, 'utf-8')) as DadosRodadaRevelada;
    const { proximoEstado, resumoRodada } = processarRodadaRevelada(estado, dadosAlvo, bootstrap);

    expect(proximoEstado.rodadaAtual).toBe(rodadaAlvo + 1);
    expect(proximoEstado.escalacaoAtual.idTecnico).toBeNull();
    // Patrimônio após a rodada deve ser preservado (preço atualizado do técnico voltou para o caixa)
    expect(proximoEstado.caixa).toBeCloseTo(resumoRodada.patrimonioDepois, 2);
  });
});

describe('Página inicial: Seleção da Rodada, rankings e alertas de indisponibilidade', () => {
  it('monta a Seleção da Rodada dinamicamente conforme a formação escolhida (4-3-3 vs 3-5-2)', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const r1 = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'rodadas', 'rodada-01.json'), 'utf-8')
    ) as DadosRodadaRevelada;
    const jogadoresPorId = new Map(bootstrap.jogadores.map((j) => [j.id, j]));
    const tecnicosPorId = new Map(bootstrap.tecnicos.map((t) => [t.id, t]));

    const sel433 = calcularSelecaoDaRodada(r1, '4-3-3', jogadoresPorId, tecnicosPorId);
    const sel352 = calcularSelecaoDaRodada(r1, '3-5-2', jogadoresPorId, tecnicosPorId);

    expect(sel433.titularesPorPosicao.GOL).toHaveLength(1);
    expect(sel433.titularesPorPosicao.DEF).toHaveLength(4);
    expect(sel433.titularesPorPosicao.MEI).toHaveLength(3);
    expect(sel433.titularesPorPosicao.ATA).toHaveLength(3);
    expect(sel433.idsTitulares).toHaveLength(11);
    expect(sel433.tecnico).not.toBeNull();

    expect(sel352.titularesPorPosicao.GOL).toHaveLength(1);
    expect(sel352.titularesPorPosicao.DEF).toHaveLength(3);
    expect(sel352.titularesPorPosicao.MEI).toHaveLength(5);
    expect(sel352.titularesPorPosicao.ATA).toHaveLength(2);
    expect(sel352.idsTitulares).toHaveLength(11);
    expect(sel352.idsTitulares).not.toEqual(sel433.idsTitulares);

    // Craque da Rodada deve ser o jogador com maior pontuação geral da rodada
    const craqueId = encontrarCraqueDaRodada(r1, jogadoresPorId);
    expect(craqueId).not.toBeNull();
    const maxPts = Math.max(
      ...Object.values(r1.pontuacoesJogadores)
        .filter((p) => p.jogou)
        .map((p) => p.total)
    );
    expect(r1.pontuacoesJogadores[craqueId!]?.total).toBe(maxPts);

    // Maior pontuador do time deve retornar o maior entre os IDs escalados
    const meuTimeIds = sel433.idsTitulares.slice(0, 5);
    const capitaoId = encontrarMaiorPontuadorTime(meuTimeIds, r1);
    expect(meuTimeIds).toContain(capitaoId);
    const maxMeuTime = Math.max(...meuTimeIds.map((id) => r1.pontuacoesJogadores[id]?.total ?? -Infinity));
    expect(r1.pontuacoesJogadores[capitaoId!]?.total).toBe(maxMeuTime);
  });

  it('ordena todos os jogadores que entraram em campo por pontuação e valorização (maior/menor)', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const r1 = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'rodadas', 'rodada-01.json'), 'utf-8')
    ) as DadosRodadaRevelada;
    const estadoInicial = criarEstadoInicial(bootstrap);
    const { proximoEstado } = processarRodadaRevelada(estadoInicial, r1, bootstrap);
    const jogadoresPorId = new Map(bootstrap.jogadores.map((j) => [j.id, j]));

    const emCampo = listarJogadoresEmCampoNaRodada(
      r1,
      jogadoresPorId,
      proximoEstado.precosJogadores,
      proximoEstado.ultimasVariacoesJogadores
    );
    expect(emCampo.length).toBeGreaterThan(200);

    const ptsDesc = ordenarRankingJogadores(emCampo, 'pontuacao', 'desc');
    const ptsAsc = ordenarRankingJogadores(emCampo, 'pontuacao', 'asc');
    expect(ptsDesc[0]!.pontos).toBeGreaterThanOrEqual(ptsDesc[ptsDesc.length - 1]!.pontos);
    expect(ptsAsc[0]!.pontos).toBeLessThanOrEqual(ptsAsc[ptsAsc.length - 1]!.pontos);

    const valDesc = ordenarRankingJogadores(emCampo, 'valorizacao', 'desc');
    const valAsc = ordenarRankingJogadores(emCampo, 'valorizacao', 'asc');
    expect(valDesc[0]!.variacao).toBeGreaterThanOrEqual(valDesc[valDesc.length - 1]!.variacao);
    expect(valAsc[0]!.variacao).toBeLessThanOrEqual(valAsc[valAsc.length - 1]!.variacao);
  });

  it('detecta titulares ou reservas suspensos/lesionados na última escalação salva', () => {
    const j1: JogadorCatalogo = {
      id: 1,
      nome: 'Zagueiro Titular',
      posicao: 'DEF',
      posicaoDetalhada: 'ZAG',
      idClubeInicial: 10,
      urlFoto: null,
      precoInicial: 8,
      origemPreco: {
        origem: 'sem_historico',
        temporadaUsada: null,
        jogos: 0,
        somaPontosBruta: 0,
        mediaBruta: null,
        notaAjustada: null,
        percentil: 0.35,
      },
      historico: [],
    };
    const j2: JogadorCatalogo = {
      ...j1,
      id: 2,
      nome: 'Atacante Reserva',
      posicao: 'ATA',
      posicaoDetalhada: 'ATA',
    };
    const alertas = verificarAlertasProximaEscalacao({
      escalacaoAtual: {
        formacao: '4-3-3',
        titulares: [1],
        reservas: { ATA: 2 },
        idTecnico: null,
      },
      jogadoresPorId: new Map<number, JogadorCatalogo>([
        [1, j1],
        [2, j2],
      ]),
      tecnicosPorId: new Map(),
      clubesAtuaisJogadores: { 1: 10, 2: 10 },
      clubesAtuaisTecnicos: {},
      indisponiveisRodadaAtual: {
        1: { idJogador: 1, rodada: 2, status: 'suspenso' },
        2: { idJogador: 2, rodada: 2, status: 'lesionado' },
      },
      rodadaAtual: 2,
    });
    expect(alertas).toHaveLength(2);
    expect(alertas[0]).toMatchObject({ id: 1, papel: 'titular', motivo: 'suspenso' });
    expect(alertas[1]).toMatchObject({ id: 2, papel: 'reserva', motivo: 'lesionado' });
  });
});

describe('Sistema de Ligas (Nacional, Pontos Corridos, Mata-Mata e Personalizadas)', () => {
  const criarMembro = (
    usuarioId: string,
    nomeTime: string,
    pontosPorRodada: Record<number, number>,
    patrimonioAtual = 100
  ): MembroLiga => ({
    usuarioId,
    nome: nomeTime,
    nomeTime,
    siglaTime: nomeTime.slice(0, 3).toUpperCase(),
    escudoModelo: 1,
    uniformeFormato: 'listrada_vertical',
    uniformeCorPrimaria: '#16803C',
    uniformeCorSecundaria: '#EAB308',
    uniformeCorGola: '#EAB308',
    uniformeCorCalcao: '#16803C',
    patrocinadorId: 'nenhum',
    pontosPorRodada,
    pontosTotaisTemporada: Object.values(pontosPorRodada).reduce((a, b) => a + b, 0),
    patrimonioAtual,
  });

  const criarLigaMock = (
    ligaId: string,
    tipo: LigaItem['tipo'],
    override: Partial<LigaItem> = {}
  ): LigaItem => ({
    ligaId,
    nome: `Liga ${ligaId}`,
    tipo,
    codigoConvite: 'ABC123',
    criadorUsuarioId: 'u1',
    rodadaInicio: 1,
    duracaoRodadas: 38,
    rodadaFim: 38,
    maxParticipantes: null,
    membros: [],
    ...override,
  });

  it('permite 1 Liga Nacional automática + até 3 de cada modalidade (máximo 10 ligas ao todo)', () => {
    const ligas: LigaItem[] = [
      criarLigaMock('nac', 'nacional'),
      criarLigaMock('pc1', 'pontos_corridos'),
      criarLigaMock('pc2', 'pontos_corridos'),
    ];

    // Liga Nacional NÃO conta no limite das 3 ligas de pontos corridos
    expect(podeParticiparDeLiga(ligas, 'pontos_corridos').permitido).toBe(true);

    ligas.push(criarLigaMock('pc3', 'pontos_corridos'));
    expect(podeParticiparDeLiga(ligas, 'pontos_corridos').permitido).toBe(false);
    expect(podeParticiparDeLiga(ligas, 'mata_mata').permitido).toBe(true);
    expect(podeParticiparDeLiga(ligas, 'personalizada').permitido).toBe(true);

    ligas.push(
      criarLigaMock('mm1', 'mata_mata'),
      criarLigaMock('mm2', 'mata_mata'),
      criarLigaMock('mm3', 'mata_mata'),
      criarLigaMock('pe1', 'personalizada'),
      criarLigaMock('pe2', 'personalizada'),
      criarLigaMock('pe3', 'personalizada')
    );

    const cont = contarLigasPorModalidade(ligas);
    expect(cont).toEqual({
      nacional: 1,
      pontos_corridos: 3,
      mata_mata: 3,
      personalizada: 3,
      total: 10,
    });
    expect(podeParticiparDeLiga(ligas, 'pontos_corridos').permitido).toBe(false);
    expect(podeParticiparDeLiga(ligas, 'mata_mata').permitido).toBe(false);
    expect(podeParticiparDeLiga(ligas, 'personalizada').permitido).toBe(false);
  });

  it('zera pontuação anterior em campeonatos personalizados e soma apenas as rodadas configuradas', () => {
    const m1 = criarMembro('u1', 'Time A', { 1: 120, 2: 40, 3: 55, 4: 90 });
    const m2 = criarMembro('u2', 'Time B', { 1: 50, 2: 70, 3: 60, 4: 30 });

    // Liga personalizada valendo por 2 rodadas (Rodada 2 e Rodada 3): R1 e R4 não contam!
    const ligaPers = criarLigaMock('pers1', 'personalizada', {
      rodadaInicio: 2,
      duracaoRodadas: 2,
      rodadaFim: 3,
      membros: [m1, m2],
    });
    const classif = calcularClassificacaoLiga(ligaPers);
    expect(classif[0]?.membro.usuarioId).toBe('u2');
    expect(classif[0]?.pontosLiga).toBe(130); // 70 + 60
    expect(classif[1]?.membro.usuarioId).toBe('u1');
    expect(classif[1]?.pontosLiga).toBe(95); // 40 + 55

    // Antes da rodada inicial (ex.: começa na R5), todos começam com 0 ponto
    const ligaFutura = criarLigaMock('pers2', 'personalizada', {
      rodadaInicio: 5,
      duracaoRodadas: 3,
      rodadaFim: 7,
      membros: [m1, m2],
    });
    const classifZero = calcularClassificacaoLiga(ligaFutura);
    expect(classifZero[0]?.pontosLiga).toBe(0);
    expect(classifZero[1]?.pontosLiga).toBe(0);
  });

  it('inicia mata-mata com 0 ponto e avança vencedores apenas pela pontuação da rodada do confronto', () => {
    const m1 = criarMembro('u1', 'Alfa FC', { 1: 150, 2: 45, 3: 60 });
    const m2 = criarMembro('u2', 'Beta FC', { 1: 20, 2: 80, 3: 90 });
    const m3 = criarMembro('u3', 'Gama FC', { 1: 140, 2: 70, 3: 50 });
    const m4 = criarMembro('u4', 'Delta FC', { 1: 30, 2: 40, 3: 85 });

    // Mata-mata de 4 times começando na Rodada 2 (R1 não conta!)
    const ligaMM = criarLigaMock('mm1', 'mata_mata', {
      rodadaInicio: 2,
      duracaoRodadas: 2,
      rodadaFim: 3,
      maxParticipantes: 4,
      membros: [m1, m2, m3, m4],
    });

    const chave = gerarChaveMataMata(ligaMM);
    expect(chave.fases).toHaveLength(2); // Semifinal (R2) e Final (R3)
    expect(chave.fases[0]?.nome).toBe('Semifinal');
    expect(chave.fases[1]?.nome).toBe('Final');
    // Na semifinal (R2): u2 (80) vence u1 (45); u3 (70) vence u4 (40)
    expect(chave.fases[0]?.confrontos[0]?.vencedor?.usuarioId).toBe('u2');
    expect(chave.fases[0]?.confrontos[1]?.vencedor?.usuarioId).toBe('u3');
    // Na final (R3): u2 (90) vence u3 (50) -> campeão u2!
    expect(chave.campeao?.usuarioId).toBe('u2');
  });
});

describe('Roteamento por URL de páginas e abas', () => {
  it('interpreta e constrói corretamente todas as rotas de páginas, sub-abas e modais', () => {
    expect(parsearRota('/').aba).toBe('inicio');
    expect(parsearRota('/inicio').aba).toBe('inicio');
    expect(parsearRota('/escalacao').aba).toBe('escalacao');
    expect(parsearRota('/jogos').aba).toBe('jogos');
    expect(parsearRota('/regras').aba).toBe('regras');
    expect(parsearRota('/historico').aba).toBe('historico');
    expect(parsearRota('/resultado/rodada-4')).toMatchObject({ aba: 'resultado', rodada: 4 });
    expect(parsearRota('/ligas/mata-mata')).toMatchObject({
      aba: 'ligas',
      filtroLigas: 'mata_mata',
    });
    expect(parsearRota('/editar/disponibilidade')).toMatchObject({
      aba: 'editar',
      subAbaEditor: 'disponibilidade',
    });
    expect(parsearRota('/editar/jogadores')).toMatchObject({
      aba: 'editar',
      subAbaEditor: 'jogador_posicao',
    });
    expect(parsearRota('/conta').modalPerfil).toBe('conta');
    expect(parsearRota('/editar-time/escudo')).toMatchObject({
      modalPerfil: 'time',
      abaTime: 'escudo',
    });
    expect(parsearRota('/cadastro').modoAuth).toBe('cadastro');

    expect(construirCaminhoAba('jogos')).toBe('/jogos');
    expect(construirCaminhoAba('escalacao')).toBe('/escalacao');
    expect(construirCaminhoAba('ligas')).toBe('/ligas');
    expect(construirCaminhoAba('ligas', { filtroLigas: 'pontos_corridos' })).toBe(
      '/ligas/pontos-corridos'
    );
    expect(construirCaminhoAba('editar', { subAbaEditor: 'disponibilidade' })).toBe(
      '/editar/disponibilidade'
    );
    expect(construirCaminhoAba('editar', { subAbaEditor: 'jogador_posicao' })).toBe(
      '/editar/jogadores'
    );
    expect(construirCaminhoAuth('cadastro')).toBe('/cadastro');
    expect(construirCaminhoTime('formato', true)).toBe('/criar-time/uniforme');
    expect(construirCaminhoTime('patrocinio', false)).toBe('/editar-time/patrocinador');
  });

  it('normaliza busca ignorando acentos e cedilha (ex.: "ze rafa" encontra "Zé Rafael")', () => {
    expect(normalizarTextoBusca('Zé Rafael').includes(normalizarTextoBusca('ze rafa'))).toBe(true);
    expect(normalizarTextoBusca('São Paulo').includes(normalizarTextoBusca('sao paulo'))).toBe(true);
    expect(normalizarTextoBusca('Grêmio').includes(normalizarTextoBusca('gremio'))).toBe(true);
    expect(normalizarTextoBusca('Léo Ortiz').includes(normalizarTextoBusca('leo ortiz'))).toBe(true);
  });

  it('interpreta e constrói corretamente as rotas da página Estatísticas e suas 3 abas', () => {
    expect(parsearRota('/estatisticas')).toMatchObject({
      aba: 'estatisticas',
      subAbaEstatisticas: 'meu_time',
    });
    expect(parsearRota('/estatisticas/meu-time')).toMatchObject({
      aba: 'estatisticas',
      subAbaEstatisticas: 'meu_time',
    });
    expect(parsearRota('/estatisticas/jogadores')).toMatchObject({
      aba: 'estatisticas',
      subAbaEstatisticas: 'jogadores',
    });
    expect(parsearRota('/estatisticas/tecnicos')).toMatchObject({
      aba: 'estatisticas',
      subAbaEstatisticas: 'tecnicos',
    });

    expect(construirCaminhoAba('estatisticas')).toBe('/estatisticas/meu-time');
    expect(construirCaminhoAba('estatisticas', { subAbaEstatisticas: 'jogadores' })).toBe(
      '/estatisticas/jogadores'
    );
    expect(construirCaminhoAba('estatisticas', { subAbaEstatisticas: 'tecnicos' })).toBe(
      '/estatisticas/tecnicos'
    );
  });
});

describe('Estatísticas (Meu Time, Jogadores e Técnicos)', () => {
  it('acumula gols, assistências, escalações e pontuação no Meu Time mesmo quando o jogador troca de clube', () => {
    const origemBase = {
      origem: 'sem_historico' as const,
      temporadaUsada: null,
      jogos: 0,
      somaPontosBruta: 0,
      mediaBruta: null,
      notaAjustada: null,
      percentil: 0.35,
    };

    const jogadoresPorId = new Map([
      [
        10,
        {
          id: 10,
          nome: 'Artilheiro Viajante',
          posicao: 'ATA' as Posicao,
          posicaoDetalhada: 'ATA' as const,
          idClubeInicial: 1,
          urlFoto: null,
          precoInicial: 10,
          origemPreco: origemBase,
          historico: [],
        },
      ],
      [
        20,
        {
          id: 20,
          nome: 'Garçom Fiel',
          posicao: 'MEI' as Posicao,
          posicaoDetalhada: 'MEI' as const,
          idClubeInicial: 1,
          urlFoto: null,
          precoInicial: 8,
          origemPreco: origemBase,
          historico: [],
        },
      ],
    ]);

    const criarStat = (
      idJogador: number,
      idClube: number,
      posicao: Posicao,
      gols: number,
      assistencias: number
    ) => ({
      idJogo: 1000 + idClube,
      idJogador,
      idClube,
      posicao,
      titular: true,
      minutosJogados: 90,
      gols,
      assistencias,
      finalizacoesTrave: 0,
      finalizacoesNoGolNaoEntrou: 1,
      finalizacoesFora: 1,
      faltasSofridas: 1,
      penaltisSofridos: 0,
      desarmes: 2,
      golsSofridos: 0,
      defesasTotais: 0,
      defesasDificeis: 0,
      penaltisDefendidos: 0,
      penaltisPerdidos: 0,
      penaltisPerdidosFora: 0,
      penaltisPerdidosDefendido: 0,
      penaltisPerdidosTrave: 0,
      impedimentos: 0,
      golsContra: 0,
      cartoesAmarelos: 0,
      cartoesVermelhos: 0,
      faltasCometidas: 0,
      penaltisCometidos: 0,
      passesErrados: 0,
    });

    const rodadasReveladas: Record<number, DadosRodadaRevelada> = {
      1: {
        rodada: 1,
        partidas: [],
        estatisticasJogadores: {
          10: criarStat(10, 1, 'ATA', 2, 0), // Clube 1: 2 gols
          20: criarStat(20, 1, 'MEI', 0, 2), // Clube 1: 2 assistências
        },
        pontuacoesJogadores: {
          10: { total: 22.5, itens: [], jogou: true },
          20: { total: 14.0, itens: [], jogou: true },
        },
        pontuacoesTecnicos: {},
        transferenciasReveladas: [{ idJogador: 10, novoIdClube: 2 }],
        tecnicosClubeRevelados: [],
      },
      2: {
        rodada: 2,
        partidas: [],
        estatisticasJogadores: {
          10: criarStat(10, 2, 'ATA', 1, 1), // Agora no Clube 2: +1 gol, +1 assistência
          20: criarStat(20, 1, 'MEI', 0, 1), // Clube 1: +1 assistência
        },
        pontuacoesJogadores: {
          10: { total: 17.5, itens: [], jogou: true },
          20: { total: 8.5, itens: [], jogou: true },
        },
        pontuacoesTecnicos: {},
        transferenciasReveladas: [],
        tecnicosClubeRevelados: [],
      },
    };

    const historico = [
      {
        rodada: 1,
        escalacao: { formacao: '4-3-3' as const, titulares: [10, 20], reservas: {}, idTecnico: null },
        pontosTotal: 36.5,
        pontosTecnico: 0,
        patrimonioAntes: 100,
        patrimonioDepois: 106.2,
        caixaDepois: 86.2,
        variacaoPatrimonio: 6.2,
        substituicoes: [],
        valorizacoesJogadores: {},
        valorizacaoTecnico: null,
      },
      {
        rodada: 2,
        escalacao: { formacao: '4-3-3' as const, titulares: [10, 20], reservas: {}, idTecnico: null },
        pontosTotal: 26.0,
        pontosTecnico: 0,
        patrimonioAntes: 106.2,
        patrimonioDepois: 109.8,
        caixaDepois: 89.8,
        variacaoPatrimonio: 3.6,
        substituicoes: [],
        valorizacoesJogadores: {},
        valorizacaoTecnico: null,
      },
    ];

    const stats = calcularEstatisticasMeuTime({
      historico,
      rodadasReveladas,
      jogadoresPorId,
      clubesAtuaisJogadores: { 10: 2, 20: 1 },
    });

    expect(stats.seriesRodadas).toEqual([
      { rodada: 1, pontos: 36.5, patrimonio: 106.2, gols: 2, assistencias: 2 },
      { rodada: 2, pontos: 26, patrimonio: 109.8, gols: 1, assistencias: 2 },
    ]);
    expect(stats.totalGols).toBe(3);
    expect(stats.totalAssistencias).toBe(4);

    // Jogador 10 somou os gols dos dois clubes (2 + 1 = 3) e pontuações (22.5 + 17.5 = 40)
    expect(stats.topArtilheiros[0]).toMatchObject({
      id: 10,
      idClubeAtual: 2,
      gols: 3,
      assistencias: 1,
      escalacoes: 2,
      pontosTotal: 40,
      mediaPontos: 20,
    });
    expect(stats.topAssistentes[0]).toMatchObject({
      id: 20,
      assistencias: 3,
      escalacoes: 2,
      pontosTotal: 22.5,
    });
    expect(stats.topPontuadores[0]?.id).toBe(10);
    expect(stats.topMaisEscalados).toHaveLength(2);
  });

  it('consolida tabelões de jogadores e técnicos do campeonato a partir das rodadas reveladas', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const r1 = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'rodadas/rodada-01.json'), 'utf-8')
    ) as DadosRodadaRevelada;
    const r2 = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'rodadas/rodada-02.json'), 'utf-8')
    ) as DadosRodadaRevelada;

    const jogadoresPorId = new Map(bootstrap.jogadores.map((j) => [j.id, j]));
    const tecnicosPorId = new Map(bootstrap.tecnicos.map((t) => [t.id, t]));
    const clubesJ = Object.fromEntries(bootstrap.jogadores.map((j) => [j.id, j.idClubeInicial]));
    const clubesT = Object.fromEntries(bootstrap.tecnicos.map((t) => [t.id, t.idClubeInicial]));

    const linhasJog = calcularEstatisticasJogadoresCampeonato({
      rodadasReveladas: { 1: r1, 2: r2 },
      jogadoresPorId,
      clubesAtuaisJogadores: clubesJ,
    });
    expect(linhasJog.length).toBeGreaterThan(250);
    for (const l of linhasJog) {
      expect(l.jogos).toBeGreaterThanOrEqual(1);
      expect(l.minutos).toBeGreaterThan(0);
      expect(l.minutosPorJogo).toBeCloseTo(l.minutos / l.jogos, 1);
      expect(l.mediaPontos).toBeCloseTo(l.pontosTotal / l.jogos, 1);
    }

    const linhasTec = calcularEstatisticasTecnicosCampeonato({
      rodadasReveladas: { 1: r1, 2: r2 },
      tecnicosPorId,
      clubesAtuaisTecnicos: clubesT,
    });
    expect(linhasTec.length).toBeGreaterThanOrEqual(20);
    for (const t of linhasTec) {
      expect(t.jogos).toBeGreaterThanOrEqual(1);
      expect(t.vitorias + t.empates + t.derrotas).toBe(t.jogos);
      expect(t.mediaPontos).toBeCloseTo(t.pontosTotal / t.jogos, 1);
    }
  });
});

describe('Sincronização obrigatória de rodada com a conta principal', () => {
  it('avança conta nova criada após a rodada 8 para a rodada 9 com 0 ponto, C$ 100,00 intactos e mercado/clubes atualizados', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const dadosPorRodada: Record<number, DadosRodadaRevelada> = {};
    for (let r = 1; r <= 8; r++) {
      dadosPorRodada[r] = JSON.parse(
        fs.readFileSync(path.join(dataDir, `rodadas/rodada-${String(r).padStart(2, '0')}.json`), 'utf-8')
      ) as DadosRodadaRevelada;
    }

    const inicial = criarEstadoInicial(bootstrap);
    const { proximoEstado, sincronizou, rodadasProcessadas } = sincronizarEstadoComRodadaReferencia(
      inicial,
      9,
      dadosPorRodada,
      bootstrap
    );

    expect(sincronizou).toBe(true);
    expect(rodadasProcessadas).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(proximoEstado.rodadaAtual).toBe(9);
    // Conta nova não ganhou nem perdeu moeda (continua com C$ 100,00 exatos)
    expect(proximoEstado.caixa).toBe(100);
    expect(proximoEstado.escalacaoAtual.titulares).toEqual([]);
    expect(proximoEstado.escalacaoAtual.idTecnico).toBeNull();

    // Todas as 8 rodadas anteriores têm 0 ponto e 0 variação de patrimônio
    expect(proximoEstado.historicoRodadas).toHaveLength(8);
    for (const h of proximoEstado.historicoRodadas) {
      expect(h.pontosTotal).toBe(0);
      expect(h.pontosTecnico).toBe(0);
      expect(h.patrimonioAntes).toBe(100);
      expect(h.patrimonioDepois).toBe(100);
      expect(h.variacaoPatrimonio).toBe(0);
    }

    // Mercado e transferências estão atualizados para a rodada 9 (ex.: Léo Vieira já no Bahia)
    const bahiaId = bootstrap.clubes.find((c) => c.nome === 'Bahia')!.id;
    expect(proximoEstado.clubesAtuaisJogadores[166279]).toBe(bahiaId);

    // Verifica que os preços do mercado evoluíram exatamente iguais aos da conta principal
    let estadoRef = criarEstadoInicial(bootstrap);
    for (let r = 1; r <= 8; r++) {
      estadoRef = avancarRodadaSemParticipar(estadoRef, dadosPorRodada[r]!, bootstrap).proximoEstado;
    }
    expect(proximoEstado.precosJogadores).toEqual(estadoRef.precosJogadores);
    expect(proximoEstado.precosTecnicos).toEqual(estadoRef.precosTecnicos);
  });

  it('apura pontuação real se o usuário confirmou escalação na rodada antes do avanço global', () => {
    const dataDir = path.resolve(__dirname, '../../public/data');
    const bootstrapPath = path.join(dataDir, 'bootstrap.json');
    if (!fs.existsSync(bootstrapPath)) return;

    const bootstrap = JSON.parse(fs.readFileSync(bootstrapPath, 'utf-8')) as BootstrapDados;
    const r1 = JSON.parse(
      fs.readFileSync(path.join(dataDir, 'rodadas/rodada-01.json'), 'utf-8')
    ) as DadosRodadaRevelada;

    const jogComPonto = Object.entries(r1.pontuacoesJogadores).find(
      ([, p]) => p.jogou && p.total > 5
    );
    expect(jogComPonto).toBeDefined();
    const idJog = Number(jogComPonto![0]);

    const estadoConfirmado = {
      ...criarEstadoInicial(bootstrap),
      confirmadaRodadaAtual: true,
      caixa: 90,
      escalacaoAtual: {
        formacao: '4-3-3' as const,
        titulares: [idJog],
        reservas: {},
        idTecnico: null,
      },
    };

    const { proximoEstado, sincronizou } = sincronizarEstadoComRodadaReferencia(
      estadoConfirmado,
      2,
      { 1: r1 },
      bootstrap
    );
    expect(sincronizou).toBe(true);
    expect(proximoEstado.rodadaAtual).toBe(2);
    expect(proximoEstado.historicoRodadas[0]?.pontosTotal).toBe(jogComPonto![1].total);
  });
});

describe('Privacidade de escalação adversária e ligas públicas vs. privadas', () => {
  it('nunca exibe escalação de rodada ainda não fechada e libera após fechamento (1h antes do 1º jogo)', () => {
    const rodadas = [
      { rodada: 1, status: 'concluida' as const },
      { rodada: 2, status: 'concluida' as const },
      { rodada: 3, status: 'confirmada' as const }, // rodada atual ainda aberta!
      { rodada: 4, status: 'rascunho' as const },
    ];

    // Mercado da Rodada 3 ABERTO -> só rodadas 1 e 2 podem aparecer
    const visiveisAberto = filtrarRodadasVisiveisAdversario(rodadas, 3, false);
    expect(visiveisAberto.map((r) => r.rodada)).toEqual([1, 2]);

    // Mercado da Rodada 3 FECHADO -> libera Rodada 3 (escalação + parcial), mas nunca R4 rascunho
    const visiveisFechado = filtrarRodadasVisiveisAdversario(rodadas, 3, true);
    expect(visiveisFechado.map((r) => r.rodada)).toEqual([1, 2, 3]);

    // Regra de 1h antes do primeiro jogo
    const primeiroJogo = Date.UTC(2026, 4, 10, 19, 0, 0);
    expect(mercadoEstaFechadoParaRodada(primeiroJogo, Date.UTC(2026, 4, 10, 17, 59, 0))).toBe(false);
    expect(mercadoEstaFechadoParaRodada(primeiroJogo, Date.UTC(2026, 4, 10, 18, 0, 0))).toBe(true);
    expect(mercadoEstaFechadoParaRodada(primeiroJogo, Date.UTC(2026, 4, 10, 18, 30, 0))).toBe(true);
  });

  it('oculta ligas privadas da vitrine pública para os demais usuários', () => {
    const ligas: LigaItem[] = [
      {
        ligaId: 'nac',
        nome: 'Liga Nacional',
        tipo: 'nacional',
        visibilidade: 'publica',
        codigoConvite: 'NACIONAL',
        criadorUsuarioId: 'sistema',
        rodadaInicio: 1,
        duracaoRodadas: 38,
        rodadaFim: 38,
        maxParticipantes: null,
        membros: [],
      },
      {
        ligaId: 'pub1',
        nome: 'Liga Aberta da Galera',
        tipo: 'pontos_corridos',
        visibilidade: 'publica',
        codigoConvite: 'PUB123',
        criadorUsuarioId: 'outro',
        rodadaInicio: 1,
        duracaoRodadas: 38,
        rodadaFim: 38,
        maxParticipantes: null,
        membros: [],
      },
      {
        ligaId: 'priv1',
        nome: 'Liga Secreta da Firma',
        tipo: 'pontos_corridos',
        visibilidade: 'privada',
        codigoConvite: 'SEC999',
        criadorUsuarioId: 'outro',
        rodadaInicio: 1,
        duracaoRodadas: 38,
        rodadaFim: 38,
        maxParticipantes: null,
        membros: [],
      },
    ];

    const visiveis = filtrarLigasPublicasVisiveis(ligas, 'visitante');
    expect(visiveis.map((l) => l.ligaId)).toEqual(['pub1']);
  });
});

describe('Mercado de Transferências no Editor (nacional, vendido e cancelamento)', () => {
  it('transfere jogador nacionalmente a partir da rodada efetiva, suporta venda e reverte ao cancelar', () => {
    const baseClubes = { 10: 1, 20: 2 }; // Jogador 10 no Atlético (1), Jogador 20 no Flamengo (2)

    // Transferência nacional do jogador 10 (1 -> 3 Fluminense) na Rodada 6
    const trNacional = {
      idTransferencia: 'tr_1',
      temporada: 2026,
      rodadaEfetiva: 6,
      idJogador: 10,
      idClubeOrigem: 1,
      tipo: 'nacional' as const,
      idClubeDestino: 3,
      ativo: true,
      criadoEm: '2026-12-25T10:00:00',
    };

    // Antes da rodada 6 (rodadas anteriores mantêm o clube de origem!)
    const antesR6 = aplicarTransferenciasMercado({
      clubesBaseJogadores: baseClubes,
      transferencias: [trNacional],
      rodadaAtual: 5,
    });
    expect(antesR6.clubesEfetivosJogadores[10]).toBe(1);
    expect(antesR6.jogadoresVendidosSet.has(10)).toBe(false);

    // A partir da rodada 6, muda imediatamente para o Fluminense (3)
    const naR6 = aplicarTransferenciasMercado({
      clubesBaseJogadores: baseClubes,
      transferencias: [trNacional],
      rodadaAtual: 6,
    });
    expect(naR6.clubesEfetivosJogadores[10]).toBe(3);
    expect(naR6.jogadoresVendidosSet.has(10)).toBe(false);

    // Venda do jogador 20 para o exterior na rodada 6 -> marcado como vendido
    const trVendido = {
      idTransferencia: 'tr_2',
      temporada: 2026,
      rodadaEfetiva: 6,
      idJogador: 20,
      idClubeOrigem: 2,
      tipo: 'vendido' as const,
      idClubeDestino: null,
      ativo: true,
      criadoEm: '2026-12-25T11:00:00',
    };
    const comVenda = aplicarTransferenciasMercado({
      clubesBaseJogadores: baseClubes,
      transferencias: [trNacional, trVendido],
      rodadaAtual: 6,
    });
    expect(comVenda.jogadoresVendidosSet.has(20)).toBe(true);
    expect(comVenda.clubesEfetivosJogadores[10]).toBe(3);

    // Cancelamento da transferência (exame médico reprovado!) -> reverte imediatamente
    const aposCancelar = aplicarTransferenciasMercado({
      clubesBaseJogadores: baseClubes,
      transferencias: [
        { ...trNacional, ativo: false },
        { ...trVendido, ativo: false },
      ],
      rodadaAtual: 6,
    });
    expect(aposCancelar.clubesEfetivosJogadores[10]).toBe(1);
    expect(aposCancelar.jogadoresVendidosSet.has(20)).toBe(false);

    // Rota /editar/mercado
    expect(parsearRota('/editar/mercado')).toMatchObject({
      aba: 'editar',
      subAbaEditor: 'mercado',
    });
    expect(construirCaminhoAba('editar', { subAbaEditor: 'mercado' })).toBe('/editar/mercado');
  });
});

describe('Súmula (suspensão automática por cartões) e Calendário (jogos válidos da rodada)', () => {
  it('suspende automaticamente por 1 rodada quem soma 3 amarelos, 2 amarelos no jogo ou 1 vermelho', () => {
    const sumulas = [
      {
        idRegistro: '2026_r01_j1',
        temporada: 2026,
        rodada: 1,
        idJogo: 1,
        golsMandante: 1,
        golsVisitante: 0,
        gols: [{ idJogador: 10, idClube: 1, quantidade: 1 }],
        cartoes: [{ idJogador: 10, idClube: 1, tipo: 'amarelo' as const }],
      },
      {
        idRegistro: '2026_r02_j2',
        temporada: 2026,
        rodada: 2,
        idJogo: 2,
        golsMandante: 0,
        golsVisitante: 0,
        gols: [],
        cartoes: [{ idJogador: 10, idClube: 1, tipo: 'amarelo' as const }],
      },
      {
        idRegistro: '2026_r03_j3',
        temporada: 2026,
        rodada: 3,
        idJogo: 3,
        golsMandante: 2,
        golsVisitante: 1,
        gols: [],
        cartoes: [
          { idJogador: 10, idClube: 1, tipo: 'amarelo' as const }, // 3º amarelo acumulado!
          { idJogador: 20, idClube: 2, tipo: 'vermelho' as const }, // 1 vermelho direto!
          { idJogador: 30, idClube: 2, tipo: 'amarelo' as const }, // 1º amarelo no mesmo jogo
          { idJogador: 30, idClube: 2, tipo: 'amarelo' as const }, // 2º amarelo no mesmo jogo -> suspenso!
        ],
      },
    ];

    // Rodada 2: jogador 10 tem apenas 2 amarelos -> ninguém suspenso ainda
    const aposR2 = calcularSuspensoesAutomaticasSumula({ sumulas, rodadaAlvo: 2 });
    expect(aposR2.suspensosProximaRodada).toEqual([]);
    expect(aposR2.amarelosPorJogador[10]).toBe(2);

    // Rodada 3: jogadores 10 (3º CA), 20 (CV) e 30 (2 CA no jogo) suspensos APENAS para a Rodada 4
    const aposR3 = calcularSuspensoesAutomaticasSumula({ sumulas, rodadaAlvo: 3 });
    expect(aposR3.suspensosProximaRodada.map((s) => s.idJogador).sort((a, b) => a - b)).toEqual([
      10, 20, 30,
    ]);
    for (const s of aposR3.suspensosProximaRodada) {
      expect(s.rodada).toBe(4);
    }

    // Rodada 4 sem novos cartões: suspensão NÃO se estende para a Rodada 5 (vale apenas 1 rodada!)
    const aposR4 = calcularSuspensoesAutomaticasSumula({ sumulas, rodadaAlvo: 4 });
    expect(aposR4.suspensosProximaRodada).toEqual([]);
  });

  it('remove o jogo e os clubes da rodada quando desmarcado no Calendário e suporta rotas /editar/sumula e /editar/calendario', () => {
    const agenda = [
      { idJogo: 101, rodada: 5, data: '2026-05-01', hora: '19:00', estadio: 'Estádio A', idMandante: 1, idVisitante: 2 },
      { idJogo: 102, rodada: 5, data: '2026-05-01', hora: '21:00', estadio: 'Estádio B', idMandante: 3, idVisitante: 4 },
      { idJogo: 201, rodada: 6, data: '2026-05-08', hora: '19:00', estadio: 'Estádio C', idMandante: 1, idVisitante: 3 },
    ];
    const jogosDesmarcados = [{ rodada: 5, idJogo: 101 }];

    // Na Rodada 5: jogo 101 e clubes 1 e 2 ficam fora; clubes 3 e 4 continuam válidos
    const r5 = calcularClubesRemovidosDaRodada({ agenda, jogosDesmarcados, rodada: 5 });
    expect(r5.jogosDesmarcadosRodadaSet.has(101)).toBe(true);
    expect(r5.jogosDesmarcadosRodadaSet.has(102)).toBe(false);
    expect(r5.clubesRemovidosSet.has(1)).toBe(true);
    expect(r5.clubesRemovidosSet.has(2)).toBe(true);
    expect(r5.clubesRemovidosSet.has(3)).toBe(false);
    expect(r5.clubesRemovidosSet.has(4)).toBe(false);

    // Na Rodada 6: nenhum clube removido
    const r6 = calcularClubesRemovidosDaRodada({ agenda, jogosDesmarcados, rodada: 6 });
    expect(r6.clubesRemovidosSet.size).toBe(0);

    // Rotas das novas abas
    expect(parsearRota('/editar/sumula')).toMatchObject({
      aba: 'editar',
      subAbaEditor: 'sumula',
    });
    expect(construirCaminhoAba('editar', { subAbaEditor: 'sumula' })).toBe('/editar/sumula');
    expect(parsearRota('/editar/calendario')).toMatchObject({
      aba: 'editar',
      subAbaEditor: 'calendario',
    });
    expect(construirCaminhoAba('editar', { subAbaEditor: 'calendario' })).toBe('/editar/calendario');
  });
});

describe('Temporada 2027: fechamento automático do mercado, calendário editável, agenda 380 jogos e desempate CBF', () => {
  it('fecha automaticamente na data e horário programados e abre imediatamente ao limpar fechamento', () => {
    const cfg = {
      temporada: 2027,
      rodada: 1,
      fechamentoEm: '2027-01-30T15:00:00-03:00',
      fechadoManual: false,
    };
    const antes = Date.parse('2027-01-30T14:59:59-03:00');
    const noInstante = Date.parse('2027-01-30T15:00:00-03:00');
    const depois = Date.parse('2027-01-30T16:00:00-03:00');

    expect(mercadoEstaFechadoPorConfig(cfg, antes)).toBe(false);
    expect(mercadoEstaFechadoPorConfig(cfg, noInstante)).toBe(true);
    expect(mercadoEstaFechadoPorConfig(cfg, depois)).toBe(true);

    // Após o admin confirmar "Abrir mercado"
    const aberto = {
      temporada: 2027,
      rodada: 1,
      fechamentoEm: null,
      fechadoManual: false,
    };
    expect(mercadoEstaFechadoPorConfig(aberto, depois)).toBe(false);

    // Rota /editar/fechamento
    expect(parsearRota('/editar/fechamento')).toMatchObject({
      aba: 'editar',
      subAbaEditor: 'fechamento',
    });
    expect(construirCaminhoAba('editar', { subAbaEditor: 'fechamento' })).toBe('/editar/fechamento');
  });

  it('aplica edições do calendário (adiado = Sem data) e filtra por clube geral, mandante, visitante e adiados', () => {
    const base = [
      { idJogo: 1, rodada: 1, data: '2027-01-30', hora: null, estadio: null, idMandante: 10, idVisitante: 20 },
      { idJogo: 2, rodada: 1, data: '2027-01-31', hora: null, estadio: null, idMandante: 30, idVisitante: 10 },
      { idJogo: 3, rodada: 2, data: '2027-02-06', hora: null, estadio: null, idMandante: 20, idVisitante: 30 },
    ];
    const editada = aplicarEdicoesNaAgenda(base, [
      {
        idJogo: 1,
        rodada: 1,
        data: '2027-01-30',
        hora: '19:00',
        adiado: true,
        idMandante: 10,
        idVisitante: 20,
        valido: true,
      },
    ]);

    // Jogo 1 marcado como adiado fica sem data e sem hora
    expect(editada[0]?.adiado).toBe(true);
    expect(editada[0]?.data).toBe('');
    expect(editada[0]?.hora).toBeNull();

    // Filtros: geral, somente mandante, somente visitante, somente adiados
    expect(filtrarJogosCalendario(editada, { idClube: 10, modoClube: 'geral' }).map((j) => j.idJogo)).toEqual([1, 2]);
    expect(filtrarJogosCalendario(editada, { idClube: 10, modoClube: 'mandante' }).map((j) => j.idJogo)).toEqual([1]);
    expect(filtrarJogosCalendario(editada, { idClube: 10, modoClube: 'visitante' }).map((j) => j.idJogo)).toEqual([2]);
    expect(filtrarJogosCalendario(editada, { somenteAdiados: true }).map((j) => j.idJogo)).toEqual([1]);
  });

  it('calcula aproveitamento com 1 casa decimal e aplica confronto direto + cartões no desempate', () => {
    const clubes = [
      { id: 1, nome: 'Alpha' },
      { id: 2, nome: 'Beta' },
      { id: 3, nome: 'Gama' },
    ];
    // Beta venceu Alpha por 1x0; Alpha venceu Gama por 1x0; Gama venceu Beta por 1x0?
    // Para testar empate entre 2 clubes (Alpha e Beta com 3 pts, 1V, SG 0, GP 1):
    // Beta 1x0 Alpha; Alpha 1x0 Gama; Beta 0x1 Gama? Não, aí todos ficam com 3 pts (3 clubes!).
    // Com 4 clubes: Alpha e Beta empatam em 3 pts, 1V, SG 0, GP 1, e Beta venceu Alpha no confronto direto!
    const clubes4 = [...clubes, { id: 4, nome: 'Delta' }];
    const tabH2H = calcularClassificacao(clubes4, [
      { idMandante: 2, idVisitante: 1, golsMandante: 1, golsVisitante: 0 }, // Beta vence Alpha
      { idMandante: 1, idVisitante: 3, golsMandante: 1, golsVisitante: 0 }, // Alpha vence Gama
      { idMandante: 4, idVisitante: 2, golsMandante: 1, golsVisitante: 0 }, // Delta vence Beta
      { idMandante: 4, idVisitante: 3, golsMandante: 2, golsVisitante: 0 }, // Delta vence Gama (6 pts)
    ]);
    // 1º Delta (6 pts, 100.0%), 2º Beta (3 pts, venceu Alpha no confronto direto!), 3º Alpha (3 pts), 4º Gama (0 pts)
    expect(tabH2H.map((l) => l.nomeClube)).toEqual(['Delta', 'Beta', 'Alpha', 'Gama']);
    expect(tabH2H[0]?.aproveitamento).toBe(100);
    expect(tabH2H[1]?.aproveitamento).toBe(50);

    // Empate nos 4 critérios sem confronto direto -> decide por menos cartões vermelhos, depois amarelos
    const tabCartoes = calcularClassificacao(
      [
        { id: 1, nome: 'Clube A' },
        { id: 2, nome: 'Clube B' },
      ],
      [],
      {
        1: { vermelhos: 1, amarelos: 0 },
        2: { vermelhos: 0, amarelos: 5 },
      }
    );
    expect(tabCartoes[0]?.nomeClube).toBe('Clube B');
  });

  it('valida o arquivo bootstrap-2027.json com os 20 clubes normalizados e 380 jogos', () => {
    const caminho = path.resolve(__dirname, '../../public/data/bootstrap-2027.json');
    if (!fs.existsSync(caminho)) return;
    const boot27 = JSON.parse(fs.readFileSync(caminho, 'utf-8')) as BootstrapDados;
    expect(boot27.clubes).toHaveLength(20);
    expect(boot27.agenda).toHaveLength(380);
    const nomes = new Set(boot27.clubes.map((c) => c.nome));
    expect(nomes.has('Atlético')).toBe(true);
    expect(nomes.has('Bragantino')).toBe(true);
    expect(nomes.has('Novorizontino')).toBe(true);
    expect(nomes.has('Athletico-PR')).toBe(true);
    expect(nomes.has('Vila Nova-GO')).toBe(true);
    expect(nomes.has('Fortaleza')).toBe(true);
    expect(nomes.has('Juventude')).toBe(true);
    // Todos os jogos de 2027 começam com hora em branco
    expect(boot27.agenda.every((j) => j.hora === null)).toBe(true);
  });

  it('incorpora jogadores contratados de clubes externos (ex.: Japão) com precificação pelo histórico e remove se cancelada', () => {
    const baseJogadores: JogadorCatalogo[] = [
      {
        id: 1,
        nome: 'Jogador Local',
        posicao: 'MEI',
        idClubeInicial: 1954,
        urlFoto: null,
        precoInicial: 7.5,
        origemPreco: {
          origem: 'serie_a_2025',
          temporadaUsada: 2025,
          jogos: 20,
          somaPontosBruta: 100,
          mediaBruta: 5,
          notaAjustada: 4.8,
          percentil: 0.5,
        },
        historico: [],
      },
    ];

    const trJapao = {
      idTransferencia: 'tr_jp_1',
      temporada: 2027,
      rodadaEfetiva: 1,
      idJogador: 999001,
      idClubeOrigem: 3134,
      tipo: 'nacional' as const,
      idClubeDestino: 1954,
      ativo: true,
      criadoEm: '2026-12-26T10:30:00',
      jogadorSnapshot: {
        id: 999001,
        nome: 'Yuma Suzuki',
        posicao: 'ATA' as const,
        urlFoto: 'https://img.sofascore.com/api/v1/player/999001/image',
        idClubeOrigem: 3134,
        nomeClubeOrigem: 'Kashima Antlers',
        paisClubeOrigem: 'Japão',
        precoInicial: 11.45,
      },
    };

    const { jogadoresCompletos, precosImportados } = incorporarJogadoresImportadosNoCatalogo({
      jogadoresBase: baseJogadores,
      transferencias: [trJapao],
      rodadaAtual: 1,
    });
    expect(jogadoresCompletos).toHaveLength(2);
    const importado = jogadoresCompletos.find((j) => j.id === 999001);
    expect(importado?.nome).toBe('Yuma Suzuki');
    expect(importado?.idClubeInicial).toBe(1954);
    expect(importado?.precoInicial).toBe(11.45);
    expect(precosImportados[999001]).toBe(11.45);

    // Ao cancelar a contratação, sai imediatamente do catálogo
    const aposCancel = incorporarJogadoresImportadosNoCatalogo({
      jogadoresBase: baseJogadores,
      transferencias: [{ ...trJapao, ativo: false }],
      rodadaAtual: 1,
    });
    expect(aposCancel.jogadoresCompletos).toHaveLength(1);
    expect(aposCancel.precosImportados[999001]).toBeUndefined();
  });
});
