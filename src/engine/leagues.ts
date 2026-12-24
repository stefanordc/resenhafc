import { round2 } from './scoring';

export type TipoLiga = 'nacional' | 'pontos_corridos' | 'mata_mata' | 'personalizada';
export type TipoLigaCriavel = Exclude<TipoLiga, 'nacional'>;
export type VisibilidadeLiga = 'publica' | 'privada';

export const LIGA_NACIONAL_ID = 'liga_nacional_2026';
export const LIMITE_POR_MODALIDADE = 3;
export const LIMITE_TOTAL_LIGAS = 10;
export const FECHAMENTO_MERCADO_MINUTOS_ANTES = 60;

export const ROTULO_TIPO_LIGA: Record<TipoLiga, string> = {
  nacional: 'Liga Nacional',
  pontos_corridos: 'Pontos Corridos',
  mata_mata: 'Mata-Mata',
  personalizada: 'Campeonato Personalizado',
};

export interface MembroLiga {
  usuarioId: string;
  nome: string;
  nomeTime: string;
  siglaTime: string;
  escudoModelo: number;
  uniformeFormato: string;
  uniformeCorPrimaria: string;
  uniformeCorSecundaria: string;
  uniformeCorGola: string;
  uniformeCorCalcao: string;
  patrocinadorId: string;
  pontosPorRodada: Record<number, number>;
  pontosTotaisTemporada: number;
  patrimonioAtual: number;
  entrouEm?: string | null;
}

export interface SolicitacaoLiga extends MembroLiga {
  solicitadoEm?: string | null;
}

export interface LigaItem {
  ligaId: string;
  nome: string;
  tipo: TipoLiga;
  visibilidade?: VisibilidadeLiga;
  codigoConvite: string;
  criadorUsuarioId: string;
  rodadaInicio: number;
  duracaoRodadas: number;
  rodadaFim: number;
  maxParticipantes: number | null;
  criadoEm?: string | null;
  membros: MembroLiga[];
  solicitacoesPendentes?: SolicitacaoLiga[];
}

export interface RodadaHistoricoAdversario {
  rodada: number;
  status: 'concluida' | 'confirmada' | 'rascunho';
  formacao: string;
  titulares: number[];
  titularesDetalhes?: Array<{
    id: number;
    nome: string;
    posicao: string;
    clube: string;
    preco: number;
  }>;
  reservas: Record<string, number>;
  idTecnico: number | null;
  nomeTecnico: string | null;
  custoTotal: number;
  caixa: number;
  patrimonio: number;
  pontosTotal: number;
  pontosTecnico: number;
}

export interface ContagemLigasUsuario {
  nacional: number;
  pontos_corridos: number;
  mata_mata: number;
  personalizada: number;
  total: number;
}

export interface LinhaClassificacaoLiga {
  posicao: number;
  membro: MembroLiga;
  pontosLiga: number;
  ultimaRodadaPontos: number | null;
  rodadasComputadas: number;
}

export interface ConfrontoMataMata {
  id: string;
  rodada: number;
  participanteA: MembroLiga | null;
  participanteB: MembroLiga | null;
  pontosA: number | null;
  pontosB: number | null;
  vencedor: MembroLiga | null;
  concluido: boolean;
}

export interface FaseMataMata {
  indice: number;
  nome: string;
  rodada: number;
  confrontos: ConfrontoMataMata[];
}

export interface ChaveMataMata {
  tamanhoChave: number;
  fases: FaseMataMata[];
  campeao: MembroLiga | null;
}

export function contarLigasPorModalidade(ligas: LigaItem[]): ContagemLigasUsuario {
  const contagem: ContagemLigasUsuario = {
    nacional: 0,
    pontos_corridos: 0,
    mata_mata: 0,
    personalizada: 0,
    total: 0,
  };
  for (const liga of ligas) {
    contagem[liga.tipo] += 1;
    contagem.total += 1;
  }
  return contagem;
}

/**
 * Valida o limite de participação:
 * - Até 3 ligas de Pontos Corridos (Liga Nacional NÃO conta nesse limite)
 * - Até 3 ligas de Mata-Mata
 * - Até 3 Campeonatos Personalizados
 * - Máximo de 10 ligas simultâneas contando com a Liga Nacional
 */
export function podeParticiparDeLiga(
  ligasAtuais: LigaItem[],
  tipo: TipoLigaCriavel
): { permitido: boolean; motivo?: string } {
  const contagem = contarLigasPorModalidade(ligasAtuais);
  if (contagem[tipo] >= LIMITE_POR_MODALIDADE) {
    return {
      permitido: false,
      motivo: `Você já atingiu o limite de ${LIMITE_POR_MODALIDADE} ligas na modalidade ${ROTULO_TIPO_LIGA[tipo]}.`,
    };
  }
  if (contagem.total >= LIMITE_TOTAL_LIGAS) {
    return {
      permitido: false,
      motivo: `Você já atingiu o limite máximo de ${LIMITE_TOTAL_LIGAS} ligas simultâneas (incluindo a Liga Nacional).`,
    };
  }
  return { permitido: true };
}

