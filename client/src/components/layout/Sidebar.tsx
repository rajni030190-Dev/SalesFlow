import React, { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  UserPlus,
  Building2,
  Kanban,
  CalendarCheck,
  FileText,
  Target,
  Users,
  BarChart3,
  ShieldCheck,
  Settings,
  Sparkles,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../ui/BrandLogo';

export interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const { user, logout, hasRole } = useAuth();

  useEffect(() => {
    if (!isOpen || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const navItems = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Leads', to: '/leads', icon: UserPlus },
    { label: 'Customers', to: '/customers', icon: Building2 },
    { label: 'Sales Pipeline', to: '/pipeline', icon: Kanban },
    { label: 'Follow-ups & Tasks', to: '/activities', icon: CalendarCheck },
    { label: 'Quotations', to: '/quotations', icon: FileText },
    { label: 'Sales Quotas', to: '/targets', icon: Target },
    {
      label: 'Team Management',
      to: '/teams',
      icon: Users,
      visible: hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']),
    },
    { label: 'Reports & Analytics', to: '/reports', icon: BarChart3 },
    { label: 'SalesMind AI', to: '/salesmind', icon: Sparkles },
    {
      label: 'Audit Compliance',
      to: '/audit-logs',
      icon: ShieldCheck,
      visible: hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN']),
    },
    {
      label: 'Organization Settings',
      to: '/settings',
      icon: Settings,
      visible: hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN']),
    },
  ];

  const roleLabels: Record<string, string> = {
    SUPER_ADMIN: 'Super Admin',
    COMPANY_ADMIN: 'Company Admin',
    SALES_MANAGER: 'Sales Manager',
    SALES_EXECUTIVE: 'Sales Executive',
  };

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/60 z-30 md:hidden backdrop-blur-xs transition-opacity"
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Sidebar"
        className={`w-64 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col h-screen fixed left-0 top-0 z-40 transition-transform duration-200 ease-in-out md:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/90">
          <BrandLogo size="md" subtitle="Enterprise CRM" theme="dark" />

          <button
            type="button"
            onClick={onClose}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems
            .filter((item) => item.visible !== false)
            .map((item) => {
              const Icon = item.icon;
              const isAi = item.to === '/salesmind';
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isAi && (
                    <span
                      aria-hidden="true"
                      className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-400/30"
                    >
                      RAG
                    </span>
                  )}
                </NavLink>
              );
            })}
        </nav>

        {/* User Profile & Logout Footer */}
        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-800/50">
            <div className="flex items-center gap-3 overflow-hidden">
              <div
                aria-hidden="true"
                className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center text-xs font-bold uppercase flex-shrink-0"
              >
                {user?.firstName?.[0]}
                {user?.lastName?.[0]}
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-semibold text-white truncate">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="text-[10px] text-slate-400 truncate">
                  {user?.role ? roleLabels[user.role] : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              title="Sign Out"
              className="text-slate-400 hover:text-rose-400 p-1.5 rounded-md hover:bg-slate-700/50 transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
