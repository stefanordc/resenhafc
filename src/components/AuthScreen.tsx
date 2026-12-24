import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  CircleDollarSign,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  Plus,
  Trophy,
  X,
} from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { Clube } from '../engine';
import {
  autenticarComGoogle,
  cadastrarUsuario,
  concluirCadastroGoogle,
  definirSenhaPrimeiroAcesso,
  fazerLogin,
  formatarDataNascimento,
  formatarWhatsApp,
  listarClubesCoracao,
  solicitarContaGoogleOAuth,
  solicitarRecuperacaoSenha,
  validarRegraSenha,
  verificarPrimeiroAcesso,
  type PerfilGooglePendente,
  type UsuarioAutenticado,
} from '../state/authStore';
import { BrandShield } from './BrandMark';
import {
  construirCaminhoAuth,
  navegarParaCaminho,
  obterPathnameAtual,
  parsearRota,
} from '../state/router';

type ModoAuth = 'login' | 'cadastro' | 'primeiro_acesso' | 'google_complementar';
type ModalInfoTipo = null | 'como_jogar' | 'regras' | 'ligas' | 'ajuda' | 'esqueci_senha';

interface AuthScreenProps {
  clubes: Clube[];
  onAutenticado: (usuario: UsuarioAutenticado, manterConectado: boolean) => void;
}

function SoccerBallIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
      <polygon
        points="12,7.2 16,10.1 14.5,14.8 9.5,14.8 8,10.1"
        fill="currentColor"
      />
      <path
        d="M12 2.5V7.2M21.2 9.2L16 10.1M17.8 19.6L14.5 14.8M6.2 19.6L9.5 14.8M2.8 9.2L8 10.1"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function GoogleLogoIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function WhistleIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 11h11l4-2v4a6 6 0 1 1-11.5-2.3L4 11z"
      />
      <circle cx="11" cy="14" r="1.5" fill="currentColor" />
      <path strokeLinecap="round" d="M13 5l1.5 2M17 4l.5 2.5M9.5 6.5L11 8" />
    </svg>
  );
}

