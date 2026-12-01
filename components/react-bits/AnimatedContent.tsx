"use client"

/**
 * AnimatedContent — adaptado do React Bits (TS-TW) para `motion/react`.
 * O original usa GSAP + ScrollTrigger; esta versão mantém o subconjunto de props
 * usado na landing (distance, direction, reverse, duration, delay, scale, blur,
 * threshold, once) sem adicionar GSAP como dependência.
 * Com prefers-reduced-motion, renderiza o estado final sem animação.
 */
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react"
import type { ReactNode } from "react"

export interface AnimatedContentProps extends Omit<HTMLMotionProps<"div">, "initial" | "whileInView" | "children"> {
  children?: ReactNode
  distance?: number
  direction?: "vertical" | "horizontal"
  reverse?: boolean
  duration?: number
  delay?: number
  initialOpacity?: number
  scale?: number
  blur?: number
  threshold?: number
  once?: boolean
}

export default function AnimatedContent({
  children,
  distance = 40,
  direction = "vertical",
  reverse = false,
  duration = 0.8,
  delay = 0,
  initialOpacity = 0,
  scale = 1,
  blur = 0,
  threshold = 0.1,
  once = true,
  ...rest
}: AnimatedContentProps) {
  const reduce = useReducedMotion()

  if (reduce) {
    return <motion.div {...rest}>{children}</motion.div>
  }

  const offset = reverse ? -distance : distance
  const from = {
    opacity: initialOpacity,
    x: direction === "horizontal" ? offset : 0,
    y: direction === "vertical" ? offset : 0,
    scale,
    filter: blur ? `blur(${blur}px)` : "blur(0px)",
  }

  return (
    <motion.div
      initial={from}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1, filter: "blur(0px)" }}
      viewport={{ once, amount: threshold }}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </motion.div>
  )
}
