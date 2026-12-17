import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  FilePlus2,
  GitCompare,
  BarChart3,
  Settings,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { useScreenings } from '../../context/ScreeningContext';
import { useAuth } from '../../context/AuthContext';

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  const { compareSelection, screenings } = useScreenings();
  const { isDemoMode } = useAuth();
  const compareCount = compareSelection?.candidateIds?.length || 0;

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/screenings', label: 'Screenings', icon: Briefcase, badge: screenings.length },
    { to: '/screenings/new', label: 'Create Screening', icon: FilePlus2 },
    {
      to: '/compare',
      label: 'Candidate Compare',
      icon: GitCompare,
      badge: compareCount > 0 ? compareCount : null,
    },
    { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
        <Link
          to="/dashboard"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="block truncate text-sm font-bold tracking-tight text-white">
                RecruitAI
              </span>
              <span className="block truncate text-[11px] text-slate-400">
                Enterprise Screening
              </span>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-3 pt-4">
        <Link
          to="/screenings/new"
          onClick={onCloseMobile}
          className={`flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 ${
            collapsed ? 'px-2' : ''
          }`}
        >
          <FilePlus2 className="h-4 w-4 shrink-0" />
          {!collapsed && <span>New AI Screening</span>}
        </Link>
      </div>

      <nav className="mt-5 flex-1 space-y-1 px-3" aria-label="Main navigation">
        {!collapsed && (
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Talent Pipeline
          </p>
        )}
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/screenings'}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `group flex items-center justify-between rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`
              }
            >
              <div className="flex items-center gap-3 overflow-hidden">
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </div>
              {!collapsed && item.badge !== null && item.badge !== undefined && (
                <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-indigo-300 ring-1 ring-slate-700">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="m-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-200">
              {isDemoMode ? 'Synthetic Demo Mode' : 'Live API Connected'}
            </span>
            <span
              className={`inline-flex h-2 w-2 rounded-full ${
                isDemoMode ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
            />
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            {isDemoMode
              ? 'Viewing synthetic preview cohort. Sign in with a workspace account for PostgreSQL & Celery processing.'
              : 'Connected to Django REST API, async workers & private storage.'}
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        aria-hidden={!mobileOpen}
        className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-200 lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      <aside
        className={`hidden shrink-0 border-r border-slate-800 transition-all duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
