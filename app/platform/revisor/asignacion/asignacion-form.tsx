"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Avatar } from "@/components/ui/avatar"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { DatePicker } from "@/components/ui/date-picker"
import {
  X,
  FileText,
  Upload,
  Percent,
  ClipboardCheck,
  Trash,
  Pencil,
  CheckCircle,
} from "@/components/ui/icons";
import {
  createAssignment,
  type AttachmentFileInput,
} from "./actions"
import { sileo } from "sileo"

type MatrizOption = { id: number; actividad: string }
type SupervisorOption = {
  id: string
  email: string | null
  displayName: string
  avatarUrl: string | null
  userId?: string
}

const SUPERVISOR_EMAIL_NULL_PREFIX = "__NO_EMAIL__:"

function supervisorToValue(s: SupervisorOption | undefined | null): string {
  if (!s) return ""
  if (s.email) return s.email
  return `${SUPERVISOR_EMAIL_NULL_PREFIX}${s.id}`
}

function parseSupervisorValue(
  v: string,
  supervisores: SupervisorOption[]
): SupervisorOption | undefined {
  if (!v) return undefined
  // 1. Match por email (caso normal)
  const byEmail = supervisores.find((s) => s.email && s.email === v)
  if (byEmail) return byEmail
  // 2. Match por formato __NO_EMAIL__:<id> (cuando el usuario no tiene email en auth.users)
  if (v.startsWith(SUPERVISOR_EMAIL_NULL_PREFIX)) {
    const id = v.slice(SUPERVISOR_EMAIL_NULL_PREFIX.length)
    return supervisores.find((s) => s.id === id)
  }
  // 3. Fallback: si por alguna razón mandan un email/valor crudo que no matchea,
  //    buscan por email case-insensitive o substring.
  const lower = v.trim().toLowerCase()
  return supervisores.find(
    (s) => s.email && s.email.trim().toLowerCase() === lower
  )
}

export interface AsignacionFormProps {
  currentUserId: string
  currentUserEmail: string | undefined
  currentUserAvatarUrl?: string | null
  matrizOptions: MatrizOption[]
  supervisores: SupervisorOption[]
}

type UploadedFile = {
  id: string
  name: string
  size: number
  file?: File
}

const MAX_FILES = 3
const MAX_FILE_SIZE = 10 * 1024 * 1024

