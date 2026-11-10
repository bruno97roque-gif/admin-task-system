import { useEffect, useState } from 'react'
import { IoCreateOutline, IoTrashOutline } from 'react-icons/io5'
import type { HistorialPago } from '../../types'
import {
  borrarPagoRequest,
  editarNotaPagoRequest,
  getHistorialPagosRequest,
} from '../../services/api'
import { formatLimaDateTime } from '../../utils/date'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'

interface HistorialPagosProps {
  projectId: number
  /** Solo administración corrige notas y borra filas; el API devuelve 403 al resto. */
  puedeAdministrar: boolean
  /** Cambia cada vez que el modal registra un pago, para releer la lista. */
  recargar: number
}

const mensajeDeError = (error: unknown, porDefecto: string) =>
  error instanceof Error ? error.message : porDefecto

export function HistorialPagos({ projectId, puedeAdministrar, recargar }: HistorialPagosProps) {
  const [filas, setFilas] = useState<HistorialPago[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<{ id: number; nota: string } | null>(null)
  const [guardandoNota, setGuardandoNota] = useState(false)
  const [aBorrar, setABorrar] = useState<HistorialPago | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null)

  // Sube tras editar o borrar una fila, para releer la lista.
  const [version, setVersion] = useState(0)
  const cargar = () => setVersion((v) => v + 1)

  useEffect(() => {
    let vigente = true
    getHistorialPagosRequest(projectId)
      .then((lista) => {
        if (!vigente) return
        setFilas(lista)
        setError(null)
      })
      .catch((e: unknown) => {
        if (vigente) setError(mensajeDeError(e, 'No se pudo cargar el historial de pagos'))
      })
    return () => {
      vigente = false
    }
  }, [projectId, recargar, version])

  const guardarNota = async () => {
    if (!editando) return
    setGuardandoNota(true)
    try {
      await editarNotaPagoRequest(projectId, editando.id, editando.nota.trim() || null)
      setEditando(null)
      cargar()
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo guardar la nota'))
    } finally {
      setGuardandoNota(false)
    }
  }

  const confirmarBorrado = async () => {
    if (!aBorrar) return
    setBorrando(true)
    try {
      await borrarPagoRequest(projectId, aBorrar.id)
      setABorrar(null)
      setErrorBorrar(null)
      cargar()
    } catch (e) {
      setErrorBorrar(mensajeDeError(e, 'No se pudo borrar el registro'))
    } finally {
      setBorrando(false)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-surface/40 px-3 py-2">
      <p className="mb-1 text-xs font-medium text-slate-400">Historial de pagos</p>

      {error && <p className="mb-1 text-xs text-red-400">{error}</p>}

      {filas === null && !error && <p className="text-xs text-slate-500">Cargando...</p>}

      {filas?.length === 0 && <p className="text-xs text-slate-500">Sin cambios registrados</p>}

      {filas && filas.length > 0 && (
        <ul className="max-h-40 divide-y divide-border/60 overflow-y-auto text-xs">
          {filas.map((fila) => (
            <li key={fila.id} className="flex items-start gap-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-slate-200">
                  <span className="font-medium">
                    {fila.estadoAnterior === null
                      ? `Registro: ${fila.estadoNuevo}`
                      : `${fila.estadoAnterior} → ${fila.estadoNuevo}`}
                  </span>
                  <span className="text-slate-500">
                    {' · '}
                    {fila.usuario?.name ?? 'Sistema'}
                    {' · '}
                    {formatLimaDateTime(fila.createdAt)}
                  </span>
                </p>

                {editando?.id === fila.id ? (
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      autoFocus
                      aria-label="Nota del registro"
                      maxLength={500}
                      value={editando.nota}
                      onChange={(e) => setEditando({ id: fila.id, nota: e.target.value })}
                      onKeyDown={(e) => {
                        // Está dentro del form del proyecto: Enter no debe guardar el proyecto.
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void guardarNota()
                        }
                        if (e.key === 'Escape') setEditando(null)
                      }}
                      className="min-w-0 flex-1 rounded border border-border bg-surface-raised px-2 py-1 text-xs text-slate-100 focus:border-accent focus:outline-none"
                    />
                    <Button className="px-2 py-1 text-xs" onClick={guardarNota} loading={guardandoNota}>
                      Guardar
                    </Button>
                    <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setEditando(null)}>
                      Cancelar
                    </Button>
                  </div>
                ) : (
                  fila.nota && <p className="mt-0.5 whitespace-pre-wrap text-slate-400">{fila.nota}</p>
                )}
              </div>

              {puedeAdministrar && editando?.id !== fila.id && (
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    className="p-1"
                    aria-label="Editar nota"
                    title="Editar nota"
                    onClick={() => setEditando({ id: fila.id, nota: fila.nota ?? '' })}
                  >
                    <IoCreateOutline size={14} />
                  </Button>
                  <Button
                    variant="ghost"
                    className="p-1 text-red-400"
                    aria-label="Borrar registro"
                    title="Borrar registro"
                    onClick={() => {
                      setErrorBorrar(null)
                      setABorrar(fila)
                    }}
                  >
                    <IoTrashOutline size={14} />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={aBorrar !== null}
        title="Borrar registro de pago"
        message={
          aBorrar
            ? `Se borrará el registro «${aBorrar.estadoAnterior ?? '—'} → ${aBorrar.estadoNuevo}». El estado de pago actual del proyecto no cambia.`
            : ''
        }
        onConfirm={confirmarBorrado}
        onCancel={() => setABorrar(null)}
        loading={borrando}
        error={errorBorrar}
      />
    </div>
  )
}
