import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import {
  IoAnalyticsOutline,
  IoArchiveOutline,
  IoChatbubblesOutline,
  IoCheckmarkCircleOutline,
  IoCloseOutline,
  IoCodeSlashOutline,
  IoColorPaletteOutline,
  IoFolderOpenOutline,
  IoGridOutline,
  IoLayersOutline,
  IoLinkOutline,
  IoLogOutOutline,
  IoMailOutline,
  IoMegaphoneOutline,
  IoMenuOutline,
  IoMoonOutline,
  IoNotificationsOutline,
  IoPersonOutline,
  IoShieldOutline,
  IoSunnyOutline,
  IoTimeOutline,
  IoVideocamOutline,
} from 'react-icons/io5'
import { useAuthStore } from '../../stores/authStore'
import { useUsersStore } from '../../stores/usersStore'
import { useNotificaciones } from '../../hooks/useNotificaciones'
import { NotificacionesPanel } from '../notificaciones/NotificacionesPanel'
import { ComunicadosSistema } from '../comunicados/ComunicadosSistema'
import {
  canAccessNavPath,
  isRestrictedRole,
  usaWorkspace,
} from '../../utils/roleAccess'
import { Avatar } from '../ui/Avatar'
import { Logo } from '../ui/Logo'
import { PinguinoPaseando } from '../ui/PinguinoPaseando'
import { useCancelarArrastreAlPerderFoco } from '../../hooks/useCancelarArrastreAlPerderFoco'
import { enlaceWebmail } from '../../utils/webmail'

const navItems = [
  { to: '/', label: 'Dashboard', icon: IoGridOutline, end: true },
  { to: '/proyectos', label: 'Proyectos', icon: IoFolderOpenOutline, end: true },
  { to: '/vista-global', label: 'Vista Global', icon: IoLayersOutline },
  { to: '/links', label: 'Links', icon: IoLinkOutline },
  { to: '/projects/admin', label: 'En espera', icon: IoTimeOutline },
  { to: '/proyectos/programador', label: 'Developers', icon: IoCodeSlashOutline },
  { to: '/proyectos/diseno', label: 'Diseñadores', icon: IoColorPaletteOutline },
  { to: '/proyectos-terminados', label: 'Finalizados', icon: IoCheckmarkCircleOutline },
  { to: '/analitica', label: 'Analítica', icon: IoAnalyticsOutline },
  { to: '/reuniones', label: 'Reuniones', icon: IoVideocamOutline },
  // Para administración es la bandeja; para el equipo, sus propios tickets.
  { to: '/notas', label: 'Tickets', restrictedLabel: 'Mis tickets', icon: IoChatbubblesOutline },
  { to: '/comunicados', label: 'Comunicados', icon: IoMegaphoneOutline },
  { to: '/usuarios', label: 'Usuarios', icon: IoPersonOutline },
  { to: '/roles', label: 'Roles', icon: IoShieldOutline },
  { to: '/archivados', label: 'Archivados', icon: IoArchiveOutline },
]

