import { useId } from 'react';

export type FormatoUniformeId =
  | 'listrada_vertical'
  | 'listrada_horizontal'
  | 'varias_listras'
  | 'uma_listra'
  | 'lisa'
  | 'meio_a_meio'
  | 'faixa_diagonal'
  | 'listras_finas';

export type PatrocinadorId =
  | 'nenhum'
  | 'cola_coca'
  | 'mastercred'
  | 'banco_itauna'
  | 'caixa_forte'
  | 'guarana_amazonia';

export interface FormatoUniformeOpcao {
  id: FormatoUniformeId;
  nome: string;
}

export const FORMATOS_UNIFORME: FormatoUniformeOpcao[] = [
  { id: 'listrada_vertical', nome: 'Listrada Vertical' },
  { id: 'listrada_horizontal', nome: 'Listrada Horizontal' },
  { id: 'varias_listras', nome: 'Várias Listras' },
  { id: 'uma_listra', nome: 'Somente uma Listra' },
  { id: 'lisa', nome: 'Sem Listras (Lisa)' },
  { id: 'meio_a_meio', nome: 'Meio a Meio' },
  { id: 'faixa_diagonal', nome: 'Faixa Diagonal' },
  { id: 'listras_finas', nome: 'Listras Finas' },
];

export interface ModeloEscudoOpcao {
  id: number;
  nome: string;
}

export const MODELOS_ESCUDO: ModeloEscudoOpcao[] = [
  { id: 1, nome: 'Clássico' },
  { id: 2, nome: 'Circular' },
  { id: 3, nome: 'Hexagonal' },
  { id: 4, nome: 'Tradicional' },
  { id: 5, nome: 'Imperial' },
  { id: 6, nome: 'Retrô' },
  { id: 7, nome: 'Dinâmico' },
  { id: 8, nome: 'Suíço' },
  { id: 9, nome: 'Oval' },
  { id: 10, nome: 'Minimalista' },
];

export interface CorOpcao {
  nome: string;
  hex: string;
}

export const CORES_PRINCIPAIS: CorOpcao[] = [
  { nome: 'Verde Esmeralda', hex: '#16803C' },
  { nome: 'Vermelho', hex: '#DC2626' },
  { nome: 'Azul Celeste', hex: '#38BDF8' },
  { nome: 'Azul Escuro', hex: '#1E3A8A' },
  { nome: 'Branco', hex: '#F8FAFC' },
  { nome: 'Preto', hex: '#111827' },
  { nome: 'Amarelo', hex: '#FACC15' },
  { nome: 'Grená', hex: '#7F1D3A' },
  { nome: 'Roxo', hex: '#7C3AED' },
];

export const CORES_SECUNDARIAS: CorOpcao[] = [
  { nome: 'Ouro Real', hex: '#EAB308' },
  { nome: 'Branco', hex: '#F8FAFC' },
  { nome: 'Preto', hex: '#111827' },
  { nome: 'Verde', hex: '#16803C' },
  { nome: 'Amarelo', hex: '#FDE047' },
  { nome: 'Vermelho', hex: '#DC2626' },
  { nome: 'Azul', hex: '#1D4ED8' },
  { nome: 'Cinza', hex: '#94A3B8' },
];

export interface PaletaRapida {
  nome: string;
  primaria: string;
  secundaria: string;
  gola: string;
  calcao: string;
}

export const PALETAS_RAPIDAS: PaletaRapida[] = [
  {
    nome: 'Esmeralda e Ouro',
    primaria: '#16803C',
    secundaria: '#EAB308',
    gola: '#EAB308',
    calcao: '#16803C',
  },
  {
    nome: 'Rubro-Negro',
    primaria: '#DC2626',
    secundaria: '#111827',
    gola: '#111827',
    calcao: '#111827',
  },
  {
    nome: 'Alvinegro',
    primaria: '#111827',
    secundaria: '#F8FAFC',
    gola: '#F8FAFC',
    calcao: '#111827',
  },
  {
    nome: 'Tricolor',
    primaria: '#7F1D3A',
    secundaria: '#16803C',
    gola: '#F8FAFC',
    calcao: '#F8FAFC',
  },
  {
    nome: 'Celeste e Branco',
    primaria: '#38BDF8',
    secundaria: '#F8FAFC',
    gola: '#1E3A8A',
    calcao: '#1E3A8A',
  },
];

