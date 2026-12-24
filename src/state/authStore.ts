import { normalizarUsuarioId } from './dbSync';

export const ADMIN_EMAIL = 'stefanobrunofaria@gmail.com';

export const CLUBES_SERIE_A_FALLBACK = [
  'Athletico-PR',
  'Atlético',
  'Bahia',
  'Botafogo',
  'Bragantino',
  'Chapecoense',
  'Corinthians',
  'Coritiba',
  'Cruzeiro',
  'Flamengo',
  'Fluminense',
  'Grêmio',
  'Internacional',
  'Mirassol',
  'Palmeiras',
  'Remo',
  'Santos',
  'São Paulo',
  'Vasco',
  'Vitória',
] as const;

export const CLUBES_CORACAO_EXTRAS = [
  'Novorizontino',
  'Vila Nova-GO',
  'Atlético-GO',
  'Goiás',
  'Sport',
  'América-MG',
  'Juventude',
  'Paysandu',
] as const;

export function listarClubesCoracao(clubes: Array<{ nome: string }>): string[] {
  const vistos = new Map<string, string>();
  const base =
    clubes.length > 0
      ? clubes.map((c) => c.nome)
      : [...CLUBES_SERIE_A_FALLBACK];
  for (const nomeBruto of base) {
    const nome = nomeBruto.trim();
    if (!nome) continue;
    vistos.set(nome.toLowerCase(), nome);
  }
  for (const extra of CLUBES_CORACAO_EXTRAS) {
    if (!vistos.has(extra.toLowerCase())) {
      vistos.set(extra.toLowerCase(), extra);
    }
  }
  return Array.from(vistos.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export interface PerfilGooglePendente {
  email: string;
  nome: string;
  fotoUrl?: string | null;
  googleSub?: string | null;
  dataNascimento?: string;
  clubeCoracao?: string;
  whatsapp?: string;
}

export type ResultadoAuthGoogle =
  | { ok: true; precisaCompletar: false; usuario: UsuarioAutenticado; origem: 'banco' | 'local' }
  | { ok: true; precisaCompletar: true; perfilGoogle: PerfilGooglePendente }
  | { ok: false; erro: string };

export interface UsuarioAutenticado {
  usuarioId: string;
  nome: string;
  email: string;
  dataNascimento: string;
  clubeCoracao: string;
  whatsapp: string;
  fotoUrl?: string | null;
  nomeTime?: string;
  siglaTime?: string;
  escudoCorPrimaria?: string;
  escudoCorSecundaria?: string;
  escudoUrl?: string | null;
  timeCriado?: boolean;
  uniformeFormato?: string;
  escudoModelo?: number;
  uniformeCorPrimaria?: string;
  uniformeCorSecundaria?: string;
  uniformeCorGola?: string;
  uniformeCorCalcao?: string;
  patrocinadorId?: string;
  isAdmin?: boolean;
  primeiroAcesso?: boolean;
  criadoEm?: string | null;
}

export interface DadosTimeUsuario {
  usuarioId: string;
  nomeTime: string;
  siglaTime: string;
  uniformeFormato: string;
  escudoModelo: number;
  uniformeCorPrimaria: string;
  uniformeCorSecundaria: string;
  uniformeCorGola: string;
  uniformeCorCalcao: string;
  patrocinadorId: string;
}

export interface DadosCadastro {
  nome: string;
  dataNascimento: string;
  clubeCoracao: string;
  whatsapp: string;
  email: string;
  senha: string;
  confirmacaoSenha: string;
}

export interface DadosLogin {
  identificador: string;
  senha: string;
  manterConectado: boolean;
}

export interface DadosAtualizacaoPerfil {
  usuarioId: string;
  nome: string;
  email: string;
  dataNascimento: string;
  clubeCoracao: string;
  whatsapp: string;
  fotoUrl: string | null;
  nomeTime: string;
  siglaTime: string;
  escudoCorPrimaria: string;
  escudoCorSecundaria: string;
  escudoUrl: string | null;
  senhaAtual?: string;
  novaSenha?: string;
  confirmacaoNovaSenha?: string;
}

export interface ValidacaoSenhaResultado {
  valida: boolean;
  tamanhoMinimo: boolean;
  temMaiuscula: boolean;
  temMinuscula: boolean;
  temNumero: boolean;
  temEspecial: boolean;
}

export type ResultadoLogin =
  | { ok: true; usuario: UsuarioAutenticado; origem: 'banco' | 'local' }
  | { ok: false; primeiroAcesso: true; email: string; nome: string }
  | { ok: false; primeiroAcesso?: false; erro: string };

interface UsuarioLocalArmazenado extends UsuarioAutenticado {
  senhaHash: string;
  authProvider?: 'local' | 'google';
  googleSub?: string | null;
}

const SESSION_KEY = 'resenha_fc_sessao_v1';
const LOCAL_USERS_KEY = 'resenha_fc_usuarios_local_v1';
const GOOGLE_RECENT_KEY = 'resenha_fc_google_contas_v1';

export function usuarioEhAdmin(usuario: Pick<UsuarioAutenticado, 'email'> | null | undefined): boolean {
  if (!usuario?.email) return false;
  return usuario.email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function sugerirSiglaTime(nomeTime: string): string {
  const semAcento = nomeTime
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .trim();

  if (!semAcento) return '';

  const palavras = semAcento.split(/\s+/).filter(Boolean);
  const stopWords = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'O', 'A', 'OS', 'AS']);
  const relevantes = palavras.filter((p) => !stopWords.has(p));
  const base = relevantes.length > 0 ? relevantes : palavras;

  if (base.length >= 3) {
    return `${base[0]![0]}${base[1]![0]}${base[2]![0]}`;
  }
  if (base.length === 2) {
    const p1 = base[0]!;
    const p2 = base[1]!;
    if (p2.length >= 2) {
      return `${p1[0]}${p2.slice(0, 2)}`;
    }
    return `${p1.slice(0, 2)}${p2[0]}`;
  }
  const unica = base[0] ?? '';
  if (unica.length >= 3) return unica.slice(0, 3);
  const todasLetras = semAcento.replace(/\s+/g, '');
  return todasLetras.slice(0, 3);
}

export function normalizarUsuario(u: Partial<UsuarioAutenticado> & Pick<UsuarioAutenticado, 'usuarioId' | 'nome' | 'email'>): UsuarioAutenticado {
  const email = u.email.trim().toLowerCase();
  const primeiroNome = u.nome.trim().split(/\s+/)[0] || 'Meu';
  const nomeTimeFinal = u.nomeTime?.trim() || `Resenha de ${primeiroNome}`;
  const siglaSugerida = sugerirSiglaTime(nomeTimeFinal).padEnd(3, 'X').slice(0, 3);
  const corPrim = u.uniformeCorPrimaria || u.escudoCorPrimaria || '#16803C';
  const corSec = u.uniformeCorSecundaria || u.escudoCorSecundaria || '#EAB308';
  return {
    usuarioId: u.usuarioId,
    nome: u.nome,
    email,
    dataNascimento: u.dataNascimento ?? '',
    clubeCoracao: u.clubeCoracao ?? '',
    whatsapp: u.whatsapp ?? '',
    fotoUrl: u.fotoUrl ?? null,
    nomeTime: nomeTimeFinal,
    siglaTime: (u.siglaTime ?? '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) || siglaSugerida,
    escudoCorPrimaria: corPrim,
    escudoCorSecundaria: corSec,
    escudoUrl: u.escudoUrl ?? null,
    timeCriado: Boolean(u.timeCriado),
    uniformeFormato: u.uniformeFormato || 'listrada_vertical',
    escudoModelo: Number(u.escudoModelo) >= 1 && Number(u.escudoModelo) <= 10 ? Number(u.escudoModelo) : 1,
    uniformeCorPrimaria: corPrim,
    uniformeCorSecundaria: corSec,
    uniformeCorGola: u.uniformeCorGola || corSec,
    uniformeCorCalcao: u.uniformeCorCalcao || corPrim,
    patrocinadorId: u.patrocinadorId || 'nenhum',
    isAdmin: email === ADMIN_EMAIL,
    primeiroAcesso: Boolean(u.primeiroAcesso),
    criadoEm: u.criadoEm ?? null,
  };
}

export function validarRegraSenha(senha: string): ValidacaoSenhaResultado {
  const tamanhoMinimo = senha.length >= 6;
  const temMaiuscula = /[A-Z]/.test(senha);
  const temMinuscula = /[a-z]/.test(senha);
  const temNumero = /\d/.test(senha);
  const temEspecial = /[^A-Za-z0-9\s]/.test(senha);
  return {
    valida: tamanhoMinimo && temMaiuscula && temMinuscula && temNumero && temEspecial,
    tamanhoMinimo,
    temMaiuscula,
    temMinuscula,
    temNumero,
    temEspecial,
  };
}

export function formatarDataNascimento(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

export function validarDataNascimento(valor: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  if (!m) return false;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const ano = Number(m[3]);
  const anoAtual = new Date().getFullYear();
  if (ano < 1900 || ano > anoAtual || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return false;
  }
  const dt = new Date(ano, mes - 1, dia);
  return dt.getFullYear() === ano && dt.getMonth() === mes - 1 && dt.getDate() === dia;
}

export function formatarWhatsApp(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function validarWhatsApp(valor: string): boolean {
  const d = valor.replace(/\D/g, '');
  return d.length === 10 || d.length === 11;
}

export function validarEmail(valor: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim());
}

async function hashLocal(texto: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`resenha_fc_v1::${texto}`);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  for (let i = 0; i < texto.length; i++) {
    hash = (hash * 31 + texto.charCodeAt(i)) | 0;
  }
  return String(hash);
}

function criarSeedAdminLocal(): UsuarioLocalArmazenado {
  return {
    ...normalizarUsuario({
      usuarioId: 'stefanobrunofaria',
      nome: 'Stefano Faria',
      email: ADMIN_EMAIL,
      nomeTime: 'Resenha do Stefano',
      siglaTime: 'STF',
      escudoCorPrimaria: '#16A34A',
      escudoCorSecundaria: '#FACC15',
      isAdmin: true,
      primeiroAcesso: true,
    }),
    senhaHash: '',
  };
}

function lerUsuariosLocais(): UsuarioLocalArmazenado[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    const parsed: UsuarioLocalArmazenado[] = raw && Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
    if (!parsed.some((u) => u.email.toLowerCase() === ADMIN_EMAIL)) {
      const comSeed = [criarSeedAdminLocal(), ...parsed];
      gravarUsuariosLocais(comSeed);
      return comSeed;
    }
    return parsed;
  } catch {
    return [criarSeedAdminLocal()];
  }
}

function gravarUsuariosLocais(lista: UsuarioLocalArmazenado[]): void {
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(lista));
  } catch {
    // Ignora se storage estiver indisponível
  }
}

