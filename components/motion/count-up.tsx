"use client"

import { useEffect, useRef, useState } from "react"
import { animate, useReducedMotion } from "motion/react"

/** Número que sobe até o valor final. Sem movimento quando o sistema pede para reduzir. */
export function CountUp({ value, decimals = 0, className }: { value: number; decimals?: number; className?: string }) {
  const reduzir = useReducedMotion()
  const [atual, setAtual] = useState(reduzir ? value : 0)
  const ref = useRef(0)

  useEffect(() => {
    if (reduzir) {
      setAtual(value)
      return
    }
    const controle = animate(ref.current, value, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        ref.current = v
        setAtual(v)
      },
    })
    return () => controle.stop()
  }, [value, reduzir])

  return <span className={className}>{atual.toLocaleString("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</span>
}