/** Alterna modo claro/oscuro. El tema vive en `data-theme` del <html> (lo pone index.html al cargar). */
function BotonTema({ size = 20 }: { size?: number }) {
  const [claro, setClaro] = useState(() => document.documentElement.dataset.theme === 'light')

  const alternar = () => {
    const siguiente = !claro
    if (siguiente) document.documentElement.dataset.theme = 'light'
    else delete document.documentElement.dataset.theme
    localStorage.setItem('websy-tema', siguiente ? 'light' : 'dark')
    setClaro(siguiente)
  }

  return (
    <button
      type="button"
      onClick={alternar}
      title={claro ? 'Modo oscuro' : 'Modo claro'}
      aria-label={claro ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
      className="shrink-0 rounded-lg p-2 text-slate-400 transition-colors hover:bg-surface-overlay hover:text-slate-200"
    >
      {claro ? <IoMoonOutline size={size} /> : <IoSunnyOutline size={size} />}
    </button>
  )
}

/** Campanita con el contador de no leídas. Abre el panel lateral. */
function CampanaNotificaciones({
  noLeidas,
  onClick,
  size = 20,
}: {
  noLeidas: number
  onClick: () => void
  size?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Notificaciones"
      aria-label={noLeidas > 0 ? `Notificaciones: ${noLeidas} sin leer` : 'Notificaciones'}
      className="relative shrink-0 rounded-lg p-2 text-slate-400 transition-colors hover:bg-surface-overlay hover:text-slate-200"
    >
      <IoNotificationsOutline size={size} />
      {noLeidas > 0 && (
        <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-4 font-semibold text-white">
          {noLeidas > 99 ? '99+' : noLeidas}
        </span>
      )}
    </button>
  )
}

export function Layout() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()
  const location = useLocation()
  const isFullWidthPage = [
    '/vista-global',
    '/proyectos',
    '/proyectos-terminados',
    '/projects/admin',
    '/archivados',
    // Los tableros por persona: con cuatro columnas o más, 1280 px no alcanzan.
    '/proyectos/programador',
    '/proyectos/diseno',
  ].includes(location.pathname)
  // El dashboard entra completo en la pantalla: se fija el alto y cada
  // bloque hace su propio scroll. En celular fluye normal.
  const isPantallaFija = location.pathname === '/'
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Las fotos de perfil de todos salen de la lista de usuarios: se carga una
  // vez para que cada avatar del sistema sepa si hay foto subida.
  const hayUsuarios = useUsersStore((s) => s.users.length > 0)
  const fetchUsers = useUsersStore((s) => s.fetchUsers)
  useEffect(() => {
    if (user && !hayUsuarios) void fetchUsers()
    // Solo al iniciar sesión: las páginas que editan usuarios recargan solas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const restricted = isRestrictedRole(user?.roleName)
  // Administración usa Google Workspace, no el webmail del hosting.
  const webmail = usaWorkspace(user?.roleName) ? null : enlaceWebmail(user?.email)

  const visibleNavItems = useMemo(
    () => navItems.filter((item) => canAccessNavPath(user?.roleName, item.to, user?.puestos)),
    [user?.roleName, user?.puestos],
  )

  // Un arrastre de tarjeta que queda a medias al cambiar de ventana frena
  // todos los clics de la página hasta recargar: ver el hook.
  useCancelarArrastreAlPerderFoco()

  const { nuevas, descartarNuevas, noLeidas } = useNotificaciones(user?.id)
  const [panelAbiertoAMano, setPanelAbiertoAMano] = useState(false)

  // El panel se abre solo cuando llega algo nuevo: avisa sin bloquear la
  // pantalla y deja las novedades donde se consultan. Se deriva del estado en
  // vez de sincronizarlo con un efecto.
  const panelNotificaciones = panelAbiertoAMano || nuevas.length > 0

  const cerrarPanelNotificaciones = () => {
    setPanelAbiertoAMano(false)
    descartarNuevas()
  }

  useEffect(() => {
    if (!sidebarOpen) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [sidebarOpen])

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const closeSidebar = () => setSidebarOpen(false)

  return (
    <div className={`flex min-h-dvh ${isPantallaFija ? 'lg:h-dvh lg:overflow-hidden' : ''}`}>
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          aria-label="Cerrar menú"
          onClick={closeSidebar}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-surface-raised transition-transform duration-200 ease-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-3 border-b border-border px-5 py-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent">
            <Logo size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-100">Websy Admin</p>
            <p className="truncate text-xs text-slate-400">Sistema de Proyectos</p>
          </div>
          <button
            type="button"
            onClick={closeSidebar}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-surface-overlay hover:text-slate-200 lg:hidden"
            aria-label="Cerrar menú"
          >
            <IoCloseOutline size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNavItems.map(({ to, label, restrictedLabel, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={closeSidebar}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-accent/20 text-accent-hover'
                    : 'text-slate-400 hover:bg-surface-overlay hover:text-slate-200'
                }`
              }
            >
              <Icon size={18} className="shrink-0" />
              <span className="truncate">{restricted && restrictedLabel ? restrictedLabel : label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-border p-4">
          {user && (
            <div className="mb-3 flex items-center gap-2.5">
              <NavLink
                to="/perfil"
                onClick={closeSidebar}
                title="Mi perfil"
                className={({ isActive }) =>
                  `-m-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 transition-colors ${
                    isActive ? 'bg-accent/20' : 'hover:bg-surface-overlay'
                  }`
                }
              >
                <Avatar userId={user.id} name={user.name} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-slate-300">{user.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {user.roleName ? `${user.roleName} · Mi perfil` : 'Mi perfil'}
                  </p>
                </div>
              </NavLink>
              {webmail && (
                <a
                  href={webmail}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir mi correo"
                  aria-label="Abrir mi correo"
                  className="shrink-0 rounded-lg p-2 text-slate-400 transition-colors hover:bg-surface-overlay hover:text-slate-200"
                >
                  <IoMailOutline size={20} />
                </a>
              )}
              <BotonTema />
              <CampanaNotificaciones
                noLeidas={noLeidas}
                onClick={() => {
                  closeSidebar()
                  setPanelAbiertoAMano(true)
                }}
              />
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-surface-overlay hover:text-red-400"
          >
            <IoLogOutOutline size={18} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:ml-64">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface-raised/95 px-4 backdrop-blur-sm lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-slate-300 transition-colors hover:bg-surface-overlay hover:text-slate-100"
            aria-label="Abrir menú"
            aria-expanded={sidebarOpen}
          >
            <IoMenuOutline size={22} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-100">Websy Admin</p>
            {user?.name && (
              <p className="truncate text-xs text-slate-500">{user.name}</p>
            )}
          </div>
          <BotonTema size={22} />
          <CampanaNotificaciones
            noLeidas={noLeidas}
            size={22}
            onClick={() => setPanelAbiertoAMano(true)}
          />
        </header>

        <main className="flex min-h-0 flex-1 flex-col">
          <div
            className={`mx-auto flex min-h-0 w-full flex-1 flex-col p-4 sm:p-6 lg:p-8 ${
              isFullWidthPage ? 'max-w-[100rem]' : 'max-w-7xl'
            }`}
          >
            <ComunicadosSistema />
            <Outlet />
          </div>
        </main>
      </div>

      <NotificacionesPanel
        open={panelNotificaciones}
        onClose={cerrarPanelNotificaciones}
      />

      <PinguinoPaseando />
    </div>
  )
}