export function carregarSessaoLocal(): UsuarioAutenticado | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UsuarioAutenticado>;
    if (!parsed.usuarioId || !parsed.nome || !parsed.email) return null;
    return normalizarUsuario({
      ...parsed,
      usuarioId: parsed.usuarioId,
      nome: parsed.nome,
      email: parsed.email,
    });
  } catch {
    return null;
  }
}

export function salvarSessaoLocal(usuario: UsuarioAutenticado, manterConectado?: boolean): void {
  try {
    const normalizado = normalizarUsuario(usuario);
    const payload = JSON.stringify(normalizado);
    const usarLocal =
      manterConectado !== undefined
        ? manterConectado
        : Boolean(localStorage.getItem(SESSION_KEY)) || !sessionStorage.getItem(SESSION_KEY);
    if (usarLocal) {
      localStorage.setItem(SESSION_KEY, payload);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, payload);
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignora se storage estiver indisponível
  }
}

export function encerrarSessaoLocal(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignora
  }
}

export async function verificarPrimeiroAcesso(
  identificador: string
): Promise<{ primeiroAcesso: boolean; email?: string; nome?: string }> {
  const ident = identificador.trim().toLowerCase();
  if (!ident) return { primeiroAcesso: false };

  try {
    const resp = await fetch(
      `/api/auth/check-first-access?identificador=${encodeURIComponent(ident)}`
    );
    if (resp.ok) {
      return (await resp.json()) as { primeiroAcesso: boolean; email?: string; nome?: string };
    }
  } catch {
    // Fallback local
  }

  const locais = lerUsuariosLocais();
  const identNorm = normalizarUsuarioId(ident);
  const encontrado = locais.find(
    (u) => u.email.toLowerCase() === ident || u.usuarioId.toLowerCase() === identNorm
  );
  if (encontrado && (encontrado.primeiroAcesso || !encontrado.senhaHash)) {
    return { primeiroAcesso: true, email: encontrado.email, nome: encontrado.nome };
  }
  return { primeiroAcesso: false };
}

