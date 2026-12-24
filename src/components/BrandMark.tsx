import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { APP_CONFIG } from '../config/appConfig';
import type { Clube, PosicaoDetalhada } from '../engine';

export function BrandShield({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const { logo, name } = APP_CONFIG;
  const dims =
    size === 'sm'
      ? 'h-8 w-8'
      : size === 'lg'
        ? 'h-12 w-12'
        : size === 'xl'
          ? 'h-14 w-14'
          : 'h-9 w-9 sm:h-10 sm:w-10';

  return (
    <motion.div
      whileHover={{ rotate: -4, scale: 1.05 }}
      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
      className={`relative flex shrink-0 items-center justify-center ${dims} ${className}`}
      aria-label={logo.ariaLabel}
    >
      <img
        src={logo.imageUrl}
        alt={name}
        decoding="async"
        className="h-full w-full object-contain drop-shadow-[0_4px_12px_rgba(22,163,74,0.35)]"
      />
    </motion.div>
  );
}

export function BrandMark({
  compact = false,
  subtitle,
  size = 'md',
}: {
  compact?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const { name, tagline } = APP_CONFIG;
  const sub = subtitle ?? tagline;
  return (
    <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 select-none">
      <BrandShield size={size} />
      <div className="leading-tight min-w-0">
        <div
          className={`truncate font-black tracking-tight text-white ${
            size === 'lg' ? 'text-xl sm:text-2xl' : 'text-sm xs:text-base sm:text-lg'
          }`}
        >
          {name}
        </div>
        {!compact && (
          <div className="hidden sm:block truncate text-[11px] font-medium text-emerald-300/80">
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Escudo do clube vindo da tabela `clubes` (`url_escudo`), com fallback seguro caso a imagem falhe.
 */
export function ClubBadge({
  clube,
  size = 'md',
}: {
  clube?: Clube;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [imgErro, setImgErro] = useState(false);

  useEffect(() => {
    setImgErro(false);
  }, [clube?.urlEscudo]);

  const dims =
    size === 'xs'
      ? 'h-5 w-5 text-[8px]'
      : size === 'sm'
        ? 'h-7 w-7 text-[9px]'
        : size === 'lg'
          ? 'h-11 w-11 text-xs'
          : 'h-8 w-8 text-[10px]';

  if (clube?.urlEscudo && !imgErro) {
    return (
      <span
        title={clube.nome}
        className={`relative inline-flex shrink-0 items-center justify-center rounded-lg bg-white/95 p-0.5 shadow-sm ring-1 ring-white/20 overflow-hidden select-none ${dims}`}
      >
        <img
          src={clube.urlEscudo}
          alt={clube.nome}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgErro(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  const primary = clube?.corPrimaria ?? '#16A34A';
  const secondary = clube?.corSecundaria ?? '#F8FAFC';
  const sigla = clube?.sigla ?? '---';

  return (
    <span
      title={clube?.nome}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-lg font-black tracking-tighter shadow-sm ring-1 ring-white/20 overflow-hidden select-none ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${primary} 55%, ${secondary} 55%)`,
      }}
    >
      <span className="rounded px-0.5 py-px bg-black/55 text-white leading-none backdrop-blur-[1px]">
        {sigla}
      </span>
    </span>
  );
}

function iniciaisNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return partes[0]!.slice(0, 2).toUpperCase();
  return `${partes[0]![0] ?? ''}${partes[partes.length - 1]![0] ?? ''}`.toUpperCase();
}

/**
 * Foto do jogador ou técnico vinda da tabela `jogadores` (`url_foto`), com escudo do clube opcional no canto.
 */
export function PersonAvatar({
  nome,
  urlFoto,
  clube,
  size = 'md',
}: {
  nome: string;
  urlFoto?: string | null;
  clube?: Clube;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [imgErro, setImgErro] = useState(false);

  useEffect(() => {
    setImgErro(false);
  }, [urlFoto]);

  const boxDims =
    size === 'xs'
      ? 'h-7 w-7 text-[9px]'
      : size === 'sm'
        ? 'h-8 w-8 text-[10px]'
        : size === 'lg'
          ? 'h-12 w-12 text-xs'
          : size === 'xl'
            ? 'h-14 w-14 sm:h-16 sm:w-16 text-sm sm:text-base'
            : 'h-9 w-9 sm:h-10 sm:w-10 text-xs';

  const shieldDims =
    size === 'xs'
      ? 'h-3.5 w-3.5'
      : size === 'sm'
        ? 'h-4 w-4'
        : size === 'xl'
          ? 'h-5 w-5 sm:h-6 sm:w-6'
          : 'h-4 w-4 sm:h-4.5 sm:w-4.5';

  return (
    <div className="relative inline-flex shrink-0 select-none">
      <div
        className={`flex items-center justify-center rounded-full bg-slate-800 ring-2 ring-white/20 overflow-hidden shadow-md ${boxDims}`}
      >
        {urlFoto && !imgErro ? (
          <img
            src={urlFoto}
            alt={nome}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgErro(true)}
            className="h-full w-full object-cover object-top bg-slate-800"
          />
        ) : (
          <span className="font-black text-emerald-200 tracking-tight">
            {iniciaisNome(nome)}
          </span>
        )}
      </div>

      {clube?.urlEscudo && (
        <span
          title={clube.nome}
          className={`absolute -bottom-0.5 -right-1 flex items-center justify-center rounded-full bg-white p-0.5 shadow ring-1 ring-slate-900 ${shieldDims}`}
        >
          <img
            src={clube.urlEscudo}
            alt={clube.nome}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </span>
      )}
    </div>
  );
}

const POS_STYLES: Record<PosicaoDetalhada | 'TEC', string> = {
  GOL: 'bg-amber-500/20 text-amber-300 ring-amber-400/40',
  DEF: 'bg-sky-500/20 text-sky-300 ring-sky-400/40',
  LAT: 'bg-cyan-500/20 text-cyan-300 ring-cyan-400/40',
  ZAG: 'bg-indigo-500/20 text-indigo-300 ring-indigo-400/40',
  VOL: 'bg-teal-500/20 text-teal-300 ring-teal-400/40',
  MEI: 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40',
  ATA: 'bg-orange-500/20 text-orange-300 ring-orange-400/40',
  TEC: 'bg-purple-500/20 text-purple-300 ring-purple-400/40',
};

export function PosicaoBadge({ pos }: { pos: PosicaoDetalhada | 'TEC' }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ring-1 ${POS_STYLES[pos]}`}
    >
      {pos}
    </span>
  );
}

export function VariacaoBadge({ valor }: { valor: number }) {
  if (Math.abs(valor) < 0.005) {
    return (
      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-800/70 tabular-nums">
        0,00
      </span>
    );
  }
  const positivo = valor > 0;
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
        positivo
          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
          : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/30'
      }`}
    >
      {positivo ? '▲ +' : '▼ '}
      {valor.toFixed(2).replace('.', ',')}
    </span>
  );
}
