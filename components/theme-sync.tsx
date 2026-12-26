"use client"

import { useEffect } from "react"
import { useTheme } from "next-themes"

/** Se este navegador ainda não tem tema salvo, usa o que está na conta (vale em qualquer aparelho). */
export function ThemeSync({ tema }: { tema: "light" | "dark" | "system" }) {
  const { setTheme } = useTheme()
  useEffect(() => {
    try {
      if (!localStorage.getItem("geomark-theme")) setTheme(tema)
    } catch {
      // sem acesso ao armazenamento local: mantém o padrão
    }
  }, [tema, setTheme])
  return null
}
