import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import type { AppUser, Project } from '../../types'
import { registrarPagoRequest, type UpdateProjectRequest } from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { useRolesStore } from '../../stores/rolesStore'
import { useSeguimientosStore } from '../../stores/seguimientosStore'
import { useUsersStore } from '../../stores/usersStore'
import { getUsersByRoleName, toSelectOptions } from '../../utils/assignableUsers'
import { TIPO_PROYECTO_OPTIONS } from '../../utils/projectType'
import { getEstadoProyectoOptions } from '../../utils/projectStatus'
import { toDateInputValue } from '../../utils/date'
import { esAdministracion } from '../../utils/roleAccess'
import { HistorialPagos } from './HistorialPagos'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { DateInput } from '../ui/DateInput'
import { Modal } from '../ui/Modal'
import { Select } from '../ui/Select'
import { Textarea } from '../ui/Textarea'

const DEFAULT_GRUPO_OPTIONS = [
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'C', label: 'C' },
]

const TECNOLOGIA_OPTIONS = [
  { value: 'Shopify', label: 'Shopify' },
  { value: 'WordPress', label: 'WordPress' },
  { value: 'Personalizado', label: 'Personalizado' },
]

interface ProjectForm {
  name: string
  descripcion: string
  enlaceMateriales: string
  linkProyecto: string
  tipoProyecto: string
  grupo: string
  seguimientoId: string
  comentario: string
  observaciones: string
  tecnologia: string
  estadoPago: string
  notaPago: string
  estadoProyecto: string
  diasSinResponder: string
  fechaEntrega: string
  fechaEntregaDiseno: string
  programadorId: string
  disenadorId: string
}

interface ProjectEditModalProps {
  project: Project | null
  onClose: () => void
  saving: boolean
  showTipoProyecto?: boolean
  grupoOptions?: { value: string; label: string }[]
  updateProject: (
    id: number,
    data: UpdateProjectRequest,
  ) => Promise<{ success: boolean; error?: string }>
  updateProjectResponsables: (
    id: number,
    data: { disenadorId: number; desarrolladorId: number },
  ) => Promise<{ success: boolean; error?: string }>
}