/**
 * Calcula a pontuação de um membro dentro da liga conforme as regras da modalidade:
 * - Liga Nacional e Pontos Corridos: acumula toda a temporada (Rodada 1 até 38).
 * - Mata-Mata e Campeonato Personalizado: pontuação anterior NÃO conta (todos começam com 0 ponto)
 *   e só somam rodadas entre [rodadaInicio .. rodadaFim].
 */
export function calcularPontosMembroNaLiga(
  liga: Pick<LigaItem, 'tipo' | 'rodadaInicio' | 'rodadaFim'>,
  membro: Pick<MembroLiga, 'pontosPorRodada' | 'pontosTotaisTemporada'>
): { pontosLiga: number; ultimaRodadaPontos: number | null; rodadasComputadas: number } {
  const entradas = Object.entries(membro.pontosPorRodada)
    .map(([r, pts]) => [Number(r), Number(pts)] as const)
    .filter(([r, pts]) => Number.isFinite(r) && Number.isFinite(pts))
    .sort((a, b) => a[0] - b[0]);

  if (liga.tipo === 'nacional' || liga.tipo === 'pontos_corridos') {
    if (entradas.length === 0) {
      return {
        pontosLiga: round2(membro.pontosTotaisTemporada || 0),
        ultimaRodadaPontos: null,
        rodadasComputadas: 0,
      };
    }
    const soma = round2(entradas.reduce((acc, [, pts]) => acc + pts, 0));
    const ultima = entradas[entradas.length - 1]![1];
    return {
      pontosLiga: soma,
      ultimaRodadaPontos: round2(ultima),
      rodadasComputadas: entradas.length,
    };
  }

  // Mata-Mata e Campeonato Personalizado: começam com 0 ponto na rodadaInicio
  const validas = entradas.filter(([r]) => r >= liga.rodadaInicio && r <= liga.rodadaFim);
  if (validas.length === 0) {
    return {
      pontosLiga: 0,
      ultimaRodadaPontos: null,
      rodadasComputadas: 0,
    };
  }
  const soma = round2(validas.reduce((acc, [, pts]) => acc + pts, 0));
  const ultima = validas[validas.length - 1]![1];
  return {
    pontosLiga: soma,
    ultimaRodadaPontos: round2(ultima),
    rodadasComputadas: validas.length,
  };
}

export function calcularClassificacaoLiga(liga: LigaItem): LinhaClassificacaoLiga[] {
  const linhas = liga.membros.map((membro) => {
    const calc = calcularPontosMembroNaLiga(liga, membro);
    return {
      posicao: 0,
      membro,
      pontosLiga: calc.pontosLiga,
      ultimaRodadaPontos: calc.ultimaRodadaPontos,
      rodadasComputadas: calc.rodadasComputadas,
    };
  });

  linhas.sort((a, b) => {
    if (b.pontosLiga !== a.pontosLiga) return b.pontosLiga - a.pontosLiga;
    const ultA = a.ultimaRodadaPontos ?? -Infinity;
    const ultB = b.ultimaRodadaPontos ?? -Infinity;
    if (ultB !== ultA) return ultB - ultA;
    if (b.membro.patrimonioAtual !== a.membro.patrimonioAtual) {
      return b.membro.patrimonioAtual - a.membro.patrimonioAtual;
    }
    return a.membro.nomeTime.localeCompare(b.membro.nomeTime, 'pt-BR');
  });

  linhas.forEach((linha, idx) => {
    linha.posicao = idx + 1;
  });

  return linhas;
}

function nomeFaseMataMata(totalConfrontosNaFase: number): string {
  if (totalConfrontosNaFase === 1) return 'Final';
  if (totalConfrontosNaFase === 2) return 'Semifinal';
  if (totalConfrontosNaFase === 4) return 'Quartas de Final';
  if (totalConfrontosNaFase === 8) return 'Oitavas de Final';
  return `Fase (${totalConfrontosNaFase * 2} times)`;
}