export function AsignacionForm(props: AsignacionFormProps) {
  const { currentUserId, currentUserEmail, currentUserAvatarUrl, matrizOptions, supervisores } = props
  const [actividadId, setActividadId] = React.useState<string>("")
  const [descripcion, setDescripcion] = React.useState("")
  const [files, setFiles] = React.useState<UploadedFile[]>([])
  const [supervisorValue, setSupervisorValue] = React.useState<string>("")
  const [isEditingSupervisor, setIsEditingSupervisor] = React.useState<boolean>(true)
  const [publicacionDate, setPublicacionDate] = React.useState<Date | null>(new Date())
  const [entregaDate, setEntregaDate] = React.useState<Date | null>(null)
  const [prioridad, setPrioridad] = React.useState<"alto" | "medio" | "bajo">("medio")
  const cumplimiento = 0
  const estado = "Pendiente"

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [submitting, setSubmitting] = React.useState(false)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList) return
    const newFiles: UploadedFile[] = []
    const remaining = MAX_FILES - files.length
    for (let i = 0; i < Math.min(fileList.length, remaining); i++) {
      const f = fileList[i]
      if (f.type !== "application/pdf") continue
      if (f.size > MAX_FILE_SIZE) continue
      newFiles.push({
        id: Math.random().toString(36).slice(2, 10),
        name: f.name,
        size: f.size,
        file: f,
      })
    }
    setFiles((prev) => [...prev, ...newFiles].slice(0, MAX_FILES))
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id))
  }

  const clearForm = () => {
    setActividadId("")
    setDescripcion("")
    setFiles([])
    setSupervisorValue("")
    setIsEditingSupervisor(true)
    setPublicacionDate(new Date())
    setEntregaDate(null)
    setPrioridad("medio")
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  function toISOAtMidnight(d: Date): string {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${y}-${m}-${day}T00:00:00.000Z`
  }

  async function handleCrearAsignacion() {
    if (!actividadSeleccionada) {
      sileo.error({ title: "Falta la actividad", description: "Selecciona una actividad de la matriz." })
      return
    }
    if (!supervisorFinalEmail) {
      sileo.error({ title: "Falta el supervisor", description: "Selecciona un supervisor a quién asignar la tarea." })
      return
    }
    if (!entregaDate) {
      sileo.error({ title: "Falta la fecha límite", description: "Selecciona fecha límite de entrega." })
      return
    }
    try {
      setSubmitting(true)
      const pdfs: AttachmentFileInput[] = []
      for (const f of files) {
        if (!f.file) continue
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onerror = () => reject(reader.error ?? new Error("PDF no legible"))
          reader.onload = () => {
            const r = reader.result as string
            const idx = r.indexOf(",")
            resolve(idx >= 0 ? r.slice(idx + 1) : r)
          }
          reader.readAsDataURL(f.file as unknown as Blob)
        })
        pdfs.push({
          name: f.name,
          type: (f.file.type || "application/pdf") as string,
          base64,
        })
      }

      const result = await createAssignment({
        actividadTitulo: actividadSeleccionada.actividad,
        descripcion,
        supervisorEmail: supervisorFinalEmail,
        supervisorName: supervisorFinalName,
        revisorEmail: currentUserEmail ?? "",
        revisorUserId: currentUserId,
        fechaEntregaLimiteISO: toISOAtMidnight(entregaDate),
        prioridad,
        status: estado.toLowerCase(),
        attachmentFiles: pdfs,
      })

      if (result.ok) {
        const emailMsg = result.emailQueued
          ? "Correo de notificación en proceso (llega en segundos)."
          : result.emailSent
            ? "Correo de notificación enviado al supervisor."
            : `Tarea guardada, pero no se pudo enviar el correo: ${
                result.emailError ?? "Error desconocido"
              }`
        sileo.success({
          title: "Tarea creada correctamente",
          description: `ID: ${result.id} · ${emailMsg}`,
        })
        setActividadId("")
        setDescripcion("")
        setFiles([])
        if (fileInputRef.current) fileInputRef.current.value = ""
      } else {
        sileo.error({
          title: "No se pudo crear la tarea",
          description: result.error || "Intenta de nuevo.",
        })
      }
    } catch (err) {
      sileo.error({
        title: "Error al crear la asignación",
        description:
          err instanceof Error ? err.message : "Error desconocido al crear la asignación.",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const actividadSeleccionada = matrizOptions.find(
    (m) => String(m.id) === actividadId
  )
  const supervisorSeleccionado = parseSupervisorValue(supervisorValue, supervisores)

  const supervisorFinalEmail: string | null = supervisorSeleccionado?.email ?? null
  const supervisorFinalName: string =
    supervisorSeleccionado?.displayName ||
    supervisorSeleccionado?.email?.split("@")[0] ||
    "Supervisor"
  const supervisorFinalAvatarUrl: string | null =
    supervisorSeleccionado?.avatarUrl ?? null

  return (
    <div className="-m-4 flex h-dvh flex-col gap-2 overflow-hidden bg-[#f4f5f7] p-3 pl-12 text-[#141414] md:pl-3 lg:p-4 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="flex shrink-0 items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Actividades programadas
          </p>
          <h1 className="truncate text-lg font-semibold tracking-[-0.03em]">
            Asignación de tareas
          </h1>
        </div>
        <p className="hidden shrink-0 text-right text-xs text-[#5f6775] sm:block">
          Plan de trabajo · supervisores
        </p>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-5">
        <Card className="flex min-h-0 flex-col overflow-hidden border-zinc-200/60 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)] dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-3">
          <CardHeader className="shrink-0 px-4 py-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileText className="h-4 w-4 text-[#003373]" />
              Detalle de la tarea
            </CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 pt-0">
            <div className="shrink-0">
              <Label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Actividad (Matriz)
              </Label>
              <Select value={actividadId} onValueChange={setActividadId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona una actividad de la matriz…">
                    {actividadSeleccionada?.actividad ? (
                      <span className="block w-full truncate text-left text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {actividadSeleccionada.actividad}
                      </span>
                    ) : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {matrizOptions.length === 0 ? (
                    <div className="px-2 py-4 text-center text-sm text-zinc-500">
                      No hay actividades disponibles en la matriz.
                    </div>
                  ) : (
                    matrizOptions.map((m) => (
                      <SelectItem key={m.id} value={String(m.id)}>
                        <span className="block w-full truncate">
                          {m.actividad || `Actividad ${m.id}`}
                        </span>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <Label className="mb-1 shrink-0 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Descripción de la tarea
              </Label>
              <Textarea
                placeholder="Instrucciones, contexto o notas para el supervisor…"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="min-h-[5.5rem] flex-1 resize-none text-sm leading-relaxed lg:min-h-0"
              />
            </div>

            <div className="shrink-0">
              <div className="mb-1 flex items-center justify-between">
                <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Documentos adjuntos (PDF)
                </Label>
                <span
                  className={cn(
                    "text-[11px]",
                    files.length >= MAX_FILES
                      ? "text-amber-600 dark:text-amber-500"
                      : "text-zinc-500 dark:text-zinc-400"
                  )}
                >
                  {files.length}/{MAX_FILES}
                </span>
              </div>

              {files.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center gap-3 rounded-lg border border-dashed border-zinc-300 px-3 py-2.5 text-left transition-colors hover:border-[#003373]/40 hover:bg-[#EAF0FB]/60 dark:border-zinc-700 dark:hover:bg-zinc-900"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EAF0FB] text-[#003373]">
                    <Upload className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-[#003373]">Subir PDF</span>
                    <span className="block text-[11px] text-zinc-500">
                      Máx. {MAX_FILES} · ≤ 10 MB
                    </span>
                  </span>
                </button>
              ) : (
                <div className="space-y-2">
                  <ul className="space-y-1.5">
                    {files.map((f) => (
                      <li
                        key={f.id}
                        className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#EAF0FB] text-[#003373]">
                          <FileText className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium">{f.name}</div>
                          <div className="text-[10px] text-zinc-500">
                            {(f.size / 1024 / 1024).toFixed(2)} MB
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFile(f.id)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-red-50 hover:text-red-600"
                          aria-label="Eliminar archivo"
                        >
                          <Trash className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {files.length < MAX_FILES ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center justify-between rounded-md border border-dashed border-zinc-300 px-3 py-1.5 text-xs font-medium text-[#003373] hover:bg-[#EAF0FB]/60"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Upload className="h-3.5 w-3.5" />
                        Añadir otro PDF
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {files.length}/{MAX_FILES}
                      </span>
                    </button>
                  ) : (
                    <p className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-1.5 text-[11px] text-amber-700">
                      Límite de {MAX_FILES} archivos alcanzado.
                    </p>
                  )}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                multiple
                disabled={files.length >= MAX_FILES}
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="flex min-h-0 flex-col overflow-hidden border-zinc-200/60 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)] dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-2">
          <CardHeader className="shrink-0 px-4 py-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <ClipboardCheck className="h-4 w-4 text-[#003373]" />
              Asignación y seguimiento
            </CardTitle>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 pt-0">
            <div className="shrink-0">
              <Label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Revisor
              </Label>
              <div className="flex h-10 items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                <Avatar
                  src={currentUserAvatarUrl}
                  alt={currentUserEmail || "Revisor"}
                  initials={currentUserEmail}
                  className="h-7 w-7 text-[10px]"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium">
                    {currentUserEmail || "Usuario actual"}
                  </div>
                </div>
              </div>
            </div>

            <div className="shrink-0">
              <div className="mb-1 flex items-center justify-between">
                <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Supervisor asignado
                </Label>
                {supervisorFinalEmail && !isEditingSupervisor ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingSupervisor(true)}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#003373] hover:bg-[#EAF0FB]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Cambiar
                  </button>
                ) : null}
              </div>

              {!supervisorFinalEmail || isEditingSupervisor ? (
                <div className="space-y-1.5">
                  <Select
                    value={supervisorValue}
                    onValueChange={(v) => {
                      setSupervisorValue(v)
                      if (v) setIsEditingSupervisor(false)
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un supervisor…">
                        {supervisorSeleccionado ? (
                          <div className="flex w-full min-w-0 items-center gap-2">
                            <Avatar
                              src={supervisorSeleccionado.avatarUrl}
                              alt={
                                supervisorSeleccionado.email ||
                                supervisorSeleccionado.displayName
                              }
                              initials={
                                supervisorSeleccionado.displayName ||
                                supervisorSeleccionado.email ||
                                undefined
                              }
                              className="h-6 w-6 text-[10px]"
                            />
                            <span className="truncate">
                              {supervisorSeleccionado.email ||
                                supervisorSeleccionado.displayName}
                            </span>
                          </div>
                        ) : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {supervisores.length === 0 ? (
                        <div className="px-2 py-4 text-center text-sm text-zinc-500">
                          No hay supervisores registrados.
                        </div>
                      ) : (
                        supervisores.map((s) => (
                          <SelectItem key={s.id} value={supervisorToValue(s)}>
                            <div className="flex w-full min-w-0 items-center gap-2">
                              <Avatar
                                src={s.avatarUrl}
                                alt={s.email || s.displayName}
                                initials={s.displayName || s.email || undefined}
                                className="h-6 w-6 text-[10px]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-medium">
                                  {s.email || s.displayName || "Sin correo"}
                                </div>
                                {s.displayName && s.email && s.displayName !== s.email ? (
                                  <div className="truncate text-[11px] text-zinc-500">
                                    {s.displayName}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {isEditingSupervisor && supervisorSeleccionado ? (
                    <button
                      type="button"
                      onClick={() => setIsEditingSupervisor(false)}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      Mantener seleccionado
                    </button>
                  ) : null}
                </div>
              ) : null}

              {supervisorFinalEmail && !isEditingSupervisor ? (
                <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
                  <Avatar
                    src={supervisorFinalAvatarUrl}
                    alt={supervisorFinalEmail}
                    initials={supervisorFinalName || supervisorFinalEmail}
                    className="h-8 w-8 text-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">
                      {supervisorFinalName || "Supervisor"}
                    </div>
                    <div className="truncate text-[11px] text-zinc-500">
                      {supervisorFinalEmail}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSupervisorValue("")
                      setIsEditingSupervisor(true)
                    }}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-white hover:text-zinc-700"
                    aria-label="Quitar supervisor"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
            </div>

            <div className="shrink-0 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Fecha límite
                </Label>
                {publicacionDate && entregaDate ? (
                  <span className="rounded-md bg-[#EAF0FB] px-2 py-0.5 text-[11px] font-semibold text-[#003373]">
                    {Math.max(
                      1,
                      Math.ceil(
                        (entregaDate.getTime() - publicacionDate.getTime()) /
                          (1000 * 60 * 60 * 24)
                      )
                    )}{" "}
                    días
                  </span>
                ) : (
                  <span className="text-[10.5px] text-zinc-500">Publicación → Entrega</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <DatePicker
                  value={publicacionDate}
                  onChange={setPublicacionDate}
                  placeholder="dd/mm/aaaa"
                  label="Publicación"
                />
                <DatePicker
                  value={entregaDate}
                  onChange={setEntregaDate}
                  placeholder="dd/mm/aaaa"
                  label="Entrega límite"
                />
              </div>
            </div>

            <div className="shrink-0">
              <Label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Prioridad
              </Label>
              <div
                role="radiogroup"
                aria-label="Prioridad"
                className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#f4f5f7] p-1 dark:bg-zinc-900"
              >
                {(
                  [
                    {
                      value: "alto",
                      label: "Urgente",
                      active:
                        "bg-white text-red-700 shadow-sm ring-1 ring-red-200 dark:bg-zinc-950 dark:text-red-300 dark:ring-red-900",
                      idle: "text-zinc-500 hover:text-red-600",
                      dot: "bg-red-500",
                    },
                    {
                      value: "medio",
                      label: "Medio",
                      active:
                        "bg-white text-amber-700 shadow-sm ring-1 ring-amber-200 dark:bg-zinc-950 dark:text-amber-300 dark:ring-amber-900",
                      idle: "text-zinc-500 hover:text-amber-600",
                      dot: "bg-amber-500",
                    },
                    {
                      value: "bajo",
                      label: "No urgente",
                      active:
                        "bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-200 dark:bg-zinc-950 dark:text-emerald-300 dark:ring-emerald-900",
                      idle: "text-zinc-500 hover:text-emerald-600",
                      dot: "bg-emerald-500",
                    },
                  ] as const
                ).map((option) => {
                  const selected = prioridad === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPrioridad(option.value)}
                      className={cn(
                        "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold transition-all",
                        selected ? option.active : option.idle
                      )}
                    >
                      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", option.dot)} />
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="shrink-0">
              <Label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Estado
              </Label>
              <div className="flex h-9 items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 dark:border-zinc-800 dark:bg-zinc-950">
                <span className="inline-flex h-2 w-2 rounded-full bg-amber-500" />
                <span className="text-xs font-medium">{estado}</span>
              </div>
            </div>

            <div className="shrink-0">
              <div className="mb-1 flex items-center justify-between">
                <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Cumplimiento
                </Label>
                <div className="flex items-center gap-1 text-xs font-semibold">
                  <Percent className="h-3.5 w-3.5 text-zinc-500" />
                  {cumplimiento}%
                </div>
              </div>
              <Progress value={cumplimiento} className="h-2" />
            </div>

            <div className="mt-auto flex shrink-0 gap-2 pt-1">
              <Button
                onClick={handleCrearAsignacion}
                disabled={submitting}
                className="flex-1 gap-1.5 bg-[#003373] hover:bg-[#0A4A9E] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <svg viewBox="0 0 24 24" className="h-4 w-4 animate-spin" fill="none">
                      <circle
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="3"
                        className="opacity-25"
                      />
                      <path
                        d="M22 12a10 10 0 0 1-10 10"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </svg>
                    Creando…
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="h-4 w-4" />
                    Crear
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={clearForm}
                disabled={submitting}
                className="gap-1.5 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
                Limpiar
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default AsignacionForm
