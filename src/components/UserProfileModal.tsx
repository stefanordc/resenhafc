import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Save,
  Shield,
  Trash2,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import type { Clube } from '../engine';
import {
  atualizarPerfilUsuario,
  formatarDataNascimento,
  formatarWhatsApp,
  listarClubesCoracao,
  usuarioEhAdmin,
  validarRegraSenha,
  type UsuarioAutenticado,
} from '../state/authStore';
import { TeamCrestSvg } from './TeamKitAssets';

type AbaPerfilModal = 'conta' | 'time';

const PALETA_ESCUDO = [
  { nome: 'Esmeralda', primaria: '#16A34A', secundaria: '#FACC15' },
  { nome: 'Rubro-Negro', primaria: '#DC2626', secundaria: '#111827' },
  { nome: 'Azul Celeste', primaria: '#1D4ED8', secundaria: '#F8FAFC' },
  { nome: 'Tricolor', primaria: '#B91C1C', secundaria: '#15803D' },
  { nome: 'Alvinegro', primaria: '#18181B', secundaria: '#F8FAFC' },
  { nome: 'Ouro Real', primaria: '#CA8A04', secundaria: '#0F172A' },
  { nome: 'Roxo', primaria: '#7C3AED', secundaria: '#FDE047' },
  { nome: 'Turquesa', primaria: '#0D9488', secundaria: '#ECFEFF' },
];

function iniciaisUsuario(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'U';
  if (partes.length === 1) return partes[0]!.slice(0, 2).toUpperCase();
  return `${partes[0]![0] ?? ''}${partes[partes.length - 1]![0] ?? ''}`.toUpperCase();
}

/**
 * Redimensiona uma imagem selecionada pelo usuário para dataURL leve (256x256).
 */
