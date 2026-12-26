import { APP_CONFIG } from '../config/appConfig';
import {
  calcularCustoEscalacao,
  calcularPatrimonio,
  round2,
  type BootstrapDados,
  type Escalacao,
} from '../engine';
import type { EstadoJogo } from './gameStore';

const USUARIO_STORAGE_KEY = 'resenha_fc_usuario_id_v1';

export type StatusSincronizacaoBanco =
  | 'conectando'
  | 'salvando'
  | 'salvo'
  | 'offline'
  | 'erro';

export interface JogadorDetalheBanco {
  id: number;
  nome: string;
  posicao: string;
  clube: string;
  preco: number;
}

export interface EscalacaoRodadaPayload {
  usuarioId: string;
  temporada: number;
  rodada: number;
  status: 'rascunho' | 'confirmada' | 'concluida';
  formacao: string;
  titulares: number[];
  titularesDetalhes: JogadorDetalheBanco[];
  reservas: Record<string, number>;
  idTecnico: number | null;
  nomeTecnico: string | null;
  custoTotal: number;
  caixa: number;
  patrimonio: number;
  pontosTotal: number | null;
  pontosTecnico: number | null;
}

export interface EscalacaoSalvaBanco extends EscalacaoRodadaPayload {
  idRegistro: string;
  atualizadoEm: string | null;
}

export interface ProgressoBancoResposta {
  ok: boolean;
  encontrado: boolean;
  usuarioId: string;
  temporada: number;
  rodadaAtual?: number;
  rodadaReferencia?: number;
  confirmadaRodadaAtual?: boolean;
  caixa?: number;
  patrimonio?: number;
  pontosAcumulados?: number;
  estado: Partial<EstadoJogo> | null;
  atualizadoEm: string | null;
  escalacoes: EscalacaoSalvaBanco[];
}

export function normalizarUsuarioId(raw: string): string {
  const limpo = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 60);
  return limpo || 'principal';
}

export function carregarUsuarioId(): string {
  try {
    const salvo = localStorage.getItem(USUARIO_STORAGE_KEY);
    return normalizarUsuarioId(salvo || 'principal');
  } catch {
    return 'principal';
  }
}

export function salvarUsuarioId(usuarioId: string): string {
  const norm = normalizarUsuarioId(usuarioId);
  try {
    localStorage.setItem(USUARIO_STORAGE_KEY, norm);
  } catch {
    // Ignora caso localStorage esteja indisponível
  }
  return norm;
}

function limparReservas(reservas: Escalacao['reservas']): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(reservas)) {
    if (typeof v === 'number') {
      out[k] = v;
    }
  }
  return out;
}

function montarDetalhesTitulares(
  titulares: number[],
  bootstrap: BootstrapDados,
  estado: EstadoJogo
): JogadorDetalheBanco[] {
  const jogMap = new Map(bootstrap.jogadores.map((j) => [j.id, j]));
  const clubeMap = new Map(bootstrap.clubes.map((c) => [c.id, c.nome]));

  return titulares.map((id) => {
    const j = jogMap.get(id);
    if (!j) {
      return { id, nome: `Jogador #${id}`, posicao: 'MEI', clube: '', preco: 0 };
    }
    const idClube = estado.clubesAtuaisJogadores[id] ?? j.idClubeInicial;
    return {
      id,
      nome: j.nome,
      posicao: j.posicaoDetalhada ?? j.posicao,
      clube: clubeMap.get(idClube) ?? '',
      preco: round2(estado.precosJogadores[id] ?? j.precoInicial),
    };
  });
}

