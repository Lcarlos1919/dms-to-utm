'use client';

import LiquidChrome from './LiquidChrome';
import { useRef, type CSSProperties, type ReactNode } from 'react';

/**
 * ReflectiveCard (estilo React Bits) sem vídeo/webcam: acabamento metálico com gradientes CSS
 * e brilho que segue o ponteiro. Zero requisições extras e sem WebGL, leve para o menu lateral.
 * `videoSrc` e `webcam` ficam fora de propósito: no app não há vídeo e o custo não compensa.
 */
interface ReflectiveCardProps {
  name: string;
  role?: string;
  tint?: string;
  metalness?: number;
  roughness?: number;
  blurStrength?: number;
  shine?: number;
  glare?: number;
  className?: string;
  children?: ReactNode;
  badge?: ReactNode;
}

export default function ReflectiveCard({
  name, role, tint = '#ffffff', metalness = 1, roughness = 0.3, blurStrength = 6, shine = 1, glare = 0.5, className, children, badge
}: ReflectiveCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty('--ry', `${((e.clientY - r.top) / r.height) * 100}%`);
  };
  const style = {
    '--rx': '30%', '--ry': '0%',
    '--tint': tint,
    '--metal': metalness, '--rough': roughness, '--shine': shine, '--glare': glare,
    backdropFilter: `blur(${blurStrength}px)`,
    background:
      `radial-gradient(120% 90% at var(--rx) var(--ry), color-mix(in oklab, var(--tint) calc(var(--glare) * 30%), transparent), transparent 55%),` +
      `linear-gradient(135deg, rgb(255 255 255 / ${0.1 * metalness}) 0%, rgb(255 255 255 / 0.02) 40%, rgb(255 255 255 / ${0.08 * metalness}) 100%),` +
      `linear-gradient(180deg, rgb(22 24 22), rgb(10 11 10))`
  } as CSSProperties;
  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      className={`relative overflow-hidden rounded-xl border border-white/15 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_8px_24px_-12px_rgb(0_0_0/0.8)] ${className ?? ''}`}
      style={style}
    >
      {/* fundo LiquidChrome (React Bits) suavizado por um véu escuro para manter o texto legível */}
      <LiquidChrome color="#ffffff" speed={0.2} amplitude={0.3} detail={4} thickness={1} interactive />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/70" />
      {/* faixa de brilho, só decorativa e desligada com reduced-motion */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-y-4 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent motion-safe:animate-[reflect-sweep_6s_ease-in-out_infinite] motion-reduce:hidden"
        style={{ opacity: shine * (1 - roughness * 0.5) }}
      />
      <div className="relative z-[1] space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">{name}</p>
            {role ? <p className="mt-0.5 text-xs text-white/60">{role}</p> : null}
          </div>
          {badge}
        </div>
        {children}
      </div>
    </div>
  );
}