export function gerarChaveMataMata(liga: LigaItem): ChaveMataMata {
  const baseTamanho = liga.maxParticipantes && liga.maxParticipantes >= 4 ? liga.maxParticipantes : 4;
  let tamanhoChave = 4;
  while (tamanhoChave < Math.max(baseTamanho, liga.membros.length) && tamanhoChave < 32) {
    tamanhoChave *= 2;
  }

  const totalFases = Math.round(Math.log2(tamanhoChave));
  const participantesOrdenados = [...liga.membros].sort((a, b) => {
    const da = a.entrouEm ?? '';
    const db = b.entrouEm ?? '';
    if (da !== db) return da.localeCompare(db);
    return a.nomeTime.localeCompare(b.nomeTime, 'pt-BR');
  });

  const slotsAtuais: Array<MembroLiga | null> = Array.from(
    { length: tamanhoChave },
    (_, i) => participantesOrdenados[i] ?? null
  );

  const fases: FaseMataMata[] = [];
  let atual = slotsAtuais;

  for (let f = 0; f < totalFases; f++) {
    const rodadaFase = Math.min(38, liga.rodadaInicio + f);
    const qtdConfrontos = atual.length / 2;
    const confrontos: ConfrontoMataMata[] = [];
    const proximos: Array<MembroLiga | null> = [];

    for (let c = 0; c < qtdConfrontos; c++) {
      const a = atual[c * 2] ?? null;
      const b = atual[c * 2 + 1] ?? null;
      const rawA = a ? a.pontosPorRodada[rodadaFase] : undefined;
      const rawB = b ? b.pontosPorRodada[rodadaFase] : undefined;
      const ptsA = typeof rawA === 'number' && Number.isFinite(rawA) ? round2(rawA) : null;
      const ptsB = typeof rawB === 'number' && Number.isFinite(rawB) ? round2(rawB) : null;

      let vencedor: MembroLiga | null = null;
      let concluido = false;

      if (a && b && ptsA !== null && ptsB !== null) {
        concluido = true;
        if (ptsA > ptsB) {
          vencedor = a;
        } else if (ptsB > ptsA) {
          vencedor = b;
        } else if (a.patrimonioAtual >= b.patrimonioAtual) {
          vencedor = a;
        } else {
          vencedor = b;
        }
      }

      confrontos.push({
        id: `f${f}-c${c}`,
        rodada: rodadaFase,
        participanteA: a,
        participanteB: b,
        pontosA: ptsA,
        pontosB: ptsB,
        vencedor,
        concluido,
      });
      proximos.push(vencedor);
    }

    fases.push({
      indice: f,
      nome: nomeFaseMataMata(qtdConfrontos),
      rodada: rodadaFase,
      confrontos,
    });
    atual = proximos;
  }

  const finalConfronto = fases[fases.length - 1]?.confrontos[0];
  return {
    tamanhoChave,
    fases,
    campeao: finalConfronto?.concluido ? finalConfronto.vencedor : null,
  };
}

/**
 * Regra de fechamento do mercado: 1 hora (60 min) antes do primeiro jogo da rodada.
 */
export function mercadoEstaFechadoParaRodada(
  horarioPrimeiroJogoMs: number,
  agoraMs: number = Date.now(),
  minutosAntes: number = FECHAMENTO_MERCADO_MINUTOS_ANTES
): boolean {
  const fechamentoMs = horarioPrimeiroJogoMs - minutosAntes * 60 * 1000;
  return agoraMs >= fechamentoMs;
}

/**
 * Garante que adversários NUNCA visualizem escalações de rodadas ainda não fechadas.
 * - Enquanto o mercado da rodada atual estiver aberto: retorna somente rodadas < rodadaAtual concluídas.
 * - Após o fechamento do mercado da rodada atual: permite ver até rodadaAtual (incluindo parcial).
 */
export function filtrarRodadasVisiveisAdversario<
  T extends Pick<RodadaHistoricoAdversario, 'rodada' | 'status'>
>(
  rodadas: T[],
  rodadaAtual: number,
  mercadoFechadoRodadaAtual = false
): T[] {
  return rodadas
    .filter((r) => {
      if (r.rodada < rodadaAtual) {
        return r.status === 'concluida';
      }
      if (r.rodada === rodadaAtual && mercadoFechadoRodadaAtual) {
        return r.status === 'concluida' || r.status === 'confirmada';
      }
      return false;
    })
    .sort((a, b) => a.rodada - b.rodada);
}

/**
 * Garante que apenas ligas PÚBLICAS apareçam na vitrine de descoberta para outros usuários.
 * Ligas privadas nunca são exibidas para quem não participa.
 */
export function filtrarLigasPublicasVisiveis(
  ligas: LigaItem[],
  usuarioId: string
): LigaItem[] {
  return ligas.filter((l) => {
    if (l.tipo === 'nacional') return false;
    const vis = l.visibilidade ?? 'publica';
    if (vis !== 'publica') return false;
    return !l.membros.some((m) => m.usuarioId === usuarioId);
  });
}
