import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Handshake,
  Loader2,
  LogOut,
  Palette,
  PenLine,
  Save,
  Shield,
  Shirt,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  salvarTimeUsuario,
  sugerirSiglaTime,
  verificarDisponibilidadeNomeTime,
  type UsuarioAutenticado,
} from '../state/authStore';
import {
  construirCaminhoTime,
  navegarParaCaminho,
  obterPathnameAtual,
  parsearRota,
} from '../state/router';
import { UserPhotoAvatar } from './UserProfileModal';
import {
  CORES_PRINCIPAIS,
  CORES_SECUNDARIAS,
  FORMATOS_UNIFORME,
  FullKitPreview,
  JerseyMiniPreview,
  MODELOS_ESCUDO,
  PALETAS_RAPIDAS,
  PATROCINADORES_MASTER,
  SponsorCardArt,
  TeamCrestSvg,
  corEhClara,
  obterNomeCor,
  obterNomeFormato,
  obterNomePatrocinador,
  type FormatoUniformeId,
  type PatrocinadorId,
} from './TeamKitAssets';

type AbaTimeId = 'nome' | 'formato' | 'escudo' | 'cor' | 'patrocinio';

const ORDEM_ABAS: AbaTimeId[] = ['nome', 'formato', 'escudo', 'cor', 'patrocinio'];

function hexParaHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { h: 142, s: 70, l: 30 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function hslParaHex(h: number, s: number, l: number): string {
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function SeletorTonalidadeExata({
  rotulo,
  valor,
  onChange,
}: {
  rotulo: string;
  valor: string;
  onChange: (novoHex: string) => void;
}) {
  const hsl = useMemo(() => hexParaHsl(valor), [valor]);
  const [hexTexto, setHexTexto] = useState(valor.toUpperCase());

  useEffect(() => {
    setHexTexto(valor.toUpperCase());
  }, [valor]);

  return (
    <div className="rounded-2xl border border-emerald-400/25 bg-[#0A171D] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-5 w-5 rounded-full ring-2 ring-white/30 shrink-0"
            style={{ backgroundColor: valor }}
          />
          <span className="text-xs font-extrabold text-white">{rotulo}</span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="color"
            value={valor}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={`Selecionar cor exata para ${rotulo}`}
            className="h-7 w-9 cursor-pointer rounded-lg border border-white/20 bg-transparent"
          />
          <input
            type="text"
            value={hexTexto}
            maxLength={7}
            onChange={(e) => {
              const raw = e.target.value.toUpperCase();
              setHexTexto(raw);
              if (/^#[0-9A-F]{6}$/.test(raw)) {
                onChange(raw);
              }
            }}
            className="w-20 rounded-lg border border-slate-600/50 bg-[#14222B] px-2 py-1 text-center text-xs font-mono font-bold text-white focus:border-emerald-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Controle de Matiz (cor base) */}
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] font-semibold text-slate-400">
          <span>Cor (Matiz)</span>
          <span>{hsl.h}°</span>
        </div>
        <input
          type="range"
          min={0}
          max={359}
          value={hsl.h}
          onChange={(e) => onChange(hslParaHex(Number(e.target.value), Math.max(hsl.s, 45), hsl.l))}
          className="h-2.5 w-full cursor-pointer appearance-none rounded-full"
          style={{
            background:
              'linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
          }}
        />
      </div>

      {/* Controle de Saturação e Tonalidade (claro/escuro) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-semibold text-slate-400">
            <span>Intensidade</span>
            <span>{hsl.s}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={hsl.s}
            onChange={(e) => onChange(hslParaHex(hsl.h, Number(e.target.value), hsl.l))}
            className="h-2 w-full cursor-pointer accent-emerald-400"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-semibold text-slate-400">
            <span>Tonalidade (Escuro ↔ Claro)</span>
            <span>{hsl.l}%</span>
          </div>
          <input
            type="range"
            min={6}
            max={96}
            value={hsl.l}
            onChange={(e) => onChange(hslParaHex(hsl.h, hsl.s, Number(e.target.value)))}
            className="h-2 w-full cursor-pointer accent-emerald-400"
          />
        </div>
      </div>
    </div>
  );
}

interface TeamBuilderModalProps {
  usuario: UsuarioAutenticado;
  obrigatorio?: boolean;
  onClose?: () => void;
  onTimeSalvo: (usuarioAtualizado: UsuarioAutenticado) => void;
  onLogout: () => void;
}

export function TeamBuilderModal({
  usuario,
  obrigatorio = false,
  onClose,
  onTimeSalvo,
  onLogout,
}: TeamBuilderModalProps) {
  const [aba, setAba] = useState<AbaTimeId>(
    () => parsearRota(obterPathnameAtual()).abaTime ?? 'nome'
  );

  useEffect(() => {
    const caminho = construirCaminhoTime(aba, obrigatorio);
    const atual = obterPathnameAtual();
    const replace =
      atual === '/' ||
      atual === '/criar-time' ||
      atual === '/editar-time' ||
      atual === '/login' ||
      atual === '/cadastro';
    navegarParaCaminho(caminho, replace);
  }, [aba, obrigatorio]);

  useEffect(() => {
    const onPopState = () => {
      const rota = parsearRota(obterPathnameAtual());
      if (rota.abaTime) {
        setAba(rota.abaTime);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Aba 1: Nome e Sigla
  const [nomeTime, setNomeTime] = useState(
    usuario.timeCriado ? (usuario.nomeTime ?? '') : ''
  );
  const [siglaTime, setSiglaTime] = useState(
    usuario.timeCriado ? (usuario.siglaTime ?? '') : ''
  );
  const [siglaEditadaManualmente, setSiglaEditadaManualmente] = useState(
    Boolean(usuario.timeCriado)
  );
  const [statusNome, setStatusNome] = useState<'vazio' | 'verificando' | 'disponivel' | 'indisponivel'>(
    usuario.timeCriado ? 'disponivel' : 'vazio'
  );
  const [motivoNome, setMotivoNome] = useState<string | null>(null);

  // Aba 2: Formato da camisa
  const [formato, setFormato] = useState<FormatoUniformeId>(
    (usuario.uniformeFormato as FormatoUniformeId) || 'listrada_vertical'
  );

  // Aba 3: Escudo (1..10)
  const [escudoModelo, setEscudoModelo] = useState<number>(usuario.escudoModelo ?? 1);

  // Aba 4: Cores do uniforme
  const [corPrimaria, setCorPrimaria] = useState(
    usuario.uniformeCorPrimaria ?? usuario.escudoCorPrimaria ?? '#16803C'
  );
  const [corSecundaria, setCorSecundaria] = useState(
    usuario.uniformeCorSecundaria ?? usuario.escudoCorSecundaria ?? '#EAB308'
  );
  const [corGola, setCorGola] = useState(
    usuario.uniformeCorGola ?? usuario.escudoCorSecundaria ?? '#EAB308'
  );
  const [corCalcao, setCorCalcao] = useState(
    usuario.uniformeCorCalcao ?? usuario.escudoCorPrimaria ?? '#16803C'
  );
  const [alvoCorPersonalizada, setAlvoCorPersonalizada] = useState<
    null | 'primaria' | 'secundaria' | 'gola' | 'calcao'
  >(null);

  // Aba 5: Patrocínio
  const [patrocinadorId, setPatrocinadorId] = useState<PatrocinadorId>(
    (usuario.patrocinadorId as PatrocinadorId) || 'nenhum'
  );

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Validação debounced em tempo real da unicidade do nome do time
  useEffect(() => {
    const limpo = nomeTime.trim().replace(/\s+/g, ' ');
    if (limpo.length === 0) {
      setStatusNome('vazio');
      setMotivoNome(null);
      return;
    }
    if (limpo.length < 3) {
      setStatusNome('indisponivel');
      setMotivoNome('Digite ao menos 3 caracteres.');
      return;
    }
    if (limpo.length > 25) {
      setStatusNome('indisponivel');
      setMotivoNome('Máximo de 25 caracteres.');
      return;
    }

    let cancelado = false;
    setStatusNome('verificando');
    const timer = window.setTimeout(() => {
      void (async () => {
        const res = await verificarDisponibilidadeNomeTime(limpo, usuario.usuarioId);
        if (cancelado) return;
        if (res.disponivel) {
          setStatusNome('disponivel');
          setMotivoNome(null);
        } else {
          setStatusNome('indisponivel');
          setMotivoNome(res.motivo ?? 'Este nome de time já está em uso.');
        }
      })();
    }, 280);

    return () => {
      cancelado = true;
      window.clearTimeout(timer);
    };
  }, [nomeTime, usuario.usuarioId]);

  const handleAlterarNomeTime = (valor: string) => {
    const cortado = valor.slice(0, 25);
    setNomeTime(cortado);
    setErro(null);
    if (!siglaEditadaManualmente) {
      setSiglaTime(sugerirSiglaTime(cortado));
    }
  };

  const handleAlterarSigla = (valor: string) => {
    const limpa = valor.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3);
    setSiglaTime(limpa);
    setSiglaEditadaManualmente(limpa.length > 0);
    setErro(null);
  };

  const validarIdentidade = async (): Promise<boolean> => {
    const limpo = nomeTime.trim().replace(/\s+/g, ' ');
    if (limpo.length < 3 || limpo.length > 25) {
      setErro('Informe o nome do time (entre 3 e 25 caracteres).');
      setAba('nome');
      return false;
    }
    if (siglaTime.length !== 3) {
      setErro('A sigla do time precisa ter exatamente 3 letras (A-Z).');
      setAba('nome');
      return false;
    }
    const disp = await verificarDisponibilidadeNomeTime(limpo, usuario.usuarioId);
    if (!disp.disponivel) {
      setStatusNome('indisponivel');
      setMotivoNome(disp.motivo ?? 'Este nome de time já está em uso.');
      setErro(disp.motivo ?? 'Já existe um time com este nome. Escolha outro nome.');
      setAba('nome');
      return false;
    }
    return true;
  };

  const salvarNoBanco = async (fecharAoFinal: boolean) => {
    setErro(null);
    const okIdent = await validarIdentidade();
    if (!okIdent) return false;

    setSalvando(true);
    const res = await salvarTimeUsuario({
      usuarioId: usuario.usuarioId,
      nomeTime: nomeTime.trim().replace(/\s+/g, ' '),
      siglaTime,
      uniformeFormato: formato,
      escudoModelo,
      uniformeCorPrimaria: corPrimaria,
      uniformeCorSecundaria: corSecundaria,
      uniformeCorGola: corGola,
      uniformeCorCalcao: corCalcao,
      patrocinadorId,
    });
    setSalvando(false);

    if (!res.ok) {
      setErro(res.erro);
      if (res.erro.toLowerCase().includes('nome')) {
        setStatusNome('indisponivel');
        setMotivoNome(res.erro);
        setAba('nome');
      }
      return false;
    }

    onTimeSalvo(res.usuario);
    if (fecharAoFinal && onClose) {
      onClose();
    }
    return true;
  };

  const handleAvancarOuSalvar = async () => {
    const idxAtual = ORDEM_ABAS.indexOf(aba);
    const ehUltimaAba = idxAtual === ORDEM_ABAS.length - 1;

    if (obrigatorio) {
      // Na criação obrigatória, valida a Aba 1 antes de avançar e só finaliza na última aba
      if (aba === 'nome') {
        setErro(null);
        const ok = await validarIdentidade();
        if (!ok) return;
      }
      if (!ehUltimaAba) {
        setAba(ORDEM_ABAS[idxAtual + 1]!);
        return;
      }
      await salvarNoBanco(true);
      return;
    }

    // No modo edição, salva e avança (ou fecha na última aba)
    if (aba === 'nome' || aba === 'cor') {
      const ok = await salvarNoBanco(false);
      if (ok && !ehUltimaAba) {
        setAba(ORDEM_ABAS[idxAtual + 1]!);
      }
      return;
    }

    await salvarNoBanco(true);
  };

  const todasCoresPreset = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const c of [...CORES_PRINCIPAIS, ...CORES_SECUNDARIAS]) {
      mapa.set(c.hex.toLowerCase(), c.nome);
    }
    return Array.from(mapa.entries()).map(([hex, nome]) => ({ hex: hex.toUpperCase(), nome }));
  }, []);

  const abasNav: Array<{
    id: AbaTimeId;
    rotulo: string;
    detalhe?: string;
    icone: typeof PenLine;
  }> = [
    { id: 'nome', rotulo: 'Nome e Sigla', icone: PenLine },
    { id: 'formato', rotulo: 'Formato da camisa', icone: Shirt },
    { id: 'escudo', rotulo: 'Escudo', detalhe: '10 opções', icone: Shield },
    { id: 'cor', rotulo: 'Cor do uniforme', icone: Palette },
    { id: 'patrocinio', rotulo: 'Patrocínio', detalhe: '5 master', icone: Handshake },
  ];

  const nomePreview = nomeTime.trim() || 'Seu Novo Time';
  const siglaPreview = siglaTime || 'RFC';
  const resumoCores = `${obterNomeCor(corPrimaria)} & ${obterNomeCor(corSecundaria)}`;
  const idxAba = ORDEM_ABAS.indexOf(aba);
  const ehUltimaAba = idxAba === ORDEM_ABAS.length - 1;

  const wrapperClass = obrigatorio
    ? 'min-h-dvh varzea-bg flex items-center justify-center p-3 sm:p-5 overflow-y-auto'
    : 'fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 sm:p-5 backdrop-blur-xs overflow-y-auto';

  return (
    <div
      className={wrapperClass}
      onClick={!obrigatorio ? onClose : undefined}
    >
      <div
        className="my-auto w-full max-w-5xl rounded-3xl border border-emerald-500/25 bg-[#0A161C] shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#071116] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <UserPhotoAvatar usuario={usuario} size="md" />
            <div className="min-w-0">
              <h2 className="truncate text-base sm:text-xl font-black text-white">
                {obrigatorio ? 'Crie seu Time para Começar' : 'Configurações da Conta e do Time'}
              </h2>
              <p className="truncate text-xs text-slate-400">
                {obrigatorio
                  ? `${usuario.email} • Personalize seu clube nas 5 etapas abaixo`
                  : usuario.email}
              </p>
            </div>
          </div>

          {!obrigatorio && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Barra das 5 abas */}
        <div className="border-b border-white/10 bg-[#081318] px-4 sm:px-5 py-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 min-w-max">
            {abasNav.map((item) => {
              const Icone = item.icone;
              const ativa = aba === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setErro(null);
                    setAba(item.id);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap ${
                    ativa
                      ? 'bg-[#16E57D] text-slate-950 shadow-[0_4px_18px_rgba(22,229,125,0.28)]'
                      : 'bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icone className="h-4 w-4 shrink-0" />
                  <span>{item.rotulo}</span>
                  {item.detalhe && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        ativa
                          ? 'bg-slate-950/15 text-slate-950'
                          : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {item.detalhe}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Corpo principal: Prévia fixa à esquerda + Conteúdo da aba à direita */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 sm:p-6 max-h-[70dvh] overflow-y-auto">
          {/* Coluna Esquerda: Prévia ao vivo do time */}
          <aside className="lg:col-span-4 rounded-2xl border border-emerald-500/20 bg-gradient-to-b from-[#0D211D]/90 via-[#0A181B] to-[#081318] p-4 flex flex-col items-center justify-between gap-4">
            <div className="w-full text-center space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300/80">
                PRÉVIA DO TIME
              </div>
              <div className="truncate text-lg font-black text-white">{nomePreview}</div>
              <div className="inline-flex items-center justify-center rounded-lg border border-amber-400/45 bg-amber-400/15 px-3 py-0.5 text-xs font-black tracking-widest text-amber-300">
                {siglaPreview}
              </div>
            </div>

            <div className="flex items-center justify-center py-1">
              <FullKitPreview
                formato={formato}
                escudoModelo={escudoModelo}
                sigla={siglaPreview}
                corPrimaria={corPrimaria}
                corSecundaria={corSecundaria}
                corGola={corGola}
                corCalcao={corCalcao}
                patrocinadorId={patrocinadorId}
              />
            </div>

            <div className="w-full rounded-xl border border-white/10 bg-black/25 p-3 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Nome:</span>
                <span className="truncate font-bold text-white">{nomePreview}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Sigla:</span>
                <span className="font-bold text-amber-300">{siglaPreview}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Formato:</span>
                <span className="truncate font-semibold text-slate-200">
                  {obterNomeFormato(formato)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Escudo:</span>
                <span className="font-semibold text-slate-200">Modelo #{escudoModelo} (de 10)</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Cores:</span>
                <span className="truncate font-semibold text-slate-200">{resumoCores}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Patrocínio:</span>
                <span className="truncate font-semibold text-emerald-300">
                  {obterNomePatrocinador(patrocinadorId)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
                <span className="text-slate-400">Técnico:</span>
                <span className="truncate font-semibold text-slate-200">{usuario.nome}</span>
              </div>
            </div>
          </aside>

          {/* Coluna Direita: Conteúdo da Aba Ativa */}
          <div className="lg:col-span-8 flex flex-col justify-between space-y-4">
            {erro && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{erro}</span>
              </div>
            )}

            {/* ABA 1: NOME E SIGLA */}
            {aba === 'nome' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white">Identidade do Time</h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Escolha o nome oficial do seu clube e a sigla de 3 letras que aparecerá nos
                    placares e tabelas.
                  </p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="tb-nome-time" className="block text-xs sm:text-sm font-bold text-slate-200">
                    Nome do time
                  </label>
                  <input
                    id="tb-nome-time"
                    type="text"
                    maxLength={25}
                    value={nomeTime}
                    onChange={(e) => handleAlterarNomeTime(e.target.value)}
                    placeholder="Ex.: Resenha do Stefano"
                    className="w-full rounded-xl border border-slate-600/50 bg-[#14222B] px-4 py-3 text-sm sm:text-base font-semibold text-white placeholder:text-slate-500 focus:border-[#16E57D] focus:outline-none focus:ring-1 focus:ring-[#16E57D]/50"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">
                      Máx. 25 caracteres. Escolha um nome criativo para as resenhas!
                    </span>
                    <span className="tabular-nums text-slate-400">[ {nomeTime.length} / 25 ]</span>
                  </div>

                  {statusNome === 'verificando' && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1 text-xs font-semibold text-slate-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Verificando disponibilidade...
                    </span>
                  )}
                  {statusNome === 'disponivel' && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                      Nome disponível
                    </span>
                  )}
                  {statusNome === 'indisponivel' && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-200">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {motivoNome ?? 'Este nome de time já está em uso.'}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="tb-sigla-time"
                      className="block text-xs sm:text-sm font-bold text-slate-200"
                    >
                      Sigla do time (Exatamente 3 letras)
                    </label>
                    {nomeTime.trim().length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSiglaEditadaManualmente(false);
                          setSiglaTime(sugerirSiglaTime(nomeTime));
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200"
                      >
                        <Sparkles className="h-3 w-3" />
                        Sugerir do nome
                      </button>
                    )}
                  </div>
                  <input
                    id="tb-sigla-time"
                    type="text"
                    maxLength={3}
                    value={siglaTime}
                    onChange={(e) => handleAlterarSigla(e.target.value)}
                    placeholder="STF"
                    className="w-full rounded-xl border border-slate-600/50 bg-[#14222B] px-4 py-3 text-base font-black uppercase tracking-[0.22em] text-white placeholder:text-slate-500 focus:border-[#16E57D] focus:outline-none focus:ring-1 focus:ring-[#16E57D]/50"
                  />
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        siglaTime.length === 3 ? 'text-emerald-300 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 shrink-0" />
                      Obrigatório exatamente 3 letras (ex: STF, RFC, FLA). Maiúsculas apenas.
                    </span>
                    <span className="tabular-nums font-bold text-slate-300">
                      [ {siglaTime.length} / 3 ]
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/35 p-4 flex items-start gap-3">
                  <Trophy className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-black text-white">Dica de resenha:</div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      O nome do time e a sigla serão exibidos em todas as ligas, tabelas e confrontos
                      do fantasy. Cada nome é exclusivo — escolha um que represente seu clube!
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ABA 2: FORMATO DA CAMISA (UNIFORME) */}
            {aba === 'formato' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white">
                    Escolha o formato da camisa
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Selecione o padrão das listras ou design para o uniforme do seu time.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {FORMATOS_UNIFORME.map((item) => {
                    const selecionado = formato === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFormato(item.id)}
                        className={`relative flex flex-col items-center justify-between gap-2 rounded-2xl border p-3 text-center transition-all ${
                          selecionado
                            ? 'border-[#16E57D] bg-emerald-500/12 shadow-[0_0_24px_rgba(22,229,125,0.16)]'
                            : 'border-white/10 bg-[#0E1C23] hover:border-white/25 hover:bg-[#12242D]'
                        }`}
                      >
                        {selecionado && (
                          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#16E57D] text-slate-950">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </span>
                        )}
                        <JerseyMiniPreview
                          formato={item.id}
                          corPrimaria={corPrimaria}
                          corSecundaria={corSecundaria}
                          corGola={corGola}
                          className="h-24 w-24"
                        />
                        <span className="text-xs font-extrabold text-white leading-tight">
                          {item.nome}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ABA 3: ESCUDO (10 OPÇÕES) */}
            {aba === 'escudo' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white">
                    Escolha o escudo do seu time
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Selecione entre os 10 modelos disponíveis para representar sua equipe:
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {MODELOS_ESCUDO.map((item) => {
                    const selecionado = escudoModelo === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setEscudoModelo(item.id)}
                        className={`relative flex flex-col items-center justify-between gap-2 rounded-2xl border p-3 text-center transition-all ${
                          selecionado
                            ? 'border-[#16E57D] bg-emerald-500/12 shadow-[0_0_22px_rgba(22,229,125,0.16)]'
                            : 'border-white/10 bg-[#0E1C23] hover:border-white/25 hover:bg-[#12242D]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between text-[11px] font-bold text-slate-400">
                          <span className="mx-auto">{item.id}</span>
                          {selecionado && (
                            <span className="absolute right-2 top-2 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#16E57D] text-slate-950">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <TeamCrestSvg
                          modelo={item.id}
                          sigla={siglaPreview}
                          corPrimaria={corPrimaria}
                          corSecundaria={corSecundaria}
                          className="h-14 w-14"
                        />
                        <span className="text-[11px] font-bold text-slate-100 leading-tight">
                          Modelo {item.id} · {item.nome}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ABA 4: COR DO UNIFORME (COM SELETOR DE TONALIDADE EXATA) */}
            {aba === 'cor' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white">Cores do Uniforme</h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Defina as cores principais, secundárias e dos detalhes da camisa e do calção, ou
                    ajuste exatamente a tonalidade que desejar:
                  </p>
                </div>

                {/* Cor Principal */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-200">Cor Principal (Camisa)</div>
                  <div className="flex flex-wrap items-start gap-2.5">
                    {CORES_PRINCIPAIS.map((cor) => {
                      const ativa = corPrimaria.toLowerCase() === cor.hex.toLowerCase();
                      return (
                        <button
                          key={cor.hex}
                          type="button"
                          onClick={() => setCorPrimaria(cor.hex)}
                          className="group flex w-14 flex-col items-center gap-1 text-center"
                        >
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform group-hover:scale-105 ${
                              ativa
                                ? 'ring-2 ring-[#16E57D] ring-offset-2 ring-offset-[#0A161C]'
                                : 'ring-1 ring-white/25'
                            }`}
                            style={{ backgroundColor: cor.hex }}
                          >
                            {ativa && (
                              <Check
                                className={`h-4 w-4 stroke-[3] ${
                                  corEhClara(cor.hex) ? 'text-slate-950' : 'text-white'
                                }`}
                              />
                            )}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-300 leading-tight">
                            {cor.nome}
                          </span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() =>
                        setAlvoCorPersonalizada((prev) => (prev === 'primaria' ? null : 'primaria'))
                      }
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors mt-0.5 ${
                        alvoCorPersonalizada === 'primaria'
                          ? 'border-[#16E57D] bg-emerald-500/15 text-emerald-200'
                          : 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <Palette className="h-4 w-4 text-emerald-300" />
                      Paleta / Cor personalizada
                    </button>
                  </div>

                  {alvoCorPersonalizada === 'primaria' && (
                    <SeletorTonalidadeExata
                      rotulo="Tonalidade exata — Cor Principal (Camisa)"
                      valor={corPrimaria}
                      onChange={setCorPrimaria}
                    />
                  )}
                </div>

                {/* Cor Secundária */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-200">
                      Cor Secundária (Listras / Detalhes)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAlvoCorPersonalizada((prev) =>
                          prev === 'secundaria' ? null : 'secundaria'
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200"
                    >
                      <Palette className="h-3.5 w-3.5" />
                      Tonalidade exata
                    </button>
                  </div>

                  <div className="flex flex-wrap items-start gap-2.5">
                    {CORES_SECUNDARIAS.map((cor) => {
                      const ativa = corSecundaria.toLowerCase() === cor.hex.toLowerCase();
                      return (
                        <button
                          key={cor.hex}
                          type="button"
                          onClick={() => setCorSecundaria(cor.hex)}
                          className="group flex w-14 flex-col items-center gap-1 text-center"
                        >
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform group-hover:scale-105 ${
                              ativa
                                ? 'ring-2 ring-[#16E57D] ring-offset-2 ring-offset-[#0A161C]'
                                : 'ring-1 ring-white/25'
                            }`}
                            style={{ backgroundColor: cor.hex }}
                          >
                            {ativa && (
                              <Check
                                className={`h-4 w-4 stroke-[3] ${
                                  corEhClara(cor.hex) ? 'text-slate-950' : 'text-white'
                                }`}
                              />
                            )}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-300 leading-tight">
                            {cor.nome}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {alvoCorPersonalizada === 'secundaria' && (
                    <SeletorTonalidadeExata
                      rotulo="Tonalidade exata — Cor Secundária (Listras / Detalhes)"
                      valor={corSecundaria}
                      onChange={setCorSecundaria}
                    />
                  )}
                </div>

                {/* Gola e Calção */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-200">Gola e Calção</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="tb-cor-gola" className="block text-[11px] text-slate-400">
                        Cor da gola e punhos
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <span
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 rounded ring-1 ring-white/30"
                            style={{ backgroundColor: corGola }}
                          />
                          <select
                            id="tb-cor-gola"
                            value={
                              todasCoresPreset.some(
                                (c) => c.hex.toLowerCase() === corGola.toLowerCase()
                              )
                                ? corGola.toUpperCase()
                                : 'CUSTOM'
                            }
                            onChange={(e) => {
                              if (e.target.value !== 'CUSTOM') setCorGola(e.target.value);
                            }}
                            className="w-full rounded-xl border border-slate-600/45 bg-[#14222B] py-2 pl-9 pr-3 text-xs font-semibold text-white focus:border-[#16E57D] focus:outline-none"
                          >
                            {todasCoresPreset.map((c) => (
                              <option key={c.hex} value={c.hex}>
                                {c.nome}
                              </option>
                            ))}
                            <option value="CUSTOM">Personalizada ({corGola.toUpperCase()})</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAlvoCorPersonalizada((prev) => (prev === 'gola' ? null : 'gola'))
                          }
                          title="Escolher tonalidade exata da gola"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10"
                        >
                          <Palette className="h-4 w-4 text-emerald-300" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="tb-cor-calcao" className="block text-[11px] text-slate-400">
                        Cor do calção
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <span
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 rounded ring-1 ring-white/30"
                            style={{ backgroundColor: corCalcao }}
                          />
                          <select
                            id="tb-cor-calcao"
                            value={
                              todasCoresPreset.some(
                                (c) => c.hex.toLowerCase() === corCalcao.toLowerCase()
                              )
                                ? corCalcao.toUpperCase()
                                : 'CUSTOM'
                            }
                            onChange={(e) => {
                              if (e.target.value !== 'CUSTOM') setCorCalcao(e.target.value);
                            }}
                            className="w-full rounded-xl border border-slate-600/45 bg-[#14222B] py-2 pl-9 pr-3 text-xs font-semibold text-white focus:border-[#16E57D] focus:outline-none"
                          >
                            {todasCoresPreset.map((c) => (
                              <option key={c.hex} value={c.hex}>
                                {c.nome}
                              </option>
                            ))}
                            <option value="CUSTOM">Personalizada ({corCalcao.toUpperCase()})</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAlvoCorPersonalizada((prev) => (prev === 'calcao' ? null : 'calcao'))
                          }
                          title="Escolher tonalidade exata do calção"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10"
                        >
                          <Palette className="h-4 w-4 text-emerald-300" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {alvoCorPersonalizada === 'gola' && (
                    <SeletorTonalidadeExata
                      rotulo="Tonalidade exata — Gola e Punhos"
                      valor={corGola}
                      onChange={setCorGola}
                    />
                  )}
                  {alvoCorPersonalizada === 'calcao' && (
                    <SeletorTonalidadeExata
                      rotulo="Tonalidade exata — Calção"
                      valor={corCalcao}
                      onChange={setCorCalcao}
                    />
                  )}
                </div>

                {/* Paletas Rápidas */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-200">
                    Sugestões de Combinação (Paletas Rápidas)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PALETAS_RAPIDAS.map((p) => {
                      const ativa =
                        corPrimaria.toLowerCase() === p.primaria.toLowerCase() &&
                        corSecundaria.toLowerCase() === p.secundaria.toLowerCase();
                      return (
                        <button
                          key={p.nome}
                          type="button"
                          onClick={() => {
                            setCorPrimaria(p.primaria);
                            setCorSecundaria(p.secundaria);
                            setCorGola(p.gola);
                            setCorCalcao(p.calcao);
                            setAlvoCorPersonalizada(null);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                            ativa
                              ? 'border-[#16E57D] bg-emerald-500/15 text-emerald-200'
                              : 'border-white/12 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {ativa && <Check className="h-3.5 w-3.5 text-[#16E57D]" />}
                          {p.nome}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ABA 5: PATROCÍNIO MASTER */}
            {aba === 'patrocinio' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white">Patrocínio Master</h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Escolha o patrocinador principal para estampar a frente da camisa ou deixe o
                    uniforme sem patrocínio:
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {PATROCINADORES_MASTER.map((item) => {
                    const selecionado = patrocinadorId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPatrocinadorId(item.id)}
                        className={`relative flex flex-col items-center justify-between gap-2.5 rounded-2xl border p-4 text-center transition-all ${
                          selecionado
                            ? 'border-[#16E57D] bg-emerald-500/12 shadow-[0_0_24px_rgba(22,229,125,0.16)]'
                            : 'border-white/10 bg-[#0E1C23] hover:border-white/25 hover:bg-[#12242D]'
                        }`}
                      >
                        {selecionado && (
                          <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#16E57D] text-slate-950">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </span>
                        )}
                        <SponsorCardArt id={item.id} />
                        <div className="space-y-0.5">
                          <div className="text-xs sm:text-sm font-black text-white">{item.nome}</div>
                          <div className="text-[11px] text-slate-400 leading-tight">
                            {item.segmento}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Rodapé */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#071116] px-5 py-3.5">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sair da conta
          </button>

          <div className="flex items-center gap-2.5">
            {!obrigatorio && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                Fechar
              </button>
            )}

            <button
              type="button"
              disabled={salvando}
              onClick={() => void handleAvancarOuSalvar()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#16E57D] hover:bg-[#2AF58F] disabled:opacity-60 px-5 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-[0_6px_22px_rgba(22,229,125,0.28)] transition-all"
            >
              {salvando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : obrigatorio ? (
                ehUltimaAba ? (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Criar meu time</span>
                  </>
                ) : (
                  <>
                    <span>Salvar e continuar</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )
              ) : aba === 'nome' || aba === 'cor' ? (
                <>
                  <span>Salvar e continuar</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>Salvar alterações</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
