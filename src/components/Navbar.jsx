import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  CalendarPlus,
  BookmarkCheck,
  Leaf,
  User,
  LayoutDashboard,
  Sliders,
  Table2,
  FileBarChart2,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  Shield,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useCampusStore } from '../services/campusStore';
import { CAMPUS_BRANDING } from '../config/adminAuth';

const Navbar = () => {
  const { isUser, isAdmin, currentUser, logout } = useCampusStore();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!isUser && !isAdmin) return null;

  const userLinks = [
    { to: '/home', label: 'Home', icon: Home },
    { to: '/bookings', label: 'Book Slot', icon: CalendarPlus },
    { to: '/my-bookings', label: 'My Bookings', icon: BookmarkCheck },
    { to: '/impact', label: 'My Impact', icon: Leaf },
  ];

  const adminLinks = [
    { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/admin/slots', label: 'Slot Control', icon: Sliders },
    { to: '/admin/bookings', label: 'All Bookings', icon: Table2 },
    { to: '/admin/report', label: 'Report', icon: FileBarChart2 },
  ];

  const links = isAdmin ? adminLinks : userLinks;

  const handleLogout = () => {
    const wasAdmin = isAdmin;
    logout();
    setMobileOpen(false);
    navigate(wasAdmin ? '/admin/login' : '/login');
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 border-b backdrop-blur-md ${
        isAdmin
          ? 'bg-slate-950/90 border-amber-500/30 text-white'
          : 'bg-white/85 dark:bg-slate-950/85 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link
          to={isAdmin ? '/admin/dashboard' : '/home'}
          className="flex items-center gap-2.5 min-w-0"
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isAdmin
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
            }`}
          >
            {isAdmin ? <Shield className="w-5 h-5" /> : <Leaf className="w-5 h-5" />}
          </div>
          <div className="truncate">
            <div className="text-sm font-bold leading-tight truncate">
              {CAMPUS_BRANDING.appTitle}
              {isAdmin && (
                <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  ADMIN
                </span>
              )}
            </div>
            <div
              className={`text-[11px] truncate ${
                isAdmin ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {CAMPUS_BRANDING.tagline}
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {links.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                  active
                    ? isAdmin
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-violet-600 text-white'
                    : isAdmin
                    ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className={`p-2 rounded-lg border transition ${
              isAdmin
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {isUser && (
            <Link
              to="/profile"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition ${
                location.pathname === '/profile'
                  ? 'bg-violet-600 text-white border-violet-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span className="max-w-[100px] truncate">
                {currentUser?.name.split(' ')[0]}
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              isAdmin
                ? 'bg-slate-800 text-amber-300 hover:bg-slate-700 border border-amber-500/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div
          className={`md:hidden border-t px-4 py-3 space-y-1 ${
            isAdmin
              ? 'bg-slate-950 border-slate-800'
              : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800'
          }`}
        >
          {links.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold ${
                  active
                    ? isAdmin
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-violet-600 text-white'
                    : isAdmin
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {isUser && (
            <Link
              to="/profile"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <User className="w-4 h-4" />
              <span>Profile</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-red-500 hover:bg-red-500/10"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      )}
    </header>
  );
};

export default Navbar;