export interface PatrocinadorOpcao {
  id: PatrocinadorId;
  nome: string;
  segmento: string;
}

export const PATROCINADORES_MASTER: PatrocinadorOpcao[] = [
  { id: 'nenhum', nome: 'Sem patrocínio', segmento: 'Camisa limpa, estilo tradicional' },
  { id: 'cola_coca', nome: 'Cola-Coca', segmento: 'Bebidas & Refrigerantes' },
  { id: 'mastercred', nome: 'MasterCred', segmento: 'Cartões & Finanças' },
  { id: 'banco_itauna', nome: 'Banco Itaúna', segmento: 'Banco & Investimentos' },
  { id: 'caixa_forte', nome: 'Banco CaixaForte', segmento: 'Serviços Bancários' },
  { id: 'guarana_amazonia', nome: 'Guaraná Amazônia', segmento: 'Bebidas & Naturais' },
];

export function corEhClara(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.66;
}

export function obterNomeCor(hex: string): string {
  const target = hex.trim().toLowerCase();
  const encontrada =
    CORES_PRINCIPAIS.find((c) => c.hex.toLowerCase() === target) ??
    CORES_SECUNDARIAS.find((c) => c.hex.toLowerCase() === target);
  return encontrada ? encontrada.nome : hex.toUpperCase();
}

export function obterNomeFormato(id: string): string {
  return FORMATOS_UNIFORME.find((f) => f.id === id)?.nome ?? 'Listrada Vertical';
}

export function obterNomePatrocinador(id: string): string {
  return PATROCINADORES_MASTER.find((p) => p.id === id)?.nome ?? 'Sem patrocínio';
}

/**
 * Renderiza qualquer um dos 10 modelos de escudo em SVG dinâmico com cores e sigla do usuário.
 */