export async function cadastrarUsuario(
  dados: DadosCadastro
): Promise<{ ok: true; usuario: UsuarioAutenticado; origem: 'banco' | 'local' } | { ok: false; erro: string }> {
  const nome = dados.nome.trim();
  const email = dados.email.trim().toLowerCase();
  const dataNascimento = dados.dataNascimento.trim();
  const clubeCoracao = dados.clubeCoracao.trim();
  const whatsapp = dados.whatsapp.trim();

  if (nome.length < 2) return { ok: false, erro: 'Informe seu nome completo.' };
  if (!validarDataNascimento(dataNascimento)) {
    return { ok: false, erro: 'Informe uma data de nascimento válida (DD/MM/AAAA).' };
  }
  if (!clubeCoracao) return { ok: false, erro: 'Selecione seu clube do coração.' };
  if (!validarWhatsApp(whatsapp)) {
    return { ok: false, erro: 'Informe um número de WhatsApp válido com DDD.' };
  }
  if (!validarEmail(email)) return { ok: false, erro: 'Informe um e-mail válido.' };
  if (!validarRegraSenha(dados.senha).valida) {
    return {
      ok: false,
      erro: 'A senha precisa ter no mínimo 6 dígitos, com maiúscula, minúscula, número e caractere especial.',
    };
  }
  if (dados.senha !== dados.confirmacaoSenha) {
    return { ok: false, erro: 'A confirmação de senha não confere.' };
  }

  try {
    const resp = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome,
        dataNascimento,
        clubeCoracao,
        whatsapp,
        email,
        senha: dados.senha,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { usuario: UsuarioAutenticado };
      return { ok: true, usuario: normalizarUsuario(json.usuario), origem: 'banco' };
    }
    if (resp.status >= 400 && resp.status < 500) {
      const err = (await resp.json().catch(() => ({}))) as { detail?: string };
      return { ok: false, erro: err.detail ?? 'Não foi possível concluir o cadastro.' };
    }
  } catch {
    // API local indisponível -> fallback local
  }

  const locais = lerUsuariosLocais();
  const jaExiste = locais.find((u) => u.email.toLowerCase() === email);
  if (jaExiste) {
    if (jaExiste.primeiroAcesso || !jaExiste.senhaHash) {
      return {
        ok: false,
        erro: 'Este e-mail já está pré-cadastrado! Volte para o login para definir sua senha no primeiro acesso.',
      };
    }
    return { ok: false, erro: 'Já existe uma conta cadastrada com este e-mail.' };
  }

  const baseId = normalizarUsuarioId(email.split('@')[0] || nome);
  let usuarioId = baseId;
  let n = 2;
  while (locais.some((u) => u.usuarioId === usuarioId)) {
    usuarioId = `${baseId.slice(0, 54)}_${n}`;
    n += 1;
  }

  const senhaHash = await hashLocal(dados.senha);
  const novo: UsuarioLocalArmazenado = {
    ...normalizarUsuario({
      usuarioId,
      nome,
      email,
      dataNascimento,
      clubeCoracao,
      whatsapp,
      criadoEm: new Date().toISOString(),
    }),
    senhaHash,
  };
  gravarUsuariosLocais([...locais, novo]);
  const { senhaHash: _omit, ...usuarioPublico } = novo;
  return { ok: true, usuario: usuarioPublico, origem: 'local' };
}

