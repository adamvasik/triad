import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Box,
  FolderOpen,
  Calculator,
  Users,
  FileText,
  Settings,
  CreditCard,
  LogOut,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getPreviewOrigin } from '../api/apiClient';
import { TriadLogo } from '../components/TriadLogo';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/editor', label: '3D Studio', icon: Box },
  { to: '/assets', label: 'Assets', icon: FolderOpen },
  { to: '/pricing-settings', label: 'Pricing Rules', icon: Calculator },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/quotes', label: 'Quotes', icon: FileText },
  { to: '/account-settings', label: 'Domains & Team', icon: Settings },
  { to: '/billing', label: 'Billing & Plan', icon: CreditCard },
];

const DashboardLayout: React.FC = () => {
  const { user, organizations, activeOrg, setActiveOrg, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isEditorRoute = location.pathname.startsWith('/editor');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(isEditorRoute);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setSidebarCollapsed(isEditorRoute);
    setMobileMenuOpen(false);
  }, [isEditorRoute, location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const currentNavLabel =
    navItems.find((item) => location.pathname.startsWith(item.to))?.label || 'Triad Studio';

  return (
    <div className="h-dvh overflow-hidden flex flex-col lg:flex-row bg-neutral-50 text-neutral-900">
      {/* Mobile / Tablet Header */}
      <header className="lg:hidden flex items-center justify-between gap-3 px-3 sm:px-4 h-14 bg-base text-base-foreground border-b border-base-border shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="p-2 -ml-1 rounded-lg text-neutral-300 hover:text-white hover:bg-base-surface shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link to="/dashboard" title="Triad Studio" className="shrink-0">
            <TriadLogo variant="full" surface="dark" size="xs" />
          </Link>
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-neutral-300 truncate max-w-[140px] sm:max-w-[220px]">
            {activeOrg?.name || currentNavLabel}
          </span>
        </div>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px]"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (off-canvas drawer below lg, persistent rail/sidebar on lg+) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform transition-all duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${
          sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'
        } bg-base text-base-foreground flex flex-col border-r border-base-border shrink-0`}
      >
        <div className={`p-5 ${sidebarCollapsed ? 'lg:p-3' : 'lg:p-5'} border-b border-base-border`}>
          <div
            className={`flex items-center justify-between gap-2 ${
              sidebarCollapsed ? 'lg:justify-center' : ''
            }`}
          >
            {sidebarCollapsed && (
              <Link to="/dashboard" title="Triad Studio" className="hidden lg:inline-flex">
                <TriadLogo variant="mark" surface="dark" size="xs" />
              </Link>
            )}
            <Link
              to="/dashboard"
              className={`inline-flex flex-col gap-1.5 min-w-0 ${
                sidebarCollapsed ? 'lg:hidden' : ''
              }`}
              title="Triad Studio"
            >
              <TriadLogo variant="full" surface="dark" size="sm" className="py-0.5" />
              <span className="text-[11px] text-neutral-400 truncate">
                3D Configurator Studio
              </span>
            </Link>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-2 -mr-1 rounded-lg text-neutral-400 hover:text-white hover:bg-base-surface shrink-0"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Desktop collapse button */}
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar"
                className="hidden lg:inline-flex p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-base-surface shrink-0"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Expand sidebar"
              className="hidden lg:flex mt-2.5 w-full items-center justify-center p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-base-surface"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          {/* Organization Selector */}
          <div className={`mt-4 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
            <label className="block text-[10px] uppercase tracking-wider text-neutral-400 mb-1">
              Workspace
            </label>
            {organizations.length > 0 ? (
              <select
                value={activeOrg?.id || ''}
                onChange={(e) => setActiveOrg(e.target.value)}
                className="w-full bg-base-surface border border-base-border text-white text-sm rounded px-2.5 py-1.5 focus:outline-none focus:border-primary"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({org.plan})
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/setup-account')}
                className="w-full text-left text-xs bg-primary/20 text-primary-light px-2.5 py-1.5 rounded border border-primary/40"
              >
                + Setup Organization
              </button>
            )}
          </div>
        </div>

        <nav
          className={`flex-1 p-3 ${
            sidebarCollapsed ? 'lg:p-2' : 'lg:p-3'
          } space-y-1 overflow-y-auto scrollbar-dark`}
        >
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              title={sidebarCollapsed ? label : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
                } rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-neutral-300 hover:bg-base-surface hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div
          className={`p-4 ${
            sidebarCollapsed ? 'lg:p-2' : 'lg:p-4'
          } border-t border-base-border space-y-2.5`}
        >
          <a
            href={`${getPreviewOrigin()}/?demo=true`}
            target="_blank"
            rel="noreferrer"
            title="Preview Demo Runtime"
            className={`flex items-center justify-between px-3 py-2 ${
              sidebarCollapsed ? 'lg:justify-center lg:p-2' : ''
            } rounded-lg text-xs font-medium bg-base-surface text-neutral-200 hover:text-white border border-base-border`}
          >
            <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Preview Demo Runtime</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>

          <div
            className={`flex items-center justify-between gap-2 ${
              sidebarCollapsed ? 'lg:justify-center' : ''
            } pt-1`}
          >
            <div className={`min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <div className="text-xs font-medium text-white truncate">
                {user?.firstName ? `${user.firstName} ${user.lastName || ''}` : user?.email}
              </div>
              <div className="text-[11px] text-neutral-400 truncate">{user?.email}</div>
            </div>
            <button
              type="button"
              onClick={signOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-base-surface shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main
        className={`flex-1 min-w-0 min-h-0 flex flex-col ${
          isEditorRoute ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        <Outlet />
      </main>
    </div>
  );
};

export default DashboardLayout;
