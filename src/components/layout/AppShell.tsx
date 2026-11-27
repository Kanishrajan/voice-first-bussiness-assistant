import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Mic,
  Package,
  Settings,
  Tag,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { useAuth } from '../../lib/auth/AuthContext';
import { BrutalistButton, StatusNotice } from '../ui/BrutalistUI';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/assistant', label: 'Voice Assistant', icon: Mic },
  { to: '/business', label: 'Business Profile', icon: Building2 },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Warehouse },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/cost-analysis', label: 'Cost Analysis', icon: Calculator },
  { to: '/pricing-engine', label: 'Pricing Engine', icon: Tag },
  { to: '/marketing', label: 'Marketing Studio', icon: Megaphone },
  { to: '/catalogue', label: 'Digital Catalogue', icon: BookOpen },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/locations', label: 'Locations Map', icon: MapPin },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, session, demoMode, workspace, businesses, activeBusinessId, setActiveBusinessId, exitDemoMode, signOut, health } =
    useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleSignOut = async () => {
    if (demoMode) {
      exitDemoMode();
      navigate('/');
      return;
    }
    await signOut();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white">
      <div className="p-5 border-b-2 border-[#171717]">
        <Link to="/dashboard" className="font-display text-xl font-extrabold tracking-tight text-[#171717] block">
          VoiceFirst
        </Link>
        <p className="text-xs text-[#4A4A45] mt-1 truncate">
          {workspace?.business?.name || (demoMode ? 'Madurai Handcraft Works' : 'Workspace')}
        </p>
      </div>

      {businesses.length > 1 && (
        <div className="px-4 pt-4">
          <label className="text-xs font-bold block mb-1" htmlFor="biz-switcher">
            Active Business
          </label>
          <select
            id="biz-switcher"
            value={activeBusinessId ?? ''}
            onChange={(e) => setActiveBusinessId(e.target.value)}
            className="w-full border-2 border-[#171717] bg-[#F8F7F2] px-2 py-1.5 text-xs font-semibold"
          >
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.role})
              </option>
            ))}
          </select>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#171717] text-white'
                    : 'text-[#171717] hover:bg-[#EEECE5]'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t-2 border-[#171717] bg-[#F8F7F2] space-y-2">
        <div className="text-xs">
          <p className="font-bold text-[#171717] truncate">
            {demoMode ? 'Sample Mode (Read-Only)' : user?.email || 'Authenticated User'}
          </p>
          <p className="text-[#4A4A45] mt-0.5">
            {demoMode
              ? 'Madurai Handcraft Works'
              : `Role: ${workspace?.role || 'owner'}`}
          </p>
        </div>
        <BrutalistButton
          variant="secondary"
          size="sm"
          className="w-full"
          onClick={handleSignOut}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{demoMode ? 'Exit Demo' : 'Sign Out'}</span>
        </BrutalistButton>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F7F2] text-[#171717]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 border-r-2 border-[#171717] bg-white sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[270px] border-r-2 border-[#171717] bg-white h-full relative">
            <button
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 border-2 border-[#171717] bg-white"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b-2 border-[#171717] px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 border-2 border-[#171717] bg-white shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-[#171717] truncate">
              {workspace?.business?.name || 'VoiceFirst Workspace'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <BrutalistButton
              size="sm"
              variant="accent"
              onClick={() => navigate('/assistant')}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Speak Now</span>
            </BrutalistButton>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto space-y-6">
          {demoMode && !session && (
            <StatusNotice
              tone="warning"
              title="Sample Demonstration Mode — Madurai Handcraft Works"
              message="You are viewing clearly labelled sample data. Database writes require signing in with a configured Supabase + PostgreSQL workspace."
              action={
                <BrutalistButton size="sm" variant="primary" onClick={() => navigate('/register')}>
                  Create Real Account
                </BrutalistButton>
              }
            />
          )}

          {health && health.missingEnvVars.length > 0 && (
            <StatusNotice
              tone="info"
              title="Environment Configuration Required for Full Live Persistence"
              message={`Missing or incomplete server environment variables: ${health.missingEnvVars.join(', ')}. Configure them in Vercel Project Settings > Environment Variables (then redeploy), AI Studio Secrets, or .env.`}
              action={
                <BrutalistButton size="sm" variant="secondary" onClick={() => navigate('/settings')}>
                  View Setup
                </BrutalistButton>
              }
            />
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