export async function fazerLogin(dados: DadosLogin): Promise<ResultadoLogin> {
  const identificador = dados.identificador.trim();
  if (!identificador) {
    return { ok: false, erro: 'Informe seu e-mail ou usuário.' };
  }

  try {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identificador,
        senha: dados.senha,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        ok?: boolean;
        primeiroAcesso?: boolean;
        email?: string;
        nome?: string;
        usuario?: UsuarioAutenticado;
      };
      if (json.primeiroAcesso) {
        return {
          ok: false,
          primeiroAcesso: true,
          email: json.email ?? identificador,
          nome: json.nome ?? '',
        };
      }
      if (json.usuario) {
        return { ok: true, usuario: normalizarUsuario(json.usuario), origem: 'banco' };
      }
    }
    if (resp.status >= 400 && resp.status < 500) {
      const err = (await resp.json().catch(() => ({}))) as { detail?: string };
      return { ok: false, erro: err.detail ?? 'E-mail/usuário ou senha inválidos.' };
    }
  } catch {
    // API local indisponível -> fallback local
  }

  const locais = lerUsuariosLocais();
  const identLower = identificador.toLowerCase();
  const identNorm = normalizarUsuarioId(identLower);
  const candidato = locais.find(
    (u) =>
      u.email.toLowerCase() === identLower ||
      u.usuarioId.toLowerCase() === identNorm ||
      u.nome.toLowerCase() === identLower
  );

  if (!candidato) {
    return { ok: false, erro: 'E-mail/usuário ou senha inválidos.' };
  }

  if (candidato.primeiroAcesso || (!candidato.senhaHash && candidato.authProvider !== 'google')) {
    return {
      ok: false,
      primeiroAcesso: true,
      email: candidato.email,
      nome: candidato.nome,
    };
  }

  if (!candidato.senhaHash && candidato.authProvider === 'google') {
    return {
      ok: false,
      erro: 'Esta conta foi criada com Google. Clique no botão Google para entrar.',
    };
  }

  if (!dados.senha) {
    return { ok: false, erro: 'Informe sua senha para entrar.' };
  }

  const senhaHash = await hashLocal(dados.senha);
  if (candidato.senhaHash !== senhaHash) {
    return { ok: false, erro: 'E-mail/usuário ou senha inválidos.' };
  }

  const { senhaHash: _omit, ...usuarioPublico } = candidato;
  return { ok: true, usuario: normalizarUsuario(usuarioPublico), origem: 'local' };
}

export async function definirSenhaPrimeiroAcesso(
  identificador: string,
  novaSenha: string,
  confirmacaoSenha: string,
  nome?: string
): Promise<{ ok: true; usuario: UsuarioAutenticado; origem: 'banco' | 'local' } | { ok: false; erro: string }> {
  if (!validarRegraSenha(novaSenha).valida) {
    return {
      ok: false,
      erro: 'A senha precisa ter no mínimo 6 dígitos, com maiúscula, minúscula, número e caractere especial.',
    };
  }
  if (novaSenha !== confirmacaoSenha) {
    return { ok: false, erro: 'A confirmação de senha não confere.' };
  }

  try {
    const resp = await fetch('/api/auth/first-access-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identificador: identificador.trim(),
        nome: nome?.trim() || undefined,
        novaSenha,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { usuario: UsuarioAutenticado };
      return { ok: true, usuario: normalizarUsuario(json.usuario), origem: 'banco' };
    }
    if (resp.status >= 400 && resp.status < 500) {
      const err = (await resp.json().catch(() => ({}))) as { detail?: string };
      return { ok: false, erro: err.detail ?? 'Não foi possível definir sua senha.' };
    }
  } catch {
    // Fallback local
  }

  const locais = lerUsuariosLocais();
  const identLower = identificador.trim().toLowerCase();
  const identNorm = normalizarUsuarioId(identLower);
  const idx = locais.findIndex(
    (u) => u.email.toLowerCase() === identLower || u.usuarioId.toLowerCase() === identNorm
  );
  if (idx < 0) return { ok: false, erro: 'Conta não encontrada.' };

  const senhaHash = await hashLocal(novaSenha);
  const atualizado: UsuarioLocalArmazenado = {
    ...normalizarUsuario({
      ...locais[idx]!,
      nome: nome?.trim() || locais[idx]!.nome,
      primeiroAcesso: false,
    }),
    senhaHash,
  };
  locais[idx] = atualizado;
  gravarUsuariosLocais(locais);
  const { senhaHash: _omit, ...usuarioPublico } = atualizado;
  return { ok: true, usuario: usuarioPublico, origem: 'local' };
}

