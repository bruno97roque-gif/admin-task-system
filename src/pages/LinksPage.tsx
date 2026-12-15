import { useEffect, useMemo, useState } from 'react'
import { useProjectsStore } from '../stores/projectsStore'
import { Input } from '../components/ui/Input'

export function LinksPage() {
  const projects = useProjectsStore((s) => s.projects)
  const loading = useProjectsStore((s) => s.loading)
  const error = useProjectsStore((s) => s.error)
  const fetchProjects = useProjectsStore((s) => s.fetchProjects)
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    fetchProjects()
  }, [fetchProjects])

  const conLink = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return projects
      .filter((p) => p.linkProyecto)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.linkProyecto!.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [projects, busqueda])

  return (
    <div>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-100 sm:text-2xl">Links</h1>
          <p className="text-sm text-slate-400">
            Links de los proyectos · {conLink.length}
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Input
            label="Buscar"
            placeholder="Proyecto o link..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
      </header>

      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

      {loading && projects.length === 0 ? (
        <p className="text-sm text-slate-400">Cargando...</p>
      ) : conLink.length === 0 ? (
        <p className="text-sm text-slate-400">No hay proyectos con link.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface-raised">
          {conLink.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <span className="font-medium text-slate-100">{p.name}</span>
              <a
                href={p.linkProyecto!}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-sm text-sky-400 hover:underline"
                title={p.linkProyecto!}
              >
                {p.linkProyecto} ↗
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
