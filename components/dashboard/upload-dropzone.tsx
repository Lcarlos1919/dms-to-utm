"use client"

import { useEffect, useRef, useState, type DragEvent, type FormEvent, type RefObject } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { AlertCircle, Upload, FileText, FileUp, Loader2, X } from "lucide-react"
import { DashboardCard } from "@/components/dashboard/dashboard-card"
import { Badge } from "@/components/ui/badge"
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { finalizarEnvioCoordenadas, prepararEnvioCoordenadas } from "@/app/dashboard/novo/actions"
import { useSupabase } from "@/lib/supabase/client"
import { prepararPdf } from "@/lib/pdf/compactar"

const MAX_SIZE = 50 * 1024 * 1024

type Stage = "idle" | "creating" | "uploading" | "verifying" | "done" | "error"
type MemorialType = "coordenadas" | "azimute"
type UploadTarget = "memorial" | "planta"

type PdfUploadFieldProps = {
  fieldId: string
  label: string
  title: string
  file: File | null
  inputRef: RefObject<HTMLInputElement | null>
  dragging: boolean
  busy: boolean
  onSelect: (file: File | undefined) => void
  onRemove: () => void
  onDragOver: (event: DragEvent<HTMLButtonElement>) => void
  onDragLeave: () => void
  onDrop: (event: DragEvent<HTMLButtonElement>) => void
}

function PdfUploadField({
  fieldId,
  label,
  title,
  file,
  inputRef,
  dragging,
  busy,
  onSelect,
  onRemove,
  onDragOver,
  onDragLeave,
  onDrop,
}: PdfUploadFieldProps) {
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={fieldId} className="text-muted-foreground">{label}</FieldLabel>
      <DashboardCard>
        <button
          type="button"
          data-upload-card
          onClick={() => inputRef.current?.click()}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          disabled={busy}
          className={cn(
            "flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-not-allowed disabled:opacity-60 sm:p-12",
            file && "border-primary/50",
            dragging ? "scale-[1.01] border-primary bg-primary/10" : "border-border bg-card/40 hover:border-primary/40 hover:bg-primary/[0.04]",
          )}
        >
          <span className={cn("flex size-14 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/25 transition-transform", dragging && "-translate-y-1")}><FileUp className="size-7 text-primary" aria-hidden="true" /></span>
          <span className="font-medium text-foreground">{title}</span>
          <span className="text-sm text-muted-foreground">
            {file ? "Clique para trocar o arquivo" : "ou clique para selecionar · PDF até 50 MB"}
          </span>
        </button>
      </DashboardCard>
      <Input
        ref={inputRef}
        id={fieldId}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        aria-label={label}
        disabled={busy}
        onChange={(event) => onSelect(event.target.files?.[0])}
      />

      {file && (
        <DashboardCard>
          <div className="flex items-center gap-3 px-4 py-3">
            <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm text-foreground">{file.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
            {!busy && (
              <button
                type="button"
                onClick={onRemove}
                className="-m-2 shrink-0 rounded-md p-2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`Remover ${label.toLowerCase()}`}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </DashboardCard>
      )}
    </Field>
  )
}

const stageProgress: Record<Stage, number> = { idle: 0, creating: 25, uploading: 65, verifying: 90, done: 100, error: 0 }
const stageLabel: Record<Stage, string> = {
  idle: "",
  creating: "Criando projeto...",
  uploading: "Enviando PDF...",
  verifying: "Lendo e posicionando o memorial...",
  done: "Concluído! Redirecionando...",
  error: "",
}

async function cancelPendingAzimuteUpload(projectId: string) {
  await fetch("/api/projetos/azimute", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ projectId }),
  }).catch(() => null)
}

