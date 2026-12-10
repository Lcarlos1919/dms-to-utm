"use client"

import { motion, useReducedMotion } from "framer-motion"

/**
 * Entrada suave a cada navegação no painel (o template remonta em toda troca de rota):
 * a página nova surge com leve subida. Com prefers-reduced-motion, sem animação.
 */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion()
  if (reduce) return <>{children}</>
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}
