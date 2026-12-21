"use client"

import { useState } from "react"
import { Copy, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { relatorioCompleto, type ProjetoRelatorio } from "@/lib/relatorio-diagnostico"

/** Baixa (.txt) ou copia o relatório completo da leitura de um projeto, sem truncar. */
export function BaixarRelatorio({ projeto }: { projeto: ProjetoRelatorio }) {
  const [copiado, setCopiado] = useState(false)
  const texto = () => relatorioCompleto([projeto], `Relatório de leitura — ${projeto.name ?? projeto.id}`)

  function baixar() {
    const url = URL.createObjectURL(new Blob([`﻿${texto()}`], { type: "text/plain;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `geomark-relatorio-${projeto.id}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function copiar() {
    await navigator.clipboard.writeText(texto())
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" onClick={baixar}><Download /> Baixar relatório</Button>
      <Button type="button" size="sm" variant="ghost" onClick={copiar}><Copy /> {copiado ? "Copiado" : "Copiar tudo"}</Button>
    </div>
  )
}
