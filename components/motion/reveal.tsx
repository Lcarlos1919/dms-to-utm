"use client"

import type { ReactNode } from "react"
import { motion, useReducedMotion } from "motion/react"

const ease = [0.22, 1, 0.36, 1] as const

/** Entrada suave (sobe e aparece). Respeita "reduzir movimento" do sistema. */
export function Reveal({ children, delay = 0, className, y = 12 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  const reduzir = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduzir ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease }}
    >
      {children}
    </motion.div>
  )
}

/** Lista com entrada escalonada: cada filho aparece logo depois do anterior. */
export function Stagger({ children, className, step = 0.05 }: { children: ReactNode; className?: string; step?: number }) {
  const reduzir = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduzir ? false : "oculto"}
      animate="visivel"
      variants={{ oculto: {}, visivel: { transition: { staggerChildren: step } } }}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={{ oculto: { opacity: 0, y: 10 }, visivel: { opacity: 1, y: 0, transition: { duration: 0.4, ease } } }}
    >
      {children}
    </motion.div>
  )
}
