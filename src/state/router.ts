export type AbaPrincipalId =
  | 'inicio'
  | 'escalacao'
  | 'mercado'
  | 'ligas'
  | 'jogos'
  | 'resultado'
  | 'historico'
  | 'estatisticas'
  | 'editar'
  | 'regras';

export type SubAbaEditorRota =
  | 'fechamento'
  | 'disponibilidade'
  | 'jogador_posicao'
  | 'mercado'
  | 'sumula'
  | 'calendario';
export type SubAbaEstatisticasRota = 'meu_time' | 'jogadores' | 'tecnicos';
export type FiltroLigasRota =
  | 'TODAS'
  | 'nacional'
  | 'pontos_corridos'
  | 'mata_mata'
  | 'personalizada';
export type AbaTimeRota = 'nome' | 'formato' | 'escudo' | 'cor' | 'patrocinio';
export type ModoAuthRota = 'login' | 'cadastro' | 'primeiro_acesso' | 'google_complementar';

export interface RotaInterpretada {
  aba: AbaPrincipalId;
  rodada?: number | null;
  subAbaEditor?: SubAbaEditorRota;
  subAbaEstatisticas?: SubAbaEstatisticasRota;
  filtroLigas?: FiltroLigasRota;
  modalPerfil?: 'conta' | 'time' | null;
  abaTime?: AbaTimeRota;
  modoAuth?: ModoAuthRota;
}

const SLUG_PARA_SUBABA_ESTAT: Record<string, SubAbaEstatisticasRota> = {
  'meu-time': 'meu_time',
  jogadores: 'jogadores',
  tecnicos: 'tecnicos',
};

const SUBABA_ESTAT_PARA_SLUG: Record<SubAbaEstatisticasRota, string> = {
  meu_time: 'meu-time',
  jogadores: 'jogadores',
  tecnicos: 'tecnicos',
};

const SLUG_PARA_FILTRO_LIGAS: Record<string, FiltroLigasRota> = {
  nacional: 'nacional',
  'pontos-corridos': 'pontos_corridos',
  'mata-mata': 'mata_mata',
  personalizadas: 'personalizada',
};

const FILTRO_LIGAS_PARA_SLUG: Record<FiltroLigasRota, string> = {
  TODAS: '',
  nacional: 'nacional',
  pontos_corridos: 'pontos-corridos',
  mata_mata: 'mata-mata',
  personalizada: 'personalizadas',
};

const SLUG_PARA_ABA_TIME: Record<string, AbaTimeRota> = {
  nome: 'nome',
  uniforme: 'formato',
  formato: 'formato',
  escudo: 'escudo',
  cor: 'cor',
  cores: 'cor',
  patrocinador: 'patrocinio',
  patrocinio: 'patrocinio',
};

const ABA_TIME_PARA_SLUG: Record<AbaTimeRota, string> = {
  nome: 'nome',
  formato: 'uniforme',
  escudo: 'escudo',
  cor: 'cor',
  patrocinio: 'patrocinador',
};