export async function atualizarPerfilUsuario(
  dados: DadosAtualizacaoPerfil
): Promise<{ ok: true; usuario: UsuarioAutenticado; origem: 'banco' | 'local' } | { ok: false; erro: string }> {
  const nome = dados.nome.trim();
  const email = dados.email.trim().toLowerCase();
  const dataNascimento = dados.dataNascimento.trim();
  const whatsapp = dados.whatsapp.trim();

  if (nome.length < 2) return { ok: false, erro: 'Informe um nome válido.' };
  if (!validarEmail(email)) return { ok: false, erro: 'Informe um e-mail válido.' };
  if (dataNascimento && !validarDataNascimento(dataNascimento)) {
    return { ok: false, erro: 'Data de nascimento inválida (use DD/MM/AAAA).' };
  }
  if (whatsapp && !validarWhatsApp(whatsapp)) {
    return { ok: false, erro: 'WhatsApp inválido (informe com DDD).' };
  }

  if (dados.novaSenha && dados.novaSenha.trim()) {
    if (!dados.senhaAtual) {
      return { ok: false, erro: 'Informe sua senha atual para alterá-la.' };
    }
    if (!validarRegraSenha(dados.novaSenha).valida) {
      return {
        ok: false,
        erro: 'A nova senha precisa ter no mínimo 6 dígitos, com maiúscula, minúscula, número e caractere especial.',
      };
    }
    if (dados.novaSenha !== dados.confirmacaoNovaSenha) {
      return { ok: false, erro: 'A confirmação da nova senha não confere.' };
    }
  }

  try {
    const resp = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usuarioId: dados.usuarioId,
        nome,
        email,
        dataNascimento,
        clubeCoracao: dados.clubeCoracao.trim(),
        whatsapp,
        fotoUrl: dados.fotoUrl,
        nomeTime: dados.nomeTime.trim(),
        siglaTime: dados.siglaTime.trim().toUpperCase().slice(0, 3),
        escudoCorPrimaria: dados.escudoCorPrimaria,
        escudoCorSecundaria: dados.escudoCorSecundaria,
        escudoUrl: dados.escudoUrl,
        senhaAtual: dados.senhaAtual || undefined,
        novaSenha: dados.novaSenha?.trim() || undefined,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { usuario: UsuarioAutenticado };
      const norm = normalizarUsuario(json.usuario);
      salvarSessaoLocal(norm);
      return { ok: true, usuario: norm, origem: 'banco' };
    }
    if (resp.status >= 400 && resp.status < 500) {
      const err = (await resp.json().catch(() => ({}))) as { detail?: string };
      return { ok: false, erro: err.detail ?? 'Não foi possível salvar as alterações.' };
    }
  } catch {
    // Fallback local
  }

  const locais = lerUsuariosLocais();
  const idx = locais.findIndex((u) => u.usuarioId === dados.usuarioId);
  const existente = idx >= 0 ? locais[idx]! : null;
  let senhaHash = existente?.senhaHash ?? '';
  if (dados.novaSenha && dados.novaSenha.trim()) {
    if (existente?.senhaHash) {
      const atualHash = await hashLocal(dados.senhaAtual ?? '');
      if (atualHash !== existente.senhaHash) {
        return { ok: false, erro: 'Senha atual incorreta.' };
      }
    }
    senhaHash = await hashLocal(dados.novaSenha);
  }

  const atualizado: UsuarioLocalArmazenado = {
    ...normalizarUsuario({
      ...(existente ?? { usuarioId: dados.usuarioId, nome, email }),
      nome,
      email,
      dataNascimento,
      clubeCoracao: dados.clubeCoracao.trim(),
      whatsapp,
      fotoUrl: dados.fotoUrl,
      nomeTime: dados.nomeTime.trim(),
      siglaTime: dados.siglaTime.trim().toUpperCase().slice(0, 3),
      escudoCorPrimaria: dados.escudoCorPrimaria,
      escudoCorSecundaria: dados.escudoCorSecundaria,
      escudoUrl: dados.escudoUrl,
      primeiroAcesso: false,
    }),
    senhaHash,
  };
  if (idx >= 0) {
    locais[idx] = atualizado;
  } else {
    locais.push(atualizado);
  }
  gravarUsuariosLocais(locais);
  const { senhaHash: _omit, ...usuarioPublico } = atualizado;
  salvarSessaoLocal(usuarioPublico);
  return { ok: true, usuario: usuarioPublico, origem: 'local' };
}

