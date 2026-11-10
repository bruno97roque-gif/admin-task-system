import { useEffect, useMemo, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import {
  IoArrowUndoOutline,
  IoBriefcaseOutline,
  IoColorPaletteOutline,
  IoSnowOutline,
  IoRefreshOutline,
} from 'react-icons/io5'
import type { AppUser, Project } from '../types'
import { useAuthStore } from '../stores/authStore'
import { usePendientesStore } from '../stores/pendientesStore'
import { useVistaPropia } from '../hooks/useVistaPropia'
import { esSupervisor } from '../utils/roleAccess'
import { InterruptorVista } from '../components/ui/InterruptorVista'
import { useProjectsByProgramadorStore } from '../stores/projectsByProgramadorStore'
import { useProjectsAdminStore } from '../stores/projectsAdminStore'
import { useRolesStore } from '../stores/rolesStore'
import { useUsersStore } from '../stores/usersStore'
import { enElEquipo, getUsersByRoleName } from '../utils/assignableUsers'
import { isProjectAssignee } from '../utils/projectUsers'
import {
  ESTADO_PROYECTO_OPTIONS,
  ETAPAS_DISENO,
  getEstadoProyectoOptions,
} from '../utils/projectStatus'
import { type OrderMode } from '../utils/projectOrder'
import { authUserToAppUser } from '../utils/user'
import { Button } from '../components/ui/Button'
import { DateInput } from '../components/ui/DateInput'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'
import { ProjectColumn } from '../components/projects/ProjectColumn'
import { ProjectDetails } from '../components/projects/ProjectDetails'
import { ProjectFilters } from '../components/projects/ProjectFilters'
import { AbrirTicketRapido } from '../components/notas/AbrirTicketRapido'
import { AbrirMateriales } from '../components/projects/AbrirMateriales'
import { proyectosEnDiseno } from '../utils/proyectosEnDiseno'
import { BotonPendientes, PendientesProyecto } from '../components/projects/PendientesProyecto'
import { LoaderBlock } from '../components/ui/Loader'
import { CornerRestGif } from '../components/ui/CornerRestGif'
import { PersonColorLegend } from '../components/projects/PersonColorLegend'
import { MisReunionesPanel } from '../components/reuniones/MisReunionesPanel'
import { toDateInputValue } from '../utils/date'

// Este tablero es solo del desarrollo: nada de Proyecto Finalizado (que
// tiene su propia ventana, "Finalizados"). Las etapas de diseño se suman con
// el interruptor «Diseños en camino».
const ETAPAS_DEVELOPERS = ['Desarrollo', 'Brief', 'Taxonomia', 'DesarrolloFinalizado']
const etapasDelTablero = (conDisenos: boolean) =>
  conDisenos ? [...ETAPAS_DEVELOPERS, ...ETAPAS_DISENO] : ETAPAS_DEVELOPERS

interface ProjectEditForm {
  comentario: string
  observaciones: string
  fechaEntrega: string
  estadoProyecto: string
}

export function ProjectsByProgramadorPage() {
  const authUser = useAuthStore((s) => s.user)
  const esProgramadorDeRol = authUser?.roleName === 'Programador'
  const isSupervisor = esSupervisor(authUser?.roleName)
  const [soloMios, setSoloMios] = useVistaPropia('developers')
  // El Supervisor, con «Mis proyectos», ve el tablero como un programador.
  const isProgramador = esProgramadorDeRol || (isSupervisor && soloMios)
  const programadorId = isProgramador ? authUser?.id : undefined

  const projects = useProjectsByProgramadorStore((s) => s.projects)
  const loading = useProjectsByProgramadorStore((s) => s.loading)
  const error = useProjectsByProgramadorStore((s) => s.error)
  const fetchProjects = useProjectsByProgramadorStore((s) => s.fetchProjectsByProgramador)
  const saving = useProjectsByProgramadorStore((s) => s.saving)
  const updateProjectComentario = useProjectsByProgramadorStore((s) => s.updateProjectComentario)

  const congelados = useProjectsAdminStore((s) => s.projects)
  const fetchCongelados = useProjectsAdminStore((s) => s.fetchProjects)

  const [editingProject, setEditingProject] = useState<Project | null>(null)
  // La persona de la columna donde se hizo clic: sus pendientes son los que se muestran.
  const [columnaUsuario, setColumnaUsuario] = useState<AppUser | null>(null)
  const [verPendientes, setVerPendientes] = useState(false)
  const [verObservaciones, setVerObservaciones] = useState(false)
  const fetchResumenPendientes = usePendientesStore((s) => s.fetchResumen)
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [ordenFiltro, setOrdenFiltro] = useState<OrderMode>('personalizado')
  // Los congelados (grupos B y C) se suman al tablero en vez de abrirse
  // en una ventana aparte, igual que en Vista Global.
  const [mostrarByC, setMostrarByC] = useState(false)
  // Los que siguen en diseño: se suman a las columnas para ver lo que viene.
  const [mostrarDisenos, setMostrarDisenos] = useState(false)
  const [resetKey, setResetKey] = useState(0)

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
    setError,
  } = useForm<ProjectEditForm>({
    defaultValues: { comentario: '', observaciones: '', fechaEntrega: '', estadoProyecto: '' },
  })

  const users = useUsersStore((s) => s.users)
  const fetchUsers = useUsersStore((s) => s.fetchUsers)
  const roles = useRolesStore((s) => s.roles)
  const fetchRoles = useRolesStore((s) => s.fetchRoles)

  useEffect(() => {
    fetchProjects(programadorId)
    fetchResumenPendientes()
    if (!esProgramadorDeRol) {
      fetchUsers()
      fetchRoles()
    }
  }, [fetchResumenPendientes, fetchProjects, fetchUsers, fetchRoles, programadorId, esProgramadorDeRol])

  // La cola de congelados (grupos B y C) es otro endpoint: se pide recién
  // cuando se prende el interruptor.
  useEffect(() => {
    if (mostrarByC) fetchCongelados()
  }, [mostrarByC, fetchCongelados])

  // Los congelados se suman a las mismas columnas en vez de abrirse en una
  // ventana aparte; el id evita duplicar si alguno ya venía en el tablero.
  const proyectosVisibles = useMemo(() => {
    if (!mostrarByC) return projects
    const yaEstan = new Set(projects.map((p) => p.id))
    return [...projects, ...congelados.filter((p) => !yaEstan.has(p.id))]
  }, [projects, congelados, mostrarByC])

  // Quien se fue del equipo deja de tener columna, salvo que le hayan
  // quedado proyectos: esos hay que poder verlos para traspasarlos.
  const programadores = useMemo(() => {
    if (isProgramador && authUser) {
      return [authUserToAppUser(authUser)]
    }
    return enElEquipo(
      getUsersByRoleName(users, roles, 'Programador'),
      proyectosVisibles,
      'Programador',
    )
  }, [authUser, isProgramador, users, roles, proyectosVisibles])

  const etapasVisibles = etapasDelTablero(mostrarDisenos)

  const filteredProjects = useMemo(
    () =>
      proyectosVisibles
        .filter((project) => etapasVisibles.includes(project.estadoProyecto))
        .filter((project) => !estadoFiltro || project.estadoProyecto === estadoFiltro),
    [proyectosVisibles, estadoFiltro, etapasVisibles],
  )

  const enDiseno = useMemo(() => proyectosEnDiseno(proyectosVisibles), [proyectosVisibles])

  const columns = useMemo(() => {
    if (programadores.length === 0) return []

    return programadores.map((programador) => ({
      programador,
      projects: filteredProjects.filter((project) =>
        isProjectAssignee(project, 'Programador', programador.id),
      ),
    }))
  }, [programadores, filteredProjects])

  const totalAsignados = useMemo(
    () => columns.reduce((acc, col) => acc + col.projects.length, 0),
    [columns],
  )

  const handleResetOrder = () => setResetKey((k) => k + 1)

  const openEditComentario = (project: Project, columnUser: AppUser) => {
    setEditingProject(project)
    setColumnaUsuario(columnUser)
    setVerObservaciones(Boolean(project.observaciones))
    reset({
      comentario: project.comentario ?? '',
      observaciones: project.observaciones ?? '',
      fechaEntrega: toDateInputValue(project.fechaEntrega),
      estadoProyecto: project.estadoProyecto,
    })
  }

  const closeEditComentario = () => {
    setEditingProject(null)
    setColumnaUsuario(null)
    setVerPendientes(false)
    setVerObservaciones(false)
    reset({ comentario: '', observaciones: '', fechaEntrega: '', estadoProyecto: '' })
  }

  const onSubmitComentario = async (data: ProjectEditForm) => {
    if (!editingProject) return

    const result = await updateProjectComentario(editingProject, {
      comentario: data.comentario,
      observaciones: data.observaciones,
      fechaEntrega: data.fechaEntrega.trim() || null,
      estadoProyecto: data.estadoProyecto,
    })
    if (result.success) {
      // Un congelado no vive en el tablero propio: su cola se relee para
      // que el cambio se vea.
      if (!projects.some((p) => p.id === editingProject.id)) fetchCongelados()
      closeEditComentario()
    } else {
      setError('root', { message: result.error ?? 'Error al guardar el proyecto' })
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="mb-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-100 sm:text-2xl">
            {isProgramador ? 'Mis proyectos' : 'Developers'}
          </h1>
          <p className="text-sm text-slate-400">
            Vista canvas · {programadores.length} programador
            {programadores.length !== 1 ? 'es' : ''} · {totalAsignados} asignaciones
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {isSupervisor && <InterruptorVista soloMios={soloMios} onChange={setSoloMios} />}
          <Button
            variant={mostrarByC ? 'primary' : 'secondary'}
            className="w-full sm:w-auto"
            onClick={() => setMostrarByC((v) => !v)}
          >
            <IoSnowOutline size={18} />
            {mostrarByC ? 'Ocultar congelados' : 'Mostrar congelados'}
          </Button>
          <Button
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={() => fetchProjects(programadorId)}
            loading={loading}
          >
            <IoRefreshOutline size={18} />
            Actualizar
          </Button>
        </div>
      </header>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <ProjectFilters
          estado={estadoFiltro}
          onEstadoChange={setEstadoFiltro}
          orden={ordenFiltro}
          onOrdenChange={setOrdenFiltro}
          estadoOptions={ESTADO_PROYECTO_OPTIONS.filter((opt) =>
            etapasVisibles.includes(opt.value),
          )}
        />
        <Button variant="ghost" onClick={handleResetOrder}>
          <IoArrowUndoOutline size={16} />
          Restablecer orden
        </Button>
        {/* Lo que todavía está en diseño y va a caer en este tablero. */}
        <Button
          variant={mostrarDisenos ? 'primary' : 'secondary'}
          onClick={() => {
            const siguiente = !mostrarDisenos
            setMostrarDisenos(siguiente)
            // Al ocultarlos, un filtro por etapa de diseño dejaría el tablero vacío.
            if (!siguiente && ETAPAS_DISENO.includes(estadoFiltro as never)) setEstadoFiltro('')
          }}
          disabled={enDiseno.length === 0 && !mostrarDisenos}
          title={
            enDiseno.length === 0
              ? 'No hay proyectos en diseño por ahora'
              : 'Suma al tablero los proyectos que siguen en diseño'
          }
        >
          <IoColorPaletteOutline size={18} />
          {mostrarDisenos ? 'Ocultar diseños' : 'Diseños en camino'}
          <span className="rounded-full bg-surface-overlay px-1.5 py-0.5 text-xs tabular-nums">
            {enDiseno.length}
          </span>
        </Button>
      </div>

      <PersonColorLegend projects={proyectosVisibles} />

      {error && editingProject === null && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-hidden">
        {loading && columns.length === 0 ? (
          <LoaderBlock label="Cargando proyectos..." />
        ) : columns.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <IoBriefcaseOutline size={32} className="text-slate-600" />
            <p className="text-sm text-slate-500">
              No hay programadores cargados. Verificá que existan usuarios con rol
              “Programador”.
            </p>
          </div>
        ) : (
          <div className="flex h-full gap-4 overflow-x-auto pb-2">
            {columns.map(({ programador, projects: colProjects }) => (
              <ProjectColumn
                key={programador.id}
                user={programador}
                projects={colProjects}
                onSelectProject={openEditComentario}
                orderStorageKey={`programador-${programador.id}`}
                orderMode={ordenFiltro}
                resetSignal={resetKey}
              />
            ))}
            {isProgramador && <MisReunionesPanel />}
          </div>
        )}
      </div>

      <Modal
        open={editingProject !== null}
        onClose={closeEditComentario}
        title={editingProject ? `Editar — ${editingProject.name}` : 'Editar proyecto'}
        aside={
          verPendientes && editingProject && columnaUsuario ? (
            <PendientesProyecto
              proyectoId={editingProject.id}
              usuarioId={columnaUsuario.id}
              nombreDuenio={columnaUsuario.name}
              editable={columnaUsuario.id === authUser?.id}
              onClose={() => setVerPendientes(false)}
            />
          ) : undefined
        }
      >
        <form onSubmit={handleSubmit(onSubmitComentario)} className="space-y-4">
          {editingProject && <ProjectDetails project={editingProject} />}
          {editingProject && columnaUsuario && (
            <BotonPendientes
              proyectoId={editingProject.id}
              usuarioId={columnaUsuario.id}
              editable={columnaUsuario.id === authUser?.id}
              abierto={verPendientes}
              onClick={() => setVerPendientes((v) => !v)}
            />
          )}
          {editingProject && <AbrirMateriales enlace={editingProject.enlaceMateriales} />}
          {editingProject && (
            <AbrirTicketRapido
              proyectoId={editingProject.id}
              nombreProyecto={editingProject.name}
            />
          )}
          {errors.root && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {errors.root.message}
            </div>
          )}
          <Controller
            name="fechaEntrega"
            control={control}
            render={({ field }) => (
              <DateInput
                label="Fecha de entrega"
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
          <Select
            label="Estado del proyecto"
            options={
              editingProject
                ? getEstadoProyectoOptions(
                    editingProject.estadoProyecto,
                    editingProject.tipoProyecto,
                    authUser?.roleName,
                  )
                : []
            }
            {...register('estadoProyecto')}
          />
          <Textarea
            label="Comentario"
            placeholder="Escribe un comentario..."
            rows={5}
            {...register('comentario')}
          />
          <div className="space-y-2">
            <Button
              type="button"
              variant="secondary"
              aria-expanded={verObservaciones}
              onClick={() => setVerObservaciones((v) => !v)}
            >
              {verObservaciones ? 'Ocultar observaciones' : 'Observaciones'}
            </Button>
            {/* Se oculta y no se desmonta, para no perder lo escrito al plegarlo. */}
            <div hidden={!verObservaciones}>
              <Textarea
                label="Observaciones"
                placeholder="Observaciones internas del proyecto..."
                maxLength={5000}
                {...register('observaciones')}
              />
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={closeEditComentario}>
              Cancelar
            </Button>
            <Button type="submit" className="w-full sm:w-auto" loading={saving}>
              Guardar
            </Button>
          </div>
        </form>
      </Modal>

      <CornerRestGif />
    </div>
  )
}