export function parsearRota(pathname: string): RotaInterpretada {
  const limpo = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';
  const partes = limpo.split('/').filter(Boolean);
  const seg0 = partes[0] ?? '';
  const seg1 = partes[1] ?? '';

  if (seg0 === 'login') return { aba: 'inicio', modoAuth: 'login' };
  if (seg0 === 'cadastro') return { aba: 'inicio', modoAuth: 'cadastro' };
  if (seg0 === 'primeiro-acesso') return { aba: 'inicio', modoAuth: 'primeiro_acesso' };
  if (seg0 === 'completar-cadastro') return { aba: 'inicio', modoAuth: 'google_complementar' };

  if (seg0 === 'criar-time') {
    return {
      aba: 'inicio',
      abaTime: SLUG_PARA_ABA_TIME[seg1] ?? 'nome',
    };
  }

  if (seg0 === 'conta') {
    return { aba: 'inicio', modalPerfil: 'conta' };
  }

  if (seg0 === 'editar-time') {
    return {
      aba: 'inicio',
      modalPerfil: 'time',
      abaTime: SLUG_PARA_ABA_TIME[seg1] ?? 'nome',
    };
  }

  if (seg0 === '' || seg0 === 'inicio') {
    return { aba: 'inicio' };
  }
  if (seg0 === 'escalacao') {
    return { aba: 'escalacao' };
  }
  if (seg0 === 'mercado') {
    return { aba: 'mercado' };
  }
  if (seg0 === 'ligas') {
    return {
      aba: 'ligas',
      filtroLigas: SLUG_PARA_FILTRO_LIGAS[seg1] ?? 'TODAS',
    };
  }
  if (seg0 === 'jogos') {
    return { aba: 'jogos' };
  }
  if (seg0 === 'resultado') {
    const m = /^rodada-(\d+)$/.exec(seg1);
    const rod = m ? Number(m[1]) : null;
    return {
      aba: 'resultado',
      rodada: rod && rod >= 1 && rod <= 38 ? rod : null,
    };
  }
  if (seg0 === 'historico') {
    const m = /^rodada-(\d+)$/.exec(seg1);
    const rod = m ? Number(m[1]) : null;
    return {
      aba: 'historico',
      rodada: rod && rod >= 1 && rod <= 38 ? rod : null,
    };
  }
  if (seg0 === 'estatisticas') {
    return {
      aba: 'estatisticas',
      subAbaEstatisticas: SLUG_PARA_SUBABA_ESTAT[seg1] ?? 'meu_time',
    };
  }
  if (seg0 === 'editar') {
    const mapaSub: Record<string, SubAbaEditorRota> = {
      fechamento: 'fechamento',
      disponibilidade: 'disponibilidade',
      jogadores: 'jogador_posicao',
      mercado: 'mercado',
      sumula: 'sumula',
      calendario: 'calendario',
    };
    return {
      aba: 'editar',
      subAbaEditor: mapaSub[seg1] ?? 'disponibilidade',
    };
  }
  if (seg0 === 'regras') {
    return { aba: 'regras' };
  }

  return { aba: 'inicio' };
}

export function construirCaminhoAba(
  aba: AbaPrincipalId,
  opcoes?: {
    rodada?: number | null;
    subAbaEditor?: SubAbaEditorRota;
    subAbaEstatisticas?: SubAbaEstatisticasRota;
    filtroLigas?: FiltroLigasRota;
  }
): string {
  switch (aba) {
    case 'inicio':
      return '/inicio';
    case 'escalacao':
      return '/escalacao';
    case 'mercado':
      return '/mercado';
    case 'ligas': {
      const slug = opcoes?.filtroLigas ? FILTRO_LIGAS_PARA_SLUG[opcoes.filtroLigas] : '';
      return slug ? `/ligas/${slug}` : '/ligas';
    }
    case 'jogos':
      return '/jogos';
    case 'resultado':
      return opcoes?.rodada ? `/resultado/rodada-${opcoes.rodada}` : '/resultado';
    case 'historico':
      return opcoes?.rodada ? `/historico/rodada-${opcoes.rodada}` : '/historico';
    case 'estatisticas': {
      const slug = SUBABA_ESTAT_PARA_SLUG[opcoes?.subAbaEstatisticas ?? 'meu_time'];
      return `/estatisticas/${slug}`;
    }
    case 'editar': {
      const mapaSlug: Record<SubAbaEditorRota, string> = {
        fechamento: 'fechamento',
        disponibilidade: 'disponibilidade',
        jogador_posicao: 'jogadores',
        mercado: 'mercado',
        sumula: 'sumula',
        calendario: 'calendario',
      };
      const slug = mapaSlug[opcoes?.subAbaEditor ?? 'disponibilidade'];
      return `/editar/${slug}`;
    }
    case 'regras':
      return '/regras';
  }
}

export function construirCaminhoAuth(modo: ModoAuthRota): string {
  if (modo === 'cadastro') return '/cadastro';
  if (modo === 'primeiro_acesso') return '/primeiro-acesso';
  if (modo === 'google_complementar') return '/completar-cadastro';
  return '/login';
}

export function construirCaminhoTime(aba: AbaTimeRota, obrigatorio: boolean): string {
  const base = obrigatorio ? '/criar-time' : '/editar-time';
  const slug = ABA_TIME_PARA_SLUG[aba] ?? 'nome';
  return `${base}/${slug}`;
}

export function obterPathnameAtual(): string {
  if (typeof window === 'undefined') return '/inicio';
  return window.location.pathname || '/';
}

export function navegarParaCaminho(caminho: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const atual = window.location.pathname || '/';
  if (atual === caminho) return;
  if (replace) {
    window.history.replaceState(null, '', caminho);
  } else {
    window.history.pushState(null, '', caminho);
  }
}