export function obterGoogleClientId(): string {
  const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_GOOGLE_CLIENT_ID;
  return (raw ?? '').trim();
}

export function listarContasGoogleRecentes(): PerfilGooglePendente[] {
  try {
    const raw = localStorage.getItem(GOOGLE_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PerfilGooglePendente[]) : [];
  } catch {
    return [];
  }
}

function salvarContaGoogleRecente(conta: PerfilGooglePendente): void {
  try {
    const atuais = listarContasGoogleRecentes().filter(
      (c) => c.email.toLowerCase() !== conta.email.toLowerCase()
    );
    const proximos = [
      {
        email: conta.email.trim().toLowerCase(),
        nome: conta.nome.trim(),
        fotoUrl: conta.fotoUrl ?? null,
        googleSub: conta.googleSub ?? null,
      },
      ...atuais,
    ].slice(0, 5);
    localStorage.setItem(GOOGLE_RECENT_KEY, JSON.stringify(proximos));
  } catch {
    // Ignora
  }
}

interface GoogleOAuthWindow extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (response: { access_token?: string; error?: string }) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
      };
    };
  };
}

function carregarScriptGoogleGsi(): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = window as GoogleOAuthWindow;
    if (w.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar Google OAuth.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Não foi possível carregar o serviço do Google.'));
    document.head.appendChild(script);
  });
}

/**
 * Executa o popup real do Google Identity Services quando VITE_GOOGLE_CLIENT_ID estiver configurado.
 */
export async function solicitarContaGoogleOAuth(): Promise<
  { ok: true; perfil: PerfilGooglePendente } | { ok: false; erro: string }
> {
  const clientId = obterGoogleClientId();
  if (!clientId) {
    return {
      ok: false,
      erro: 'Login com Google indisponível no momento. Tente novamente em breve ou entre com seu e-mail.',
    };
  }

  try {
    await carregarScriptGoogleGsi();
    const oauth2 = (window as GoogleOAuthWindow).google?.accounts?.oauth2;
    if (!oauth2) {
      return { ok: false, erro: 'Não foi possível abrir o login do Google no navegador.' };
    }

    const token = await new Promise<string>((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: (resp) => {
          if (resp.access_token) {
            resolve(resp.access_token);
          } else {
            reject(new Error('Autenticação com Google cancelada.'));
          }
        },
        error_callback: () => reject(new Error('A janela de login do Google foi fechada ou bloqueada.')),
      });
      client.requestAccessToken({ prompt: 'select_account' });
    });

    const userResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!userResp.ok) {
      return { ok: false, erro: 'Não foi possível obter os dados da sua conta Google.' };
    }
    const info = (await userResp.json()) as {
      email?: string;
      name?: string;
      picture?: string;
      sub?: string;
    };
    if (!info.email) {
      return { ok: false, erro: 'A conta Google não retornou um e-mail válido.' };
    }
    return {
      ok: true,
      perfil: {
        email: info.email.trim().toLowerCase(),
        nome: (info.name ?? '').trim() || info.email.split('@')[0] || 'Técnico',
        fotoUrl: info.picture ?? null,
        googleSub: info.sub ?? null,
      },
    };
  } catch (err) {
    return {
      ok: false,
      erro: err instanceof Error ? err.message : 'Falha ao conectar com o Google.',
    };
  }
}

export async function autenticarComGoogle(
  perfil: PerfilGooglePendente
): Promise<ResultadoAuthGoogle> {
  const email = perfil.email.trim().toLowerCase();
  if (!validarEmail(email)) {
    return { ok: false, erro: 'Informe um e-mail Google válido.' };
  }
  const nome =
    perfil.nome.trim() ||
    email
      .split('@')[0]!
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (m) => m.toUpperCase());

  salvarContaGoogleRecente({ ...perfil, email, nome });

  try {
    const resp = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        nome,
        fotoUrl: perfil.fotoUrl ?? null,
        googleSub: perfil.googleSub ?? null,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        precisaCompletar?: boolean;
        usuario?: UsuarioAutenticado;
        perfilGoogle?: PerfilGooglePendente;
      };
      if (json.precisaCompletar && json.perfilGoogle) {
        return { ok: true, precisaCompletar: true, perfilGoogle: json.perfilGoogle };
      }
      if (json.usuario) {
        return {
          ok: true,
          precisaCompletar: false,
          usuario: normalizarUsuario(json.usuario),
          origem: 'banco',
        };
      }
    }
    if (resp.status >= 400 && resp.status < 500) {
      const err = (await resp.json().catch(() => ({}))) as { detail?: string };
      return { ok: false, erro: err.detail ?? 'Não foi possível entrar com o Google.' };
    }
  } catch {
    // Fallback local
  }

  const locais = lerUsuariosLocais();
  const existente = locais.find((u) => u.email.toLowerCase() === email);
  if (existente) {
    const temComplemento = Boolean(
      existente.clubeCoracao && existente.whatsapp && existente.dataNascimento
    );
    if (temComplemento && !existente.primeiroAcesso) {
      const { senhaHash: _omit, ...usuarioPublico } = existente;
      return {
        ok: true,
        precisaCompletar: false,
        usuario: normalizarUsuario({
          ...usuarioPublico,
          fotoUrl: usuarioPublico.fotoUrl ?? perfil.fotoUrl ?? null,
        }),
        origem: 'local',
      };
    }
    return {
      ok: true,
      precisaCompletar: true,
      perfilGoogle: {
        email: existente.email,
        nome: existente.nome || nome,
        fotoUrl: existente.fotoUrl ?? perfil.fotoUrl ?? null,
        googleSub: perfil.googleSub ?? existente.googleSub ?? null,
        dataNascimento: existente.dataNascimento ?? '',
        clubeCoracao: existente.clubeCoracao ?? '',
        whatsapp: existente.whatsapp ?? '',
      },
    };
  }

  return {
    ok: true,
    precisaCompletar: true,
    perfilGoogle: {
      email,
      nome,
      fotoUrl: perfil.fotoUrl ?? null,
      googleSub: perfil.googleSub ?? null,
      dataNascimento: '',
      clubeCoracao: '',
      whatsapp: '',
    },
  };
}