export function UploadDropzone({
  canUseAzimute,
  canCreateCoordinates,
}: {
  canUseAzimute: boolean
  canCreateCoordinates: boolean
}) {
  const router = useRouter()
  const supabase = useSupabase()
  const memorialInputRef = useRef<HTMLInputElement>(null)
  const plantaInputRef = useRef<HTMLInputElement>(null)
  const [memorialFile, setMemorialFile] = useState<File | null>(null)
  const [plantaFile, setPlantaFile] = useState<File | null>(null)
  const [name, setName] = useState("")
  const [memorialType, setMemorialType] = useState<MemorialType>("coordenadas")
  const [draggingTarget, setDraggingTarget] = useState<UploadTarget | null>(null)
  const [stage, setStage] = useState<Stage>("idle")
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [limitReached, setLimitReached] = useState(false)

  const [preparando, setPreparando] = useState<string | null>(null)
  const busy = preparando !== null || stage === "creating" || stage === "uploading" || stage === "verifying" || stage === "done"

  async function selectPdf(selected: File | undefined, target: UploadTarget) {
    setError(null)
    setSuccessMessage(null)
    setLimitReached(false)
    if (!selected) return
    // Alguns navegadores/Windows entregam type vazio para PDFs: a extensão basta no cliente (o servidor valida o conteúdo).
    const pareceImagem = selected.type.startsWith("image/")
    if ((selected.type && selected.type !== "application/pdf") || !selected.name.toLowerCase().endsWith(".pdf")) {
      setError(
        pareceImagem
          ? "Isto é uma imagem. Envie o memorial em PDF (se for foto ou escaneado, salve como PDF antes)."
          : "Envie um arquivo PDF.",
      )
      return
    }
    if (selected.size === 0) {
      setError("O arquivo está vazio. Escolha outro PDF.")
      return
    }
    if (selected.size > MAX_SIZE) {
      setError(`O arquivo tem ${(selected.size / 1024 / 1024).toFixed(1)} MB e o máximo é 50 MB.`)
      return
    }

    setPreparando("Verificando segurança do arquivo...")
    const preparado = await prepararPdf(selected, {
      progresso: (etapa, fracao) =>
        setPreparando(etapa === "verificando" ? "Verificando segurança do arquivo..." : `Compactando o PDF... ${Math.round((fracao ?? 0) * 100)}%`),
    }).catch(() => ({ ok: false as const, erro: "Não foi possível verificar o arquivo. Tente de novo." }))
    setPreparando(null)
    if (!preparado.ok) {
      setError(preparado.erro)
      return
    }
    if (preparado.compactado) {
      setSuccessMessage(`Arquivo verificado e compactado: ${(preparado.tamanhoOriginal / 1024 / 1024).toFixed(1)} MB → ${(preparado.file.size / 1024 / 1024).toFixed(1)} MB.`)
    }

    if (target === "memorial") {
      setMemorialFile(preparado.file)
      if (!name) setName(selected.name.replace(/\.pdf$/i, ""))
    } else {
      setPlantaFile(preparado.file)
    }
  }

  // Soltar em qualquer lugar da tela: overlay em tela cheia enquanto arrasta um arquivo.
  const [arrastandoTela, setArrastandoTela] = useState(false)
  const soltarRef = useRef<(files: File[]) => void>(() => {})
  const tratarSoltura = (files: File[]) => {
    if (busy || !canCreateCoordinates || files.length === 0) return
    const dois = memorialType === "azimute" && files.length > 1
    // Azimute: memorial já escolhido e planta vazia → o arquivo vai para a planta.
    const alvo: UploadTarget = memorialType === "azimute" && memorialFile && !plantaFile ? "planta" : "memorial"
    void selectPdf(files[0], alvo)
    if (dois) void selectPdf(files[1], "planta")
  }
  useEffect(() => { soltarRef.current = tratarSoltura })
  useEffect(() => {
    let profundidade = 0
    const temArquivo = (e: globalThis.DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files")
    const entrar = (e: globalThis.DragEvent) => { if (!temArquivo(e)) return; profundidade++; setArrastandoTela(true) }
    const sair = (e: globalThis.DragEvent) => { if (!temArquivo(e)) return; profundidade = Math.max(0, profundidade - 1); if (profundidade === 0) setArrastandoTela(false) }
    const sobre = (e: globalThis.DragEvent) => { if (temArquivo(e)) e.preventDefault() }
    const soltar = (e: globalThis.DragEvent) => {
      if (!temArquivo(e)) return
      e.preventDefault()
      profundidade = 0
      setArrastandoTela(false)
      setDraggingTarget(null)
      // Os cards já tratam o próprio drop; aqui só o que caiu fora deles.
      if ((e.target as HTMLElement | null)?.closest?.("[data-upload-card]")) return
      soltarRef.current(Array.from(e.dataTransfer?.files ?? []))
    }
    window.addEventListener("dragenter", entrar)
    window.addEventListener("dragleave", sair)
    window.addEventListener("dragover", sobre)
    window.addEventListener("drop", soltar)
    return () => {
      window.removeEventListener("dragenter", entrar)
      window.removeEventListener("dragleave", sair)
      window.removeEventListener("dragover", sobre)
      window.removeEventListener("drop", soltar)
    }
  }, [])

  function removePdf(target: UploadTarget) {
    setError(null)
    setLimitReached(false)
    if (target === "memorial") {
      setMemorialFile(null)
      if (memorialInputRef.current) memorialInputRef.current.value = ""
    } else {
      setPlantaFile(null)
      if (plantaInputRef.current) plantaInputRef.current.value = ""
    }
    setSuccessMessage(null)
  }

  function handleDragOver(event: DragEvent<HTMLButtonElement>, target: UploadTarget) {
    event.preventDefault()
    setDraggingTarget(target)
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>, target: UploadTarget) {
    event.preventDefault()
    setDraggingTarget(null)
    selectPdf(event.dataTransfer.files[0], target)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !memorialFile || !name.trim()) return
    if (!canCreateCoordinates) return
    if (memorialType === "azimute" && (!canUseAzimute || !plantaFile)) return

    setError(null)
    setSuccessMessage(null)
    setLimitReached(false)
    setStage("creating")

    if (memorialType === "coordenadas") {
      setStage("uploading")
      try {
        // Envio direto ao storage por URL assinada: sem o teto de 4 MB do Server Action.
        const preparado = await prepararEnvioCoordenadas({ name, fileName: memorialFile.name, size: memorialFile.size })
        if (!preparado.ok) {
          setStage("error")
          setError(preparado.error)
          setLimitReached(Boolean(preparado.limitReached))
          return
        }
        const envio = await supabase.storage.from("memoriais").uploadToSignedUrl(preparado.path, preparado.token, memorialFile, { contentType: "application/pdf" })
        if (envio.error) {
          setStage("error")
          setError("Não foi possível enviar o PDF. Verifique a conexão e tente novamente.")
          return
        }
        setStage("verifying")
        const created = await finalizarEnvioCoordenadas({ projectId: preparado.projectId, name, fileName: preparado.fileName })
        if (!created.ok) {
          setStage("error")
          setError(created.error)
          setLimitReached(Boolean(created.limitReached))
          return
        }

        setStage("done")
        router.push(`/dashboard/projeto/${created.projectId}`)
      } catch {
        setStage("error")
        setError("Não foi possível criar o projeto. Tente novamente.")
      }
      return
    }

    if (!canUseAzimute || !plantaFile) return

    let preparedProjectId: string | null = null
    try {
      const prepareResponse = await fetch("/api/projetos/azimute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "prepare",
          memorial_type: "azimute",
          name,
          memorial: { name: memorialFile.name, type: memorialFile.type, size: memorialFile.size },
          planta: { name: plantaFile.name, type: plantaFile.type, size: plantaFile.size },
        }),
      })
      const preparation = await prepareResponse.json().catch(() => null) as {
        ok?: boolean
        projectId?: string
        memorial?: { path: string; token: string; fileName: string }
        planta?: { path: string; token: string; fileName: string }
        erro?: { mensagem?: string }
      } | null
      if (!prepareResponse.ok || !preparation?.ok || !preparation.projectId || !preparation.memorial || !preparation.planta) {
        setStage("error")
        setError(preparation?.erro?.mensagem ?? "Não foi possível preparar o envio dos arquivos.")
        return
      }
      preparedProjectId = preparation.projectId

      setStage("uploading")
      const [memorialUpload, plantaUpload] = await Promise.all([
        supabase.storage.from("memoriais").uploadToSignedUrl(
          preparation.memorial.path,
          preparation.memorial.token,
          memorialFile,
          { contentType: "application/pdf" },
        ),
        supabase.storage.from("memoriais").uploadToSignedUrl(
          preparation.planta.path,
          preparation.planta.token,
          plantaFile,
          { contentType: "application/pdf" },
        ),
      ])
      if (memorialUpload.error || plantaUpload.error) {
        await cancelPendingAzimuteUpload(preparedProjectId)
        preparedProjectId = null
        setStage("error")
        setError(memorialUpload.error
          ? "Não foi possível enviar o memorial descritivo."
          : "Não foi possível enviar a planta do lote.")
        return
      }

      setStage("verifying")
      const finalizeResponse = await fetch("/api/projetos/azimute", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "finalize",
          memorial_type: "azimute",
          projectId: preparedProjectId,
          name,
          memorialFileName: preparation.memorial.fileName,
          plantaFileName: preparation.planta.fileName,
        }),
      })
      const finalized = await finalizeResponse.json().catch(() => null) as {
        ok?: boolean
        erro?: { mensagem?: string }
      } | null
      if (!finalizeResponse.ok || !finalized?.ok) {
        await cancelPendingAzimuteUpload(preparedProjectId)
        preparedProjectId = null
        setStage("error")
        setError(finalized?.erro?.mensagem ?? "Não foi possível validar os arquivos enviados.")
        return
      }

      const createdProjectId = preparedProjectId
      preparedProjectId = null
      setStage("done")
      router.push(`/dashboard/projeto/${createdProjectId}`)
    } catch {
      if (preparedProjectId) await cancelPendingAzimuteUpload(preparedProjectId)
      setStage("error")
      setError("Não foi possível enviar os arquivos. Tente novamente.")
    }
  }

  function changeMemorialType(value: string) {
    if (value !== "coordenadas" && value !== "azimute") return
    setMemorialType(value)
    setError(null)
    setSuccessMessage(null)
    setLimitReached(false)
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-6">
      {arrastandoTela && canCreateCoordinates && !busy && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm">
          <div className="flex w-full max-w-lg flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-primary bg-primary/10 p-12 text-center">
            <Upload className="size-10 text-primary" />
            <p className="font-display text-xl font-semibold text-foreground">Solte o PDF em qualquer lugar</p>
            <p className="text-sm text-muted-foreground">
              {memorialType === "azimute" ? (memorialFile && !plantaFile ? "Este arquivo será a planta do lote" : "Memorial e planta: solte um ou os dois") : "Vamos verificar e compactar o arquivo"}
            </p>
          </div>
        </div>
      )}
      <FieldSet className="gap-3">
        <FieldLegend id="memorial-type-legend" variant="label" className="mb-0 text-muted-foreground">
          Tipo de memorial
        </FieldLegend>
        <ToggleGroup
          type="single"
          value={memorialType}
          onValueChange={changeMemorialType}
          aria-labelledby="memorial-type-legend"
          className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <ToggleGroupItem
            value="coordenadas"
            disabled={busy}
            className="flex h-auto min-h-24 w-full items-start justify-between rounded-2xl border border-border bg-card/60 p-4 text-left whitespace-normal transition-colors hover:border-primary/40 hover:bg-accent data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-foreground"
          >
            <span className="flex flex-col items-start gap-1">
              <span className="font-medium text-foreground">Memorial com coordenadas</span>
              <span className="text-sm font-normal text-muted-foreground">Vértices em graus, minutos e segundos</span>
            </span>
          </ToggleGroupItem>
          <ToggleGroupItem
            value="azimute"
            disabled={!canUseAzimute || busy}
            className="flex h-auto min-h-24 w-full items-start justify-between rounded-2xl border border-border bg-card/60 p-4 text-left whitespace-normal transition-colors hover:border-primary/40 hover:bg-accent data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-foreground"
          >
            <span className="flex flex-col items-start gap-1">
              <span className="font-medium text-foreground">Memorial com azimute e distância</span>
              <span className="text-sm font-normal text-muted-foreground">Sem coordenadas; precisa do memorial e da planta</span>
            </span>
            {!canUseAzimute && <Badge variant="outline" className="shrink-0 border-border text-muted-foreground">Fora do seu plano</Badge>}
          </ToggleGroupItem>
        </ToggleGroup>
        <FieldDescription aria-live="polite" className="text-muted-foreground">
          {memorialType === "coordenadas"
            ? canUseAzimute
              ? "Envie o memorial descritivo em PDF. Se ele só tiver azimutes e distâncias, o GeoMarkBR muda o tipo sozinho."
              : "Envie o memorial descritivo em PDF."
            : "Envie o memorial e a planta em PDF. O GeoMarkBR lê, confere e posiciona o lote; se precisar, pede o ponto de partida."}
        </FieldDescription>
      </FieldSet>

      {!canCreateCoordinates && (
        <p role="status" className="text-sm text-muted-foreground">
          A cota mensal de memoriais foi atingida. Para continuar,{" "}
          <Link href="/dashboard/planos" className="text-foreground underline underline-offset-4">consulte os planos</Link>.
        </p>
      )}

      <FieldGroup className={cn("gap-4", memorialType === "azimute" && "grid sm:grid-cols-2")}>
        <PdfUploadField
          fieldId="memorial-file"
          label="Memorial descritivo (PDF)"
          title="Arraste o PDF do memorial aqui"
          file={memorialFile}
          inputRef={memorialInputRef}
          dragging={draggingTarget === "memorial"}
          busy={busy}
          onSelect={(selected) => selectPdf(selected, "memorial")}
          onRemove={() => removePdf("memorial")}
          onDragOver={(event) => handleDragOver(event, "memorial")}
          onDragLeave={() => setDraggingTarget(null)}
          onDrop={(event) => handleDrop(event, "memorial")}
        />
        {memorialType === "azimute" && (
          <PdfUploadField
            fieldId="planta-file"
            label="Planta do lote (PDF)"
            title="Arraste a planta do lote aqui"
            file={plantaFile}
            inputRef={plantaInputRef}
            dragging={draggingTarget === "planta"}
            busy={busy}
            onSelect={(selected) => selectPdf(selected, "planta")}
            onRemove={() => removePdf("planta")}
            onDragOver={(event) => handleDragOver(event, "planta")}
            onDragLeave={() => setDraggingTarget(null)}
            onDrop={(event) => handleDrop(event, "planta")}
          />
        )}
      </FieldGroup>

      <FieldGroup className="gap-2">
        <Field>
          <FieldLabel htmlFor="project-name" className="text-muted-foreground">Nome do projeto</FieldLabel>
          <Input
            id="project-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setSuccessMessage(null)
            }}
            placeholder="Ex.: Fazenda Boa Vista — Gleba 2"
            maxLength={120}
            required
            disabled={busy}
            className="border-border bg-card text-foreground"
          />
        </Field>
      </FieldGroup>

      {busy && (
        <div className="flex flex-col gap-2" aria-live="polite">
          <Progress value={stageProgress[stage]} className="bg-muted" aria-label="Progresso do envio" />
          <p className="text-sm text-muted-foreground">
            {memorialType === "azimute" && stage === "uploading" ? "Enviando arquivos..." : stageLabel[stage]}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}{" "}
          {limitReached && (
            <Link href="/dashboard/planos" className="text-foreground underline underline-offset-4">
              Ver planos
            </Link>
          )}
          </span>
        </p>
      )}

      {preparando && <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />{preparando}</p>}
      {successMessage && <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{successMessage}</p>}

      <button
        type="submit"
        disabled={
          !memorialFile ||
          !name.trim() ||
          busy ||
          !canCreateCoordinates ||
          (memorialType === "azimute" && (!canUseAzimute || !plantaFile))
        }
        className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50"
      >
        {busy && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {busy ? "Processando..." : memorialType === "azimute" ? "Enviar e processar" : "Processar memorial"}
      </button>
    </form>
  )
}