function redimensionarImagemArquivo(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(mime, 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function UserPhotoAvatar({
  usuario,
  size = 'sm',
}: {
  usuario: UsuarioAutenticado;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgErro, setImgErro] = useState(false);

  useEffect(() => {
    setImgErro(false);
  }, [usuario.fotoUrl]);

  const dims =
    size === 'lg'
      ? 'h-16 w-16 text-lg'
      : size === 'md'
        ? 'h-10 w-10 text-xs'
        : 'h-8 w-8 text-[11px]';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 to-emerald-900 font-black text-white ring-2 ring-emerald-400/50 overflow-hidden shadow-md select-none ${dims}`}
    >
      {usuario.fotoUrl && !imgErro ? (
        <img
          src={usuario.fotoUrl}
          alt={usuario.nome}
          onError={() => setImgErro(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{iniciaisUsuario(usuario.nome)}</span>
      )}
    </span>
  );
}

export function UserTeamCrest({
  nomeTime,
  sigla,
  corPrimaria = '#16A34A',
  corSecundaria = '#FACC15',
  escudoUrl,
  size = 'md',
}: {
  nomeTime: string;
  sigla: string;
  corPrimaria?: string;
  corSecundaria?: string;
  escudoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgErro, setImgErro] = useState(false);

  useEffect(() => {
    setImgErro(false);
  }, [escudoUrl]);

  const dims =
    size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-8 w-8' : 'h-12 w-12';

  if (escudoUrl && !imgErro) {
    return (
      <span
        title={nomeTime}
        className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-slate-900/80 p-1 ring-1 ring-white/15 overflow-hidden shadow-md ${dims}`}
      >
        <img
          src={escudoUrl}
          alt={nomeTime}
          onError={() => setImgErro(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      title={nomeTime}
      className={`inline-flex shrink-0 items-center justify-center select-none ${dims}`}
    >
      <svg viewBox="0 0 48 48" className="h-full w-full drop-shadow-md" aria-hidden="true">
        <path
          d="M24 3 L42 10 V24 C42 34.5 34.5 41.5 24 45 C13.5 41.5 6 34.5 6 24 V10 Z"
          fill={corPrimaria}
          stroke={corSecundaria}
          strokeWidth="2.8"
        />
        <path d="M11 16 H37" stroke={corSecundaria} strokeWidth="2" opacity="0.85" />
        <text
          x="24"
          y="32"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="13.5"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
        >
          {(sigla || 'RFC').toUpperCase().slice(0, 3)}
        </text>
      </svg>
    </span>
  );
}

/**
 * Ícone com foto do usuário no cabeçalho + menu dropdown rápido (Conta, Time e Logout).
 */
export function UserMenuButton({
  usuario,
  onAbrirConfiguracoes,
  onLogout,
}: {
  usuario: UsuarioAutenticado;
  onAbrirConfiguracoes: (abaInicial: AbaPerfilModal) => void;
  onLogout: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ehAdmin = usuarioEhAdmin(usuario);

  useEffect(() => {
    if (!aberto) return;
    const handleClickFora = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setAberto(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setAberto(false);
    };
    document.addEventListener('mousedown', handleClickFora);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickFora);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [aberto]);

  const primeiroNome = usuario.nome.trim().split(/\s+/)[0] || usuario.nome;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-haspopup="menu"
        title={`Conta de ${usuario.nome}`}
        className="inline-flex items-center gap-1.5 rounded-full bg-white/5 pl-1 pr-2 py-1 ring-1 ring-white/15 hover:bg-white/10 hover:ring-emerald-400/40 transition-colors"
      >
        <UserPhotoAvatar usuario={usuario} size="sm" />
        <span className="hidden xl:inline max-w-[100px] truncate text-xs font-bold text-slate-100">
          {primeiroNome}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${aberto ? 'rotate-180' : ''}`}
        />
      </button>

      {aberto && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-2xl border border-emerald-500/25 bg-[#0B171D]/98 p-2 shadow-2xl backdrop-blur-md z-50"
        >
          {/* Resumo do usuário */}
          <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] p-2.5">
            <UserPhotoAvatar usuario={usuario} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-black text-white">{usuario.nome}</span>
                {ehAdmin && (
                  <span
                    title="Administrador"
                    className="inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-300"
                  >
                    <Crown className="h-2.5 w-2.5" />
                    Admin
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300/90">
                <TeamCrestSvg
                  modelo={usuario.escudoModelo ?? 1}
                  sigla={usuario.siglaTime ?? 'RFC'}
                  corPrimaria={usuario.uniformeCorPrimaria ?? usuario.escudoCorPrimaria ?? '#16803C'}
                  corSecundaria={usuario.uniformeCorSecundaria ?? usuario.escudoCorSecundaria ?? '#EAB308'}
                  className="h-4 w-4 shrink-0"
                />
                <span className="truncate">
                  {usuario.nomeTime || `Time de ${primeiroNome}`}
                </span>
              </div>
              <div className="truncate text-[10px] text-slate-400">{usuario.email}</div>
            </div>
          </div>

          <div className="my-2 border-t border-white/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onAbrirConfiguracoes('conta');
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
          >
            <UserCog className="h-4 w-4 text-emerald-300" />
            Configurações da conta
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onAbrirConfiguracoes('time');
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
          >
            <Shield className="h-4 w-4 text-amber-300" />
            Informações do time
          </button>

          <div className="my-2 border-t border-white/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onLogout();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sair da conta
          </button>
        </div>
      )}
    </div>
  );
}

interface UserProfileModalProps {
  usuario: UsuarioAutenticado;
  clubes: Clube[];
  abaInicial: AbaPerfilModal;
  onClose: () => void;
  onAbrirEditorTime?: () => void;
  onUsuarioAtualizado: (usuario: UsuarioAutenticado) => void;
  onLogout: () => void;
}

export function UserProfileModal({
  usuario,
  clubes,
  abaInicial,
  onClose,
  onAbrirEditorTime,
  onUsuarioAtualizado,
  onLogout,
}: UserProfileModalProps) {
  const [aba, setAba] = useState<AbaPerfilModal>(abaInicial);

  // Campos da Conta
  const [nome, setNome] = useState(usuario.nome);
  const [email, setEmail] = useState(usuario.email);
  const [dataNascimento, setDataNascimento] = useState(usuario.dataNascimento ?? '');
  const [clubeCoracao, setClubeCoracao] = useState(usuario.clubeCoracao ?? '');
  const [whatsapp, setWhatsapp] = useState(usuario.whatsapp ?? '');
  const [fotoUrl, setFotoUrl] = useState<string | null>(usuario.fotoUrl ?? null);
  const [fotoUrlTexto, setFotoUrlTexto] = useState(
    usuario.fotoUrl && !usuario.fotoUrl.startsWith('data:') ? usuario.fotoUrl : ''
  );

  // Troca de senha opcional
  const [mostrarTrocaSenha, setMostrarTrocaSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacaoNovaSenha, setConfirmacaoNovaSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);

  // Campos do Time
  const [nomeTime, setNomeTime] = useState(usuario.nomeTime ?? '');
  const [siglaTime, setSiglaTime] = useState(usuario.siglaTime ?? 'RFC');
  const [escudoCorPrimaria, setEscudoCorPrimaria] = useState(usuario.escudoCorPrimaria ?? '#16A34A');
  const [escudoCorSecundaria, setEscudoCorSecundaria] = useState(
    usuario.escudoCorSecundaria ?? '#FACC15'
  );
  const [escudoUrl, setEscudoUrl] = useState<string | null>(usuario.escudoUrl ?? null);

  // Feedback
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const fotoInputRef = useRef<HTMLInputElement | null>(null);
  const escudoInputRef = useRef<HTMLInputElement | null>(null);

  const clubesCoracaoOpcoes = useMemo(() => listarClubesCoracao(clubes), [clubes]);

  const validacaoNovaSenha = useMemo(() => validarRegraSenha(novaSenha), [novaSenha]);

  const handleUploadFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await redimensionarImagemArquivo(file, 256);
      setFotoUrl(dataUrl);
      setFotoUrlTexto('');
      setErro(null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao processar a foto.');
    }
  };

  const handleUploadEscudo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await redimensionarImagemArquivo(file, 256);
      setEscudoUrl(dataUrl);
      setErro(null);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao processar o escudo.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setSucesso(null);
    setSalvando(true);

    const res = await atualizarPerfilUsuario({
      usuarioId: usuario.usuarioId,
      nome,
      email,
      dataNascimento,
      clubeCoracao,
      whatsapp,
      fotoUrl: fotoUrlTexto.trim() || fotoUrl,
      nomeTime,
      siglaTime,
      escudoCorPrimaria,
      escudoCorSecundaria,
      escudoUrl,
      senhaAtual: mostrarTrocaSenha ? senhaAtual : undefined,
      novaSenha: mostrarTrocaSenha ? novaSenha : undefined,
      confirmacaoNovaSenha: mostrarTrocaSenha ? confirmacaoNovaSenha : undefined,
    });

    setSalvando(false);
    if (!res.ok) {
      setErro(res.erro);
      return;
    }

    onUsuarioAtualizado(res.usuario);
    setSenhaAtual('');
    setNovaSenha('');
    setConfirmacaoNovaSenha('');
    setMostrarTrocaSenha(false);
    setSucesso('Alterações salvas com sucesso!');
  };

  const usuarioPreview: UsuarioAutenticado = {
    ...usuario,
    nome: nome || usuario.nome,
    fotoUrl: fotoUrlTexto.trim() || fotoUrl,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-2xl rounded-3xl border border-emerald-500/25 bg-[#0C181F] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do modal */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#081318] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <UserPhotoAvatar usuario={usuarioPreview} size="md" />
            <div className="min-w-0">
              <h2 className="truncate text-base sm:text-lg font-black text-white">
                Configurações da Conta e do Time
              </h2>
              <p className="truncate text-xs text-slate-400">
                {usuario.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Abas Conta / Time */}
        <div className="flex items-center gap-2 border-b border-white/10 bg-[#09151B] px-5 py-2.5">
          <button
            type="button"
            onClick={() => {
              setAba('conta');
              setErro(null);
              setSucesso(null);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-colors ${
              aba === 'conta'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <UserCog className="h-4 w-4" />
            Minha Conta
          </button>

          <button
            type="button"
            onClick={() => {
              if (onAbrirEditorTime) {
                onAbrirEditorTime();
                return;
              }
              setAba('time');
              setErro(null);
              setSucesso(null);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-colors ${
              aba === 'time'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Shield className="h-4 w-4" />
            Informações do Time
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="max-h-[65dvh] overflow-y-auto px-5 py-5 space-y-5">
            {erro && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{erro}</span>
              </div>
            )}

            {sucesso && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                <span>{sucesso}</span>
              </div>
            )}

            {aba === 'conta' ? (
              <div className="space-y-5">
                {/* Foto de perfil */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-center gap-4">
                    <UserPhotoAvatar usuario={usuarioPreview} size="lg" />
                    <div className="space-y-1.5">
                      <div className="text-sm font-extrabold text-white">Foto do usuário</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fotoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadFoto(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fotoInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-500/30 transition-colors"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Enviar foto
                        </button>
                        {(fotoUrl || fotoUrlTexto) && (
                          <button
                            type="button"
                            onClick={() => {
                              setFotoUrl(null);
                              setFotoUrlTexto('');
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="sm:flex-1">
                    <label htmlFor="cfg-foto-url" className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Ou cole a URL de uma imagem
                    </label>
                    <input
                      id="cfg-foto-url"
                      type="url"
                      value={fotoUrlTexto}
                      onChange={(e) => setFotoUrlTexto(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Dados pessoais */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label htmlFor="cfg-nome" className="block text-xs font-semibold text-slate-200">
                      Nome completo
                    </label>
                    <input
                      id="cfg-nome"
                      type="text"
                      required
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="cfg-nasc" className="block text-xs font-semibold text-slate-200">
                      Data de nascimento
                    </label>
                    <input
                      id="cfg-nasc"
                      type="text"
                      inputMode="numeric"
                      value={dataNascimento}
                      onChange={(e) => setDataNascimento(formatarDataNascimento(e.target.value))}
                      placeholder="DD/MM/AAAA"
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="cfg-clube" className="block text-xs font-semibold text-slate-200">
                      Clube do coração
                    </label>
                    <select
                      id="cfg-clube"
                      value={clubeCoracao}
                      onChange={(e) => setClubeCoracao(e.target.value)}
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    >
                      <option value="">Selecione seu clube</option>
                      {clubesCoracaoOpcoes.map((nomeClube) => (
                        <option key={nomeClube} value={nomeClube}>
                          {nomeClube}
                        </option>
                      ))}
                      <option value="Outro clube">Outro clube</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="cfg-whats" className="block text-xs font-semibold text-slate-200">
                      WhatsApp
                    </label>
                    <input
                      id="cfg-whats"
                      type="tel"
                      inputMode="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(formatarWhatsApp(e.target.value))}
                      placeholder="(00) 00000-0000"
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="cfg-email" className="block text-xs font-semibold text-slate-200">
                      E-mail
                    </label>
                    <input
                      id="cfg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Alteração opcional de senha */}
                <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5 space-y-3">
                  <button
                    type="button"
                    onClick={() => setMostrarTrocaSenha((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-bold text-slate-200 hover:text-emerald-300 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-emerald-300" />
                      Alterar senha de acesso
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${mostrarTrocaSenha ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {mostrarTrocaSenha && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type={verSenha ? 'text' : 'password'}
                          value={senhaAtual}
                          onChange={(e) => setSenhaAtual(e.target.value)}
                          placeholder="Senha atual"
                          className="rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                        <input
                          type={verSenha ? 'text' : 'password'}
                          value={novaSenha}
                          onChange={(e) => setNovaSenha(e.target.value)}
                          placeholder="Nova senha"
                          className="rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                        <div className="relative">
                          <input
                            type={verSenha ? 'text' : 'password'}
                            value={confirmacaoNovaSenha}
                            onChange={(e) => setConfirmacaoNovaSenha(e.target.value)}
                            placeholder="Confirmar nova senha"
                            className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2 pl-3 pr-9 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setVerSenha((v) => !v)}
                            aria-label={verSenha ? 'Ocultar senhas' : 'Mostrar senhas'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                          >
                            {verSenha ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                      <p
                        className={`text-[11px] ${
                          novaSenha.length === 0
                            ? 'text-slate-400'
                            : validacaoNovaSenha.valida
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                        }`}
                      >
                        Regra da senha: no mínimo 6 dígitos, com uma letra maiúscula, uma minúscula,
                        um número e um caractere especial.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Preview ao vivo do time */}
                <div className="flex items-center gap-4 rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-950/60 via-[#0D1F25] to-[#0D1A21] p-4">
                  <UserTeamCrest
                    nomeTime={nomeTime || 'Meu Time'}
                    sigla={siglaTime || 'RFC'}
                    corPrimaria={escudoCorPrimaria}
                    corSecundaria={escudoCorSecundaria}
                    escudoUrl={escudoUrl}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/80">
                      Prévia do seu time
                    </div>
                    <div className="truncate text-lg sm:text-xl font-black text-white">
                      {nomeTime.trim() || 'Nome do seu time'}
                    </div>
                    <div className="text-xs text-slate-400">
                      Sigla:{' '}
                      <strong className="text-amber-300">
                        {(siglaTime || 'RFC').toUpperCase()}
                      </strong>{' '}
                      • Técnico: <span className="text-slate-200">{nome}</span>
                    </div>
                  </div>
                </div>

                {/* Nome e sigla do time */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="cfg-nome-time" className="block text-xs font-semibold text-slate-200">
                      Nome do time
                    </label>
                    <input
                      id="cfg-nome-time"
                      type="text"
                      maxLength={80}
                      value={nomeTime}
                      onChange={(e) => setNomeTime(e.target.value)}
                      placeholder="Ex.: Resenha da Vila FC"
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="cfg-sigla-time" className="block text-xs font-semibold text-slate-200">
                      Sigla (3 letras)
                    </label>
                    <input
                      id="cfg-sigla-time"
                      type="text"
                      maxLength={3}
                      value={siglaTime}
                      onChange={(e) =>
                        setSiglaTime(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3))
                      }
                      placeholder="RFC"
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm font-black uppercase tracking-widest text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Cores do escudo */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-200">Cores do escudo</div>
                  <div className="flex flex-wrap gap-2">
                    {PALETA_ESCUDO.map((p) => {
                      const selecionada =
                        escudoCorPrimaria.toLowerCase() === p.primaria.toLowerCase() &&
                        escudoCorSecundaria.toLowerCase() === p.secundaria.toLowerCase();
                      return (
                        <button
                          key={p.nome}
                          type="button"
                          onClick={() => {
                            setEscudoCorPrimaria(p.primaria);
                            setEscudoCorSecundaria(p.secundaria);
                            setEscudoUrl(null);
                          }}
                          className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                            selecionada
                              ? 'border-emerald-400 bg-emerald-500/15 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full ring-2"
                            style={{
                              backgroundColor: p.primaria,
                              borderColor: p.secundaria,
                            }}
                          />
                          {p.nome}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#16232D] px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer">
                      <span>Cor principal</span>
                      <input
                        type="color"
                        value={escudoCorPrimaria}
                        onChange={(e) => setEscudoCorPrimaria(e.target.value)}
                        className="h-6 w-9 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#16232D] px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer">
                      <span>Cor da borda</span>
                      <input
                        type="color"
                        value={escudoCorSecundaria}
                        onChange={(e) => setEscudoCorSecundaria(e.target.value)}
                        className="h-6 w-9 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </label>
                  </div>
                </div>

                {/* Upload opcional de escudo personalizado */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                  <div className="text-xs text-slate-300">
                    <div className="font-bold text-white">Escudo personalizado (opcional)</div>
                    <div className="text-[11px] text-slate-400">
                      Envie uma imagem própria ou use o escudo colorido acima.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={escudoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadEscudo(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => escudoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15 transition-colors"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Enviar escudo
                    </button>
                    {escudoUrl && (
                      <button
                        type="button"
                        onClick={() => setEscudoUrl(null)}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-2.5 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Usar padrão
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Rodapé do modal */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#081318] px-5 py-3.5">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sair da conta
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#16F27E] hover:bg-[#2BF88B] disabled:opacity-60 px-4 py-2 text-xs font-black text-slate-950 shadow-md transition-colors"
              >
                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Salvar alterações
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
