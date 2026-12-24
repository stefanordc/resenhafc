/**
 * ÚNICO arquivo de configuração de marca, moeda, logo e parâmetros do jogo.
 * Nenhum outro arquivo deve escrever diretamente o nome do aplicativo ou da moeda.
 */
export const APP_CONFIG = {
  name: 'Resenha FC',
  tagline: 'Fantasy do Brasileirão 2026 com alma de várzea',
  currency: {
    singular: 'Conto',
    plural: 'Contos',
    symbol: 'C$',
  },
  logo: {
    initials: 'RF',
    imageUrl: '/logo.png',
    faviconUrl: '/favicon.png',
    ariaLabel: 'Escudo do aplicativo',
    primaryColor: '#16A34A',
    accentColor: '#FACC15',
    darkColor: '#0F172A',
  },
  season: {
    year: 2026,
    championshipId: 325,
    totalRounds: 38,
    initialBudget: 100,
    maxPerClub: 5,
    referenceTableLastRound: 5,
  },
  pricing: {
    minInitialPrice: 3,
    initialPriceSpread: 17,
    shrinkageGames: 5,
    noHistoryPercentile: 0.35,
    minPrice: 1,
    /**
     * Constante k (meta = k * preço), calibrada com os dados de 2025
     * (média de pontos por jogo 3,5174 ÷ preço médio ponderado 9,7695 = 0,3600).
     */
    valuationK: 0.36,
    valuationRate: 0.15,
    valuationCap: 2.5,
  },
  scoring: {
    gol: 10,
    assistencia: 5,
    finalizacaoTrave: 3,
    finalizacaoNoGol: 1,
    finalizacaoFora: 0.5,
    faltaSofrida: 0.5,
    penaltiSofrido: 1,
    desarme: 1.5,
    semSofrerGol11Mais: 5,
    semSofrerGol1a10: 2,
    defesaSimples: 1,
    defesaDificil: 3,
    penaltiDefendidoTotal: 10,
    golSofridoGoleiro: -1,
    penaltiPerdidoFora: -5,
    penaltiPerdidoDefendido: -3,
    penaltiPerdidoTrave: -4,
    impedimento: -0.1,
    golContra: -3,
    cartaoAmarelo: -1,
    cartaoVermelho: -5,
    faltaCometida: -0.3,
    penaltiCometido: -2,
    passeErrado: -0.1,
    tecnicoGolMarcado: 0.2,
    tecnicoGolSofrido: -0.2,
    tecnicoSemSofrerGol: 5,
  },
  storageKey: 'fantasy_br2026_state_v1',
} as const;

export function formatCurrency(value: number, showSymbol = false): string {
  const formatted = value.toFixed(2).replace('.', ',');
  if (showSymbol) {
    return `${APP_CONFIG.currency.symbol} ${formatted}`;
  }
  const abs = Math.abs(value);
  const unit =
    abs === 1 ? APP_CONFIG.currency.singular : APP_CONFIG.currency.plural;
  return `${formatted} ${unit}`;
}
