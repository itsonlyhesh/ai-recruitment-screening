import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Bell,
  LogOut,
  Building2,
  ChevronDown,
  Sun,
  Moon,
  Settings,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useScreenings } from '../../context/ScreeningContext';
import { useTheme } from '../../context/ThemeContext';

export default function Topbar({ onOpenMobile }) {
  const { user, isDemoMode, logout } = useAuth();
  const { screenings } = useScreenings();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/screenings?q=${encodeURIComponent(query.trim())}`);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const latestScreening = screenings[0];

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
      <div className="flex flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <form onSubmit={handleSearchSubmit} className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search screenings, roles, or required skills..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </form>
      </div>

      <div ref={dropdownRef} className="flex items-center gap-2 sm:gap-3">
        {isDemoMode && (
          <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 sm:inline-flex">
            Synthetic Demo Mode
          </span>
        )}

        <div className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 md:flex">
          <Building2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>{user?.organization || 'Enterprise Workspace'}</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle dark mode"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setMenuOpen(false);
            }}
            aria-label="Notifications"
            className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-indigo-600" />
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-elevated dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Pipeline Notifications
                </span>
                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  Live
                </span>
              </div>
              <div className="space-y-2 text-xs">
                {latestScreening ? (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate(`/screenings/${latestScreening.id}`);
                    }}
                    className="w-full rounded-lg bg-slate-50 p-2.5 text-left hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-slate-700"
                  >
                    <p className="font-medium text-slate-800 dark:text-slate-100">
                      {latestScreening.title}
                    </p>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      Status: {latestScreening.status} · {latestScreening.processedCount || latestScreening.candidates?.length || 0} processed
                    </p>
                  </button>
                ) : (
                  <p className="p-2 text-slate-500">No recent screening notifications.</p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 rounded-lg py-1 pl-1.5 pr-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
              {user?.avatarInitials || 'EV'}
            </div>
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {user?.fullName || 'Recruiter'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {user?.jobTitle || user?.role || 'Recruiter'}
              </p>
            </div>
            <ChevronDown className="h-4 w-4 text-slate-400" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-elevated dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {user?.fullName}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings');
                }}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Settings className="h-3.5 w-3.5 text-slate-400" />
                Profile & Workspace Settings
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