export function montarPayloadProgresso(
  usuarioId: string,
  estado: EstadoJogo,
  bootstrap: BootstrapDados,
  opcoes?: { incluirTodoHistorico?: boolean; rodadasEspecificas?: number[]; temporada?: number }
) {
  const uid = normalizarUsuarioId(usuarioId);
  const temporada = opcoes?.temporada ?? APP_CONFIG.season.year;
  const tecMap = new Map(bootstrap.tecnicos.map((t) => [t.id, t]));

  const custoAtual = calcularCustoEscalacao(
    estado.escalacaoAtual,
    estado.precosJogadores,
    estado.precosTecnicos
  );
  const patrimonioAtual = calcularPatrimonio(
    estado.caixa,
    estado.escalacaoAtual,
    estado.precosJogadores,
    estado.precosTecnicos
  );
  const pontosAcumulados = round2(
    estado.historicoRodadas.reduce((acc, h) => acc + h.pontosTotal, 0)
  );

  const escalacoes: EscalacaoRodadaPayload[] = [];
  const rodadasParaIncluir = opcoes?.rodadasEspecificas
    ? new Set(opcoes.rodadasEspecificas)
    : null;

  // Rodadas concluídas do histórico
  for (const hist of estado.historicoRodadas) {
    if (!opcoes?.incluirTodoHistorico && !rodadasParaIncluir?.has(hist.rodada)) {
      continue;
    }
    const tec = hist.escalacao.idTecnico !== null ? tecMap.get(hist.escalacao.idTecnico) : undefined;
    escalacoes.push({
      usuarioId: uid,
      temporada,
      rodada: hist.rodada,
      status: 'concluida',
      formacao: hist.escalacao.formacao,
      titulares: [...hist.escalacao.titulares],
      titularesDetalhes: montarDetalhesTitulares(hist.escalacao.titulares, bootstrap, estado),
      reservas: limparReservas(hist.escalacao.reservas),
      idTecnico: hist.escalacao.idTecnico,
      nomeTecnico: tec?.nome ?? null,
      custoTotal: round2(Math.max(0, hist.patrimonioAntes - hist.caixaDepois)),
      caixa: round2(hist.caixaDepois),
      patrimonio: round2(hist.patrimonioDepois),
      pontosTotal: round2(hist.pontosTotal),
      pontosTecnico: round2(hist.pontosTecnico),
    });
  }

  // Rodada atual (se ainda dentro das 38 rodadas)
  if (estado.rodadaAtual <= APP_CONFIG.season.totalRounds) {
    const tecAtual =
      estado.escalacaoAtual.idTecnico !== null
        ? tecMap.get(estado.escalacaoAtual.idTecnico)
        : undefined;
    escalacoes.push({
      usuarioId: uid,
      temporada,
      rodada: estado.rodadaAtual,
      status: estado.confirmadaRodadaAtual ? 'confirmada' : 'rascunho',
      formacao: estado.escalacaoAtual.formacao,
      titulares: [...estado.escalacaoAtual.titulares],
      titularesDetalhes: montarDetalhesTitulares(estado.escalacaoAtual.titulares, bootstrap, estado),
      reservas: limparReservas(estado.escalacaoAtual.reservas),
      idTecnico: estado.escalacaoAtual.idTecnico,
      nomeTecnico: tecAtual?.nome ?? null,
      custoTotal: round2(custoAtual),
      caixa: round2(estado.caixa),
      patrimonio: round2(patrimonioAtual),
      pontosTotal: null,
      pontosTecnico: null,
    });
  }

  const estadoCompacto: EstadoJogo = {
    ...estado,
    rodadasReveladas: {},
  };

  return {
    usuarioId: uid,
    temporada,
    rodadaAtual: estado.rodadaAtual,
    confirmadaRodadaAtual: estado.confirmadaRodadaAtual,
    caixa: round2(estado.caixa),
    patrimonio: round2(patrimonioAtual),
    pontosAcumulados,
    estado: estadoCompacto,
    escalacoes,
  };
}

export async function buscarProgressoBanco(
  usuarioId: string,
  temporada: number = APP_CONFIG.season.year
): Promise<ProgressoBancoResposta | null> {
  const uid = encodeURIComponent(normalizarUsuarioId(usuarioId));
  const resp = await fetch(`/api/progresso?usuarioId=${uid}&temporada=${temporada}`);
  if (!resp.ok) return null;
  return (await resp.json()) as ProgressoBancoResposta;
}

export async function buscarRodadaReferenciaBanco(
  temporada: number = APP_CONFIG.season.year
): Promise<number | null> {
  try {
    const resp = await fetch(`/api/rodada-referencia?temporada=${temporada}`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as { ok?: boolean; rodadaReferencia?: number };
    if (data.ok && typeof data.rodadaReferencia === 'number' && data.rodadaReferencia >= 1) {
      return data.rodadaReferencia;
    }
    return null;
  } catch {
    return null;
  }
}

export async function salvarProgressoBanco(
  usuarioId: string,
  estado: EstadoJogo,
  bootstrap: BootstrapDados,
  opcoes?: { incluirTodoHistorico?: boolean; rodadasEspecificas?: number[]; temporada?: number }
): Promise<{ ok: boolean; atualizadoEm?: string; totalEscalacoes?: number; erro?: string }> {
  const body = montarPayloadProgresso(usuarioId, estado, bootstrap, opcoes);
  const resp = await fetch('/api/progresso', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    return { ok: false, erro: err.detail ?? `Erro HTTP ${resp.status}` };
  }
  const data = (await resp.json()) as {
    ok?: boolean;
    atualizadoEm?: string;
    totalEscalacoes?: number;
  };
  return {
    ok: Boolean(data.ok),
    atualizadoEm: data.atualizadoEm,
    totalEscalacoes: data.totalEscalacoes,
  };
}

export async function apagarProgressoBanco(
  usuarioId: string,
  temporada: number = APP_CONFIG.season.year
): Promise<boolean> {
  const uid = encodeURIComponent(normalizarUsuarioId(usuarioId));
  const resp = await fetch(`/api/progresso?usuarioId=${uid}&temporada=${temporada}`, {
    method: 'DELETE',
  });
  return resp.ok;
}