export function ProjectEditModal({
  project,
  onClose,
  saving,
  showTipoProyecto = true,
  grupoOptions = DEFAULT_GRUPO_OPTIONS,
  updateProject,
  updateProjectResponsables,
}: ProjectEditModalProps) {
  // El rol sale de la sesión y no de una prop: el modal se abre desde la vista
  // de administración y también desde Vista Global, a la que entra el equipo.
  const roleName = useAuthStore((s) => s.user?.roleName)

  const seguimientos = useSeguimientosStore((s) => s.seguimientos)
  const fetchSeguimientos = useSeguimientosStore((s) => s.fetchSeguimientos)

  const users = useUsersStore((s) => s.users)
  const fetchUsers = useUsersStore((s) => s.fetchUsers)

  const roles = useRolesStore((s) => s.roles)
  const fetchRoles = useRolesStore((s) => s.fetchRoles)

  const [verObservaciones, setVerObservaciones] = useState(false)
  const [recargarPagos, setRecargarPagos] = useState(0)
  // El estado de pago que ya tiene el API. Se adelanta al registrar el pago
  // para que, si después falla el PATCH, reintentar no lo mande otra vez (409).
  const [pagoGuardado, setPagoGuardado] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
    setError,
  } = useForm<ProjectForm>()

  useEffect(() => {
    if (!project) return

    // Los <option> de Seguimiento/Programador/Diseñador tienen que existir
    // en el DOM antes de resetear el form, si no el <select> no encuentra
    // el value y queda en blanco.
    Promise.all([fetchSeguimientos(), fetchUsers(), fetchRoles()]).then(() => {
      setVerObservaciones(Boolean(project.observaciones))
      setPagoGuardado(project.estadoPago ?? '')
      reset({
        name: project.name,
        descripcion: project.descripcion,
        enlaceMateriales: project.enlaceMateriales ?? '',
        linkProyecto: project.linkProyecto ?? '',
        tipoProyecto: project.tipoProyecto ?? '',
        grupo: project.grupo,
        seguimientoId: String(project.seguimientoId),
        comentario: project.comentario ?? '',
        observaciones: project.observaciones ?? '',
        tecnologia: project.tecnologia ?? '',
        estadoPago: project.estadoPago ?? '',
        notaPago: '',
        estadoProyecto:
          project.estadoProyecto === 'Desarollo' ? 'Desarrollo' : (project.estadoProyecto ?? ''),
        diasSinResponder:
          project.diasSinResponder !== null ? String(project.diasSinResponder) : '',
        fechaEntrega: toDateInputValue(project.fechaEntrega),
        fechaEntregaDiseno: toDateInputValue(project.fechaEntregaDiseno),
        programadorId: project.desarrolladorId != null ? String(project.desarrolladorId) : '',
        disenadorId: project.disenadorId != null ? String(project.disenadorId) : '',
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id])

  const seguimientoOptions = seguimientos.map((s) => ({
    value: String(s.id),
    label: s.name,
  }))

  // Solo se ofrece gente activa, pero si el proyecto ya tiene a alguien que
  // se fue hay que seguir mostrándolo o el select quedaría en blanco.
  const sigueDisponible = (user: AppUser, actual: number | null | undefined) =>
    user.active || user.id === actual

  const programadorOptions = toSelectOptions(
    getUsersByRoleName(users, roles, 'Programador').filter((u) =>
      sigueDisponible(u, project?.desarrolladorId),
    ),
  )
  const disenadorOptions = toSelectOptions(
    getUsersByRoleName(users, roles, 'Diseñador').filter((u) =>
      sigueDisponible(u, project?.disenadorId),
    ),
  )

  const buildUpdatePayload = (data: ProjectForm): UpdateProjectRequest => ({
    name: data.name.trim(),
    descripcion: data.descripcion.trim(),
    enlaceMateriales: data.enlaceMateriales.trim() || null,
    linkProyecto: data.linkProyecto.trim() || null,
    grupo: data.grupo,
    seguimientoId: Number(data.seguimientoId),
    comentario: data.comentario.trim(),
    observaciones: data.observaciones.trim() || null,
    tipoProyecto: showTipoProyecto
      ? data.tipoProyecto.trim() || null
      : (project?.tipoProyecto ?? null),
    tecnologia: data.tecnologia.trim() || null,
    estadoProyecto: data.estadoProyecto.trim(),
    diasSinResponder: data.diasSinResponder.trim() ? Number(data.diasSinResponder) : null,
    fechaEntrega: data.fechaEntrega.trim() || null,
    fechaEntregaDiseno: data.fechaEntregaDiseno.trim() || null,
    desarrolladorId: data.programadorId ? Number(data.programadorId) : null,
    disenadorId: data.disenadorId ? Number(data.disenadorId) : null,
  })

  const hasProjectDataChanges = (data: ProjectForm, actual: Project): boolean => {
    const payload = buildUpdatePayload(data)
    return (
      payload.name !== actual.name ||
      payload.descripcion !== actual.descripcion ||
      (payload.enlaceMateriales ?? null) !== (actual.enlaceMateriales ?? null) ||
      (payload.linkProyecto ?? null) !== (actual.linkProyecto ?? null) ||
      payload.grupo !== actual.grupo ||
      payload.seguimientoId !== actual.seguimientoId ||
      payload.comentario !== actual.comentario ||
      (payload.observaciones ?? null) !== (actual.observaciones ?? null) ||
      payload.tecnologia !== actual.tecnologia ||
      payload.tipoProyecto !== actual.tipoProyecto ||
      payload.estadoProyecto !==
        (actual.estadoProyecto === 'Desarollo' ? 'Desarrollo' : actual.estadoProyecto) ||
      // El API manda los días como texto ('0') aunque el tipo diga número:
      // se comparan como texto para no ver un cambio donde no lo hay.
      String(payload.diasSinResponder ?? '') !== String(actual.diasSinResponder ?? '') ||
      toDateInputValue(payload.fechaEntrega) !== toDateInputValue(actual.fechaEntrega) ||
      toDateInputValue(payload.fechaEntregaDiseno) !==
        toDateInputValue(actual.fechaEntregaDiseno)
    )
  }

  const onSubmit = async (data: ProjectForm) => {
    if (!project) return

    // El cambio de pago va por su propia ruta para dejar la nota en el
    // historial; por eso el PATCH ya no lleva estadoPago (si no, se registra dos veces).
    const estadoPago = data.estadoPago.trim()
    if (estadoPago !== pagoGuardado) {
      try {
        await registrarPagoRequest(project.id, {
          estadoPago,
          ...(data.notaPago.trim() ? { nota: data.notaPago.trim() } : {}),
        })
      } catch (error) {
        setError('root', {
          message: error instanceof Error ? error.message : 'Error al registrar el pago',
        })
        return
      }
      setPagoGuardado(estadoPago)
      setRecargarPagos((n) => n + 1)
    }

    const desarrolladorId = data.programadorId ? Number(data.programadorId) : null
    const disenadorId = data.disenadorId ? Number(data.disenadorId) : null
    const responsablesChanged =
      desarrolladorId !== project.desarrolladorId || disenadorId !== project.disenadorId

    const result =
      responsablesChanged &&
      !hasProjectDataChanges(data, project) &&
      desarrolladorId != null &&
      disenadorId != null
        ? await updateProjectResponsables(project.id, { disenadorId, desarrolladorId })
        : await updateProject(project.id, buildUpdatePayload(data))

    if (result.success) {
      onClose()
    } else {
      setError('root', { message: result.error ?? 'Error al guardar el proyecto' })
    }
  }

  return (
    <Modal open={project !== null} onClose={onClose} title="Editar proyecto" size="lg">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {errors.root && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {errors.root.message}
          </div>
        )}

        <Input
          label="Nombre"
          placeholder="Ej. Youbi"
          error={errors.name?.message}
          {...register('name', { required: 'El nombre es obligatorio' })}
        />

        <Textarea
          label="Descripción"
          placeholder="Describe el proyecto..."
          error={errors.descripcion?.message}
          {...register('descripcion', { required: 'La descripción es obligatoria' })}
        />

        <Input
          label="Carpeta de materiales"
          type="url"
          placeholder="https://drive.google.com/drive/folders/..."
          error={errors.enlaceMateriales?.message}
          {...register('enlaceMateriales')}
        />

        {showTipoProyecto && (
          <Select
            label="Tipo Proyecto"
            options={TIPO_PROYECTO_OPTIONS}
            placeholder="Selecciona un tipo"
            error={errors.tipoProyecto?.message}
            {...register('tipoProyecto')}
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Grupo"
            options={grupoOptions}
            placeholder="Selecciona un grupo"
            error={errors.grupo?.message}
            {...register('grupo', { required: 'Selecciona un grupo' })}
          />

          <Select
            label="Seguimiento"
            options={seguimientoOptions}
            placeholder="Selecciona un seguimiento"
            error={errors.seguimientoId?.message}
            {...register('seguimientoId', { required: 'Selecciona un seguimiento' })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Estado pago"
            placeholder="Ej. 50%, Pagado, Pendiente..."
            maxLength={20}
            error={errors.estadoPago?.message}
            {...register('estadoPago', {
              validate: (value) =>
                value.trim() !== '' ||
                pagoGuardado === '' ||
                'Indica el estado de pago',
            })}
          />
          <Select
            label="Estado proyecto"
            options={getEstadoProyectoOptions(
              project?.estadoProyecto ?? '',
              project?.tipoProyecto ?? null,
              roleName,
            )}
            placeholder="Selecciona un estado"
            error={errors.estadoProyecto?.message}
            {...register('estadoProyecto')}
          />
        </div>

        <div className="space-y-2">
          <Input
            label="Nota del pago"
            placeholder="Opcional. Ej. Transferencia BCP del 10/11"
            maxLength={500}
            {...register('notaPago')}
          />
          {project && (
            <HistorialPagos
              projectId={project.id}
              puedeAdministrar={esAdministracion(roleName)}
              recargar={recargarPagos}
            />
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Tecnología"
            options={TECNOLOGIA_OPTIONS}
            placeholder="Selecciona una tecnología"
            error={errors.tecnologia?.message}
            {...register('tecnologia')}
          />
          <Controller
            name="fechaEntregaDiseno"
            control={control}
            render={({ field }) => (
              <DateInput
                label="Entrega del diseño"
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
          <Controller
            name="fechaEntrega"
            control={control}
            render={({ field }) => (
              <DateInput
                label="Entrega final"
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Días sin responder"
            type="number"
            min={0}
            placeholder="Ej. 3"
            {...register('diasSinResponder')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Programador"
            options={programadorOptions}
            placeholder="Sin asignar"
            {...register('programadorId')}
          />

          <Select
            label="Diseñador"
            options={disenadorOptions}
            placeholder="Sin asignar"
            {...register('disenadorId')}
          />
        </div>

        <Textarea
          label="Comentario"
          placeholder="Comentario opcional..."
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

        <Input
          label="Link del proyecto"
          type="url"
          placeholder="https://..."
          error={errors.linkProyecto?.message}
          {...register('linkProyecto')}
        />

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" className="w-full sm:w-auto" loading={saving}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </Modal>
  )
}
