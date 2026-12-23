import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  Activity,
  BarChart3,
  Camera,
  Car,
  FileText,
  Home,
  LogOut,
  Menu,
  Navigation,
  Search,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PORTAL_NAV_ITEMS, PortalNavItem, ROLE_PORTAL_THEME } from '../config/rbac';
import { RoadSenseLogo } from './RoadSenseLogo';

function renderIcon(name: PortalNavItem['iconName']) {
  switch (name) {
    case 'home': return Home;
    case 'navigation': return Navigation;
    case 'car': return Car;
    case 'file': return FileText;
    case 'shield': return Shield;
    case 'activity': return Activity;
    case 'camera': return Camera;
    case 'users': return Users;
    case 'settings': return Settings;
    case 'barChart': return BarChart3;
    case 'search': return Search;
  }
}

interface PortalShellProps {
  children: React.ReactNode;
}

export const PortalShell: React.FC<PortalShellProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!user) return null;

  const navItems = PORTAL_NAV_ITEMS[user.role] || PORTAL_NAV_ITEMS.citizen;
  const theme = ROLE_PORTAL_THEME[user.role] || ROLE_PORTAL_THEME.citizen;

  const handleSignOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const RailContent = () => (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        <div className="px-2 pt-1 space-y-2">
          <Link to="/" className="inline-flex items-center rs-light-focus rounded-xl">
            <RoadSenseLogo size="md" />
          </Link>
          <div className="pt-1">
            <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${theme.pillClass}`}>
              {theme.portalTitle}
            </span>
          </div>
        </div>

        <nav aria-label={`${theme.portalTitle} navigation`} className="space-y-1">
          {navItems.map((item) => {
            const Icon = renderIcon(item.iconName);
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.id}
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                className={`min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors rs-light-focus ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold border border-blue-200/70'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
        <div className="px-2 flex items-center gap-2.5">
          <div className={`w-9 h-9 rounded-xl ${theme.accentBg} text-white font-bold text-xs flex items-center justify-center shrink-0`}>
            {user.avatar_initials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F172A] truncate">{user.full_name}</p>
            <p className="text-[11px] text-[#475569] truncate">{theme.roleBadgeLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-[#475569] text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer rs-light-focus"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="rs-light-page min-h-screen min-h-dvh">
      {/* Mobile Header */}
      <header className="lg:hidden bg-white border-b border-[#E2E8F0] px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <Link to="/" className="inline-flex items-center">
            <RoadSenseLogo size="sm" />
          </Link>
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${theme.pillClass}`}>
            {theme.roleBadgeLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
          aria-label="Toggle portal navigation"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E2E8F0] text-[#0F172A] cursor-pointer"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-72 bg-white border-r border-[#E2E8F0] h-full shadow-2xl">
            <RailContent />
          </div>
          <div className="flex-1 bg-slate-900/40" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Desktop Left Rail — Strictly Fixed & Locked in Place */}
      <aside className="hidden lg:flex lg:flex-col fixed top-0 left-0 h-dvh w-64 bg-white border-r border-[#E2E8F0] z-30 overflow-y-auto">
        <RailContent />
      </aside>

      {/* Right-Side Main Content — Scrolls Independently */}
      <div className="lg:pl-64 min-h-dvh w-full">
        <main className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto w-full min-w-0 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
};