export async function concluirCadastroGoogle(dados: {
  email: string;
  nome: string;
  dataNascimento: string;
  clubeCoracao: string;
  whatsapp: string;
  fotoUrl?: string | null;
  googleSub?: string | null;
}): Promise<{ ok: true; usuario: UsuarioAutenticado; origem: 'banco' | 'local' } | { ok: false; erro: string }> {
  const email = dados.email.trim().toLowerCase();
  const nome = dados.nome.trim();
  const dataNascimento = dados.dataNascimento.trim();
  const clubeCoracao = dados.clubeCoracao.trim();
  const whatsapp = dados.whatsapp.trim();

  if (nome.length < 2) return { ok: false, erro: 'Informe seu nome completo.' };
  if (!validarEmail(email)) return { ok: false, erro: 'Informe um e-mail válido.' };
  if (!validarDataNascimento(dataNascimento)) {
    return { ok: false, erro: 'Informe uma data de nascimento válida (DD/MM/AAAA).' };
  }
  if (!clubeCoracao) return { ok: false, erro: 'Selecione seu clube do coração.' };
  if (!validarWhatsApp(whatsapp)) {
    return { ok: false, erro: 'Informe um número de WhatsApp válido com DDD.' };
  }

  salvarContaGoogleRecente({
    email,
    nome,
    fotoUrl: dados.fotoUrl ?? null,
    googleSub: dados.googleSub ?? null,
  });

  try {
    const resp = await fetch('/api/auth/google/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        nome,
        dataNascimento,
        clubeCoracao,
        whatsapp,
        fotoUrl: dados.fotoUrl ?? null,
        googleSub: dados.googleSub ?? null,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { usuario: UsuarioAutenticado };
      return { ok: true, usuario: normalizarUsuario(json.usuario), origem: 'banco' };
    }
    if (resp.status >= 400 && resp.status < 500) {
      const err = (await resp.json().catch(() => ({}))) as { detail?: string };
      return { ok: false, erro: err.detail ?? 'Não foi possível concluir o cadastro com Google.' };
    }
  } catch {
    // Fallback local
  }

  const locais = lerUsuariosLocais();
  const idx = locais.findIndex((u) => u.email.toLowerCase() === email);
  if (idx >= 0) {
    const atualizado: UsuarioLocalArmazenado = {
      ...normalizarUsuario({
        ...locais[idx]!,
        nome,
        email,
        dataNascimento,
        clubeCoracao,
        whatsapp,
        fotoUrl: dados.fotoUrl ?? locais[idx]!.fotoUrl ?? null,
        primeiroAcesso: false,
      }),
      senhaHash: locais[idx]!.senhaHash,
      authProvider: 'google',
      googleSub: dados.googleSub ?? locais[idx]!.googleSub ?? null,
    };
    locais[idx] = atualizado;
    gravarUsuariosLocais(locais);
    const { senhaHash: _omit, ...usuarioPublico } = atualizado;
    return { ok: true, usuario: usuarioPublico, origem: 'local' };
  }

  const baseId = normalizarUsuarioId(email.split('@')[0] || nome);
  let usuarioId = baseId;
  let n = 2;
  while (locais.some((u) => u.usuarioId === usuarioId)) {
    usuarioId = `${baseId.slice(0, 54)}_${n}`;
    n += 1;
  }

  const novo: UsuarioLocalArmazenado = {
    ...normalizarUsuario({
      usuarioId,
      nome,
      email,
      dataNascimento,
      clubeCoracao,
      whatsapp,
      fotoUrl: dados.fotoUrl ?? null,
      criadoEm: new Date().toISOString(),
      primeiroAcesso: false,
    }),
    senhaHash: '',
    authProvider: 'google',
    googleSub: dados.googleSub ?? null,
  };
  gravarUsuariosLocais([...locais, novo]);
  const { senhaHash: _omit, ...usuarioPublico } = novo;
  return { ok: true, usuario: usuarioPublico, origem: 'local' };
}