export function TeamCrestSvg({
  modelo = 1,
  sigla = 'RFC',
  corPrimaria = '#16803C',
  corSecundaria = '#EAB308',
  className = 'h-12 w-12',
}: {
  modelo?: number;
  sigla?: string;
  corPrimaria?: string;
  corSecundaria?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const code = (sigla || 'RFC').toUpperCase().slice(0, 3);
  const txtOnPrimary = corEhClara(corPrimaria) ? '#0F172A' : '#FFFFFF';
  const txtOnSecondary = corEhClara(corSecundaria) ? '#0F172A' : '#FFFFFF';
  const m = Math.min(10, Math.max(1, Number(modelo) || 1));

  return (
    <svg viewBox="0 0 64 68" className={className} aria-hidden="true">
      {m === 1 && (
        <g>
          <path
            d="M32 4 L54 12 V34 C54 48 44.5 58.5 32 64 C19.5 58.5 10 48 10 34 V12 Z"
            fill={corPrimaria}
            stroke={corSecundaria}
            strokeWidth="3.5"
          />
          <path d="M18 18 H46 M32 18 V52" stroke={corSecundaria} strokeWidth="2.4" opacity="0.55" />
          <path
            d="M32 9 L49 15.2 V33.5 C49 44.8 41.5 53.5 32 58.2 C22.5 53.5 15 44.8 15 33.5 V15.2 Z"
            fill="none"
            stroke={corSecundaria}
            strokeWidth="1.2"
            opacity="0.7"
          />
          <text
            x="32"
            y="40"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="16"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {code}
          </text>
        </g>
      )}

      {m === 2 && (
        <g>
          <circle cx="32" cy="34" r="28" fill={corPrimaria} stroke={corSecundaria} strokeWidth="3.5" />
          <circle cx="32" cy="34" r="21" fill="none" stroke={corSecundaria} strokeWidth="1.6" strokeDasharray="3 2" />
          <circle cx="14" cy="34" r="2" fill={corSecundaria} />
          <circle cx="50" cy="34" r="2" fill={corSecundaria} />
          <text
            x="32"
            y="19"
            textAnchor="middle"
            fill={corSecundaria}
            fontSize="6.5"
            fontWeight="900"
            letterSpacing="1.2"
            fontFamily="system-ui, sans-serif"
          >
            RESENHA
          </text>
          <text
            x="32"
            y="39"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="15.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {code}
          </text>
          <text
            x="32"
            y="53"
            textAnchor="middle"
            fill={corSecundaria}
            fontSize="6"
            fontWeight="800"
            letterSpacing="1"
            fontFamily="system-ui, sans-serif"
          >
            CLUBE FC
          </text>
        </g>
      )}

      {m === 3 && (
        <g>
          <defs>
            <clipPath id={`hex-${uid}`}>
              <polygon points="32,4 56,18 56,50 32,64 8,50 8,18" />
            </clipPath>
          </defs>
          <polygon points="32,4 56,18 56,50 32,64 8,50 8,18" fill={corPrimaria} />
          <g clipPath={`url(#hex-${uid})`}>
            <rect x="16" y="4" width="6" height="60" fill={corSecundaria} opacity="0.85" />
            <rect x="29" y="4" width="6" height="60" fill={corSecundaria} opacity="0.85" />
            <rect x="42" y="4" width="6" height="60" fill={corSecundaria} opacity="0.85" />
            <rect x="8" y="24" width="48" height="20" fill={corPrimaria} />
          </g>
          <polygon
            points="32,4 56,18 56,50 32,64 8,50 8,18"
            fill="none"
            stroke={corSecundaria}
            strokeWidth="3.5"
          />
          <text
            x="32"
            y="39"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="16"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {code}
          </text>
        </g>
      )}

      {m === 4 && (
        <g>
          <defs>
            <clipPath id={`trad-${uid}`}>
              <path d="M16 8 L32 4 L48 8 L54 14 V34 C54 48 44 58 32 63 C20 58 10 48 10 34 V14 Z" />
            </clipPath>
          </defs>
          <path
            d="M16 8 L32 4 L48 8 L54 14 V34 C54 48 44 58 32 63 C20 58 10 48 10 34 V14 Z"
            fill={corPrimaria}
          />
          <g clipPath={`url(#trad-${uid})`}>
            <polygon points="8,44 48,4 60,16 20,56" fill={corSecundaria} />
          </g>
          <path
            d="M16 8 L32 4 L48 8 L54 14 V34 C54 48 44 58 32 63 C20 58 10 48 10 34 V14 Z"
            fill="none"
            stroke={corSecundaria}
            strokeWidth="3.2"
          />
          <text
            x="33"
            y="37"
            textAnchor="middle"
            fill={txtOnSecondary}
            fontSize="14.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            transform="rotate(-38 33 34)"
          >
            {code}
          </text>
        </g>
      )}

      {m === 5 && (
        <g>
          {/* Coroa superior */}
          <path
            d="M22 14 L25 6 L32 11 L39 6 L42 14 Z"
            fill={corSecundaria}
          />
          {/* Louros laterais */}
          <path
            d="M12 22 C6 32 8 46 18 55 M52 22 C58 32 56 46 46 55"
            fill="none"
            stroke={corSecundaria}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M32 16 L48 21 V36 C48 47 41 55 32 59 C23 55 16 47 16 36 V21 Z"
            fill={corPrimaria}
            stroke={corSecundaria}
            strokeWidth="3"
          />
          <text
            x="32"
            y="42"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="14.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {code}
          </text>
        </g>
      )}

      {m === 6 && (
        <g>
          <defs>
            <clipPath id={`retro-${uid}`}>
              <path d="M12 12 Q22 6 32 10 Q42 6 52 12 V34 C52 48 43 57 32 63 C21 57 12 48 12 34 Z" />
            </clipPath>
          </defs>
          <path
            d="M12 12 Q22 6 32 10 Q42 6 52 12 V34 C52 48 43 57 32 63 C21 57 12 48 12 34 Z"
            fill={corPrimaria}
          />
          <g clipPath={`url(#retro-${uid})`}>
            <rect x="18" y="34" width="5" height="32" fill={corSecundaria} />
            <rect x="29.5" y="34" width="5" height="32" fill={corSecundaria} />
            <rect x="41" y="34" width="5" height="32" fill={corSecundaria} />
            <polygon points="8,36 56,24 56,36 8,48" fill={corSecundaria} />
          </g>
          <path
            d="M12 12 Q22 6 32 10 Q42 6 52 12 V34 C52 48 43 57 32 63 C21 57 12 48 12 34 Z"
            fill="none"
            stroke={corSecundaria}
            strokeWidth="3"
          />
          <text
            x="32"
            y="39"
            textAnchor="middle"
            fill={txtOnSecondary}
            fontSize="13.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            transform="rotate(-13 32 36)"
          >
            {code}
          </text>
        </g>
      )}

      {m === 7 && (
        <g>
          <defs>
            <clipPath id={`din-${uid}`}>
              <path d="M10 10 L32 5 L54 10 L52 38 C51 50 42 58 32 64 C22 58 13 50 12 38 Z" />
            </clipPath>
          </defs>
          <path
            d="M10 10 L32 5 L54 10 L52 38 C51 50 42 58 32 64 C22 58 13 50 12 38 Z"
            fill={corPrimaria}
          />
          <g clipPath={`url(#din-${uid})`}>
            <polygon points="32,5 56,5 56,64 16,64" fill={corSecundaria} opacity="0.28" />
            <polygon points="10,16 54,10 54,20 10,26" fill={corSecundaria} opacity="0.85" />
          </g>
          <path
            d="M10 10 L32 5 L54 10 L52 38 C51 50 42 58 32 64 C22 58 13 50 12 38 Z"
            fill="none"
            stroke={corSecundaria}
            strokeWidth="3.2"
          />
          <text
            x="32"
            y="43"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="16"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {code}
          </text>
        </g>
      )}

      {m === 8 && (
        <g>
          <defs>
            <clipPath id={`suico-${uid}`}>
              <path d="M12 14 Q22 8 32 14 Q42 8 52 14 V36 C52 50 43 59 32 64 C21 59 12 50 12 36 Z" />
            </clipPath>
          </defs>
          <path
            d="M12 14 Q22 8 32 14 Q42 8 52 14 V36 C52 50 43 59 32 64 C21 59 12 50 12 36 Z"
            fill={corPrimaria}
          />
          <g clipPath={`url(#suico-${uid})`}>
            <rect x="12" y="10" width="40" height="14" fill={corSecundaria} />
            <rect x="19" y="42" width="5" height="24" fill={corSecundaria} />
            <rect x="29.5" y="42" width="5" height="24" fill={corSecundaria} />
            <rect x="40" y="42" width="5" height="24" fill={corSecundaria} />
          </g>
          <path
            d="M12 14 Q22 8 32 14 Q42 8 52 14 V36 C52 50 43 59 32 64 C21 59 12 50 12 36 Z"
            fill="none"
            stroke={corSecundaria}
            strokeWidth="3"
          />
          <text x="32" y="21" textAnchor="middle" fill={txtOnSecondary} fontSize="9" fontWeight="900">
            ★ ★ ★
          </text>
          <text
            x="32"
            y="38"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="15"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {code}
          </text>
        </g>
      )}

      {m === 9 && (
        <g>
          <defs>
            <clipPath id={`oval-${uid}`}>
              <ellipse cx="32" cy="34" rx="22" ry="28" />
            </clipPath>
          </defs>
          <ellipse cx="32" cy="34" rx="22" ry="28" fill={corPrimaria} />
          <g clipPath={`url(#oval-${uid})`}>
            <rect x="15" y="6" width="5" height="56" fill={corSecundaria} opacity="0.85" />
            <rect x="25" y="6" width="5" height="56" fill={corSecundaria} opacity="0.85" />
            <rect x="35" y="6" width="5" height="56" fill={corSecundaria} opacity="0.85" />
            <rect x="45" y="6" width="5" height="56" fill={corSecundaria} opacity="0.85" />
            <rect x="10" y="23" width="44" height="22" fill={corPrimaria} />
          </g>
          <ellipse cx="32" cy="34" rx="22" ry="28" fill="none" stroke={corSecundaria} strokeWidth="3.2" />
          <text
            x="32"
            y="39"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="15"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {code}
          </text>
        </g>
      )}

      {m === 10 && (
        <g>
          <path
            d="M14 8 H50 V40 L32 62 L14 40 Z"
            fill={corPrimaria}
            stroke={corSecundaria}
            strokeWidth="3.2"
          />
          <text
            x="32"
            y="43"
            textAnchor="middle"
            fill={txtOnPrimary}
            fontSize="21"
            fontWeight="900"
            letterSpacing="-1"
            fontFamily="system-ui, sans-serif"
            transform="scale(0.88 1.25) translate(4.3 -7)"
          >
            {code}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * Estampa do patrocinador master na frente da camisa (SVG).
 */
function SponsorJerseyMark({
  patrocinadorId,
  corTexto,
}: {
  patrocinadorId: PatrocinadorId;
  corTexto: string;
}) {
  if (patrocinadorId === 'nenhum') return null;

  if (patrocinadorId === 'cola_coca') {
    return (
      <g transform="translate(100, 108)">
        <rect x="-36" y="-12" width="72" height="22" rx="11" fill="#C81E1E" opacity="0.92" />
        <text
          x="0"
          y="3"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="13.5"
          fontWeight="800"
          fontStyle="italic"
          fontFamily="Georgia, serif"
        >
          Cola-Coca
        </text>
      </g>
    );
  }

  if (patrocinadorId === 'mastercred') {
    return (
      <g transform="translate(100, 106)">
        <circle cx="-7" cy="-4" r="7.5" fill="#EB001B" />
        <circle cx="5" cy="-4" r="7.5" fill="#F79E1B" opacity="0.9" />
        <text
          x="0"
          y="13"
          textAnchor="middle"
          fill={corTexto}
          fontSize="9.5"
          fontWeight="900"
          letterSpacing="0.5"
          fontFamily="system-ui, sans-serif"
          stroke="rgba(0,0,0,0.45)"
          strokeWidth="0.6"
          paintOrder="stroke"
        >
          MasterCred
        </text>
      </g>
    );
  }

  if (patrocinadorId === 'banco_itauna') {
    return (
      <g transform="translate(100, 106)">
        <rect x="-35" y="-11" width="70" height="22" rx="4" fill="#1E3A8A" opacity="0.95" />
        <rect x="-30" y="-6.5" width="12" height="12" rx="2.5" fill="#F97316" />
        <text
          x="7"
          y="-1"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="7.2"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
        >
          BANCO
        </text>
        <text
          x="7"
          y="7"
          textAnchor="middle"
          fill="#FDBA74"
          fontSize="7.8"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
        >
          ITAÚNA
        </text>
      </g>
    );
  }

  if (patrocinadorId === 'caixa_forte') {
    return (
      <g transform="translate(100, 106)">
        <rect x="-38" y="-11" width="76" height="22" rx="4" fill="#1D4ED8" opacity="0.94" />
        <text
          x="0"
          y="3"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="9.5"
          fontWeight="900"
          letterSpacing="0.6"
          fontFamily="system-ui, sans-serif"
        >
          CAIXAFORTE
        </text>
      </g>
    );
  }

  if (patrocinadorId === 'guarana_amazonia') {
    return (
      <g transform="translate(100, 106)">
        <rect x="-36" y="-12" width="72" height="24" rx="10" fill="#14532D" stroke="#4ADE80" strokeWidth="1.2" />
        <circle cx="-24" cy="-2" r="3" fill="#EF4444" />
        <circle cx="-19" cy="1" r="2.6" fill="#EF4444" />
        <text
          x="5"
          y="-1"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="7.5"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
        >
          GUARANÁ
        </text>
        <text
          x="5"
          y="7.5"
          textAnchor="middle"
          fill="#86EFAC"
          fontSize="6.8"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
        >
          AMAZÔNIA
        </text>
      </g>
    );
  }

  return null;
}

/**
 * Arte do card de escolha do patrocinador (Aba 5).
 */
export function SponsorCardArt({ id }: { id: PatrocinadorId }) {
  if (id === 'nenhum') {
    return (
      <div className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl bg-white/5 border border-white/10">
        <svg viewBox="0 0 80 76" className="h-16 w-16" aria-hidden="true">
          <path
            d="M24 10 L32 8 Q40 16 48 8 L56 10 L72 24 L62 36 L56 32 V68 H24 V32 L18 36 L8 24 Z"
            fill="#E2E8F0"
            stroke="#94A3B8"
            strokeWidth="2"
          />
          <circle cx="40" cy="36" r="10" fill="none" stroke="#475569" strokeWidth="2.2" />
          <line x1="33" y1="43" x2="47" y2="29" stroke="#475569" strokeWidth="2.2" />
          <text x="40" y="57" textAnchor="middle" fill="#475569" fontSize="7.5" fontWeight="700">
            Sem marca
          </text>
        </svg>
      </div>
    );
  }

  if (id === 'cola_coca') {
    return (
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-red-700 shadow-lg ring-2 ring-red-400/40">
        <span className="font-serif italic font-black text-white text-sm tracking-tight drop-shadow">
          Cola-Coca
        </span>
      </div>
    );
  }

  if (id === 'mastercred') {
    return (
      <div className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl bg-slate-900/90 border border-white/10 px-1">
        <div className="flex items-center justify-center -space-x-3">
          <span className="h-8 w-8 rounded-full bg-[#EB001B]" />
          <span className="h-8 w-8 rounded-full bg-[#F79E1B]/90" />
        </div>
        <span className="mt-1.5 text-[10px] font-black text-white tracking-tight">MasterCred</span>
      </div>
    );
  }

  if (id === 'banco_itauna') {
    return (
      <div className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-2xl bg-[#172554] border border-blue-400/25 px-1.5 shadow-lg">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500 text-xs font-black text-white">
          I
        </span>
        <div className="text-center leading-none">
          <div className="text-[8px] font-black text-white">BANCO</div>
          <div className="text-[9px] font-black text-orange-300">ITAÚNA</div>
        </div>
      </div>
    );
  }

  if (id === 'caixa_forte') {
    return (
      <div className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-2xl bg-[#1D4ED8] border border-sky-300/30 px-1 shadow-lg">
        <span className="text-lg font-black text-amber-300 leading-none">❖</span>
        <span className="text-[9.5px] font-black text-white tracking-tight">CAIXAFORTE</span>
      </div>
    );
  }

  return (
    <div className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-700 to-green-950 border border-emerald-400/35 px-1 shadow-lg">
      <div className="flex gap-1 mb-0.5">
        <span className="h-2.5 w-2.5 rounded-full bg-red-500 ring-1 ring-white/50" />
        <span className="h-2.5 w-2.5 rounded-full bg-red-500 ring-1 ring-white/50" />
      </div>
      <span className="text-[9px] font-black text-white leading-tight">GUARANÁ</span>
      <span className="text-[8.5px] font-black text-emerald-300 leading-tight">AMAZÔNIA</span>
    </div>
  );
}

/**
 * Padrões SVG internos da camisa (8 formatos).
 */
function JerseyPatternSvg({
  formato,
  corSecundaria,
}: {
  formato: FormatoUniformeId;
  corSecundaria: string;
}) {
  if (formato === 'lisa') return null;

  if (formato === 'listrada_vertical') {
    return (
      <g>
        <rect x="48" y="16" width="14" height="170" fill={corSecundaria} />
        <rect x="76" y="16" width="14" height="170" fill={corSecundaria} />
        <rect x="104" y="16" width="14" height="170" fill={corSecundaria} />
        <rect x="132" y="16" width="14" height="170" fill={corSecundaria} />
      </g>
    );
  }

  if (formato === 'listrada_horizontal') {
    return (
      <g>
        {[40, 68, 96, 124, 152].map((y) => (
          <rect key={y} x="10" y={y} width="180" height="14" fill={corSecundaria} />
        ))}
      </g>
    );
  }

  if (formato === 'varias_listras') {
    return (
      <g>
        {[34, 48, 62, 76, 90, 104, 118, 132, 146, 160].map((y) => (
          <rect key={y} x="10" y={y} width="180" height="6" fill={corSecundaria} />
        ))}
      </g>
    );
  }

  if (formato === 'uma_listra') {
    return <rect x="10" y="76" width="180" height="24" fill={corSecundaria} />;
  }

  if (formato === 'meio_a_meio') {
    return <rect x="100" y="10" width="95" height="180" fill={corSecundaria} />;
  }

  if (formato === 'faixa_diagonal') {
    return <polygon points="34,175 132,20 156,20 58,175" fill={corSecundaria} />;
  }

  if (formato === 'listras_finas') {
    return (
      <g>
        {Array.from({ length: 16 }).map((_, idx) => (
          <rect
            key={idx}
            x={20 + idx * 10}
            y="14"
            width="2.5"
            height="172"
            fill={corSecundaria}
            opacity="0.88"
          />
        ))}
      </g>
    );
  }

  return null;
}

/**
 * Miniatura da camisa para os 8 cards da Aba 2 (Formato da camisa).
 */
export function JerseyMiniPreview({
  formato,
  corPrimaria,
  corSecundaria,
  corGola,
  className = 'h-24 w-24',
}: {
  formato: FormatoUniformeId;
  corPrimaria: string;
  corSecundaria: string;
  corGola: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const jerseyPath =
    'M66 22 L82 18 Q100 32 118 18 L134 22 L176 46 L160 84 L142 74 V172 H58 V74 L40 84 L24 46 Z';

  return (
    <svg viewBox="0 0 200 186" className={className} aria-hidden="true">
      <defs>
        <clipPath id={`jmini-${uid}`}>
          <path d={jerseyPath} />
        </clipPath>
        <linearGradient id={`jshade-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgba(0,0,0,0.28)" />
          <stop offset="22%" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0.12)" />
          <stop offset="78%" stopColor="rgba(0,0,0,0.06)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.32)" />
        </linearGradient>
      </defs>

      <path d={jerseyPath} fill={corPrimaria} />
      <g clipPath={`url(#jmini-${uid})`}>
        <JerseyPatternSvg formato={formato} corSecundaria={corSecundaria} />
        <rect x="0" y="0" width="200" height="190" fill={`url(#jshade-${uid})`} />
      </g>

      {/* Gola */}
      <path
        d="M80 18 Q100 38 120 18"
        fill="none"
        stroke={corGola}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      {/* Punhos das mangas */}
      <line x1="25" y1="50" x2="41" y2="83" stroke={corGola} strokeWidth="5" strokeLinecap="round" />
      <line x1="175" y1="50" x2="159" y2="83" stroke={corGola} strokeWidth="5" strokeLinecap="round" />
      {/* Contorno sutil */}
      <path d={jerseyPath} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Prévia completa do uniforme (Camisa + Calção + Escudo + Patrocinador) exibida à esquerda em todas as 5 abas.
 */
export function FullKitPreview({
  formato,
  escudoModelo,
  sigla,
  corPrimaria,
  corSecundaria,
  corGola,
  corCalcao,
  patrocinadorId,
  className = 'h-[225px] w-[176px] sm:h-[246px] sm:w-[192px] drop-shadow-[0_14px_24px_rgba(0,0,0,0.55)]',
}: {
  formato: FormatoUniformeId;
  escudoModelo: number;
  sigla: string;
  corPrimaria: string;
  corSecundaria: string;
  corGola: string;
  corCalcao: string;
  patrocinadorId: PatrocinadorId;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const jerseyPath =
    'M64 20 L80 15 Q100 32 120 15 L136 20 L180 46 L163 86 L144 76 V174 H56 V76 L37 86 L20 46 Z';
  const shortsPath = 'M58 182 H142 L152 260 H108 L100 226 L92 260 H48 Z';
  const txtOnPrimary = corEhClara(corPrimaria) ? '#0F172A' : '#FFFFFF';

  return (
    <svg viewBox="0 0 200 272" className={className} aria-hidden="true">
      <defs>
        <clipPath id={`jfull-${uid}`}>
          <path d={jerseyPath} />
        </clipPath>
        <clipPath id={`sfull-${uid}`}>
          <path d={shortsPath} />
        </clipPath>
        <linearGradient id={`shade-j-${uid}`} x1="0" y1="0" x2="1" y2="0.15">
          <stop offset="0%" stopColor="rgba(0,0,0,0.34)" />
          <stop offset="25%" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0.14)" />
          <stop offset="78%" stopColor="rgba(0,0,0,0.08)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.36)" />
        </linearGradient>
        <linearGradient id={`shade-s-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgba(0,0,0,0.3)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0.1)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.32)" />
        </linearGradient>
      </defs>

      {/* Interior da gola */}
      <path d="M80 15 Q100 32 120 15 Q100 10 80 15 Z" fill="#0B171D" />

      {/* Camisa base + padrão + sombreamento */}
      <path d={jerseyPath} fill={corPrimaria} />
      <g clipPath={`url(#jfull-${uid})`}>
        <JerseyPatternSvg formato={formato} corSecundaria={corSecundaria} />
        {/* Friso lateral */}
        <rect x="56" y="76" width="4" height="98" fill={corGola} opacity="0.8" />
        <rect x="140" y="76" width="4" height="98" fill={corGola} opacity="0.8" />
        <rect x="0" y="0" width="200" height="180" fill={`url(#shade-j-${uid})`} />
      </g>

      {/* Gola e punhos */}
      <path
        d="M79 16 Q100 39 121 16"
        fill="none"
        stroke={corGola}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <line x1="21" y1="50" x2="38" y2="85" stroke={corGola} strokeWidth="5.5" strokeLinecap="round" />
      <line x1="179" y1="50" x2="162" y2="85" stroke={corGola} strokeWidth="5.5" strokeLinecap="round" />
      <path d={jerseyPath} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />

      {/* Escudo no peito esquerdo */}
      <g transform="translate(114, 48) scale(0.36)">
        <TeamCrestSvg
          modelo={escudoModelo}
          sigla={sigla}
          corPrimaria={corPrimaria}
          corSecundaria={corSecundaria}
          className="h-[68px] w-[64px]"
        />
      </g>

      {/* Patrocinador Master */}
      <SponsorJerseyMark patrocinadorId={patrocinadorId} corTexto={txtOnPrimary} />

      {/* Calção */}
      <path d={shortsPath} fill={corCalcao} />
      <g clipPath={`url(#sfull-${uid})`}>
        <line x1="57" y1="182" x2="47" y2="260" stroke={corGola} strokeWidth="5" />
        <line x1="143" y1="182" x2="153" y2="260" stroke={corGola} strokeWidth="5" />
        <line x1="48" y1="258" x2="92" y2="258" stroke={corGola} strokeWidth="3.5" />
        <line x1="108" y1="258" x2="152" y2="258" stroke={corGola} strokeWidth="3.5" />
        <rect x="44" y="180" width="112" height="84" fill={`url(#shade-s-${uid})`} />
      </g>
      <path d={shortsPath} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1.4" />

      {/* Escudo na perna do calção */}
      <g transform="translate(55, 224) scale(0.28)">
        <TeamCrestSvg
          modelo={escudoModelo}
          sigla={sigla}
          corPrimaria={corPrimaria}
          corSecundaria={corSecundaria}
          className="h-[68px] w-[64px]"
        />
      </g>
    </svg>
  );
}