function MiniPitchPreview() {
  const linhas = [3, 3, 4, 1];
  return (
    <div
      className="relative w-[248px] sm:w-[272px] shrink-0 rounded-xl border-2 border-[#19F27E]/85 bg-gradient-to-b from-emerald-950/75 via-emerald-900/55 to-emerald-950/80 p-3 shadow-[0_0_32px_rgba(25,242,126,0.28)] backdrop-blur-xs select-none"
      style={{ transform: 'perspective(820px) rotateY(4deg) rotateZ(-1.2deg)' }}
      aria-hidden="true"
    >
      {/* Marcações do gramado */}
      <svg
        viewBox="0 0 240 280"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-30"
        preserveAspectRatio="none"
      >
        <rect x="10" y="10" width="220" height="260" rx="6" fill="none" stroke="#86efac" strokeWidth="1.3" />
        <line x1="10" y1="140" x2="230" y2="140" stroke="#86efac" strokeWidth="1.2" />
        <circle cx="120" cy="140" r="28" fill="none" stroke="#86efac" strokeWidth="1.2" />
        <rect x="65" y="10" width="110" height="36" fill="none" stroke="#86efac" strokeWidth="1.2" />
        <rect x="65" y="234" width="110" height="36" fill="none" stroke="#86efac" strokeWidth="1.2" />
      </svg>

      {/* 11 vagas 4-3-3 */}
      <div className="relative z-10 flex flex-col justify-between gap-2.5 py-1">
        {linhas.map((qtd, rowIdx) => (
          <div key={rowIdx} className="flex items-center justify-center gap-2">
            {Array.from({ length: qtd }).map((_, colIdx) => (
              <div
                key={colIdx}
                className="flex h-[46px] w-[52px] flex-col items-center justify-center gap-0.5 rounded-lg border border-emerald-400/30 bg-[#081A13]/85 shadow-inner"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/10 text-emerald-200">
                  <Plus className="h-2.5 w-2.5" />
                </span>
                <span className="text-[9px] font-semibold tracking-tight text-slate-200/90">
                  Escalar
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuthScreen({ clubes, onAutenticado }: AuthScreenProps) {
  const [modo, setModo] = useState<ModoAuth>(
    () => parsearRota(obterPathnameAtual()).modoAuth ?? 'login'
  );
  const [modalInfo, setModalInfo] = useState<ModalInfoTipo>(null);

  useEffect(() => {
    const caminho = construirCaminhoAuth(modo);
    const atual = obterPathnameAtual();
    const replace =
      atual === '/' ||
      atual === '/inicio' ||
      (!atual.startsWith('/login') &&
        !atual.startsWith('/cadastro') &&
        !atual.startsWith('/primeiro-acesso') &&
        !atual.startsWith('/completar-cadastro'));
    navegarParaCaminho(caminho, replace);
  }, [modo]);

  useEffect(() => {
    const onPopState = () => {
      const rota = parsearRota(obterPathnameAtual());
      if (rota.modoAuth) {
        setModo(rota.modoAuth);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Estado do Login
  const [identificador, setIdentificador] = useState('');
  const [senhaLogin, setSenhaLogin] = useState('');
  const [mostrarSenhaLogin, setMostrarSenhaLogin] = useState(false);
  const [manterConectado, setManterConectado] = useState(true);
  const [primeiroAcessoDetectado, setPrimeiroAcessoDetectado] = useState<{
    email: string;
    nome: string;
  } | null>(null);

  // Estado do Primeiro Acesso (definir senha inicial)
  const [nomePrimeiroAcesso, setNomePrimeiroAcesso] = useState('');
  const [novaSenhaPA, setNovaSenhaPA] = useState('');
  const [confSenhaPA, setConfSenhaPA] = useState('');
  const [mostrarNovaPA, setMostrarNovaPA] = useState(false);
  const [mostrarConfPA, setMostrarConfPA] = useState(false);

  // Estado do fluxo Google (login + complemento de cadastro)
  const [perfilGoogle, setPerfilGoogle] = useState<PerfilGooglePendente | null>(null);
  const [googleNome, setGoogleNome] = useState('');
  const [googleDataNasc, setGoogleDataNasc] = useState('');
  const [googleClube, setGoogleClube] = useState('');
  const [googleWhatsApp, setGoogleWhatsApp] = useState('');
  const [carregandoGoogle, setCarregandoGoogle] = useState(false);

  // Estado do Cadastro
  const [nome, setNome] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [clubeCoracao, setClubeCoracao] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [emailCadastro, setEmailCadastro] = useState('');
  const [senhaCadastro, setSenhaCadastro] = useState('');
  const [confirmacaoSenha, setConfirmacaoSenha] = useState('');
  const [mostrarSenhaCad, setMostrarSenhaCad] = useState(false);
  const [mostrarConfCad, setMostrarConfCad] = useState(false);

  // Recuperação de senha
  const [emailRecuperacao, setEmailRecuperacao] = useState('');
  const [msgRecuperacao, setMsgRecuperacao] = useState<string | null>(null);
  const [enviandoRec, setEnviandoRec] = useState(false);

  // Feedback do formulário
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const clubesCoracaoOpcoes = useMemo(() => listarClubesCoracao(clubes), [clubes]);

  const validacaoSenha = useMemo(() => validarRegraSenha(senhaCadastro), [senhaCadastro]);
  const validacaoSenhaPA = useMemo(() => validarRegraSenha(novaSenhaPA), [novaSenhaPA]);

  const trocarModo = (novoModo: ModoAuth) => {
    setModo(novoModo);
    setErro(null);
    setAviso(null);
  };

  const checarPrimeiroAcessoNoBlur = async () => {
    const val = identificador.trim();
    if (!val || val.length < 3) {
      setPrimeiroAcessoDetectado(null);
      return;
    }
    const res = await verificarPrimeiroAcesso(val);
    if (res.primeiroAcesso && res.email) {
      setPrimeiroAcessoDetectado({ email: res.email, nome: res.nome ?? '' });
    } else {
      setPrimeiroAcessoDetectado(null);
    }
  };

  const abrirFluxoPrimeiroAcesso = (emailAlvo: string, nomeAlvo: string) => {
    setIdentificador(emailAlvo);
    setNomePrimeiroAcesso(nomeAlvo);
    setNovaSenhaPA('');
    setConfSenhaPA('');
    setErro(null);
    setAviso(null);
    setModo('primeiro_acesso');
  };

  const handleSubmitLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setEnviando(true);
    const res = await fazerLogin({
      identificador,
      senha: senhaLogin,
      manterConectado,
    });
    setEnviando(false);
    if (!res.ok) {
      if (res.primeiroAcesso) {
        abrirFluxoPrimeiroAcesso(res.email, res.nome);
        return;
      }
      setErro(res.erro);
      return;
    }
    onAutenticado(res.usuario, manterConectado);
  };

  const handleSubmitPrimeiroAcesso = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setEnviando(true);
    const res = await definirSenhaPrimeiroAcesso(
      identificador,
      novaSenhaPA,
      confSenhaPA,
      nomePrimeiroAcesso
    );
    setEnviando(false);
    if (!res.ok) {
      setErro(res.erro);
      return;
    }
    onAutenticado(res.usuario, manterConectado);
  };

  const processarPerfilGoogle = async (perfil: PerfilGooglePendente) => {
    setErro(null);
    setAviso(null);
    setCarregandoGoogle(true);
    const res = await autenticarComGoogle(perfil);
    setCarregandoGoogle(false);

    if (!res.ok) {
      setErro(res.erro);
      return;
    }

    if (!res.precisaCompletar) {
      onAutenticado(res.usuario, manterConectado);
      return;
    }

    // Novo usuário (ou cadastro incompleto) via Google -> pede somente dados complementares
    const p = res.perfilGoogle;
    setPerfilGoogle(p);
    setGoogleNome(p.nome || '');
    setGoogleDataNasc(p.dataNascimento || '');
    setGoogleClube(p.clubeCoracao || '');
    setGoogleWhatsApp(p.whatsapp || '');
    setModo('google_complementar');
  };

  const handleClicarGoogle = async () => {
    setErro(null);
    setAviso(null);
    setCarregandoGoogle(true);
    const oauthRes = await solicitarContaGoogleOAuth();
    setCarregandoGoogle(false);
    if (!oauthRes.ok) {
      setErro(oauthRes.erro);
      return;
    }
    await processarPerfilGoogle(oauthRes.perfil);
  };

  const handleSubmitComplementoGoogle = async (e: FormEvent) => {
    e.preventDefault();
    if (!perfilGoogle) return;
    setErro(null);
    setAviso(null);
    setEnviando(true);
    const res = await concluirCadastroGoogle({
      email: perfilGoogle.email,
      nome: googleNome,
      dataNascimento: googleDataNasc,
      clubeCoracao: googleClube,
      whatsapp: googleWhatsApp,
      fotoUrl: perfilGoogle.fotoUrl ?? null,
      googleSub: perfilGoogle.googleSub ?? null,
    });
    setEnviando(false);
    if (!res.ok) {
      setErro(res.erro);
      return;
    }
    onAutenticado(res.usuario, true);
  };

  const handleSubmitCadastro = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setEnviando(true);
    const res = await cadastrarUsuario({
      nome,
      dataNascimento,
      clubeCoracao,
      whatsapp,
      email: emailCadastro,
      senha: senhaCadastro,
      confirmacaoSenha,
    });
    setEnviando(false);
    if (!res.ok) {
      setErro(res.erro);
      return;
    }
    onAutenticado(res.usuario, true);
  };

  const handleSubmitRecuperacao = async (e: FormEvent) => {
    e.preventDefault();
    setEnviandoRec(true);
    const res = await solicitarRecuperacaoSenha(emailRecuperacao);
    setEnviandoRec(false);
    setMsgRecuperacao(res.mensagem);
  };

  const featurePills = [
    {
      icon: CircleDollarSign,
      iconColor: 'text-amber-300',
      titulo: `Comece com ${APP_CONFIG.currency.symbol} ${APP_CONFIG.season.initialBudget} conto`,
      subtitulo: null,
    },
    {
      icon: Trophy,
      iconColor: 'text-amber-300',
      titulo: 'Ligas, mata-mata e muito mais',
      subtitulo: null,
    },
    {
      icon: CalendarCheck2,
      iconColor: 'text-emerald-300',
      titulo: 'Escale e pontue',
      subtitulo: null,
    },
    {
      icon: BarChart3,
      iconColor: 'text-emerald-300',
      titulo: 'Estatísticas detalhadas',
      subtitulo: null,
    },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[#06130E] text-slate-100">
      {/* Barra superior */}
      <header className="sticky top-0 z-30 border-b border-emerald-500/15 bg-[#06120D]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-2.5">
          <button
            type="button"
            onClick={() => trocarModo('login')}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <BrandShield size="md" />
            <div className="leading-tight min-w-0">
              <div className="truncate text-base sm:text-lg font-black tracking-tight text-white">
                {APP_CONFIG.name}
              </div>
              <div className="hidden sm:block truncate text-[11px] font-medium text-slate-400">
                {APP_CONFIG.tagline}
              </div>
            </div>
          </button>

          <nav
            aria-label="Links informativos"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-300"
          >
            <button
              type="button"
              onClick={() => setModalInfo('como_jogar')}
              className="hover:text-emerald-300 transition-colors"
            >
              Como Jogar
            </button>
            <button
              type="button"
              onClick={() => setModalInfo('regras')}
              className="hover:text-emerald-300 transition-colors"
            >
              Regras do Jogo
            </button>
            <button
              type="button"
              onClick={() => setModalInfo('ligas')}
              className="hover:text-emerald-300 transition-colors"
            >
              Ligas
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => trocarModo(modo === 'login' ? 'cadastro' : 'login')}
              className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-bold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              {modo === 'login' ? 'Criar Conta' : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={() => setModalInfo('ajuda')}
              aria-label="Ajuda"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <HelpCircle className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Split-screen principal */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Lado esquerdo: Hero com estádio, headline, campinho neon e pills */}
        <section className="relative lg:col-span-7 flex flex-col justify-center overflow-hidden px-5 sm:px-10 lg:px-12 py-10 lg:py-12">
          {/* Imagem de fundo do estádio */}
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url('/auth-stadium.jpg')" }}
          />
          {/* Vinheta esmeralda escura para leitura perfeita */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(4,16,11,0.84) 0%, rgba(5,19,13,0.48) 46%, rgba(4,14,10,0.92) 100%)',
            }}
          />
          <div
            className="pointer-events-none absolute inset-y-0 right-0 w-24 hidden lg:block"
            style={{
              background: 'linear-gradient(90deg, rgba(6,21,16,0) 0%, rgba(6,21,16,0.96) 100%)',
            }}
          />

          <div className="relative z-10 mx-auto w-full max-w-[640px] space-y-7 sm:space-y-9">
            {/* Headline principal */}
            <div className="text-center space-y-3">
              <h1 className="font-black uppercase tracking-tight leading-[1.03] text-3xl sm:text-5xl xl:text-[56px] drop-shadow-[0_6px_22px_rgba(0,0,0,0.75)]">
                <span className="block text-white">A ALMA DO FANTASY RAIZ</span>
                <span className="block text-[#17F27D] drop-shadow-[0_0_24px_rgba(23,242,125,0.45)]">
                  ESTÁ DE VOLTA!
                </span>
              </h1>
              <p className="mx-auto max-w-lg text-sm sm:text-base font-medium text-slate-200/90 drop-shadow">
                Monte o seu time, desafie seus amigos e domine o Brasileirão{' '}
                {APP_CONFIG.season.year}.
              </p>
            </div>

            {/* Campinho neon + cards de destaque */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-6">
              <MiniPitchPreview />

              <div className="flex w-full max-w-[260px] flex-col gap-2.5">
                {featurePills.map((item) => {
                  const Icone = item.icon;
                  return (
                    <div
                      key={item.titulo}
                      className="flex items-center gap-3 rounded-xl border border-white/12 bg-[#0A1818]/82 px-3.5 py-2.5 backdrop-blur-md shadow-lg"
                    >
                      <Icone className={`h-4.5 w-4.5 shrink-0 ${item.iconColor}`} />
                      <span className="text-xs sm:text-[13px] font-bold text-slate-100 leading-snug">
                        {item.titulo}
                      </span>
                    </div>
                  );
                })}

                <div className="flex items-center gap-3 rounded-xl border border-white/12 bg-[#0A1818]/82 px-3.5 py-2.5 backdrop-blur-md shadow-lg">
                  <WhistleIcon className="h-4.5 w-4.5 shrink-0 text-amber-300" />
                  <div className="leading-tight">
                    <div className="text-xs sm:text-[13px] font-bold text-slate-100">
                      Cartola foi?
                    </div>
                    <div className="text-[11px] text-slate-400">A resenha continua</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Lado direito: Card de Login ou Cadastro */}
        <section className="relative lg:col-span-5 flex flex-col items-center justify-between bg-[#061510] px-4 sm:px-8 py-8 lg:py-10">
          {/* Brilho ambiente verde atrás do card */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 44%, rgba(22, 242, 126, 0.12) 0%, rgba(6, 21, 16, 0) 62%)',
            }}
          />

          <div className="relative z-10 my-auto w-full max-w-[440px]">
            <motion.div
              key={modo}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="rounded-2xl border border-emerald-400/20 bg-[#0D1A21]/95 p-6 sm:p-7 shadow-[0_0_55px_rgba(22,242,126,0.10)] backdrop-blur-md"
            >
              {/* Cabeçalho do card com a nova logo */}
              <div className="flex items-center justify-center gap-3">
                <BrandShield size="lg" />
                <div className="leading-tight">
                  <div className="text-xl sm:text-2xl font-black tracking-tight text-white">
                    {APP_CONFIG.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {modo === 'login'
                      ? 'Entre no maior fantasy de várzea do Brasil'
                      : modo === 'primeiro_acesso'
                        ? 'Defina sua senha para ativar sua conta'
                        : modo === 'google_complementar'
                          ? 'Complete seu cadastro com o Google'
                          : 'Crie sua conta para gerenciar seu time'}
                  </div>
                </div>
              </div>

              <div className="my-5 border-t border-white/10" />

              {erro && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>{erro}</span>
                </div>
              )}

              {aviso && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/45 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                  <span>{aviso}</span>
                </div>
              )}

              {modo === 'login' ? (
                <form onSubmit={(e) => void handleSubmitLogin(e)} className="space-y-4">
                  <div className="text-center space-y-1">
                    <h2 className="text-lg sm:text-xl font-black text-white">Acesse sua conta</h2>
                    <p className="text-xs text-slate-400">
                      Insira suas credenciais para gerenciar seu time
                    </p>
                  </div>

                  {/* E-mail ou Usuário */}
                  <div className="space-y-1.5">
                    <label htmlFor="login-identificador" className="block text-xs font-semibold text-slate-200">
                      E-mail ou Usuário
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-identificador"
                        type="text"
                        autoComplete="username"
                        required
                        value={identificador}
                        onChange={(e) => {
                          setIdentificador(e.target.value);
                          if (primeiroAcessoDetectado) setPrimeiroAcessoDetectado(null);
                        }}
                        onBlur={() => void checarPrimeiroAcessoNoBlur()}
                        placeholder="seu@email.com ou usuário"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                      />
                    </div>
                    {primeiroAcessoDetectado && (
                      <button
                        type="button"
                        onClick={() =>
                          abrirFluxoPrimeiroAcesso(
                            primeiroAcessoDetectado.email,
                            primeiroAcessoDetectado.nome
                          )
                        }
                        className="mt-1.5 w-full rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-3 py-2 text-left text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 transition-colors"
                      >
                        Primeiro acesso detectado para{' '}
                        <strong className="text-white">{primeiroAcessoDetectado.email}</strong>.
                        Clique aqui (ou em Entrar) para definir sua senha.
                      </button>
                    )}
                  </div>

                  {/* Senha */}
                  <div className="space-y-1.5">
                    <label htmlFor="login-senha" className="block text-xs font-semibold text-slate-200">
                      Senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-senha"
                        type={mostrarSenhaLogin ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={senhaLogin}
                        onChange={(e) => setSenhaLogin(e.target.value)}
                        placeholder={
                          primeiroAcessoDetectado
                            ? 'Você definirá sua senha na próxima etapa'
                            : '••••••••'
                        }
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                      />
                      <button
                        type="button"
                        onClick={() => setMostrarSenhaLogin((v) => !v)}
                        aria-label={mostrarSenhaLogin ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        {mostrarSenhaLogin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Manter conectado + Esqueceu a senha */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={manterConectado}
                        onChange={(e) => setManterConectado(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-600 bg-[#16232D] accent-[#16F27E]"
                      />
                      Manter conectado
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailRecuperacao(identificador.includes('@') ? identificador : '');
                        setMsgRecuperacao(null);
                        setModalInfo('esqueci_senha');
                      }}
                      className="font-semibold text-[#16F27E] hover:text-emerald-300 transition-colors"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>

                  {/* Botão Entrar */}
                  <button
                    type="submit"
                    disabled={enviando}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16F27E] hover:bg-[#2BF88B] disabled:opacity-60 py-3 text-xs sm:text-sm font-black uppercase tracking-wide text-slate-950 shadow-[0_6px_24px_rgba(22,242,126,0.32)] transition-all"
                  >
                    {enviando ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <span>ENTRAR NA RESENHA</span>
                        <SoccerBallIcon className="h-4.5 w-4.5" />
                      </>
                    )}
                  </button>

                  {/* Divisor Google */}
                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-white/10" />
                    <span className="px-3 text-[11px] font-medium text-slate-400">
                      ou conecte com
                    </span>
                    <div className="flex-1 border-t border-white/10" />
                  </div>

                  <button
                    type="button"
                    disabled={carregandoGoogle}
                    onClick={() => void handleClicarGoogle()}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.03] hover:bg-white/[0.07] disabled:opacity-60 py-2.5 text-sm font-bold text-slate-100 transition-colors"
                  >
                    {carregandoGoogle ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <GoogleLogoIcon className="h-4.5 w-4.5" />
                    )}
                    <span>Google</span>
                  </button>

                  <p className="pt-1 text-center text-xs text-slate-400">
                    Novo por aqui?{' '}
                    <button
                      type="button"
                      onClick={() => trocarModo('cadastro')}
                      className="font-bold text-[#16F27E] hover:text-emerald-300 transition-colors"
                    >
                      Cadastre-se grátis
                    </button>
                  </p>
                </form>
              ) : modo === 'primeiro_acesso' ? (
                <form onSubmit={(e) => void handleSubmitPrimeiroAcesso(e)} className="space-y-4">
                  <div className="text-center space-y-1">
                    <h2 className="text-lg sm:text-xl font-black text-white">Primeiro acesso</h2>
                    <p className="text-xs text-slate-400">
                      Sua conta <strong className="text-emerald-300">{identificador}</strong> já
                      está criada. Defina sua senha para entrar.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="pa-nome" className="block text-xs font-semibold text-slate-200">
                      Seu nome
                    </label>
                    <input
                      id="pa-nome"
                      type="text"
                      required
                      value={nomePrimeiroAcesso}
                      onChange={(e) => setNomePrimeiroAcesso(e.target.value)}
                      placeholder="Seu nome completo"
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="pa-senha" className="block text-xs font-semibold text-slate-200">
                      Nova senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="pa-senha"
                        type={mostrarNovaPA ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={novaSenhaPA}
                        onChange={(e) => setNovaSenhaPA(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                      />
                      <button
                        type="button"
                        onClick={() => setMostrarNovaPA((v) => !v)}
                        aria-label={mostrarNovaPA ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        {mostrarNovaPA ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="pa-conf" className="block text-xs font-semibold text-slate-200">
                      Confirmação de senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="pa-conf"
                        type={mostrarConfPA ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confSenhaPA}
                        onChange={(e) => setConfSenhaPA(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                      />
                      <button
                        type="button"
                        onClick={() => setMostrarConfPA((v) => !v)}
                        aria-label={mostrarConfPA ? 'Ocultar confirmação' : 'Mostrar confirmação'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        {mostrarConfPA ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <p
                    className={`text-[11px] leading-relaxed ${
                      novaSenhaPA.length === 0
                        ? 'text-slate-400'
                        : validacaoSenhaPA.valida
                          ? 'text-emerald-300'
                          : 'text-amber-300/90'
                    }`}
                  >
                    Regra da senha: no mínimo 6 dígitos, com uma letra maiúscula, uma minúscula, um
                    número e um caractere especial.
                  </p>

                  <button
                    type="submit"
                    disabled={enviando}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16F27E] hover:bg-[#2BF88B] disabled:opacity-60 py-3 text-xs sm:text-sm font-black uppercase tracking-wide text-slate-950 shadow-[0_6px_24px_rgba(22,242,126,0.32)] transition-all"
                  >
                    {enviando ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <span>DEFINIR SENHA E ENTRAR</span>
                    )}
                  </button>

                  <p className="pt-1 text-center text-xs text-slate-400">
                    <button
                      type="button"
                      onClick={() => trocarModo('login')}
                      className="font-bold text-slate-300 hover:text-white transition-colors"
                    >
                      ← Voltar para o login
                    </button>
                  </p>
                </form>
              ) : modo === 'google_complementar' && perfilGoogle ? (
                <form onSubmit={(e) => void handleSubmitComplementoGoogle(e)} className="space-y-3.5">
                  <div className="text-center space-y-1">
                    <h2 className="text-lg sm:text-xl font-black text-white">
                      Complete seu cadastro
                    </h2>
                    <p className="text-xs text-slate-400">
                      Conta Google conectada! Informe apenas os dados complementares para começar.
                    </p>
                  </div>

                  {/* Resumo da conta Google */}
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-950/35 px-3.5 py-2.5">
                    {perfilGoogle.fotoUrl ? (
                      <img
                        src={perfilGoogle.fotoUrl}
                        alt={perfilGoogle.nome}
                        className="h-10 w-10 rounded-full object-cover ring-2 ring-emerald-400/40 shrink-0"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20">
                        <GoogleLogoIcon className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-extrabold text-white">
                        {googleNome || perfilGoogle.nome}
                      </div>
                      <div className="truncate text-[11px] text-emerald-300/90">
                        {perfilGoogle.email}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="gc-nome" className="block text-xs font-semibold text-slate-200">
                      Nome
                    </label>
                    <input
                      id="gc-nome"
                      type="text"
                      required
                      value={googleNome}
                      onChange={(e) => setGoogleNome(e.target.value)}
                      placeholder="Digite seu nome completo"
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="gc-nasc" className="block text-xs font-semibold text-slate-200">
                        Data de nascimento
                      </label>
                      <input
                        id="gc-nasc"
                        type="text"
                        inputMode="numeric"
                        required
                        value={googleDataNasc}
                        onChange={(e) => setGoogleDataNasc(formatarDataNascimento(e.target.value))}
                        placeholder="DD/MM/AAAA"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50 tabular-nums"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="gc-whats" className="block text-xs font-semibold text-slate-200">
                        WhatsApp
                      </label>
                      <input
                        id="gc-whats"
                        type="tel"
                        inputMode="tel"
                        required
                        value={googleWhatsApp}
                        onChange={(e) => setGoogleWhatsApp(formatarWhatsApp(e.target.value))}
                        placeholder="(00) 00000-0000"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="gc-clube" className="block text-xs font-semibold text-slate-200">
                      Clube do coração
                    </label>
                    <select
                      id="gc-clube"
                      required
                      value={googleClube}
                      onChange={(e) => setGoogleClube(e.target.value)}
                      className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                    >
                      <option value="" disabled>
                        Selecione seu clube
                      </option>
                      {clubesCoracaoOpcoes.map((nomeClube) => (
                        <option key={nomeClube} value={nomeClube}>
                          {nomeClube}
                        </option>
                      ))}
                      <option value="Outro clube">Outro clube</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={enviando}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16F27E] hover:bg-[#2BF88B] disabled:opacity-60 py-3 text-xs sm:text-sm font-black uppercase tracking-wide text-slate-950 shadow-[0_6px_24px_rgba(22,242,126,0.32)] transition-all"
                  >
                    {enviando ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <span>CONCLUIR CADASTRO COM GOOGLE</span>
                    )}
                  </button>

                  <p className="pt-1 text-center text-xs text-slate-400">
                    <button
                      type="button"
                      onClick={() => trocarModo('login')}
                      className="font-bold text-slate-300 hover:text-white transition-colors"
                    >
                      ← Usar outra conta
                    </button>
                  </p>
                </form>
              ) : (
                <form onSubmit={(e) => void handleSubmitCadastro(e)} className="space-y-3.5">
                  <div className="text-center space-y-1">
                    <h2 className="text-lg sm:text-xl font-black text-white">Crie sua conta</h2>
                    <p className="text-xs text-slate-400">Preencha os dados abaixo para começar</p>
                  </div>

                  {/* Linha 1: Nome + Data de nascimento */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="cad-nome" className="block text-xs font-semibold text-slate-200">
                        Nome
                      </label>
                      <input
                        id="cad-nome"
                        type="text"
                        autoComplete="name"
                        required
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        placeholder="Digite seu nome completo"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="cad-nasc" className="block text-xs font-semibold text-slate-200">
                        Data de nascimento
                      </label>
                      <input
                        id="cad-nasc"
                        type="text"
                        inputMode="numeric"
                        required
                        value={dataNascimento}
                        onChange={(e) => setDataNascimento(formatarDataNascimento(e.target.value))}
                        placeholder="DD/MM/AAAA"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50 tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Linha 2: Clube do coração + WhatsApp */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="cad-clube" className="block text-xs font-semibold text-slate-200">
                        Clube do coração
                      </label>
                      <select
                        id="cad-clube"
                        required
                        value={clubeCoracao}
                        onChange={(e) => setClubeCoracao(e.target.value)}
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                      >
                        <option value="" disabled>
                          Selecione seu clube
                        </option>
                        {clubesCoracaoOpcoes.map((nomeClube) => (
                          <option key={nomeClube} value={nomeClube}>
                            {nomeClube}
                          </option>
                        ))}
                        <option value="Outro clube">Outro clube</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="cad-whatsapp" className="block text-xs font-semibold text-slate-200">
                        WhatsApp
                      </label>
                      <input
                        id="cad-whatsapp"
                        type="tel"
                        inputMode="tel"
                        required
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(formatarWhatsApp(e.target.value))}
                        placeholder="(00) 00000-0000"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50 tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Linha 3: E-mail */}
                  <div className="space-y-1">
                    <label htmlFor="cad-email" className="block text-xs font-semibold text-slate-200">
                      E-mail
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="cad-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={emailCadastro}
                        onChange={(e) => setEmailCadastro(e.target.value)}
                        placeholder="seu@email.com"
                        className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2 pl-9 pr-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                      />
                    </div>
                  </div>

                  {/* Linha 4: Senha + Confirmação de senha */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="cad-senha" className="block text-xs font-semibold text-slate-200">
                        Senha
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          id="cad-senha"
                          type={mostrarSenhaCad ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={senhaCadastro}
                          onChange={(e) => setSenhaCadastro(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2 pl-8 pr-8 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                        />
                        <button
                          type="button"
                          onClick={() => setMostrarSenhaCad((v) => !v)}
                          aria-label={mostrarSenhaCad ? 'Ocultar senha' : 'Mostrar senha'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        >
                          {mostrarSenhaCad ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="cad-conf-senha" className="block text-xs font-semibold text-slate-200">
                        Confirmação de senha
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          id="cad-conf-senha"
                          type={mostrarConfCad ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={confirmacaoSenha}
                          onChange={(e) => setConfirmacaoSenha(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] py-2 pl-8 pr-8 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none focus:ring-1 focus:ring-[#16F27E]/50"
                        />
                        <button
                          type="button"
                          onClick={() => setMostrarConfCad((v) => !v)}
                          aria-label={mostrarConfCad ? 'Ocultar confirmação' : 'Mostrar confirmação'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        >
                          {mostrarConfCad ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Regra da senha (exatamente como no modelo) */}
                  <p
                    className={`text-[11px] leading-relaxed ${
                      senhaCadastro.length === 0
                        ? 'text-slate-400'
                        : validacaoSenha.valida
                          ? 'text-emerald-300'
                          : 'text-amber-300/90'
                    }`}
                  >
                    Regra da senha: no mínimo 6 dígitos, com uma letra maiúscula, uma minúscula, um
                    número e um caractere especial.
                  </p>

                  {/* Botão Cadastrar */}
                  <button
                    type="submit"
                    disabled={enviando}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16F27E] hover:bg-[#2BF88B] disabled:opacity-60 py-3 text-xs sm:text-sm font-black uppercase tracking-wide text-slate-950 shadow-[0_6px_24px_rgba(22,242,126,0.32)] transition-all"
                  >
                    {enviando ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <span>CADASTRAR MINHA CONTA</span>
                    )}
                  </button>

                  {/* Cadastro rápido com Google */}
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-white/10" />
                    <span className="px-3 text-[11px] font-medium text-slate-400">
                      ou cadastre-se com
                    </span>
                    <div className="flex-1 border-t border-white/10" />
                  </div>

                  <button
                    type="button"
                    disabled={carregandoGoogle}
                    onClick={() => void handleClicarGoogle()}
                    className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/[0.03] hover:bg-white/[0.07] disabled:opacity-60 py-2.5 text-sm font-bold text-slate-100 transition-colors"
                  >
                    {carregandoGoogle ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <GoogleLogoIcon className="h-4.5 w-4.5" />
                    )}
                    <span>Google</span>
                  </button>

                  <p className="pt-1 text-center text-xs text-slate-400">
                    Já tem uma conta?{' '}
                    <button
                      type="button"
                      onClick={() => trocarModo('login')}
                      className="font-bold text-[#16F27E] hover:text-emerald-300 transition-colors"
                    >
                      Entre agora
                    </button>
                  </p>
                </form>
              )}
            </motion.div>
          </div>

          {/* Rodapé inferior do painel direito */}
          <footer className="relative z-10 mt-6 text-center text-[11px] text-slate-500">
            © {APP_CONFIG.season.year} {APP_CONFIG.name} • Termos de Uso • Política de Privacidade •
            Jogue com responsabilidade
          </footer>
        </section>
      </main>

      {/* Modais informativos do topo e recuperação de senha */}
      {modalInfo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setModalInfo(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-emerald-500/25 bg-[#0D1A21] p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black text-white">
                {modalInfo === 'como_jogar' && 'Como Jogar'}
                {modalInfo === 'regras' && 'Regras do Jogo'}
                {modalInfo === 'ligas' && 'Ligas & Mata-Mata'}
                {modalInfo === 'ajuda' && `Ajuda — ${APP_CONFIG.name}`}
                {modalInfo === 'esqueci_senha' && 'Recuperar senha'}
              </h3>
              <button
                type="button"
                onClick={() => setModalInfo(null)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalInfo === 'como_jogar' && (
              <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                <li>• Você começa com {APP_CONFIG.currency.symbol} {APP_CONFIG.season.initialBudget} para montar 11 titulares + 1 técnico.</li>
                <li>• Escolha sua formação, escale reservas de segurança e confirme antes de revelar a rodada.</li>
                <li>• Os jogadores valorizam ou desvalorizam conforme o desempenho real no Brasileirão {APP_CONFIG.season.year}.</li>
              </ul>
            )}

            {modalInfo === 'regras' && (
              <ul className="space-y-2 text-xs sm:text-sm text-slate-300">
                <li>• Limite de até {APP_CONFIG.season.maxPerClub} nomes (titulares + técnico) do mesmo clube.</li>
                <li>• Reservas são gratuitos e entram automaticamente caso um titular da mesma posição não jogue.</li>
                <li>• Sistema 100% sem spoiler: cada rodada só é revelada após você confirmar sua escalação.</li>
              </ul>
            )}

            {modalInfo === 'ligas' && (
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                O modo de Ligas entre amigos e Mata-Mata está preparado na estrutura do{' '}
                <strong className="text-white">{APP_CONFIG.name}</strong> e será liberado em breve!
                Enquanto isso, crie sua conta para salvar suas escalações e acompanhar seu ranking
                rodada a rodada.
              </p>
            )}

            {modalInfo === 'ajuda' && (
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Crie sua conta gratuitamente clicando em <strong className="text-emerald-300">Criar Conta</strong>{' '}
                para salvar automaticamente seu progresso e escalações na sua conta. Se já
                tiver cadastro, entre com seu e-mail ou usuário e senha.
              </p>
            )}

            {modalInfo === 'esqueci_senha' && (
              <form onSubmit={(e) => void handleSubmitRecuperacao(e)} className="space-y-3">
                <p className="text-xs text-slate-300">
                  Informe o e-mail cadastrado na sua conta para solicitar a recuperação de acesso.
                </p>
                <input
                  type="email"
                  required
                  value={emailRecuperacao}
                  onChange={(e) => setEmailRecuperacao(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full rounded-xl border border-slate-600/45 bg-[#16232D] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#16F27E] focus:outline-none"
                />
                {msgRecuperacao && (
                  <p className="rounded-xl bg-emerald-950/60 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-200">
                    {msgRecuperacao}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={enviandoRec}
                  className="w-full rounded-xl bg-[#16F27E] hover:bg-[#2BF88B] py-2.5 text-xs font-black uppercase text-slate-950"
                >
                  {enviandoRec ? 'Enviando...' : 'Enviar instruções'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