export async function verificarDisponibilidadeNomeTime(
  nomeTime: string,
  usuarioId: string
): Promise<{ disponivel: boolean; motivo?: string }> {
  const limpo = nomeTime.trim().replace(/\s+/g, ' ');
  if (limpo.length < 3 || limpo.length > 25) {
    return { disponivel: false, motivo: 'O nome deve ter entre 3 e 25 caracteres.' };
  }

  try {
    const resp = await fetch(
      `/api/auth/check-team-name?nome=${encodeURIComponent(limpo)}&usuarioId=${encodeURIComponent(usuarioId)}`
    );
    if (resp.ok) {
      return (await resp.json()) as { disponivel: boolean; motivo?: string };
    }
  } catch {
    // Fallback local
  }

  const locais = lerUsuariosLocais();
  const conflito = locais.some(
    (u) =>
      u.usuarioId !== usuarioId &&
      u.timeCriado &&
      (u.nomeTime ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === limpo.toLowerCase()
  );
  if (conflito) {
    return { disponivel: false, motivo: 'Este nome de time já está em uso.' };
  }
  return { disponivel: true };
}

export async function salvarTimeUsuario(
  dados: DadosTimeUsuario
): Promise<{ ok: true; usuario: UsuarioAutenticado; origem: 'banco' | 'local' } | { ok: false; erro: string }> {
  const nomeTime = dados.nomeTime.trim().replace(/\s+/g, ' ');
  const siglaTime = dados.siglaTime.replace(/[^A-Za-z]/g, '').toUpperCase();

  if (nomeTime.length < 3 || nomeTime.length > 25) {
    return { ok: false, erro: 'O nome do time deve ter entre 3 e 25 caracteres.' };
  }
  if (siglaTime.length !== 3) {
    return { ok: false, erro: 'A sigla do time precisa ter exatamente 3 letras (A-Z).' };
  }

  try {
    const resp = await fetch('/api/auth/team', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...dados,
        nomeTime,
        siglaTime,
      }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { usuario: UsuarioAutenticado };
      const norm = normalizarUsuario(json.usuario);
      salvarSessaoLocal(norm);
      return { ok: true, usuario: norm, origem: 'banco' };
    }
    if (resp.status >= 400 && resp.status < 500) {
      const err = (await resp.json().catch(() => ({}))) as { detail?: string };
      return { ok: false, erro: err.detail ?? 'Não foi possível salvar o time.' };
    }
  } catch {
    // Fallback local
  }

  const locais = lerUsuariosLocais();
  const conflito = locais.some(
    (u) =>
      u.usuarioId !== dados.usuarioId &&
      u.timeCriado &&
      (u.nomeTime ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === nomeTime.toLowerCase()
  );
  if (conflito) {
    return { ok: false, erro: 'Já existe um time cadastrado com este nome. Escolha outro nome.' };
  }

  const idx = locais.findIndex((u) => u.usuarioId === dados.usuarioId);
  const baseSessao = carregarSessaoLocal();
  const existente = idx >= 0 ? locais[idx]! : null;
  const atualizado: UsuarioLocalArmazenado = {
    ...normalizarUsuario({
      ...(existente ?? baseSessao ?? { usuarioId: dados.usuarioId, nome: 'Técnico', email: '' }),
      nomeTime,
      siglaTime,
      escudoCorPrimaria: dados.uniformeCorPrimaria,
      escudoCorSecundaria: dados.uniformeCorSecundaria,
      uniformeFormato: dados.uniformeFormato,
      escudoModelo: dados.escudoModelo,
      uniformeCorPrimaria: dados.uniformeCorPrimaria,
      uniformeCorSecundaria: dados.uniformeCorSecundaria,
      uniformeCorGola: dados.uniformeCorGola,
      uniformeCorCalcao: dados.uniformeCorCalcao,
      patrocinadorId: dados.patrocinadorId,
      timeCriado: true,
    }),
    senhaHash: existente?.senhaHash ?? '',
    authProvider: existente?.authProvider,
    googleSub: existente?.googleSub,
  };
  if (idx >= 0) {
    locais[idx] = atualizado;
  } else {
    locais.push(atualizado);
  }
  gravarUsuariosLocais(locais);
  const { senhaHash: _omit, ...usuarioPublico } = atualizado;
  salvarSessaoLocal(usuarioPublico);
  return { ok: true, usuario: usuarioPublico, origem: 'local' };
}

export async function solicitarRecuperacaoSenha(
  email: string
): Promise<{ ok: boolean; mensagem: string }> {
  if (!validarEmail(email)) {
    return { ok: false, mensagem: 'Informe um e-mail válido.' };
  }
  try {
    const resp = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { mensagem?: string };
      return {
        ok: true,
        mensagem:
          json.mensagem ??
          'Se o e-mail estiver cadastrado, enviaremos as instruções de recuperação em instantes.',
      };
    }
  } catch {
    // Fallback local
  }
  return {
    ok: true,
    mensagem:
      'Se o e-mail estiver cadastrado, enviaremos as instruções de recuperação em instantes.',
  };
}
