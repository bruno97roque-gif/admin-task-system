import { useEffect, useMemo, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import {
  IoArrowUndoOutline,
  IoBriefcaseOutline,
  IoSnowOutline,
  IoRefreshOutline,
} from 'react-icons/io5'
import type { AppUser, Project } from '../types'
import { useAuthStore } from '../stores/authStore'
import { usePendientesStore } from '../stores/pendientesStore'
import { useProjectsByDisenoStore } from '../stores/projectsByDisenoStore'
import { useProjectsAdminStore } from '../stores/projectsAdminStore'
import { useRolesStore } from '../stores/rolesStore'
import { useUsersStore } from '../stores/usersStore'
import { enElEquipo, getUsersByRoleName } from '../utils/assignableUsers'
import { isProjectAssignee } from '../utils/projectUsers'
import { ETAPAS_DISENO, getEstadoProyectoOptions } from '../utils/projectStatus'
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
import { BotonPendientes, PendientesProyecto } from '../components/projects/PendientesProyecto'
import { LoaderBlock } from '../components/ui/Loader'
import { CornerRestGif } from '../components/ui/CornerRestGif'
import { PersonColorLegend } from '../components/projects/PersonColorLegend'
import { MisReunionesPanel } from '../components/reuniones/MisReunionesPanel'
import { toDateInputValue } from '../utils/date'

// El tablero es del tramo de diseño: lo que traiga la cola de congelados
// fuera de estas etapas no pinta acá.
const ETAPAS_TABLERO: string[] = ETAPAS_DISENO

interface ProjectEditForm {
  comentario: string
  observaciones: string
  fechaEntregaDiseno: string
  estadoProyecto: string
}

export function ProjectsByDisenoPage() {
  const authUser = useAuthStore((s) => s.user)
  const isDisenador = authUser?.roleName === 'Diseñador'
  const disenadorId = isDisenador ? authUser?.id : undefined
  const projects = useProjectsByDisenoStore((s) => s.projects)
  const loading = useProjectsByDisenoStore((s) => s.loading)
  const error = useProjectsByDisenoStore((s) => s.error)
  const saving = useProjectsByDisenoStore((s) => s.saving)
  const fetchProjects = useProjectsByDisenoStore((s) => s.fetchProjectsByDiseno)
  const updateProject = useProjectsByDisenoStore((s) => s.updateProject)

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
  const [resetKey, setResetKey] = useState(0)
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
    setError,
  } = useForm<ProjectEditForm>({
    defaultValues: { comentario: '', observaciones: '', fechaEntregaDiseno: '', estadoProyecto: '' },
  })

  const users = useUsersStore((s) => s.users)
  const fetchUsers = useUsersStore((s) => s.fetchUsers)
  const roles = useRolesStore((s) => s.roles)
  const fetchRoles = useRolesStore((s) => s.fetchRoles)

  useEffect(() => {
    fetchProjects(disenadorId)
    fetchResumenPendientes()
    if (!isDisenador) {
      fetchUsers()
      fetchRoles()
    }
  }, [fetchResumenPendientes, disenadorId, fetchProjects, fetchRoles, fetchUsers, isDisenador])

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
    return [
      ...projects,
      ...congelados.filter(
        (p) => !yaEstan.has(p.id) && ETAPAS_TABLERO.includes(p.estadoProyecto),
      ),
    ]
  }, [projects, congelados, mostrarByC])

  // Quien se fue del equipo deja de tener columna, salvo que le hayan
  // quedado proyectos: esos hay que poder verlos para traspasarlos.
  const disenadores = useMemo(() => {
    if (isDisenador && authUser) return [authUserToAppUser(authUser)]

    return enElEquipo(
      getUsersByRoleName(users, roles, 'Diseñador'),
      proyectosVisibles,
      'Diseñador',
    )
  }, [authUser, isDisenador, roles, users, proyectosVisibles])

  const filteredProjects = useMemo(
    () =>
      proyectosVisibles.filter(
        (project) => !estadoFiltro || project.estadoProyecto === estadoFiltro,
      ),
    [proyectosVisibles, estadoFiltro],
  )

  const columns = useMemo(() => {
    if (disenadores.length === 0) return []

    return disenadores.map((disenador) => ({
      disenador,
      projects: filteredProjects.filter((project) =>
        isProjectAssignee(project, 'Diseñador', disenador.id),
      ),
    }))
  }, [disenadores, filteredProjects])

  const totalAsignados = useMemo(
    () => columns.reduce((acc, col) => acc + col.projects.length, 0),
    [columns],
  )

  const handleResetOrder = () => setResetKey((k) => k + 1)

  const openEdit = (project: Project, columnUser: AppUser) => {
    setEditingProject(project)
    setColumnaUsuario(columnUser)
    setVerObservaciones(Boolean(project.observaciones))
    reset({
      comentario: project.comentario ?? '',
      observaciones: project.observaciones ?? '',
      fechaEntregaDiseno: toDateInputValue(project.fechaEntregaDiseno),
      estadoProyecto: project.estadoProyecto,
    })
  }

  const closeEdit = () => {
    setEditingProject(null)
    setColumnaUsuario(null)
    setVerPendientes(false)
    setVerObservaciones(false)
    reset({ comentario: '', observaciones: '', fechaEntregaDiseno: '', estadoProyecto: '' })
  }

  const onSubmit = async (data: ProjectEditForm) => {
    if (!editingProject) return

    const result = await updateProject(editingProject, {
      comentario: data.comentario,
      observaciones: data.observaciones,
      fechaEntregaDiseno: data.fechaEntregaDiseno.trim() || null,
      estadoProyecto: data.estadoProyecto,
    })
    if (result.success) {
      // Un congelado no vive en el tablero propio: su cola se relee para
      // que el cambio se vea.
      if (!projects.some((p) => p.id === editingProject.id)) fetchCongelados()
      closeEdit()
    } else {
      setError('root', { message: result.error ?? 'Error al guardar el proyecto' })
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="mb-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-100 sm:text-2xl">
            {isDisenador ? 'Mis proyectos' : 'Diseñadores'}
          </h1>
          <p className="text-sm text-slate-400">
            Vista canvas · {disenadores.length} diseñadores · {totalAsignados} asignaciones
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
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
            onClick={() => fetchProjects(disenadorId)}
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
        />
        <Button variant="ghost" onClick={handleResetOrder}>
          <IoArrowUndoOutline size={16} />
          Restablecer orden
        </Button>
      </div>

      <PersonColorLegend projects={proyectosVisibles} />

      {error && (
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
              No hay diseñadores cargados. Verificá que existan usuarios con rol “Diseñador”.
            </p>
          </div>
        ) : (
          <div className="flex h-full gap-4 overflow-x-auto pb-2">
            {columns.map(({ disenador, projects: colProjects }) => (
              <ProjectColumn
                key={disenador.id}
                user={disenador}
                projects={colProjects}
                onSelectProject={openEdit}
                avatarClassName="bg-purple-500/20 text-purple-300"
                orderStorageKey={`diseno-${disenador.id}`}
                orderMode={ordenFiltro}
                resetSignal={resetKey}
              />
            ))}
            {isDisenador && <MisReunionesPanel />}
          </div>
        )}
      </div>

      <Modal
        open={editingProject !== null}
        onClose={closeEdit}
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
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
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
            name="fechaEntregaDiseno"
            control={control}
            render={({ field }) => (
              <DateInput
                label="Fecha de entrega del diseño"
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
            <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={closeEdit}>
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
