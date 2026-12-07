'use client';

import { motion, useSpring, useTransform, type MotionValue } from 'motion/react';
import { useEffect } from 'react';

/** Counter (odômetro, estilo React Bits). Cada dígito rola por uma coluna 0-9. Sem fonte fixa: herda do contexto. */
interface CounterProps {
  value: number;
  fontSize?: number;
  fontWeight?: number;
  className?: string;
  /** rótulo acessível lido por leitores de tela */
  label?: string;
}

function Digit({ place, value, h }: { place: number; value: number; h: number }) {
  const target = Math.floor(value / place);
  const y = useSpring(target, { stiffness: 120, damping: 20, mass: 0.6 });
  useEffect(() => { y.set(target); }, [target, y]);
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: '0.62em', height: h, overflow: 'hidden' }}>
      {Array.from({ length: 10 }, (_, n) => <Num key={n} n={n} y={y} h={h} />)}
    </span>
  );
}

function Num({ n, y, h }: { n: number; y: MotionValue<number>; h: number }) {
  const off = useTransform(y, (latest) => {
    const f = latest % 10;
    let d = n - f;
    if (d > 5) d -= 10;
    if (d < -5) d += 10;
    return d * h;
  });
  return <motion.span style={{ y: off, position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{n}</motion.span>;
}

export default function Counter({ value, fontSize = 20, fontWeight = 600, className, label }: CounterProps) {
  const h = Math.round(fontSize * 1.2);
  const places = Math.max(1, String(Math.max(0, Math.floor(value))).length);
  return (
    <span
      role="img"
      aria-label={label ?? String(value)}
      className={className}
      style={{ display: 'inline-flex', fontSize, fontWeight, lineHeight: `${h}px`, fontVariantNumeric: 'tabular-nums' }}
    >
      {Array.from({ length: places }, (_, i) => <Digit key={places - i} place={10 ** (places - 1 - i)} value={value} h={h} />)}
    </span>
  );
}
